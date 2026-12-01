import React, { useEffect, useRef, useState } from 'react';
import { Camera, RotateCcw, SunMoon } from 'lucide-react';
import type { ChiralCenter, CoordinateRow } from '../lib/types';

/* Scientific interaction colours (exclusively for 3D viewer, legend, and PLIP chips) */
export const PLIP_COLORS: Record<string, { label: string; color: string; hex: string }> = {
  hydrogen_bond: { label: 'H-Bond', color: '#2F6FDE', hex: '#2F6FDE' },
  hydrophobic: { label: 'Hydrophobic', color: '#B47B19', hex: '#B47B19' },
  pi_stacking: { label: 'π-Stacking', color: '#2E8B57', hex: '#2E8B57' },
  pi_cation: { label: 'π-Cation', color: '#8250DF', hex: '#8250DF' },
  salt_bridge: { label: 'Salt Bridge', color: '#C84B31', hex: '#C84B31' },
  halogen_bond: { label: 'Halogen', color: '#008B8B', hex: '#008B8B' },
  water_bridge: { label: 'Water Bridge', color: '#3A9BDC', hex: '#3A9BDC' },
  metal_complex: { label: 'Metal', color: '#6366F1', hex: '#6366F1' },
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
          backgroundColor: darkCanvas ? '#0B0F14' : '#FBFAF7',
          antialias: true,
        });
        viewerRef.current = viewer;

        if (mode === 'ligand' && sdfData) {
          viewer.addModel(sdfData, 'sdf', { keepH: true });
          const baseSel = showHydrogens ? {} : { elem: 'H', invert: true };
          viewer.setStyle({}, {});
          viewer.setStyle(baseSel, {
            stick: { radius: 0.16, colorscheme: 'Jmol' },
            sphere: { scale: 0.24, colorscheme: 'Jmol' },
          });
          if (showHydrogens) {
            viewer.setStyle(
              { elem: 'H' },
              {
                stick: { radius: 0.09, color: darkCanvas ? '#CBD5E1' : '#64748B' },
                sphere: { scale: 0.17, color: darkCanvas ? '#E2E8F0' : '#94A3B8' },
              }
            );
          }
          for (const cc of chiralCenters) {
            const serial = cc.atom_idx + 1;
            viewer.addStyle(
              { serial },
              {
                sphere: { scale: 0.42, color: '#D97706', opacity: 0.52 },
              }
            );
            if (showLabels) {
              viewer.addLabel(
                `C* (${cc.label})`,
                {
                  fontSize: 12,
                  fontColor: '#FFFFFF',
                  backgroundColor: '#8A5A00',
                  backgroundOpacity: 0.9,
                  inFront: true,
                },
                { serial }
              );
            }
          }
          viewer.zoomTo();
        } else if (pdbData) {
          viewer.addModel(pdbData, 'pdb', { keepH: true });

          viewer.setStyle(
            { hetflag: false },
            {
              cartoon: {
                color: darkCanvas ? '#5B6675' : '#9AA3AF',
                opacity: 0.78,
                thickness: 0.34,
              },
            }
          );

          const pocketSel = { hetflag: false, byres: true, within: { distance: 5.0, sel: { hetflag: true } } };
          viewer.addStyle(pocketSel, {
            stick: {
              radius: 0.12,
              colorscheme: darkCanvas ? 'grayCarbon' : 'default',
              opacity: 0.9,
            },
          });

          const ligSel = showHydrogens ? { hetflag: true } : { hetflag: true, elem: 'H', invert: true };
          viewer.setStyle({ hetflag: true }, {});
          viewer.setStyle(ligSel, {
            stick: { radius: 0.22, colorscheme: darkCanvas ? 'cyanCarbon' : 'blueCarbon' },
            sphere: { scale: 0.22, colorscheme: darkCanvas ? 'cyanCarbon' : 'blueCarbon' },
          });

          if (showSurface) {
            viewer.addSurface(
              $3Dmol.SurfaceType.VDW,
              { opacity: 0.22, color: darkCanvas ? '#1F2937' : '#CBD5E1' },
              pocketSel
            );
          }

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

              const styleMeta = PLIP_COLORS[itype] || { label: itype, color: '#2F6FDE', hex: '#2F6FDE' };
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
                viewer.addSphere({ center: { x: wx, y: wy, z: wz }, radius: 0.26, color: '#3A9BDC' });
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
                  fontColor: darkCanvas ? '#E6E9EE' : '#14181F',
                  backgroundColor: darkCanvas ? '#0E1218' : '#FBFAF7',
                  backgroundOpacity: 0.86,
                  borderColor: styleMeta.hex,
                  borderThickness: 1,
                  inFront: true,
                });
              }
            }
          } else if (showLabels) {
            viewer.addResLabels(pocketSel, {
              fontSize: 10,
              fontColor: darkCanvas ? '#E6E9EE' : '#14181F',
              backgroundOpacity: 0.72,
              backgroundColor: darkCanvas ? '#0E1218' : '#FFFFFF',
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
  }, [
    mode,
    sdfData,
    pdbData,
    chiralCenters,
    coordinates,
    activeInteractionTypes,
    showHydrogens,
    showLabels,
    showSurface,
    darkCanvas,
    hasData,
  ]);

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

  const toggleBtnStyle = (active: boolean): React.CSSProperties =>
    active
      ? {
          backgroundColor: 'var(--accent-wash)',
          borderColor: 'var(--accent)',
          color: 'var(--accent)',
        }
      : {
          backgroundColor: 'var(--surface)',
          borderColor: 'var(--rule-strong)',
          color: 'var(--ink-2)',
        };

  return (
    <div className="d2m-panel overflow-hidden">
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-3.5 py-2"
        style={{ backgroundColor: 'var(--raised)', borderColor: 'var(--rule)' }}
      >
        <span className="text-[13px] font-semibold" style={{ color: 'var(--ink)' }}>
          {title || '3Dmol.js Structure Viewport'}
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowHydrogens((v) => !v)}
            className="rounded-[2px] border px-2 py-1 text-xs font-medium transition"
            style={toggleBtnStyle(showHydrogens)}
          >
            Explicit H
          </button>
          <button
            type="button"
            onClick={() => setShowLabels((v) => !v)}
            className="rounded-[2px] border px-2 py-1 text-xs font-medium transition"
            style={toggleBtnStyle(showLabels)}
          >
            Labels
          </button>
          {mode !== 'ligand' && (
            <button
              type="button"
              onClick={() => setShowSurface((v) => !v)}
              className="rounded-[2px] border px-2 py-1 text-xs font-medium transition"
              style={toggleBtnStyle(showSurface)}
            >
              Surface
            </button>
          )}
          <button
            type="button"
            onClick={() => setDarkCanvas((v) => !v)}
            title="Toggle dark/light 3D canvas"
            className="d2m-btn-secondary inline-flex items-center p-1.5"
          >
            <SunMoon className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleReset}
            title="Reset camera"
            className="d2m-btn-secondary inline-flex items-center p-1.5"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          {status === 'ready' && (
            <button
              type="button"
              onClick={handleScreenshot}
              title="Download PNG snapshot"
              className="d2m-btn-secondary inline-flex items-center gap-1 px-2 py-1 text-xs"
            >
              <Camera className="h-3.5 w-3.5" /> PNG
            </button>
          )}
        </div>
      </div>

      <div className="relative w-full" style={{ height: `${height}px`, backgroundColor: 'var(--surface)' }}>
        <div ref={containerRef} className="h-full w-full" />
        {!hasData && (
          <div
            className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center"
            style={{ backgroundColor: 'var(--surface)', color: 'var(--ink-2)' }}
          >
            <p className="m-0 text-sm font-medium" style={{ color: 'var(--ink)' }}>
              Run a preset or upload files to render the 3D structure
            </p>
            <p className="d2m-mono mt-1.5 mb-0 text-xs" style={{ color: 'var(--ink-3)' }}>
              Drag to rotate · Scroll to zoom · Right-drag to pan
            </p>
          </div>
        )}
        {status === 'error' && (
          <div
            className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm"
            style={{ backgroundColor: 'var(--surface)', color: 'var(--refused)' }}
          >
            WebGL 3Dmol.js viewer could not initialize in this browser context.
          </div>
        )}
      </div>
    </div>
  );
}
