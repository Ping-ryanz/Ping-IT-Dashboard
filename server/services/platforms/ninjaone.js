const axios = require('axios');
const logger = require('../../utils/logger');
const { subsetFor } = require('./mockData');

const USE_MOCK = process.env.USE_MOCK_DATA === 'true';

function normalize(raw) {
  return {
    deviceName: raw.systemName || raw.displayName || raw.dnsName,
    osType: raw.os?.name || null,
    osVersion: raw.os?.buildNumber || null,
    serialNumber: raw.system?.serialNumber || null,
    macAddress: (raw.ipAddresses && raw.macAddresses && raw.macAddresses[0]) || null,
    lastSeen: raw.lastContact ? new Date(raw.lastContact * 1000).toISOString() : null,
  };
}

async function getToken() {
  const res = await axios.post(
    `${process.env.NINJAONE_API_URL}/oauth/token`,
    new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: process.env.NINJAONE_CLIENT_ID || process.env.NINJAONE_API_KEY,
      client_secret: process.env.NINJAONE_CLIENT_SECRET || process.env.NINJAONE_API_KEY,
      scope: 'monitoring',
    }),
    { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }
  );
  return res.data.access_token;
}

async function fetchDevices() {
  if (USE_MOCK) return subsetFor(5, 16); // ~84% coverage in mock
  try {
    const token = await getToken();
    const res = await axios.get(`${process.env.NINJAONE_API_URL}/v2/devices-detailed`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    return (res.data || []).map(normalize);
  } catch (err) {
    logger.error('NinjaOne fetch failed:', err.response?.status, err.message);
    throw new Error(`NinjaOne: ${err.message}`);
  }
}

module.exports = { source: 'ninjaone', fetchDevices };
