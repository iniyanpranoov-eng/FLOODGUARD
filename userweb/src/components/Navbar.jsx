import React, { useState } from 'react';
import { NavLink, Link } from 'react-router-dom';
import { Menu, ShieldAlert, X, FlaskConical, Radio } from 'lucide-react';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', end: true },
  { to: '/community', label: 'Community' },
  { to: '/about', label: 'About' },
];

export default function Navbar({ demoMode, onToggleDemoMode, isSupabaseConfigured }) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 bg-navy text-white shadow-sm">
      {demoMode ? (
        <div className="bg-amber-400 text-slate-950 text-[11px] font-semibold px-4 py-1 text-center flex flex-wrap items-center justify-center gap-2">
          <FlaskConical className="w-3.5 h-3.5 shrink-0" />
          <span>
            DEMO MODE — Sample road &amp; flood records active (separate from live ESP32 readings).
          </span>
          {isSupabaseConfigured && (
            <button
              type="button"
              onClick={onToggleDemoMode}
              className="underline font-bold hover:text-slate-800"
            >
              Switch to Live
            </button>
          )}
        </div>
      ) : (
        <div className="bg-emerald-700 text-white text-[11px] font-semibold px-4 py-1 text-center flex items-center justify-center gap-1.5">
          <Radio className="w-3 h-3" />
          <span>LIVE SUPABASE MODE</span>
        </div>
      )}

      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="flex items-center justify-between h-14">
          <Link to="/" className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-brand flex items-center justify-center">
              <ShieldAlert className="w-4 h-4 text-white" />
            </div>
            <span className="text-base font-bold tracking-tight text-white">
              FLOODGUARD <span className="text-blue-300">2.0</span>
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-1">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-brand text-white'
                      : 'text-slate-300 hover:text-white hover:bg-white/10'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="hidden md:flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleDemoMode}
              disabled={!isSupabaseConfigured && demoMode}
              title={
                isSupabaseConfigured
                  ? 'Toggle Demo Mode / Live Supabase'
                  : 'Configure Supabase env vars to enable Live Mode'
              }
              className={`px-2.5 py-1 rounded-md text-[11px] font-bold border transition-colors ${
                demoMode
                  ? 'bg-amber-400 text-slate-950 border-amber-300'
                  : 'bg-white/10 text-slate-200 border-white/20 hover:bg-white/20'
              }`}
            >
              {demoMode ? 'DEMO: ON' : 'DEMO: OFF'}
            </button>
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="md:hidden p-1.5 rounded-lg text-slate-200 hover:bg-white/10"
            aria-label="Toggle menu"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden bg-navy-dark border-t border-white/10 px-4 py-2.5 space-y-1">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `block px-3 py-2 rounded-lg text-sm font-medium ${
                  isActive ? 'bg-brand text-white' : 'text-slate-300 hover:bg-white/10'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </div>
      )}
    </header>
  );
}
