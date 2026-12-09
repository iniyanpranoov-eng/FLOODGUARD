import React, { useEffect, useRef, useState } from 'react';
import { MapPin, Search, X } from 'lucide-react';
import { searchManualLocations } from '../utils/maps';

export default function ManualLocationSearch({
  roads = [],
  selectedLocation,
  onSelectLocation,
}) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [open, setOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const wrapperRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setSearching(true);
    const timer = setTimeout(async () => {
      const items = await searchManualLocations(query, roads);
      if (active) {
        setResults(items);
        setSearching(false);
      }
    }, 200);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, open, roads]);

  return (
    <div ref={wrapperRef} className="relative">
      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
        Manual Location Search
      </label>

      <div className="relative flex items-center">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
        <input
          type="text"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          placeholder="Enter your current location or road name..."
          className="w-full pl-9 pr-8 py-2.5 text-sm bg-white border border-slate-300 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setOpen(true);
            }}
            className="absolute right-2.5 text-slate-400 hover:text-slate-700"
            aria-label="Clear search"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {open && (
        <div className="absolute left-0 right-0 mt-1.5 bg-white border border-slate-200 rounded-xl shadow-lg z-30 max-h-64 overflow-y-auto">
          {searching && results.length === 0 ? (
            <div className="px-3.5 py-3 text-xs text-slate-500">Searching locations...</div>
          ) : results.length === 0 ? (
            <div className="px-3.5 py-3 text-xs text-slate-500">
              No matching road or area found. Try another road name.
            </div>
          ) : (
            results.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectLocation({
                    lat: item.lat,
                    lng: item.lng,
                    label: item.label,
                  });
                  setQuery(item.label);
                  setOpen(false);
                }}
                className="w-full text-left px-3.5 py-2.5 hover:bg-blue-50 border-b border-slate-100 last:border-b-0 transition-colors flex items-start gap-2.5"
              >
                <MapPin className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs sm:text-sm font-semibold text-slate-900 truncate">
                      {item.label}
                    </span>
                    <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 shrink-0">
                      {item.source === 'road'
                        ? 'Road'
                        : item.source === 'geocoder'
                        ? 'Search'
                        : 'Area'}
                    </span>
                  </div>
                  <span className="block text-[11px] text-slate-500 truncate">
                    {item.sublabel}
                  </span>
                </div>
              </button>
            ))
          )}
        </div>
      )}

      {selectedLocation && (
        <p className="text-[11px] text-slate-500 mt-1.5">
          Selected: <strong className="text-slate-800">{selectedLocation.label}</strong>
        </p>
      )}
    </div>
  );
}
