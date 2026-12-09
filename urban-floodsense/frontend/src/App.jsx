import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { api, getWebSocketUrl } from './api/client';
import Layout from './components/Layout';
import DashboardPage from './pages/DashboardPage';
import DeviceDetailPage from './pages/DeviceDetailPage';
import LocationsPage from './pages/LocationsPage';
import HardwarePage from './pages/HardwarePage';
import SettingsPage from './pages/SettingsPage';
import ReportDetailPage from './pages/ReportDetailPage';

function computeLatencyMetrics(msg, wsReceivedMs) {
  const lat = msg?.latency || {};
  const rxMs = lat.received_at ? Date.parse(lat.received_at) : NaN;
  const dbMs = lat.db_saved_at ? Date.parse(lat.db_saved_at) : NaN;
  const backendMs =
    typeof lat.backend_processing_ms === 'number'
      ? lat.backend_processing_ms
      : Number.isFinite(rxMs) && Number.isFinite(dbMs)
      ? Math.max(0, Math.round((dbMs - rxMs) * 100) / 100)
      : null;

  // Browser clock vs server clock can skew slightly; clamp negative clock skew to >= 0
  const websiteMs = Number.isFinite(dbMs)
    ? Math.max(0, Math.round((wsReceivedMs - dbMs) * 100) / 100)
    : 0;
  const esp32Ms = typeof lat.esp32_tx_latency_ms === 'number' ? lat.esp32_tx_latency_ms : null;

  const totalParts = [esp32Ms ?? 0, backendMs ?? 0, websiteMs];
  const totalMs = Math.round(totalParts.reduce((a, b) => a + b, 0) * 100) / 100;

  return {
    device_id: msg.device_id,
    reading_id: msg.reading_id,
    sensor_uptime_ms: lat.sensor_uptime_ms ?? null,
    tx_started_ms: lat.tx_started_ms ?? null,
    received_at: lat.received_at || msg.timestamp,
    db_saved_at: lat.db_saved_at || msg.timestamp,
    ws_broadcast_at: lat.ws_broadcast_at || null,
    website_received_at: new Date(wsReceivedMs).toISOString(),
    ui_updated_at: new Date().toISOString(),
    esp32_tx_latency_ms: esp32Ms,
    backend_processing_ms: backendMs,
    website_update_latency_ms: websiteMs,
    total_end_to_end_ms: totalMs,
  };
}

