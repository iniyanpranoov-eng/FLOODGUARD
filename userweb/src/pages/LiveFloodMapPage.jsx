import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CircleMarker, MapContainer, Popup, TileLayer, useMap } from 'react-leaflet';
import { AlertCircle, Filter, Layers, MapPin, Navigation } from 'lucide-react';
import LocationAutocomplete from '../components/LocationAutocomplete';
import FloodMarkerPopup from '../components/FloodMarkerPopup';
import { DataSourceBadge, FreshnessBadge, RiskBadge } from '../components/StatusBadges';
import { formatRelativeTime, getRiskMeta } from '../utils/safety';

const LOCALITY_PRESETS = [
  { label: 'Velachery All', lat: 12.9782, lng: 80.2195, zoom: 15 },
  { label: 'Ram Nagar', lat: 12.9784, lng: 80.2171, zoom: 16 },
  { label: 'AGS Colony', lat: 12.9756, lng: 80.2202, zoom: 16 },
  { label: 'Vijaya Nagar', lat: 12.9809, lng: 80.2226, zoom: 16 },
];

const FILTERS = [
  { id: 'all', label: 'All Reports' },
  { id: 'warning', label: 'Warning' },
  { id: 'critical', label: 'Critical' },
  { id: 'resolved', label: 'Resolved' },
  { id: 'recent', label: 'Recent Reports' },
];

function MapViewController({ target }) {
  const map = useMap();
  useEffect(() => {
    if (target) {
      map.flyTo([target.lat, target.lng], target.zoom || 16, { duration: 0.6 });
    }
  }, [target, map]);
  return null;
}

