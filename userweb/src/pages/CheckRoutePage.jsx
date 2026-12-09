import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  CircleMarker,
  MapContainer,
  Marker,
  Polyline,
  Popup,
  TileLayer,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import L from 'leaflet';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Crosshair,
  MapPin,
  Navigation,
  Route as RouteIcon,
  ShieldAlert,
} from 'lucide-react';
import LocationAutocomplete from '../components/LocationAutocomplete';
import FloodMarkerPopup from '../components/FloodMarkerPopup';
import { fetchSaferRoutes, searchLocations } from '../utils/geo';
import { getRiskMeta } from '../utils/safety';

// Clean custom pin icons for Start & Destination without external asset path issues
const createPinIcon = (color, label) =>
  L.divIcon({
    className: 'custom-route-pin',
    html: `<div style="background:${color};color:#fff;font-weight:700;font-size:11px;width:26px;height:26px;border-radius:9999px;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.3);">${label}</div>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  });

const START_ICON = createPinIcon('#1B4332', 'A');
const END_ICON = createPinIcon('#DC2626', 'B');

function RouteMapEvents({ pickMode, onPickLocation }) {
  useMapEvents({
    click(e) {
      if (pickMode) {
        onPickLocation(pickMode, {
          name: `Pinned (${e.latlng.lat.toFixed(4)}, ${e.latlng.lng.toFixed(4)})`,
          locality: 'Map Selection',
          lat: e.latlng.lat,
          lng: e.latlng.lng,
        });
      }
    },
  });
  return null;
}

function FitRouteBounds({ startLoc, endLoc, selectedRoute }) {
  const map = useMap();
  useEffect(() => {
    if (selectedRoute?.coords?.length > 1) {
      const bounds = L.latLngBounds(selectedRoute.coords);
      map.fitBounds(bounds, { padding: [45, 45] });
    } else if (startLoc && endLoc) {
      const bounds = L.latLngBounds([
        [startLoc.lat, startLoc.lng],
        [endLoc.lat, endLoc.lng],
      ]);
      map.fitBounds(bounds, { padding: [60, 60] });
    }
  }, [selectedRoute, startLoc, endLoc, map]);
  return null;
}

export default function CheckRoutePage({ roads, onRefreshData }) {
  const [searchParams] = useSearchParams();
  const [startText, setStartText] = useState(searchParams.get('startName') || '');
  const [endText, setEndText] = useState(searchParams.get('endName') || '');
  const [startLoc, setStartLoc] = useState(() => {
    const lat = parseFloat(searchParams.get('startLat'));
    const lng = parseFloat(searchParams.get('startLng'));
    if (!Number.isNaN(lat) && !Number.isNaN(lng)) {
      return { name: searchParams.get('startName') || 'Start', lat, lng };
    }
    return null;
  });
  const [endLoc, setEndLoc] = useState(() => {
    const lat = parseFloat(searchParams.get('endLat'));
    const lng = parseFloat(searchParams.get('endLng'));
    if (!Number.isNaN(lat) && !Number.isNaN(lng)) {
      return { name: searchParams.get('endName') || 'Destination', lat, lng };
    }
    return null;
  });

  const [pickMode, setPickMode] = useState(null); // 'start' | 'end' | null
  const [searching, setSearching] = useState(false);
  const [routeResult, setRouteResult] = useState(null);
  const [selectedRouteId, setSelectedRouteId] = useState(null);
  const [formError, setFormError] = useState('');

  const handlePickOnMap = (mode, loc) => {
    if (mode === 'start') {
      setStartLoc(loc);
      setStartText(loc.name);
    } else {
      setEndLoc(loc);
      setEndText(loc.name);
    }
    setPickMode(null);
  };

  const resolveIfTextOnly = async (loc, text) => {
    if (loc) return loc;
    if (!text.trim()) return null;
    const matches = await searchLocations(text.trim(), roads);
    return matches[0] || null;
  };

  const runRouteSearch = async (sLoc, eLoc) => {
    setSearching(true);
    setFormError('');
    try {
      await onRefreshData?.();
      const res = await fetchSaferRoutes(sLoc, eLoc, roads);
      setRouteResult(res);
      if (res.available && res.routes.length > 0) {
        setSelectedRouteId(res.routes[0].id);
      } else {
        setSelectedRouteId(null);
      }
    } finally {
      setSearching(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    const resolvedStart = await resolveIfTextOnly(startLoc, startText);
    const resolvedEnd = await resolveIfTextOnly(endLoc, endText);

    if (!resolvedStart || !resolvedEnd) {
      setFormError(
        'Please select both a starting location and destination from suggestions or by clicking on the map.'
      );
      return;
    }

    setStartLoc(resolvedStart);
    setStartText(resolvedStart.name);
    setEndLoc(resolvedEnd);
    setEndText(resolvedEnd.name);
    await runRouteSearch(resolvedStart, resolvedEnd);
  };

  // Auto-run if navigated from homepage with both coordinates
  useEffect(() => {
    if (startLoc && endLoc && !routeResult && !searching) {
      runRouteSearch(startLoc, endLoc);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectedRoute =
    routeResult?.routes?.find((r) => r.id === selectedRouteId) ||
    routeResult?.routes?.[0] ||
    null;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Panel: Route Form & Results */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white border border-surface-border rounded-lg p-4 sm:p-5 space-y-4">
            <div>
              <h1 className="text-xl font-bold text-charcoal">Check Safer Route</h1>
              <p className="text-xs text-charcoal-muted mt-0.5">
                Enter your start and destination or click on the map to check for flooded roads.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3">
              <div className="space-y-1.5">
                <LocationAutocomplete
                  label="Starting Location"
                  placeholder="Search start or pin on map"
                  value={startText}
                  onChangeText={(val) => {
                    setStartText(val);
                    if (!val) setStartLoc(null);
                  }}
                  onSelectLocation={setStartLoc}
                  monitoredRoads={roads}
                  iconColor="text-forest"
                />
                <button
                  type="button"
                  onClick={() => setPickMode(pickMode === 'start' ? null : 'start')}
                  className={`inline-flex items-center gap-1 text-xs font-medium px-2 py-1 rounded transition-colors ${
                    pickMode === 'start'
                      ? 'bg-forest text-white'
                      : 'text-forest hover:bg-sage-tint'
                  }`}
                >
                  <Crosshair className="w-3.5 h-3.5" />
                  {pickMode === 'start' ? 'Click anywhere on map for Start...' : 'Select Start on Map'}
                </button>
              </div>

              <div className="space-y-1.5">
                <LocationAutocomplete
                  label="Destination"
                  placeholder="Search destination or pin on map"
                  value={endText}
                  onChangeText={(val) => {
                    setEndText(val);
                    if (!val) setEndLoc(null);
                  }}
                  onSelectLocation={setEndLoc}
                  monitoredRoads={roads}
                  iconColor="text-red-600"
                />
                <button
                  type="button"
                  onClick={() => setPickMode(pickMode === 'end' ? null : 'end')}
                  className={`inline-flex items-center gap-1 text-xs font-medium px-2 py-1 rounded transition-colors ${
                    pickMode === 'end'
                      ? 'bg-red-600 text-white'
                      : 'text-charcoal-muted hover:bg-surface-muted'
                  }`}
                >
                  <Crosshair className="w-3.5 h-3.5" />
                  {pickMode === 'end'
                    ? 'Click anywhere on map for Destination...'
                    : 'Select Destination on Map'}
                </button>
              </div>

              {formError && (
                <div className="p-2.5 rounded bg-red-50 border border-red-200 text-xs text-red-700">
                  {formError}
                </div>
              )}

              <button
                type="submit"
                disabled={searching}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-forest hover:bg-forest-dark disabled:opacity-60 text-white text-sm font-semibold transition-colors"
              >
                <Navigation className="w-4 h-4" />
                {searching ? 'Checking Flood Conditions...' : 'Find Safer Route'}
              </button>
            </form>
          </div>

          {/* Route Results */}
          {routeResult && !routeResult.available && (
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 space-y-2">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                <div className="text-sm text-amber-900">
                  <h2 className="font-bold">Route Recommendations Temporarily Unavailable</h2>
                  <p className="text-xs mt-1 leading-relaxed">{routeResult.error}</p>
                </div>
              </div>
              <Link
                to="/map"
                className="inline-flex items-center gap-1 text-xs font-semibold text-forest hover:underline"
              >
                View Live Flood Map <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          )}

          {routeResult?.available && routeResult.routes.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-charcoal-muted">
                Route Options ({routeResult.routes.length})
              </h2>

              {routeResult.routes.map((route, idx) => {
                const isSelected = selectedRoute?.id === route.id;
                const { analysis } = route;
                return (
                  <div
                    key={route.id}
                    onClick={() => setSelectedRouteId(route.id)}
                    className={`bg-white rounded-lg p-4 border cursor-pointer transition-all space-y-2.5 ${
                      isSelected
                        ? 'border-forest ring-2 ring-forest/20'
                        : 'border-surface-border hover:border-sage'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <RouteIcon className="w-4 h-4 text-forest" />
                          <span className="text-sm font-bold text-charcoal">
                            {idx === 0 ? 'Suggested Route' : `Alternative Route ${idx}`}
                          </span>
                        </div>
                        <p className="text-xs text-charcoal-muted mt-0.5">
                          {route.distanceText}
                          {route.durationText ? ` · Est. ${route.durationText}` : ''}
                        </p>
                      </div>

                      <span
                        className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${analysis.badgeClass}`}
                      >
                        {analysis.level === 'RED'
                          ? 'Critical Flood'
                          : analysis.level === 'AMBER'
                          ? 'Caution'
                          : 'No Active Reports'}
                      </span>
                    </div>

                    <p className="text-xs text-charcoal-muted leading-relaxed">
                      {analysis.summary}
                    </p>

                    {/* Warnings along this route */}
                    {analysis.warnings.length > 0 && (
                      <div className="space-y-1.5 pt-1 border-t border-surface-border">
                        {analysis.warnings.map((w) => (
                          <div
                            key={w.road_id}
                            className="flex items-center justify-between text-xs bg-surface-muted px-2.5 py-1.5 rounded"
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              <ShieldAlert
                                className={`w-3.5 h-3.5 shrink-0 ${
                                  w.risk_level === 'DANGER' ? 'text-red-600' : 'text-amber-600'
                                }`}
                              />
                              <span className="font-medium text-charcoal truncate">
                                {w.road_name}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="font-semibold">
                                {w.water_depth != null ? `${Number(w.water_depth).toFixed(0)} cm` : w.risk_level}
                              </span>
                              <Link
                                to={`/roads/${w.road_id}`}
                                onClick={(e) => e.stopPropagation()}
                                className="text-forest font-semibold hover:underline"
                              >
                                Info
                              </Link>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Outdated / Unknown notices */}
                    {analysis.unknownNotices.length > 0 && (
                      <div className="space-y-1 pt-1 border-t border-surface-border">
                        {analysis.unknownNotices.map((u) => (
                          <div
                            key={u.road_id}
                            className="flex items-center gap-1.5 text-[11px] text-slate-600"
                          >
                            <Clock className="w-3 h-3 shrink-0" />
                            <span>
                              {u.road_name}: Outdated/unknown sensor data — exercise caution.
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {analysis.level === 'GREEN' && (
                      <div className="flex items-center gap-1.5 text-[11px] text-emerald-800 pt-1">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>No active flood reports along route (not a guarantee of safety).</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Panel: Interactive Route & Flood Map */}
        <div className="lg:col-span-7 bg-white border border-surface-border rounded-lg overflow-hidden flex flex-col">
          <div className="px-4 py-2.5 border-b border-surface-border bg-surface-muted flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-charcoal flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-forest" />
              {pickMode === 'start'
                ? 'Click on the map to set Starting Location (A)'
                : pickMode === 'end'
                ? 'Click on the map to set Destination (B)'
                : 'Route & Flood Overlay Map'}
            </span>
            <div className="flex items-center gap-3 text-[11px] text-charcoal-muted">
              <span className="inline-flex items-center gap-1">
                <span className="w-3 h-1 bg-emerald-700 inline-block rounded" /> No active reports
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-3 h-1 bg-amber-600 inline-block rounded" /> Warning / Unknown
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-3 h-1 bg-red-600 inline-block rounded" /> Critical flood
              </span>
            </div>
          </div>

          <div className="h-[460px] lg:h-[600px] w-full">
            <MapContainer
              center={[12.9782, 80.2195]}
              zoom={15}
              className="h-full w-full"
            >
              <RouteMapEvents pickMode={pickMode} onPickLocation={handlePickOnMap} />
              <FitRouteBounds
                startLoc={startLoc}
                endLoc={endLoc}
                selectedRoute={selectedRoute}
              />
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />

              {/* Draw alternative routes first, then selected route on top */}
              {routeResult?.routes
                ?.filter((r) => r.id !== selectedRoute?.id)
                .map((r) => (
                  <Polyline
                    key={r.id}
                    positions={r.coords}
                    pathOptions={{
                      color: r.analysis.color,
                      weight: 4,
                      opacity: 0.45,
                      dashArray: '6 6',
                    }}
                  />
                ))}

              {selectedRoute && (
                <Polyline
                  key={selectedRoute.id}
                  positions={selectedRoute.coords}
                  pathOptions={{
                    color: selectedRoute.analysis.color,
                    weight: 6,
                    opacity: 0.9,
                  }}
                />
              )}

              {startLoc && <Marker position={[startLoc.lat, startLoc.lng]} icon={START_ICON} />}
              {endLoc && <Marker position={[endLoc.lat, endLoc.lng]} icon={END_ICON} />}

              {/* Flood Markers */}
              {(roads || []).map((road) => {
                const meta = getRiskMeta(road.effective_risk_level, road.freshness);
                return (
                  <CircleMarker
                    key={road.id}
                    center={[road.latitude, road.longitude]}
                    radius={9}
                    pathOptions={{
                      color: meta.markerBorder,
                      fillColor: meta.markerColor,
                      fillOpacity: 0.85,
                      weight: 2,
                    }}
                  >
                    <Popup>
                      <FloodMarkerPopup road={road} />
                    </Popup>
                  </CircleMarker>
                );
              })}
            </MapContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
