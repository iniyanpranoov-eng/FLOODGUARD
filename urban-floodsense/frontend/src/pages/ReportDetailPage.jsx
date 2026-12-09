import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Bus, MapPin, Clock, CheckCircle2, AlertTriangle } from 'lucide-react';
import { api, formatDateTime } from '../api/client';
import { DataSourceBadge, ReportStatusBadge, RiskBadge } from '../components/Badges';

export default function ReportDetailPage({ liveTick }) {
  const { reportId } = useParams();
  const navigate = useNavigate();
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadReport = useCallback(async () => {
    try {
      const data = await api.getReport(reportId);
      setReport(data);
      setError(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [reportId]);

  useEffect(() => {
    loadReport();
  }, [loadReport, liveTick]);

  if (loading) {
    return (
      <div className="bg-white rounded-lg border border-slate-200 p-8 text-center text-sm text-slate-500">
        Loading flood report...
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="space-y-4">
        <button
          onClick={() => navigate('/')}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-700 hover:text-slate-900"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Dashboard
        </button>
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-6 text-sm">
          {error || 'Flood report not found.'}
        </div>
      </div>
    );
  }

  const detected = formatDateTime(report.detected_at);
  const updated = formatDateTime(report.last_updated_at);
  const resolved = report.resolved_at ? formatDateTime(report.resolved_at) : null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          onClick={() => navigate('/')}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Dashboard
        </button>

        <div className="flex items-center gap-2">
          <ReportStatusBadge status={report.status} />
          <RiskBadge risk={report.risk_level} />
          <DataSourceBadge source={report.data_source} />
        </div>
      </div>

      {/* Report Summary Card */}
      <div className="bg-white rounded-lg border border-slate-200 p-6 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4 pb-4 border-b border-slate-100">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-emerald-800">
              Flood Incident #{report.id}
            </div>
            <h2 className="text-xl font-bold text-slate-900 mt-1 flex items-center gap-2">
              <MapPin className="w-5 h-5 text-emerald-700 shrink-0" />
              <span>
                {report.road_name}, {report.locality}
              </span>
            </h2>
            <div className="mt-1 text-xs text-slate-500 font-mono">
              Coordinates: {Number(report.latitude).toFixed(4)}, {Number(report.longitude).toFixed(4)}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
            <div className="bg-slate-50 border border-slate-200 rounded-md px-3 py-2">
              <div className="text-slate-500">Latest Depth</div>
              <div className="text-lg font-bold text-slate-900 font-mono">
                {report.latest_water_depth} cm
              </div>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-md px-3 py-2">
              <div className="text-slate-500">Peak Depth</div>
              <div className="text-lg font-bold text-red-700 font-mono">
                {report.peak_water_depth} cm
              </div>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-md px-3 py-2">
              <div className="text-slate-500">Linked Readings</div>
              <div className="text-lg font-bold text-slate-900 font-mono">
                {report.reading_count}
              </div>
            </div>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
          <div className="space-y-2">
            <div className="font-semibold text-slate-700 uppercase tracking-wider text-[11px]">
              Incident Timeline & Confirmation
            </div>
            <div className="flex items-center gap-2 text-slate-600">
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              <span>Detected:</span>
              <span className="font-mono font-semibold text-slate-900">{detected.full}</span>
            </div>
            <div className="flex items-center gap-2 text-slate-600">
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              <span>Last Updated:</span>
              <span className="font-mono font-semibold text-slate-900">{updated.full}</span>
            </div>
            {resolved && (
              <div className="flex items-center gap-2 text-emerald-700">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Resolved:</span>
                <span className="font-mono font-semibold">{resolved.full}</span>
              </div>
            )}
            <div className="pt-1 text-slate-500 flex items-center gap-2">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
              <span>
                Elevated confirmation streak: <strong>{report.consecutive_elevated_count}</strong> | Normal
                recovery streak: <strong>{report.consecutive_normal_count}</strong>
              </span>
            </div>
          </div>

          <div className="space-y-2">
            <div className="font-semibold text-slate-700 uppercase tracking-wider text-[11px]">
              Reporting Buses & Routes ({report.reporting_vehicles?.length || 0})
            </div>
            <div className="flex flex-wrap gap-2">
              {(report.reporting_vehicles || []).map((v) => (
                <button
                  key={v.device_id}
                  onClick={() => navigate(`/devices/${encodeURIComponent(v.device_id)}`)}
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-900 hover:bg-emerald-100 text-xs font-medium"
                >
                  <Bus className="w-3.5 h-3.5 text-emerald-700" />
                  <span className="font-mono font-bold">{v.vehicle_id}</span>
                  <span className="text-emerald-700">• {v.route_number}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Linked Sensor Readings Table */}
      <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900">
            Related Sensor Readings ({report.readings?.length || 0})
          </h3>
          <span className="text-xs text-slate-500">Grouped under Incident #{report.id}</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Timestamp</th>
                <th className="px-4 py-2.5 font-semibold">Bus & Route</th>
                <th className="px-4 py-2.5 font-semibold">Raw Distance</th>
                <th className="px-4 py-2.5 font-semibold">Water Depth</th>
                <th className="px-4 py-2.5 font-semibold">Risk</th>
                <th className="px-4 py-2.5 font-semibold">Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(report.readings || []).map((r) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-mono text-slate-700">
                    {formatDateTime(r.timestamp).full}
                  </td>
                  <td className="px-4 py-2.5">
                    <span className="font-mono font-semibold text-slate-900">{r.vehicle_id}</span>{' '}
                    <span className="text-slate-500">({r.route_number})</span>
                  </td>
                  <td className="px-4 py-2.5 font-mono text-slate-600">
                    {r.raw_distance !== null ? `${r.raw_distance} cm` : '—'}
                  </td>
                  <td className="px-4 py-2.5 font-mono font-bold text-slate-900">
                    {r.water_depth !== null ? `${r.water_depth} cm` : '—'}
                  </td>
                  <td className="px-4 py-2.5">
                    <RiskBadge risk={r.risk_level} />
                  </td>
                  <td className="px-4 py-2.5">
                    <DataSourceBadge source={r.data_source} />
                  </td>
                </tr>
              ))}
              {(!report.readings || report.readings.length === 0) && (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-slate-400">
                    No sensor readings linked to this report yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