export default function App() {
  const [stats, setStats] = useState(null);
  const [devices, setDevices] = useState([]);
  const [reports, setReports] = useState([]);
  const [latestReadings, setLatestReadings] = useState([]);
  const [simulationRunning, setSimulationRunning] = useState(false);
  const [apiConnected, setApiConnected] = useState(false);
  const [wsConnected, setWsConnected] = useState(false);
  const [lastRefreshed, setLastRefreshed] = useState(null);
  const [liveTick, setLiveTick] = useState(0);
  const [lastTelemetryEvent, setLastTelemetryEvent] = useState(null);

  const wsRef = useRef(null);
  const fetchSeqRef = useRef(0);
  const latestDeviceTsRef = useRef({});

  const fetchCoreData = useCallback(async () => {
    const seq = ++fetchSeqRef.current;
    try {
      const [statsRes, devicesRes, reportsRes, readingsRes] = await Promise.all([
        api.getStats(),
        api.getDevices(),
        api.getReports({ limit: 30 }),
        api.getLatestReadings(12),
      ]);

      // Drop stale HTTP responses if a newer fetch started
      if (seq !== fetchSeqRef.current) return;

      // Prevent stale HTTP device snapshots from overwriting newer WebSocket updates
      setDevices((prevDevices) => {
        const prevMap = new Map((prevDevices || []).map((d) => [d.device_id, d]));
        return (devicesRes || []).map((incoming) => {
          const wsTs = latestDeviceTsRef.current[incoming.device_id];
          const existing = prevMap.get(incoming.device_id);
          if (wsTs && existing?.last_seen && incoming.last_seen && incoming.last_seen < wsTs) {
            return existing;
          }
          if (incoming.last_seen) {
            latestDeviceTsRef.current[incoming.device_id] = incoming.last_seen;
          }
          return incoming;
        });
      });

      setStats(statsRes);
      setReports(reportsRes);
      setLatestReadings(readingsRes);
      setSimulationRunning(Boolean(statsRes?.simulation_running));
      setApiConnected(true);
      setLastRefreshed(new Date());
      setLiveTick((t) => t + 1);
    } catch {
      if (seq === fetchSeqRef.current) {
        setApiConnected(false);
      }
    }
  }, []);

  const applyInstantReading = useCallback((msg, wsReceivedMs) => {
    if (!msg?.device_id) return;
    if (msg.timestamp) {
      latestDeviceTsRef.current[msg.device_id] = msg.timestamp;
    }

    let becameOnline = false;
    setDevices((prev) =>
      prev.map((d) => {
        if (d.device_id !== msg.device_id) return d;
        if (d.status !== 'ONLINE') becameOnline = true;
        return {
          ...d,
          last_seen: msg.timestamp,
          status: 'ONLINE',
          connection_state: 'ONLINE',
          freshness: 'FRESH',
          last_seen_age_seconds: 0,
          latest_water_depth: msg.water_depth,
          latest_raw_distance: msg.raw_distance,
          latest_risk_level: msg.risk_level,
          latest_location_source: msg.location_source || d.latest_location_source,
          latest_latitude: msg.latitude !== undefined ? msg.latitude : d.latest_latitude,
          latest_longitude: msg.longitude !== undefined ? msg.longitude : d.latest_longitude,
          latest_packet_status: 'SUCCESS',
          latest_packet_error: null,
          total_readings: (d.total_readings || 0) + 1,
          success_count: (d.success_count || 0) + 1,
        };
      })
    );

    const newReading = {
      id: msg.reading_id || wsReceivedMs,
      device_id: msg.device_id,
      vehicle_id: msg.vehicle_id || msg.device_id,
      route_number: msg.route_number || 'Unassigned',
      road_name: msg.road_name || '',
      locality: msg.locality || '',
      raw_distance: msg.raw_distance,
      water_depth: msg.water_depth,
      latitude: msg.latitude ?? null,
      longitude: msg.longitude ?? null,
      location_source: msg.location_source || 'FIXED',
      timestamp: msg.timestamp,
      risk_level: msg.risk_level,
      data_source: msg.data_source || 'REAL',
      transmission_status: 'SUCCESS',
      error_message: null,
      latency: msg.latency || null,
    };

    setLatestReadings((prev) => [newReading, ...prev.filter((r) => r.id !== newReading.id)].slice(0, 12));
    setStats((prev) =>
      prev
        ? {
            ...prev,
            total_readings: (prev.total_readings || 0) + 1,
            active_devices: becameOnline ? (prev.active_devices || 0) + 1 : prev.active_devices,
            offline_devices: becameOnline
              ? Math.max(0, (prev.offline_devices || 0) - 1)
              : prev.offline_devices,
          }
        : prev
    );

    setApiConnected(true);
    setLastRefreshed(new Date(wsReceivedMs));
    setLastTelemetryEvent({
      ...computeLatencyMetrics(msg, wsReceivedMs),
      reading: newReading,
    });
  }, []);

  useEffect(() => {
    fetchCoreData();
  }, [fetchCoreData]);

  useEffect(() => {
    // Reduce background polling when WebSocket is live; keep 10s fallback if WS drops
    const intervalMs = wsConnected ? 30000 : 10000;
    const poll = setInterval(fetchCoreData, intervalMs);
    return () => clearInterval(poll);
  }, [fetchCoreData, wsConnected]);

  useEffect(() => {
    let closed = false;
    let reconnectTimer = null;

    const connect = () => {
      if (closed) return;
      try {
        const ws = new WebSocket(getWebSocketUrl());
        wsRef.current = ws;

        ws.onopen = () => {
          if (!closed) setWsConnected(true);
        };

        ws.onmessage = (event) => {
          if (closed) return;
          const wsReceivedMs = Date.now();
          try {
            const msg = JSON.parse(event.data);
            if (msg?.type === 'reading_ingested') {
              // Invalidate any older in-flight HTTP fetch so it cannot overwrite newer WS state
              fetchSeqRef.current += 1;
              applyInstantReading(msg, wsReceivedMs);
              // Refresh incident reports only when flood risk is elevated
              if (msg.risk_level === 'WARNING' || msg.risk_level === 'DANGER') {
                api.getReports({ limit: 30 }).then((r) => !closed && setReports(r)).catch(() => {});
              }
              return;
            }
            if (msg?.type === 'connected') return;
          } catch {
            // Fall through to full refresh on non-JSON frame
          }
          fetchCoreData();
        };

        ws.onclose = () => {
          if (!closed) {
            setWsConnected(false);
            reconnectTimer = setTimeout(connect, 2500);
          }
        };

        ws.onerror = () => {
          ws.close();
        };
      } catch {
        reconnectTimer = setTimeout(connect, 2500);
      }
    };

    connect();

    return () => {
      closed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (wsRef.current) wsRef.current.close();
    };
  }, [applyInstantReading, fetchCoreData]);

  return (
    <BrowserRouter>
      <Layout
        wsConnected={wsConnected}
        apiConnected={apiConnected}
        simulationRunning={simulationRunning}
        lastRefreshed={lastRefreshed}
        onManualRefresh={fetchCoreData}
      >
        <Routes>
          <Route
            path="/"
            element={
              <DashboardPage
                stats={stats}
                devices={devices}
                reports={reports}
                latestReadings={latestReadings}
                simulationRunning={simulationRunning}
                lastTelemetryEvent={lastTelemetryEvent}
                onRefresh={fetchCoreData}
              />
            }
          />
          <Route
            path="/devices"
            element={
              <DashboardPage
                stats={stats}
                devices={devices}
                reports={reports}
                latestReadings={latestReadings}
                simulationRunning={simulationRunning}
                lastTelemetryEvent={lastTelemetryEvent}
                onRefresh={fetchCoreData}
              />
            }
          />
          <Route
            path="/devices/:deviceId"
            element={
              <DeviceDetailPage
                liveTick={liveTick}
                devices={devices}
                lastTelemetryEvent={lastTelemetryEvent}
              />
            }
          />
          <Route path="/reports/:reportId" element={<ReportDetailPage liveTick={liveTick} />} />
          <Route path="/locations" element={<LocationsPage liveTick={liveTick} />} />
          <Route
            path="/hardware"
            element={<HardwarePage devices={devices} onRefresh={fetchCoreData} />}
          />
          <Route path="/settings" element={<SettingsPage onRefresh={fetchCoreData} />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Layout>
    </BrowserRouter>
  );
}
