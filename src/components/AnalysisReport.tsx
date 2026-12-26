import { useState } from 'react';
import {
  Download,
  Printer,
  AlertTriangle,
  CheckCircle2,
  Info,
  ArrowUpRight,
  Check,
  X,
  Database,
} from 'lucide-react';
import type {
  LungRadsCategory,
  PathologyOutcome,
  ReferenceCase,
  ScanAnalysis,
  ScanFinding,
} from '../types/pulmo';
import { MorphologyRadar } from './MorphologyRadar';

interface AnalysisReportProps {
  analysis: ScanAnalysis;
  referenceCases: ReferenceCase[];
  selectedFindingId: string | null;
  onSelectFinding: (id: string | null) => void;
  selectedCompareId: string | null;
  onSelectCompareId: (id: string) => void;
  imageLabel: string;
  analyzedAt: string;
  onInspectCase: (refCase: ReferenceCase) => void;
  onUpdateFindingReview: (
    findingId: string,
    status: ScanFinding['reviewStatus'],
    note?: string
  ) => void;
  onPromoteToDataBank: (opts: {
    lungRads: LungRadsCategory;
    pathologyOutcome: PathologyOutcome;
    note: string;
  }) => void;
}

function getRiskPresentation(tier: string): {
  textClass: string;
  surfaceClass: string;
  borderClass: string;
  icon: 'ok' | 'warn' | 'alert';
} {
  if (tier === 'Low Risk') {
    return {
      textClass: 'text-emerald-700',
      surfaceClass: 'bg-emerald-50/70',
      borderClass: 'border-emerald-200',
      icon: 'ok',
    };
  }
  if (tier === 'Indeterminate') {
    return {
      textClass: 'text-amber-800',
      surfaceClass: 'bg-amber-50/70',
      borderClass: 'border-amber-200',
      icon: 'warn',
    };
  }
  if (tier === 'Moderate Risk' || tier === 'Elevated Risk' || tier === 'High Suspicion' || tier === 'High Risk') {
    return {
      textClass: 'text-rose-800',
      surfaceClass: 'bg-rose-50/70',
      borderClass: 'border-rose-200',
      icon: 'alert',
    };
  }
  return {
    textClass: 'text-slate-700',
    surfaceClass: 'bg-slate-50',
    borderClass: 'border-slate-200',
    icon: 'warn',
  };
}

function getOutcomeClass(outcome: PathologyOutcome): string {
  if (outcome === 'Malignant') return 'text-rose-700';
  if (outcome === 'Benign' || outcome === 'Normal') return 'text-emerald-700';
  return 'text-amber-700';
}

