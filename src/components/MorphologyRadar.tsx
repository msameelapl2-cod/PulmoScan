import { useState } from 'react';
import type { MorphologyProfile } from '../types/pulmo';

interface MorphologyRadarProps {
  activeProfile: MorphologyProfile;
  activeLabel: string;
  referenceProfile?: MorphologyProfile;
  referenceLabel?: string;
  compact?: boolean;
}

const AXES: Array<{ key: keyof MorphologyProfile; label: string; short: string }> = [
  { key: 'spiculation', label: 'Spiculation', short: 'Spiculation' },
  { key: 'borderIrregularity', label: 'Border Irregularity', short: 'Irregularity' },
  { key: 'vascularConvergence', label: 'Vascular Convergence', short: 'Vascular' },
  { key: 'pleuralTagging', label: 'Pleural Tagging', short: 'Pleural Tag' },
  { key: 'groundGlass', label: 'Ground-Glass Opacity', short: 'GGO' },
  { key: 'calcification', label: 'Calcification', short: 'Calcification' },
];

export function MorphologyRadar({
  activeProfile,
  activeLabel,
  referenceProfile,
  referenceLabel,
  compact = false,
}: MorphologyRadarProps) {
  const [hoveredAxis, setHoveredAxis] = useState<number | null>(null);

  const size = compact ? 240 : 300;
  const cx = size / 2;
  const cy = size / 2;
  const radius = compact ? 74 : 94;
  const rings = [25, 50, 75, 100];

  const getPoint = (index: number, value: number) => {
    const angle = (Math.PI * 2 * index) / AXES.length - Math.PI / 2;
    const clamped = Math.max(0, Math.min(100, value || 0));
    const r = (clamped / 100) * radius;
    return {
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle),
    };
  };

  const getPolygonPoints = (profile: MorphologyProfile) =>
    AXES.map((axis, idx) => {
      const p = getPoint(idx, profile[axis.key]);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    }).join(' ');

  const hovered = hoveredAxis !== null ? AXES[hoveredAxis] : null;

  return (
    <div className="flex flex-col items-center">
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="w-full max-w-[300px] overflow-visible"
        role="img"
        aria-label={`Morphological profile comparing ${activeLabel}${referenceLabel ? ` against ${referenceLabel}` : ''}`}
      >
        {/* Concentric grid polygons */}
        {rings.map((level) => {
          const pts = AXES.map((_, idx) => {
            const p = getPoint(idx, level);
            return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
          }).join(' ');
          return (
            <polygon
              key={level}
              points={pts}
              fill="none"
              stroke="#E2E8F0"
              strokeWidth={1}
            />
          );
        })}

        {/* Radial axes */}
        {AXES.map((axis, idx) => {
          const outer = getPoint(idx, 100);
          return (
            <line
              key={axis.key}
              x1={cx}
              y1={cy}
              x2={outer.x}
              y2={outer.y}
              stroke={hoveredAxis === idx ? '#94A3B8' : '#E2E8F0'}
              strokeWidth={hoveredAxis === idx ? 1.5 : 1}
            />
          );
        })}

        {/* Reference comparison polygon */}
        {referenceProfile && (
          <polygon
            points={getPolygonPoints(referenceProfile)}
            fill="rgba(217, 119, 6, 0.12)"
            stroke="#D97706"
            strokeWidth={1.75}
            strokeDasharray="4 3"
          />
        )}

        {/* Active scan polygon */}
        <polygon
          points={getPolygonPoints(activeProfile)}
          fill="rgba(2, 132, 199, 0.18)"
          stroke="#0284C7"
          strokeWidth={2}
        />

        {/* Vertices */}
        {AXES.map((axis, idx) => {
          const pActive = getPoint(idx, activeProfile[axis.key]);
          const pRef = referenceProfile ? getPoint(idx, referenceProfile[axis.key]) : null;
          return (
            <g
              key={axis.key}
              onMouseEnter={() => setHoveredAxis(idx)}
              onMouseLeave={() => setHoveredAxis(null)}
              className="cursor-pointer"
            >
              {pRef && (
                <circle
                  cx={pRef.x}
                  cy={pRef.y}
                  r={hoveredAxis === idx ? 4 : 2.75}
                  fill="#D97706"
                />
              )}
              <circle
                cx={pActive.x}
                cy={pActive.y}
                r={hoveredAxis === idx ? 4.5 : 3.25}
                fill="#0284C7"
                stroke="#FFFFFF"
                strokeWidth={1.5}
              />
              {/* Expanded invisible hit target for easy hover */}
              <circle
                cx={getPoint(idx, 108).x}
                cy={getPoint(idx, 108).y}
                r={22}
                fill="transparent"
              />
            </g>
          );
        })}

        {/* Axis labels */}
        {AXES.map((axis, idx) => {
          const lp = getPoint(idx, compact ? 132 : 128);
          const anchor =
            lp.x < cx - 10 ? 'end' : lp.x > cx + 10 ? 'start' : 'middle';
          const dy = lp.y < cy - radius * 0.6 ? -2 : lp.y > cy + radius * 0.6 ? 10 : 4;
          return (
            <text
              key={axis.key}
              x={lp.x}
              y={lp.y + dy}
              textAnchor={anchor}
              onMouseEnter={() => setHoveredAxis(idx)}
              onMouseLeave={() => setHoveredAxis(null)}
              className="cursor-pointer select-none fill-[#475569] font-mono text-[10px] font-medium"
            >
              {axis.short}
            </text>
          );
        })}
      </svg>

      {/* Legend & hover readout */}
      <div className="mt-2 flex w-full items-center justify-between gap-3 border-t border-slate-100 pt-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-3 rounded-[1px] bg-[#0284C7]" aria-hidden="true" />
            <span className="truncate max-w-[120px]">{activeLabel}</span>
          </span>
          {referenceLabel && (
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-0 w-3 border-t-2 border-dashed border-[#D97706]"
                aria-hidden="true"
              />
              <span className="truncate max-w-[120px]">{referenceLabel}</span>
            </span>
          )}
        </div>
        {hovered && (
          <div className="font-mono text-[11px] text-slate-700 tabular-nums whitespace-nowrap shrink-0">
            {hovered.short}: {Math.round(activeProfile[hovered.key])}
            {referenceProfile ? ` / ${Math.round(referenceProfile[hovered.key])}` : ''}
          </div>
        )}
      </div>
    </div>
  );
}
