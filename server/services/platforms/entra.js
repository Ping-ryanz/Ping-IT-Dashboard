const axios = require('axios');
const logger = require('../../utils/logger');
const { subsetFor } = require('./mockData');

const USE_MOCK = process.env.USE_MOCK_DATA === 'true';

function normalize(raw) {
  return {
    deviceName: raw.displayName,
    osType: raw.operatingSystem || null,
    osVersion: raw.operatingSystemVersion || null,
    serialNumber: null,
    macAddress: null,
    lastSeen: raw.approximateLastSignInDateTime || null,
  };
}

// Shared Microsoft Graph token (Entra + Intune both use it).
async function graphToken(prefix) {
  const tenant = process.env[`${prefix}_TENANT_ID`];
  const res = await axios.post(
    `https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`,
    new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: process.env[`${prefix}_CLIENT_ID`],
      client_secret: process.env[`${prefix}_CLIENT_SECRET`],
      scope: 'https://graph.microsoft.com/.default',
    }),
    { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }
  );
  return res.data.access_token;
}

async function fetchDevices() {
  if (USE_MOCK) return subsetFor(3, 4); // ~96% coverage in mock
  try {
    const token = await graphToken('ENTRA');
    const res = await axios.get('https://graph.microsoft.com/v1.0/devices', {
      headers: { Authorization: `Bearer ${token}` },
      params: { $top: 500 },
    });
    return (res.data.value || []).map(normalize);
  } catch (err) {
    logger.error('Entra fetch failed:', err.response?.status, err.message);
    throw new Error(`Entra: ${err.message}`);
  }
}

module.exports = { source: 'entra', fetchDevices, graphToken };
