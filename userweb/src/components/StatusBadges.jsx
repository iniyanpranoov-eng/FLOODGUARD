import React from 'react';
import { getDataSourceMeta, getFreshnessMeta, getRiskMeta } from '../utils/safety';

export function RiskBadge({ riskLevel, freshness, compact = false }) {
  const meta = getRiskMeta(riskLevel, freshness);
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded border text-xs font-semibold ${meta.badgeClass}`}
    >
      <span className={`w-2 h-2 rounded-full ${meta.dotClass}`} />
      <span>{compact ? meta.shortLabel : meta.label}</span>
    </span>
  );
}

export function DataSourceBadge({ dataSource }) {
  const meta = getDataSourceMeta(dataSource);
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded border text-[11px] font-semibold tracking-wide ${meta.badgeClass}`}
    >
      {meta.label}
    </span>
  );
}

export function FreshnessBadge({ freshness }) {
  const meta = getFreshnessMeta(freshness);
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded border text-[11px] font-medium ${meta.badgeClass}`}
    >
      {meta.label}
    </span>
  );
}
