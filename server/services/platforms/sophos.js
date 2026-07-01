const axios = require('axios');
const logger = require('../../utils/logger');
const { subsetFor } = require('./mockData');

const USE_MOCK = process.env.USE_MOCK_DATA === 'true';

// Normalize whatever the API returns into the shape reconciliation expects.
function normalize(raw) {
  return {
    deviceName: raw.hostname || raw.name,
    osType: raw.os?.platform || raw.osType || null,
    osVersion: raw.os?.name || raw.osVersion || null,
    serialNumber: raw.serialNumber || null,
    macAddress: (raw.macAddresses && raw.macAddresses[0]) || raw.macAddress || null,
    lastSeen: raw.lastSeenAt || raw.lastSeen || null,
  };
}

async function getToken() {
  const res = await axios.post(
    'https://id.sophos.com/api/v2/oauth2/token',
    new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: process.env.SOPHOS_CLIENT_ID,
      client_secret: process.env.SOPHOS_CLIENT_SECRET,
      scope: 'token',
    }),
    { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }
  );
  return res.data.access_token;
}

async function fetchDevices() {
  if (USE_MOCK) return subsetFor(1, 18); // ~82% coverage in mock
  try {
    const token = await getToken();
    const base = process.env.SOPHOS_API_URL;
    const res = await axios.get(`${base}/endpoint/v1/endpoints`, {
      headers: { Authorization: `Bearer ${token}`, 'X-Tenant-ID': process.env.SOPHOS_TENANT_ID },
      params: { pageSize: 500 },
    });
    return (res.data.items || []).map(normalize);
  } catch (err) {
    logger.error('Sophos fetch failed:', err.response?.status, err.message);
    throw new Error(`Sophos: ${err.message}`);
  }
}

module.exports = { source: 'sophos', fetchDevices };
