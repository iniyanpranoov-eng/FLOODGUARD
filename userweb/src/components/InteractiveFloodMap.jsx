import React, { useEffect } from 'react';
import {
  CircleMarker,
  MapContainer,
  Polyline,
  Popup,
  TileLayer,
  Tooltip,
  useMap,
} from 'react-leaflet';
import L from 'leaflet';
import { AlertTriangle, Loader2 } from 'lucide-react';
import { formatTimestamp, getSeverityMeta } from '../utils/severity';

const MARKER_COLORS = {
  GREEN: { fill: '#16A34A', border: '#14532D' },
  YELLOW: { fill: '#EAB308', border: '#854D0E' },
  RED: { fill: '#DC2626', border: '#7F1D1D' },
  UNKNOWN: { fill: '#94A3B8', border: '#475569' },
};

function MapViewportSync({ journey, showAlternativeOnMap, focusPoint }) {
  const map = useMap();
  const journeyId = journey?.journeyId;
  const altUpdatedAt = journey?.alternativeRoute?.updatedAt;

  useEffect(() => {
    map.invalidateSize();
  }, [map, journeyId, showAlternativeOnMap, altUpdatedAt]);

  useEffect(() => {
    if (focusPoint) {
      map.flyTo([focusPoint.lat, focusPoint.lng], 16, { duration: 0.45 });
      return;
    }

    const points = [];
    if (journey?.start) points.push([journey.start.lat, journey.start.lng]);
    if (journey?.destination) points.push([journey.destination.lat, journey.destination.lng]);

    // Include BOTH original route and alternative route coordinates so bounds fit both complete routes
    if (journey?.primaryRoute?.routingAvailable && journey.primaryRoute.coords?.length > 1) {
      points.push(...journey.primaryRoute.coords);
    }

    if (showAlternativeOnMap && journey?.alternativeRoute) {
      if (
        journey.alternativeRoute.routingAvailable &&
        journey.alternativeRoute.coords?.length > 1
      ) {
        points.push(...journey.alternativeRoute.coords);
      } else if (
        journey.alternativeRoute.road?.latitude != null &&
        journey.alternativeRoute.road?.longitude != null
      ) {
        points.push([
          journey.alternativeRoute.road.latitude,
          journey.alternativeRoute.road.longitude,
        ]);
      }
    }

    if (points.length >= 2) {
      map.fitBounds(L.latLngBounds(points), { padding: [36, 36] });
    }
  }, [journey, journeyId, showAlternativeOnMap, altUpdatedAt, focusPoint, map]);

  return null;
}

