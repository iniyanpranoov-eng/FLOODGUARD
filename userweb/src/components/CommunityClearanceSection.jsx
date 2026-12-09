import React, { useState } from 'react';
import { CheckCircle, Clock, ShieldCheck, Users, XCircle } from 'lucide-react';
import {
  approveRoadClearanceAsAdmin,
  submitClearanceVote,
} from '../services/floodService';

export default function CommunityClearanceSection({
  roads,
  demoMode,
  onDataUpdated,
  showAdminPanel = true,
}) {
  const floodedRoads = (roads || []).filter(
    (r) =>
      r.activeReport &&
      (r.severity === 'RED' ||
        r.severity === 'YELLOW' ||
        r.reportStatus === 'COMMUNITY_CLEARANCE_PENDING')
  );

  const [selectedRoadId, setSelectedRoadId] = useState(floodedRoads[0]?.id || '');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [adminPasscode, setAdminPasscode] = useState('');
  const [adminOpen, setAdminOpen] = useState(false);

  const selectedRoad =
    floodedRoads.find((r) => r.id === selectedRoadId) || floodedRoads[0] || null;

  const handleVote = async (cleared, customUserId = null) => {
    if (!selectedRoad?.activeReport) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await submitClearanceVote({
        demoMode,
        floodReportId: selectedRoad.activeReport.id,
        roadId: selectedRoad.id,
        cleared,
        customUserId,
      });
      setFeedback({
        type: 'success',
        text: cleared
          ? 'Thank you! Your clearance confirmation has been recorded.'
          : 'Reported that flooding is still present.',
      });
      await onDataUpdated?.();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Unable to submit response.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdminApprove = async (e) => {
    e.preventDefault();
    if (!selectedRoad?.activeReport) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await approveRoadClearanceAsAdmin({
        demoMode,
        floodReportId: selectedRoad.activeReport.id,
        roadId: selectedRoad.id,
        adminPasscode,
      });
      setFeedback({
        type: 'success',
        text: `${selectedRoad.road_name} verified and updated to GREEN. Previous flood report preserved as historical record.`,
      });
      setAdminPasscode('');
      setAdminOpen(false);
      await onDataUpdated?.();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Admin verification failed.' });
    } finally {
      setSubmitting(false);
    }
  };

  const confirmations = selectedRoad?.clearedConfirmations || 0;
  const progressPct = Math.min(100, Math.round((confirmations / 5) * 100));

  return (
    <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight">
            COMMUNITY FLOOD STATUS UPDATE
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Help confirm when a flooded road has cleared. 5 distinct confirmations trigger
            administrator verification.
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full bg-blue-50 text-blue-800 border border-blue-200 self-start">
          <Users className="w-3.5 h-3.5" />
          1 vote per user per report
        </span>
      </div>

      {!selectedRoad ? (
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-sm text-slate-600">
          No active yellow or red flood alerts currently require clearance confirmation.
        </div>
      ) : (
        <div className="space-y-4">
          {floodedRoads.length > 1 && (
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                Select Flooded Road
              </label>
              <select
                value={selectedRoad.id}
                onChange={(e) => {
                  setSelectedRoadId(e.target.value);
                  setFeedback(null);
                }}
                className="w-full sm:w-auto px-3 py-2 rounded-xl border border-slate-300 text-sm font-medium text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {floodedRoads.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.road_name} ({r.severity})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900">{selectedRoad.road_name}</h3>
              {selectedRoad.reportStatus === 'COMMUNITY_CLEARANCE_PENDING' ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-700 text-white text-xs font-bold">
                  <Clock className="w-3.5 h-3.5" />
                  COMMUNITY CLEARANCE REPORTED — VERIFICATION PENDING
                </span>
              ) : (
                <span className="text-xs font-semibold text-slate-600">
                  Report Status: {selectedRoad.reportStatus}
                </span>
              )}
            </div>

            {/* Progress Bar */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                <span>{confirmations} / 5 community confirmations received.</span>
                <span>{progressPct}%</span>
              </div>
              <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-blue-700 transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            {/* Action Buttons */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                disabled={submitting || selectedRoad.userHasResponded}
                onClick={() => handleVote(true)}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs sm:text-sm font-bold transition-colors"
              >
                <CheckCircle className="w-4 h-4" />
                YES, FLOOD HAS CLEARED
              </button>

              <button
                type="button"
                disabled={submitting || selectedRoad.userHasResponded}
                onClick={() => handleVote(false)}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs sm:text-sm font-bold transition-colors"
              >
                <XCircle className="w-4 h-4" />
                NO, FLOOD IS STILL PRESENT
              </button>
            </div>

            {selectedRoad.userHasResponded && (
              <p className="text-xs text-slate-600 font-medium">
                You have already submitted a response for this flood report.
              </p>
            )}

            {/* Demo Mode Testing Helper */}
            {demoMode && confirmations < 5 && (
              <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-amber-800 font-medium">
                  Demo Mode Testing: Simulate another distinct commuter confirming clearance.
                </span>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() =>
                    handleVote(true, `demo-commuter-${Math.random().toString(36).slice(2, 8)}`)
                  }
                  className="px-3 py-1 rounded-lg bg-amber-400 hover:bg-amber-500 text-slate-950 text-xs font-bold"
                >
                  + Simulate Commuter Confirmation
                </button>
              </div>
            )}
          </div>

          {feedback && (
            <div
              className={`rounded-xl px-4 py-3 text-xs font-semibold border ${
                feedback.type === 'success'
                  ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                  : 'bg-red-50 text-red-800 border-red-200'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {/* Administrator Verification Panel */}
          {showAdminPanel && (
            <div className="border-t border-slate-200 pt-3">
              <button
                type="button"
                onClick={() => setAdminOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-700 hover:underline"
              >
                <ShieldCheck className="w-4 h-4" />
                {adminOpen
                  ? 'Hide Administrator Verification'
                  : 'Administrator Verification (Approve Clearance to GREEN)'}
              </button>

              {adminOpen && (
                <form
                  onSubmit={handleAdminApprove}
                  className="mt-3 bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
                >
                  <input
                    type="password"
                    required
                    value={adminPasscode}
                    onChange={(e) => setAdminPasscode(e.target.value)}
                    placeholder="Admin passcode (demo: floodguard-admin)"
                    className="flex-1 px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-4 py-2 rounded-lg bg-navy hover:bg-slate-800 text-white text-xs font-bold transition-colors"
                  >
                    Approve &amp; Mark Road GREEN
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
