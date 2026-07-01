const axios = require('axios');
const logger = require('../../utils/logger');
const { subsetFor } = require('./mockData');
const { graphToken } = require('./entra');

const USE_MOCK = process.env.USE_MOCK_DATA === 'true';

function normalize(raw) {
  return {
    deviceName: raw.deviceName,
    osType: raw.operatingSystem || null,
    osVersion: raw.osVersion || null,
    serialNumber: raw.serialNumber || null,
    macAddress: raw.wiFiMacAddress || null,
    lastSeen: raw.lastSyncDateTime || null,
  };
}

async function fetchDevices() {
  if (USE_MOCK) return subsetFor(4, 12); // ~88% coverage in mock
  try {
    const token = await graphToken('INTUNE');
    const res = await axios.get(
      'https://graph.microsoft.com/v1.0/deviceManagement/managedDevices',
      { headers: { Authorization: `Bearer ${token}` }, params: { $top: 500 } }
    );
    return (res.data.value || []).map(normalize);
  } catch (err) {
    logger.error('Intune fetch failed:', err.response?.status, err.message);
    throw new Error(`Intune: ${err.message}`);
  }
}

module.exports = { source: 'intune', fetchDevices };
