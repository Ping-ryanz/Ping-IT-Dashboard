import React from 'react';

const PLATFORMS = [
  { key: 'entra', name: 'Microsoft Entra', color: 'var(--blue)' },
  { key: 'intune', name: 'Intune', color: '#3FB6A8' },
  { key: 'ninjaone', name: 'NinjaOne', color: '#9B8AFB' },
  { key: 'sophos', name: 'Sophos', color: 'var(--amber)' },
  { key: 'rapid7', name: 'Rapid7', color: '#E06C9F' },
];

export default function CoverageBars({ stats }) {
  const total = Number(stats.total_devices) || 0;
  return (
    <div className="panel">
      <h2>Agent coverage by platform</h2>
      {PLATFORMS.map((p) => {
        const count = Number(stats[`${p.key}_count`]) || 0;
        const pct = Number(stats[`${p.key}_percentage`]) || 0;
        return (
          <div className="bar-row" key={p.key}>
            <span className="name">{p.name}</span>
            <div className="track"><div className="fill" style={{ width: `${pct}%`, background: p.color }} /></div>
            <span className="num">{count}/{total} · {pct.toFixed(0)}%</span>
          </div>
        );
      })}
    </div>
  );
}
