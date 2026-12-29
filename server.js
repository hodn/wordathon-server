const express = require('express');
const app = express();
const httpServer = require("http").createServer(app);
const io = require("socket.io")(httpServer, {
  cors: {
    methods: ["GET", "POST"]
  }
});
const port = process.env.PORT || 3001;
const GameHandler = require("./utils/game/GameHandler");
const dictionaryParser = require("./utils/dictionary/dictionaryParser");
const dictionary = dictionaryParser.loadDictionary();
const gh = new GameHandler(dictionary);

// Health check endpoint for Render spin-down prevention & monitoring
app.get("/health", (req, res) => {
  res.status(200).send("OK");
});

httpServer.listen(port, () => {
  console.log(`Example app listening at http://localhost:${port}`)
})

// Helper to safely emit room state to a room
const safeUpdateRoom = (room) => {
  if (room && room.ID) {
    io.to(room.ID).emit("updateRoom", room);
  }
};

// New player (socket, device) has connected to the game
io.on('connection', (rawSocket) => {
  
  const playerID = rawSocket.id;

  // An exception thrown in a socket handler is uncaught and kills the whole process,
  // ending every game on the server. Catch and log it per handler instead.
  const socket = {
    on: (event, handler) => rawSocket.on(event, (...args) => {
      try {
        const result = handler(...args);
        if (result && typeof result.catch === 'function') {
          result.catch(err => console.error(`Error in "${event}" handler:`, err));
        }
      } catch (err) {
        console.error(`Error in "${event}" handler:`, err);
      }
    }),
    join: (roomID) => rawSocket.join(roomID),
    emit: (...args) => rawSocket.emit(...args),
  };

  // Player joins the game server
  socket.on("registerPlayer", (playerName) => {
    gh.registerPlayer(playerID, playerName);
  })

  // Player creates and joins a room
  socket.on("createRoom", () => {
    if (!gh.isPlayerRegistered(playerID)) return;
    const previousRoom = gh.getRoomState(playerID);
    const roomID = gh.createRoom(playerID);
    if (previousRoom) {
      rawSocket.leave(previousRoom.ID);
      safeUpdateRoom(previousRoom);
    }
    const initializedRoom = gh.addPlayerToRoom(playerID, roomID);
    socket.join(initializedRoom.ID);
    io.to(initializedRoom.ID).emit("updateRoom", initializedRoom);
  })

  // Player joins room
  socket.on("joinRoom", (roomID) => {
    const previousRoom = gh.getRoomState(playerID);
    const joinedRoom = gh.addPlayerToRoom(playerID, roomID);
    if (joinedRoom) {
      if (previousRoom && previousRoom !== joinedRoom) {
        rawSocket.leave(previousRoom.ID);
        safeUpdateRoom(previousRoom);
      }
      socket.join(joinedRoom.ID);
      io.to(joinedRoom.ID).emit("updateRoom", joinedRoom); // alerts the whole room
    } else {
      socket.emit("roomNotFound");
    }
  })

  // Gets the latest room state
  // Always this socket's own player: never trust a player ID sent by the client
  socket.on("getRoomState", () => {
    const room = gh.getRoomState(playerID);
    socket.emit("updateRoom", room); // only to player that requested - getter
  })

  // Edits the settings of the room (owner only, before the game starts)
  socket.on("editRoomSettings", (settings) => {
    const room = gh.editRoomSettings(playerID, settings);
    socket.emit("updateRoom", room); // only to player that requested - getter
  })

  // The game (room) is started by the player who had created it 
  // EMITS Room instances on start/end round, end game
  socket.on("startGame", (settings) => {
    gh.editRoomSettings(playerID, settings);
    gh.startGame(playerID, safeUpdateRoom, false);
  })
  
  // Restart the game after it finished
  socket.on("restartGame", () => {
    gh.startGame(playerID, safeUpdateRoom, true);
  })

  // Player toggles ready state
  socket.on("toggleReady", () => {
    gh.toggleReady(playerID, safeUpdateRoom);
  })

  // Host forces next round start
  socket.on("forceStartNextRound", () => {
    gh.forceStartNextRound(playerID, safeUpdateRoom);
  })

  socket.on("evaluateWordEntry", (word) => {
    const sendEvaluation = (result) => io.to(playerID).emit("evaluationReply", result);
    gh.evaluateWordEntry(playerID, word, sendEvaluation, safeUpdateRoom);
  })

 // Player leaves the site
  socket.on('disconnect', () => {
    
    // If the player is registered, remove him from the game list
    if (gh.isPlayerRegistered(playerID)) {
      const room = gh.removePlayer(playerID);
      if (room) {
        safeUpdateRoom(room); // if there are still players in the room, update it
        gh.startIfAllReady(room, safeUpdateRoom); // the players left may all be ready
      }
    }
  });
});






