import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  HelpCircle,
  Loader2,
  MapPin,
  Navigation,
  ShieldAlert,
} from 'lucide-react';

function openExternalNavigation(url) {
  if (!url) return;
  window.open(url, '_blank', 'noopener,noreferrer');
}

export default function JourneyResultPanel({
  journey,
  showAlternativeOnMap,
  altRouteStatus = { state: 'idle', message: '' },
  onViewAlternativeOnMap,
  onTriggerYellowPopup,
  yellowContinued,
}) {
  if (!journey) return null;

  const {
    start,
    destination,
    status,
    affectedRoad,
    primaryRoute,
    alternativeRoute,
    noAlternativeMessage,
  } = journey;

  const statusConfig = {
    RED: {
      label: 'CRITICAL FLOODING DETECTED',
      badge: 'bg-red-600 text-white',
      border: 'border-red-300',
      icon: ShieldAlert,
      iconColor: 'text-red-600',
    },
    YELLOW: {
      label: 'CAUTION — WATERLOGGING REPORTED',
      badge: 'bg-amber-500 text-slate-950',
      border: 'border-amber-300',
      icon: AlertTriangle,
      iconColor: 'text-amber-600',
    },
    GREEN: {
      label: 'NO ACTIVE FLOOD ALERT FOUND',
      badge: 'bg-emerald-600 text-white',
      border: 'border-emerald-300',
      icon: CheckCircle2,
      iconColor: 'text-emerald-600',
    },
    UNKNOWN: {
      label: 'ROAD CONDITIONS UNAVAILABLE',
      badge: 'bg-slate-500 text-white',
      border: 'border-slate-300',
      icon: HelpCircle,
      iconColor: 'text-slate-600',
    },
  }[status];

  const Icon = statusConfig.icon;
  const altRoad = alternativeRoute?.road;
  const isLoadingAlt = altRouteStatus.state === 'loading';
  const hasAlternative = Boolean(alternativeRoute);
  const showingDualRoutes = Boolean(showAlternativeOnMap && alternativeRoute);

  const navigateUrl =
    status === 'RED'
      ? alternativeRoute?.googleMapsUrl || null
      : status === 'YELLOW' && showAlternativeOnMap
      ? alternativeRoute?.googleMapsUrl || null
      : showAlternativeOnMap && alternativeRoute?.googleMapsUrl
      ? alternativeRoute.googleMapsUrl
      : primaryRoute?.googleMapsUrl || null;

  return (
    <div
      className={`bg-white rounded-2xl border-2 ${statusConfig.border} shadow-sm p-4 sm:p-5 space-y-3.5`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Icon className={`w-5 h-5 ${statusConfig.iconColor}`} />
          <span className="text-xs font-extrabold uppercase tracking-wider text-ink-muted">
            Journey Details
          </span>
        </div>
        <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${statusConfig.badge}`}>
          {statusConfig.label}
        </span>
      </div>

      {/* Dual-Route Comparison when both routes are displayed */}
      {showingDualRoutes ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          {/* Original Route */}
          <div className="bg-red-50/70 border border-red-200 rounded-xl p-3 space-y-1">
            <div className="flex items-center justify-between gap-1 pb-1 border-b border-red-200">
              <span className="font-extrabold text-red-800 uppercase tracking-wide text-[11px]">
                Original Route
              </span>
              <span className="px-2 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-bold">
                FLOOD ALERT
              </span>
            </div>
            <p>
              <span className="text-ink-muted">From:</span>{' '}
              <strong className="text-ink">{start.label}</strong>
            </p>
            <p>
              <span className="text-ink-muted">To:</span>{' '}
              <strong className="text-ink">{destination.label}</strong>
            </p>
            <p>
              <span className="text-ink-muted">Flood-affected road:</span>{' '}
              <strong className="text-red-700">{affectedRoad?.road_name}</strong>
            </p>
            {primaryRoute?.routingAvailable && primaryRoute.distanceText && (
              <p className="text-ink-muted pt-1">
                {primaryRoute.distanceText}
                {primaryRoute.durationText ? ` · Est. ${primaryRoute.durationText}` : ''}
              </p>
            )}
          </div>

          {/* Alternative Route */}
          <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3 space-y-1">
            <div className="flex items-center justify-between gap-1 pb-1 border-b border-emerald-200">
              <span className="font-extrabold text-emerald-900 uppercase tracking-wide text-[11px]">
                Alternative Route
              </span>
              <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-bold">
                UNVERIFIED ALTERNATIVE
              </span>
            </div>
            <p>
              <span className="text-ink-muted">From:</span>{' '}
              <strong className="text-ink">{start.label}</strong>
            </p>
            <p>
              <span className="text-ink-muted">Via:</span>{' '}
              <strong className="text-emerald-900">{altRoad?.road_name}</strong>
            </p>
            <p>
              <span className="text-ink-muted">To:</span>{' '}
              <strong className="text-ink">{destination.label}</strong>
            </p>
            {alternativeRoute?.routingAvailable && alternativeRoute.distanceText ? (
              <p className="text-ink-muted pt-1">
                {alternativeRoute.distanceText}
                {alternativeRoute.durationText ? ` · Est. ${alternativeRoute.durationText}` : ''}
              </p>
            ) : (
              <p className="text-amber-800 font-medium pt-1">
                {alternativeRoute?.routingError || 'Alternative geometry unavailable.'}
              </p>
            )}
          </div>
        </div>
      ) : (
        /* Single Route Summary when alternative is not yet shown */
        <div className="bg-canvas rounded-xl border border-slate-200 p-3 space-y-1.5 text-xs">
          <div className="flex items-start gap-2">
            <span className="font-bold text-ink-muted w-12 shrink-0">From:</span>
            <span className="font-semibold text-ink">{start.label}</span>
          </div>
          <div className="flex items-start gap-2">
            <span className="font-bold text-ink-muted w-12 shrink-0">To:</span>
            <span className="font-semibold text-ink">{destination.label}</span>
          </div>
          {primaryRoute?.routingAvailable && primaryRoute.distanceText && (
            <div className="flex items-start gap-2 pt-1 border-t border-slate-200 text-ink-muted">
              <span className="font-bold w-12 shrink-0">Route:</span>
              <span>
                {primaryRoute.distanceText}
                {primaryRoute.durationText ? ` · Est. ${primaryRoute.durationText}` : ''}
              </span>
            </div>
          )}
        </div>
      )}

      {!primaryRoute?.routingAvailable && (
        <div className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
          {primaryRoute?.routingError || 'Routing service unavailable.'} Flood status checks remain
          active along your corridor.
        </div>
      )}

      {/* RED without alternative */}
      {status === 'RED' && noAlternativeMessage && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl p-3 text-xs font-semibold text-amber-950">
          {noAlternativeMessage}
        </div>
      )}

      {/* YELLOW */}
      {status === 'YELLOW' && !showingDualRoutes && (
        <div className="space-y-2.5">
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-950">
            <strong>Caution:</strong> {affectedRoad?.road_name} has waterlogging reported.
            {yellowContinued && ' Continuing without rerouting — proceed only if necessary.'}
          </div>

          {!yellowContinued && (
            <button
              type="button"
              onClick={onTriggerYellowPopup}
              className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold transition-colors"
            >
              Would you like an alternative route?
            </button>
          )}
        </div>
      )}

      {/* GREEN */}
      {status === 'GREEN' && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 space-y-2 text-xs text-emerald-950">
          <p className="font-semibold">No active flood alert found along this journey.</p>
          {alternativeRoute && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isLoadingAlt}
                onClick={onViewAlternativeOnMap}
                className="px-3 py-1.5 rounded-lg bg-white border border-emerald-300 hover:bg-emerald-100 text-emerald-900 font-bold disabled:opacity-50"
              >
                {isLoadingAlt ? 'LOADING ALTERNATIVE ROUTE...' : 'Find Alternative Route'}
              </button>
              <span className="text-emerald-700 font-medium">Not required</span>
            </div>
          )}
        </div>
      )}

      {/* UNKNOWN */}
      {status === 'UNKNOWN' && (
        <div className="bg-slate-100 border border-slate-300 rounded-xl p-3 text-xs text-ink">
          <strong>Road conditions unavailable:</strong> {affectedRoad?.road_name} lacks reliable
          recent sensor data. Never treat unknown roads as safe — exercise caution.
        </div>
      )}

      {/* Alternative Route Status Banner */}
      {altRouteStatus.state !== 'idle' && altRouteStatus.message && (
        <div
          className={`rounded-xl px-3 py-2 text-xs font-semibold border ${
            altRouteStatus.state === 'success'
              ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
              : altRouteStatus.state === 'error'
              ? 'bg-red-50 text-red-800 border-red-200'
              : altRouteStatus.state === 'unavailable'
              ? 'bg-amber-50 text-amber-900 border-amber-200'
              : 'bg-blue-50 text-blue-900 border-blue-200'
          }`}
        >
          {altRouteStatus.message}
        </div>
      )}

      {/* Action Buttons */}
      <div className="flex flex-col sm:flex-row gap-2 pt-1">
        {status !== 'GREEN' && (
          <button
            type="button"
            disabled={!hasAlternative || isLoadingAlt}
            onClick={onViewAlternativeOnMap}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-navy hover:bg-navy-dark disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold transition-colors"
          >
            {isLoadingAlt ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <MapPin className="w-3.5 h-3.5" />
            )}
            {isLoadingAlt ? 'LOADING ALTERNATIVE ROUTE...' : 'VIEW ALTERNATIVE ON MAP'}
          </button>
        )}

        {navigateUrl && (
          <button
            type="button"
            onClick={() => openExternalNavigation(navigateUrl)}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-brand hover:bg-brand-dark text-white text-xs font-bold transition-colors"
          >
            <Navigation className="w-3.5 h-3.5" />
            NAVIGATE WITH GOOGLE MAPS
            <ExternalLink className="w-3 h-3" />
          </button>
        )}
      </div>
    </div>
  );
}
