import React, { useState } from 'react';
import { Check, ChevronDown, ChevronRight, Copy } from 'lucide-react';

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

  const logLines = [stdout, stderr].filter(Boolean).join('\n--- stderr ---\n').split('\n');

  return (
    <div
      className="d2m-panel mt-4 overflow-hidden"
      style={{ backgroundColor: 'var(--code-bg)', borderColor: 'var(--rule-strong)' }}
    >
      {command && (
        <div
          className="flex items-center justify-between gap-2 border-b px-3.5 py-2"
          style={{ backgroundColor: 'var(--raised)', borderColor: 'var(--rule)' }}
        >
          <span className="text-xs font-semibold" style={{ color: 'var(--ink)' }}>
            Equivalent local command
          </span>
          <button
            type="button"
            onClick={copyCmd}
            className="d2m-btn-secondary inline-flex items-center gap-1 px-2 py-0.5 text-xs"
          >
            {copied ? <Check className="h-3 w-3" style={{ color: 'var(--ok)' }} /> : <Copy className="h-3 w-3" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      )}
      {command && (
        <pre
          className="d2m-code-scroll m-0 overflow-x-auto px-3.5 py-2.5 font-mono text-xs"
          style={{ color: 'var(--code-ink)' }}
        >
          <span style={{ color: 'var(--ink-3)' }}>$ </span>
          <code>{command}</code>
        </pre>
      )}
      {(stdout || stderr) && (
        <div className="border-t" style={{ borderColor: 'var(--rule)' }}>
          <button
            type="button"
            onClick={() => setShowLogs((v) => !v)}
            className="flex w-full items-center gap-1.5 px-3.5 py-2 text-left text-xs font-medium"
            style={{ backgroundColor: 'var(--raised)', color: 'var(--ink-2)' }}
          >
            {showLogs ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            Raw stdout / stderr
          </button>
          {showLogs && (
            <pre
              className="d2m-code-scroll m-0 max-h-56 overflow-auto border-t px-3.5 py-2.5 font-mono text-xs leading-relaxed"
              style={{ borderColor: 'var(--rule)', color: 'var(--ink-2)' }}
            >
              {logLines.map((ln, idx) => {
                const isErr = /DOCK2MD_OUTCOME:\s*(REFUSED|FAILED)|^ERROR:/i.test(ln);
                return (
                  <div
                    key={idx}
                    style={{
                      margin: 0,
                      color: isErr ? 'var(--refused)' : undefined,
                      fontWeight: isErr ? 600 : 400,
                    }}
                  >
                    {ln || ' '}
                  </div>
                );
              })}
            </pre>
          )}
        </div>
      )}
    </div>
  );
}
