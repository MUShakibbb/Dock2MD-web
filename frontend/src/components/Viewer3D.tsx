import React, { useEffect, useRef, useState } from 'react';
import { Camera, Eye, Layers, RotateCcw, SunMoon, Tag } from 'lucide-react';
import type { ChiralCenter, CoordinateRow } from '../lib/types';

export const PLIP_COLORS: Record<string, { label: string; color: string; hex: string }> = {
  hydrogen_bond: { label: 'H-Bond', color: '#38bdf8', hex: '#38bdf8' },
  hydrophobic: { label: 'Hydrophobic', color: '#f59e0b', hex: '#f59e0b' },
  pi_stacking: { label: 'π-Stacking', color: '#a78bfa', hex: '#a78bfa' },
  pi_cation: { label: 'π-Cation', color: '#f472b6', hex: '#f472b6' },
  salt_bridge: { label: 'Salt Bridge', color: '#fb7185', hex: '#fb7185' },
  halogen_bond: { label: 'Halogen', color: '#2dd4bf', hex: '#2dd4bf' },
  water_bridge: { label: 'Water Bridge', color: '#22d3ee', hex: '#22d3ee' },
  metal_complex: { label: 'Metal', color: '#34d399', hex: '#34d399' },
};

interface Viewer3DProps {
  mode: 'ligand' | 'complex' | 'plip';
  sdfData?: string | null;
  pdbData?: string | null;
  chiralCenters?: ChiralCenter[];
  coordinates?: CoordinateRow[];
  activeInteractionTypes?: string[];
  height?: number;
  title?: string;
}

