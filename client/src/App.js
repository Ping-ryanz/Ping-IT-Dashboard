import React, { useEffect, useState, useCallback } from 'react';
import { io } from 'socket.io-client';
import { getSummary, getGrouped, getSyncStatus, triggerSync } from './api';
import Donut from './components/Donut';
import CoverageBars from './components/CoverageBars';
import GapsTable from './components/GapsTable';

function timeAgo(iso) {
  if (!iso) return 'never';
  const s = Math.round((Date.now() - new Date(iso)) / 1000);
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  return `${Math.round(s / 3600)}h ago`;
}

export default function App() {
  const [stats, setStats] = useState(null);
  const [groups, setGroups] = useState([]);
  const [status, setStatus] = useState(null);
  const [syncing, setSyncing] = useState(false);
  const [notice, setNotice] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    try {
      const [s, g, st] = await Promise.all([getSummary(), getGrouped(), getSyncStatus()]);
      setStats(s);
      setGroups(g);
      setStatus(st);
      setError(null);
    } catch (e) {
      setError(e.message);
    }
  }, []);

  useEffect(() => {
    load();
    const socket = io({ path: '/socket.io' });
    socket.on('sync_progress', (p) => setNotice(`Syncing — ${p.stage}`));
    socket.on('sync_complete', () => {
      setNotice('Sync complete');
      load();
      setTimeout(() => setNotice(null), 2500);
    });
    socket.on('sync_error', (p) => setError(p.error));
    return () => socket.close();
  }, [load]);

  const onSync = async () => {
    setSyncing(true);
    setError(null);
    try {
      await triggerSync();
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setSyncing(false);
    }
  };

  const pct = stats ? Number(stats.compliance_percentage) || 0 : 0;

  return (
    <div className="wrap">
      <div className="topbar">
        <div className="brand">
          <span className="dot" />
          <div>
            <h1>Ping</h1>
            <p>device compliance · 5 platforms</p>
          </div>
        </div>
        <div className="status">
          <div className="meta">
            <div>last sync <b>{timeAgo(status?.last_sync)}</b></div>
            <div>{status?.device_count ?? '—'} devices tracked</div>
          </div>
          <button className="sync" onClick={onSync} disabled={syncing}>
            {syncing ? 'Syncing…' : 'Sync now'}
          </button>
        </div>
      </div>

      <div className="toast">
        {notice && <div className="banner live">{notice}</div>}
        {error && <div className="banner err">Error: {error}</div>}
      </div>

      {stats && (
        <>
          <div className="hero">
            <div className="ring-label">
              <div style={{ position: 'relative' }}>
                <Donut percentage={pct} />
              </div>
              <div className="pct">{pct.toFixed(1)}%</div>
              <div className="cap">compliant</div>
            </div>
            <div className="tiles">
              <div className="tile"><div className="k">Total devices</div><div className="v">{stats.total_devices}</div></div>
              <div className="tile"><div className="k">Compliant</div><div className="v good">{stats.compliant_count}</div></div>
              <div className="tile"><div className="k">Non-compliant</div><div className="v bad">{stats.non_compliant_count}</div></div>
            </div>
          </div>

          <CoverageBars stats={stats} />
          <GapsTable groups={groups} />
        </>
      )}

      {!stats && !error && <p className="empty">Loading fleet…</p>}
    </div>
  );
}
