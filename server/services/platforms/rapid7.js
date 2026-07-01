const axios = require('axios');
const logger = require('../../utils/logger');
const { subsetFor } = require('./mockData');

const USE_MOCK = process.env.USE_MOCK_DATA === 'true';

function normalize(raw) {
  return {
    deviceName: raw.hostName || raw.host || raw.name,
    osType: raw.os || raw.operatingSystem || null,
    osVersion: raw.osVersion || null,
    serialNumber: raw.serialNumber || null,
    macAddress: (raw.mac && raw.mac[0]) || raw.macAddress || null,
    lastSeen: raw.lastScanDate || raw.lastSeen || null,
  };
}

async function fetchDevices() {
  if (USE_MOCK) return subsetFor(2, 29); // ~71% coverage in mock
  try {
    const base = process.env.RAPID7_API_URL;
    const res = await axios.get(`${base}/api/3/assets`, {
      headers: { 'X-Api-Key': process.env.RAPID7_API_KEY, Accept: 'application/json' },
      params: { size: 500 },
    });
    return (res.data.resources || []).map(normalize);
  } catch (err) {
    logger.error('Rapid7 fetch failed:', err.response?.status, err.message);
    throw new Error(`Rapid7: ${err.message}`);
  }
}

module.exports = { source: 'rapid7', fetchDevices };
