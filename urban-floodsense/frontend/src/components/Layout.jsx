import React, { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Radio,
  MapPin,
  Cpu,
  Settings,
  RefreshCw,
  Waves,
  Menu,
  X,
  Wifi,
  WifiOff,
} from 'lucide-react';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/devices', label: 'Devices', icon: Radio },
  { to: '/locations', label: 'Flood Locations', icon: MapPin },
  { to: '/hardware', label: 'Hardware Integration', icon: Cpu },
  { to: '/settings', label: 'Settings', icon: Settings },
];

function getPageTitle(pathname) {
  if (pathname === '/') return 'Flood Monitoring Dashboard';
  if (pathname === '/devices') return 'Monitoring Fleet & Devices';
  if (pathname.startsWith('/devices/')) return 'Individual Device Monitoring';
  if (pathname.startsWith('/reports/')) return 'Flood Incident Report';
  if (pathname.startsWith('/locations')) return 'Flood Location Monitoring';
  if (pathname.startsWith('/hardware')) return 'Hardware Integration';
  if (pathname.startsWith('/settings')) return 'System Settings';
  return 'Urban FloodSense';
}

export default function Layout({
  children,
  wsConnected,
  apiConnected,
  simulationRunning,
  lastRefreshed,
  onManualRefresh,
}) {
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [clock, setClock] = useState(() => new Date());
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setClock(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const handleRefreshClick = async () => {
    setRefreshing(true);
    try {
      await onManualRefresh?.();
    } finally {
      setTimeout(() => setRefreshing(false), 300);
    }
  };

  const pageTitle = getPageTitle(location.pathname);

  const SidebarContent = () => (
    <div className="flex flex-col h-full bg-white text-slate-800 w-64 border-r border-slate-200 select-none">
      <div className="flex items-center gap-3 px-5 py-4 border-b border-slate-200">
        <div className="w-8 h-8 rounded-md bg-emerald-800 flex items-center justify-center text-white shrink-0">
          <Waves className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <div className="text-sm font-bold text-slate-900 tracking-tight truncate">
            Urban FloodSense
          </div>
          <div className="text-[11px] text-slate-500 truncate">Municipal IoT Portal</div>
        </div>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors border ${
                  isActive
                    ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                    : 'text-slate-600 border-transparent hover:text-slate-900 hover:bg-slate-50'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0 text-emerald-800" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-200">
        <div className="rounded-md bg-emerald-50/60 border border-emerald-200 p-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-900">
            Operating Mode
          </div>
          <div className="mt-1 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700">DEMO MODE</span>
            <span
              className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                simulationRunning
                  ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                  : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}
            >
              {simulationRunning ? 'SIM ACTIVE' : 'SIM PAUSED'}
            </span>
          </div>
          <p className="mt-1.5 text-[11px] text-slate-600 leading-snug">
            Real ESP32 devices connect concurrently via POST /api/readings.
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#f8faf9] text-slate-900">
      {/* Desktop sidebar */}
      <aside className="hidden lg:block shrink-0">
        <div className="sticky top-0 h-screen">
          <SidebarContent />
        </div>
      </aside>

      {/* Mobile sidebar drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 h-full">
            <SidebarContent />
            <button
              onClick={() => setMobileOpen(false)}
              className="absolute top-4 right-3 text-slate-500 hover:text-slate-900 p-1"
              aria-label="Close navigation"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      {/* Main area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 sm:px-6 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setMobileOpen(true)}
                className="lg:hidden p-1.5 rounded-md border border-slate-200 text-slate-700 hover:bg-slate-50"
                aria-label="Open navigation"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div>
                <h1 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">
                  {pageTitle}
                </h1>
                <div className="text-xs text-slate-500">
                  {clock.toLocaleDateString('en-IN', {
                    weekday: 'short',
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                  })}{' '}
                  •{' '}
                  <span className="font-mono">
                    {clock.toLocaleTimeString('en-IN', {
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                      hour12: true,
                    })}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center px-2 py-1 rounded text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                DEMO MODE
              </span>

              <div
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium border ${
                  apiConnected
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-red-50 text-red-700 border-red-200'
                }`}
                title={wsConnected ? 'Live WebSocket connected' : 'Polling fallback active'}
              >
                {apiConnected ? (
                  <Wifi className="w-3.5 h-3.5" />
                ) : (
                  <WifiOff className="w-3.5 h-3.5" />
                )}
                <span>
                  {apiConnected ? (wsConnected ? 'Live Stream' : 'API Connected') : 'Backend Offline'}
                </span>
              </div>

              <button
                onClick={handleRefreshClick}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors"
                title={
                  lastRefreshed
                    ? `Last refreshed at ${lastRefreshed.toLocaleTimeString()}`
                    : 'Refresh data'
                }
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
