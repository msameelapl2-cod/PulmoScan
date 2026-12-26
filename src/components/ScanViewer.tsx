import React, { useRef, useState } from 'react';
import {
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Contrast,
  Columns2,
  ScanSearch,
  Crosshair,
  Flame,
  ImageOff,
} from 'lucide-react';
import type { HeatmapPalette, ReferenceCase, ScanFinding } from '../types/pulmo';

interface ScanViewerProps {
  imageUrl: string;
  imageLabel: string;
  modalityLabel?: string;
  findings: ScanFinding[];
  selectedFindingId: string | null;
  onSelectFinding: (id: string | null) => void;
  compareCase?: ReferenceCase | null;
  showCompareToggle?: boolean;
  isScanning?: boolean;
  preprocessingLabel?: string;
  onHuPresetChange?: (preset: 'lung' | 'mediastinal' | 'bone' | 'contrast') => void;
  hasRawDicomHu?: boolean;
}

type WindowPreset = 'lung' | 'mediastinal' | 'bone' | 'contrast';

const WINDOW_PRESETS: Record<
  WindowPreset,
  { label: string; huText: string; brightness: number; contrast: number }
> = {
  lung: { label: 'Lung', huText: 'W:1500 L:-600', brightness: 100, contrast: 100 },
  mediastinal: { label: 'Mediastinum', huText: 'W:350 L:40', brightness: 86, contrast: 142 },
  bone: { label: 'Bone', huText: 'W:2000 L:400', brightness: 112, contrast: 122 },
  contrast: { label: 'High Contrast', huText: 'Enhanced', brightness: 105, contrast: 168 },
};

const PALETTE_STOPS: Record<HeatmapPalette, { inner: string; mid: string; outer: string }> = {
  thermal: {
    inner: 'rgba(239, 68, 68, 0.9)',
    mid: 'rgba(251, 191, 36, 0.62)',
    outer: 'rgba(251, 146, 60, 0)',
  },
  'cyan-amber': {
    inner: 'rgba(245, 158, 11, 0.9)',
    mid: 'rgba(6, 182, 212, 0.56)',
    outer: 'rgba(14, 165, 233, 0)',
  },
  viridis: {
    inner: 'rgba(250, 204, 21, 0.9)',
    mid: 'rgba(20, 184, 166, 0.58)',
    outer: 'rgba(67, 56, 202, 0)',
  },
};

function getSuspicionColors(level: string): { stroke: string; bg: string; label: string } {
  const norm = level.toLowerCase();
  if (norm === 'high') {
    return { stroke: '#F87171', bg: 'rgba(248, 113, 113, 0.14)', label: 'text-[#FCA5A5]' };
  }
  if (norm === 'moderate') {
    return { stroke: '#FBBF24', bg: 'rgba(251, 191, 36, 0.14)', label: 'text-[#FDE68A]' };
  }
  return { stroke: '#38BDF8', bg: 'rgba(56, 189, 248, 0.12)', label: 'text-[#7DD3FC]' };
}

function getIntensityWeight(level: string): number {
  const norm = level.toLowerCase();
  if (norm === 'high') return 1.0;
  if (norm === 'moderate') return 0.78;
  return 0.55;
}

