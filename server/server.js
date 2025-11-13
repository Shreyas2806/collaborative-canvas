const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

// Serve static files
app.use(express.static(path.join(__dirname, '../client')));

// In-memory storage
const rooms = new Map();
const globalHistory = [];
let historyIndex = -1;

// Room state management
class RoomState {
  constructor(roomId) {
    this.roomId = roomId;
    this.users = new Map();
    this.drawingOperations = [];
    this.canvasState = null;
  }

  addUser(socketId, userData) {
    this.users.set(socketId, userData);
  }

  removeUser(socketId) {
    this.users.delete(socketId);
  }

  addOperation(operation) {
    this.drawingOperations.push(operation);
    // Keep only last 1000 operations for performance
    if (this.drawingOperations.length > 1000) {
      this.drawingOperations.shift();
    }
  }
}

io.on('connection', (socket) => {
  console.log(`User connected: ${socket.id}`);
  
  let currentRoom = 'default';
  let currentUser = null;

  // Initialize room if doesn't exist
  if (!rooms.has(currentRoom)) {
    rooms.set(currentRoom, new RoomState(currentRoom));
  }

  // User joins
  socket.on('user-join', (userData) => {
    currentUser = { ...userData, socketId: socket.id };
    rooms.get(currentRoom).addUser(socket.id, currentUser);
    
    // Send current users to new user
    const users = Array.from(rooms.get(currentRoom).users.values());
    socket.emit('users-list', users);
    
    // Broadcast new user to others
    socket.to(currentRoom).emit('user-joined', currentUser);
    
    // Send drawing history
    socket.emit('canvas-history', rooms.get(currentRoom).drawingOperations);
    
    socket.join(currentRoom);
    console.log(`${userData.userName} joined room ${currentRoom}`);
  });

  // Drawing events
  socket.on('draw', (data) => {
    const operation = {
      type: 'draw',
      userId: currentUser.userId,
      userName: currentUser.userName,
      data: data.data,
      timestamp: Date.now()
    };
    
    rooms.get(currentRoom).addOperation(operation);
    
    // Broadcast to all except sender
    socket.to(currentRoom).emit('draw', operation);
  });

  // Draw end (save point for undo/redo)
  socket.on('draw-end', (data) => {
    const operation = {
      type: 'draw-end',
      userId: currentUser.userId,
      data: data.data,
      timestamp: Date.now()
    };
    
    rooms.get(currentRoom).addOperation(operation);
    socket.to(currentRoom).emit('draw-end', operation);
  });

  // Cursor movement
  socket.on('cursor', (data) => {
    socket.to(currentRoom).emit('cursor', {
      ...data,
      socketId: socket.id
    });
  });

  // Undo operation
  socket.on('undo', (data) => {
    const operation = {
      type: 'undo',
      userId: currentUser.userId,
      timestamp: Date.now()
    };
    
    rooms.get(currentRoom).addOperation(operation);
    io.to(currentRoom).emit('undo', operation);
  });

  // Redo operation
  socket.on('redo', (data) => {
    const operation = {
      type: 'redo',
      userId: currentUser.userId,
      timestamp: Date.now()
    };
    
    rooms.get(currentRoom).addOperation(operation);
    io.to(currentRoom).emit('redo', operation);
  });

  // Clear canvas
  socket.on('clear', (data) => {
    const operation = {
      type: 'clear',
      userId: currentUser.userId,
      timestamp: Date.now()
    };
    
    rooms.get(currentRoom).drawingOperations = [];
    rooms.get(currentRoom).addOperation(operation);
    io.to(currentRoom).emit('clear', operation);
  });

  // Disconnect
  socket.on('disconnect', () => {
    if (currentUser) {
      rooms.get(currentRoom).removeUser(socket.id);
      socket.to(currentRoom).emit('user-left', { socketId: socket.id, userId: currentUser.userId });
      console.log(`${currentUser.userName} disconnected`);
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
