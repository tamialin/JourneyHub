import express from 'express';
import cors from 'cors';
import http from 'http';
import { Server } from 'socket.io';
import dotenv from 'dotenv';

dotenv.config();

import authRoutes from './routes/auth';
import groupRoutes from './routes/groups';
import postRoutes from './routes/posts';
import vocabularyRoutes from './routes/vocabulary';
import activityRoutes from './routes/activities';
import gameRoutes from './routes/games';
import notificationRoutes from './routes/notifications';
import { setupGameSocket } from './socket/gameSocket';

const app = express();
const server = http.createServer(app);

// Socket.IO
const io = new Server(server, {
  cors: {
    origin: process.env.CLIENT_URL || 'http://localhost:3000',
    methods: ['GET', 'POST'],
  },
});

// Middleware
app.use(cors({
  origin: process.env.CLIENT_URL || 'http://localhost:3000',
  credentials: true,
}));
app.use(express.json());

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/groups', groupRoutes);
app.use('/api/posts', postRoutes);
app.use('/api/vocabulary', vocabularyRoutes);
app.use('/api/activities', activityRoutes);
app.use('/api/games', gameRoutes);
app.use('/api/notifications', notificationRoutes);

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', name: 'JourneyHub API', version: '1.0.0' });
});

// Setup Socket.IO
setupGameSocket(io);

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`
╔══════════════════════════════════════════╗
║     JourneyHub 旅學互動平台 API Server    ║
║     Running on port ${PORT}                  ║
╚══════════════════════════════════════════╝
  `);
});
