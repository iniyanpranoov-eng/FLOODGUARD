import React from 'react';
import { ExternalLink, MapPin, Navigation, ShieldAlert, X } from 'lucide-react';
import { buildGoogleMapsDirectionsUrl } from '../utils/maps';
import { getSeverityMeta } from '../utils/severity';

export default function RouteInfoCard({
  activeRoute,
  userLocation,
  onViewRouteOnMap,
  onClearRoute,
}) {
  if (!activeRoute) return null;

  const { affectedRoad, alternativeRoad, geometry } = activeRoute;
  const meta = getSeverityMeta(affectedRoad?.severity);
  const mapsUrl = buildGoogleMapsDirectionsUrl(userLocation, alternativeRoad);

  const altStatusLabel =
    alternativeRoad?.severity && alternativeRoad.severity !== 'UNKNOWN'
      ? getSeverityMeta(alternativeRoad.severity).badgeLabel
      : 'UNVERIFIED';

  return (
    <div className="bg-white rounded-2xl border-2 border-blue-600 shadow-sm p-4 sm:p-5 space-y-3.5">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-blue-800">
          <Navigation className="w-4 h-4" />
          <span>Alternative Route Guidance</span>
        </div>
        {onClearRoute && (
          <button
            type="button"
            onClick={onClearRoute}
            className="text-slate-400 hover:text-slate-700"
            aria-label="Hide route"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-slate-50 border border-slate-200 rounded-xl p-3.5">
        <div>
          <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Affected Road
          </span>
          <strong className="text-sm text-slate-900">{affectedRoad?.road_name}</strong>
        </div>

        <div>
          <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Status
          </span>
          <span className={`inline-block mt-0.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${meta.badgeClass}`}>
            {meta.badgeLabel}
          </span>
        </div>

        <div>
          <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Suggested Alternative
          </span>
          <strong className="text-sm text-blue-900">
            {alternativeRoad?.road_name || 'No predefined alternative'}
          </strong>
        </div>

        <div>
          <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Alternative Status
          </span>
          <span className="inline-flex items-center gap-1 mt-0.5 px-2.5 py-0.5 rounded-full bg-slate-200 text-slate-800 text-[11px] font-bold">
            <ShieldAlert className="w-3 h-3" />
            {altStatusLabel}
          </span>
        </div>
      </div>

      {geometry?.fromRoutingService && (geometry.distanceText || geometry.durationText) && (
        <p className="text-xs font-semibold text-slate-700">
          Estimated Route: {geometry.distanceText}
          {geometry.durationText ? ` · ${geometry.durationText}` : ''} (via OpenStreetMap routing)
        </p>
      )}

      <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5">
        Google Maps does not detect floodwater automatically. Alternative roads remain{' '}
        <strong>unverified</strong> unless independently confirmed.
      </p>

      <div className="flex flex-col sm:flex-row gap-2.5">
        <button
          type="button"
          onClick={onViewRouteOnMap}
          className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-navy hover:bg-slate-800 text-white text-xs sm:text-sm font-bold transition-colors"
        >
          <MapPin className="w-4 h-4" />
          VIEW ROUTE ON MAP
        </button>

        <a
          href={mapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs sm:text-sm font-bold transition-colors"
        >
          <Navigation className="w-4 h-4" />
          NAVIGATE WITH GOOGLE MAPS
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>
    </div>
  );
}
