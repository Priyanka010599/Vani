'use client';

import React from 'react';
import type { Hospital } from '@/lib/mockDb';
import { Building2, Bed, Check, AlertOctagon } from 'lucide-react';

interface HospitalStatusGridProps {
  hospitals: Hospital[];
  assignedHospitalId: string | null;
}

export default function HospitalStatusGrid({
  hospitals,
  assignedHospitalId,
}: HospitalStatusGridProps) {
  return (
    <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-4 shadow-xl flex flex-col gap-3">
      <div className="flex items-center justify-between border-b border-slate-800 pb-2">
        <div className="flex items-center gap-2">
          <Building2 className="w-4 h-4 text-cyan-400" />
          <h3 className="text-xs font-bold tracking-wider uppercase text-slate-200">
            Regional Hospital Capacity &bull; Real-Time Telemetry
          </h3>
        </div>
        <span className="text-[10px] font-mono text-slate-400">
          4 Facilities Monitored
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {hospitals.map((hosp) => {
          const isAssigned = hosp.id === assignedHospitalId;
          const isSurgeFull = hosp.status === 'SURGE_FULL' || hosp.traumaBeds === 0;

          return (
            <div
              key={hosp.id}
              className={`rounded-lg p-3 border transition-all flex flex-col justify-between ${
                isSurgeFull
                  ? 'bg-rose-950/40 border-rose-600/80 ring-1 ring-rose-500/40'
                  : isAssigned
                  ? 'bg-cyan-950/40 border-cyan-400/80 ring-1 ring-cyan-400/50 shadow-cyan-950/50'
                  : 'bg-slate-950/80 border-slate-800 hover:border-slate-700'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-1 mb-1">
                  <h4 className="text-xs font-bold text-slate-100 leading-tight">
                    {hosp.name}
                  </h4>
                  {isAssigned && (
                    <span className="bg-cyan-900 text-cyan-200 text-[9px] font-mono px-1.5 py-0.5 rounded font-bold shrink-0">
                      ASSIGNED
                    </span>
                  )}
                </div>
                <p className="text-[10px] text-slate-400 font-mono mb-2">
                  {hosp.address} &bull; {hosp.distanceKm} km
                </p>
              </div>

              <div>
                <div className="grid grid-cols-3 gap-1 py-1.5 border-t border-slate-800/80 text-center font-mono">
                  <div className="bg-slate-900/80 p-1 rounded">
                    <div className="text-[9px] text-slate-400">TRAUMA</div>
                    <div
                      className={`text-xs font-bold ${
                        hosp.traumaBeds === 0 ? 'text-rose-400' : 'text-emerald-400'
                      }`}
                    >
                      {hosp.traumaBeds}
                    </div>
                  </div>
                  <div className="bg-slate-900/80 p-1 rounded">
                    <div className="text-[9px] text-slate-400">ICU</div>
                    <div
                      className={`text-xs font-bold ${
                        hosp.icuBeds === 0 ? 'text-rose-400' : 'text-cyan-400'
                      }`}
                    >
                      {hosp.icuBeds}
                    </div>
                  </div>
                  <div className="bg-slate-900/80 p-1 rounded">
                    <div className="text-[9px] text-slate-400">GEN</div>
                    <div className="text-xs font-bold text-slate-300">
                      {hosp.generalBeds}
                    </div>
                  </div>
                </div>

                <div className="mt-2 flex items-center justify-between text-[10px] font-mono pt-1">
                  <span className="flex items-center gap-1 text-slate-400">
                    <Bed className="w-3 h-3" /> Status:
                  </span>
                  {isSurgeFull ? (
                    <span className="text-rose-400 font-bold flex items-center gap-1 bg-rose-950/80 px-1.5 py-0.2 rounded border border-rose-800/80">
                      <AlertOctagon className="w-3 h-3" /> FULL / CODE BLACK
                    </span>
                  ) : (
                    <span className="text-emerald-400 font-bold flex items-center gap-1 bg-emerald-950/80 px-1.5 py-0.2 rounded border border-emerald-800/80">
                      <Check className="w-3 h-3" /> AVAILABLE
                    </span>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
