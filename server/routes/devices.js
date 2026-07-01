const express = require('express');
const router = express.Router();
const { pool } = require('../config/database');
const {
  groupDevicesByCompliance,
  getComplianceByApp,
  countByMissingApps
} = require('../utils/complianceHelper');

// Get all devices with compliance info
router.get('/', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT 
        d.*,
        dc.compliance_status,
        dc.has_sophos,
        dc.has_rapid7,
        dc.has_entra,
        dc.has_intune,
        dc.has_ninjaone,
        dc.missing_apps
      FROM devices d
      LEFT JOIN device_compliance dc ON d.id = dc.device_id
      ORDER BY d.device_name ASC
    `);
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching devices:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get compliant devices
router.get('/compliant', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT 
        d.*,
        dc.compliance_status
      FROM devices d
      LEFT JOIN device_compliance dc ON d.id = dc.device_id
      WHERE dc.compliance_status = 'compliant'
      ORDER BY d.device_name ASC
    `);
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching compliant devices:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get non-compliant devices grouped by missing apps
router.get('/non-compliant', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT 
        d.*,
        dc.compliance_status,
        dc.has_sophos,
        dc.has_rapid7,
        dc.has_entra,
        dc.has_intune,
        dc.has_ninjaone,
        dc.missing_apps
      FROM devices d
      LEFT JOIN device_compliance dc ON d.id = dc.device_id
      WHERE dc.compliance_status = 'non-compliant'
      ORDER BY d.device_name ASC
    `);
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching non-compliant devices:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get devices grouped by missing apps
router.get('/grouped/by-missing-apps', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT 
        dc.missing_apps,
        COUNT(*) as device_count,
        array_agg(
          json_build_object(
            'id', d.id,
            'device_name', d.device_name,
            'os_type', d.os_type,
            'has_sophos', dc.has_sophos,
            'has_rapid7', dc.has_rapid7,
            'has_entra', dc.has_entra,
            'has_intune', dc.has_intune,
            'has_ninjaone', dc.has_ninjaone
          )
        ) as devices
      FROM devices d
      LEFT JOIN device_compliance dc ON d.id = dc.device_id
      WHERE dc.compliance_status = 'non-compliant'
      GROUP BY dc.missing_apps
      ORDER BY device_count DESC
    `);
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching grouped devices:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get device by ID
router.get('/:id', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT 
        d.*,
        dc.compliance_status,
        dc.has_sophos,
        dc.has_rapid7,
        dc.has_entra,
        dc.has_intune,
        dc.has_ninjaone,
        dc.missing_apps
      FROM devices d
      LEFT JOIN device_compliance dc ON d.id = dc.device_id
      WHERE d.id = $1
    `, [req.params.id]);
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Device not found' });
    }
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error fetching device:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get compliance summary with detailed breakdown
router.get('/summary/stats', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT 
        COUNT(*) as total_devices,
        SUM(CASE WHEN dc.compliance_status = 'compliant' THEN 1 ELSE 0 END) as compliant_count,
        SUM(CASE WHEN dc.compliance_status = 'non-compliant' THEN 1 ELSE 0 END) as non_compliant_count,
        ROUND(100.0 * SUM(CASE WHEN dc.compliance_status = 'compliant' THEN 1 ELSE 0 END) / NULLIF(COUNT(*), 0), 2) as compliance_percentage,
        SUM(CASE WHEN dc.has_sophos THEN 1 ELSE 0 END) as sophos_count,
        SUM(CASE WHEN dc.has_rapid7 THEN 1 ELSE 0 END) as rapid7_count,
        SUM(CASE WHEN dc.has_entra THEN 1 ELSE 0 END) as entra_count,
        SUM(CASE WHEN dc.has_intune THEN 1 ELSE 0 END) as intune_count,
        SUM(CASE WHEN dc.has_ninjaone THEN 1 ELSE 0 END) as ninjaone_count
      FROM devices d
      LEFT JOIN device_compliance dc ON d.id = dc.device_id
    `);
    
    const stats = result.rows[0];
    const total = stats.total_devices || 1;
    
    // Add per-app percentages
    stats.sophos_percentage = parseFloat(((stats.sophos_count / total) * 100).toFixed(2));
    stats.rapid7_percentage = parseFloat(((stats.rapid7_count / total) * 100).toFixed(2));
    stats.entra_percentage = parseFloat(((stats.entra_count / total) * 100).toFixed(2));
    stats.intune_percentage = parseFloat(((stats.intune_count / total) * 100).toFixed(2));
    stats.ninjaone_percentage = parseFloat(((stats.ninjaone_count / total) * 100).toFixed(2));
    
    res.json(stats);
  } catch (error) {
    console.error('Error fetching compliance summary:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get breakdown by missing apps count
router.get('/summary/missing-apps-breakdown', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT 
        dc.missing_apps,
        COUNT(*) as device_count,
        ROUND(100.0 * COUNT(*) / (SELECT COUNT(*) FROM device_compliance WHERE compliance_status = 'non-compliant'), 2) as percentage
      FROM device_compliance dc
      WHERE dc.compliance_status = 'non-compliant'
      GROUP BY dc.missing_apps
      ORDER BY device_count DESC
    `);
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching missing apps breakdown:', error);
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
