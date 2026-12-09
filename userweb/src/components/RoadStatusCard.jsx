import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Droplets,
  ExternalLink,
  HelpCircle,
  MapPin,
  Navigation,
  ShieldAlert,
} from 'lucide-react';
import { buildGoogleMapsDirectionsUrl, formatDistanceKm } from '../utils/maps';
import { formatTimestamp, getSeverityMeta } from '../utils/severity';

export default function RoadStatusCard({
  road,
  userLocation,
  onTriggerYellowPopup,
  onShowAlternativeRoute,
  highlightNearest = false,
}) {
  const [continuedCaution, setContinuedCaution] = useState(false);
  const meta = getSeverityMeta(road.severity);
  const altRoad = road.alternativeRoad;
  const mapsUrl = buildGoogleMapsDirectionsUrl(userLocation, altRoad);

  return (
    <div
      className={`rounded-2xl border-2 ${meta.cardBorder} bg-white shadow-sm overflow-hidden`}
    >
      {/* Top Status Strip */}
      <div
        className={`${meta.cardBg} px-4 py-2.5 border-b ${meta.cardBorder} flex flex-wrap items-center justify-between gap-2`}
      >
        <div className="flex items-center gap-2">
          <span className={`w-3 h-3 rounded-full ${meta.dotClass}`} />
          <span className={`text-xs font-extrabold tracking-wide uppercase ${meta.textClass}`}>
            {meta.title}
          </span>
          {highlightNearest && (
            <span className="px-2 py-0.5 rounded-full bg-navy text-white text-[10px] font-bold uppercase">
              Nearest Road
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-white/80 text-slate-700 border border-slate-200">
            {road.reportSource}
          </span>
          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${meta.badgeClass}`}>
            {meta.badgeLabel}
          </span>
        </div>
      </div>

      {/* Card Body */}
      <div className="p-4 space-y-3.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-slate-900">{road.road_name}</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {road.distanceKm != null ? formatDistanceKm(road.distanceKm) : 'Monitored corridor'}
              {road.monitored_by_hardware ? ' · ESP32 Sensor Node' : ''}
            </p>
          </div>

          {road.waterDepth != null && (
            <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-slate-100 text-slate-900 text-xs sm:text-sm font-bold shrink-0">
              <Droplets className="w-4 h-4 text-blue-700" />
              <span>{Number(road.waterDepth).toFixed(1)} cm</span>
            </div>
          )}
        </div>

        {/* Severity-Specific Messaging & Actions */}
        {road.severity === 'RED' && (
          <div className="bg-red-600 text-white rounded-xl p-3.5 space-y-2.5 shadow-sm">
            <div className="flex items-start gap-2">
              <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-extrabold tracking-tight">
                  CRITICAL FLOOD ALERT — AVOID THIS ROAD.
                </p>
                <p className="text-xs text-red-100 mt-0.5">
                  Alternative route is automatically displayed on the map.
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              {onShowAlternativeRoute && (
                <button
                  type="button"
                  onClick={() => onShowAlternativeRoute(road)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-white text-red-700 hover:bg-red-50 text-xs font-extrabold transition-colors"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  View Route on Map
                </button>
              )}
              <a
                href={mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-navy hover:bg-slate-800 text-white text-xs font-extrabold transition-colors"
              >
                <Navigation className="w-3.5 h-3.5" />
                Navigate with Google Maps
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        )}

        {road.severity === 'YELLOW' && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 space-y-2.5">
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs sm:text-sm font-bold text-amber-950">
                  Caution! Waterlogging or possible flooding reported.
                </p>
                <p className="text-xs text-amber-900 mt-0.5">Proceed only if necessary.</p>
              </div>
            </div>

            {continuedCaution ? (
              <p className="text-xs font-semibold text-amber-900 bg-amber-100 rounded-lg px-3 py-1.5">
                Continuing without rerouting. Exercise caution.
              </p>
            ) : (
              <button
                type="button"
                onClick={() => onTriggerYellowPopup?.(road, () => setContinuedCaution(true))}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold transition-colors"
              >
                <Navigation className="w-3.5 h-3.5" />
                Would you like an alternative route?
              </button>
            )}
          </div>
        )}

        {road.severity === 'GREEN' && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 space-y-2.5">
            <div className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs sm:text-sm font-bold text-emerald-950">
                  No active flood alert found.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {onShowAlternativeRoute ? (
                <button
                  type="button"
                  onClick={() => onShowAlternativeRoute(road)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-emerald-100 text-emerald-900 border border-emerald-300 text-xs font-bold transition-colors"
                >
                  <Navigation className="w-3.5 h-3.5" />
                  Find Alternative Route
                </button>
              ) : (
                <a
                  href={mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-emerald-100 text-emerald-900 border border-emerald-300 text-xs font-bold transition-colors"
                >
                  <Navigation className="w-3.5 h-3.5" />
                  Find Alternative Route
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
              <span className="text-xs font-medium text-emerald-700">Not required</span>
            </div>
          </div>
        )}

        {road.severity === 'UNKNOWN' && (
          <div className="bg-slate-100 border border-slate-300 rounded-xl p-3.5 flex items-start gap-2">
            <HelpCircle className="w-4 h-4 text-slate-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-xs sm:text-sm font-bold text-slate-900">
                Road status currently unavailable.
              </p>
              <p className="text-xs text-slate-600 mt-0.5">
                Conditions are unknown. Do not assume this road is safe.
              </p>
            </div>
          </div>
        )}

        {road.reportStatus === 'COMMUNITY_CLEARANCE_PENDING' && (
          <div className="bg-blue-50 border border-blue-200 rounded-xl px-3 py-2 text-xs font-bold text-blue-900">
            COMMUNITY CLEARANCE REPORTED — VERIFICATION PENDING ({road.clearedConfirmations} / 5
            confirmations).
          </div>
        )}

        <div className="flex items-center justify-between text-[11px] text-slate-500 pt-2 border-t border-slate-100">
          <span className="flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" />
            Last updated: {formatTimestamp(road.updatedAt)}
          </span>
          <span>{road.reportStatus}</span>
        </div>
      </div>
    </div>
  );
}
