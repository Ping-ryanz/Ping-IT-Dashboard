const express = require('express');
const router = express.Router();
const DeviceReconciliation = require('../services/deviceReconciliation');
const { pool } = require('../config/database');
const { acquireSyncLock, releaseSyncLock } = require('../config/redis');
const logger = require('../utils/logger');

// Trigger manual sync (shares the lock with the scheduler so they never overlap)
router.post('/sync', async (req, res) => {
  const locked = await acquireSyncLock();
  if (!locked) {
    return res.status(409).json({ error: 'A sync is already in progress' });
  }
  try {
    const reconciliation = new DeviceReconciliation();
    const devices = await reconciliation.syncAllDevices(req.io);
    res.json({
      success: true,
      devices_synced: devices.length,
      compliant: devices.filter((d) => d.compliance_status === 'compliant').length,
      non_compliant: devices.filter((d) => d.compliance_status === 'non-compliant').length,
    });
  } catch (error) {
    logger.error('Sync error:', error.message);
    res.status(500).json({ error: error.message });
  } finally {
    await releaseSyncLock();
  }
});

// Get sync logs
router.get('/sync-logs', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM sync_logs ORDER BY created_at DESC LIMIT 50'
    );
    res.json(result.rows);
  } catch (error) {
    logger.error('Error fetching sync logs:', error.message);
    res.status(500).json({ error: error.message });
  }
});

// Get sync status
router.get('/sync-status', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM sync_logs ORDER BY created_at DESC LIMIT 1'
    );
    if (result.rows.length === 0) {
      return res.json({ status: 'never', message: 'No syncs have been performed yet' });
    }
    const lastSync = result.rows[0];
    res.json({
      status: lastSync.status,
      last_sync: lastSync.created_at,
      device_count: lastSync.device_count,
      compliant_count: lastSync.compliant_count,
      non_compliant_count: lastSync.non_compliant_count,
      duration_ms: lastSync.sync_end && lastSync.sync_start
        ? Math.round(new Date(lastSync.sync_end) - new Date(lastSync.sync_start))
        : null,
    });
  } catch (error) {
    logger.error('Error fetching sync status:', error.message);
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
