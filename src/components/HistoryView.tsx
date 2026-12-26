import { Trash2, ArrowUpRight, FileSearch } from 'lucide-react';
import type { ScanHistoryRecord } from '../types/pulmo';

interface HistoryViewProps {
  records: ScanHistoryRecord[];
  onOpenRecord: (record: ScanHistoryRecord) => void;
  onDeleteRecord: (id: string) => void;
  onClearAll: () => void;
  onStartNewScan: () => void;
}

export function HistoryView({
  records,
  onOpenRecord,
  onDeleteRecord,
  onClearAll,
  onStartNewScan,
}: HistoryViewProps) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Scan History
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Previously analyzed thoracic scans saved locally in this browser for review and longitudinal comparison.
          </p>
        </div>
        {records.length > 0 && (
          <button
            type="button"
            onClick={onClearAll}
            className="text-xs font-medium text-slate-500 hover:text-rose-700 transition-colors"
          >
            Clear History
          </button>
        )}
      </div>

      {records.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
          <FileSearch className="h-8 w-8 text-slate-400" />
          <h2 className="mt-3 text-base font-semibold text-slate-900">
            No scans recorded yet
          </h2>
          <p className="mt-1 text-sm text-slate-600 max-w-md">
            Upload a lung CT slice or chest X-ray, or analyze a sample from the Reference Data Bank to build your screening log.
          </p>
          <button
            type="button"
            onClick={onStartNewScan}
            className="mt-5 rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 transition-colors"
          >
            Open Scanner
          </button>
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Study</th>
                  <th className="px-4 py-3 font-medium">Modality</th>
                  <th className="px-4 py-3 font-medium">Classification</th>
                  <th className="px-4 py-3 font-medium text-right">Lung-RADS</th>
                  <th className="px-4 py-3 font-medium text-right">Risk Est.</th>
                  <th className="px-4 py-3 font-medium text-right">Findings</th>
                  <th className="px-4 py-3 font-medium">Date</th>
                  <th className="px-4 py-3 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {records.map((rec) => {
                  const riskColor =
                    rec.analysis.overallRiskTier === 'Low Risk'
                      ? 'text-emerald-700'
                      : rec.analysis.overallRiskTier === 'Indeterminate'
                      ? 'text-amber-700'
                      : rec.analysis.overallRiskTier === 'Non-Lung Image'
                      ? 'text-slate-600'
                      : 'text-rose-700';

                  return (
                    <tr
                      key={rec.id}
                      onClick={() => onOpenRecord(rec)}
                      className="cursor-pointer hover:bg-slate-50/90 transition-colors"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <img
                            src={rec.thumbnailUrl}
                            alt={rec.label}
                            referrerPolicy="no-referrer"
                            className="h-10 w-10 shrink-0 rounded border border-slate-200 bg-black object-cover"
                          />
                          <div className="min-w-0">
                            <div className="font-medium text-slate-900 truncate max-w-[220px]">
                              {rec.label}
                            </div>
                            <div className="text-xs text-slate-500 truncate max-w-[220px]">
                              {rec.clinicalContext.patientAge
                                ? `Age ${rec.clinicalContext.patientAge}`
                                : 'No age noted'}
                              {rec.clinicalContext.smokingPackYears
                                ? ` · ${rec.clinicalContext.smokingPackYears} pack-yrs`
                                : ''}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                        {rec.analysis.modalityDetected}
                      </td>
                      <td className={`px-4 py-3 text-xs font-medium whitespace-nowrap ${riskColor}`}>
                        {rec.analysis.overallRiskTier}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-sm font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                        {rec.analysis.lungRadsCategory}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                        {rec.analysis.isValidLungImage
                          ? `${Math.round(rec.analysis.malignancyProbabilityEstimate)}%`
                          : '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                        {rec.analysis.findings.length}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                        {new Date(rec.analyzedAt).toLocaleDateString(undefined, {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenRecord(rec);
                            }}
                            className="inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium text-sky-700 hover:bg-sky-50 transition-colors"
                          >
                            Open
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteRecord(rec.id);
                            }}
                            className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-700 transition-colors"
                            aria-label={`Delete scan ${rec.label}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
