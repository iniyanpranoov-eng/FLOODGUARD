import React, { useEffect, useRef, useState } from 'react';
import { MapPin, Search, X } from 'lucide-react';
import { searchLocations } from '../utils/geo';

export default function LocationAutocomplete({
  label,
  placeholder,
  value,
  onChangeText,
  onSelectLocation,
  monitoredRoads = [],
  iconColor = 'text-forest',
}) {
  const [suggestions, setSuggestions] = useState([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    const timer = setTimeout(async () => {
      const results = await searchLocations(value, monitoredRoads);
      if (active) {
        setSuggestions(results);
        setLoading(false);
      }
    }, 220);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [value, open, monitoredRoads]);

  return (
    <div ref={containerRef} className="relative">
      {label && (
        <label className="block text-xs font-semibold uppercase tracking-wide text-charcoal-muted mb-1">
          {label}
        </label>
      )}
      <div className="relative flex items-center">
        <MapPin className={`w-4 h-4 absolute left-3 pointer-events-none ${iconColor}`} />
        <input
          type="text"
          value={value}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            onChangeText(e.target.value);
            setOpen(true);
          }}
          placeholder={placeholder}
          className="w-full pl-9 pr-8 py-2.5 text-sm bg-white border border-surface-border rounded-md text-charcoal placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-forest/30 focus:border-forest"
        />
        {value && (
          <button
            type="button"
            onClick={() => {
              onChangeText('');
              onSelectLocation(null);
            }}
            className="absolute right-2.5 text-slate-400 hover:text-charcoal"
            aria-label="Clear location"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {open && (
        <div className="absolute left-0 right-0 mt-1 bg-white border border-surface-border rounded-md shadow-lg z-30 max-h-60 overflow-y-auto">
          {loading && suggestions.length === 0 ? (
            <div className="px-3 py-2.5 text-xs text-charcoal-muted flex items-center gap-2">
              <Search className="w-3.5 h-3.5 animate-pulse" />
              Searching locations...
            </div>
          ) : suggestions.length === 0 ? (
            <div className="px-3 py-2.5 text-xs text-charcoal-muted">
              No matching locations found. You can also click directly on the map.
            </div>
          ) : (
            suggestions.map((item, idx) => (
              <button
                key={`${item.name}-${idx}`}
                type="button"
                onClick={() => {
                  onSelectLocation(item);
                  onChangeText(item.name);
                  setOpen(false);
                }}
                className="w-full text-left px-3 py-2.5 hover:bg-sage-tint border-b border-surface-border last:border-b-0 transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-charcoal truncate">{item.name}</span>
                  <span className="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-surface-muted text-charcoal-muted shrink-0">
                    {item.source === 'monitored'
                      ? 'Monitored Road'
                      : item.source === 'osm'
                      ? 'OpenStreetMap'
                      : 'Landmark'}
                  </span>
                </div>
                <span className="block text-xs text-charcoal-muted truncate">{item.locality}</span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
