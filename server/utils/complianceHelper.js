// Which agents every device is expected to run.
const REQUIRED_AGENTS = ['sophos', 'rapid7', 'entra', 'intune', 'ninjaone'];

const AGENT_LABELS = {
  sophos: 'Sophos',
  rapid7: 'Rapid7',
  entra: 'Entra',
  intune: 'Intune',
  ninjaone: 'NinjaOne',
};

// Given the per-agent presence flags, derive status + a stable "missing_apps" string.
// presence = { has_sophos, has_rapid7, has_entra, has_intune, has_ninjaone }
function evaluateCompliance(presence) {
  const missing = REQUIRED_AGENTS.filter((a) => !presence[`has_${a}`]);
  return {
    compliance_status: missing.length === 0 ? 'compliant' : 'non-compliant',
    // Sorted + comma-joined so identical gaps group together in SQL GROUP BY.
    missing_apps: missing.length === 0 ? null : missing.map((a) => AGENT_LABELS[a]).join(', '),
  };
}

// --- helpers consumed by the devices route / future aggregation work ---

function groupDevicesByCompliance(devices) {
  return devices.reduce(
    (acc, d) => {
      if (d.compliance_status === 'compliant') acc.compliant.push(d);
      else acc.nonCompliant.push(d);
      return acc;
    },
    { compliant: [], nonCompliant: [] }
  );
}

function getComplianceByApp(devices) {
  const out = {};
  for (const agent of REQUIRED_AGENTS) {
    const have = devices.filter((d) => d[`has_${agent}`]).length;
    out[agent] = {
      installed: have,
      missing: devices.length - have,
      percentage: devices.length ? Math.round((have / devices.length) * 1000) / 10 : 0,
    };
  }
  return out;
}

function countByMissingApps(devices) {
  const counts = {};
  for (const d of devices) {
    if (d.compliance_status === 'compliant') continue;
    const key = d.missing_apps || 'unknown';
    counts[key] = (counts[key] || 0) + 1;
  }
  return Object.entries(counts)
    .map(([missing_apps, device_count]) => ({ missing_apps, device_count }))
    .sort((a, b) => b.device_count - a.device_count);
}

module.exports = {
  REQUIRED_AGENTS,
  AGENT_LABELS,
  evaluateCompliance,
  groupDevicesByCompliance,
  getComplianceByApp,
  countByMissingApps,
};
