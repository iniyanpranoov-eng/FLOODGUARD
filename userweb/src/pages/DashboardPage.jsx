import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Clock, FlaskConical, RotateCcw } from 'lucide-react';
import RoutePlanner from '../components/RoutePlanner';
import JourneyResultPanel from '../components/JourneyResultPanel';
import InteractiveFloodMap from '../components/InteractiveFloodMap';
import CommunityClearanceSection from '../components/CommunityClearanceSection';
import { calculateAlternativeRoute, evaluateJourney } from '../utils/routeEngine';
import { formatTimestamp, getSeverityMeta } from '../utils/severity';
import { resetDemoState, setDemoRoadSeverity } from '../services/floodService';

export default function DashboardPage({
  roads,
  startLoc,
  destLoc,
  onChangeStart,
  onChangeDest,
  onSwapLocations,
  journey,
  setJourney,
  showAlternativeOnMap,
  setShowAlternativeOnMap,
  yellowContinued,
  setYellowContinued,
  yellowViewAltTrigger,
  onTriggerYellowPopup,
  demoMode,
  onDataUpdated,
  lastUpdated,
  loading,
  error,
}) {
  const [checking, setChecking] = useState(false);
  const [validationError, setValidationError] = useState('');
  const [focusPoint, setFocusPoint] = useState(null);
  const [altRouteStatus, setAltRouteStatus] = useState({ state: 'idle', message: '' });
  const mapRef = useRef(null);

  const handleCheckConditions = async () => {
    if (!startLoc) {
      setValidationError('Please select a starting location ("From").');
      return;
    }
    if (!destLoc) {
      setValidationError('Please select a destination ("To").');
      return;
    }

    setValidationError('');
    setChecking(true);
    setYellowContinued(false);
    setFocusPoint(null);
    setAltRouteStatus({ state: 'idle', message: '' });

    try {
      const result = await evaluateJourney(startLoc, destLoc, roads);
      setJourney(result);

      if (result.status === 'RED') {
        if (!result.alternativeRoute) {
          setShowAlternativeOnMap(false);
          setAltRouteStatus({
            state: 'unavailable',
            message: 'No alternative route is currently available',
          });
        } else if (result.alternativeRoute.routingAvailable) {
          setShowAlternativeOnMap(true);
          setAltRouteStatus({
            state: 'success',
            message: 'Alternative route displayed on map',
          });
        } else {
          setShowAlternativeOnMap(false);
          setAltRouteStatus({
            state: 'error',
            message: 'Unable to calculate alternative route. Please try again',
          });
        }
      } else if (result.status === 'YELLOW') {
        setShowAlternativeOnMap(false);
        onTriggerYellowPopup?.(result.affectedRoad);
      } else {
        setShowAlternativeOnMap(false);
      }
    } finally {
      setChecking(false);
    }
  };

  const handleViewAlternative = useCallback(async () => {
    if (!journey) return;

    const currentStart = startLoc || journey.start;
    const currentDest = destLoc || journey.destination;
    const candidateAlts =
      journey.alternativeRoute?.roads ||
      (journey.affectedRoad?.alternativeRoad ? [journey.affectedRoad.alternativeRoad] : []);

    if (candidateAlts.length === 0) {
      setShowAlternativeOnMap(false);
      setAltRouteStatus({
        state: 'unavailable',
        message: 'No alternative route is currently available',
      });
      return;
    }

    setAltRouteStatus({ state: 'loading', message: 'LOADING ALTERNATIVE ROUTE...' });
    setFocusPoint(null);

    const res = await calculateAlternativeRoute(
      currentStart,
      currentDest,
      journey.affectedRoad,
      candidateAlts
    );

    if (res.ok) {
      setJourney((prev) =>
        prev
          ? {
              ...prev,
              start: currentStart,
              destination: currentDest,
              alternativeRoute: res.alternativeRoute,
            }
          : prev
      );
      setShowAlternativeOnMap(true);
      setAltRouteStatus({
        state: 'success',
        message: 'Alternative route displayed on map',
      });
      mapRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } else {
      setShowAlternativeOnMap(false);
      setAltRouteStatus({
        state: res.reason === 'no_alternative' ? 'unavailable' : 'error',
        message: res.error,
      });
    }
  }, [journey, startLoc, destLoc, setJourney, setShowAlternativeOnMap]);

  // Triggered when user clicks YES in the Yellow Caution popup
  useEffect(() => {
    if (yellowViewAltTrigger > 0) {
      handleViewAlternative();
    }
  }, [yellowViewAltTrigger, handleViewAlternative]);

  const handleResetDemo = async () => {
    resetDemoState();
    setJourney(null);
    setShowAlternativeOnMap(false);
    setAltRouteStatus({ state: 'idle', message: '' });
    await onDataUpdated?.();
  };

  const handleTestSeverity = async (roadId, severity) => {
    setDemoRoadSeverity(roadId, severity);
    setAltRouteStatus({ state: 'idle', message: '' });
    await onDataUpdated?.();
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5">
      {/* 55% Left / 45% Right Desktop Layout, Stacked on Mobile */}
      <div className="flex flex-col lg:flex-row lg:items-start gap-6">
        {/* LEFT SECTION (~55%) */}
        <div className="w-full lg:w-[55%] space-y-4">
          <RoutePlanner
            roads={roads}
            startLoc={startLoc}
            destLoc={destLoc}
            onChangeStart={(loc) => {
              onChangeStart(loc);
              setValidationError('');
              setAltRouteStatus({ state: 'idle', message: '' });
            }}
            onChangeDest={(loc) => {
              onChangeDest(loc);
              setValidationError('');
              setAltRouteStatus({ state: 'idle', message: '' });
            }}
            onSwap={() => {
              onSwapLocations();
              setValidationError('');
              setAltRouteStatus({ state: 'idle', message: '' });
            }}
            onCheckConditions={handleCheckConditions}
            checking={checking}
            validationError={validationError}
          />

          {error && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-xs font-semibold text-red-700">
              {error}
            </div>
          )}

          {/* Journey Result Panel */}
          <JourneyResultPanel
            journey={journey}
            showAlternativeOnMap={showAlternativeOnMap}
            altRouteStatus={altRouteStatus}
            onViewAlternativeOnMap={handleViewAlternative}
            onTriggerYellowPopup={() =>
              journey?.affectedRoad && onTriggerYellowPopup?.(journey.affectedRoad)
            }
            yellowContinued={yellowContinued}
          />

          {/* Demo Mode Quick-Test Controls */}
          {demoMode && roads?.length > 0 && (
            <section className="bg-amber-50 border border-amber-300 rounded-2xl p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-950 uppercase tracking-wider">
                  <FlaskConical className="w-3.5 h-3.5" />
                  Demo Mode — Test Road A Severity
                </span>
                <button
                  type="button"
                  onClick={handleResetDemo}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-900 hover:underline"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset
                </button>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {['RED', 'YELLOW', 'GREEN', 'UNKNOWN'].map((sev) => (
                  <button
                    key={sev}
                    type="button"
                    onClick={() => handleTestSeverity(roads[0].id, sev)}
                    className="px-2 py-1.5 rounded-lg bg-white border border-amber-300 hover:bg-amber-100 text-[11px] font-bold text-ink transition-colors"
                  >
                    {sev}
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Compact Monitored Roads List */}
          <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-ink">Monitored Roads</h2>
              <span className="inline-flex items-center gap-1 text-[11px] text-ink-muted">
                <Clock className="w-3 h-3" />
                {formatTimestamp(lastUpdated)}
              </span>
            </div>

            <div className="divide-y divide-slate-100">
              {(roads || []).map((road) => {
                const meta = getSeverityMeta(road.severity);
                return (
                  <button
                    key={road.id}
                    type="button"
                    onClick={() => setFocusPoint({ lat: road.latitude, lng: road.longitude })}
                    className="w-full py-2.5 px-2 hover:bg-canvas rounded-lg flex items-center justify-between gap-2 text-left transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-ink truncate">{road.road_name}</p>
                      <p className="text-[11px] text-ink-muted">
                        {road.waterDepth != null
                          ? `Depth: ${Number(road.waterDepth).toFixed(1)} cm`
                          : 'No sensor depth'}
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${meta.badgeClass}`}
                    >
                      {meta.badgeLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Community Flood-Clearance Reporting */}
          <CommunityClearanceSection
            roads={roads}
            demoMode={demoMode}
            onDataUpdated={onDataUpdated}
          />
        </div>

        {/* RIGHT SECTION (~45%) */}
        <div ref={mapRef} className="w-full lg:w-[45%] lg:sticky lg:top-20">
          <InteractiveFloodMap
            roads={roads}
            journey={journey}
            showAlternativeOnMap={showAlternativeOnMap}
            focusPoint={focusPoint}
            loading={loading || checking || altRouteStatus.state === 'loading'}
          />
        </div>
      </div>
    </div>
  );
}
