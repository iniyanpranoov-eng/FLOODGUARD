import React from 'react';
import { Loader2, MapPin, ShieldAlert } from 'lucide-react';
import { MANUAL_AREAS } from '../utils/maps';

export default function WelcomeLocationScreen({
  locating,
  locationError,
  onSelectManualArea,
  onRetryLocation,
}) {
  return (
    <div className="min-h-screen bg-navy flex items-center justify-center px-4 py-10">
      <div className="max-w-md w-full bg-white rounded-2xl shadow-xl p-6 sm:p-8 space-y-6 text-center">
        <div className="w-16 h-16 rounded-2xl bg-blue-700 text-white flex items-center justify-center mx-auto shadow-md">
          <ShieldAlert className="w-9 h-9" />
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            FLOODGUARD <span className="text-blue-700">2.0</span>
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Real-time flood awareness and safer route guidance near your current location.
          </p>
        </div>

        {locating ? (
          <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 flex flex-col items-center gap-2">
            <Loader2 className="w-6 h-6 text-blue-700 animate-spin" />
            <p className="text-sm font-semibold text-blue-950">
              Detecting your current location...
            </p>
            <p className="text-xs text-blue-700">
              Please allow browser location access to check nearby roads.
            </p>
          </div>
        ) : (
          <div className="space-y-4 text-left">
            {locationError && (
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 text-xs text-amber-900">
                <strong className="block font-bold mb-1">Location Access Unavailable</strong>
                <span>{locationError}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                Select Your Area Manually
              </label>
              <div className="space-y-2">
                {MANUAL_AREAS.map((area) => (
                  <button
                    key={area.id}
                    type="button"
                    onClick={() => onSelectManualArea(area)}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border border-slate-200 hover:border-blue-500 hover:bg-blue-50 text-left text-sm font-medium text-slate-800 transition-colors"
                  >
                    <MapPin className="w-4 h-4 text-blue-700 shrink-0" />
                    <span>{area.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={onRetryLocation}
              className="w-full py-2.5 rounded-xl bg-navy hover:bg-slate-800 text-white text-sm font-semibold transition-colors"
            >
              Try Automatic GPS Again
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
