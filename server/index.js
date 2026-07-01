require('dotenv').config();
const http = require('http');
const path = require('path');
const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const { Server } = require('socket.io');

const logger = require('./utils/logger');
const { initDb, pool } = require('./config/database');
const { close: closeRedis } = require('./config/redis');
const { initializeScheduler } = require('./scheduler/syncScheduler');
const apiKeyAuth = require('./middleware/auth');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: process.env.CLIENT_ORIGIN || '*' } });

app.use(cors({ origin: process.env.CLIENT_ORIGIN || '*' }));
app.use(bodyParser.json());

// Make Socket.io available to routes (apis.js sync route calls req.io).
app.use((req, _res, next) => {
  req.io = io;
  next();
});

// Health check (unauthenticated, for load balancers / docker)
app.get('/health', (_req, res) => res.json({ status: 'ok' }));

// Protected API routes
app.use('/api/devices', apiKeyAuth, require('./routes/devices'));
app.use('/api', apiKeyAuth, require('./routes/apis'));

// Serve the built client in production
if (process.env.NODE_ENV === 'production') {
  const clientBuild = path.join(__dirname, '..', 'client', 'build');
  app.use(express.static(clientBuild));
  app.get('*', (_req, res) => res.sendFile(path.join(clientBuild, 'index.html')));
}

io.on('connection', (socket) => {
  logger.debug('Client connected', socket.id);
  socket.on('disconnect', () => logger.debug('Client disconnected', socket.id));
});

const PORT = process.env.PORT || 5000;

async function start() {
  try {
    await initDb();
    initializeScheduler(io);
    server.listen(PORT, () => logger.info(`Server listening on :${PORT}`));
  } catch (err) {
    logger.error('Failed to start server:', err.message);
    process.exit(1);
  }
}

async function shutdown() {
  logger.info('Shutting down...');
  server.close();
  await closeRedis().catch(() => {});
  await pool.end().catch(() => {});
  process.exit(0);
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

start();

module.exports = { app, server };
