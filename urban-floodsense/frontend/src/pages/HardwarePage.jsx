import React, { useMemo, useState } from 'react';
import {
  Cpu,
  KeyRound,
  Copy,
  Check,
  Send,
  ShieldAlert,
  Navigation,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { api, formatDateTime } from '../api/client';
import { DataSourceBadge, StatusBadge } from '../components/Badges';

const INITIAL_FORM = {
  device_id: '',
  vehicle_id: '',
  vehicle_type: 'City Bus',
  sensor_type: 'JSN-SR04T',
  mounting_height: '70',
  safe_threshold: '5',
  warning_threshold: '15',
  danger_threshold: '30',
  location_mode: 'FIXED',
  configured_latitude: '12.9784',
  configured_longitude: '80.2186',
  road_name: 'Ram Nagar Main Road',
  locality: 'Ram Nagar, Velachery',
  route_number: 'Route 5B',
};

export default function HardwarePage({ devices, onRefresh }) {
  const [form, setForm] = useState(INITIAL_FORM);
  const [regBusy, setRegBusy] = useState(false);
  const [regError, setRegError] = useState(null);
  const [createdInfo, setCreatedInfo] = useState(null);
  const [copiedToken, setCopiedToken] = useState(false);

  // Test Hardware Connection state
  const [testDeviceId, setTestDeviceId] = useState('');
  const [testToken, setTestToken] = useState('');
  const [testDistance, setTestDistance] = useState('52');
  const [testLat, setTestLat] = useState('');
  const [testLon, setTestLon] = useState('');
  const [testBusy, setTestBusy] = useState(false);
  const [testResult, setTestResult] = useState(null);

  const selectedTestDevice = useMemo(() => {
    const targetId = testDeviceId || createdInfo?.device?.device_id || devices[0]?.device_id || '';
    return devices.find((d) => d.device_id === targetId) || null;
  }, [devices, testDeviceId, createdInfo]);

  const handleRegister = async (e) => {
    e.preventDefault();
    setRegBusy(true);
    setRegError(null);
    try {
      const payload = {
        ...form,
        mounting_height: Number(form.mounting_height),
        safe_threshold: Number(form.safe_threshold),
        warning_threshold: Number(form.warning_threshold),
        danger_threshold: Number(form.danger_threshold),
        configured_latitude: Number(form.configured_latitude),
        configured_longitude: Number(form.configured_longitude),
      };
      const res = await api.registerDevice(payload);
      setCreatedInfo(res);
      setTestDeviceId(res.device.device_id);
      setTestToken(res.device_token);
      setForm(INITIAL_FORM);
      await onRefresh();
    } catch (err) {
      setRegError(err.message);
    } finally {
      setRegBusy(false);
    }
  };

  const handleCopyToken = async (token) => {
    try {
      await navigator.clipboard.writeText(token);
      setCopiedToken(true);
      setTimeout(() => setCopiedToken(false), 2000);
    } catch {
      // clipboard unavailable
    }
  };

  const handleTestConnection = async (e) => {
    e.preventDefault();
    if (!selectedTestDevice) return;
    setTestBusy(true);
    setTestResult(null);
    try {
      const payload = {
        device_id: selectedTestDevice.device_id,
      };
      if (selectedTestDevice.sensor_type === 'DIRECT_DEPTH') {
        payload.water_depth = Number(testDistance);
      } else {
        payload.raw_distance = Number(testDistance);
      }
      if (selectedTestDevice.location_mode === 'GPS' && testLat && testLon) {
        payload.latitude = Number(testLat);
        payload.longitude = Number(testLon);
      }

      const res = await api.ingestReading(payload, testToken.trim());
      setTestResult({ ok: true, packet: res });
      await onRefresh();
    } catch (err) {
      setTestResult({ ok: false, error: err.message });
      await onRefresh();
    } finally {
      setTestBusy(false);
    }
  };

  const endpointUrl = `${window.location.protocol}//${window.location.hostname}:8000/api/readings`;
  const activeDisplayId = createdInfo?.device?.device_id || selectedTestDevice?.device_id || 'ESP32-BUS-004';

  const sampleJson = JSON.stringify(
    {
      device_id: activeDisplayId,
      raw_distance: 52.4,
      latitude: 12.9784,
      longitude: 80.2186,
    },
    null,
    2
  );

  return (
    <div className="space-y-6">
      {/* Hardware Safety Notice */}
      <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 flex items-start gap-3 text-amber-950">
        <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
        <div className="text-xs leading-relaxed">
          <span className="font-bold">ESP32 Hardware Voltage Safety:</span> ESP32 GPIO pins use{' '}
          <span className="font-semibold">3.3V logic</span>. Standard HC-SR04 Echo pins output{' '}
          <span className="font-semibold">5V</span> — always use a resistor voltage divider (e.g., 1kΩ + 2kΩ) on
          the Echo line before connecting to an ESP32 GPIO pin. Verify your module&apos;s datasheet before powering on.
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* A. REGISTER NEW DEVICE */}
        <div className="lg:col-span-6 bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
            <Cpu className="w-4 h-4 text-blue-600" />
            <h2 className="text-sm font-bold text-slate-900">A. Register New ESP32 Device</h2>
          </div>

          <form onSubmit={handleRegister} className="mt-4 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="text-xs font-medium text-slate-700">
                ESP32 Device ID (Unique)
                <input
                  type="text"
                  required
                  placeholder="ESP32-BUS-004"
                  value={form.device_id}
                  onChange={(e) => setForm({ ...form, device_id: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-mono"
                />
              </label>

              <label className="text-xs font-medium text-slate-700">
                Vehicle ID
                <input
                  type="text"
                  required
                  placeholder="BUS-004"
                  value={form.vehicle_id}
                  onChange={(e) => setForm({ ...form, vehicle_id: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-mono"
                />
              </label>

              <label className="text-xs font-medium text-slate-700">
                Vehicle Type
                <input
                  type="text"
                  required
                  value={form.vehicle_type}
                  onChange={(e) => setForm({ ...form, vehicle_type: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </label>

              <label className="text-xs font-medium text-slate-700">
                Sensor Type
                <select
                  value={form.sensor_type}
                  onChange={(e) => setForm({ ...form, sensor_type: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm bg-white"
                >
                  <option value="HC-SR04">HC-SR04 (Ultrasonic)</option>
                  <option value="JSN-SR04T">JSN-SR04T (Waterproof Ultrasonic)</option>
                  <option value="ULTRASONIC_GENERIC">Other Ultrasonic Distance Sensor</option>
                  <option value="DIRECT_DEPTH">Direct Water-Level Sensor (cm)</option>
                </select>
              </label>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
              <label className="text-xs font-medium text-slate-700">
                Mount Height (cm)
                <input
                  type="number"
                  step="0.5"
                  required
                  value={form.mounting_height}
                  onChange={(e) => setForm({ ...form, mounting_height: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm font-mono"
                />
              </label>
              <label className="text-xs font-medium text-slate-700">
                Safe Max (cm)
                <input
                  type="number"
                  step="0.5"
                  required
                  value={form.safe_threshold}
                  onChange={(e) => setForm({ ...form, safe_threshold: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm font-mono"
                />
              </label>
              <label className="text-xs font-medium text-slate-700">
                Warning (cm)
                <input
                  type="number"
                  step="0.5"
                  required
                  value={form.warning_threshold}
                  onChange={(e) => setForm({ ...form, warning_threshold: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm font-mono"
                />
              </label>
              <label className="text-xs font-medium text-slate-700">
                Danger (cm)
                <input
                  type="number"
                  step="0.5"
                  required
                  value={form.danger_threshold}
                  onChange={(e) => setForm({ ...form, danger_threshold: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm font-mono"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
              <label className="text-xs font-medium text-slate-700">
                Location Mode
                <select
                  value={form.location_mode}
                  onChange={(e) => setForm({ ...form, location_mode: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm bg-white"
                >
                  <option value="FIXED">Fixed Coordinates (Demo)</option>
                  <option value="GPS">GPS Module (Live)</option>
                </select>
              </label>
              <label className="text-xs font-medium text-slate-700">
                Latitude
                <input
                  type="number"
                  step="0.0001"
                  required
                  value={form.configured_latitude}
                  onChange={(e) => setForm({ ...form, configured_latitude: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm font-mono"
                />
              </label>
              <label className="text-xs font-medium text-slate-700">
                Longitude
                <input
                  type="number"
                  step="0.0001"
                  required
                  value={form.configured_longitude}
                  onChange={(e) => setForm({ ...form, configured_longitude: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm font-mono"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="text-xs font-medium text-slate-700">
                Road Name
                <input
                  type="text"
                  required
                  value={form.road_name}
                  onChange={(e) => setForm({ ...form, road_name: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </label>
              <label className="text-xs font-medium text-slate-700">
                Locality
                <input
                  type="text"
                  required
                  value={form.locality}
                  onChange={(e) => setForm({ ...form, locality: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </label>
              <label className="text-xs font-medium text-slate-700">
                Bus Route / Number
                <input
                  type="text"
                  required
                  placeholder="Route 5B"
                  value={form.route_number}
                  onChange={(e) => setForm({ ...form, route_number: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </label>
            </div>

            {regError && (
              <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5">
                {regError}
              </div>
            )}

            <button
              type="submit"
              disabled={regBusy}
              className="w-full py-2.5 rounded-lg text-sm font-semibold bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {regBusy ? 'Registering ESP32...' : 'Register Device & Generate Token'}
            </button>
          </form>
        </div>

        {/* B. DEVICE CONNECTION INFORMATION */}
        <div className="lg:col-span-6 space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4">
            <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
              <KeyRound className="w-4 h-4 text-emerald-600" />
              <h2 className="text-sm font-bold text-slate-900">B. Device Connection Information</h2>
            </div>

            {createdInfo && (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 space-y-2">
                <div className="text-xs font-bold text-emerald-900">
                  Device Registered: {createdInfo.device.device_id} ({createdInfo.device.vehicle_id})
                </div>
                <p className="text-[11px] text-emerald-800">{createdInfo.token_notice}</p>
                <div className="flex items-center gap-2 bg-white border border-emerald-300 rounded-lg px-3 py-2">
                  <code className="text-xs font-mono text-slate-900 flex-1 break-all">
                    {createdInfo.device_token}
                  </code>
                  <button
                    type="button"
                    onClick={() => handleCopyToken(createdInfo.device_token)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700"
                  >
                    {copiedToken ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedToken ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </div>
            )}

            <dl className="divide-y divide-slate-100 text-xs">
              <div className="py-2 flex justify-between gap-2">
                <dt className="text-slate-500">HTTP Method</dt>
                <dd className="font-mono font-bold text-blue-700">POST</dd>
              </div>
              <div className="py-2 flex justify-between gap-2">
                <dt className="text-slate-500">API Endpoint</dt>
                <dd className="font-mono text-slate-900 break-all">{endpointUrl}</dd>
              </div>
              <div className="py-2 flex justify-between gap-2">
                <dt className="text-slate-500">Auth Header</dt>
                <dd className="font-mono text-slate-900">X-Device-Token: &lt;your-device-token&gt;</dd>
              </div>
            </dl>

            <div>
              <div className="text-xs font-semibold text-slate-700 mb-1.5">
                Required JSON Request Body
              </div>
              <pre className="bg-slate-900 text-slate-100 rounded-lg p-3 text-xs font-mono overflow-x-auto">
                {sampleJson}
              </pre>
            </div>

            <div className="text-[11px] text-slate-500 leading-relaxed">
              Store the device token only in your ESP32 firmware configuration (never commit tokens to public
              frontend code). The server verifies the SHA-256 hash on every POST request.
            </div>
          </div>

          {/* D. GPS & FIXED LOCATION MODES */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-2">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Navigation className="w-4 h-4 text-teal-600" />
              D. GPS & Fixed Location Support
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              <span className="font-semibold">GPS Mode:</span> Uses live <code>latitude</code> and{' '}
              <code>longitude</code> sent by the ESP32 GPS module.
              <br />
              <span className="font-semibold">Fixed Coordinates Mode:</span> Uses the device&apos;s configured demo
              coordinates when no GPS module is attached, and tags every reading as <code>FIXED DEMO</code>.
            </p>
          </div>
        </div>
      </div>

      {/* C. TEST HARDWARE CONNECTION */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
        <div className="flex items-center justify-between flex-wrap gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <Send className="w-4 h-4 text-blue-600" />
            <h2 className="text-sm font-bold text-slate-900">C. Test Hardware Connection</h2>
          </div>
          {selectedTestDevice && (
            <div className="flex items-center gap-2">
              <StatusBadge status={selectedTestDevice.status} />
              <DataSourceBadge source={selectedTestDevice.data_source} />
            </div>
          )}
        </div>

        <div className="mt-4 grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleTestConnection} className="lg:col-span-6 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="text-xs font-medium text-slate-700">
                Target Device
                <select
                  value={selectedTestDevice?.device_id || ''}
                  onChange={(e) => setTestDeviceId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm bg-white font-mono"
                >
                  {devices.map((d) => (
                    <option key={d.device_id} value={d.device_id}>
                      {d.device_id} ({d.vehicle_id} - {d.data_source})
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-xs font-medium text-slate-700">
                {selectedTestDevice?.sensor_type === 'DIRECT_DEPTH'
                  ? 'Direct Water Depth (cm)'
                  : 'Test Raw Distance (cm)'}
                <input
                  type="number"
                  step="0.1"
                  required
                  value={testDistance}
                  onChange={(e) => setTestDistance(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-mono"
                />
              </label>
            </div>

            <label className="block text-xs font-medium text-slate-700">
              Device Token (X-Device-Token)
              <input
                type="password"
                required
                placeholder="Paste the token generated on registration..."
                value={testToken}
                onChange={(e) => setTestToken(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-mono"
              />
            </label>

            {selectedTestDevice?.location_mode === 'GPS' && (
              <div className="grid grid-cols-2 gap-3">
                <label className="text-xs font-medium text-slate-700">
                  GPS Latitude (Optional)
                  <input
                    type="number"
                    step="0.0001"
                    placeholder="12.9784"
                    value={testLat}
                    onChange={(e) => setTestLat(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-mono"
                  />
                </label>
                <label className="text-xs font-medium text-slate-700">
                  GPS Longitude (Optional)
                  <input
                    type="number"
                    step="0.0001"
                    placeholder="80.2186"
                    value={testLon}
                    onChange={(e) => setTestLon(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-mono"
                  />
                </label>
              </div>
            )}

            <button
              type="submit"
              disabled={testBusy || !selectedTestDevice}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              {testBusy ? 'Sending Test Packet...' : 'Test Connection (POST /api/readings)'}
            </button>
          </form>

          {/* Connection Diagnostics */}
          <div className="lg:col-span-6 space-y-3">
            {selectedTestDevice && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                  <div className="text-slate-500">Received Count</div>
                  <div className="mt-1 text-lg font-bold text-slate-900">
                    {selectedTestDevice.total_readings}
                  </div>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                  <div className="text-slate-500">Successful</div>
                  <div className="mt-1 text-lg font-bold text-emerald-700">
                    {selectedTestDevice.success_count}
                  </div>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                  <div className="text-slate-500">Failed</div>
                  <div className="mt-1 text-lg font-bold text-red-600">
                    {selectedTestDevice.failed_count}
                  </div>
                </div>
              </div>
            )}

            {selectedTestDevice && (
              <div className="text-xs text-slate-600 space-y-1 bg-slate-50 border border-slate-200 rounded-lg p-3">
                <div>
                  Last communication:{' '}
                  <span className="font-mono font-semibold text-slate-900">
                    {formatDateTime(selectedTestDevice.last_seen).full}
                  </span>
                </div>
                {selectedTestDevice.latest_packet_error && (
                  <div className="text-red-600">
                    Last error: {selectedTestDevice.latest_packet_error}
                  </div>
                )}
              </div>
            )}

            {testResult && (
              <div
                className={`rounded-lg border p-3 text-xs ${
                  testResult.ok
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-red-50 border-red-200 text-red-900'
                }`}
              >
                <div className="font-bold flex items-center gap-1.5 mb-1">
                  {testResult.ok ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      Connection Verified (200 OK)
                    </>
                  ) : (
                    <>
                      <XCircle className="w-4 h-4 text-red-600" />
                      Rejected by Backend
                    </>
                  )}
                </div>
                {testResult.ok ? (
                  <pre className="font-mono text-[11px] overflow-x-auto">
                    {JSON.stringify(testResult.packet, null, 2)}
                  </pre>
                ) : (
                  <div>{testResult.error}</div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
