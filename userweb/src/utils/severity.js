export const SEVERITY_META = {
  GREEN: {
    key: 'GREEN',
    title: 'GREEN — SAFE STATUS',
    badgeLabel: 'SAFE',
    headline: 'No active flood alert found.',
    subtext: 'You may proceed normally.',
    cardBorder: 'border-emerald-300',
    cardBg: 'bg-emerald-50',
    badgeClass: 'bg-emerald-600 text-white',
    dotClass: 'bg-emerald-500',
    textClass: 'text-emerald-900',
  },
  YELLOW: {
    key: 'YELLOW',
    title: 'YELLOW — CAUTION STATUS',
    badgeLabel: 'CAUTION',
    headline: 'Caution! Waterlogging or possible flooding reported.',
    subtext: 'Proceed only if necessary.',
    cardBorder: 'border-amber-300',
    cardBg: 'bg-amber-50',
    badgeClass: 'bg-amber-500 text-slate-950',
    dotClass: 'bg-amber-500',
    textClass: 'text-amber-950',
  },
  RED: {
    key: 'RED',
    title: 'RED — CRITICAL STATUS',
    badgeLabel: 'CRITICAL FLOOD',
    headline: 'CRITICAL FLOOD ALERT — AVOID THIS ROAD.',
    subtext: 'Do not attempt to drive or ride through this flooded road.',
    cardBorder: 'border-red-400',
    cardBg: 'bg-red-50',
    badgeClass: 'bg-red-600 text-white',
    dotClass: 'bg-red-600',
    textClass: 'text-red-950',
  },
  UNKNOWN: {
    key: 'UNKNOWN',
    title: 'UNKNOWN — NO RELIABLE DATA',
    badgeLabel: 'UNKNOWN / UNVERIFIED',
    headline: 'Road status currently unavailable.',
    subtext: 'No reliable recent sensor data. Exercise caution.',
    cardBorder: 'border-slate-300',
    cardBg: 'bg-slate-100',
    badgeClass: 'bg-slate-600 text-white',
    dotClass: 'bg-slate-500',
    textClass: 'text-slate-900',
  },
};

export function getSeverityMeta(severity) {
  return SEVERITY_META[severity] || SEVERITY_META.UNKNOWN;
}

export function formatTimestamp(iso) {
  if (!iso) return 'Unavailable';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return 'Unavailable';
  return dt.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
