import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import { v4 as uuidv4 } from 'uuid';

const app = express();
const server = createServer(app);
const io = new Server(server, {
  cors: {
    origin: "http://localhost:5173",
    methods: ["GET", "POST"]
  }
});

// In-memory storage
const rooms = new Map();
const users = new Map();

// Room structure: { id, name, messages: [], users: Set() }
// Room structure: { id, name, messages: [], users: Set(), admin: string, userList: Map() }
// Message structure: { id, userId, username, content, timestamp, roomId, edited: boolean, editedAt?: string, replyTo?: string, hiddenFor?: Set() }
// Message structure: { id, userId, username, content, timestamp, roomId, edited: boolean, editedAt?: string, replyTo?: string, hiddenFor?: Set(), type?: 'text' | 'image', imageUrl?: string, fileName?: string }
// Message structure: { id, userId, username, content, timestamp, roomId, edited: boolean, editedAt?: string, replyTo?: string, hiddenFor?: Set(), type?: 'text' | 'image', imageUrl?: string, fileName?: string, fileSize?: number, fileType?: string }
// UserList structure: Map<socketId, { username, joinedAt }>

io.on('connection', (socket) => {
  console.log('User connected:', socket.id);

  socket.on('create-room', (data) => {
    const roomId = uuidv4().slice(0, 8);
    const room = {
      id: roomId,
      name: data.roomName || `Room ${roomId}`,
      messages: [],
      users: new Set(),
      admin: socket.id,
      userList: new Map()
    };
    
    rooms.set(roomId, room);
    socket.emit('room-created', { roomId, roomName: room.name });
    console.log(`Room created: ${roomId}`);
  });

  socket.on('join-room', (data) => {
    const { roomId, username } = data;
    const room = rooms.get(roomId);
    
    if (!room) {
      socket.emit('join-error', { message: 'Room not found' });
      return;
    }

    // Leave previous room if any
    const previousRoom = users.get(socket.id)?.roomId;
    if (previousRoom) {
      socket.leave(previousRoom);
      const prevRoom = rooms.get(previousRoom);
      if (prevRoom) {
        prevRoom.users.delete(socket.id);
        socket.to(previousRoom).emit('user-left', { 
          username: users.get(socket.id)?.username,
          userCount: prevRoom.users.size 
        });
      }
    }

    // Join new room
    socket.join(roomId);
    room.users.add(socket.id);
    room.userList.set(socket.id, {
      username,
      joinedAt: new Date().toISOString()
    });
    users.set(socket.id, { username, roomId });

    socket.emit('join-success', { 
      roomId, 
      roomName: room.name,
      messages: room.messages.filter(msg => !msg.hiddenFor || !msg.hiddenFor.has(socket.id)),
      userCount: room.users.size,
      isAdmin: room.admin === socket.id,
      userList: Array.from(room.userList.entries()).map(([id, data]) => ({
        id,
        username: data.username,
        joinedAt: data.joinedAt,
        isAdmin: room.admin === id
      }))
    });

    socket.to(roomId).emit('user-joined', { 
      username,
      userCount: room.users.size,
      userList: Array.from(room.userList.entries()).map(([id, data]) => ({
        id,
        username: data.username,
        joinedAt: data.joinedAt,
        isAdmin: room.admin === id
      }))
    });

    console.log(`${username} joined room: ${roomId}`);
  });

  socket.on('send-message', (data) => {
    const user = users.get(socket.id);
    if (!user) return;

    const room = rooms.get(user.roomId);
    if (!room) return;

    const message = {
      id: uuidv4(),
      userId: socket.id,
      username: user.username,
      content: data.message,
      timestamp: new Date().toISOString(),
      roomId: user.roomId,
      edited: false,
      replyTo: data.replyTo || null,
      type: data.type || 'text',
      imageUrl: data.imageUrl || null,
      fileName: data.fileName || null,
      fileSize: data.fileSize || null,
      fileType: data.fileType || null
    };

    room.messages.push(message);
    io.to(user.roomId).emit('new-message', message);
  });

  socket.on('edit-message', (data) => {
    const user = users.get(socket.id);
    if (!user) return;

    const room = rooms.get(user.roomId);
    if (!room) return;

    const messageIndex = room.messages.findIndex(msg => 
      msg.id === data.messageId && msg.userId === socket.id
    );

    if (messageIndex !== -1) {
      room.messages[messageIndex].content = data.newContent;
      room.messages[messageIndex].edited = true;
      room.messages[messageIndex].editedAt = new Date().toISOString();
      
      io.to(user.roomId).emit('message-edited', {
        messageId: data.messageId,
        newContent: data.newContent,
        edited: true,
        editedAt: room.messages[messageIndex].editedAt
      });
    }
  });

  socket.on('unsend-message', (data) => {
    const user = users.get(socket.id);
    if (!user) return;

    const room = rooms.get(user.roomId);
    if (!room) return;

    const messageIndex = room.messages.findIndex(msg => 
      msg.id === data.messageId && msg.userId === socket.id
    );

    if (messageIndex !== -1) {
      room.messages.splice(messageIndex, 1);
      io.to(user.roomId).emit('message-unsent', { messageId: data.messageId });
    }
  });

  socket.on('delete-message-for-me', (data) => {
    const user = users.get(socket.id);
    if (!user) return;

    const room = rooms.get(user.roomId);
    if (!room) return;

    const message = room.messages.find(msg => msg.id === data.messageId);
    if (message) {
      if (!message.hiddenFor) {
        message.hiddenFor = new Set();
      }
      message.hiddenFor.add(socket.id);
      
      socket.emit('message-hidden', { messageId: data.messageId });
    }
  });

  socket.on('typing', (data) => {
    const user = users.get(socket.id);
    if (!user) return;

    socket.to(user.roomId).emit('user-typing', {
      username: user.username,
      isTyping: data.isTyping
    });
  });

  socket.on('get-room-info', () => {
    const user = users.get(socket.id);
    if (!user) return;

    const room = rooms.get(user.roomId);
    if (!room) return;

    socket.emit('room-info', {
      roomId: room.id,
      roomName: room.name,
      userCount: room.users.size,
      isAdmin: room.admin === socket.id,
      userList: Array.from(room.userList.entries()).map(([id, data]) => ({
        id,
        username: data.username,
        joinedAt: data.joinedAt,
        isAdmin: room.admin === id
      }))
    });
  });

  socket.on('kick-user', (data) => {
    const user = users.get(socket.id);
    if (!user) return;

    const room = rooms.get(user.roomId);
    if (!room || room.admin !== socket.id) return;

    const targetSocket = data.userId;
    if (targetSocket === socket.id) return; // Can't kick yourself

    // Remove user from room
    room.users.delete(targetSocket);
    room.userList.delete(targetSocket);
    
    // Notify the kicked user
    io.to(targetSocket).emit('kicked-from-room', {
      roomName: room.name,
      kickedBy: user.username
    });

    // Force disconnect from room
    const kickedSocket = io.sockets.sockets.get(targetSocket);
    if (kickedSocket) {
      kickedSocket.leave(user.roomId);
    }

    // Clean up user data
    users.delete(targetSocket);

    // Notify remaining users
    const kickedUser = room.userList.get(targetSocket);
    socket.to(user.roomId).emit('user-kicked', {
      username: kickedUser?.username || 'Unknown',
      kickedBy: user.username,
      userCount: room.users.size,
      userList: Array.from(room.userList.entries()).map(([id, data]) => ({
        id,
        username: data.username,
        joinedAt: data.joinedAt,
        isAdmin: room.admin === id
      }))
    });
  });

  socket.on('disconnect', () => {
    const user = users.get(socket.id);
    if (user) {
      const room = rooms.get(user.roomId);
      if (room) {
        room.users.delete(socket.id);
        room.userList.delete(socket.id);
        socket.to(user.roomId).emit('user-left', {
          username: user.username,
          userCount: room.users.size,
          userList: Array.from(room.userList.entries()).map(([id, data]) => ({
            id,
            username: data.username,
            joinedAt: data.joinedAt,
            isAdmin: room.admin === id
          }))
        });

        // Clean up empty rooms
        if (room.users.size === 0) {
          rooms.delete(user.roomId);
          console.log(`Room ${user.roomId} deleted (empty)`);
        } else if (room.admin === socket.id && room.users.size > 0) {
          // Transfer admin to next user if admin leaves
          const nextAdmin = Array.from(room.users)[0];
          room.admin = nextAdmin;
          socket.to(user.roomId).emit('admin-changed', {
            newAdminId: nextAdmin,
            newAdminUsername: room.userList.get(nextAdmin)?.username || 'Unknown'
          });
        }
      }
      users.delete(socket.id);
    }
    console.log('User disconnected:', socket.id);
  });
});

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});