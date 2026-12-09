import React, { useState } from 'react';
import RoadStatusCard from '../components/RoadStatusCard';

const FILTERS = ['ALL', 'RED', 'YELLOW', 'GREEN', 'UNKNOWN'];

export default function NearbyAlertsPage({
  roads,
  userLocation,
  onTriggerYellowPopup,
}) {
  const [filter, setFilter] = useState('ALL');

  const filtered = (roads || []).filter((r) =>
    filter === 'ALL' ? true : r.severity === filter
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Nearby Flood Alerts</h1>
          <p className="text-sm text-slate-600">
            Monitored roads sorted by distance from your current location.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                filter === f
                  ? 'bg-navy text-white border-navy'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
          No roads match the selected severity filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {filtered.map((road, idx) => (
            <RoadStatusCard
              key={road.id}
              road={road}
              userLocation={userLocation}
              onTriggerYellowPopup={onTriggerYellowPopup}
              highlightNearest={idx === 0 && filter === 'ALL'}
            />
          ))}
        </div>
      )}
    </div>
  );
}
