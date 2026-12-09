import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  TrendingUp,
  TrendingDown,
  Minus,
  AlertTriangle,
  Sliders,
  CheckCircle2,
  XCircle,
  Clock,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
} from 'recharts';
import { api, formatDateTime } from '../api/client';
import {
  DataSourceBadge,
  FreshnessBadge,
  LocationSourceBadge,
  RiskBadge,
  StatusBadge,
} from '../components/Badges';

function TrendBadge({ trend }) {
  if (trend === 'RISING') {
    return (
      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-red-700 bg-red-50 border border-red-200 px-3 py-1 rounded-lg">
        <TrendingUp className="w-4 h-4" />
        Water level rising
      </span>
    );
  }
  if (trend === 'FALLING') {
    return (
      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-lg">
        <TrendingDown className="w-4 h-4" />
        Water level falling
      </span>
    );
  }
  if (trend === 'STABLE') {
    return (
      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-700 bg-slate-100 border border-slate-200 px-3 py-1 rounded-lg">
        <Minus className="w-4 h-4" />
        Water level stable
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-500 bg-slate-100 border border-slate-200 px-3 py-1 rounded-lg">
      <Clock className="w-4 h-4" />
      Trend unavailable
    </span>
  );
}

export default function DeviceDetailPage({ liveTick, devices = [], lastTelemetryEvent = null }) {
  const { deviceId } = useParams();
  const navigate = useNavigate();

  const [device, setDevice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const reqSeqRef = useRef(0);
  const lastWsTsRef = useRef(null);

  const [showCalibration, setShowCalibration] = useState(false);
  const [calForm, setCalForm] = useState({
    mounting_height: '',
    safe_threshold: '',
    warning_threshold: '',
    danger_threshold: '',
  });
  const [calMsg, setCalMsg] = useState(null);
  const [savingCal, setSavingCal] = useState(false);

  const loadDevice = useCallback(async () => {
    const seq = ++reqSeqRef.current;
    try {
      const data = await api.getDevice(deviceId);
      if (seq !== reqSeqRef.current) return;
      if (lastWsTsRef.current && data?.last_seen && data.last_seen < lastWsTsRef.current) {
        return;
      }
      if (data?.last_seen) lastWsTsRef.current = data.last_seen;
      setDevice(data);
      setError(null);
      setCalForm((prev) =>
        prev.mounting_height === ''
          ? {
              mounting_height: String(data.mounting_height),
              safe_threshold: String(data.safe_threshold),
              warning_threshold: String(data.warning_threshold),
              danger_threshold: String(data.danger_threshold),
            }
          : prev
      );
    } catch (err) {
      if (seq === reqSeqRef.current) {
        setError(err.message);
      }
    } finally {
      if (seq === reqSeqRef.current) {
        setLoading(false);
      }
    }
  }, [deviceId]);

  useEffect(() => {
    loadDevice();
  }, [loadDevice, liveTick]);

  // Apply live WebSocket telemetry immediately without waiting for HTTP round-trip
  useEffect(() => {
    const normalizedId = decodeURIComponent(deviceId || '').trim().toUpperCase();
    if (!lastTelemetryEvent || lastTelemetryEvent.device_id !== normalizedId) return;
    const incomingReading = lastTelemetryEvent.reading;
    if (!incomingReading) return;

    reqSeqRef.current += 1;
    if (incomingReading.timestamp) {
      lastWsTsRef.current = incomingReading.timestamp;
    }

    setDevice((prev) => {
      if (!prev) return prev;
      const nextReadings = [
        incomingReading,
        ...(prev.recent_readings || []).filter((r) => r.id !== incomingReading.id),
      ].slice(0, 30);
      return {
        ...prev,
        status: 'ONLINE',
        connection_state: 'ONLINE',
        freshness: 'FRESH',
        last_seen: incomingReading.timestamp,
        last_seen_age_seconds: 0,
        latest_water_depth: incomingReading.water_depth,
        latest_raw_distance: incomingReading.raw_distance,
        latest_risk_level: incomingReading.risk_level,
        latest_location_source: incomingReading.location_source,
        latest_latitude: incomingReading.latitude,
        latest_longitude: incomingReading.longitude,
        total_readings: (prev.total_readings || 0) + 1,
        success_count: (prev.success_count || 0) + 1,
        recent_readings: nextReadings,
      };
    });
  }, [deviceId, lastTelemetryEvent]);

  const chartData = useMemo(() => {
    if (!device?.recent_readings) return [];
    return [...device.recent_readings]
      .filter((r) => r.transmission_status === 'SUCCESS' && r.water_depth !== null)
      .reverse()
      .map((r) => ({
        time: formatDateTime(r.timestamp).time,
        depth: r.water_depth,
      }));
  }, [device]);

  const handleSaveCalibration = async (e) => {
    e.preventDefault();
    setSavingCal(true);
    setCalMsg(null);
    try {
      await api.updateDevice(deviceId, {
        mounting_height: Number(calForm.mounting_height),
        safe_threshold: Number(calForm.safe_threshold),
        warning_threshold: Number(calForm.warning_threshold),
        danger_threshold: Number(calForm.danger_threshold),
      });
      await loadDevice();
      setCalMsg({ type: 'ok', text: 'Calibration updated.' });
    } catch (err) {
      setCalMsg({ type: 'err', text: err.message });
    } finally {
      setSavingCal(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">
        Loading device telemetry...
      </div>
    );
  }

  if (error || !device) {
    return (
      <div className="space-y-4">
        <button
          onClick={() => navigate('/')}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-700 hover:text-slate-900"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Device Dashboard
        </button>
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-6 text-sm">
          {error || 'Device not found.'}
        </div>
      </div>
    );
  }

  const dt = formatDateTime(device.last_seen);
  const depthVal = device.latest_water_depth;
  const maxGauge = Math.max(device.mounting_height || 70, device.danger_threshold + 15);
  const fillPct =
    depthVal !== null && depthVal !== undefined
      ? Math.min(100, Math.max(0, (depthVal / maxGauge) * 100))
      : 0;

  const gaugeColor =
    device.latest_risk_level === 'DANGER'
      ? 'bg-red-500'
      : device.latest_risk_level === 'WARNING'
      ? 'bg-amber-500'
      : device.latest_risk_level === 'SAFE'
      ? 'bg-emerald-500'
      : 'bg-slate-400';

  const isOutdated = device.status === 'OFFLINE' || device.freshness !== 'FRESH';

  return (
    <div className="space-y-5">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          onClick={() => navigate('/')}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-200 text-slate-700 hover:bg-slate-100"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Device Dashboard
        </button>

        <div className="flex items-center gap-2">
          <StatusBadge status={device.status} />
          <DataSourceBadge source={device.data_source} />
          <FreshnessBadge freshness={device.freshness} />
        </div>
      </div>

      {/* Outdated / Offline Warning */}
      {isOutdated && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl px-4 py-3 flex items-start gap-3 text-amber-900">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="text-xs leading-relaxed">
            <span className="font-bold">Outdated or Offline Telemetry:</span> This device is currently{' '}
            <span className="font-semibold">{device.status}</span> (freshness:{' '}
            <span className="font-semibold">{device.freshness}</span>). The values shown below represent the last
            recorded transmission from {dt.full}, not live road conditions.
          </div>
        </div>
      )}

      {/* Two-column layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* LEFT SIDE — ROAD WATER DEPTH */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
            <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-100">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Road Water Depth
                </div>
                <div className="text-sm text-slate-600 mt-0.5">
                  {device.road_name} • {device.locality}
                </div>
              </div>
              <button
                onClick={() => setShowCalibration((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200"
              >
                <Sliders className="w-3.5 h-3.5" />
                Calibrate Sensor
              </button>
            </div>

            {/* Depth Hero + Vertical Gauge */}
            <div className="mt-6 grid grid-cols-1 sm:grid-cols-12 gap-6 items-center">
              <div className="sm:col-span-4 flex flex-col items-center">
                <div className="relative w-24 h-56 rounded-xl border-2 border-slate-300 bg-slate-100 overflow-hidden flex flex-col justify-end">
                  {/* Threshold lines */}
                  <div
                    className="absolute left-0 right-0 border-t border-dashed border-red-500 z-10"
                    style={{ bottom: `${Math.min(98, (device.danger_threshold / maxGauge) * 100)}%` }}
                    title={`Danger: ${device.danger_threshold} cm`}
                  />
                  <div
                    className="absolute left-0 right-0 border-t border-dashed border-amber-500 z-10"
                    style={{ bottom: `${Math.min(95, (device.warning_threshold / maxGauge) * 100)}%` }}
                    title={`Warning: ${device.warning_threshold} cm`}
                  />
                  {/* Water fill */}
                  <div
                    className={`w-full transition-all duration-500 ${gaugeColor} opacity-85`}
                    style={{ height: `${fillPct}%` }}
                  />
                </div>
                <div className="mt-2 text-[11px] text-slate-500 text-center">
                  Scale: 0 – {maxGauge} cm
                </div>
              </div>

              <div className="sm:col-span-8 space-y-4">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Calculated Water Depth
                  </div>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="text-5xl font-extrabold text-slate-900 tracking-tight">
                      {depthVal !== null && depthVal !== undefined ? depthVal : '—'}
                    </span>
                    <span className="text-xl font-semibold text-slate-500">cm</span>
                  </div>
                  <div className="mt-1 text-xs text-slate-500 font-mono">
                    {device.sensor_type === 'DIRECT_DEPTH'
                      ? 'Direct depth sensor reading'
                      : `Formula: ${device.mounting_height} cm (mount) − ${
                          device.latest_raw_distance ?? '—'
                        } cm (raw)`}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div>
                    <div className="text-[11px] font-semibold uppercase text-slate-400 mb-1">
                      Status
                    </div>
                    <RiskBadge risk={device.latest_risk_level} />
                  </div>
                  <div>
                    <div className="text-[11px] font-semibold uppercase text-slate-400 mb-1">
                      Trend
                    </div>
                    <TrendBadge trend={device.trend} />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 text-xs">
                  <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-2">
                    <div className="text-emerald-700 font-semibold">Safe</div>
                    <div className="font-mono text-emerald-900">&lt; {device.warning_threshold} cm</div>
                  </div>
                  <div className="bg-amber-50 border border-amber-200 rounded-lg p-2">
                    <div className="text-amber-800 font-semibold">Warning</div>
                    <div className="font-mono text-amber-900">
                      ≥ {device.warning_threshold} cm
                    </div>
                  </div>
                  <div className="bg-red-50 border border-red-200 rounded-lg p-2">
                    <div className="text-red-700 font-semibold">Danger</div>
                    <div className="font-mono text-red-900">≥ {device.danger_threshold} cm</div>
                  </div>
                </div>
              </div>
            </div>

            {/* Inline Calibration Panel */}
            {showCalibration && (
              <form
                onSubmit={handleSaveCalibration}
                className="mt-6 pt-5 border-t border-slate-200 bg-slate-50 rounded-xl p-4 space-y-3"
              >
                <div className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  Device Calibration & Flood Thresholds
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <label className="text-xs text-slate-600">
                    Mounting Height (cm)
                    <input
                      type="number"
                      step="0.5"
                      required
                      value={calForm.mounting_height}
                      onChange={(e) => setCalForm({ ...calForm, mounting_height: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm bg-white"
                    />
                  </label>
                  <label className="text-xs text-slate-600">
                    Safe Max (cm)
                    <input
                      type="number"
                      step="0.5"
                      required
                      value={calForm.safe_threshold}
                      onChange={(e) => setCalForm({ ...calForm, safe_threshold: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm bg-white"
                    />
                  </label>
                  <label className="text-xs text-slate-600">
                    Warning (cm)
                    <input
                      type="number"
                      step="0.5"
                      required
                      value={calForm.warning_threshold}
                      onChange={(e) =>
                        setCalForm({ ...calForm, warning_threshold: e.target.value })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm bg-white"
                    />
                  </label>
                  <label className="text-xs text-slate-600">
                    Danger (cm)
                    <input
                      type="number"
                      step="0.5"
                      required
                      value={calForm.danger_threshold}
                      onChange={(e) => setCalForm({ ...calForm, danger_threshold: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm bg-white"
                    />
                  </label>
                </div>
                <div className="flex items-center justify-between gap-3">
                  {calMsg ? (
                    <span
                      className={`text-xs font-medium ${
                        calMsg.type === 'ok' ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {calMsg.text}
                    </span>
                  ) : (
                    <span />
                  )}
                  <button
                    type="submit"
                    disabled={savingCal}
                    className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50"
                  >
                    {savingCal ? 'Saving...' : 'Save Calibration'}
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Water-Level Trend Chart */}
          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Water-Level Trend</h2>
                <p className="text-xs text-slate-500">Recent valid water depth readings (cm)</p>
              </div>
              <DataSourceBadge source={device.data_source} />
            </div>

            {chartData.length === 0 ? (
              <div className="h-56 flex items-center justify-center text-xs text-slate-400">
                No valid readings available for trend chart yet.
              </div>
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="time" tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#64748b' }}
                      domain={[0, Math.max(40, device.danger_threshold + 10)]}
                    />
                    <Tooltip
                      contentStyle={{
                        fontSize: '12px',
                        borderRadius: '8px',
                        borderColor: '#cbd5e1',
                      }}
                    />
                    <ReferenceLine
                      y={device.warning_threshold}
                      stroke="#d97706"
                      strokeDasharray="4 4"
                      label={{ value: 'Warn', position: 'insideTopRight', fontSize: 10, fill: '#d97706' }}
                    />
                    <ReferenceLine
                      y={device.danger_threshold}
                      stroke="#dc2626"
                      strokeDasharray="4 4"
                      label={{ value: 'Danger', position: 'insideTopRight', fontSize: 10, fill: '#dc2626' }}
                    />
                    <Area
                      type="monotone"
                      dataKey="depth"
                      name="Water Depth (cm)"
                      stroke="#2563eb"
                      strokeWidth={2}
                      fill="#dbeafe"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT SIDE — DEVICE AND READING DETAILS */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
            <h2 className="text-sm font-bold text-slate-900 pb-3 border-b border-slate-100">
              Device & Reading Details
            </h2>

            <dl className="mt-4 divide-y divide-slate-100 text-xs">
              {[
                ['Vehicle ID', device.vehicle_id, true],
                ['Bus Route', device.route_number || 'Unassigned', false],
                ['Vehicle Type', device.vehicle_type, false],
                ['ESP32 Device ID', device.device_id, true],
                ['Sensor Type', device.sensor_type, true],
                ['Connection Status', <StatusBadge key="st" status={device.status} />, false],
                ['Reading Freshness', <FreshnessBadge key="fr" freshness={device.freshness} />, false],
                ['Last Updated Date', dt.date, false],
                ['Last Updated Time', dt.time, true],
                ['Road Name', device.road_name, false],
                ['Locality', device.locality, false],
                [
                  'Coordinates',
                  <span key="coords" className="inline-flex items-center gap-2 font-mono">
                    {device.latest_latitude != null && device.latest_longitude != null
                      ? `${Number(device.latest_latitude).toFixed(4)}, ${Number(device.latest_longitude).toFixed(4)}`
                      : 'Unavailable'}
                    <LocationSourceBadge source={device.latest_location_source} />
                  </span>,
                  false,
                ],
                [
                  'Raw Sensor Distance',
                  device.latest_raw_distance !== null && device.latest_raw_distance !== undefined
                    ? `${device.latest_raw_distance} cm`
                    : '—',
                  true,
                ],
                [
                  'Calculated Water Depth',
                  depthVal !== null && depthVal !== undefined ? `${depthVal} cm` : '—',
                  true,
                ],
                ['Sensor Mounting Height', `${device.mounting_height} cm`, true],
                ['Data Source', <DataSourceBadge key="ds" source={device.data_source} />, false],
              ].map(([label, val, mono]) => (
                <div key={label} className="py-2.5 flex items-center justify-between gap-3">
                  <dt className="text-slate-500 font-medium">{label}</dt>
                  <dd className={`text-slate-900 font-semibold text-right ${mono ? 'font-mono' : ''}`}>
                    {val}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          {/* Communication History */}
          {lastTelemetryEvent && lastTelemetryEvent.device_id === device.device_id && (
            <div className="bg-white rounded-xl border border-emerald-200 p-4 shadow-sm text-xs">
              <div className="font-bold text-slate-900 mb-2">Live Telemetry Latency Breakdown</div>
              <div className="grid grid-cols-2 gap-2 font-mono">
                <div>ESP32 Tx: {lastTelemetryEvent.esp32_tx_latency_ms ?? '—'} ms</div>
                <div>Backend DB: {lastTelemetryEvent.backend_processing_ms ?? '—'} ms</div>
                <div>Web Update: {lastTelemetryEvent.website_update_latency_ms} ms</div>
                <div className="font-bold text-emerald-800">
                  End-to-End: {lastTelemetryEvent.total_end_to_end_ms} ms
                </div>
              </div>
            </div>
          )}

          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h2 className="text-sm font-bold text-slate-900">Communication History</h2>
              <div className="text-xs text-slate-500">
                <span className="text-emerald-700 font-semibold">{device.success_count} ok</span> •{' '}
                <span className="text-red-600 font-semibold">{device.failed_count} failed</span>
              </div>
            </div>

            <div className="mt-3 max-h-72 overflow-y-auto divide-y divide-slate-100">
              {(device.recent_readings || []).slice(0, 12).map((r) => {
                const rdt = formatDateTime(r.timestamp);
                const ok = r.transmission_status === 'SUCCESS';
                return (
                  <div key={r.id} className="py-2.5 flex items-start justify-between gap-2 text-xs">
                    <div className="flex items-start gap-2 min-w-0">
                      {ok ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                      ) : (
                        <XCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0">
                        <div className="font-medium text-slate-800">
                          {ok ? `Depth: ${r.water_depth} cm (Raw: ${r.raw_distance ?? '—'} cm)` : 'Transmission Failed'}
                        </div>
                        {!ok && r.error_message && (
                          <div className="text-[11px] text-red-600 truncate">{r.error_message}</div>
                        )}
                        <div className="text-[11px] text-slate-400 font-mono">{rdt.full}</div>
                      </div>
                    </div>
                    <RiskBadge risk={r.risk_level} />
                  </div>
                );
              })}
              {(!device.recent_readings || device.recent_readings.length === 0) && (
                <div className="py-6 text-center text-xs text-slate-400">
                  No transmissions recorded yet.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
