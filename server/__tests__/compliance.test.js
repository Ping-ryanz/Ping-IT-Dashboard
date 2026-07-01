process.env.USE_MOCK_DATA = 'true';
const {
  evaluateCompliance,
  countByMissingApps,
  getComplianceByApp,
} = require('../utils/complianceHelper');
const DeviceReconciliation = require('../services/deviceReconciliation');

describe('evaluateCompliance', () => {
  test('all agents present is compliant', () => {
    const r = evaluateCompliance({
      has_sophos: true, has_rapid7: true, has_entra: true, has_intune: true, has_ninjaone: true,
    });
    expect(r.compliance_status).toBe('compliant');
    expect(r.missing_apps).toBeNull();
  });

  test('missing agents are listed in stable order', () => {
    const r = evaluateCompliance({
      has_sophos: false, has_rapid7: true, has_entra: true, has_intune: false, has_ninjaone: true,
    });
    expect(r.compliance_status).toBe('non-compliant');
    expect(r.missing_apps).toBe('Sophos, Intune');
  });
});

describe('aggregation helpers', () => {
  test('countByMissingApps groups and sorts by count', () => {
    const out = countByMissingApps([
      { compliance_status: 'non-compliant', missing_apps: 'Rapid7' },
      { compliance_status: 'non-compliant', missing_apps: 'Rapid7' },
      { compliance_status: 'non-compliant', missing_apps: 'Sophos' },
      { compliance_status: 'compliant' },
    ]);
    expect(out[0]).toEqual({ missing_apps: 'Rapid7', device_count: 2 });
    expect(out).toHaveLength(2);
  });

  test('getComplianceByApp computes percentages', () => {
    const out = getComplianceByApp([
      { has_sophos: true }, { has_sophos: false },
    ]);
    expect(out.sophos.percentage).toBe(50);
  });
});

describe('reconciliation matching (mock mode)', () => {
  test('five platform inventories collapse into one row per machine', async () => {
    const merged = await new DeviceReconciliation().fetchAll(null);
    expect(merged.size).toBe(60);
    const all = [...merged.values()];
    expect(all.every((d) => d.match_key && d.sources.size >= 1)).toBe(true);
  });
});
