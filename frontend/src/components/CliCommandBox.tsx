import React, { useState } from 'react';
import { Check, ChevronDown, ChevronRight, Copy, Terminal } from 'lucide-react';

interface Props {
  command?: string;
  stdout?: string;
  stderr?: string;
}

export default function CliCommandBox({ command, stdout, stderr }: Props) {
  const [copied, setCopied] = useState(false);
  const [showLogs, setShowLogs] = useState(false);

  if (!command && !stdout && !stderr) return null;

  const copyCmd = async () => {
    if (!command) return;
    await navigator.clipboard.writeText(command);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="mt-4 overflow-hidden rounded-xl border border-slate-700/60 bg-slate-950 text-slate-100">
      {command && (
        <div className="flex items-center justify-between gap-2 border-b border-slate-800 px-3.5 py-2">
          <div className="flex items-center gap-2 text-xs font-medium text-teal-300">
            <Terminal className="h-3.5 w-3.5" />
            <span>Equivalent Local CLI Command</span>
          </div>
          <button
            type="button"
            onClick={copyCmd}
            className="inline-flex items-center gap-1 rounded-md bg-slate-800 px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-700"
          >
            {copied ? <Check className="h-3 w-3 text-teal-400" /> : <Copy className="h-3 w-3" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      )}
      {command && (
        <pre className="d2m-code-scroll overflow-x-auto px-3.5 py-2.5 font-mono text-xs text-slate-100">
          <code>{command}</code>
        </pre>
      )}
      {(stdout || stderr) && (
        <div className="border-t border-slate-800">
          <button
            type="button"
            onClick={() => setShowLogs((v) => !v)}
            className="flex w-full items-center gap-1.5 px-3.5 py-2 text-left text-[11px] font-medium text-slate-400 hover:text-slate-200"
          >
            {showLogs ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            Raw CLI stdout / stderr
          </button>
          {showLogs && (
            <pre className="d2m-code-scroll max-h-56 overflow-auto border-t border-slate-800/80 bg-slate-900/70 px-3.5 py-2.5 font-mono text-[11px] leading-relaxed text-slate-300">
              {[stdout, stderr].filter(Boolean).join('\n--- stderr ---\n')}
            </pre>
          )}
        </div>
      )}
    </div>
  );
}
