const KEY = process.env.REACT_APP_API_KEY;
const headers = KEY ? { 'x-api-key': KEY } : {};

async function get(path) {
  const res = await fetch(path, { headers });
  if (!res.ok) throw new Error(`${path} -> ${res.status}`);
  return res.json();
}

export const getSummary = () => get('/api/devices/summary/stats');
export const getGrouped = () => get('/api/devices/grouped/by-missing-apps');
export const getSyncStatus = () => get('/api/sync-status');
export const getDevices = () => get('/api/devices');

export async function triggerSync() {
  const res = await fetch('/api/sync', { method: 'POST', headers });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `sync -> ${res.status}`);
  }
  return res.json();
}
