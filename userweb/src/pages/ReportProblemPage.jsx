import React, { useState } from 'react';
import { MapContainer, Marker, TileLayer, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import { AlertCircle, Camera, CheckCircle2, MapPin, Send, ShieldAlert } from 'lucide-react';
import { submitPublicReport } from '../api/client';
import { formatRelativeTime } from '../utils/safety';

const PIN_ICON = L.divIcon({
  className: 'report-pin',
  html: `<div style="background:#1B4332;color:#fff;width:24px;height:24px;border-radius:9999px;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.35);font-size:12px;font-weight:700;">!</div>`,
  iconSize: [24, 24],
  iconAnchor: [12, 12],
});

function LocationPicker({ position, onChange }) {
  useMapEvents({
    click(e) {
      onChange({ lat: e.latlng.lat, lng: e.latlng.lng });
    },
  });
  return position ? <Marker position={[position.lat, position.lng]} icon={PIN_ICON} /> : null;
}

export default function ReportProblemPage({ publicReports, onReportSubmitted }) {
  const [roadName, setRoadName] = useState('');
  const [locality, setLocality] = useState('Velachery, Chennai');
  const [description, setDescription] = useState('');
  const [waterLevel, setWaterLevel] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState(null);
  const [photoName, setPhotoName] = useState('');
  const [position, setPosition] = useState({ lat: 12.9782, lng: 80.2195 });

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const handlePhotoChange = (e) => {
    setError('');
    const file = e.target.files?.[0];
    if (!file) {
      setPhotoDataUrl(null);
      setPhotoName('');
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      setError('Photo must be 3 MB or smaller.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setPhotoDataUrl(reader.result);
      setPhotoName(file.name);
    };
    reader.readAsDataURL(file);
  };

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported by your browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setPosition({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      },
      () => {
        setError('Unable to retrieve your GPS location. Please tap on the map instead.');
      }
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    if (roadName.trim().length < 2) {
      setError('Please enter a valid road or location name.');
      return;
    }
    if (description.trim().length < 5) {
      setError('Please provide a short description of the road flooding.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        road_name: roadName.trim(),
        locality: locality.trim() || 'Velachery, Chennai',
        latitude: position.lat,
        longitude: position.lng,
        description: description.trim(),
        reported_water_depth: waterLevel ? parseFloat(waterLevel) : null,
        photo_data_url: photoDataUrl,
      };
      await submitPublicReport(payload);
      setSuccessMsg(
        'Your report has been submitted and marked as "Public Report – Unverified" until validated.'
      );
      setRoadName('');
      setDescription('');
      setWaterLevel('');
      setPhotoDataUrl(null);
      setPhotoName('');
      onReportSubmitted?.();
    } catch (err) {
      setError(err.message || 'Failed to submit report.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
        <div className="text-sm text-amber-900">
          <strong className="font-semibold">Public Submissions Policy:</strong> Reports submitted
          here are stored separately from verified vehicle ESP32 sensor readings and are displayed
          as <strong>Public Report – Unverified</strong> until validated.
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-6 bg-white border border-surface-border rounded-lg p-5 sm:p-6 space-y-4"
        >
          <div>
            <h1 className="text-xl font-bold text-charcoal">Report Road Flooding</h1>
            <p className="text-xs text-charcoal-muted mt-0.5">
              Help fellow commuters by reporting waterlogging or blocked roads.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-charcoal-muted uppercase mb-1">
                Road / Location Name *
              </label>
              <input
                type="text"
                required
                value={roadName}
                onChange={(e) => setRoadName(e.target.value)}
                placeholder="e.g. 100 Feet Bypass Road"
                className="w-full px-3 py-2 text-sm border border-surface-border rounded-md focus:outline-none focus:ring-2 focus:ring-forest/30 focus:border-forest"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-charcoal-muted uppercase mb-1">
                Locality
              </label>
              <input
                type="text"
                value={locality}
                onChange={(e) => setLocality(e.target.value)}
                placeholder="e.g. Velachery, Chennai"
                className="w-full px-3 py-2 text-sm border border-surface-border rounded-md focus:outline-none focus:ring-2 focus:ring-forest/30 focus:border-forest"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-charcoal-muted uppercase mb-1">
              Description *
            </label>
            <textarea
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe water depth, traffic blockage, or whether two-wheelers can pass..."
              className="w-full px-3 py-2 text-sm border border-surface-border rounded-md focus:outline-none focus:ring-2 focus:ring-forest/30 focus:border-forest"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-charcoal-muted uppercase mb-1">
                Estimated Water Level (cm, optional)
              </label>
              <input
                type="number"
                min="0"
                max="500"
                step="1"
                value={waterLevel}
                onChange={(e) => setWaterLevel(e.target.value)}
                placeholder="e.g. 20"
                className="w-full px-3 py-2 text-sm border border-surface-border rounded-md focus:outline-none focus:ring-2 focus:ring-forest/30 focus:border-forest"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-charcoal-muted uppercase mb-1">
                Photo Upload (optional, max 3 MB)
              </label>
              <label className="flex items-center gap-2 px-3 py-2 text-sm border border-surface-border rounded-md cursor-pointer hover:bg-surface-muted text-charcoal-muted">
                <Camera className="w-4 h-4 text-forest shrink-0" />
                <span className="truncate">{photoName || 'Choose image...'}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handlePhotoChange}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {photoDataUrl && (
            <div className="relative w-32 h-24 rounded border border-surface-border overflow-hidden">
              <img src={photoDataUrl} alt="Preview" className="w-full h-full object-cover" />
            </div>
          )}

          {error && (
            <div className="flex items-center gap-2 p-3 rounded bg-red-50 border border-red-200 text-xs text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div className="flex items-center gap-2 p-3 rounded bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-forest hover:bg-forest-dark disabled:opacity-60 text-white text-sm font-semibold transition-colors"
          >
            <Send className="w-4 h-4" />
            {submitting ? 'Submitting Report...' : 'Submit Public Report'}
          </button>
        </form>

        {/* Map Picker & Recent Public Reports */}
        <div className="lg:col-span-6 space-y-4">
          <div className="bg-white border border-surface-border rounded-lg overflow-hidden">
            <div className="px-4 py-2.5 border-b border-surface-border bg-surface-muted flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-charcoal flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-forest" />
                Tap Map to Pin Location ({position.lat.toFixed(4)}, {position.lng.toFixed(4)})
              </span>
              <button
                type="button"
                onClick={handleUseMyLocation}
                className="text-xs font-semibold text-forest hover:underline"
              >
                Use My GPS
              </button>
            </div>
            <div className="h-[280px] w-full">
              <MapContainer center={[position.lat, position.lng]} zoom={15} className="h-full w-full">
                <TileLayer
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
                <LocationPicker position={position} onChange={setPosition} />
              </MapContainer>
            </div>
          </div>

          <div className="bg-white border border-surface-border rounded-lg p-4 space-y-3">
            <h2 className="text-sm font-bold text-charcoal">
              Recent Community Reports ({publicReports?.length || 0})
            </h2>
            {!publicReports?.length ? (
              <p className="text-xs text-charcoal-muted">No public reports submitted yet.</p>
            ) : (
              <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                {publicReports.map((rep) => (
                  <div
                    key={rep.id}
                    className="p-3 rounded-md bg-surface-muted border border-surface-border space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-charcoal">{rep.road_name}</p>
                        <p className="text-xs text-charcoal-muted">{rep.locality}</p>
                      </div>
                      <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 text-[10px] font-bold uppercase shrink-0">
                        {rep.verification_status}
                      </span>
                    </div>
                    <p className="text-xs text-charcoal">{rep.description}</p>
                    <div className="flex items-center justify-between text-[11px] text-charcoal-muted">
                      <span>
                        {rep.reported_water_depth != null
                          ? `Est. ${rep.reported_water_depth} cm`
                          : 'Depth not specified'}
                      </span>
                      <span>{formatRelativeTime(rep.created_at)}</span>
                    </div>
                    {rep.photo_path && (
                      <img
                        src={rep.photo_path}
                        alt={rep.road_name}
                        className="w-24 h-16 object-cover rounded border border-surface-border mt-1"
                      />
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