export default function LiveFloodMapPage({ roads, reports, publicReports, lastSync }) {
  const [activeFilter, setActiveFilter] = useState('all');
  const [searchText, setSearchText] = useState('');
  const [mapTarget, setMapTarget] = useState(LOCALITY_PRESETS[0]);
  const [showPublicUnverified, setShowPublicUnverified] = useState(true);

  const resolvedRoadNames = useMemo(() => {
    const set = new Set();
    for (const rep of reports || []) {
      if (rep.status === 'Resolved') {
        set.add(`${rep.road_name.toLowerCase()}|${rep.locality.toLowerCase()}`);
      }
    }
    return set;
  }, [reports]);

  const filteredRoads = useMemo(() => {
    return (roads || []).filter((road) => {
      if (activeFilter === 'warning') {
        return road.effective_risk_level === 'WARNING';
      }
      if (activeFilter === 'critical') {
        return road.effective_risk_level === 'DANGER';
      }
      if (activeFilter === 'resolved') {
        const key = `${road.road_name.toLowerCase()}|${road.locality.toLowerCase()}`;
        return (
          road.active_report?.status === 'Resolved' || resolvedRoadNames.has(key)
        );
      }
      if (activeFilter === 'recent') {
        return road.freshness === 'FRESH';
      }
      return true;
    });
  }, [roads, activeFilter, resolvedRoadNames]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 space-y-4">
      {/* Top Controls Bar */}
      <div className="bg-white border border-surface-border rounded-lg p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-charcoal">Live Flood Map</h1>
            <p className="text-xs text-charcoal-muted">
              Real-time road water-level markers across Velachery, Chennai. Last synced:{' '}
              {lastSync ? formatRelativeTime(lastSync) : 'just now'}.
            </p>
          </div>

          <div className="w-full lg:w-80">
            <LocationAutocomplete
              placeholder="Search road or area (e.g. Guindy, Ram Nagar)"
              value={searchText}
              onChangeText={setSearchText}
              onSelectLocation={(loc) => {
                if (loc) {
                  setMapTarget({ lat: loc.lat, lng: loc.lng, zoom: 16 });
                }
              }}
              monitoredRoads={roads}
            />
          </div>
        </div>

        {/* Filters & Locality Presets */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-2 border-t border-surface-border">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-charcoal-muted mr-1">
              <Filter className="w-3.5 h-3.5" />
              Filter:
            </span>
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setActiveFilter(f.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors border ${
                  activeFilter === f.id
                    ? 'bg-forest text-white border-forest'
                    : 'bg-surface-muted text-charcoal-muted border-surface-border hover:text-charcoal'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {LOCALITY_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => setMapTarget({ ...preset })}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium bg-sage-tint text-forest hover:bg-forest hover:text-white transition-colors"
              >
                <MapPin className="w-3 h-3" />
                {preset.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setShowPublicUnverified((v) => !v)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium border transition-colors ${
                showPublicUnverified
                  ? 'bg-slate-800 text-white border-slate-800'
                  : 'bg-white text-charcoal-muted border-surface-border'
              }`}
            >
              <Layers className="w-3 h-3" />
              Public Reports ({publicReports?.length || 0})
            </button>
          </div>
        </div>
      </div>

      {/* Map + Road List Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Map Container */}
        <div className="lg:col-span-8 bg-white border border-surface-border rounded-lg overflow-hidden">
          <div className="h-[420px] sm:h-[540px] w-full relative">
            <MapContainer
              center={[12.9782, 80.2195]}
              zoom={15}
              className="h-full w-full"
            >
              <MapViewController target={mapTarget} />
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />

              {/* Monitored Vehicle Sensor Road Markers */}
              {filteredRoads.map((road) => {
                const meta = getRiskMeta(road.effective_risk_level, road.freshness);
                return (
                  <CircleMarker
                    key={`road-${road.id}`}
                    center={[road.latitude, road.longitude]}
                    radius={11}
                    pathOptions={{
                      color: meta.markerBorder,
                      fillColor: meta.markerColor,
                      fillOpacity: 0.88,
                      weight: 2.5,
                    }}
                  >
                    <Popup>
                      <FloodMarkerPopup road={road} />
                    </Popup>
                  </CircleMarker>
                );
              })}

              {/* Separate Unverified Public Reports Layer */}
              {showPublicUnverified &&
                (publicReports || []).map((pub) => (
                  <CircleMarker
                    key={`pub-${pub.id}`}
                    center={[pub.latitude, pub.longitude]}
                    radius={8}
                    pathOptions={{
                      color: '#4338CA',
                      fillColor: '#6366F1',
                      fillOpacity: 0.75,
                      weight: 2,
                      dashArray: '3 3',
                    }}
                  >
                    <Popup>
                      <div className="space-y-1.5 text-charcoal">
                        <span className="inline-block px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 text-[10px] font-bold uppercase">
                          Public Report – Unverified
                        </span>
                        <h4 className="text-sm font-bold">{pub.road_name}</h4>
                        <p className="text-xs text-charcoal-muted">{pub.locality}</p>
                        <p className="text-xs text-charcoal">{pub.description}</p>
                        {pub.reported_water_depth != null && (
                          <p className="text-xs font-medium">
                            Estimated depth: {pub.reported_water_depth} cm
                          </p>
                        )}
                        <p className="text-[11px] text-charcoal-muted">
                          Submitted {formatRelativeTime(pub.created_at)}
                        </p>
                      </div>
                    </Popup>
                  </CircleMarker>
                ))}
            </MapContainer>
          </div>

          {/* Map Legend */}
          <div className="px-4 py-3 bg-surface-muted border-t border-surface-border flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-emerald-700 inline-block" />
                No recent flood report
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-amber-600 inline-block" />
                Water accumulation warning
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-red-600 inline-block" />
                Critical flooding
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-slate-500 inline-block" />
                Unknown / Outdated
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-indigo-500 inline-block border border-dashed border-indigo-900" />
                Public Report (Unverified)
              </span>
            </div>
            <Link
              to="/route"
              className="inline-flex items-center gap-1 text-forest font-semibold hover:underline"
            >
              <Navigation className="w-3.5 h-3.5" />
              Check Safer Route
            </Link>
          </div>
        </div>

        {/* Road Conditions List */}
        <div className="lg:col-span-4 bg-white border border-surface-border rounded-lg flex flex-col max-h-[600px]">
          <div className="px-4 py-3 border-b border-surface-border flex items-center justify-between">
            <h2 className="text-sm font-bold text-charcoal">
              Monitored Roads ({filteredRoads.length})
            </h2>
            <span className="text-xs text-charcoal-muted">Click to focus</span>
          </div>

          <div className="divide-y divide-surface-border overflow-y-auto flex-1">
            {filteredRoads.length === 0 ? (
              <div className="p-6 text-center text-sm text-charcoal-muted">
                <AlertCircle className="w-5 h-5 mx-auto mb-2 text-slate-400" />
                No roads match the selected filter.
              </div>
            ) : (
              filteredRoads.map((road) => (
                <div
                  key={road.id}
                  onClick={() =>
                    setMapTarget({ lat: road.latitude, lng: road.longitude, zoom: 16 })
                  }
                  className="p-3.5 hover:bg-surface-muted cursor-pointer transition-colors space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-charcoal">{road.road_name}</h3>
                      <p className="text-xs text-charcoal-muted">{road.locality}</p>
                    </div>
                    <DataSourceBadge dataSource={road.data_source} />
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <RiskBadge
                      riskLevel={road.effective_risk_level}
                      freshness={road.freshness}
                      compact
                    />
                    <FreshnessBadge freshness={road.freshness} />
                    {road.latest_water_depth != null && (
                      <span className="text-xs font-semibold text-charcoal ml-auto">
                        {Number(road.latest_water_depth).toFixed(1)} cm
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-charcoal-muted pt-0.5">
                    <span>
                      {road.reporting_vehicle_id || 'No vehicle'} · {road.route_number || 'Unassigned'}
                    </span>
                    <Link
                      to={`/roads/${road.id}`}
                      onClick={(e) => e.stopPropagation()}
                      className="text-forest font-semibold hover:underline"
                    >
                      Details →
                    </Link>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
