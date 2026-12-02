import React, { useRef, useState } from 'react';
import { FolderOpen, Upload, X } from 'lucide-react';

export interface FileSlotRowProps {
  label: string;
  meta: string;
  required?: boolean;
  accept: string;
  multiple?: boolean;
  allowDirectory?: boolean;
  uploadedFiles: File[];
  bundledLabel?: string | null;
  onPickFiles: (files: File[]) => void;
  onClearUploaded: () => void;
  onDismissBundled?: () => void;
  onRestoreBundled?: () => void;
  canRestoreBundled?: boolean;
}

export default function FileSlotRow({
  label,
  meta,
  required,
  accept,
  multiple,
  allowDirectory,
  uploadedFiles,
  bundledLabel,
  onPickFiles,
  onClearUploaded,
  onDismissBundled,
  onRestoreBundled,
  canRestoreBundled,
}: FileSlotRowProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const dirInputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const hasUploaded = uploadedFiles.length > 0;
  const hasBundled = !hasUploaded && Boolean(bundledLabel);

  const handleFiles = (list: FileList | null) => {
    if (!list || list.length === 0) return;
    onPickFiles(Array.from(list));
  };

  const handleDirectoryFiles = (list: FileList | null) => {
    if (!list || list.length === 0) return;
    const allowedExts = accept
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter((s) => s.startsWith('.'));
    const filtered = Array.from(list).filter((f) => {
      if (f.name.startsWith('.')) return false;
      const rel = (f as File & { webkitRelativePath?: string }).webkitRelativePath || '';
      if (rel.split('/').some((seg) => seg === '__MACOSX' || seg.startsWith('.'))) return false;
      if (allowedExts.length === 0) return true;
      const lower = f.name.toLowerCase();
      return allowedExts.some((ext) => lower.endsWith(ext));
    });
    if (filtered.length > 0) {
      onPickFiles(filtered);
    }
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        handleFiles(e.dataTransfer.files);
      }}
      className="flex flex-wrap items-center justify-between gap-2 py-2.5 transition-colors"
      style={{
        borderBottom: '1px solid var(--rule)',
        backgroundColor: dragging ? 'var(--accent-wash)' : 'transparent',
      }}
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-1.5 text-[13px]">
          <span className="font-medium" style={{ color: 'var(--ink)' }}>
            {label}
          </span>
          <span className="d2m-mono text-[11px]" style={{ color: required ? 'var(--ink-2)' : 'var(--ink-3)' }}>
            {required ? 'required' : 'optional'}
          </span>
        </div>
        <div className="d2m-mono mt-0.5 text-[11.5px]" style={{ color: 'var(--ink-3)' }}>
          {meta}
        </div>

        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          {hasUploaded && (
            <span
              className="d2m-mono inline-flex max-w-full items-center gap-1.5 rounded-[2px] border px-2 py-0.5 text-[11.5px]"
              style={{
                borderColor: 'var(--accent)',
                backgroundColor: 'var(--accent-wash)',
                color: 'var(--accent)',
              }}
            >
              <span className="truncate">
                {uploadedFiles.length === 1
                  ? uploadedFiles[0].name
                  : `${uploadedFiles.length} files (${uploadedFiles[0].name} +${uploadedFiles.length - 1})`}
              </span>
              <button
                type="button"
                aria-label={`Remove uploaded ${label}`}
                onClick={() => {
                  if (inputRef.current) inputRef.current.value = '';
                  if (dirInputRef.current) dirInputRef.current.value = '';
                  onClearUploaded();
                }}
                className="inline-flex items-center hover:opacity-75"
                style={{ color: 'var(--accent)' }}
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          )}

          {hasBundled && (
            <span
              className="d2m-mono inline-flex items-center gap-1.5 rounded-[2px] border px-2 py-0.5 text-[11.5px]"
              style={{
                borderColor: 'var(--rule-strong)',
                backgroundColor: 'var(--raised)',
                color: 'var(--ink-2)',
              }}
            >
              <span>{bundledLabel}</span>
              <span style={{ color: 'var(--ink-3)' }}>(bundled)</span>
              {onDismissBundled && (
                <button
                  type="button"
                  aria-label={`Clear bundled ${label}`}
                  onClick={onDismissBundled}
                  className="inline-flex items-center hover:opacity-75"
                  style={{ color: 'var(--ink-3)' }}
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </span>
          )}

          {!hasUploaded && !hasBundled && (
            <span className="text-xs" style={{ color: 'var(--ink-3)' }}>
              No file selected
              {canRestoreBundled && onRestoreBundled && (
                <>
                  {' · '}
                  <button
                    type="button"
                    onClick={onRestoreBundled}
                    className="underline underline-offset-2"
                    style={{ color: 'var(--accent)' }}
                  >
                    restore sample
                  </button>
                </>
              )}
            </span>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          multiple={multiple}
          onChange={(e) => handleFiles(e.target.files)}
          className="hidden"
        />
        {allowDirectory && (
          <input
            ref={dirInputRef}
            type="file"
            multiple
            {...({ webkitdirectory: '', directory: '' } as Record<string, string>)}
            onChange={(e) => handleDirectoryFiles(e.target.files)}
            className="hidden"
          />
        )}
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="d2m-btn-secondary inline-flex items-center gap-1.5 px-2.5 py-1 text-xs"
        >
          <Upload className="h-3 w-3" />
          {hasUploaded || hasBundled ? 'Replace' : 'Choose'}
        </button>
        {allowDirectory && (
          <button
            type="button"
            onClick={() => dirInputRef.current?.click()}
            className="d2m-btn-secondary inline-flex items-center gap-1 px-2 py-1 text-xs"
            title="Pick a local folder of files"
          >
            <FolderOpen className="h-3 w-3" />
            Folder
          </button>
        )}
      </div>
    </div>
  );
}