export default function InteractiveFloodMap({
  roads,
  journey,
  showAlternativeOnMap,
  focusPoint,
  loading,
}) {
  const start = journey?.start;
  const destination = journey?.destination;
  const primaryRoute = journey?.primaryRoute;
  const altRoute = journey?.alternativeRoute;
  const journeyKey = journey?.journeyId || 'none';

  const hasValidOriginal = Boolean(
    primaryRoute?.routingAvailable && primaryRoute.coords?.length > 1
  );
  const hasValidAlternative = Boolean(
    showAlternativeOnMap && altRoute?.routingAvailable && altRoute.coords?.length > 1
  );

  // Original route is Red (#DC2626) when flood-affected or when paired with an alternative
  const originalLineColor =
    journey?.status === 'RED' || (showAlternativeOnMap && altRoute)
      ? '#DC2626'
      : journey?.status === 'YELLOW'
      ? '#EAB308'
      : journey?.status === 'GREEN'
      ? '#16A34A'
      : '#2563EB';

  const primaryFailed = Boolean(primaryRoute && !primaryRoute.routingAvailable);
  const altFailed = Boolean(showAlternativeOnMap && altRoute && !altRoute.routingAvailable);

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
      <div className="px-4 py-2.5 bg-navy text-white flex items-center justify-between gap-2">
        <span className="text-xs font-bold tracking-tight">
          Interactive Route &amp; Flood Map
        </span>
        <span className="text-[11px] text-slate-300">OpenStreetMap</span>
      </div>

      {/* Compact height: 280-320px mobile, ~400px desktop */}
      <div className="relative h-[280px] sm:h-[320px] lg:h-[400px] w-full bg-slate-100">
        {loading && (
          <div className="absolute inset-0 z-20 bg-white/75 flex items-center justify-center gap-2 text-xs font-semibold text-ink">
            <Loader2 className="w-4 h-4 animate-spin text-brand" />
            <span>Loading map &amp; flood reports...</span>
          </div>
        )}

        {(primaryFailed || altFailed) && (
          <div className="absolute bottom-2.5 left-2.5 right-2.5 z-20 bg-amber-50/95 border border-amber-300 rounded-xl px-3 py-2 flex items-center gap-2 text-[11px] font-semibold text-amber-950 shadow-sm">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              {primaryFailed
                ? 'Original route geometry unavailable from routing service.'
                : 'Alternative route geometry unavailable — showing original route only.'}
            </span>
          </div>
        )}

        <MapContainer center={[12.9788, 80.2195]} zoom={15} className="h-full w-full">
          <MapViewportSync
            journey={journey}
            showAlternativeOnMap={showAlternativeOnMap}
            focusPoint={focusPoint}
          />
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          {/* Layer 1: Original Route (Red #DC2626, Weight 5, stays visible) */}
          {hasValidOriginal && (
            <Polyline
              key={`pri-${journeyKey}`}
              positions={primaryRoute.coords}
              pathOptions={{
                color: originalLineColor,
                weight: 5,
                opacity: 0.88,
              }}
            >
              <Tooltip sticky>
                {journey?.status === 'RED' || (showAlternativeOnMap && altRoute)
                  ? 'ORIGINAL ROUTE — FLOOD AFFECTED'
                  : 'SELECTED ROUTE'}
              </Tooltip>
            </Polyline>
          )}

          {/* Layer 2: Alternative Route (Green #16A34A, Weight 6, simultaneous) */}
          {hasValidAlternative && (
            <Polyline
              key={`alt-${journeyKey}-${altRoute.updatedAt || altRoute.coords.length}`}
              positions={altRoute.coords}
              pathOptions={{
                color: '#16A34A',
                weight: 6,
                opacity: 0.95,
              }}
            >
              <Tooltip sticky>ALTERNATIVE ROUTE — UNVERIFIED</Tooltip>
            </Polyline>
          )}

          {/* Monitored & Alternative Road Markers */}
          {(roads || []).map((road) => {
            const isAffected = journey?.affectedRoad?.id === road.id;
            const isAlt = showAlternativeOnMap && altRoute?.road?.id === road.id;
            const colors = isAlt
              ? MARKER_COLORS.GREEN
              : MARKER_COLORS[road.severity] || MARKER_COLORS.UNKNOWN;
            const meta = getSeverityMeta(road.severity);

            return (
              <CircleMarker
                key={road.id}
                center={[road.latitude, road.longitude]}
                radius={isAffected || isAlt ? 11 : 8}
                pathOptions={{
                  color: isAffected ? '#142B45' : colors.border,
                  fillColor: colors.fill,
                  fillOpacity: 0.92,
                  weight: isAffected || isAlt ? 3 : 2,
                }}
              >
                <Popup>
                  <div className="text-xs text-ink space-y-1 min-w-[190px]">
                    <strong className="block text-sm">{road.road_name}</strong>
                    <span
                      className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${meta.badgeClass}`}
                    >
                      {isAlt ? 'ALTERNATIVE (UNVERIFIED)' : meta.badgeLabel}
                    </span>
                    {road.waterDepth != null && (
                      <p>
                        <strong>Water Depth:</strong> {Number(road.waterDepth).toFixed(1)} cm
                      </p>
                    )}
                    <p className="text-ink-muted">
                      <strong>Updated:</strong> {formatTimestamp(road.updatedAt)}
                    </p>
                    {road.alternativeRoad && (
                      <p className="text-brand font-medium pt-1 border-t border-slate-200">
                        <strong>Alternative:</strong> {road.alternativeRoad.road_name}
                      </p>
                    )}
                  </div>
                </Popup>
              </CircleMarker>
            );
          })}

          {/* Starting Point Marker (Blue #2563EB) */}
          {start && (
            <CircleMarker
              center={[start.lat, start.lng]}
              radius={9}
              pathOptions={{
                color: '#FFFFFF',
                fillColor: '#2563EB',
                fillOpacity: 1,
                weight: 2.5,
              }}
            >
              <Popup>
                <div className="text-xs text-ink">
                  <strong className="block">Starting Location</strong>
                  <span>{start.label}</span>
                </div>
              </Popup>
            </CircleMarker>
          )}

          {/* Destination Marker (Dark Blue #142B45) */}
          {destination && (
            <CircleMarker
              center={[destination.lat, destination.lng]}
              radius={9}
              pathOptions={{
                color: '#FFFFFF',
                fillColor: '#142B45',
                fillOpacity: 1,
                weight: 2.5,
              }}
            >
              <Popup>
                <div className="text-xs text-ink">
                  <strong className="block">Destination</strong>
                  <span>{destination.label}</span>
                </div>
              </Popup>
            </CircleMarker>
          )}
        </MapContainer>
      </div>

      {/* Route Comparison Legend */}
      <div className="px-3.5 py-2.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] font-medium text-ink-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3.5 h-1 rounded bg-red-600 inline-block" />
          Original route — Flood affected
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3.5 h-1.5 rounded bg-emerald-600 inline-block" />
          Alternative route — Unverified
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-brand inline-block" />
          Starting location
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-navy inline-block" />
          Destination
        </span>
      </div>
    </div>
  );
}
