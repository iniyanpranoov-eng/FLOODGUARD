import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowLeft,
  Bus,
  Clock,
  Droplets,
  Navigation,
  TrendingDown,
  TrendingUp,
  Minus,
} from 'lucide-react';
import { fetchPublicRoadDetail } from '../api/client';
import { DataSourceBadge, FreshnessBadge, RiskBadge } from '../components/StatusBadges';
import { formatDateTime, formatRelativeTime } from '../utils/safety';

export default function RoadDetailsPage() {
  const { roadId } = useParams();
  const [road, setRoad] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const data = await fetchPublicRoadDetail(roadId);
        if (active) {
          setRoad(data);
          setError('');
        }
      } catch (err) {
        if (active) setError(err.message || 'Unable to load road details.');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    const timer = setInterval(load, 10000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [roadId]);

  const chartData = useMemo(() => {
    if (!road?.recent_readings?.length) return [];
    return [...road.recent_readings]
      .reverse()
      .map((r) => ({
        time: new Date(r.timestamp).toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
        }),
        depth: r.water_depth != null ? Number(Number(r.water_depth).toFixed(1)) : 0,
      }));
  }, [road]);

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 text-sm text-charcoal-muted">
        Loading road flood details...
      </div>
    );
  }

  if (error || !road) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-4">
        <Link to="/map" className="inline-flex items-center gap-1.5 text-sm font-semibold text-forest">
          <ArrowLeft className="w-4 h-4" />
          Back to Live Flood Map
        </Link>
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-sm text-red-700">
          {error || 'Road not found.'}
        </div>
      </div>
    );
  }

  const incidentStatus = road.active_report?.status || 'No Active Incident';
  const trend = road.trend || 'UNKNOWN';

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/map"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-forest hover:underline"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Live Flood Map
        </Link>

        <Link
          to={`/route?endName=${encodeURIComponent(road.road_name)}&endLat=${road.latitude}&endLng=${road.longitude}`}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-forest text-white text-xs font-semibold hover:bg-forest-dark"
        >
          <Navigation className="w-3.5 h-3.5" />
          Check Route to Here
        </Link>
      </div>

      {/* Stale / Insufficient Data Notice */}
      {road.data_notice && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          <div className="text-sm text-amber-900">
            <strong className="block font-semibold">Data Freshness Notice</strong>
            <span>{road.data_notice}</span>
          </div>
        </div>
      )}

      {/* Main Header Card */}
      <div className="bg-white border border-surface-border rounded-lg p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-charcoal">{road.road_name}</h1>
            <p className="text-sm text-charcoal-muted">{road.locality}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <RiskBadge riskLevel={road.effective_risk_level} freshness={road.freshness} />
            <FreshnessBadge freshness={road.freshness} />
            <DataSourceBadge dataSource={road.data_source} />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-3 border-t border-surface-border">
          <div>
            <span className="text-xs text-charcoal-muted flex items-center gap-1">
              <Droplets className="w-3.5 h-3.5 text-forest" />
              Current Water Depth
            </span>
            <p className="text-xl font-bold text-charcoal mt-1">
              {road.latest_water_depth != null
                ? `${Number(road.latest_water_depth).toFixed(1)} cm`
                : 'Unavailable'}
            </p>
          </div>

          <div>
            <span className="text-xs text-charcoal-muted">Incident Status</span>
            <p className="text-base font-bold text-charcoal mt-1">{incidentStatus}</p>
            <span className="text-[11px] text-charcoal-muted">
              Trend:{' '}
              <span className="inline-flex items-center gap-0.5 font-semibold">
                {trend === 'RISING' && <TrendingUp className="w-3 h-3 text-red-600" />}
                {trend === 'FALLING' && <TrendingDown className="w-3 h-3 text-emerald-600" />}
                {trend === 'STABLE' && <Minus className="w-3 h-3 text-slate-500" />}
                {trend}
              </span>
            </span>
          </div>

          <div>
            <span className="text-xs text-charcoal-muted">Recent Reports</span>
            <p className="text-xl font-bold text-charcoal mt-1">{road.report_count || 0}</p>
            <span className="text-[11px] text-charcoal-muted">
              {road.vehicle_count || 0} reporting vehicle(s)
            </span>
          </div>

          <div>
            <span className="text-xs text-charcoal-muted flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-forest" />
              Last Updated
            </span>
            <p className="text-sm font-semibold text-charcoal mt-1">
              {formatRelativeTime(road.latest_report_time)}
            </p>
            <span className="text-[11px] text-charcoal-muted">
              {formatDateTime(road.latest_report_time)}
            </span>
          </div>
        </div>
      </div>

      {/* Water-Level History Graph */}
      <div className="bg-white border border-surface-border rounded-lg p-5 sm:p-6 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-charcoal">Water-Level History (cm)</h2>
            <p className="text-xs text-charcoal-muted">
              Recent ultrasonic sensor depth readings recorded along this road
            </p>
          </div>
          <DataSourceBadge dataSource={road.data_source} />
        </div>

        {chartData.length === 0 ? (
          <div className="h-56 flex items-center justify-center bg-surface-muted rounded border border-surface-border text-sm text-charcoal-muted">
            Insufficient historical readings to display a graph.
          </div>
        ) : (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E1E5E2" />
                <XAxis dataKey="time" tick={{ fontSize: 11, fill: '#4B5550' }} />
                <YAxis tick={{ fontSize: 11, fill: '#4B5550' }} unit=" cm" />
                <Tooltip
                  contentStyle={{
                    borderRadius: '6px',
                    border: '1px solid #E1E5E2',
                    fontSize: '12px',
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="depth"
                  name="Water Depth (cm)"
                  stroke="#1B4332"
                  strokeWidth={2.5}
                  dot={{ r: 3, fill: '#1B4332' }}
                  activeDot={{ r: 5 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Reporting Vehicles */}
      <div className="bg-white border border-surface-border rounded-lg p-5 sm:p-6 space-y-3">
        <h2 className="text-base font-bold text-charcoal">Reporting Vehicles</h2>
        {road.reporting_vehicles_details?.length ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {road.reporting_vehicles_details.map((v) => (
              <div
                key={v.device_id}
                className="flex items-center justify-between p-3 rounded-md bg-surface-muted border border-surface-border"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-md bg-sage-tint flex items-center justify-center text-forest">
                    <Bus className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-charcoal">
                      {v.vehicle_id} · {v.route_number}
                    </p>
                    <p className="text-xs text-charcoal-muted">
                      {v.vehicle_type} ({v.device_id})
                    </p>
                  </div>
                </div>
                <DataSourceBadge dataSource={v.data_source} />
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-charcoal-muted">
            No vehicle details available for this road.
          </p>
        )}
      </div>
    </div>
  );
}
