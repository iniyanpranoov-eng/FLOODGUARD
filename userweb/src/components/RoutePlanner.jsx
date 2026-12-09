import React, { useEffect, useRef, useState } from 'react';
import { ArrowUpDown, MapPin, Navigation, Search, X } from 'lucide-react';
import { searchManualLocations } from '../utils/maps';

function LocationField({
  label,
  placeholder,
  valueText,
  onChangeText,
  onSelect,
  roads,
  dotColor,
}) {
  const [results, setResults] = useState([]);
  const [open, setOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setSearching(true);
    const timer = setTimeout(async () => {
      const items = await searchManualLocations(valueText, roads);
      if (active) {
        setResults(items);
        setSearching(false);
      }
    }, 180);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [valueText, open, roads]);

  return (
    <div ref={ref} className="relative">
      <label className="block text-xs font-bold text-ink mb-1">{label}</label>
      <div className="relative flex items-center">
        <span
          className={`w-2.5 h-2.5 rounded-full ${dotColor} absolute left-3 pointer-events-none`}
        />
        <input
          type="text"
          value={valueText}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            onChangeText(e.target.value);
            setOpen(true);
          }}
          placeholder={placeholder}
          className="w-full pl-8 pr-8 py-2.5 text-sm bg-white border border-slate-300 rounded-xl text-ink placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand focus:border-brand"
        />
        {valueText ? (
          <button
            type="button"
            onClick={() => {
              onChangeText('');
              onSelect(null);
              setOpen(true);
            }}
            className="absolute right-2.5 text-slate-400 hover:text-ink"
            aria-label={`Clear ${label}`}
          >
            <X className="w-4 h-4" />
          </button>
        ) : (
          <Search className="w-4 h-4 text-slate-400 absolute right-3 pointer-events-none" />
        )}
      </div>

      {open && (
        <div className="absolute left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-lg z-30 max-h-56 overflow-y-auto">
          {searching && results.length === 0 ? (
            <div className="px-3 py-2.5 text-xs text-ink-muted">Searching locations...</div>
          ) : results.length === 0 ? (
            <div className="px-3 py-2.5 text-xs text-ink-muted">
              No matching locations found.
            </div>
          ) : (
            results.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelect({ lat: item.lat, lng: item.lng, label: item.label });
                  onChangeText(item.label);
                  setOpen(false);
                }}
                className="w-full text-left px-3 py-2 hover:bg-brand-tint border-b border-slate-100 last:border-b-0 flex items-start gap-2 transition-colors"
              >
                <MapPin className="w-3.5 h-3.5 text-brand shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-ink truncate">{item.label}</span>
                    <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-100 text-ink-muted shrink-0">
                      {item.source === 'road' ? 'Road' : item.source === 'geocoder' ? 'Map' : 'Area'}
                    </span>
                  </div>
                  <span className="block text-[11px] text-ink-muted truncate">{item.sublabel}</span>
                </div>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}

export default function RoutePlanner({
  roads = [],
  startLoc,
  destLoc,
  onChangeStart,
  onChangeDest,
  onSwap,
  onCheckConditions,
  checking,
  validationError,
}) {
  const [startText, setStartText] = useState(startLoc?.label || '');
  const [destText, setDestText] = useState(destLoc?.label || '');

  useEffect(() => {
    setStartText(startLoc?.label || '');
  }, [startLoc]);

  useEffect(() => {
    setDestText(destLoc?.label || '');
  }, [destLoc]);

  const handleSubmit = (e) => {
    e.preventDefault();
    onCheckConditions?.();
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5 space-y-3"
    >
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-bold text-ink tracking-tight">Route Flood Checker</h1>
          <p className="text-xs text-ink-muted">
            Select your starting point and destination to check for flooded roads.
          </p>
        </div>
      </div>

      <div className="space-y-2 relative">
        <LocationField
          label="From"
          placeholder="Enter your starting location"
          valueText={startText}
          onChangeText={(txt) => {
            setStartText(txt);
            if (!startLoc || txt !== startLoc.label) {
              onChangeStart(null);
            }
          }}
          onSelect={onChangeStart}
          roads={roads}
          dotColor="bg-brand"
        />

        <div className="flex justify-end -my-1 relative z-10">
          <button
            type="button"
            onClick={onSwap}
            title="Swap starting location and destination"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-ink border border-slate-200 transition-colors"
          >
            <ArrowUpDown className="w-3.5 h-3.5 text-brand" />
            Swap
          </button>
        </div>

        <LocationField
          label="To"
          placeholder="Enter your destination"
          valueText={destText}
          onChangeText={(txt) => {
            setDestText(txt);
            if (!destLoc || txt !== destLoc.label) {
              onChangeDest(null);
            }
          }}
          onSelect={onChangeDest}
          roads={roads}
          dotColor="bg-navy"
        />
      </div>

      {validationError && (
        <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700">
          {validationError}
        </div>
      )}

      <button
        type="submit"
        disabled={checking}
        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-navy hover:bg-navy-dark disabled:opacity-60 text-white text-sm font-bold transition-colors"
      >
        <Navigation className="w-4 h-4" />
        {checking ? 'Checking Road Conditions...' : 'CHECK ROAD CONDITIONS'}
      </button>
    </form>
  );
}
