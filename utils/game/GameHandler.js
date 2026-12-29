const Player = require("./Player");
const Room = require("./Room");
const dictionaryParser = require("../dictionary/dictionaryParser");

class GameHandler {
    constructor(dictionary) {
        this.rooms = {};
        this.players = {};
        this.dictionary = dictionary;
    }

    registerPlayer(playerID, playerName) {
        const name = typeof playerName === 'string' ? playerName.trim().slice(0, 20) : '';
        // Registering again only renames: replacing the object would leave the old one in its room
        if (this.players[playerID]) {
            this.players[playerID].name = name || this.players[playerID].name;
            return;
        }
        let player = new Player(playerID, name || 'Player');
        this.players[playerID] = player;
    }

    isPlayerRegistered(playerID) {
        return playerID in this.players;
    }

    setPlayerConnected(playerID, connected) {
        if (this.players[playerID]) this.players[playerID].connected = connected;
    }

    ensureOwner(room) {
        if (!room) return;
        const playerIDs = Object.keys(room.players);
        if (playerIDs.length > 0) {
            // If the current owner is no longer in the room, pick a new one
            if (!room.players[room.ownerID]) {
                room.ownerID = playerIDs[0];
            }
        }
    }

    clearRoomTimer(room) {
        if (room && room.roundTimer) {
            clearTimeout(room.roundTimer);
            room.roundTimer = null;
        }
    }

    removePlayer(playerID) {
        const designatedRoom = this.removePlayerFromRoom(playerID);
        delete this.players[playerID]; // Remove Player KEY from  players

        return designatedRoom;
    }

    removePlayerFromRoom(playerID) {
        const designatedRoom = this.getRoomState(playerID);

        if (designatedRoom) {
            delete designatedRoom.players[playerID]; // Remove Player KEY from the room players
            this.ensureOwner(designatedRoom);
            if (designatedRoom.readyPlayers) {
                designatedRoom.readyPlayers = designatedRoom.readyPlayers.filter(id => id !== playerID);
            }
            // If room is now empty, clear timers and delete room to prevent memory leaks
            if (Object.keys(designatedRoom.players).length === 0) {
                this.clearRoomTimer(designatedRoom);
                delete this.rooms[designatedRoom.ID];
            }
        }
        if (this.players[playerID]) this.players[playerID].roomID = null;

        return designatedRoom;
    }

    createRoom(playerID) {
        let room = new Room(playerID);
        this.rooms[room.ID] = room;

        this.addPlayerToRoom(playerID, room.ID);

        return room.ID;
    }

    // Settings come from the client: keep only sane integers, falling back to the current values.
    sanitizeSettings(settings, current) {
        const pick = (value, min, max, fallback) =>
            Number.isInteger(value) && value >= min && value <= max ? value : fallback;
        const s = settings && typeof settings === 'object' ? settings : {};
        return {
            numberOfRounds: pick(s.numberOfRounds, 1, 20, current.numberOfRounds),
            numberOfLetters: pick(s.numberOfLetters, 4, 26, current.numberOfLetters),
            roundDuration: pick(s.roundDuration, 10, 300, current.roundDuration),
        };
    }

    editRoomSettings(playerID, settings) {
        let room = this.getRoomState(playerID);

        // Settings can only change before the game starts, and only by the owner
        if (room && room.ownerID === playerID && room.round === 0 && !room.inRound) {
            room.settings = this.sanitizeSettings(settings, room.settings);
        }

        return room;
    }

    addPlayerToRoom(playerID, roomID) {
        const room = this.rooms[roomID];
        const player = this.players[playerID];
        if (!room || !player) return null;

        // Leave any previous room first so the player is never listed in two rooms
        if (player.roomID && player.roomID !== roomID) this.removePlayerFromRoom(playerID);

        room.players[playerID] = this.players[playerID];
        this.players[playerID].roomID = roomID;

        this.ensureOwner(room);

        return room;
    }

    getRoomState(playerID) {
        const gameStartingPlayer = this.players[playerID];

        return gameStartingPlayer ? this.rooms[gameStartingPlayer.roomID] : null;
    }

    startGame(playerID, updateRoom, isRestart) {
        const room = this.getRoomState(playerID);

        if (!room) return;
        if (room.inRound) return; // Prevent double starting
        if (room.ownerID !== playerID) return; // Only the host starts or restarts
        if (isRestart) {
            if (room.round !== room.settings.numberOfRounds) return; // Restart only after the game ended
        } else if (room.round !== 0) {
            return; // Already started; next rounds go through ready-up or force start
        }

        if (isRestart) room.restartGame();
        room.startRound();
        updateRoom(room);

        this.clearRoomTimer(room);
        room.roundTimer = setTimeout(() => {
            this.endRound(room, updateRoom);
        }, Math.max(0, room.roundEndTime - Date.now()));

    }

