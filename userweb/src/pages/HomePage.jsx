import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CircleMarker, MapContainer, Popup, TileLayer } from 'react-leaflet';
import {
  AlertTriangle,
  Bus,
  Clock,
  Map as MapIcon,
  Navigation,
  ShieldAlert,
  Waves,
} from 'lucide-react';
import LocationAutocomplete from '../components/LocationAutocomplete';
import FloodMarkerPopup from '../components/FloodMarkerPopup';
import { formatRelativeTime, getRiskMeta } from '../utils/safety';

const VELACHERY_CENTER = [12.9782, 80.2195];

export default function HomePage({ summary, roads, loading, error }) {
  const navigate = useNavigate();
  const [startText, setStartText] = useState('');
  const [endText, setEndText] = useState('');
  const [startLoc, setStartLoc] = useState(null);
  const [endLoc, setEndLoc] = useState(null);

  const handleCheckRoute = (e) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (startLoc) {
      params.set('startName', startLoc.name);
      params.set('startLat', String(startLoc.lat));
      params.set('startLng', String(startLoc.lng));
    } else if (startText.trim()) {
      params.set('startName', startText.trim());
    }
    if (endLoc) {
      params.set('endName', endLoc.name);
      params.set('endLat', String(endLoc.lat));
      params.set('endLng', String(endLoc.lng));
    } else if (endText.trim()) {
      params.set('endName', endText.trim());
    }
    navigate(`/route?${params.toString()}`);
  };

  const statItems = [
    {
      label: 'Active Flood Reports',
      value: summary ? summary.active_flood_reports : '—',
      icon: Waves,
      tone: 'text-forest',
      bg: 'bg-sage-tint',
    },
    {
      label: 'Roads Under Warning',
      value: summary ? summary.roads_under_warning : '—',
      icon: AlertTriangle,
      tone: 'text-amber-700',
      bg: 'bg-amber-50',
    },
    {
      label: 'Critical Flood Locations',
      value: summary ? summary.critical_flood_locations : '—',
      icon: ShieldAlert,
      tone: 'text-red-700',
      bg: 'bg-red-50',
    },
    {
      label: 'Last Updated',
      value: summary?.last_updated_at ? formatRelativeTime(summary.last_updated_at) : '—',
      icon: Clock,
      tone: 'text-charcoal',
      bg: 'bg-surface-muted',
    },
  ];

  return (
    <div className="bg-surface-muted">
      {/* Hero Section */}
      <section className="bg-white border-b border-surface-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            {/* Left Column: Copy + Route Search */}
            <div className="lg:col-span-6 space-y-6">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-sage-tint border border-sage/20 text-forest text-xs font-semibold">
                <Bus className="w-3.5 h-3.5" />
                <span>Velachery, Chennai · Connected Vehicle Road Monitoring</span>
              </div>

              <div className="space-y-3">
                <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight text-charcoal leading-[1.15]">
                  Know the Road Before You Go.
                </h1>
                <p className="text-base sm:text-lg text-charcoal-muted leading-relaxed">
                  Real-time road water-level information powered by connected vehicles. Identify
                  flooded roads and make safer travel decisions.
                </p>
              </div>

              <form
                onSubmit={handleCheckRoute}
                className="bg-surface-muted border border-surface-border rounded-lg p-4 space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <LocationAutocomplete
                    label="Starting Location"
                    placeholder="e.g. Ram Nagar Main Road"
                    value={startText}
                    onChangeText={setStartText}
                    onSelectLocation={setStartLoc}
                    monitoredRoads={roads}
                    iconColor="text-forest"
                  />
                  <LocationAutocomplete
                    label="Destination"
                    placeholder="e.g. Vijaya Nagar Bus Terminus"
                    value={endText}
                    onChangeText={setEndText}
                    onSelectLocation={setEndLoc}
                    monitoredRoads={roads}
                    iconColor="text-red-600"
                  />
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                  <button
                    type="submit"
                    className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-forest hover:bg-forest-dark text-white text-sm font-semibold transition-colors"
                  >
                    <Navigation className="w-4 h-4" />
                    Check Route
                  </button>
                  <Link
                    to="/map"
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-white hover:bg-sage-tint text-forest border border-forest/30 text-sm font-semibold transition-colors"
                  >
                    <MapIcon className="w-4 h-4" />
                    Live Flood Map
                  </Link>
                </div>
              </form>
            </div>

            {/* Right Column: Live Map Preview */}
            <div className="lg:col-span-6">
              <div className="bg-white border border-surface-border rounded-lg overflow-hidden shadow-sm">
                <div className="flex items-center justify-between px-4 py-2.5 border-b border-surface-border bg-surface-muted">
                  <div className="flex items-center gap-2 text-xs font-semibold text-charcoal">
                    <span className="w-2 h-2 rounded-full bg-emerald-600" />
                    <span>Live Velachery Flood Preview</span>
                  </div>
                  <Link
                    to="/map"
                    className="text-xs font-semibold text-forest hover:underline"
                  >
                    Open Full Map →
                  </Link>
                </div>
                <div className="h-[320px] sm:h-[360px] w-full">
                  <MapContainer
                    center={VELACHERY_CENTER}
                    zoom={15}
                    scrollWheelZoom={false}
                    className="h-full w-full"
                  >
                    <TileLayer
                      attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                      url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                    />
                    {roads.map((road) => {
                      const meta = getRiskMeta(road.effective_risk_level, road.freshness);
                      return (
                        <CircleMarker
                          key={road.id}
                          center={[road.latitude, road.longitude]}
                          radius={10}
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
        </div>
      </section>

      {/* Live Situation Summary */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-bold uppercase tracking-wider text-charcoal-muted">
            Live Situation Summary
          </h2>
          {error && (
            <span className="text-xs font-medium text-red-600">
              Backend connection issue: {error}
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {statItems.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.label}
                className="bg-white border border-surface-border rounded-lg p-4 flex items-center gap-3.5"
              >
                <div className={`w-10 h-10 rounded-md ${item.bg} flex items-center justify-center shrink-0`}>
                  <Icon className={`w-5 h-5 ${item.tone}`} />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-charcoal-muted truncate">{item.label}</p>
                  <p className={`text-xl sm:text-2xl font-bold ${item.tone} leading-tight mt-0.5`}>
                    {loading && !summary ? '...' : item.value}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Practical Commuter Guidance */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-10 pt-2">
        <div className="bg-white border border-surface-border rounded-lg p-5 sm:p-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div>
              <h3 className="text-sm font-bold text-charcoal mb-1.5">
                1. Connected Vehicle Sensors
              </h3>
              <p className="text-sm text-charcoal-muted leading-relaxed">
                City buses and municipal patrol vans measure road water depth using ultrasonic
                sensors and report conditions as they travel through Velachery.
              </p>
            </div>
            <div>
              <h3 className="text-sm font-bold text-charcoal mb-1.5">
                2. Clear Risk &amp; Freshness Labels
              </h3>
              <p className="text-sm text-charcoal-muted leading-relaxed">
                Every marker shows whether data is <strong>REAL</strong> or{' '}
                <strong>SIMULATED</strong>, and marks outdated sensors as{' '}
                <strong>UNKNOWN</strong> instead of assuming a road is safe.
              </p>
            </div>
            <div>
              <h3 className="text-sm font-bold text-charcoal mb-1.5">
                3. Community Reporting
              </h3>
              <p className="text-sm text-charcoal-muted leading-relaxed">
                Spot waterlogging on your street?{' '}
                <Link to="/report" className="text-forest font-semibold hover:underline">
                  Submit a public report
                </Link>{' '}
                with a map pin. Public submissions remain marked unverified until confirmed.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
