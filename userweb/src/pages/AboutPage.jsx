import React from 'react';
import { Cpu, Database, Navigation, ShieldCheck } from 'lucide-react';

export default function AboutPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-5">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
          About FLOODGUARD 2.0
        </h1>
        <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
          FLOODGUARD 2.0 is a flood-monitoring and alternative-route guidance web application
          designed to help everyday commuters avoid waterlogged roads and make safer travel
          decisions.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
            <div className="flex items-center gap-2 text-sm font-bold text-navy">
              <Cpu className="w-4 h-4 text-blue-700" />
              ESP32 Sensor Node (Road A)
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Uses an ESP32 with Wi-Fi, two HC-SR04 ultrasonic sensors, one IR obstacle sensor,
              Red/Green LEDs, and a buzzer to monitor Road A and transmit water-depth readings over
              HTTP.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
            <div className="flex items-center gap-2 text-sm font-bold text-navy">
              <Navigation className="w-4 h-4 text-blue-700" />
              Google Maps Alternative Routing
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              FLOODGUARD identifies flooded corridors and opens predefined alternative roads (such
              as Road B) in Google Maps. Alternative roads remain marked unverified unless
              independently monitored.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
            <div className="flex items-center gap-2 text-sm font-bold text-navy">
              <ShieldCheck className="w-4 h-4 text-blue-700" />
              5-User Clearance Verification
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Five distinct community confirmations move a report to{' '}
              <strong>Verification Pending</strong>. A road only returns to GREEN after sensor
              confirmation or authorized administrator approval.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
            <div className="flex items-center gap-2 text-sm font-bold text-navy">
              <Database className="w-4 h-4 text-blue-700" />
              Supabase + Row Level Security
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Built on PostgreSQL with RLS policies, unique per-user clearance constraints, and
              historical flood record preservation.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
