import React from 'react';
import { AlertTriangle, ExternalLink, Navigation, ShieldAlert } from 'lucide-react';
import { buildGoogleMapsDirectionsUrl, formatDistanceKm } from '../utils/maps';
import { getSeverityMeta } from '../utils/severity';

export default function AlternativeRoutesPage({ roads, userLocation }) {
  const roadsWithAlternatives = (roads || []).filter((r) => r.alternativeRoad);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">Alternative Routes</h1>
        <p className="text-sm text-slate-600 mt-1">
          Predefined detour corridors for flooded roads, launched via Google Maps Directions.
        </p>
      </div>

      <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-start gap-3 text-xs sm:text-sm text-amber-950">
        <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
        <div>
          <strong className="font-bold">Important Routing Disclaimer:</strong> Google Maps does not
          independently detect flooded roads. Predefined alternative roads (such as Road B) are
          marked as <strong>unverified</strong> unless independently monitored or checked.
        </div>
      </div>

      {roadsWithAlternatives.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
          No predefined alternative routes configured in the database.
        </div>
      ) : (
        <div className="space-y-4">
          {roadsWithAlternatives.map((road) => {
            const alt = road.alternativeRoad;
            const meta = getSeverityMeta(road.severity);
            const mapsUrl = buildGoogleMapsDirectionsUrl(userLocation, alt);

            return (
              <div
                key={road.id}
                className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${meta.badgeClass}`}>
                        {meta.badgeLabel}
                      </span>
                      <span className="text-xs text-slate-500">
                        {formatDistanceKm(road.distanceKm)}
                      </span>
                    </div>
                    <h2 className="text-lg font-bold text-slate-900 mt-1.5">
                      Affected Road: {road.road_name}
                    </h2>
                  </div>

                  {road.severity === 'RED' && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-red-700 bg-red-50 border border-red-200 px-3 py-1.5 rounded-xl">
                      <ShieldAlert className="w-4 h-4" />
                      AVOID THIS ROAD
                    </span>
                  )}
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Predefined Alternative Route
                    </p>
                    <p className="text-base font-bold text-slate-900 mt-0.5">{alt.road_name}</p>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Safety Status: <strong>Unverified</strong> (not monitored by current ESP32
                      hardware)
                    </p>
                  </div>

                  <a
                    href={mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-bold transition-colors shrink-0"
                  >
                    <Navigation className="w-4 h-4" />
                    Navigate with Google Maps
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
