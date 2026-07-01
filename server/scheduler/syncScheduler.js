const cron = require('node-cron');
const DeviceReconciliation = require('../services/deviceReconciliation');
const { acquireSyncLock, releaseSyncLock } = require('../config/redis');
const logger = require('../utils/logger');

const initializeScheduler = (io) => {
  const reconciliation = new DeviceReconciliation();
  const expr = process.env.SYNC_CRON || '*/5 * * * *';

  cron.schedule(expr, async () => {
    // Shared lock with the manual /api/sync route so the two can never overlap.
    const locked = await acquireSyncLock();
    if (!locked) {
      logger.info('[Scheduler] Sync already running, skipping');
      return;
    }
    logger.info('[Scheduler] Running scheduled sync...');
    try {
      await reconciliation.syncAllDevices(io);
    } catch (error) {
      logger.error('[Scheduler] Sync failed:', error.message);
      if (io) io.emit('sync_error', { timestamp: new Date().toISOString(), error: error.message });
    } finally {
      await releaseSyncLock();
    }
  });

  logger.info(`Sync scheduler initialized (cron: ${expr})`);
};

module.exports = { initializeScheduler };
