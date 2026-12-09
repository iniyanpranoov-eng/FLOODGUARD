import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { MapContainer, TileLayer, CircleMarker, Tooltip as LeafletTooltip, useMap } from 'react-leaflet';
import { MapPin, Search, Info, AlertCircle } from 'lucide-react';
import { api, formatDateTime } from '../api/client';
import {
  DataSourceBadge,
  FreshnessBadge,
  LocationSourceBadge,
  RiskBadge,
} from '../components/Badges';

const REGION_PRESETS = [
  {
    key: 'all',
    label: 'Velachery (Ram Nagar & AGS Colony)',
    center: [12.9772, 80.2186],
    zoom: 15,
  },
  {
    key: 'Ram Nagar, Velachery',
    label: 'Ram Nagar, Velachery',
    center: [12.9780, 80.2170],
    zoom: 16,
  },
  {
    key: 'AGS Colony, Velachery',
    label: 'AGS Colony, Velachery',
    center: [12.9750, 80.2194],
    zoom: 16,
  },
  {
    key: 'Vijaya Nagar, Velachery',
    label: 'Vijaya Nagar, Velachery',
    center: [12.9809, 80.2226],
    zoom: 16,
  },
];

function MapRecenter({ center, zoom }) {
  const map = useMap();
  useEffect(() => {
    map.setView(center, zoom, { animate: true });
  }, [center, zoom, map]);
  return null;
}

function getMarkerColor(risk) {
  if (risk === 'DANGER') return '#dc2626';
  if (risk === 'WARNING') return '#d97706';
  if (risk === 'SAFE') return '#059669';
  return '#64748b';
}

