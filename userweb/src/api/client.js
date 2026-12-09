const API_BASE = '/api';

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.detail) {
        detail = typeof data.detail === 'string' ? data.detail : JSON.stringify(data.detail);
      }
    } catch {
      // ignore non-JSON error
    }
    throw new Error(detail);
  }

  return res.json();
}

export function fetchPublicSummary() {
  return request('/public/summary');
}

export function fetchPublicRoads(params = {}) {
  const qs = new URLSearchParams();
  if (params.risk) qs.set('risk', params.risk);
  if (params.q) qs.set('q', params.q);
  const query = qs.toString();
  return request(`/public/roads${query ? `?${query}` : ''}`);
}

export function fetchPublicRoadDetail(roadId) {
  return request(`/public/roads/${roadId}`);
}

export function fetchFloodReports(params = {}) {
  const qs = new URLSearchParams();
  if (params.status) qs.set('status', params.status);
  if (params.limit) qs.set('limit', String(params.limit));
  const query = qs.toString();
  return request(`/reports${query ? `?${query}` : ''}`);
}

export function fetchPublicUnverifiedReports(limit = 50) {
  return request(`/public/reports?limit=${limit}`);
}

export function submitPublicReport(payload) {
  return request('/public/reports', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function connectUpdatesWebSocket(onMessage, onStatusChange) {
  let ws = null;
  let closedByUser = false;
  let reconnectTimer = null;

  const connect = () => {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws/updates`;
    ws = new WebSocket(url);

    ws.onopen = () => {
      onStatusChange?.('connected');
    };

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        onMessage?.(data);
      } catch {
        // ignore malformed frames
      }
    };

    ws.onerror = () => {
      onStatusChange?.('reconnecting');
    };

    ws.onclose = () => {
      onStatusChange?.('disconnected');
      if (!closedByUser) {
        reconnectTimer = setTimeout(connect, 4000);
      }
    };
  };

  connect();

  return () => {
    closedByUser = true;
    if (reconnectTimer) clearTimeout(reconnectTimer);
    if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
      ws.close();
    }
  };
}