export function ScanViewer({
  imageUrl,
  imageLabel,
  modalityLabel,
  findings,
  selectedFindingId,
  onSelectFinding,
  compareCase,
  showCompareToggle = false,
  isScanning = false,
  preprocessingLabel,
  onHuPresetChange,
  hasRawDicomHu = false,
}: ScanViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef({ x: 0, y: 0, panX: 0, panY: 0 });

  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [inverted, setInverted] = useState(false);
  const [activePreset, setActivePreset] = useState<WindowPreset>('lung');

  const [showOverlays, setShowOverlays] = useState(true);
  const [showHeatmap, setShowHeatmap] = useState(true);
  const [heatmapOpacity, setHeatmapOpacity] = useState(55);
  const [heatmapPalette, setHeatmapPalette] = useState<HeatmapPalette>('thermal');
  const [showCrosshair, setShowCrosshair] = useState(false);
  const [compareMode, setCompareMode] = useState(false);
  const [cursorCoords, setCursorCoords] = useState<{ x: number; y: number } | null>(null);
  const [imgError, setImgError] = useState(false);
  const [refImgError, setRefImgError] = useState(false);

  const activeFindings = findings.filter((f) => f.reviewStatus !== 'false_positive');

  const applyPreset = (preset: WindowPreset) => {
    setActivePreset(preset);
    if (hasRawDicomHu && onHuPresetChange) {
      onHuPresetChange(preset);
      setBrightness(100);
      setContrast(100);
    } else {
      setBrightness(WINDOW_PRESETS[preset].brightness);
      setContrast(WINDOW_PRESETS[preset].contrast);
    }
  };

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setBrightness(100);
    setContrast(100);
    setInverted(false);
    setActivePreset('lung');
    if (hasRawDicomHu && onHuPresetChange) {
      onHuPresetChange('lung');
    }
  };

  const handleWheel = (e: React.WheelEvent) => {
    if (e.ctrlKey || e.metaKey || zoom > 1 || e.deltaY < 0) {
      e.preventDefault();
      const delta = e.deltaY > 0 ? -0.2 : 0.2;
      setZoom((prev) => {
        const next = Math.max(1, Math.min(4, Number((prev + delta).toFixed(2))));
        if (next === 1) setPan({ x: 0, y: 0 });
        return next;
      });
    }
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (zoom <= 1) return;
    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      panX: pan.x,
      panY: pan.y,
    };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (rect) {
      const rx = ((e.clientX - rect.left) / rect.width) * 1000;
      const ry = ((e.clientY - rect.top) / rect.height) * 1000;
      setCursorCoords({
        x: Math.max(0, Math.min(1000, Math.round(rx))),
        y: Math.max(0, Math.min(1000, Math.round(ry))),
      });
    }

    if (!isDragging || zoom <= 1) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    setPan({
      x: dragStartRef.current.panX + dx,
      y: dragStartRef.current.panY + dy,
    });
  };

  const handlePointerUp = () => {
    setIsDragging(false);
  };

  const filterStyle = {
    filter: `brightness(${brightness}%) contrast(${contrast}%) ${inverted ? 'invert(1)' : ''}`,
  };

  const isSplit = compareMode && Boolean(compareCase);
  const palette = PALETTE_STOPS[heatmapPalette];

  return (
    <div className="flex flex-col overflow-hidden rounded-lg border border-slate-800 bg-[#0A0F14]">
      {/* Viewer Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-[#0F1720] px-3 py-2 text-xs text-slate-300">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-mono text-[11px] text-slate-200 truncate max-w-[180px]">
            {imageLabel}
          </span>
          {modalityLabel && (
            <>
              <span className="text-slate-600" aria-hidden="true">·</span>
              <span className="font-mono text-[11px] text-slate-400 whitespace-nowrap shrink-0 truncate max-w-[180px]">
                {modalityLabel}
              </span>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(1, Number((z - 0.5).toFixed(1))))}
            title="Zoom out"
            className="inline-flex h-8 w-8 items-center justify-center rounded text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
            aria-label="Zoom out"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="min-w-[38px] text-center font-mono text-[11px] text-slate-300 tabular-nums">
            {zoom.toFixed(1)}×
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(4, Number((z + 0.5).toFixed(1))))}
            title="Zoom in"
            className="inline-flex h-8 w-8 items-center justify-center rounded text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
            aria-label="Zoom in"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>

          <span className="mx-1 h-4 w-px bg-slate-700" aria-hidden="true" />

          <button
            type="button"
            onClick={() => setInverted((v) => !v)}
            className={`inline-flex h-8 items-center gap-1.5 rounded px-2 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
              inverted
                ? 'bg-sky-600/25 text-sky-300 border border-sky-500/40'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
            title="Invert grayscale"
          >
            <Contrast className="h-3.5 w-3.5" />
            Invert
          </button>

          <button
            type="button"
            onClick={() => setShowHeatmap((v) => !v)}
            className={`inline-flex h-8 items-center gap-1.5 rounded px-2 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
              showHeatmap
                ? 'bg-rose-600/25 text-rose-300 border border-rose-500/40'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
            title="Toggle explainable attention heatmap"
          >
            <Flame className="h-3.5 w-3.5" />
            Heatmap
          </button>

          <button
            type="button"
            onClick={() => setShowOverlays((v) => !v)}
            className={`inline-flex h-8 items-center gap-1.5 rounded px-2 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
              showOverlays
                ? 'bg-sky-600/25 text-sky-300 border border-sky-500/40'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
            title="Toggle ROI bounding boxes"
          >
            <ScanSearch className="h-3.5 w-3.5" />
            Boxes
          </button>

          <button
            type="button"
            onClick={() => setShowCrosshair((v) => !v)}
            className={`inline-flex h-8 items-center gap-1.5 rounded px-2 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
              showCrosshair
                ? 'bg-sky-600/25 text-sky-300 border border-sky-500/40'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
            title="Toggle crosshair probe"
          >
            <Crosshair className="h-3.5 w-3.5" />
            Probe
          </button>

          {showCompareToggle && compareCase && (
            <button
              type="button"
              onClick={() => setCompareMode((v) => !v)}
              className={`inline-flex h-8 items-center gap-1.5 rounded px-2 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                compareMode
                  ? 'bg-amber-600/25 text-amber-300 border border-amber-500/40'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
              title="Compare side-by-side with matched reference case"
            >
              <Columns2 className="h-3.5 w-3.5" />
              Compare
            </button>
          )}

          <button
            type="button"
            onClick={resetView}
            title="Reset viewport"
            className="inline-flex h-8 w-8 items-center justify-center rounded text-slate-400 hover:bg-slate-800 hover:text-white transition-colors"
            aria-label="Reset view"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Main Radiology Stage */}
      <div
        className={`grid ${
          isSplit
            ? 'grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-800'
            : 'grid-cols-1'
        }`}
      >
        {/* Active Uploaded Scan */}
        <div
          ref={containerRef}
          onWheel={handleWheel}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={() => {
            setIsDragging(false);
            setCursorCoords(null);
          }}
          className={`relative flex aspect-square max-h-[540px] w-full items-center justify-center overflow-hidden bg-[#06090D] select-none ${
            showCrosshair
              ? 'cursor-crosshair'
              : zoom > 1
              ? isDragging
                ? 'cursor-grabbing'
                : 'cursor-grab'
              : 'cursor-default'
          }`}
        >
          {/* Orientation markers (standard axial CT / PA X-ray convention) */}
          <span className="pointer-events-none absolute top-2.5 left-3 z-20 font-mono text-[10px] text-slate-500">
            R
          </span>
          <span className="pointer-events-none absolute top-2.5 right-3 z-20 font-mono text-[10px] text-slate-500">
            L
          </span>

          {/* HU / Pipeline corner readout */}
          <div className="pointer-events-none absolute top-2.5 left-1/2 -translate-x-1/2 z-20 rounded bg-[#0A0F14]/80 px-2 py-0.5 font-mono text-[10px] text-slate-400 border border-slate-800/80 whitespace-nowrap">
            {WINDOW_PRESETS[activePreset].huText}
            {preprocessingLabel ? ` · ${preprocessingLabel}` : ''}
          </div>

          {isSplit && (
            <span className="pointer-events-none absolute bottom-2.5 left-3 z-20 bg-[#0A0F14]/85 px-2 py-0.5 font-mono text-[10px] text-sky-300 border border-slate-700/80 rounded">
              Active Scan
            </span>
          )}

          {/* Heatmap Color Ramp Legend when active */}
          {showHeatmap && activeFindings.length > 0 && !isScanning && (
            <div className="pointer-events-none absolute bottom-2.5 right-3 z-20 flex items-center gap-2 rounded bg-[#0A0F14]/88 px-2 py-1 border border-slate-800/90 text-[9px] font-mono text-slate-400">
              <span>Low</span>
              <span
                className="h-1.5 w-14 rounded-sm"
                style={{
                  background:
                    heatmapPalette === 'thermal'
                      ? 'linear-gradient(90deg, rgba(251,146,60,0.25), rgba(251,191,36,0.8), rgba(239,68,68,1))'
                      : heatmapPalette === 'cyan-amber'
                      ? 'linear-gradient(90deg, rgba(14,165,233,0.25), rgba(6,182,212,0.8), rgba(245,158,11,1))'
                      : 'linear-gradient(90deg, rgba(67,56,202,0.35), rgba(20,184,166,0.8), rgba(250,204,21,1))',
                }}
              />
              <span>High</span>
            </div>
          )}

          {cursorCoords && showCrosshair && (
            <div className="pointer-events-none absolute bottom-2.5 left-3 z-20 bg-[#0A0F14]/90 px-2 py-0.5 font-mono text-[10px] text-slate-300 border border-slate-700/80 rounded tabular-nums">
              X {cursorCoords.x} · Y {cursorCoords.y}
            </div>
          )}

          {showCrosshair && cursorCoords && (
            <>
              <div
                className="pointer-events-none absolute inset-y-0 z-10 w-px bg-sky-400/40"
                style={{ left: `${cursorCoords.x / 10}%` }}
              />
              <div
                className="pointer-events-none absolute inset-x-0 z-10 h-px bg-sky-400/40"
                style={{ top: `${cursorCoords.y / 10}%` }}
              />
            </>
          )}

          {imgError ? (
            <div className="flex flex-col items-center justify-center gap-2 text-slate-500 p-8 text-center">
              <ImageOff className="h-8 w-8" />
              <p className="text-xs">Unable to render preview image.</p>
            </div>
          ) : (
            <div
              className="relative inline-block max-h-full max-w-full transition-transform duration-100 ease-out"
              style={{
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                transformOrigin: 'center center',
              }}
            >
              <img
                src={imageUrl}
                alt={`Lung scan: ${imageLabel}`}
                referrerPolicy="no-referrer"
                draggable={false}
                onError={() => setImgError(true)}
                style={filterStyle}
                className="block max-h-[540px] w-auto max-w-full object-contain"
              />

              {/* Explainable Saliency Heatmap Layer */}
              {showHeatmap && !isScanning && activeFindings.length > 0 && (
                <svg
                  viewBox="0 0 1000 1000"
                  preserveAspectRatio="none"
                  className="pointer-events-none absolute inset-0 h-full w-full mix-blend-screen"
                  style={{ opacity: heatmapOpacity / 100 }}
                  aria-hidden="true"
                >
                  <defs>
                    {activeFindings.map((finding) => {
                      const intensity = getIntensityWeight(finding.suspicionLevel);
                      return (
                        <radialGradient
                          key={`grad-${finding.id}`}
                          id={`heat-${finding.id}`}
                          cx="50%"
                          cy="50%"
                          r="50%"
                        >
                          <stop offset="0%" stopColor={palette.inner} stopOpacity={intensity} />
                          <stop offset="48%" stopColor={palette.mid} stopOpacity={intensity * 0.72} />
                          <stop offset="100%" stopColor={palette.outer} stopOpacity={0} />
                        </radialGradient>
                      );
                    })}
                  </defs>
                  {activeFindings.map((finding) => {
                    if (!Array.isArray(finding.box) || finding.box.length !== 4) return null;
                    const [ymin, xmin, ymax, xmax] = finding.box;
                    const cx = (xmin + xmax) / 2;
                    const cy = (ymin + ymax) / 2;
                    // Soft expanded receptive field for smooth Grad-CAM style halo
                    const rx = Math.max(48, (xmax - xmin) * 0.92);
                    const ry = Math.max(48, (ymax - ymin) * 0.92);
                    return (
                      <ellipse
                        key={`ell-${finding.id}`}
                        cx={cx}
                        cy={cy}
                        rx={rx}
                        ry={ry}
                        fill={`url(#heat-${finding.id})`}
                      />
                    );
                  })}
                </svg>
              )}

              {/* Scanning line animation overlay */}
              {isScanning && (
                <div className="pointer-events-none absolute inset-0 overflow-hidden bg-sky-950/15">
                  <div className="absolute inset-x-0 h-[2px] bg-sky-400 shadow-[0_0_16px_rgba(56,189,248,0.9)] animate-[scanline_2.1s_ease-in-out_infinite]" />
                </div>
              )}

              {/* ROI Bounding Box / Reticle Overlays */}
              {showOverlays &&
                !isScanning &&
                activeFindings.map((finding, idx) => {
                  if (!Array.isArray(finding.box) || finding.box.length !== 4) return null;
                  const [ymin, xmin, ymax, xmax] = finding.box;
                  const top = Math.max(0, Math.min(98, ymin / 10));
                  const left = Math.max(0, Math.min(98, xmin / 10));
                  const height = Math.max(2, Math.min(100 - top, (ymax - ymin) / 10));
                  const width = Math.max(2, Math.min(100 - left, (xmax - xmin) / 10));
                  const isSelected = selectedFindingId === finding.id;
                  const colors = getSuspicionColors(finding.suspicionLevel);

                  return (
                    <button
                      key={finding.id}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectFinding(isSelected ? null : finding.id);
                      }}
                      style={{
                        top: `${top}%`,
                        left: `${left}%`,
                        width: `${width}%`,
                        height: `${height}%`,
                        borderColor: colors.stroke,
                        backgroundColor: isSelected ? colors.bg : 'transparent',
                      }}
                      className={`absolute border transition-colors focus:outline-none ${
                        isSelected
                          ? 'border-2 z-20'
                          : 'border-[1.5px] border-dashed hover:bg-white/5 z-10'
                      }`}
                      aria-label={`Finding ${idx + 1}: ${finding.label}`}
                    >
                      <span
                        className={`pointer-events-none absolute -top-5 left-0 whitespace-nowrap rounded-sm bg-[#0A0F14]/92 px-1.5 py-0.5 font-mono text-[10px] font-medium border border-slate-700/80 ${colors.label}`}
                      >
                        {idx + 1}. {finding.label}
                        {finding.reviewStatus === 'confirmed' ? ' ✓' : ''}
                      </span>
                    </button>
                  );
                })}
            </div>
          )}
        </div>

        {/* Side-by-Side Reference Case Pane */}
        {isSplit && compareCase && (
          <div className="relative flex aspect-square max-h-[540px] w-full items-center justify-center overflow-hidden bg-[#06090D] select-none">
            <span className="pointer-events-none absolute top-2.5 left-3 z-20 font-mono text-[10px] text-slate-500">
              R
            </span>
            <span className="pointer-events-none absolute top-2.5 right-3 z-20 font-mono text-[10px] text-slate-500">
              L
            </span>
            <span className="pointer-events-none absolute bottom-2.5 left-3 z-20 bg-[#0A0F14]/85 px-2 py-0.5 font-mono text-[10px] text-amber-300 border border-slate-700/80 rounded">
              {compareCase.code} · {compareCase.pathologyOutcome} (Lung-RADS {compareCase.lungRads})
            </span>

            {refImgError ? (
              <div className="flex flex-col items-center justify-center gap-2 text-slate-500 p-8 text-center">
                <ImageOff className="h-8 w-8" />
                <p className="text-xs">Reference image unavailable.</p>
              </div>
            ) : (
              <div className="relative inline-block max-h-full max-w-full">
                <img
                  src={compareCase.imageUrl}
                  alt={`Reference case ${compareCase.code}: ${compareCase.title}`}
                  referrerPolicy="no-referrer"
                  draggable={false}
                  onError={() => setRefImgError(true)}
                  style={filterStyle}
                  className="block max-h-[540px] w-auto max-w-full object-contain"
                />
                {showOverlays && compareCase.sampleRoi && (
                  <div
                    style={{
                      top: `${compareCase.sampleRoi.box[0] / 10}%`,
                      left: `${compareCase.sampleRoi.box[1] / 10}%`,
                      width: `${(compareCase.sampleRoi.box[3] - compareCase.sampleRoi.box[1]) / 10}%`,
                      height: `${(compareCase.sampleRoi.box[2] - compareCase.sampleRoi.box[0]) / 10}%`,
                    }}
                    className="pointer-events-none absolute border-[1.5px] border-dashed border-amber-400"
                  >
                    <span className="absolute -top-5 left-0 whitespace-nowrap rounded-sm bg-[#0A0F14]/92 px-1.5 py-0.5 font-mono text-[10px] text-amber-300 border border-slate-700/80">
                      {compareCase.sampleRoi.label}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom HU Window / Heatmap Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2.5 border-t border-slate-800 bg-[#0F1720] px-3.5 py-2.5 text-[11px] text-slate-300">
        <div className="flex flex-wrap items-center gap-1">
          {(Object.keys(WINDOW_PRESETS) as WindowPreset[]).map((presetKey) => (
            <button
              key={presetKey}
              type="button"
              onClick={() => applyPreset(presetKey)}
              className={`rounded px-2.5 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                activePreset === presetKey
                  ? 'bg-slate-700 text-white'
                  : 'text-slate-400 hover:bg-slate-800/80 hover:text-slate-200'
              }`}
            >
              {WINDOW_PRESETS[presetKey].label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-4">
          {showHeatmap && activeFindings.length > 0 && (
            <label className="flex items-center gap-2 min-w-[140px]">
              <select
                value={heatmapPalette}
                onChange={(e) => setHeatmapPalette(e.target.value as HeatmapPalette)}
                className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[10px] text-slate-200 focus:outline-none"
                aria-label="Heatmap palette"
              >
                <option value="thermal">Thermal</option>
                <option value="cyan-amber">Cyan-Amber</option>
                <option value="viridis">Viridis</option>
              </select>
              <input
                type="range"
                min={15}
                max={95}
                value={heatmapOpacity}
                onChange={(e) => setHeatmapOpacity(Number(e.target.value))}
                className="clinical-slider w-16"
                aria-label="Heatmap opacity"
              />
            </label>
          )}

          <label className="flex items-center gap-2 min-w-[120px]">
            <span className="text-slate-400 whitespace-nowrap">Level</span>
            <input
              type="range"
              min={50}
              max={160}
              value={brightness}
              onChange={(e) => setBrightness(Number(e.target.value))}
              className="clinical-slider w-16"
              aria-label="Brightness level"
            />
          </label>

          <label className="flex items-center gap-2 min-w-[120px]">
            <span className="text-slate-400 whitespace-nowrap">Contrast</span>
            <input
              type="range"
              min={60}
              max={220}
              value={contrast}
              onChange={(e) => setContrast(Number(e.target.value))}
              className="clinical-slider w-16"
              aria-label="Contrast window"
            />
          </label>
        </div>
      </div>

      <style>{`
        @keyframes scanline {
          0% { top: 4%; opacity: 0.25; }
          15% { opacity: 0.95; }
          85% { opacity: 0.95; }
          100% { top: 96%; opacity: 0.25; }
        }
      `}</style>
    </div>
  );
}
