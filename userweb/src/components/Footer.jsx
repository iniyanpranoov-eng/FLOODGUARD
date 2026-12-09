import React from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle } from 'lucide-react';

export default function Footer() {
  return (
    <footer className="bg-white border-t border-surface-border mt-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-2.5 max-w-2xl">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <p className="text-xs text-charcoal-muted leading-relaxed">
              <strong className="text-charcoal">Road Safety Notice:</strong> Urban FloodSense
              provides vehicle-sensor and community flood reports for commuter awareness. Absence of
              a flood report does not guarantee a road is dry or safe. Simulated demo data and
              unverified public submissions are clearly labeled. Always follow local traffic
              police and municipal advisories.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-charcoal-muted shrink-0">
            <Link to="/map" className="hover:text-forest">
              Live Flood Map
            </Link>
            <Link to="/route" className="hover:text-forest">
              Check Route
            </Link>
            <Link to="/report" className="hover:text-forest">
              Report Flooding
            </Link>
            <Link to="/about" className="hover:text-forest">
              About &amp; Data Policy
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
