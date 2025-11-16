require('dotenv').config();
const path = require('path');
const express = require('express');
const session = require('express-session');

const adminRoutes = require('./src/routes/admin');
const sessionRoutes = require('./src/routes/session');

const app = express();

// Views and static
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'src', 'views'));
app.use(express.static(path.join(__dirname, 'public')));

// Body parsers
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

// Sessions (in-memory for MVP; move to a store for production)
app.use(
  session({
    name: 'ls.sid',
    secret: process.env.SESSION_SECRET || 'dev-secret',
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true }
  })
);

// Global locals for views
app.use((req, res, next) => {
  res.locals.admin = req.session.admin || null;
  next();
});

// Routes
app.get('/', (req, res) => {
  res.render('index');
});
app.use('/admin', adminRoutes);
app.use('/s', sessionRoutes);

// 404
app.use((req, res) => {
  res.status(404).render('404', { message: 'Not Found' });
});

// Attach Socket.IO for signaling and chat
const http = require('http');
const { Server } = require('socket.io');
const server = http.createServer(app);
const io = new Server(server);

const { getSessionBySlug } = require('./src/models/sessionModel');
const { addMessage, getRecentMessages } = require('./src/models/chatModel');
const { updateViewerCount, incrementMessageCount } = require('./src/models/statsModel');

// In-memory room state: slug -> { hostId, chatMuted, participants: Map(socketId -> {name, role}), sessionId }
const rooms = {};

io.on('connection', (socket) => {
  socket.on('join', async ({ slug, role, displayName, accessCode }) => {
    const sess = await getSessionBySlug(slug);
    if (!sess) return socket.emit('error', { message: 'Session not found' });

    // Validate viewer access code
    if (role === 'viewer') {
      if (!accessCode || accessCode.trim().toUpperCase() !== (sess.access_code || '').toUpperCase()) {
        return socket.emit('error', { message: 'Invalid access code' });
      }
    }

    socket.join(slug);

    if (!rooms[slug]) rooms[slug] = { hostId: null, chatMuted: false, participants: new Map(), sessionId: sess.id };
    rooms[slug].participants.set(socket.id, { name: displayName || 'Guest', role });

    if (role === 'host') rooms[slug].hostId = socket.id;

    // Send recent chat to the joining socket
    try {
      const recent = await getRecentMessages(sess.id, 50);
      socket.emit('chat:init', recent);
    } catch {}

    const participants = Array.from(rooms[slug].participants).map(([id, info]) => ({ id, ...info }));
    io.to(slug).emit('presence:update', participants);

    // Update metrics: viewer count
    const viewerCount = participants.filter(p => p.role === 'viewer').length;
    updateViewerCount(sess.id, viewerCount).catch(() => {});
  });

  // WebRTC signaling
  socket.on('webrtc:offer', ({ slug, to, sdp }) => {
    io.to(to).emit('webrtc:offer', { from: socket.id, sdp });
  });

  socket.on('webrtc:answer', ({ slug, to, sdp }) => {
    io.to(to).emit('webrtc:answer', { from: socket.id, sdp });
  });

  socket.on('webrtc:ice', ({ slug, to, candidate }) => {
    io.to(to).emit('webrtc:ice', { from: socket.id, candidate });
  });

  // Chat
  socket.on('chat:message', async ({ slug, message }) => {
    const room = rooms[slug];
    if (!room || room.chatMuted) return;
    const author = room.participants.get(socket.id)?.name || 'Guest';
    io.to(slug).emit('chat:message', { from: socket.id, author, message });

    // Persist chat and increment stats
    try {
      await addMessage(room.sessionId, author, message);
      await incrementMessageCount(room.sessionId);
    } catch {}
  });

  // Admin controls
  socket.on('control:chatMute', ({ slug, mute }) => {
    const room = rooms[slug];
    if (room && room.hostId === socket.id) {
      room.chatMuted = !!mute;
      io.to(slug).emit('control:chatMute', { mute: room.chatMuted });
    }
  });

  socket.on('control:av', ({ slug, targetId, audio, video }) => {
    const room = rooms[slug];
    if (room && room.hostId === socket.id) {
      io.to(targetId).emit('control:av', { audio, video });
    }
  });

  socket.on('control:kick', ({ slug, targetId }) => {
    const room = rooms[slug];
    if (room && room.hostId === socket.id) {
      io.to(targetId).emit('control:kick');
    }
  });

  // Cleanup on disconnect
  socket.on('disconnecting', () => {
    const joinedRooms = Array.from(socket.rooms).filter((r) => r !== socket.id);
    joinedRooms.forEach((slug) => {
      const room = rooms[slug];
      if (!room) return;
      room.participants.delete(socket.id);
      if (room.hostId === socket.id) room.hostId = null;
      const participants = Array.from(room.participants).map(([id, info]) => ({ id, ...info }));
      io.to(slug).emit('presence:update', participants);

      const viewerCount = participants.filter(p => p.role === 'viewer').length;
      updateViewerCount(room.sessionId, viewerCount).catch(() => {});
    });
  });
});

// Start server with Socket.IO
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Live Stream app running on http://localhost:${PORT}`);
});