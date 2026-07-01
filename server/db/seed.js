require('dotenv').config();
const { initDb, pool } = require('../config/database');
const DeviceReconciliation = require('../services/deviceReconciliation');
const logger = require('../utils/logger');

// Populates the database with one reconciliation pass. With USE_MOCK_DATA=true
// this gives you a full dashboard to look at without any real credentials.
(async () => {
  try {
    await initDb();
    const devices = await new DeviceReconciliation().syncAllDevices(null);
    logger.info(`Seed complete: ${devices.length} devices`);
  } catch (err) {
    logger.error('Seed failed:', err.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
})();
