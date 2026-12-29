class Player {
    constructor(playerID, name) {
        this.ID = playerID;
        this.name = name;
        this.roomID = null;
        this.points = 0;
        this.connected = true;
    }

    addPoints(points) {
        this.points += points;
    }
}

module.exports = Player;