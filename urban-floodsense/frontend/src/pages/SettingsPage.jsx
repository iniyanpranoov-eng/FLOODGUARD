import React, { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { api } from '../api/client';

export default function SettingsPage({ onRefresh }) {
  const [form, setForm] = useState({
    online_window_seconds: '90',
    stale_window_seconds: '180',
    location_match_radius_meters: '120',
    simulation_interval_seconds: '6',
    min_valid_distance_cm: '2',
    max_valid_distance_cm: '500',
    flood_confirm_readings: '2',
    flood_resolve_readings: '3',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState(null);

  useEffect(() => {
    api
      .getSettings()
      .then((data) => {
        setForm({
          online_window_seconds: String(data.online_window_seconds ?? 90),
          stale_window_seconds: String(data.stale_window_seconds ?? 180),
          location_match_radius_meters: String(data.location_match_radius_meters ?? 120),
          simulation_interval_seconds: String(data.simulation_interval_seconds ?? 6),
          min_valid_distance_cm: String(data.min_valid_distance_cm ?? 2),
          max_valid_distance_cm: String(data.max_valid_distance_cm ?? 500),
          flood_confirm_readings: String(data.flood_confirm_readings ?? 2),
          flood_resolve_readings: String(data.flood_resolve_readings ?? 3),
        });
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      await api.updateSettings({
        online_window_seconds: Number(form.online_window_seconds),
        stale_window_seconds: Number(form.stale_window_seconds),
        location_match_radius_meters: Number(form.location_match_radius_meters),
        simulation_interval_seconds: Number(form.simulation_interval_seconds),
        min_valid_distance_cm: Number(form.min_valid_distance_cm),
        max_valid_distance_cm: Number(form.max_valid_distance_cm),
        flood_confirm_readings: Number(form.flood_confirm_readings),
        flood_resolve_readings: Number(form.flood_resolve_readings),
      });
      await onRefresh();
      setMsg({ type: 'ok', text: 'System settings saved.' });
    } catch (err) {
      setMsg({ type: 'err', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">
        Loading settings...
      </div>
    );
  }

  return (
    <div className="max-w-2xl bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
      <h2 className="text-base font-bold text-slate-900 pb-3 border-b border-slate-100">
        Basic System Configuration
      </h2>

      <form onSubmit={handleSave} className="mt-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="text-xs font-medium text-slate-700">
            Device Online Window (seconds)
            <input
              type="number"
              min="10"
              max="3600"
              required
              value={form.online_window_seconds}
              onChange={(e) => setForm({ ...form, online_window_seconds: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-mono"
            />
            <span className="text-[11px] text-slate-400">
              Devices silent longer than this are marked OFFLINE.
            </span>
          </label>

          <label className="text-xs font-medium text-slate-700">
            Stale Data Window (seconds)
            <input
              type="number"
              min="30"
              max="7200"
              required
              value={form.stale_window_seconds}
              onChange={(e) => setForm({ ...form, stale_window_seconds: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-mono"
            />
            <span className="text-[11px] text-slate-400">
              Readings older than this are marked UNAVAILABLE / UNKNOWN.
            </span>
          </label>

          <label className="text-xs font-medium text-slate-700">
            Location Match Radius (meters)
            <input
              type="number"
              min="20"
              max="2000"
              required
              value={form.location_match_radius_meters}
              onChange={(e) => setForm({ ...form, location_match_radius_meters: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-mono"
            />
          </label>

          <label className="text-xs font-medium text-slate-700">
            Simulation Interval (seconds)
            <input
              type="number"
              min="2"
              max="120"
              required
              value={form.simulation_interval_seconds}
              onChange={(e) => setForm({ ...form, simulation_interval_seconds: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-mono"
            />
          </label>

          <label className="text-xs font-medium text-slate-700">
            Min Valid Sensor Distance (cm)
            <input
              type="number"
              step="0.5"
              required
              value={form.min_valid_distance_cm}
              onChange={(e) => setForm({ ...form, min_valid_distance_cm: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-mono"
            />
          </label>

          <label className="text-xs font-medium text-slate-700">
            Max Valid Sensor Distance (cm)
            <input
              type="number"
              step="1"
              required
              value={form.max_valid_distance_cm}
              onChange={(e) => setForm({ ...form, max_valid_distance_cm: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-mono"
            />
          </label>

          <label className="text-xs font-medium text-slate-700">
            Confirm Flood Readings
            <input
              type="number"
              min="1"
              max="20"
              required
              value={form.flood_confirm_readings}
              onChange={(e) => setForm({ ...form, flood_confirm_readings: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-mono"
            />
            <span className="text-[11px] text-slate-400">
              Elevated readings needed to mark a report Active.
            </span>
          </label>

          <label className="text-xs font-medium text-slate-700">
            Resolve Flood Readings
            <input
              type="number"
              min="1"
              max="20"
              required
              value={form.flood_resolve_readings}
              onChange={(e) => setForm({ ...form, flood_resolve_readings: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-mono"
            />
            <span className="text-[11px] text-slate-400">
              Consecutive Normal readings needed to mark Resolved.
            </span>
          </label>
        </div>

        {msg && (
          <div
            className={`text-xs font-medium rounded-lg px-3 py-2 border ${
              msg.type === 'ok'
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-red-50 text-red-700 border-red-200'
            }`}
          >
            {msg.text}
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-md text-xs font-semibold bg-emerald-800 text-white hover:bg-emerald-900 disabled:opacity-50"
        >
          <Save className="w-3.5 h-3.5" />
          {saving ? 'Saving...' : 'Save Settings'}
        </button>
      </form>
    </div>
  );
}
