import React from 'react';

// Compliance ring — the dashboard's signature element.
export default function Donut({ percentage = 0 }) {
  const r = 78, c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, percentage));
  const offset = c * (1 - pct / 100);
  const color = pct >= 90 ? 'var(--green)' : pct >= 70 ? 'var(--amber)' : 'var(--red)';
  return (
    <svg viewBox="0 0 180 180" width="160" height="160" role="img"
         aria-label={`${Math.round(pct)} percent compliant`}>
      <circle cx="90" cy="90" r={r} fill="none" stroke="var(--surface-2)" strokeWidth="14" />
      <circle cx="90" cy="90" r={r} fill="none" stroke={color} strokeWidth="14"
              strokelinecap="round" strokeDasharray={c} strokeDashoffset={offset}
              transform="rotate(-90 90 90)" style={{ transition: 'stroke-dashoffset .6s ease' }} />
    </svg>
  );
}
