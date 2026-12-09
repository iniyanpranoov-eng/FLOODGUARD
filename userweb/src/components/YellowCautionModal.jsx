import React from 'react';
import { AlertTriangle, Navigation, X } from 'lucide-react';

export default function YellowCautionModal({
  road,
  onClose,
  onShowAlternativeRoute,
  onContinueWithoutRerouting,
}) {
  if (!road) return null;

  const altRoad = road.alternativeRoad;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-amber-300 overflow-hidden">
        <div className="bg-amber-400 px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2 text-slate-950 font-extrabold text-sm">
            <AlertTriangle className="w-5 h-5" />
            <span>YELLOW — CAUTION STATUS</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-900 hover:text-slate-700"
            aria-label="Close popup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-800">
              {road.road_name}
            </p>
            <h3 className="text-lg font-bold text-slate-900 leading-snug">
              Flooding or waterlogging has been reported. Would you like an alternative route?
            </h3>
            <p className="text-xs text-slate-600">Proceed only if necessary.</p>
          </div>

          {altRoad && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs text-slate-700">
              <span className="block font-semibold text-slate-900">
                Predefined Alternative: {altRoad.road_name}
              </span>
              <span className="block text-slate-500 mt-0.5">
                Alternative status: Unverified unless independently confirmed.
              </span>
            </div>
          )}

          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              onClick={() => onShowAlternativeRoute?.(road)}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-bold transition-colors"
            >
              <Navigation className="w-4 h-4" />
              YES — Show Alternative Route
            </button>

            <button
              type="button"
              onClick={onContinueWithoutRerouting}
              className="w-full px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-semibold transition-colors"
            >
              NO — Continue without rerouting
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
