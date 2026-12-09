const API_BASE = import.meta.env.VITE_API_BASE_URL || '';

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }

  if (!res.ok) {
    const message =
      (data && (data.detail || data.error || data.message)) ||
      `Request failed with status ${res.status}`;
    const err = new Error(typeof message === 'string' ? message : JSON.stringify(message));
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export const api = {
  getHealth: () => request('/api/health'),
  getStats: () => request('/api/dashboard/stats'),
  getDevices: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.status) qs.set('status', params.status);
    if (params.data_source) qs.set('data_source', params.data_source);
    const query = qs.toString();
    return request(`/api/devices${query ? `?${query}` : ''}`);
  },
  getDevice: (deviceId) => request(`/api/devices/${encodeURIComponent(deviceId)}`),
  getDeviceReadings: (deviceId, limit = 50) =>
    request(`/api/devices/${encodeURIComponent(deviceId)}/readings?limit=${limit}`),
  registerDevice: (payload) =>
    request('/api/devices', { method: 'POST', body: JSON.stringify(payload) }),
  updateDevice: (deviceId, payload) =>
    request(`/api/devices/${encodeURIComponent(deviceId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  ingestReading: (payload, token) =>
    request('/api/readings', {
      method: 'POST',
      headers: token ? { 'X-Device-Token': token } : {},
      body: JSON.stringify(payload),
    }),
  getLatestReadings: (limit = 20) => request(`/api/readings/latest?limit=${limit}`),
  getReports: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.status) qs.set('status', params.status);
    if (params.data_source) qs.set('data_source', params.data_source);
    if (params.limit) qs.set('limit', String(params.limit));
    const query = qs.toString();
    return request(`/api/reports${query ? `?${query}` : ''}`);
  },
  getReport: (reportId) => request(`/api/reports/${encodeURIComponent(reportId)}`),
  getLocations: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.locality) qs.set('locality', params.locality);
    if (params.q) qs.set('q', params.q);
    const query = qs.toString();
    return request(`/api/locations${query ? `?${query}` : ''}`);
  },
  getSettings: () => request('/api/settings'),
  updateSettings: (payload) =>
    request('/api/settings', { method: 'PATCH', body: JSON.stringify(payload) }),
  getSimulationStatus: () => request('/api/simulation/status'),
  startSimulation: () => request('/api/simulation/start', { method: 'POST' }),
  pauseSimulation: () => request('/api/simulation/pause', { method: 'POST' }),
  stepSimulation: () => request('/api/simulation/step', { method: 'POST' }),
  resetSimulation: () => request('/api/simulation/reset', { method: 'POST' }),
};

export function getWebSocketUrl() {
  if (API_BASE) {
    return API_BASE.replace(/^http/, 'ws') + '/ws/updates';
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws/updates`;
}

export function formatDateTime(isoString) {
  if (!isoString) return { date: '—', time: 'Never', full: 'Never' };
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return { date: '—', time: 'Invalid', full: 'Invalid' };
  return {
    date: d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
    time: d.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    }),
    full: d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    }),
  };
}
