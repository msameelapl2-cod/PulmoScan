import React, { useMemo, useState } from 'react';
import { Columns2, Layers, TrendingUp, AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import type { ReferenceCase, ScanHistoryRecord } from '../types/pulmo';

interface ProgressionViewProps {
  historyRecords: ScanHistoryRecord[];
  referenceCases: ReferenceCase[];
}

interface TimepointOption {
  id: string;
  label: string;
  subtitle: string;
  imageUrl: string;
  dateLabel: string;
  estimatedDiameterMm: number;
  lungRads: string;
}

function parseDiameterEstimate(raw: string): number {
  const nums = raw.match(/\d+(\.\d+)?/g);
  if (!nums || nums.length === 0) return 10;
  if (nums.length >= 2) {
    return Number(((Number(nums[0]) + Number(nums[1])) / 2).toFixed(1));
  }
  return Number(nums[0]);
}

function calculateSphereVolume(diameterMm: number): number {
  return (Math.PI / 6) * Math.pow(Math.max(0.1, diameterMm), 3);
}

export function ProgressionView({ historyRecords, referenceCases }: ProgressionViewProps) {
  const options: TimepointOption[] = useMemo(() => {
    const fromHistory: TimepointOption[] = historyRecords.map((rec) => {
      const firstSize = rec.analysis.findings?.[0]?.sizeEstimateMm || '10 mm';
      return {
        id: `hist-${rec.id}`,
        label: rec.label,
        subtitle: `Saved Scan · Lung-RADS ${rec.analysis.lungRadsCategory}`,
        imageUrl: rec.thumbnailUrl,
        dateLabel: new Date(rec.analyzedAt).toLocaleDateString(undefined, {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        }),
        estimatedDiameterMm: parseDiameterEstimate(firstSize),
        lungRads: rec.analysis.lungRadsCategory,
      };
    });

    const fromBank: TimepointOption[] = referenceCases
      .filter((c) => c.sizeMm !== '0 mm')
      .map((c) => ({
        id: `ref-${c.id}`,
        label: `${c.code} — ${c.title}`,
        subtitle: `Reference · Lung-RADS ${c.lungRads}`,
        imageUrl: c.imageUrl,
        dateLabel: c.modality,
        estimatedDiameterMm: parseDiameterEstimate(c.sizeMm),
        lungRads: c.lungRads,
      }));

    return [...fromHistory, ...fromBank];
  }, [historyRecords, referenceCases]);

  const defaultPrior = options.find((o) => o.id === 'ref-ref-003')?.id || options[0]?.id || '';
  const defaultCurrent = options.find((o) => o.id === 'ref-ref-004')?.id || options[1]?.id || options[0]?.id || '';

  const [priorId, setPriorId] = useState(defaultPrior);
  const [currentId, setCurrentId] = useState(defaultCurrent);
  const [viewMode, setViewMode] = useState<'side-by-side' | 'overlay'>('side-by-side');
  const [blendPercent, setBlendPercent] = useState(50);

  const [intervalDays, setIntervalDays] = useState(180);
  const [priorDiameter, setPriorDiameter] = useState<number>(
    options.find((o) => o.id === defaultPrior)?.estimatedDiameterMm || 11.5
  );
  const [currentDiameter, setCurrentDiameter] = useState<number>(
    options.find((o) => o.id === defaultCurrent)?.estimatedDiameterMm || 16.0
  );

  const priorScan = options.find((o) => o.id === priorId) || options[0];
  const currentScan = options.find((o) => o.id === currentId) || options[1] || options[0];

  const handleSelectPrior = (id: string) => {
    setPriorId(id);
    const found = options.find((o) => o.id === id);
    if (found) setPriorDiameter(found.estimatedDiameterMm);
  };

  const handleSelectCurrent = (id: string) => {
    setCurrentId(id);
    const found = options.find((o) => o.id === id);
    if (found) setCurrentDiameter(found.estimatedDiameterMm);
  };

  // Volume & VDT calculations
  const v1 = calculateSphereVolume(priorDiameter);
  const v2 = calculateSphereVolume(currentDiameter);
  const deltaV = v2 - v1;
  const pctChange = v1 > 0 ? (deltaV / v1) * 100 : 0;
  const pctDiameterChange = priorDiameter > 0 ? ((currentDiameter - priorDiameter) / priorDiameter) * 100 : 0;

  let vdtDays: number | null = null;
  if (v2 > v1 && intervalDays > 0) {
    vdtDays = (intervalDays * Math.log(2)) / Math.log(v2 / v1);
  }

  let growthAssessment: {
    label: string;
    detail: string;
    color: string;
    bg: string;
    border: string;
    icon: 'ok' | 'warn' | 'alert';
  };

  if (v2 <= v1) {
    growthAssessment = {
      label: 'Stable or Shrinking',
      detail: 'No volumetric progression detected across the selected interval.',
      color: 'text-emerald-700',
      bg: 'bg-emerald-50/70',
      border: 'border-emerald-200',
      icon: 'ok',
    };
  } else if (vdtDays !== null && vdtDays < 400) {
    growthAssessment = {
      label: 'Rapid Growth (< 400d VDT)',
      detail: 'Volume doubling time falls in the high-suspicion range warranting prompt diagnostic workup or PET/CT.',
      color: 'text-rose-800',
      bg: 'bg-rose-50/70',
      border: 'border-rose-200',
      icon: 'alert',
    };
  } else if (vdtDays !== null && vdtDays <= 600) {
    growthAssessment = {
      label: 'Indeterminate Growth (400–600d VDT)',
      detail: 'Moderate volumetric expansion consistent with close short-interval LDCT surveillance.',
      color: 'text-amber-800',
      bg: 'bg-amber-50/70',
      border: 'border-amber-200',
      icon: 'warn',
    };
  } else {
    growthAssessment = {
      label: 'Indolent Growth (> 600d VDT)',
      detail: 'Slow interval change generally associated with benign or indolent subsolid lesions.',
      color: 'text-emerald-700',
      bg: 'bg-emerald-50/70',
      border: 'border-emerald-200',
      icon: 'ok',
    };
  }

  // SVG chart coordinates for Longitudinal Volume Trajectory
  const chartMaxV = Math.max(v1 * 2.2, v2 * 1.25, 100);
  const svgW = 460;
  const svgH = 190;
  const padL = 52;
  const padR = 24;
  const padT = 18;
  const padB = 34;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const x0 = padL;
  const x1 = padL + plotW;
  const yOf = (val: number) => padT + plotH - Math.min(1, Math.max(0, val / chartMaxV)) * plotH;

  // Reference 400-day exponential doubling curve from V1
  const refV2At400 = v1 * Math.pow(2, Math.max(1, intervalDays) / 400);
  const refPoints = Array.from({ length: 16 }, (_, i) => {
    const t = i / 15;
    const x = x0 + t * plotW;
    const vol = v1 * Math.pow(2, (t * Math.max(1, intervalDays)) / 400);
    return `${x.toFixed(1)},${yOf(vol).toFixed(1)}`;
  }).join(' ');

  const actualPoints = Array.from({ length: 16 }, (_, i) => {
    const t = i / 15;
    const x = x0 + t * plotW;
    const ratio = v1 > 0 ? v2 / v1 : 1;
    const vol = v1 * Math.pow(Math.max(0.05, ratio), t);
    return `${x.toFixed(1)},${yOf(vol).toFixed(1)}`;
  }).join(' ');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Longitudinal Progression Tracking
          </h1>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">
            Align prior and current scans to inspect subtle morphological progression, calculate spherical nodule volume change, and estimate Volume Doubling Time (VDT).
          </p>
        </div>

        <div className="inline-flex items-center rounded-md border border-slate-200 bg-slate-100 p-0.5">
          <button
            type="button"
            onClick={() => setViewMode('side-by-side')}
            className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              viewMode === 'side-by-side'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Columns2 className="h-3.5 w-3.5" />
            Side-by-Side
          </button>
          <button
            type="button"
            onClick={() => setViewMode('overlay')}
            className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              viewMode === 'overlay'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            Flicker / Blend
          </button>
        </div>
      </div>

      {/* Scan Selectors & Measurements */}
      <div className="grid grid-cols-1 gap-4 rounded-lg border border-slate-200 bg-white p-5 md:grid-cols-12">
        <div className="md:col-span-4 space-y-2">
          <label className="block text-xs font-semibold text-slate-700">
            Baseline (Prior Scan)
          </label>
          <select
            value={priorId}
            onChange={(e) => handleSelectPrior(e.target.value)}
            className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
          >
            {options.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label} ({opt.dateLabel})
              </option>
            ))}
          </select>
          <label className="flex items-center justify-between gap-2 text-xs text-slate-600">
            <span>Prior diameter (mm)</span>
            <input
              type="number"
              min={1}
              max={120}
              step={0.5}
              value={priorDiameter}
              onChange={(e) => setPriorDiameter(Math.max(1, Number(e.target.value) || 1))}
              className="w-24 rounded border border-slate-300 px-2 py-1 text-right font-mono text-xs text-slate-900 tabular-nums"
            />
          </label>
        </div>

        <div className="md:col-span-4 space-y-2">
          <label className="block text-xs font-semibold text-slate-700">
            Follow-Up (Current Scan)
          </label>
          <select
            value={currentId}
            onChange={(e) => handleSelectCurrent(e.target.value)}
            className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
          >
            {options.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label} ({opt.dateLabel})
              </option>
            ))}
          </select>
          <label className="flex items-center justify-between gap-2 text-xs text-slate-600">
            <span>Current diameter (mm)</span>
            <input
              type="number"
              min={1}
              max={120}
              step={0.5}
              value={currentDiameter}
              onChange={(e) => setCurrentDiameter(Math.max(1, Number(e.target.value) || 1))}
              className="w-24 rounded border border-slate-300 px-2 py-1 text-right font-mono text-xs text-slate-900 tabular-nums"
            />
          </label>
        </div>

        <div className="md:col-span-4 flex flex-col justify-between space-y-2 border-t md:border-t-0 md:border-l border-slate-100 pt-3 md:pt-0 md:pl-5">
          <label className="block text-xs font-semibold text-slate-700">
            Scan Interval (Days Elapsed)
          </label>
          <div className="flex items-center gap-3">
            <input
              type="number"
              min={7}
              max={3650}
              value={intervalDays}
              onChange={(e) => setIntervalDays(Math.max(7, Number(e.target.value) || 7))}
              className="w-28 rounded-md border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-sky-600 focus:outline-none"
            />
            <div className="flex flex-wrap gap-1">
              {[90, 180, 365].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setIntervalDays(preset)}
                  className={`rounded px-2 py-1 text-[11px] font-mono tabular-nums transition-colors ${
                    intervalDays === preset
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {preset}d
                </button>
              ))}
            </div>
          </div>
          <p className="text-[11px] text-slate-500">
            Spherical volume formula: V = (π/6) · d³
          </p>
        </div>
      </div>

      {/* Aligned Image Comparison Stage */}
      {priorScan && currentScan && (
        <div className="overflow-hidden rounded-lg border border-slate-800 bg-[#0A0F14]">
          {viewMode === 'side-by-side' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-800">
              <div className="relative flex aspect-square max-h-[420px] items-center justify-center bg-[#06090D]">
                <img
                  src={priorScan.imageUrl}
                  alt={`Baseline: ${priorScan.label}`}
                  referrerPolicy="no-referrer"
                  className="max-h-[420px] w-auto max-w-full object-contain"
                />
                <div className="absolute bottom-3 left-3 rounded bg-[#0A0F14]/90 px-2.5 py-1 border border-slate-700/80 font-mono text-[11px] text-slate-200">
                  Prior · {priorDiameter.toFixed(1)} mm · {Math.round(v1)} mm³
                </div>
              </div>
              <div className="relative flex aspect-square max-h-[420px] items-center justify-center bg-[#06090D]">
                <img
                  src={currentScan.imageUrl}
                  alt={`Current: ${currentScan.label}`}
                  referrerPolicy="no-referrer"
                  className="max-h-[420px] w-auto max-w-full object-contain"
                />
                <div className="absolute bottom-3 left-3 rounded bg-[#0A0F14]/90 px-2.5 py-1 border border-slate-700/80 font-mono text-[11px] text-sky-300">
                  Current · {currentDiameter.toFixed(1)} mm · {Math.round(v2)} mm³
                </div>
              </div>
            </div>
          ) : (
            <div>
              <div className="relative mx-auto flex aspect-square max-h-[460px] w-full items-center justify-center bg-[#06090D] overflow-hidden">
                <img
                  src={priorScan.imageUrl}
                  alt={`Baseline overlay: ${priorScan.label}`}
                  referrerPolicy="no-referrer"
                  className="max-h-[460px] w-auto max-w-full object-contain"
                />
                <img
                  src={currentScan.imageUrl}
                  alt={`Current overlay: ${currentScan.label}`}
                  referrerPolicy="no-referrer"
                  style={{ opacity: blendPercent / 100 }}
                  className="absolute inset-0 m-auto max-h-[460px] w-auto max-w-full object-contain transition-opacity duration-75"
                />
              </div>
              <div className="flex items-center justify-between gap-4 border-t border-slate-800 bg-[#0F1720] px-4 py-3 text-xs text-slate-300">
                <span className="font-mono text-[11px] text-slate-400">Prior (0%)</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={blendPercent}
                  onChange={(e) => setBlendPercent(Number(e.target.value))}
                  className="clinical-slider max-w-md"
                  aria-label="Blend prior and current scan"
                />
                <span className="font-mono text-[11px] text-sky-300 tabular-nums">
                  Current ({blendPercent}%)
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Volumetric Growth Metrics & Curve */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5 space-y-4">
          <div className={`rounded-lg border ${growthAssessment.border} ${growthAssessment.bg} p-4`}>
            <div className="flex items-center gap-2">
              {growthAssessment.icon === 'ok' && (
                <CheckCircle2 className={`h-5 w-5 shrink-0 ${growthAssessment.color}`} />
              )}
              {growthAssessment.icon === 'warn' && (
                <Info className={`h-5 w-5 shrink-0 ${growthAssessment.color}`} />
              )}
              {growthAssessment.icon === 'alert' && (
                <AlertTriangle className={`h-5 w-5 shrink-0 ${growthAssessment.color}`} />
              )}
              <h2 className={`text-base font-semibold ${growthAssessment.color}`}>
                {growthAssessment.label}
              </h2>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-700">
              {growthAssessment.detail}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4 rounded-lg border border-slate-200 bg-white p-5">
            <div>
              <div className="text-[11px] text-slate-500">Volume Doubling Time</div>
              <div className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {vdtDays !== null ? `${Math.round(vdtDays)} d` : '—'}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Volume Change</div>
              <div className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {pctChange >= 0 ? `+${pctChange.toFixed(0)}%` : `${pctChange.toFixed(0)}%`}
              </div>
            </div>
            <div className="border-t border-slate-100 pt-3">
              <div className="text-[11px] text-slate-500">Diameter Change</div>
              <div className="mt-0.5 font-mono text-sm font-semibold text-slate-800 tabular-nums">
                {(currentDiameter - priorDiameter) >= 0 ? '+' : ''}
                {(currentDiameter - priorDiameter).toFixed(1)} mm ({pctDiameterChange >= 0 ? '+' : ''}
                {pctDiameterChange.toFixed(0)}%)
              </div>
            </div>
            <div className="border-t border-slate-100 pt-3">
              <div className="text-[11px] text-slate-500">Absolute Δ Volume</div>
              <div className="mt-0.5 font-mono text-sm font-semibold text-slate-800 tabular-nums">
                {deltaV >= 0 ? '+' : ''}
                {Math.round(deltaV)} mm³
              </div>
            </div>
          </div>
        </div>

        {/* SVG Volumetric Growth Curve */}
        <section className="lg:col-span-7 rounded-lg border border-slate-200 bg-white p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-slate-500" />
              <h3 className="text-sm font-semibold text-slate-900">
                Volumetric Growth Curve
              </h3>
            </div>
            <span className="text-[11px] text-slate-500 font-mono tabular-nums">
              0 to {intervalDays} days
            </span>
          </div>

          <svg
            viewBox={`0 0 ${svgW} ${svgH}`}
            className="w-full h-auto"
            role="img"
            aria-label="Longitudinal nodule volume growth curve compared to 400-day doubling threshold"
          >
            {/* Gridlines */}
            {[0, 0.25, 0.5, 0.75, 1].map((t) => {
              const y = padT + plotH * (1 - t);
              const val = Math.round(chartMaxV * t);
              return (
                <g key={t}>
                  <line
                    x1={padL}
                    y1={y}
                    x2={svgW - padR}
                    y2={y}
                    stroke="#E2E8F0"
                    strokeWidth={1}
                  />
                  <text
                    x={padL - 8}
                    y={y + 3}
                    textAnchor="end"
                    className="fill-[#64748B] font-mono text-[9px] tabular-nums"
                  >
                    {val}
                  </text>
                </g>
              );
            })}

            {/* 400-day reference doubling curve */}
            <polyline
              points={refPoints}
              fill="none"
              stroke="#D97706"
              strokeWidth={1.75}
              strokeDasharray="5 4"
            />

            {/* Measured exponential trajectory */}
            <polyline
              points={actualPoints}
              fill="none"
              stroke="#0284C7"
              strokeWidth={2.5}
            />

            {/* Data point markers */}
            <circle cx={x0} cy={yOf(v1)} r={4.5} fill="#0284C7" stroke="#FFFFFF" strokeWidth={1.5} />
            <circle cx={x1} cy={yOf(v2)} r={5} fill="#0284C7" stroke="#FFFFFF" strokeWidth={1.5} />

            {/* Axis labels */}
            <text
              x={x0}
              y={svgH - 10}
              textAnchor="start"
              className="fill-[#475569] font-mono text-[10px]"
            >
              Day 0 ({Math.round(v1)} mm³)
            </text>
            <text
              x={x1}
              y={svgH - 10}
              textAnchor="end"
              className="fill-[#475569] font-mono text-[10px]"
            >
              Day {intervalDays} ({Math.round(v2)} mm³)
            </text>
          </svg>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-[11px] text-slate-600">
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-4 bg-[#0284C7]" aria-hidden="true" />
                Observed Trajectory
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0 w-4 border-t-2 border-dashed border-[#D97706]" aria-hidden="true" />
                400-day Doubling Threshold ({Math.round(refV2At400)} mm³)
              </span>
            </div>
            <span className="text-slate-500">Unit: mm³</span>
          </div>
        </section>
      </div>
    </div>
  );
}
