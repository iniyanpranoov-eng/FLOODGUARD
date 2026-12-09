import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Bus, Clock, Droplets, Users } from 'lucide-react';
import { DataSourceBadge, FreshnessBadge, RiskBadge } from './StatusBadges';
import { formatDateTime, formatRelativeTime } from '../utils/safety';

export default function FloodMarkerPopup({ road }) {
  const depth =
    road.latest_water_depth !== null && road.latest_water_depth !== undefined
      ? `${Number(road.latest_water_depth).toFixed(1)} cm`
      : 'Unavailable';

  const vehicleCount = road.vehicle_count || (road.reporting_vehicle_id ? 1 : 0);
  const busId = road.reporting_vehicle_id || road.active_report?.primary_vehicle_id || 'Unavailable';
  const routeNumber = road.route_number || road.active_report?.primary_route_number || 'Unassigned';

  return (
    <div className="space-y-2.5 text-charcoal">
      <div>
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-sm font-bold text-charcoal leading-snug">{road.road_name}</h3>
          <DataSourceBadge dataSource={road.data_source} />
        </div>
        <p className="text-xs text-charcoal-muted">{road.locality}</p>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <RiskBadge riskLevel={road.effective_risk_level} freshness={road.freshness} />
        <FreshnessBadge freshness={road.freshness} />
      </div>

      <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs border-t border-b border-surface-border py-2">
        <div className="flex items-center gap-1.5 text-charcoal-muted">
          <Droplets className="w-3.5 h-3.5 text-forest shrink-0" />
          <span>
            Depth: <strong className="text-charcoal">{depth}</strong>
          </span>
        </div>
        <div className="flex items-center gap-1.5 text-charcoal-muted">
          <Users className="w-3.5 h-3.5 text-forest shrink-0" />
          <span>
            Vehicles: <strong className="text-charcoal">{vehicleCount}</strong>
          </span>
        </div>
        <div className="flex items-center gap-1.5 text-charcoal-muted">
          <Bus className="w-3.5 h-3.5 text-forest shrink-0" />
          <span className="truncate">
            ID: <strong className="text-charcoal">{busId}</strong>
          </span>
        </div>
        <div className="flex items-center gap-1.5 text-charcoal-muted">
          <span className="font-medium text-charcoal-muted">Route:</span>
          <strong className="text-charcoal truncate">{routeNumber}</strong>
        </div>
      </div>

      <div className="flex items-center justify-between text-[11px] text-charcoal-muted">
        <span className="flex items-center gap-1" title={formatDateTime(road.latest_report_time)}>
          <Clock className="w-3 h-3" />
          {road.latest_report_time ? `${formatDateTime(road.latest_report_time)} (${formatRelativeTime(road.latest_report_time)})` : 'No recent timestamp'}
        </span>
      </div>

      <Link
        to={`/roads/${road.id}`}
        className="flex items-center justify-center gap-1.5 w-full py-1.5 px-3 rounded bg-forest hover:bg-forest-dark text-white text-xs font-semibold transition-colors"
      >
        View Road Details
        <ArrowRight className="w-3.5 h-3.5" />
      </Link>
    </div>
  );
}