export function AnalysisReport({
  analysis,
  referenceCases,
  selectedFindingId,
  onSelectFinding,
  selectedCompareId,
  onSelectCompareId,
  imageLabel,
  analyzedAt,
  onInspectCase,
  onUpdateFindingReview,
  onPromoteToDataBank,
}: AnalysisReportProps) {
  const [showPromotePanel, setShowPromotePanel] = useState(false);
  const [promoteLungRads, setPromoteLungRads] = useState<LungRadsCategory>(
    analysis.lungRadsCategory === 'N/A' ? '2' : analysis.lungRadsCategory
  );
  const [promoteOutcome, setPromoteOutcome] = useState<PathologyOutcome>(
    analysis.overallRiskTier === 'Low Risk'
      ? 'Normal'
      : analysis.overallRiskTier === 'Indeterminate'
      ? 'Indeterminate'
      : 'Malignant'
  );
  const [promoteNote, setPromoteNote] = useState('');
  const [promotedSuccess, setPromotedSuccess] = useState(false);

  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [draftNote, setDraftNote] = useState('');

  const risk = getRiskPresentation(analysis.overallRiskTier);

  const matchedWithCases = analysis.dataBankMatches
    .map((match) => ({
      match,
      refCase: referenceCases.find((c) => c.id === match.caseId),
    }))
    .filter((item): item is { match: typeof item.match; refCase: ReferenceCase } =>
      Boolean(item.refCase)
    );

  const activeCompareCase =
    referenceCases.find((c) => c.id === selectedCompareId) ||
    matchedWithCases[0]?.refCase ||
    null;

  const handleExportJson = () => {
    const payload = {
      study: imageLabel,
      analyzedAt,
      analysis,
      disclaimer:
        'PulmoScan output is strictly for clinical decision-support and research screening. It is not a medical diagnosis.',
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pulmoscan-report-${imageLabel.replace(/[^a-z0-9-_]/gi, '_').toLowerCase()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const formattedTime = new Date(analyzedAt).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  const handlePromoteSubmit = () => {
    onPromoteToDataBank({
      lungRads: promoteLungRads,
      pathologyOutcome: promoteOutcome,
      note: promoteNote.trim(),
    });
    setPromotedSuccess(true);
    setShowPromotePanel(false);
    setPromoteNote('');
  };

  return (
    <div className="space-y-6">
      {/* Primary Screening Summary Header */}
      <section className={`rounded-lg border ${risk.borderClass} ${risk.surfaceClass} p-5`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
              <span>{analysis.modalityDetected}</span>
              <span aria-hidden="true">·</span>
              <span>Quality: {analysis.imageQuality}</span>
              {analysis.ensembleAgreement && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Agreement: {analysis.ensembleAgreement}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{formattedTime}</span>
            </div>
            <div className="flex items-center gap-2.5 pt-0.5">
              {risk.icon === 'ok' && <CheckCircle2 className={`h-5 w-5 shrink-0 ${risk.textClass}`} />}
              {risk.icon === 'warn' && <Info className={`h-5 w-5 shrink-0 ${risk.textClass}`} />}
              {risk.icon === 'alert' && <AlertTriangle className={`h-5 w-5 shrink-0 ${risk.textClass}`} />}
              <h2 className={`text-xl font-semibold tracking-tight ${risk.textClass}`}>
                {analysis.overallRiskTier}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-5">
            <div className="text-right">
              <div className="text-[11px] font-medium text-slate-500">Lung-RADS</div>
              <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {analysis.lungRadsCategory}
              </div>
            </div>
            <div className="h-9 w-px bg-slate-200/90" aria-hidden="true" />
            <div className="text-right">
              <div className="text-[11px] font-medium text-slate-500">Risk Est.</div>
              <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {analysis.isValidLungImage ? `${Math.round(analysis.malignancyProbabilityEstimate)}%` : '—'}
              </div>
            </div>
            {typeof analysis.ensembleConfidence === 'number' && analysis.isValidLungImage && (
              <>
                <div className="h-9 w-px bg-slate-200/90" aria-hidden="true" />
                <div className="text-right">
                  <div className="text-[11px] font-medium text-slate-500">Confidence</div>
                  <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                    {Math.round(analysis.ensembleConfidence)}%
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-slate-700 max-w-3xl">
          {analysis.executiveSummary}
        </p>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 pt-3.5 text-xs">
          <div className="text-slate-700 max-w-xl">
            <span className="font-semibold text-slate-900">Recommended Follow-Up: </span>
            {analysis.recommendedAction}
          </div>
          <div className="no-print flex flex-wrap items-center gap-2">
            {analysis.isValidLungImage && !promotedSuccess && (
              <button
                type="button"
                onClick={() => setShowPromotePanel((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded border border-sky-300 bg-white px-3 py-1.5 text-xs font-medium text-sky-700 hover:bg-sky-50 transition-colors whitespace-nowrap shrink-0"
              >
                <Database className="h-3.5 w-3.5" />
                Validate & Add to Bank
              </button>
            )}
            {promotedSuccess && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                <Check className="h-3.5 w-3.5" />
                Added to Data Bank
              </span>
            )}
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              Export JSON
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Printer className="h-3.5 w-3.5" />
              Print Report
            </button>
          </div>
        </div>

        {/* Continuous Human-in-the-Loop Validation Drawer */}
        {showPromotePanel && (
          <div className="no-print mt-4 rounded-md border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-900">
                Commit Validated Study to Reference Data Bank
              </h3>
              <button
                type="button"
                onClick={() => setShowPromotePanel(false)}
                className="text-slate-400 hover:text-slate-700"
                aria-label="Close validation panel"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Verified Lung-RADS
                </label>
                <select
                  value={promoteLungRads}
                  onChange={(e) => setPromoteLungRads(e.target.value as LungRadsCategory)}
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
                >
                  <option value="1">1 — Negative</option>
                  <option value="2">2 — Benign</option>
                  <option value="3">3 — Probably Benign</option>
                  <option value="4A">4A — Suspicious</option>
                  <option value="4B">4B — Very Suspicious</option>
                  <option value="4X">4X — Additional Features</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Pathology Outcome
                </label>
                <select
                  value={promoteOutcome}
                  onChange={(e) => setPromoteOutcome(e.target.value as PathologyOutcome)}
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
                >
                  <option value="Normal">Normal</option>
                  <option value="Benign">Benign</option>
                  <option value="Indeterminate">Indeterminate</option>
                  <option value="Malignant">Malignant</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Reviewer Annotation
                </label>
                <input
                  type="text"
                  value={promoteNote}
                  onChange={(e) => setPromoteNote(e.target.value)}
                  placeholder="Biopsy / follow-up confirmation..."
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowPromotePanel(false)}
                className="rounded border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handlePromoteSubmit}
                className="rounded bg-sky-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-sky-700"
              >
                Commit to Data Bank
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Dual-Perspective Analysis (Local Patch + Global Context) */}
      {analysis.isValidLungImage && analysis.dualPerspective && (
        <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5">
            <h3 className="text-sm font-semibold text-slate-900">
              Dual-Perspective Feature Analysis
            </h3>
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              Local {Math.round(analysis.dualPerspective.localPerspective.localWeightPercent)}% / Global{' '}
              {Math.round(analysis.dualPerspective.globalPerspective.globalWeightPercent)}%
            </span>
          </div>

          <div className="h-1.5 w-full flex bg-slate-100" aria-hidden="true">
            <div
              className="bg-sky-600"
              style={{
                width: `${Math.min(
                  95,
                  Math.max(5, analysis.dualPerspective.localPerspective.localWeightPercent)
                )}%`,
              }}
            />
            <div className="flex-1 bg-slate-700" />
          </div>

          <div className="grid grid-cols-1 divide-y divide-slate-100 md:grid-cols-2 md:divide-y-0 md:divide-x">
            <div className="p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold text-sky-700">
                  Local Patch Perspective (Micro-Texture)
                </h4>
                <span className="font-mono text-xs text-slate-500 tabular-nums">
                  {Math.round(analysis.dualPerspective.localPerspective.localWeightPercent)}%
                </span>
              </div>
              <p className="text-xs leading-relaxed text-slate-700">
                {analysis.dualPerspective.localPerspective.summary}
              </p>
              <dl className="space-y-1.5 border-t border-slate-100 pt-2.5 text-xs">
                <div>
                  <dt className="inline font-medium text-slate-900">Texture: </dt>
                  <dd className="inline text-slate-600">
                    {analysis.dualPerspective.localPerspective.textureFindings}
                  </dd>
                </div>
                <div>
                  <dt className="inline font-medium text-slate-900">Margins: </dt>
                  <dd className="inline text-slate-600">
                    {analysis.dualPerspective.localPerspective.marginAssessment}
                  </dd>
                </div>
                <div>
                  <dt className="inline font-medium text-slate-900">Attenuation: </dt>
                  <dd className="inline text-slate-600">
                    {analysis.dualPerspective.localPerspective.internalAttenuation}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold text-slate-800">
                  Global Anatomical Context (Full Lung)
                </h4>
                <span className="font-mono text-xs text-slate-500 tabular-nums">
                  {Math.round(analysis.dualPerspective.globalPerspective.globalWeightPercent)}%
                </span>
              </div>
              <p className="text-xs leading-relaxed text-slate-700">
                {analysis.dualPerspective.globalPerspective.summary}
              </p>
              <dl className="space-y-1.5 border-t border-slate-100 pt-2.5 text-xs">
                <div>
                  <dt className="inline font-medium text-slate-900">Relations: </dt>
                  <dd className="inline text-slate-600">
                    {analysis.dualPerspective.globalPerspective.anatomicalRelations}
                  </dd>
                </div>
                <div>
                  <dt className="inline font-medium text-slate-900">Parenchyma: </dt>
                  <dd className="inline text-slate-600">
                    {analysis.dualPerspective.globalPerspective.parenchymaBackground}
                  </dd>
                </div>
                <div>
                  <dt className="inline font-medium text-slate-900">Symmetry: </dt>
                  <dd className="inline text-slate-600">
                    {analysis.dualPerspective.globalPerspective.contralateralSymmetry}
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </section>
      )}

      {/* Multi-Model Ensemble Scoring Breakdown */}
      {analysis.isValidLungImage && analysis.ensembleBreakdown && analysis.ensembleBreakdown.length > 0 && (
        <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5">
            <h3 className="text-sm font-semibold text-slate-900">
              Ensemble Model Breakdown
            </h3>
            <span className="text-xs text-slate-500">
              Agreement: <strong className="text-slate-800">{analysis.ensembleAgreement || 'Moderate'}</strong>
            </span>
          </div>
          <div className="grid grid-cols-1 divide-y divide-slate-100 md:grid-cols-3 md:divide-y-0 md:divide-x">
            {analysis.ensembleBreakdown.map((head) => (
              <div key={head.modelName} className="p-5 flex flex-col justify-between space-y-3">
                <div>
                  <div className="text-xs font-semibold text-slate-900">{head.modelName}</div>
                  <div className="mt-0.5 text-[11px] text-slate-500">{head.focus}</div>
                  <div className="mt-3 flex items-baseline justify-between">
                    <span className="font-mono text-xl font-semibold text-slate-900 tabular-nums">
                      {Math.round(head.riskScore)}%
                    </span>
                    <span className="text-[11px] text-slate-500 font-mono tabular-nums">
                      {Math.round(head.confidence)}% conf. · {head.tier}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full rounded-sm bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full ${
                        head.riskScore >= 60
                          ? 'bg-rose-600'
                          : head.riskScore >= 25
                          ? 'bg-amber-500'
                          : 'bg-emerald-600'
                      }`}
                      style={{ width: `${Math.min(100, Math.max(2, head.riskScore))}%` }}
                    />
                  </div>
                </div>
                <p className="text-xs leading-relaxed text-slate-600">{head.rationale}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Localized Findings with XAI Attributions & Radiologist Review */}
      {analysis.isValidLungImage && (
        <section className="rounded-lg border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <h3 className="text-sm font-semibold text-slate-900">
              Localized Findings & Feature Attributions
            </h3>
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              {analysis.findings.length} {analysis.findings.length === 1 ? 'finding' : 'findings'}
            </span>
          </div>

          {analysis.findings.length === 0 ? (
            <div className="px-5 py-6 text-sm text-slate-600">
              No discrete pulmonary nodules or suspicious focal opacities were localized on this slice.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {analysis.findings.map((finding, idx) => {
                const isSelected = selectedFindingId === finding.id;
                const isDismissed = finding.reviewStatus === 'false_positive';
                const isConfirmed = finding.reviewStatus === 'confirmed';
                const levelColor =
                  finding.suspicionLevel.toLowerCase() === 'high'
                    ? 'text-rose-700'
                    : finding.suspicionLevel.toLowerCase() === 'moderate'
                    ? 'text-amber-700'
                    : 'text-sky-700';

                return (
                  <div
                    key={finding.id}
                    className={`px-5 py-4 transition-colors ${
                      isDismissed
                        ? 'bg-slate-50/70 opacity-70'
                        : isSelected
                        ? 'bg-sky-50/60'
                        : 'hover:bg-slate-50/60'
                    }`}
                  >
                    <div
                      onClick={() => onSelectFinding(isSelected ? null : finding.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectFinding(isSelected ? null : finding.id);
                        }
                      }}
                      className="cursor-pointer"
                    >
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <div className="flex flex-wrap items-baseline gap-2.5">
                          <span className="font-mono text-xs font-medium text-slate-400 tabular-nums">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <span
                            className={`text-sm font-semibold ${
                              isDismissed ? 'line-through text-slate-500' : 'text-slate-900'
                            }`}
                          >
                            {finding.label}
                          </span>
                          <span className="text-xs text-slate-500">{finding.location}</span>
                          {isConfirmed && (
                            <span className="text-[11px] font-medium text-emerald-700">
                              · Confirmed
                            </span>
                          )}
                          {isDismissed && (
                            <span className="text-[11px] font-medium text-slate-500">
                              · Dismissed (False Positive)
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-mono text-slate-700 tabular-nums">
                            {finding.sizeEstimateMm}
                          </span>
                          <span className="text-slate-300" aria-hidden="true">·</span>
                          <span className={`font-medium ${levelColor}`}>
                            {finding.suspicionLevel} Suspicion
                          </span>
                        </div>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2 pl-7 text-xs text-slate-500">
                        <span>Density: {finding.density}</span>
                        <span aria-hidden="true">·</span>
                        <span>Margin: {finding.margin}</span>
                      </div>
                      <p className="mt-1.5 pl-7 text-xs leading-relaxed text-slate-600">
                        {finding.description}
                      </p>
                    </div>

                    {/* Explainable Feature Attributions */}
                    {finding.attributions && finding.attributions.length > 0 && !isDismissed && (
                      <div className="mt-3 pl-7 space-y-1.5">
                        <div className="text-[11px] font-medium text-slate-500">
                          Visual Trigger Attribution
                        </div>
                        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                          {finding.attributions.map((attr) => {
                            const barColor =
                              attr.impact === 'Increases Risk'
                                ? 'bg-rose-500'
                                : attr.impact === 'Reduces Risk'
                                ? 'bg-emerald-500'
                                : 'bg-slate-400';
                            const labelColor =
                              attr.impact === 'Increases Risk'
                                ? 'text-rose-700'
                                : attr.impact === 'Reduces Risk'
                                ? 'text-emerald-700'
                                : 'text-slate-600';
                            return (
                              <div
                                key={attr.feature}
                                className="rounded border border-slate-100 bg-white px-2.5 py-1.5 text-[11px]"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-medium text-slate-800 truncate">
                                    {attr.feature}
                                  </span>
                                  <span className={`shrink-0 font-mono text-[10px] tabular-nums ${labelColor}`}>
                                    {Math.round(attr.weight)}%
                                  </span>
                                </div>
                                <div className="mt-1 h-1 w-full bg-slate-100 rounded-sm overflow-hidden">
                                  <div
                                    className={`h-full ${barColor}`}
                                    style={{ width: `${Math.min(100, Math.max(4, attr.weight))}%` }}
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Radiologist Human-in-the-Loop Action Row */}
                    <div className="no-print mt-3 pl-7 flex flex-wrap items-center gap-2 text-[11px]">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateFindingReview(
                            finding.id,
                            isConfirmed ? 'pending' : 'confirmed'
                          )
                        }
                        className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 font-medium transition-colors ${
                          isConfirmed
                            ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                            : 'border-slate-200 bg-white text-slate-600 hover:border-emerald-300 hover:text-emerald-700'
                        }`}
                      >
                        <Check className="h-3 w-3" />
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateFindingReview(
                            finding.id,
                            isDismissed ? 'pending' : 'false_positive'
                          )
                        }
                        className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 font-medium transition-colors ${
                          isDismissed
                            ? 'border-slate-400 bg-slate-200 text-slate-800'
                            : 'border-slate-200 bg-white text-slate-600 hover:border-rose-300 hover:text-rose-700'
                        }`}
                      >
                        <X className="h-3 w-3" />
                        {isDismissed ? 'Restore' : 'False Positive'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingNoteId(editingNoteId === finding.id ? null : finding.id);
                          setDraftNote(finding.reviewerNote || '');
                        }}
                        className="rounded border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-600 hover:bg-slate-50"
                      >
                        {finding.reviewerNote ? 'Edit Note' : 'Annotate'}
                      </button>
                      {finding.reviewerNote && editingNoteId !== finding.id && (
                        <span className="text-slate-500 italic truncate max-w-xs">
                          “{finding.reviewerNote}”
                        </span>
                      )}
                    </div>

                    {editingNoteId === finding.id && (
                      <div className="no-print mt-2 pl-7 flex items-center gap-2 max-w-md">
                        <input
                          type="text"
                          value={draftNote}
                          onChange={(e) => setDraftNote(e.target.value)}
                          placeholder="Add correction or radiologist note..."
                          className="flex-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-900"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateFindingReview(finding.id, 'corrected', draftNote.trim());
                            setEditingNoteId(null);
                          }}
                          className="rounded bg-slate-900 px-3 py-1 text-xs font-medium text-white hover:bg-slate-800"
                        >
                          Save
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Similarity-Based Databank Retrieval & Morphology Radar */}
      {analysis.isValidLungImage && matchedWithCases.length > 0 && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <section className="rounded-lg border border-slate-200 bg-white xl:col-span-7">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <h3 className="text-sm font-semibold text-slate-900">
                Similarity-Based Databank Retrieval
              </h3>
              <span className="text-xs text-slate-500">Select to compare</span>
            </div>

            <div className="divide-y divide-slate-100">
              {matchedWithCases.map(({ match, refCase }) => {
                const isComparing = activeCompareCase?.id === refCase.id;
                return (
                  <div
                    key={refCase.id}
                    onClick={() => onSelectCompareId(refCase.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectCompareId(refCase.id);
                      }
                    }}
                    className={`flex gap-4 px-5 py-4 transition-colors cursor-pointer ${
                      isComparing ? 'bg-amber-50/45' : 'hover:bg-slate-50'
                    }`}
                  >
                    <img
                      src={refCase.imageUrl}
                      alt={refCase.title}
                      referrerPolicy="no-referrer"
                      className="h-16 w-16 shrink-0 rounded border border-slate-200 bg-black object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                            <span className="font-mono font-medium text-slate-700">{refCase.code}</span>
                            <span aria-hidden="true">·</span>
                            <span>Lung-RADS {refCase.lungRads}</span>
                            <span aria-hidden="true">·</span>
                            <span className={`font-medium ${getOutcomeClass(refCase.pathologyOutcome)}`}>
                              Outcome: {refCase.pathologyOutcome}
                            </span>
                          </div>
                          <h4 className="mt-0.5 text-sm font-semibold text-slate-900 truncate">
                            {refCase.title}
                          </h4>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-mono text-base font-semibold text-slate-900 tabular-nums">
                            {Math.round(match.similarityScore)}%
                          </div>
                          <div className="text-[10px] text-slate-500">similarity</div>
                        </div>
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                        {match.clinicalRationale}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] text-slate-500 truncate">
                          {match.matchedFeatures.slice(0, 3).join(' · ')}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onInspectCase(refCase);
                          }}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-700 hover:text-sky-900 whitespace-nowrap shrink-0"
                        >
                          Open Case
                          <ArrowUpRight className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="rounded-lg border border-slate-200 bg-white p-5 xl:col-span-5 flex flex-col justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Morphology Profile
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Visual feature signature overlaid against{' '}
                {activeCompareCase ? activeCompareCase.code : 'reference baseline'}.
              </p>
            </div>
            <div className="mt-4">
              <MorphologyRadar
                activeProfile={analysis.morphologyProfile}
                activeLabel="Active Scan"
                referenceProfile={activeCompareCase?.morphologyProfile}
                referenceLabel={activeCompareCase ? activeCompareCase.code : undefined}
                compact
              />
            </div>
          </section>
        </div>
      )}

      {/* Operational Boundary Disclaimer */}
      <footer className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs leading-relaxed text-slate-600">
        <span className="font-semibold text-slate-800">Operational Boundary: </span>
        {analysis.limitations} Designed strictly as a clinical decision-support aid; does not replace final diagnosis by a licensed radiologist or biopsy confirmation. Non-imaging data (genomics, pathology slides) are outside this initial phase.
      </footer>
    </div>
  );
}