    continueRound(room, updateRoom) {
        if (!room) return;
        if (room.inRound) return; // Prevent double starting
        if (room.settings.numberOfRounds === room.round) return;

        room.startRound();
        updateRoom(room);

        this.clearRoomTimer(room);
        room.roundTimer = setTimeout(() => {
            this.endRound(room, updateRoom);
        }, Math.max(0, room.roundEndTime - Date.now()));
    }

    endRound(room, updateRoom) {
        this.clearRoomTimer(room);
        room.endRound();
        updateRoom(room);

        // empty room - all players left
        if (Object.keys(room.players).length === 0) {
            delete this.rooms[room.ID];
            return;
        }

        // Timer removed, next round starts via ready up system or host override
    }

    toggleReady(playerID, updateRoom) {
        const room = this.getRoomState(playerID);
        if (!room || room.inRound) return;
        if (room.settings.numberOfRounds === room.round) return;

        if (room.readyPlayers.includes(playerID)) {
            room.readyPlayers = room.readyPlayers.filter(id => id !== playerID);
        } else {
            room.readyPlayers.push(playerID);
        }

        updateRoom(room);
        this.startIfAllReady(room, updateRoom);
    }

    // Also called when a player leaves or loses connection: the others may all be ready already
    startIfAllReady(room, updateRoom) {
        if (!room || room.inRound || room.round === 0) return;
        if (room.settings.numberOfRounds === room.round) return;
        const connectedPlayers = Object.values(room.players).filter(player => player.connected);
        if (connectedPlayers.length > 0 && connectedPlayers.every(player => room.readyPlayers.includes(player.ID))) {
            this.continueRound(room, updateRoom);
        }
    }

    forceStartNextRound(playerID, updateRoom) {
        const room = this.getRoomState(playerID);
        if (!room || room.inRound) return;
        if (room.settings.numberOfRounds === room.round) return;

        if (room.ownerID === playerID) {
            this.continueRound(room, updateRoom);
        }
    }

    async evaluateWordEntry(playerID, word, sendEvaluation, updateRoom) {
        if (typeof word !== 'string' || !word.trim()) return;

        const lowerWord = word.trim().toLowerCase();

        let reply = {
            word: lowerWord,
            definitions: null,
            result: 0,
        }

        let replied = false;
        const replyOnce = () => {
            if (replied) return;
            replied = true;
            sendEvaluation(reply);
        };

        try {
            const player = this.players[playerID];
            if (!player) {
                return replyOnce();
            }
            const room = this.rooms[player.roomID];

            if (!room || !room.inRound) {
                return replyOnce();
            }

            // Check if the word can be formed from roundLetters
            const checkWordAvailability = (word, letters) => {
                const letterCounts = {};
                letters.forEach(l => letterCounts[l] = (letterCounts[l] || 0) + 1);
                
                for (const char of word) {
                    if (!letterCounts[char]) return false;
                    letterCounts[char]--;
                }
                return true;
            };

            if (!checkWordAvailability(lowerWord, room.roundLetters)) {
                return replyOnce();
            }

            const result = await dictionaryParser.getDefinitions(this.dictionary, lowerWord);

            // Word is actually a noun
            if (result !== null) {

                reply.definitions = result.definitions;

                // First word occurence in the round
                if (!Object.prototype.hasOwnProperty.call(room.roundWordPool, lowerWord)) {
                    room.roundWordPool[lowerWord] = Object.create(null);
                    room.roundWordPool[lowerWord].players = [player.ID];
                    room.roundWordPool[lowerWord].playerNames = [player.name];
                    room.roundWordPool[lowerWord].definition = result.definitions;
                    player.addPoints(50); // Extra points for first occurence
                    player.addPoints(20 * lowerWord.length); // For the noun and its length

                    if (lowerWord.length > 4) player.addPoints(300);

                    reply.result = 2;
                } else {
                    // Noun already used
                    // the player already entered the word
                    if (room.roundWordPool[lowerWord].players.includes(player.ID)) {
                        reply.result = 0;
                    } else {
                        player.addPoints(20 * lowerWord.length); // For the noun and its length

                        if (lowerWord.length > 4) player.addPoints(300);

                        room.roundWordPool[lowerWord].players.push(player.ID);
                        if (!room.roundWordPool[lowerWord].playerNames) {
                            room.roundWordPool[lowerWord].playerNames = [];
                        }
                        room.roundWordPool[lowerWord].playerNames.push(player.name);
                        reply.result = 1;
                    }

                }
            }

            replyOnce();
            updateRoom(room);

        } catch (error) {
            console.error('evaluateWordEntry failed:', error);
            replyOnce(); // never send a second reply for the same word
        }


    }

}

module.exports = GameHandler;