export default function LocationsPage({ liveTick }) {
  const [regionKey, setRegionKey] = useState('all');
  const [customQuery, setCustomQuery] = useState('');
  const [locations, setLocations] = useState([]);
  const [selectedLoc, setSelectedLoc] = useState(null);
  const [loading, setLoading] = useState(true);

  const activePreset = useMemo(
    () => REGION_PRESETS.find((r) => r.key === regionKey) || REGION_PRESETS[0],
    [regionKey]
  );

  const loadLocations = useCallback(async () => {
    try {
      const data = await api.getLocations({
        locality: regionKey !== 'all' ? regionKey : undefined,
        q: customQuery.trim() || undefined,
      });
      setLocations(data);
      setSelectedLoc((prev) => {
        if (!prev) return data[0] || null;
        return data.find((d) => d.id === prev.id) || data[0] || null;
      });
    } catch {
      // handled by layout connectivity indicator
    } finally {
      setLoading(false);
    }
  }, [regionKey, customQuery]);

  useEffect(() => {
    loadLocations();
  }, [loadLocations, liveTick]);

  return (
    <div className="space-y-5">
      {/* Demo Context Banner */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-start gap-3">
          <Info className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
          <div>
            <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <span>Velachery Demonstration Region</span>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-violet-50 text-violet-700 border border-violet-200">
                SIMULATED DEMO COORDINATES
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Focused on Ram Nagar & AGS Colony, Velachery, Chennai. Historical flood-prone localities are used strictly as geographic context.
            </p>
          </div>
        </div>

        {/* Region Selector & Custom Filter */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={regionKey}
            onChange={(e) => setRegionKey(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
            aria-label="Select demonstration region"
          >
            {REGION_PRESETS.map((r) => (
              <option key={r.key} value={r.key}>
                {r.label}
              </option>
            ))}
          </select>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={customQuery}
              onChange={(e) => setCustomQuery(e.target.value)}
              placeholder="Custom road or locality..."
              className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 text-xs bg-white w-48"
            />
          </div>
        </div>
      </div>

      {/* Compact Map + Selected Location Info Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 bg-white rounded-xl border border-slate-200 p-3 shadow-sm">
          <div className="h-[360px] w-full rounded-lg overflow-hidden border border-slate-200">
            <MapContainer
              center={activePreset.center}
              zoom={activePreset.zoom}
              className="h-full w-full"
              scrollWheelZoom={true}
            >
              <TileLayer
                attribution="&copy; OpenStreetMap contributors"
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              <MapRecenter center={activePreset.center} zoom={activePreset.zoom} />

              {locations.map((loc) => {
                const risk = loc.effective_risk_level || loc.latest_risk_level;
                const color = getMarkerColor(risk);
                const isSelected = selectedLoc?.id === loc.id;
                return (
                  <CircleMarker
                    key={loc.id}
                    center={[loc.latitude, loc.longitude]}
                    radius={isSelected ? 12 : 9}
                    pathOptions={{
                      color: isSelected ? '#0f172a' : '#ffffff',
                      weight: isSelected ? 3 : 2,
                      fillColor: color,
                      fillOpacity: 0.9,
                    }}
                    eventHandlers={{
                      click: () => setSelectedLoc(loc),
                    }}
                  >
                    <LeafletTooltip direction="top" offset={[0, -6]}>
                      <div className="text-xs font-semibold">{loc.road_name}</div>
                      <div className="text-[11px]">
                        {loc.reporting_vehicle_id || '—'} • {loc.latest_water_depth ?? '—'} cm ({risk})
                      </div>
                    </LeafletTooltip>
                  </CircleMarker>
                );
              })}
            </MapContainer>
          </div>

          {/* Map Legend */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-600">
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-emerald-600 inline-block" /> Safe
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-amber-600 inline-block" /> Warning
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-red-600 inline-block" /> Danger
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-slate-500 inline-block" /> Unknown / Stale
              </span>
            </div>
            <span className="text-[11px] text-slate-400">Click any marker to inspect report</span>
          </div>
        </div>

        {/* Marker Information Panel */}
        <div className="lg:col-span-4 bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between">
          {selectedLoc ? (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Selected Road Report
                  </div>
                  <h2 className="text-base font-bold text-slate-900 mt-0.5">
                    {selectedLoc.road_name}
                  </h2>
                  <div className="text-xs text-slate-500">{selectedLoc.locality}</div>
                </div>
                <RiskBadge risk={selectedLoc.effective_risk_level || selectedLoc.latest_risk_level} />
              </div>

              <dl className="divide-y divide-slate-100 text-xs">
                <div className="py-2 flex justify-between">
                  <dt className="text-slate-500">Reporting Vehicle</dt>
                  <dd className="font-mono font-semibold text-slate-900">
                    {selectedLoc.reporting_vehicle_id || '—'}
                  </dd>
                </div>
                <div className="py-2 flex justify-between">
                  <dt className="text-slate-500">ESP32 Device ID</dt>
                  <dd className="font-mono font-semibold text-slate-900">
                    {selectedLoc.reporting_device_id || '—'}
                  </dd>
                </div>
                <div className="py-2 flex justify-between">
                  <dt className="text-slate-500">Latest Water Depth</dt>
                  <dd className="font-mono font-bold text-slate-900">
                    {selectedLoc.latest_water_depth !== null
                      ? `${selectedLoc.latest_water_depth} cm`
                      : 'Unavailable'}
                  </dd>
                </div>
                <div className="py-2 flex justify-between">
                  <dt className="text-slate-500">Updated</dt>
                  <dd className="font-mono text-slate-800">
                    {formatDateTime(selectedLoc.latest_report_time).full}
                  </dd>
                </div>
                <div className="py-2 flex justify-between items-center">
                  <dt className="text-slate-500">Freshness</dt>
                  <dd>
                    <FreshnessBadge freshness={selectedLoc.freshness} />
                  </dd>
                </div>
                <div className="py-2 flex justify-between items-center">
                  <dt className="text-slate-500">Data Source</dt>
                  <dd>
                    <DataSourceBadge source={selectedLoc.data_source} />
                  </dd>
                </div>
                <div className="py-2 flex justify-between items-center">
                  <dt className="text-slate-500">Location Source</dt>
                  <dd>
                    <LocationSourceBadge source={selectedLoc.location_source} />
                  </dd>
                </div>
              </dl>

              {selectedLoc.agreement_note && (
                <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5 text-[11px] text-slate-600 flex items-start gap-2">
                  <AlertCircle className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                  <span>{selectedLoc.agreement_note}</span>
                </div>
              )}
            </div>
          ) : (
            <div className="py-12 text-center text-xs text-slate-400">
              {loading ? 'Loading road reports...' : 'Select a marker on the map to view details.'}
            </div>
          )}
        </div>
      </div>

      {/* Report List Below Map */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900">Flagged & Monitored Road Reports</h3>
          <span className="text-xs text-slate-500">{locations.length} locations</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Road & Locality</th>
                <th className="px-4 py-2.5 font-semibold">Vehicle</th>
                <th className="px-4 py-2.5 font-semibold">Water Depth</th>
                <th className="px-4 py-2.5 font-semibold">Risk</th>
                <th className="px-4 py-2.5 font-semibold">Source</th>
                <th className="px-4 py-2.5 font-semibold">Last Updated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {locations.map((loc) => {
                const risk = loc.effective_risk_level || loc.latest_risk_level;
                const isSelected = selectedLoc?.id === loc.id;
                return (
                  <tr
                    key={loc.id}
                    onClick={() => setSelectedLoc(loc)}
                    className={`cursor-pointer hover:bg-slate-50 ${
                      isSelected ? 'bg-blue-50/50' : ''
                    }`}
                  >
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-slate-400" />
                        {loc.road_name}
                      </div>
                      <div className="text-[11px] text-slate-500 pl-5">{loc.locality}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-700">
                      {loc.reporting_vehicle_id || '—'}
                    </td>
                    <td className="px-4 py-3 font-mono font-bold text-slate-900">
                      {loc.latest_water_depth !== null ? `${loc.latest_water_depth} cm` : '—'}
                    </td>
                    <td className="px-4 py-3">
                      <RiskBadge risk={risk} />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <DataSourceBadge source={loc.data_source} />
                        <LocationSourceBadge source={loc.location_source} />
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-500">
                      {formatDateTime(loc.latest_report_time).full}
                    </td>
                  </tr>
                );
              })}
              {locations.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-slate-400">
                    No road locations match this filter.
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
