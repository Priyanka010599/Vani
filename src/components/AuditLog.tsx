'use client';

import React, { useState } from 'react';
import { Terminal, Copy, Check, ChevronDown, ChevronRight, ShieldCheck } from 'lucide-react';
import type { AuditLogEntry } from '@/lib/mockDb';

interface AuditLogProps {
  logs: AuditLogEntry[];
}

export default function AuditLog({ logs }: AuditLogProps) {
  const [copied, setCopied] = useState(false);
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);

  const copyLogs = () => {
    const text = logs
      .map((l) => `[${l.timestamp}] [${l.category}] ${l.message}`)
      .join('\n');
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const getCategoryBadge = (cat: AuditLogEntry['category']) => {
    switch (cat) {
      case 'PII_MASK':
        return 'bg-emerald-950/90 text-emerald-300 border-emerald-600/70';
      case 'VOICE_INPUT':
        return 'bg-blue-950/90 text-blue-300 border-blue-600/70';
      case 'BARGE_IN':
        return 'bg-amber-950/90 text-amber-300 border-amber-500/90 font-extrabold';
      case 'TRIAGE_SUGGESTION':
        return 'bg-purple-950/90 text-purple-300 border-purple-600/70';
      case 'HITL_APPROVAL':
        return 'bg-teal-950/90 text-teal-300 border-teal-600/70';
      case 'TOOL_CALL':
        return 'bg-cyan-950/90 text-cyan-300 border-cyan-600/70';
      case 'DISPATCH':
        return 'bg-amber-950/90 text-amber-300 border-amber-600/70';
      case 'SURGE_ALERT':
        return 'bg-rose-950/90 text-rose-300 border-rose-600/70';
      case 'REROUTE':
        return 'bg-red-950/90 text-red-300 border-red-500/90 animate-pulse';
      default:
        return 'bg-slate-800 text-slate-300 border-slate-700';
    }
  };

  return (
    <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4 shadow-xl flex flex-col gap-3">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
        <div className="flex items-center gap-2">
          <Terminal className="w-4 h-4 text-emerald-400" />
          <h3 className="text-xs font-bold tracking-wider uppercase text-slate-200 flex items-center gap-2">
            Append-Only Immutable Audit Log
          </h3>
          <span className="text-[10px] font-mono bg-slate-950 text-slate-400 px-2 py-0.5 rounded border border-slate-800">
            {logs.length} Events
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="hidden sm:flex items-center gap-1 text-[10px] font-mono text-emerald-400">
            <ShieldCheck className="w-3.5 h-3.5" />
            Zero-Trust Chain
          </span>
          <button
            onClick={copyLogs}
            className="flex items-center gap-1 text-[11px] font-mono bg-slate-800 hover:bg-slate-700 text-slate-300 px-2.5 py-1 rounded border border-slate-700 transition cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-emerald-400">Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copy Log</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Log Feed */}
      <div className="flex flex-col gap-2 max-h-[260px] overflow-y-auto pr-1">
        {logs.map((log) => {
          const isExpanded = expandedLogId === log.id;
          return (
            <div
              key={log.id}
              className="bg-slate-950/90 border border-slate-800/80 rounded-lg p-2.5 font-mono text-xs transition hover:border-slate-700"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[10px] text-slate-400">{log.timestamp}</span>
                  <span
                    className={`text-[9px] font-bold px-1.5 py-0.2 rounded border uppercase ${getCategoryBadge(
                      log.category
                    )}`}
                  >
                    {log.category}
                  </span>
                </div>

                {log.details && (
                  <button
                    onClick={() => setExpandedLogId(isExpanded ? null : log.id)}
                    className="text-[10px] text-slate-400 hover:text-slate-200 flex items-center gap-0.5 cursor-pointer"
                  >
                    <span>Details</span>
                    {isExpanded ? (
                      <ChevronDown className="w-3 h-3" />
                    ) : (
                      <ChevronRight className="w-3 h-3" />
                    )}
                  </button>
                )}
              </div>

              <div className="text-slate-200 mt-1 leading-relaxed text-[11px]">
                {log.message}
              </div>

              {/* Collapsible Details */}
              {isExpanded && log.details && (
                <div className="mt-2 p-2 bg-slate-900 rounded border border-slate-800 text-[10px] text-slate-300 overflow-x-auto">
                  <pre>{JSON.stringify(log.details, null, 2)}</pre>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
