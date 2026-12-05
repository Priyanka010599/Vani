'use client';

import React, { useState } from 'react';
import { Code2, ChevronDown, ChevronRight, Cpu, CheckCircle2 } from 'lucide-react';

export interface ToolCallItem {
  tool: string;
  input: unknown;
  output: unknown;
  durationMs?: number;
}

interface ToolTraceDrawerProps {
  toolCalls: ToolCallItem[];
  latencyMs: number | null;
  modelMode: 'GEMINI_LIVE' | 'DETERMINISTIC_FALLBACK' | null;
}

export default function ToolTraceDrawer({
  toolCalls,
  latencyMs,
  modelMode,
}: ToolTraceDrawerProps) {
  const [isOpen, setIsOpen] = useState(false);

  if (!toolCalls || toolCalls.length === 0) return null;

  return (
    <div className="bg-slate-900/80 border border-slate-800 rounded-xl overflow-hidden shadow-lg">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="w-full flex items-center justify-between px-4 py-2.5 text-xs font-mono hover:bg-slate-800/60 transition cursor-pointer"
      >
        <div className="flex items-center gap-2 flex-wrap">
          <Cpu className="w-3.5 h-3.5 text-purple-400" />
          <span className="font-bold text-slate-200 uppercase tracking-wider text-[11px]">
            Gemini Function Calling Trace
          </span>
          <span className="text-[10px] bg-purple-950/90 text-purple-300 border border-purple-700/70 px-1.5 py-0.5 rounded">
            {toolCalls.length} Tools Executed
          </span>
          {latencyMs !== null && (
            <span className="text-[10px] bg-emerald-950/90 text-emerald-300 border border-emerald-700/70 px-1.5 py-0.5 rounded">
              {latencyMs} ms
            </span>
          )}
          <span className="text-[10px] text-slate-400 hidden sm:inline">
            ({modelMode === 'GEMINI_LIVE' ? 'Gemini Live API' : 'Offline Scripted Demo'})
          </span>
        </div>

        <div className="flex items-center gap-1 text-[10px] text-cyan-400">
          <Code2 className="w-3.5 h-3.5" />
          <span>{isOpen ? 'Hide JSON' : 'Inspect JSON'}</span>
          {isOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
        </div>
      </button>

      {isOpen && (
        <div className="border-t border-slate-800 p-3 grid grid-cols-1 md:grid-cols-2 gap-2.5 bg-slate-950/90 animate-fadeIn">
          {toolCalls.map((tc, idx) => (
            <div
              key={`${tc.tool}-${idx}`}
              className="border border-slate-800 rounded-lg p-2.5 bg-slate-900/70 flex flex-col gap-1.5"
            >
              <div className="flex items-center justify-between text-[11px] font-mono">
                <span className="font-bold text-cyan-300 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  {tc.tool}()
                </span>
                <div className="flex items-center gap-1.5">
                  {typeof tc.durationMs === 'number' && (
                    <span className="text-[9px] bg-emerald-950 text-emerald-300 border border-emerald-800 px-1.5 py-0.5 rounded">
                      {tc.durationMs} ms
                    </span>
                  )}
                  <span className="text-[9px] text-slate-400 uppercase">Step {idx + 1}</span>
                </div>
              </div>
              <pre className="text-[10px] font-mono text-slate-300 bg-slate-950 p-2 rounded border border-slate-800/80 overflow-x-auto max-h-40">
                {JSON.stringify({ input: tc.input, output: tc.output }, null, 2)}
              </pre>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
