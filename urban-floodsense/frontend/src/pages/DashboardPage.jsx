import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Bus,
  CheckCircle2,
  Database,
  FileWarning,
  MapPin,
  Pause,
  Play,
  PlusCircle,
  RotateCcw,
  ChevronRight,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { api, formatDateTime } from '../api/client';
import {
  DataSourceBadge,
  FreshnessBadge,
  ReportStatusBadge,
  RiskBadge,
  StatusBadge,
} from '../components/Badges';

const FILTERS = [
  { key: 'ALL', label: 'All Buses' },
  { key: 'ONLINE', label: 'Online' },
  { key: 'OFFLINE', label: 'Offline' },
  { key: 'REAL', label: 'Real Hardware' },
  { key: 'SIMULATED', label: 'Simulated' },
];

function FillBar({ depth, dangerThreshold, warningThreshold, risk }) {
  if (depth === null || depth === undefined || risk === 'UNKNOWN') {
    return (
      <div className="w-28 h-2 rounded bg-slate-200 overflow-hidden">
        <div className="h-full w-0 bg-slate-400" />
      </div>
    );
  }
  const maxRef = Math.max(40, (dangerThreshold || 30) + 10);
  const pct = Math.min(100, Math.max(4, (depth / maxRef) * 100));
  const barColor =
    risk === 'DANGER'
      ? 'bg-red-600'
      : risk === 'WARNING' || depth >= (warningThreshold || 15)
      ? 'bg-amber-500'
      : 'bg-emerald-700';

  return (
    <div className="w-28 h-2 rounded bg-slate-100 border border-slate-200 overflow-hidden">
      <div className={`h-full ${barColor} transition-all duration-300`} style={{ width: `${pct}%` }} />
    </div>
  );
}

