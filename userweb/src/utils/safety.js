export const RISK_CONFIG = {
  DANGER: {
    key: 'DANGER',
    label: 'Critical Flooding',
    shortLabel: 'Critical',
    markerColor: '#DC2626',
    markerBorder: '#991B1B',
    badgeClass: 'bg-red-50 text-red-700 border-red-200',
    dotClass: 'bg-red-600',
    description: 'High water level reported. Avoid this road if possible.',
  },
  WARNING: {
    key: 'WARNING',
    label: 'Water Accumulation Warning',
    shortLabel: 'Warning',
    markerColor: '#D97706',
    markerBorder: '#92400E',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    dotClass: 'bg-amber-500',
    description: 'Water accumulation detected. Proceed with caution.',
  },
  SAFE: {
    key: 'SAFE',
    label: 'No Recent Flood Report',
    shortLabel: 'No Recent Flood',
    markerColor: '#15803D',
    markerBorder: '#166534',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    dotClass: 'bg-emerald-600',
    description: 'Recent sensor readings are below warning thresholds. Not a guarantee of safety.',
  },
  UNKNOWN: {
    key: 'UNKNOWN',
    label: 'Unknown / Outdated',
    shortLabel: 'Unknown',
    markerColor: '#64748B',
    markerBorder: '#334155',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-300',
    dotClass: 'bg-slate-500',
    description: 'Insufficient or outdated sensor data. Do not assume the road is clear.',
  },
};

export function getRiskMeta(riskLevel, freshness) {
  if (freshness === 'UNAVAILABLE') {
    return RISK_CONFIG.UNKNOWN;
  }
  return RISK_CONFIG[riskLevel] || RISK_CONFIG.UNKNOWN;
}

export function getFreshnessMeta(freshness) {
  switch (freshness) {
    case 'FRESH':
      return {
        label: 'Fresh',
        badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      };
    case 'STALE':
      return {
        label: 'Stale (Aging)',
        badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
      };
    default:
      return {
        label: 'Outdated / Unavailable',
        badgeClass: 'bg-slate-100 text-slate-700 border-slate-300',
      };
  }
}

export function getDataSourceMeta(dataSource) {
  if (dataSource === 'REAL') {
    return {
      label: 'REAL SENSOR',
      badgeClass: 'bg-forest text-white border-forest',
    };
  }
  return {
    label: 'SIMULATED DATA',
    badgeClass: 'bg-slate-200 text-slate-800 border-slate-300',
  };
}

export function formatRelativeTime(isoString) {
  if (!isoString) return 'No timestamp';
  const dt = new Date(isoString);
  if (Number.isNaN(dt.getTime())) return 'Invalid time';
  const diffSec = Math.max(0, Math.floor((Date.now() - dt.getTime()) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}

export function formatDateTime(isoString) {
  if (!isoString) return 'Unavailable';
  const dt = new Date(isoString);
  if (Number.isNaN(dt.getTime())) return 'Unavailable';
  return dt.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
