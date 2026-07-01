const { createClient } = require('redis');
const logger = require('../utils/logger');

const LOCK_KEY = 'ping:sync:lock';
let client = null;
let connected = false;
let localLock = false; // fallback when Redis is not available

async function getClient() {
  if (client) return client;
  client = createClient({
    socket: {
      host: process.env.REDIS_HOST || 'localhost',
      port: parseInt(process.env.REDIS_PORT || '6379', 10),
    },
    password: process.env.REDIS_PASSWORD || undefined,
  });
  client.on('error', (err) => {
    if (connected) logger.warn('Redis error', err.message);
    connected = false;
  });
  try {
    await client.connect();
    connected = true;
    logger.info('Redis connected');
  } catch (err) {
    logger.warn('Redis unavailable, using in-process sync lock:', err.message);
    connected = false;
  }
  return client;
}

// Acquire a lock so a manual sync and a scheduled sync can never overlap.
// ttlSeconds auto-releases the lock if a process dies mid-sync.
async function acquireSyncLock(ttlSeconds = 600) {
  await getClient();
  if (!connected) {
    if (localLock) return false;
    localLock = true;
    return true;
  }
  const res = await client.set(LOCK_KEY, '1', { NX: true, EX: ttlSeconds });
  return res === 'OK';
}

async function releaseSyncLock() {
  if (!connected) {
    localLock = false;
    return;
  }
  await client.del(LOCK_KEY);
}

async function close() {
  if (client && connected) await client.quit();
}

module.exports = { getClient, acquireSyncLock, releaseSyncLock, close };
