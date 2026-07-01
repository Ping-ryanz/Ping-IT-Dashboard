// Generates a deterministic fleet used only in mock mode (USE_MOCK_DATA=true).
// Each platform sees a different (overlapping, imperfect) subset, which is the
// whole point of reconciliation: the same machine appears in several sources.

const OS = ['Windows 11', 'Windows 10', 'macOS 14', 'macOS 13', 'Ubuntu 22.04'];

function pad(n) {
  return String(n).padStart(3, '0');
}

// Build 60 devices with stable identities.
const FLEET = Array.from({ length: 60 }, (_, i) => {
  const os = OS[i % OS.length];
  return {
    deviceName: `${os.startsWith('mac') ? 'MBP' : os.startsWith('Ubuntu') ? 'SRV' : 'WS'}-${pad(i + 1)}`,
    osType: os.split(' ')[0],
    osVersion: os,
    serialNumber: `SN-${pad(i + 1)}-${(i * 7) % 97}`,
    macAddress: `AA:BB:CC:${pad(i)}:${pad((i * 3) % 100)}:${pad((i * 5) % 100)}`,
    lastSeen: new Date(Date.now() - (i % 14) * 86400000).toISOString(),
  };
});

// Deterministic "does device i report into platform p" using a simple hash so
// coverage looks uneven across tools but is stable run to run.
function covers(index, salt) {
  return (index * 13 + salt * 31) % 100;
}

function subsetFor(salt, missThreshold) {
  return FLEET.filter((_, i) => covers(i, salt) >= missThreshold).map((d) => ({ ...d }));
}

module.exports = { FLEET, subsetFor };
