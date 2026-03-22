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
        let player = new Player(playerID, playerName);
        this.players[playerID] = player;
    }

    isPlayerRegistered(playerID) {
        return playerID in this.players;
    }

    //TODO Think of the way to persist the socket
    removePlayer(playerID) {
        const designatedRoom = this.getRoomState(playerID);

        delete designatedRoom.players[playerID]; // Remove Player KEY from the room players
        delete this.players[playerID]; // Remove Player KEY from  players

        return designatedRoom;
    }

    createRoom(playerID) {
        let room = new Room(playerID);
        this.rooms[room.ID] = room;

        this.addPlayerToRoom(playerID, room.ID);

        return room.ID;
    }

    editRoomSettings(playerID, settings) {
        let room = this.getRoomState(playerID);

        if (room.ownerID === playerID) room.settings = settings;

        return room;
    }

    addPlayerToRoom(playerID, roomID) {
        this.rooms[roomID].players[playerID] = this.players[playerID];
        this.players[playerID].roomID = roomID;

        return this.rooms[roomID];
    }

    getRoomState(playerID) {
        const gameStartingPlayer = this.players[playerID];

        return gameStartingPlayer ? this.rooms[gameStartingPlayer.roomID] : null;
    }

    startGame(playerID, updateRoom, isRestart) {
        const room = this.getRoomState(playerID);

        if (!room) return;
        if (room.inRound) return; // Prevent double starting

        if (isRestart) room.restartGame();
        room.startRound();
        updateRoom(room);

        setTimeout(() => {
            this.endRound(room, updateRoom);
        }, room.roundEndTime - Date.now())

    }

    continueRound(room, updateRoom) {
        if (!room) return;

        room.startRound();
        updateRoom(room);

        setTimeout(() => {
            this.endRound(room, updateRoom);
        }, room.roundEndTime - Date.now())
    }

    endRound(room, updateRoom) {

        room.endRound();
        updateRoom(room);

        // empty room - all players left
        if (Object.keys(room.players).length === 0) {
            delete this.rooms[room.ID]
            return;
        }

        // if rounds left, start again in set seconds
        if (room.settings.numberOfRounds > room.round) {

            setTimeout(() => {
                this.continueRound(room, updateRoom);
            }, room.roundNextStart - Date.now()) // pause between rounds

        }
    }

    async evaluateWordEntry(playerID, word, sendEvaluation, updateRoom) {

        const lowerWord = word.toLowerCase();

        let reply = {
            word: lowerWord,
            definitions: null,
            result: 0,
        }

        try {
            const player = this.players[playerID];
            if (!player) {
                return sendEvaluation(reply);
            }
            const room = this.rooms[player.roomID];

            if (!room || !room.inRound) {
                return sendEvaluation(reply);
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
                return sendEvaluation(reply);
            }

            const result = await dictionaryParser.getDefinitions(this.dictionary, lowerWord);

            // Word is actually a noun
            if (result !== null) {

                reply.definitions = result.definitions;

                // First word occurence in the round
                if (!Object.prototype.hasOwnProperty.call(room.roundWordPool, lowerWord)) {
                    room.roundWordPool[lowerWord] = Object.create(null);
                    room.roundWordPool[lowerWord].players = [player.ID];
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
                        reply.result = 1;
                    }

                }
            }

            sendEvaluation(reply);
            updateRoom(room);

        } catch (error) {
            sendEvaluation(reply);
        }


    }

}

module.exports = GameHandler;