export default function Viewer3D({
  mode,
  sdfData,
  pdbData,
  chiralCenters = [],
  coordinates = [],
  activeInteractionTypes,
  height = 460,
  title,
}: Viewer3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewerRef = useRef<any>(null);
  const [showHydrogens, setShowHydrogens] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [showSurface, setShowSurface] = useState(false);
  const [darkCanvas, setDarkCanvas] = useState(true);
  const [status, setStatus] = useState<'empty' | 'ready' | 'error'>('empty');

  const hasData = Boolean((mode === 'ligand' && sdfData) || (mode !== 'ligand' && pdbData));

  useEffect(() => {
    let cancelled = false;
    const el = containerRef.current;
    if (!el || !hasData) {
      setStatus('empty');
      return;
    }

    async function renderScene() {
      try {
        const $3Dmol = await import('3dmol');
        if (cancelled || !el) return;

        el.innerHTML = '';
        const viewer = $3Dmol.createViewer(el, {
          backgroundColor: darkCanvas ? '#0b1220' : '#f8fafc',
          antialias: true,
        });
        viewerRef.current = viewer;

        if (mode === 'ligand' && sdfData) {
          viewer.addModel(sdfData, 'sdf', { keepH: true });
          const baseSel = showHydrogens ? {} : { elem: 'H', invert: true };
          viewer.setStyle({}, {});
          viewer.setStyle(baseSel, {
            stick: { radius: 0.16, colorscheme: 'cyanCarbon' },
            sphere: { scale: 0.24, colorscheme: 'cyanCarbon' },
          });
          if (showHydrogens) {
            viewer.setStyle(
              { elem: 'H' },
              {
                stick: { radius: 0.1, color: '#e2e8f0' },
                sphere: { scale: 0.18, color: '#f1f5f9' },
              }
            );
          }
          // Highlight tetrahedral stereocentres (RDKit 0-based -> 3Dmol 1-based serial)
          for (const cc of chiralCenters) {
            const serial = cc.atom_idx + 1;
            viewer.addStyle(
              { serial },
              {
                sphere: { scale: 0.42, color: '#f59e0b', opacity: 0.55 },
              }
            );
            if (showLabels) {
              viewer.addLabel(`C* (${cc.label})`, {
                fontSize: 12,
                fontColor: '#fef3c7',
                backgroundColor: '#92400e',
                backgroundOpacity: 0.88,
                borderRadius: 6,
                inFront: true,
              }, { serial });
            }
          }
          viewer.zoomTo();
        } else if (pdbData) {
          viewer.addModel(pdbData, 'pdb', { keepH: true });

          // Receptor cartoon
          viewer.setStyle(
            { hetflag: false },
            {
              cartoon: {
                color: darkCanvas ? '#64748b' : '#94a3b8',
                opacity: 0.78,
                thickness: 0.35,
              },
            }
          );

          // Binding pocket residues within 5.0 A of ligand
          const pocketSel = { hetflag: false, byres: true, within: { distance: 5.0, sel: { hetflag: true } } };
          viewer.addStyle(pocketSel, {
            stick: {
              radius: 0.12,
              colorscheme: darkCanvas ? 'grayCarbon' : 'default',
              opacity: 0.9,
            },
          });

          // Ligand bold sticks
          const ligSel = showHydrogens ? { hetflag: true } : { hetflag: true, elem: 'H', invert: true };
          viewer.setStyle(
            { hetflag: true },
            {}
          );
          viewer.setStyle(ligSel, {
            stick: { radius: 0.22, colorscheme: 'cyanCarbon' },
            sphere: { scale: 0.22, colorscheme: 'cyanCarbon' },
          });

          if (showSurface) {
            viewer.addSurface(
              $3Dmol.SurfaceType.VDW,
              { opacity: 0.25, color: darkCanvas ? '#1e293b' : '#cbd5e1' },
              pocketSel
            );
          }

          // PLIP dashed 3D contact cylinders from exact interactions.coordinates.csv XYZ pairs
          if (mode === 'plip' && coordinates.length > 0) {
            const enabled = activeInteractionTypes ? new Set(activeInteractionTypes) : null;
            const labeledResidues = new Set<string>();

            for (const row of coordinates) {
              const itype = (row.interaction_type || '').toLowerCase();
              if (enabled && !enabled.has(itype)) continue;

              const lx = parseFloat(row.ligand_x);
              const ly = parseFloat(row.ligand_y);
              const lz = parseFloat(row.ligand_z);
              const px = parseFloat(row.protein_x);
              const py = parseFloat(row.protein_y);
              const pz = parseFloat(row.protein_z);
              if ([lx, ly, lz, px, py, pz].some(Number.isNaN)) continue;

              const styleMeta = PLIP_COLORS[itype] || { label: itype, color: '#38bdf8', hex: '#38bdf8' };
              const wx = row.water_x ? parseFloat(row.water_x) : NaN;
              const wy = row.water_y ? parseFloat(row.water_y) : NaN;
              const wz = row.water_z ? parseFloat(row.water_z) : NaN;

              if (itype === 'water_bridge' && ![wx, wy, wz].some(Number.isNaN)) {
                viewer.addCylinder({
                  start: { x: lx, y: ly, z: lz },
                  end: { x: wx, y: wy, z: wz },
                  radius: 0.065,
                  color: styleMeta.hex,
                  dashed: true,
                  dashLength: 0.25,
                  gapLength: 0.18,
                });
                viewer.addCylinder({
                  start: { x: wx, y: wy, z: wz },
                  end: { x: px, y: py, z: pz },
                  radius: 0.065,
                  color: styleMeta.hex,
                  dashed: true,
                  dashLength: 0.25,
                  gapLength: 0.18,
                });
                viewer.addSphere({ center: { x: wx, y: wy, z: wz }, radius: 0.28, color: '#22d3ee' });
              } else {
                viewer.addCylinder({
                  start: { x: lx, y: ly, z: lz },
                  end: { x: px, y: py, z: pz },
                  radius: 0.065,
                  color: styleMeta.hex,
                  dashed: true,
                  dashLength: 0.26,
                  gapLength: 0.18,
                });
              }

              const resKey = `${row.protein_chain}:${row.protein_resname}${row.protein_resnum}`;
              if (showLabels && !labeledResidues.has(resKey)) {
                labeledResidues.add(resKey);
                viewer.addLabel(resKey, {
                  position: { x: px, y: py, z: pz },
                  fontSize: 11,
                  fontColor: '#f8fafc',
                  backgroundColor: '#0f172a',
                  backgroundOpacity: 0.78,
                  borderColor: styleMeta.hex,
                  borderThickness: 1,
                  inFront: true,
                });
              }
            }
          } else if (showLabels) {
            viewer.addResLabels(pocketSel, {
              fontSize: 10,
              fontColor: darkCanvas ? '#e2e8f0' : '#0f172a',
              backgroundOpacity: 0.55,
              backgroundColor: darkCanvas ? '#0f172a' : '#ffffff',
            });
          }

          viewer.zoomTo({ hetflag: true }, 350);
          viewer.zoom(0.85, 350);
        }

        viewer.render();
        setStatus('ready');
      } catch (e) {
        console.error('3Dmol render failed:', e);
        if (!cancelled) setStatus('error');
      }
    }

    void renderScene();

    const ro = new ResizeObserver(() => {
      try {
        viewerRef.current?.resize();
        viewerRef.current?.render();
      } catch {
        // ignore during teardown
      }
    });
    ro.observe(el);

    return () => {
      cancelled = true;
      ro.disconnect();
      try {
        viewerRef.current?.clear();
      } catch {
        // ignore
      }
      viewerRef.current = null;
      el.innerHTML = '';
    };
  }, [mode, sdfData, pdbData, chiralCenters, coordinates, activeInteractionTypes, showHydrogens, showLabels, showSurface, darkCanvas, hasData]);

  const handleReset = () => {
    if (!viewerRef.current) return;
    if (mode === 'ligand') viewerRef.current.zoomTo();
    else {
      viewerRef.current.zoomTo({ hetflag: true }, 250);
      viewerRef.current.zoom(0.85, 250);
    }
    viewerRef.current.render();
  };

  const handleScreenshot = () => {
    if (!viewerRef.current) return;
    const uri = viewerRef.current.pngURI();
    const a = document.createElement('a');
    a.href = uri;
    a.download = `dock2md_${mode}_view.png`;
    a.click();
  };

  return (
    <div className="d2m-card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 px-3.5 py-2 dark:border-slate-700/60">
        <div className="flex items-center gap-2 text-xs font-semibold">
          <Eye className="h-4 w-4 text-teal-600 dark:text-teal-400" />
          <span>{title || 'Interactive 3Dmol.js Structure Viewer'}</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowHydrogens((v) => !v)}
            className={`rounded-md border px-2 py-1 text-[11px] font-medium transition ${
              showHydrogens
                ? 'border-teal-500/50 bg-teal-500/15 text-teal-800 dark:text-teal-200'
                : 'border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-400'
            }`}
          >
            Explicit H
          </button>
          <button
            type="button"
            onClick={() => setShowLabels((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition ${
              showLabels
                ? 'border-teal-500/50 bg-teal-500/15 text-teal-800 dark:text-teal-200'
                : 'border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-400'
            }`}
          >
            <Tag className="h-3 w-3" /> Labels
          </button>
          {mode !== 'ligand' && (
            <button
              type="button"
              onClick={() => setShowSurface((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition ${
                showSurface
                  ? 'border-teal-500/50 bg-teal-500/15 text-teal-800 dark:text-teal-200'
                  : 'border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-400'
              }`}
            >
              <Layers className="h-3 w-3" /> Pocket Surface
            </button>
          )}
          <button
            type="button"
            onClick={() => setDarkCanvas((v) => !v)}
            title="Toggle dark/light 3D canvas"
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <SunMoon className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={handleReset}
            title="Reset camera"
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <RotateCcw className="h-3 w-3" />
          </button>
          {status === 'ready' && (
            <button
              type="button"
              onClick={handleScreenshot}
              title="Download PNG snapshot"
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Camera className="h-3 w-3" /> PNG
            </button>
          )}
        </div>
      </div>

      <div className="relative w-full" style={{ height: `${height}px` }}>
        <div ref={containerRef} className="h-full w-full" />
        {!hasData && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/90 p-6 text-center text-slate-300">
            <p className="text-sm font-medium">Select a sample preset or upload files and click Run</p>
            <p className="mt-1 text-xs text-slate-400">
              Drag to rotate · Scroll to zoom · Right-drag to pan
            </p>
          </div>
        )}
        {status === 'error' && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-950/95 p-6 text-center text-sm text-rose-300">
            WebGL 3Dmol.js viewer could not initialize in this browser context.
          </div>
        )}
      </div>
    </div>
  );
}
