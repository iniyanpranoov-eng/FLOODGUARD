import React from 'react';

export function StatusBadge({ status }) {
  const isOnline = status === 'ONLINE';
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-xs font-medium border ${
        isOnline
          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
          : 'bg-slate-100 text-slate-600 border-slate-200'
      }`}
    >
      <span
        className={`w-1.5 h-1.5 rounded-full ${isOnline ? 'bg-emerald-700' : 'bg-slate-400'}`}
      />
      {isOnline ? 'Online' : 'Offline'}
    </span>
  );
}

export function RiskBadge({ risk }) {
  const map = {
    SAFE: { label: 'Normal', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
    WARNING: { label: 'Warning', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
    DANGER: { label: 'Critical', cls: 'bg-red-50 text-red-700 border-red-200' },
    UNKNOWN: { label: 'Unknown', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
  };
  const info = map[risk] || map.UNKNOWN;
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold border ${info.cls}`}
    >
      {info.label}
    </span>
  );
}

export function ReportStatusBadge({ status }) {
  const map = {
    Active: 'bg-red-50 text-red-700 border-red-200',
    Monitoring: 'bg-amber-50 text-amber-800 border-amber-200',
    Resolved: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold border ${
        map[status] || 'bg-slate-100 text-slate-600 border-slate-200'
      }`}
    >
      {status || 'Monitoring'}
    </span>
  );
}

export function DataSourceBadge({ source }) {
  const isReal = source === 'REAL';
  return (
    <span
      className={`inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-semibold tracking-wide border ${
        isReal
          ? 'bg-emerald-800 text-white border-emerald-900'
          : 'bg-slate-100 text-slate-700 border-slate-300'
      }`}
    >
      {isReal ? 'REAL' : 'SIMULATED'}
    </span>
  );
}

export function FreshnessBadge({ freshness }) {
  const styles = {
    FRESH: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    STALE: 'bg-amber-50 text-amber-800 border-amber-200',
    UNAVAILABLE: 'bg-red-50 text-red-700 border-red-200',
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium border ${
        styles[freshness] || styles.UNAVAILABLE
      }`}
    >
      {freshness || 'UNAVAILABLE'}
    </span>
  );
}

export function LocationSourceBadge({ source }) {
  const isGps = source === 'GPS';
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium border ${
        isGps
          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
          : 'bg-slate-100 text-slate-600 border-slate-200'
      }`}
    >
      {isGps ? 'GPS' : 'FIXED DEMO'}
    </span>
  );
}
