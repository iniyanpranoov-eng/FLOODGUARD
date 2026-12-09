import React from 'react';
import CommunityClearanceSection from '../components/CommunityClearanceSection';
import { formatTimestamp } from '../utils/severity';

export default function CommunityUpdatesPage({ roads, demoMode, onDataUpdated }) {
  const historical = (roads || []).flatMap((r) =>
    (r.historicalReports || []).map((h) => ({ ...h, road_name: r.road_name }))
  );

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">Community Flood Updates</h1>
        <p className="text-sm text-slate-600 mt-1">
          Submit clearance confirmations and track verification progress before roads are reopened
          to safe status.
        </p>
      </div>

      <CommunityClearanceSection
        roads={roads}
        demoMode={demoMode}
        onDataUpdated={onDataUpdated}
        showAdminPanel
      />

      {/* Historical Flood Reports */}
      <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-3">
        <h2 className="text-base font-extrabold text-slate-900">
          Preserved Historical Flood Records ({historical.length})
        </h2>
        {historical.length === 0 ? (
          <p className="text-xs text-slate-500">
            No archived flood reports yet. When an administrator verifies clearance, previous
            flood reports are preserved here.
          </p>
        ) : (
          <div className="space-y-2">
            {historical.map((h) => (
              <div
                key={h.id}
                className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div>
                  <strong className="text-slate-900">{h.road_name}</strong>
                  <span className="text-slate-500 ml-2">
                    Severity: {h.severity}
                    {h.water_depth != null ? ` · ${h.water_depth} cm` : ''}
                  </span>
                </div>
                <span className="text-slate-500">{formatTimestamp(h.updated_at)}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