export default function DashboardPage({
  stats,
  devices,
  reports = [],
  latestReadings = [],
  simulationRunning,
  lastTelemetryEvent = null,
  onRefresh,
}) {
  const navigate = useNavigate();
  const [filter, setFilter] = useState('ALL');
  const [simBusy, setSimBusy] = useState(false);
  const [actionMsg, setActionMsg] = useState(null);

  const filteredDevices = useMemo(() => {
    return (devices || []).filter((d) => {
      if (filter === 'ONLINE') return d.status === 'ONLINE';
      if (filter === 'OFFLINE') return d.status === 'OFFLINE';
      if (filter === 'REAL') return d.data_source === 'REAL';
      if (filter === 'SIMULATED') return d.data_source === 'SIMULATED';
      return true;
    });
  }, [devices, filter]);

  const trendChartData = useMemo(() => {
    return (devices || [])
      .filter((d) => d.latest_water_depth !== null && d.latest_water_depth !== undefined)
      .map((d) => ({
        vehicle: d.vehicle_id,
        depth: d.status === 'ONLINE' ? d.latest_water_depth : 0,
      }));
  }, [devices]);

  const runSimAction = async (fn, successText) => {
    setSimBusy(true);
    setActionMsg(null);
    try {
      await fn();
      await onRefresh();
      if (successText) setActionMsg(successText);
    } catch (err) {
      setActionMsg(err.message);
    } finally {
      setSimBusy(false);
    }
  };

  const summaryCards = [
    {
      label: 'Total Monitoring Buses',
      value: stats?.total_devices ?? devices.length,
      icon: Bus,
      accent: 'text-emerald-800 bg-emerald-50 border-emerald-200',
    },
    {
      label: 'Currently Online Buses',
      value: stats?.active_devices ?? 0,
      icon: CheckCircle2,
      accent: 'text-emerald-800 bg-emerald-50 border-emerald-200',
    },
    {
      label: 'Active Flood Incidents',
      value: stats?.active_flood_incidents ?? 0,
      icon: FileWarning,
      accent: 'text-amber-800 bg-amber-50 border-amber-200',
    },
    {
      label: 'Critical Flood Locations',
      value: stats?.critical_flood_locations ?? 0,
      icon: AlertTriangle,
      accent: 'text-red-700 bg-red-50 border-red-200',
    },
    {
      label: 'Total Readings Received',
      value: stats?.total_readings ?? 0,
      icon: Database,
      accent: 'text-slate-700 bg-slate-100 border-slate-200',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Compact Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {summaryCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="bg-white rounded-lg border border-slate-200 p-4 shadow-sm flex items-center justify-between"
            >
              <div>
                <div className="text-xs font-medium text-slate-500">{card.label}</div>
                <div className="mt-1 text-2xl font-bold text-slate-900 font-mono">
                  {card.value}
                </div>
              </div>
              <div
                className={`w-9 h-9 rounded-md border flex items-center justify-center ${card.accent}`}
              >
                <Icon className="w-4 h-4" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Simulation Controls Bar */}
      <div className="bg-white rounded-lg border border-slate-200 px-4 py-3 shadow-sm flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div className="text-xs text-slate-600">
          <span className="font-semibold text-slate-900">Fleet Telemetry & Simulator:</span>{' '}
          Online window {stats?.online_window_seconds ?? 90}s. Flood confirmation requires{' '}
          <span className="font-semibold">2+ consecutive elevated readings</span>; stale data displays as{' '}
          <span className="font-semibold">Unknown</span>.
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {simulationRunning ? (
            <button
              disabled={simBusy}
              onClick={() => runSimAction(api.pauseSimulation, 'Simulation paused.')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 disabled:opacity-50"
            >
              <Pause className="w-3.5 h-3.5" />
              Pause Simulation
            </button>
          ) : (
            <button
              disabled={simBusy}
              onClick={() => runSimAction(api.startSimulation, 'Simulation started.')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold bg-emerald-800 text-white hover:bg-emerald-900 disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5" />
              Start Simulation
            </button>
          )}

          <button
            disabled={simBusy}
            onClick={() => runSimAction(api.stepSimulation, 'Generated new simulated readings.')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold bg-white text-slate-700 border border-slate-300 hover:bg-slate-50 disabled:opacity-50"
          >
            <PlusCircle className="w-3.5 h-3.5" />
            Generate Reading
          </button>

          <button
            disabled={simBusy}
            onClick={() => runSimAction(api.resetSimulation, 'Demo data reset.')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold bg-white text-slate-700 border border-slate-300 hover:bg-slate-50 disabled:opacity-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Demo
          </button>
        </div>
      </div>

      {actionMsg && (
        <div className="text-xs font-medium text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-md px-3 py-2">
          {actionMsg}
        </div>
      )}

      {/* Live Telemetry Latency Monitor */}
      {lastTelemetryEvent && (
        <div className="bg-white rounded-lg border border-emerald-200 px-4 py-3 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-bold text-slate-900">
              Live Pipeline Latency — <span className="font-mono text-emerald-800">{lastTelemetryEvent.device_id}</span>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs font-mono">
              <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800">
                ESP32 Tx:{' '}
                <strong>
                  {lastTelemetryEvent.esp32_tx_latency_ms !== null
                    ? `${lastTelemetryEvent.esp32_tx_latency_ms} ms`
                    : '—'}
                </strong>
              </span>
              <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800">
                Backend DB:{' '}
                <strong>
                  {lastTelemetryEvent.backend_processing_ms !== null
                    ? `${lastTelemetryEvent.backend_processing_ms} ms`
                    : '—'}
                </strong>
              </span>
              <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800">
                WebSocket → UI: <strong>{lastTelemetryEvent.website_update_latency_ms} ms</strong>
              </span>
              <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-900">
                End-to-End: <strong>{lastTelemetryEvent.total_end_to_end_ms} ms</strong>
              </span>
            </div>
          </div>
          <div className="mt-2 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-[11px] font-mono text-slate-500">
            <div>Sensor Uptime: {lastTelemetryEvent.sensor_uptime_ms ?? '—'} ms</div>
            <div>Tx Start: {lastTelemetryEvent.tx_started_ms ?? '—'} ms</div>
            <div>Rx: {formatDateTime(lastTelemetryEvent.received_at).time}</div>
            <div>DB Saved: {formatDateTime(lastTelemetryEvent.db_saved_at).time}</div>
            <div>Web Rx: {formatDateTime(lastTelemetryEvent.website_received_at).time}</div>
            <div>UI Updated: {formatDateTime(lastTelemetryEvent.ui_updated_at).time}</div>
          </div>
        </div>
      )}

      {/* PRIORITY 1: REDESIGNED LIVE MONITORING TABLE */}
      <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Live Bus Monitoring Table</h2>
            <p className="text-xs text-slate-500">
              Click any bus for sensor telemetry, or click a Flood Report to inspect the incident.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {FILTERS.map((f) => {
              const active = filter === f.key;
              return (
                <button
                  key={f.key}
                  onClick={() => setFilter(f.key)}
                  className={`px-2.5 py-1 rounded text-xs font-semibold border transition-colors ${
                    active
                      ? 'bg-emerald-800 text-white border-emerald-800'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 font-semibold">Bus / Device</th>
                <th className="px-4 py-3 font-semibold">Fill Level</th>
                <th className="px-4 py-3 font-semibold">Flood Reports</th>
                <th className="px-4 py-3 font-semibold">Last Seen</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredDevices.map((dev) => {
                const isOffline = dev.status === 'OFFLINE';
                const depthText =
                  dev.latest_water_depth !== null && dev.latest_water_depth !== undefined && dev.freshness !== 'UNAVAILABLE'
                    ? `${dev.latest_water_depth} cm`
                    : 'Unknown';
                const rep = dev.active_report;

                return (
                  <tr
                    key={dev.device_id}
                    onClick={() => navigate(`/devices/${encodeURIComponent(dev.device_id)}`)}
                    className="cursor-pointer hover:bg-emerald-50/40 transition-colors"
                  >
                    {/* Bus / Device */}
                    <td className="px-4 py-3.5 align-top">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-slate-900">{dev.vehicle_id}</span>
                        <span className="text-[11px] font-medium px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                          {dev.route_number || 'Unassigned'}
                        </span>
                      </div>
                      <div className="mt-1 font-mono text-[11px] text-slate-500">
                        {dev.device_id} • {dev.sensor_type}
                      </div>
                      <div className="mt-1.5 flex items-center gap-1.5">
                        <StatusBadge status={dev.status} />
                        <DataSourceBadge source={dev.data_source} />
                      </div>
                    </td>

                    {/* Fill Level (Water depth + visual bar + Risk + Road Location merged) */}
                    <td className="px-4 py-3.5 align-top">
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`text-sm font-bold font-mono ${
                            isOffline ? 'text-slate-400' : 'text-slate-900'
                          }`}
                        >
                          {depthText}
                        </span>
                        <RiskBadge risk={dev.latest_risk_level} />
                      </div>
                      <div className="mt-1.5">
                        <FillBar
                          depth={dev.latest_water_depth}
                          warningThreshold={dev.warning_threshold}
                          dangerThreshold={dev.danger_threshold}
                          risk={dev.latest_risk_level}
                        />
                      </div>
                      <div className="mt-1.5 flex items-center gap-1 text-slate-600">
                        <MapPin className="w-3 h-3 text-emerald-700 shrink-0" />
                        <span className="font-medium text-slate-800">{dev.road_name}</span>
                        <span className="text-slate-400">({dev.locality})</span>
                      </div>
                    </td>

                    {/* Flood Reports (Clickable incident card) */}
                    <td className="px-4 py-3.5 align-top">
                      {rep ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate(`/reports/${rep.id}`);
                          }}
                          className="text-left w-full max-w-xs rounded-md border border-slate-200 bg-slate-50 hover:border-emerald-600 hover:bg-emerald-50/50 p-2.5 transition-colors group"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-slate-900 truncate">
                              {rep.road_name}
                            </span>
                            <ReportStatusBadge status={rep.status} />
                          </div>
                          <div className="mt-1 text-[11px] text-slate-600">
                            <span className="font-mono font-semibold">{rep.primary_vehicle_id}</span> •{' '}
                            <span>{rep.primary_route_number}</span>
                          </div>
                          <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                            <span className="font-mono">{formatDateTime(rep.detected_at).full}</span>
                            <span className="inline-flex items-center text-emerald-800 font-semibold group-hover:underline">
                              Details <ChevronRight className="w-3 h-3" />
                            </span>
                          </div>
                        </button>
                      ) : (
                        <span className="text-slate-400 text-xs">No active flood report</span>
                      )}
                    </td>

                    {/* Last Seen */}
                    <td className="px-4 py-3.5 align-top">
                      <div className="font-mono text-slate-800">
                        {formatDateTime(dev.last_seen).time}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {formatDateTime(dev.last_seen).date}
                      </div>
                      <div className="mt-1">
                        <FreshnessBadge freshness={dev.freshness} />
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredDevices.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-slate-400">
                    No monitoring buses match the selected filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* PRIORITY 2: LATEST FLOOD REPORTS + RECENT READINGS & TRENDS */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Latest Flood Reports */}
        <div className="lg:col-span-6 bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Latest Flood Reports</h3>
            <span className="text-xs text-slate-500">{reports.length} incidents</span>
          </div>
          <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
            {reports.slice(0, 8).map((rep) => (
              <button
                key={rep.id}
                onClick={() => navigate(`/reports/${rep.id}`)}
                className="w-full text-left px-5 py-3 hover:bg-emerald-50/40 flex items-center justify-between gap-3 transition-colors"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-900 truncate">
                      {rep.road_name}
                    </span>
                    <ReportStatusBadge status={rep.status} />
                    <DataSourceBadge source={rep.data_source} />
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500">
                    <span className="font-mono font-semibold text-slate-700">
                      {rep.primary_vehicle_id}
                    </span>{' '}
                    ({rep.primary_route_number}) • {rep.reading_count} readings •{' '}
                    <span className="font-mono">{formatDateTime(rep.last_updated_at).time}</span>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div className="text-sm font-bold font-mono text-slate-900">
                    {rep.latest_water_depth} cm
                  </div>
                  <RiskBadge risk={rep.risk_level} />
                </div>
              </button>
            ))}
            {reports.length === 0 && (
              <div className="p-6 text-center text-xs text-slate-400">
                No flood reports recorded yet.
              </div>
            )}
          </div>
        </div>

        {/* Water-Level Trends & Recent Readings */}
        <div className="lg:col-span-6 space-y-6">
          <div className="bg-white rounded-lg border border-slate-200 p-5 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-slate-900">Current Fleet Water-Level Snapshot</h3>
              <span className="text-[11px] text-slate-500">Online buses (cm)</span>
            </div>
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={trendChartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="vehicle" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                  <Tooltip
                    contentStyle={{
                      fontSize: '12px',
                      borderRadius: '6px',
                      borderColor: '#cbd5e1',
                    }}
                  />
                  <Bar dataKey="depth" name="Water Depth (cm)" fill="#166534" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Recent Sensor Readings</h3>
              <span className="text-xs text-slate-500">Latest {Math.min(6, latestReadings.length)}</span>
            </div>
            <div className="divide-y divide-slate-100">
              {latestReadings.slice(0, 6).map((r) => (
                <div
                  key={r.id}
                  className="px-5 py-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0 truncate">
                    <span className="font-mono font-semibold text-slate-900">{r.vehicle_id}</span>{' '}
                    <span className="text-slate-500">({r.route_number || 'Unassigned'})</span> •{' '}
                    <span className="text-slate-700">{r.road_name}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono font-bold text-slate-900">
                      {r.water_depth !== null ? `${r.water_depth} cm` : 'Failed'}
                    </span>
                    <RiskBadge risk={r.risk_level} />
                  </div>
                </div>
              ))}
              {latestReadings.length === 0 && (
                <div className="p-4 text-center text-xs text-slate-400">
                  No recent readings available.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
