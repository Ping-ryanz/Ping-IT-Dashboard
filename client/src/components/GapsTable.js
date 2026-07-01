import React from 'react';

export default function GapsTable({ groups }) {
  const total = groups.reduce((s, g) => s + Number(g.device_count), 0);
  return (
    <div className="panel">
      <h2>Non-compliant devices, grouped by missing agents</h2>
      {groups.length === 0 ? (
        <p className="empty">No gaps found — every device reports into all five platforms.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Missing agents</th>
              <th className="r">Devices</th>
              <th className="r">% of gaps</th>
            </tr>
          </thead>
          <tbody>
            {groups.map((g, i) => {
              const n = Number(g.device_count);
              const pct = total ? ((n / total) * 100).toFixed(1) : '0.0';
              return (
                <tr key={i}>
                  <td>
                    <span className="chip">
                      {(g.missing_apps || 'unknown').split(', ').map((a) => <span key={a}>{a}</span>)}
                    </span>
                  </td>
                  <td className="r">{n}</td>
                  <td className="r">{pct}%</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}
