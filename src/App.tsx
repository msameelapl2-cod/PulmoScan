import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Upload, AlertCircle, RotateCcw, ArrowRight, Loader2 } from 'lucide-react';
import type {
  ActiveTab,
  ClinicalContext,
  LungRadsCategory,
  PathologyOutcome,
  ReferenceCase,
  ReferenceClassification,
  ReviewLogEntry,
  ScanAnalysis,
  ScanFinding,
  ScanHistoryRecord,
  ScanModality,
} from './types/pulmo';
import { BUILTIN_REFERENCE_CASES } from './data/referenceDataBank';
import {
  prepareImageFromDataUrl,
  prepareImageFromFile,
  prepareImageFromUrl,
  type PreparedImage,
} from './utils/imageUtils';
import {
  isDicomFile,
  parseDicomFile,
  renderHuBufferToDataUrl,
  type DicomMetadata,
} from './utils/dicomParser';
import { runPreprocessingPipeline } from './utils/preprocessing';
import {
  loadCustomReferenceCases,
  loadReviewLogs,
  loadScanHistory,
  saveCustomReferenceCases,
  saveReviewLogs,
  saveScanHistory,
} from './utils/storage';
import { ScanViewer } from './components/ScanViewer';
import { AnalysisReport } from './components/AnalysisReport';
import { DataBankView } from './components/DataBankView';
import { HistoryView } from './components/HistoryView';
import { ProgressionView } from './components/ProgressionView';
import { DemoVideoStudio } from './components/DemoVideoStudio';

const DEFAULT_CONTEXT: ClinicalContext = {
  modality: 'Auto-Detect',
  patientAge: '',
  patientSex: '',
  smokingPackYears: '',
  clinicalNotes: '',
};

const HU_WINDOWS: Record<'lung' | 'mediastinal' | 'bone' | 'contrast', { ww: number; wl: number }> = {
  lung: { ww: 1500, wl: -600 },
  mediastinal: { ww: 350, wl: 40 },
  bone: { ww: 2000, wl: 400 },
  contrast: { ww: 900, wl: -500 },
};

const VALID_TABS: ActiveTab[] = ['scanner', 'databank', 'progression', 'history', 'demo'];

function getTabFromHash(): ActiveTab {
  if (typeof window === 'undefined') return 'scanner';
  const raw = window.location.hash.replace(/^#\/?/, '').toLowerCase() as ActiveTab;
  return VALID_TABS.includes(raw) ? raw : 'scanner';
}

export default function App() {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [activeTab, setActiveTabState] = useState<ActiveTab>(() => getTabFromHash());

  const setActiveTab = useCallback((tab: ActiveTab) => {
    setActiveTabState(tab);
    if (typeof window !== 'undefined') {
      const targetHash = tab === 'scanner' ? '' : `#${tab}`;
      if (window.location.hash !== targetHash) {
        window.history.replaceState(null, '', targetHash || window.location.pathname + window.location.search);
      }
    }
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      setActiveTabState(getTabFromHash());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const [customCases, setCustomCases] = useState<ReferenceCase[]>(() =>
    loadCustomReferenceCases()
  );
  const [historyRecords, setHistoryRecords] = useState<ScanHistoryRecord[]>(() =>
    loadScanHistory()
  );
  const [reviewLogs, setReviewLogs] = useState<ReviewLogEntry[]>(() => loadReviewLogs());

  // Scanner image & preprocessing state
  const [preparedImage, setPreparedImage] = useState<PreparedImage | null>(null);
  const [displayImageUrl, setDisplayImageUrl] = useState<string>('');
  const [dicomMeta, setDicomMeta] = useState<DicomMetadata | null>(null);
  const [dicomHuBuffer, setDicomHuBuffer] = useState<Float32Array | null>(null);

  const [denoiseStrength, setDenoiseStrength] = useState<number>(0);
  const [isolateParenchyma, setIsolateParenchyma] = useState<boolean>(false);
  const [isPreprocessing, setIsPreprocessing] = useState<boolean>(false);

  const [imageLabel, setImageLabel] = useState<string>('');
  const [clinicalContext, setClinicalContext] = useState<ClinicalContext>(DEFAULT_CONTEXT);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [analysisResult, setAnalysisResult] = useState<ScanAnalysis | null>(null);
  const [analyzedAt, setAnalyzedAt] = useState<string>('');
  const [activeHistoryId, setActiveHistoryId] = useState<string | null>(null);

  const [selectedFindingId, setSelectedFindingId] = useState<string | null>(null);
  const [selectedCompareId, setSelectedCompareId] = useState<string | null>(null);
  const [selectedBankCaseId, setSelectedBankCaseId] = useState<string | null>(null);

  const allReferenceCases = useMemo(
    () => [...customCases, ...BUILTIN_REFERENCE_CASES],
    [customCases]
  );

  useEffect(() => {
    saveCustomReferenceCases(customCases);
  }, [customCases]);

  useEffect(() => {
    saveScanHistory(historyRecords);
  }, [historyRecords]);

  useEffect(() => {
    saveReviewLogs(reviewLogs);
  }, [reviewLogs]);

  // Re-run preprocessing pipeline smoothly whenever denoise/mask sliders change
  useEffect(() => {
    let cancelled = false;
    if (!preparedImage) {
      setDisplayImageUrl('');
      return;
    }

    if (denoiseStrength <= 0 && !isolateParenchyma) {
      setDisplayImageUrl(preparedImage.dataUrl);
      setIsPreprocessing(false);
      return;
    }

    setIsPreprocessing(true);
    const timer = window.setTimeout(() => {
      void runPreprocessingPipeline(preparedImage.dataUrl, {
        denoiseStrength,
        isolateParenchyma,
      })
        .then((processedUrl) => {
          if (!cancelled) {
            setDisplayImageUrl(processedUrl);
            setIsPreprocessing(false);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setDisplayImageUrl(preparedImage.dataUrl);
            setIsPreprocessing(false);
          }
        });
    }, 120);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [preparedImage, denoiseStrength, isolateParenchyma]);

  const preprocessingLabel = useMemo(() => {
    const parts: string[] = [];
    if (dicomMeta) parts.push('DICOM HU');
    if (denoiseStrength > 0) parts.push(`Denoise ${denoiseStrength}%`);
    if (isolateParenchyma) parts.push('Parenchyma Mask');
    return parts.join(' · ');
  }, [dicomMeta, denoiseStrength, isolateParenchyma]);

  const topCompareCase = useMemo(() => {
    if (selectedCompareId) {
      return allReferenceCases.find((c) => c.id === selectedCompareId) ?? null;
    }
    const firstMatchId = analysisResult?.dataBankMatches?.[0]?.caseId;
    if (firstMatchId) {
      return allReferenceCases.find((c) => c.id === firstMatchId) ?? null;
    }
    return null;
  }, [selectedCompareId, analysisResult, allReferenceCases]);

  const resetScanner = useCallback(() => {
    setPreparedImage(null);
    setDisplayImageUrl('');
    setDicomMeta(null);
    setDicomHuBuffer(null);
    setDenoiseStrength(0);
    setIsolateParenchyma(false);
    setImageLabel('');
    setAnalysisResult(null);
    setAnalysisError(null);
    setAnalyzedAt('');
    setActiveHistoryId(null);
    setSelectedFindingId(null);
    setSelectedCompareId(null);
    setClinicalContext(DEFAULT_CONTEXT);
    setActiveTab('scanner');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, []);

  const handleFileSelected = useCallback(async (file: File) => {
    try {
      setAnalysisError(null);
      setDicomMeta(null);
      setDicomHuBuffer(null);
      setDenoiseStrength(0);
      setIsolateParenchyma(false);

      if (isDicomFile(file)) {
        const parsed = await parseDicomFile(file);
        const prepared = await prepareImageFromDataUrl(parsed.dataUrl);
        setDicomMeta(parsed.metadata);
        setDicomHuBuffer(parsed.huPixels);
        setPreparedImage(prepared);
        setDisplayImageUrl(prepared.dataUrl);
        setImageLabel(file.name.replace(/\.(dcm|dicom)$/i, '') || 'DICOM Study');
        setClinicalContext((prev) => ({
          ...prev,
          modality: 'DICOM CT',
          patientId: parsed.metadata.patientId || prev.patientId,
          scanDate: parsed.metadata.studyDate || prev.scanDate,
        }));
      } else {
        const prepared = await prepareImageFromFile(file);
        setPreparedImage(prepared);
        setDisplayImageUrl(prepared.dataUrl);
        setImageLabel(file.name.replace(/\.[^.]+$/, '') || 'Uploaded Scan');
      }

      setAnalysisResult(null);
      setAnalyzedAt('');
      setActiveHistoryId(null);
      setSelectedFindingId(null);
      setSelectedCompareId(null);
      setActiveTab('scanner');
    } catch (err) {
      setAnalysisError(err instanceof Error ? err.message : 'Unable to read image file.');
    }
  }, []);

  const handleHuPresetChange = useCallback(
    async (preset: 'lung' | 'mediastinal' | 'bone' | 'contrast') => {
      if (!dicomHuBuffer || !dicomMeta) return;
      try {
        const { ww, wl } = HU_WINDOWS[preset];
        const url = renderHuBufferToDataUrl(
          dicomHuBuffer,
          dicomMeta.cols,
          dicomMeta.rows,
          ww,
          wl
        );
        const prepared = await prepareImageFromDataUrl(url);
        setPreparedImage(prepared);
      } catch {
        // Keep current rendered slice on failure
      }
    },
    [dicomHuBuffer, dicomMeta]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDraggingFile(false);
      const file = e.dataTransfer.files?.[0];
      if (file) {
        void handleFileSelected(file);
      }
    },
    [handleFileSelected]
  );

  const handleLoadSampleCase = useCallback(async (refCase: ReferenceCase) => {
    try {
      setAnalysisError(null);
      setDicomMeta(null);
      setDicomHuBuffer(null);
      setDenoiseStrength(0);
      setIsolateParenchyma(false);
      const prepared = await prepareImageFromUrl(refCase.imageUrl);
      setPreparedImage(prepared);
      setDisplayImageUrl(prepared.dataUrl);
      setImageLabel(`${refCase.code} — ${refCase.title}`);
      setClinicalContext((prev) => ({
        ...prev,
        modality: refCase.modality,
      }));
      setAnalysisResult(null);
      setAnalyzedAt('');
      setActiveHistoryId(null);
      setSelectedFindingId(null);
      setSelectedCompareId(null);
      setActiveTab('scanner');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setAnalysisError(err instanceof Error ? err.message : 'Could not load sample image.');
    }
  }, []);

  const handleAnalyzeScan = useCallback(async () => {
    if (!preparedImage || isAnalyzing) return;

    setIsAnalyzing(true);
    setAnalysisError(null);
    setSelectedFindingId(null);

    try {
      const sourceForAnalysis = displayImageUrl || preparedImage.dataUrl;
      const base64ForAnalysis = sourceForAnalysis.includes(',')
        ? sourceForAnalysis.slice(sourceForAnalysis.indexOf(',') + 1)
        : preparedImage.base64;

      const dataBankPayload = allReferenceCases.map((c) => ({
        id: c.id,
        code: c.code,
        title: c.title,
        modality: c.modality,
        lungRads: c.lungRads,
        classification: c.classification,
        pathologyOutcome: c.pathologyOutcome,
        noduleType: c.noduleType,
        sizeMm: c.sizeMm,
        keyFeatures: c.keyFeatures,
        morphologyProfile: c.morphologyProfile,
      }));

      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: base64ForAnalysis,
          mimeType: 'image/jpeg',
          modality: clinicalContext.modality,
          patientAge: clinicalContext.patientAge,
          patientSex: clinicalContext.patientSex,
          smokingPackYears: clinicalContext.smokingPackYears,
          clinicalNotes: clinicalContext.clinicalNotes,
          preprocessingSummary: preprocessingLabel || 'Standard Lung Window',
          dataBank: dataBankPayload,
        }),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        analysis?: ScanAnalysis;
        analyzedAt?: string;
        error?: string;
      };

      if (!response.ok || !payload.analysis) {
        throw new Error(
          payload.error || 'Unable to complete lung scan analysis. Please try again.'
        );
      }

      const timestamp = payload.analyzedAt || new Date().toISOString();
      const historyId = `scan-${Date.now()}`;
      setAnalysisResult(payload.analysis);
      setAnalyzedAt(timestamp);
      setActiveHistoryId(historyId);

      const firstMatch = payload.analysis.dataBankMatches?.[0]?.caseId ?? null;
      setSelectedCompareId(firstMatch);

      if (payload.analysis.findings.length > 0) {
        setSelectedFindingId(payload.analysis.findings[0].id);
      }

      const newRecord: ScanHistoryRecord = {
        id: historyId,
        label: imageLabel || 'Lung Scan',
        analyzedAt: timestamp,
        thumbnailUrl: preparedImage.thumbnailUrl,
        imageName: imageLabel || 'scan.jpg',
        modalitySelected: clinicalContext.modality,
        clinicalContext: { ...clinicalContext },
        analysis: payload.analysis,
        dicomMeta: dicomMeta
          ? {
              patientId: dicomMeta.patientId,
              studyDate: dicomMeta.studyDate,
              modality: dicomMeta.modality,
              rows: dicomMeta.rows,
              cols: dicomMeta.cols,
              sliceThicknessMm: dicomMeta.sliceThicknessMm,
              pixelSpacingMm: dicomMeta.pixelSpacingMm,
              rescaleSlope: dicomMeta.rescaleSlope,
              rescaleIntercept: dicomMeta.rescaleIntercept,
            }
          : undefined,
      };
      setHistoryRecords((prev) => [newRecord, ...prev]);
    } catch (err) {
      setAnalysisError(
        err instanceof Error ? err.message : 'An unexpected error occurred during analysis.'
      );
    } finally {
      setIsAnalyzing(false);
    }
  }, [
    preparedImage,
    displayImageUrl,
    isAnalyzing,
    allReferenceCases,
    clinicalContext,
    preprocessingLabel,
    imageLabel,
    dicomMeta,
  ]);

  const handleUpdateFindingReview = useCallback(
    (findingId: string, status: ScanFinding['reviewStatus'], note?: string) => {
      if (!analysisResult) return;

      const target = analysisResult.findings.find((f) => f.id === findingId);
      const updatedFindings = analysisResult.findings.map((f) =>
        f.id === findingId
          ? {
              ...f,
              reviewStatus: status,
              reviewerNote: note !== undefined ? note : f.reviewerNote,
            }
          : f
      );
      const updatedAnalysis: ScanAnalysis = {
        ...analysisResult,
        findings: updatedFindings,
      };
      setAnalysisResult(updatedAnalysis);

      if (activeHistoryId) {
        setHistoryRecords((prev) =>
          prev.map((rec) =>
            rec.id === activeHistoryId
              ? { ...rec, analysis: updatedAnalysis, reviewStatus: 'reviewed' }
              : rec
          )
        );
      }

      if (status && status !== 'pending' && target) {
        const actionMap: Record<string, ReviewLogEntry['action']> = {
          confirmed: 'Confirmed',
          corrected: 'Corrected',
          false_positive: 'False Positive',
        };
        const logEntry: ReviewLogEntry = {
          id: `log-${Date.now()}`,
          timestamp: new Date().toISOString(),
          studyLabel: imageLabel || 'Scan Study',
          action: actionMap[status] || 'Confirmed',
          lungRadsBefore: analysisResult.lungRadsCategory,
          note: note || `${target.label} (${target.location})`,
        };
        setReviewLogs((prev) => [logEntry, ...prev]);
      }
    },
    [analysisResult, activeHistoryId, imageLabel]
  );

  const handlePromoteToDataBank = useCallback(
    (opts: { lungRads: LungRadsCategory; pathologyOutcome: PathologyOutcome; note: string }) => {
      if (!preparedImage || !analysisResult) return;

      const primaryFinding = analysisResult.findings.find(
        (f) => f.reviewStatus !== 'false_positive'
      );

      const classification: ReferenceClassification =
        opts.lungRads === '1' || opts.lungRads === '2'
          ? 'Benign'
          : opts.lungRads === '3' || opts.lungRads === '4A'
          ? 'Early Stage'
          : 'High Suspicion';

      const customIndex = customCases.length + 1;
      const newCase: ReferenceCase = {
        id: `verified-${Date.now()}`,
        code: `VAL-${String(customIndex).padStart(3, '0')}`,
        title: imageLabel || primaryFinding?.label || 'Validated Thoracic Study',
        modality: analysisResult.modalityDetected.toLowerCase().includes('x-ray') ? 'X-Ray' : 'CT',
        viewLabel: analysisResult.modalityDetected,
        lungRads: opts.lungRads,
        classification,
        pathologyOutcome: opts.pathologyOutcome,
        noduleType: primaryFinding?.density || 'No Discrete Nodule',
        sizeMm: primaryFinding?.sizeEstimateMm || '0 mm',
        anatomicalZone: primaryFinding?.location || 'Bilateral Lung Fields',
        imageUrl: preparedImage.thumbnailUrl,
        summary: opts.note || analysisResult.executiveSummary,
        keyFeatures:
          primaryFinding?.attributions?.map((a) => a.feature) ||
          ['Radiologist-verified screening case'],
        pathologyContext:
          'Promoted through human-in-the-loop review and stored locally to strengthen similarity retrieval.',
        followUpGuideline: analysisResult.recommendedAction,
        malignancyBenchmark:
          opts.lungRads === '1' || opts.lungRads === '2'
            ? '< 1%'
            : opts.lungRads === '3'
            ? '1–2%'
            : opts.lungRads === '4A'
            ? '5–15%'
            : '> 15%',
        morphologyProfile: analysisResult.morphologyProfile,
        sampleRoi: primaryFinding
          ? { label: primaryFinding.label, box: primaryFinding.box }
          : undefined,
        isCustom: true,
        verifiedByRadiologist: true,
        createdAt: new Date().toISOString(),
      };

      setCustomCases((prev) => [newCase, ...prev]);

      const logEntry: ReviewLogEntry = {
        id: `log-${Date.now()}`,
        timestamp: new Date().toISOString(),
        studyLabel: imageLabel || 'Scan Study',
        action: 'Promoted to Data Bank',
        lungRadsBefore: analysisResult.lungRadsCategory,
        lungRadsAfter: opts.lungRads,
        note: opts.note || `Outcome labeled ${opts.pathologyOutcome}`,
      };
      setReviewLogs((prev) => [logEntry, ...prev]);
    },
    [preparedImage, analysisResult, customCases.length, imageLabel]
  );

  const handleOpenHistoryRecord = useCallback((record: ScanHistoryRecord) => {
    setDicomMeta(null);
    setDicomHuBuffer(null);
    setDenoiseStrength(0);
    setIsolateParenchyma(false);
    setPreparedImage({
      dataUrl: record.thumbnailUrl,
      base64: record.thumbnailUrl.includes(',')
        ? record.thumbnailUrl.slice(record.thumbnailUrl.indexOf(',') + 1)
        : record.thumbnailUrl,
      mimeType: 'image/jpeg',
      thumbnailUrl: record.thumbnailUrl,
      width: 0,
      height: 0,
    });
    setDisplayImageUrl(record.thumbnailUrl);
    setImageLabel(record.label);
    setClinicalContext(record.clinicalContext);
    setAnalysisResult(record.analysis);
    setAnalyzedAt(record.analyzedAt);
    setActiveHistoryId(record.id);
    setAnalysisError(null);
    setSelectedCompareId(record.analysis.dataBankMatches?.[0]?.caseId ?? null);
    setSelectedFindingId(record.analysis.findings?.[0]?.id ?? null);
    setActiveTab('scanner');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleInspectCaseFromReport = useCallback((refCase: ReferenceCase) => {
    setSelectedBankCaseId(refCase.id);
    setActiveTab('databank');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleAddCustomCase = useCallback((newCase: ReferenceCase) => {
    setCustomCases((prev) => [newCase, ...prev]);
  }, []);

  const handleDeleteCustomCase = useCallback((id: string) => {
    setCustomCases((prev) => prev.filter((c) => c.id !== id));
  }, []);

  const handleDeleteHistory = useCallback((id: string) => {
    setHistoryRecords((prev) => prev.filter((r) => r.id !== id));
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0F172A]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-[1380px] items-center justify-between gap-8 px-5 sm:px-8">
          <button
            type="button"
            onClick={() => setActiveTab('scanner')}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            PulmoScan
          </button>

          <nav className="flex items-center gap-6 text-sm font-medium overflow-x-auto" aria-label="Primary navigation">
            {(
              [
                ['scanner', 'Scanner'],
                ['databank', 'Data Bank'],
                ['progression', 'Progression'],
                ['history', 'History'],
                ['demo', 'Demo'],
              ] as Array<[ActiveTab, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`relative py-1 whitespace-nowrap shrink-0 transition-colors ${
                  activeTab === id
                    ? 'text-slate-900'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                {label}
                {activeTab === id && (
                  <span className="absolute inset-x-0 -bottom-[17px] h-[2px] bg-sky-600" />
                )}
              </button>
            ))}
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={resetScanner}
              className="rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              New Scan
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-[1380px] flex-1 px-5 py-7 sm:px-8 print-full">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,.dcm,.dicom,application/dicom"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleFileSelected(file);
          }}
          className="sr-only"
          aria-label="Upload lung scan image or DICOM file"
        />

        {activeTab === 'scanner' && !preparedImage && (
          <div className="space-y-10">
            <section className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-stretch">
              <div className="lg:col-span-5 flex flex-col justify-between space-y-6">
                <div className="space-y-3">
                  <div className="text-xs font-medium text-sky-700">
                    Clinical Decision-Support Platform
                  </div>
                  <h1 className="text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl leading-[1.15]">
                    Dual-perspective early lung nodule screening & retrieval.
                  </h1>
                  <p className="text-sm leading-relaxed text-slate-600">
                    Import chest CT slices (DICOM or image exports) and PA radiographs for HU lung-field preprocessing, local + global feature analysis, explainable heatmaps, ensemble risk scoring, and databank case retrieval.
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-4 border-t border-slate-200 pt-5 text-xs">
                  <div>
                    <div className="font-mono text-xl font-semibold text-slate-900 tabular-nums">
                      {allReferenceCases.length}
                    </div>
                    <div className="mt-0.5 text-slate-500">Indexed Cases</div>
                  </div>
                  <div>
                    <div className="font-mono text-xl font-semibold text-slate-900 tabular-nums">
                      3 Heads
                    </div>
                    <div className="mt-0.5 text-slate-500">Ensemble Risk</div>
                  </div>
                  <div>
                    <div className="font-mono text-xl font-semibold text-slate-900 tabular-nums">
                      {reviewLogs.length}
                    </div>
                    <div className="mt-0.5 text-slate-500">Logged Reviews</div>
                  </div>
                </div>

                <p className="text-xs leading-relaxed text-slate-500">
                  Screening decision-support tool only — does not replace final diagnosis by a licensed radiologist or biopsy confirmation.
                </p>
              </div>

              <div className="lg:col-span-7 flex flex-col">
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDraggingFile(true);
                  }}
                  onDragLeave={() => setIsDraggingFile(false)}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  className={`flex flex-1 min-h-[300px] cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed px-6 py-12 text-center transition-colors ${
                    isDraggingFile
                      ? 'border-sky-600 bg-sky-50/70'
                      : 'border-slate-300 bg-white hover:border-sky-500 hover:bg-slate-50/60'
                  }`}
                >
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-700">
                    <Upload className="h-5 w-5" />
                  </div>
                  <h2 className="mt-4 text-base font-semibold text-slate-900">
                    Drop a DICOM (.dcm), CT slice, or chest X-ray here
                  </h2>
                  <p className="mt-1.5 text-xs text-slate-500 max-w-sm">
                    Supports uncompressed Part 10 DICOM CT files (with Hounsfield Unit windowing) as well as PNG, JPEG, and WebP images.
                  </p>
                  <span className="mt-5 inline-flex items-center rounded-md bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 transition-colors">
                    Select Scan File
                  </span>
                </div>

                {analysisError && (
                  <div className="mt-3 flex items-start gap-2.5 rounded-md border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{analysisError}</span>
                  </div>
                )}
              </div>
            </section>

            {/* Quick-Load Samples */}
            <section className="space-y-4 border-t border-slate-200 pt-8">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Quick-Load Indexed Reference Samples
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Test dual-perspective analysis, heatmaps, and databank retrieval against any curated reference archetype.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('databank')}
                  className="inline-flex items-center gap-1 text-xs font-medium text-sky-700 hover:text-sky-900 whitespace-nowrap shrink-0"
                >
                  Open Full Data Bank
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {BUILTIN_REFERENCE_CASES.map((sample) => (
                  <button
                    key={sample.id}
                    type="button"
                    onClick={() => void handleLoadSampleCase(sample)}
                    className="group flex items-center gap-4 rounded-lg border border-slate-200 bg-white p-3 text-left transition-colors hover:border-sky-500"
                  >
                    <img
                      src={sample.imageUrl}
                      alt={sample.title}
                      referrerPolicy="no-referrer"
                      className="h-20 w-20 shrink-0 rounded bg-black object-cover border border-slate-100"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                        <span className="font-mono font-medium text-slate-700">{sample.code}</span>
                        <span aria-hidden="true">·</span>
                        <span>Lung-RADS {sample.lungRads}</span>
                      </div>
                      <div className="mt-0.5 text-sm font-semibold text-slate-900 truncate group-hover:text-sky-700 transition-colors">
                        {sample.title}
                      </div>
                      <div className="mt-1 text-xs text-slate-500 truncate">
                        Outcome: {sample.pathologyOutcome} · {sample.modality}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          </div>
        )}

        {activeTab === 'scanner' && preparedImage && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left Control, Preprocessing & Context Rail */}
            <aside className="no-print lg:col-span-4 xl:col-span-3 space-y-5">
              <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-4">
                <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
                  <div className="min-w-0">
                    <div className="text-[11px] font-medium text-slate-500">Active Study</div>
                    <input
                      type="text"
                      value={imageLabel}
                      onChange={(e) => setImageLabel(e.target.value)}
                      className="mt-0.5 w-full bg-transparent text-sm font-semibold text-slate-900 focus:outline-none focus:underline"
                      aria-label="Study label"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="rounded border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap shrink-0"
                  >
                    Replace
                  </button>
                </div>

                {/* DICOM Metadata if imported */}
                {dicomMeta && (
                  <div className="rounded border border-sky-200 bg-sky-50/60 p-2.5 text-[11px] space-y-1">
                    <div className="font-semibold text-sky-900">DICOM Header Imported</div>
                    <div className="font-mono text-slate-700 tabular-nums">
                      {dicomMeta.cols}×{dicomMeta.rows} · {dicomMeta.modality || 'CT'}
                      {dicomMeta.sliceThicknessMm ? ` · ${dicomMeta.sliceThicknessMm}mm` : ''}
                    </div>
                    {(dicomMeta.patientId || dicomMeta.studyDate) && (
                      <div className="text-slate-600">
                        {dicomMeta.patientId ? `ID ${dicomMeta.patientId}` : ''}
                        {dicomMeta.patientId && dicomMeta.studyDate ? ' · ' : ''}
                        {dicomMeta.studyDate || ''}
                      </div>
                    )}
                  </div>
                )}

                {/* Automated Lung-Field Preprocessing & Denoising Pipeline */}
                <div className="space-y-2.5 border-b border-slate-100 pb-3.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-800">Preprocessing Pipeline</span>
                    {isPreprocessing && (
                      <span className="text-[10px] text-sky-600">Applying...</span>
                    )}
                  </div>

                  <label className="block space-y-1">
                    <div className="flex justify-between text-[11px] text-slate-600">
                      <span>Spatial Denoise</span>
                      <span className="font-mono tabular-nums">{denoiseStrength}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={10}
                      value={denoiseStrength}
                      onChange={(e) => setDenoiseStrength(Number(e.target.value))}
                      className="w-full accent-sky-600"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-2 text-[11px] text-slate-700 cursor-pointer pt-0.5">
                    <span>Isolate Lung Parenchyma</span>
                    <input
                      type="checkbox"
                      checked={isolateParenchyma}
                      onChange={(e) => setIsolateParenchyma(e.target.checked)}
                      className="h-3.5 w-3.5 rounded accent-sky-600"
                    />
                  </label>
                </div>

                {/* Clinical Context Inputs */}
                <div className="space-y-3 text-xs">
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      Imaging Modality
                    </label>
                    <div className="grid grid-cols-3 gap-1 rounded-md border border-slate-200 bg-slate-100 p-0.5">
                      {(['Auto-Detect', 'CT', 'X-Ray'] as ScanModality[]).map((mod) => (
                        <button
                          key={mod}
                          type="button"
                          onClick={() =>
                            setClinicalContext((prev) => ({ ...prev, modality: mod }))
                          }
                          className={`rounded py-1.5 text-[11px] font-medium whitespace-nowrap transition-colors ${
                            clinicalContext.modality === mod ||
                            (mod === 'CT' && clinicalContext.modality === 'DICOM CT')
                              ? 'bg-white text-slate-900 shadow-sm'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {mod === 'Auto-Detect' ? 'Auto' : mod}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Age (yrs)</label>
                      <input
                        type="number"
                        min={1}
                        max={120}
                        value={clinicalContext.patientAge}
                        onChange={(e) =>
                          setClinicalContext((prev) => ({
                            ...prev,
                            patientAge: e.target.value,
                          }))
                        }
                        placeholder="Optional"
                        className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 tabular-nums focus:border-sky-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Sex</label>
                      <select
                        value={clinicalContext.patientSex}
                        onChange={(e) =>
                          setClinicalContext((prev) => ({
                            ...prev,
                            patientSex: e.target.value,
                          }))
                        }
                        className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                      >
                        <option value="">Unspecified</option>
                        <option value="Female">Female</option>
                        <option value="Male">Male</option>
                        <option value="Other">Other</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      Smoking History (Pack-Years)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={200}
                      value={clinicalContext.smokingPackYears}
                      onChange={(e) =>
                        setClinicalContext((prev) => ({
                          ...prev,
                          smokingPackYears: e.target.value,
                        }))
                      }
                      placeholder="e.g., 20"
                      className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 tabular-nums focus:border-sky-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Clinical Notes</label>
                    <textarea
                      rows={2}
                      value={clinicalContext.clinicalNotes}
                      onChange={(e) =>
                        setClinicalContext((prev) => ({
                          ...prev,
                          clinicalNotes: e.target.value,
                        }))
                      }
                      placeholder="Prior nodule size, follow-up interval..."
                      className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="border-t border-slate-100 pt-3 space-y-2.5">
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>Indexed Data Bank</span>
                    <span className="font-mono font-medium text-slate-800 tabular-nums">
                      {allReferenceCases.length} cases
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleAnalyzeScan()}
                    disabled={isAnalyzing}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-sky-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-sky-700 disabled:bg-sky-600/70 transition-colors"
                  >
                    {isAnalyzing ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Analyzing Scan...
                      </>
                    ) : analysisResult ? (
                      'Re-Analyze Scan'
                    ) : (
                      'Analyze Scan'
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={resetScanner}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Clear Study
                  </button>
                </div>
              </div>

              <p className="px-1 text-[11px] leading-relaxed text-slate-500">
                Clinical decision-support only. Always verify with a licensed radiologist or biopsy confirmation.
              </p>
            </aside>

            {/* Main Radiology Stage & Report */}
            <div className="lg:col-span-8 xl:col-span-9 space-y-6">
              <ScanViewer
                imageUrl={displayImageUrl || preparedImage.dataUrl}
                imageLabel={imageLabel}
                modalityLabel={analysisResult?.modalityDetected || clinicalContext.modality}
                findings={analysisResult?.findings ?? []}
                selectedFindingId={selectedFindingId}
                onSelectFinding={setSelectedFindingId}
                compareCase={topCompareCase}
                showCompareToggle={Boolean(
                  analysisResult && analysisResult.isValidLungImage && topCompareCase
                )}
                isScanning={isAnalyzing}
                preprocessingLabel={preprocessingLabel}
                hasRawDicomHu={Boolean(dicomHuBuffer)}
                onHuPresetChange={(p) => void handleHuPresetChange(p)}
              />

              {analysisError && (
                <div className="flex items-start gap-3 rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
                  <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold">Screening Analysis Failed</div>
                    <p className="mt-0.5 text-xs leading-relaxed">{analysisError}</p>
                  </div>
                </div>
              )}

              {isAnalyzing && (
                <div className="rounded-lg border border-slate-200 bg-white p-6 space-y-3">
                  <div className="flex items-center gap-2.5 text-sm font-medium text-slate-900">
                    <Loader2 className="h-4 w-4 animate-spin text-sky-600" />
                    Running dual-perspective analysis & 3-head ensemble scoring
                  </div>
                  <p className="text-xs text-slate-500">
                    Extracting local nodule textures, evaluating global thoracic anatomy, generating feature attributions, and retrieving similar cases from {allReferenceCases.length} databank records...
                  </p>
                  <div className="grid grid-cols-3 gap-3 pt-2">
                    <div className="h-16 rounded bg-slate-100 animate-pulse" />
                    <div className="h-16 rounded bg-slate-100 animate-pulse" />
                    <div className="h-16 rounded bg-slate-100 animate-pulse" />
                  </div>
                </div>
              )}

              {!isAnalyzing && analysisResult && (
                <AnalysisReport
                  analysis={analysisResult}
                  referenceCases={allReferenceCases}
                  selectedFindingId={selectedFindingId}
                  onSelectFinding={setSelectedFindingId}
                  selectedCompareId={selectedCompareId}
                  onSelectCompareId={setSelectedCompareId}
                  imageLabel={imageLabel}
                  analyzedAt={analyzedAt}
                  onInspectCase={handleInspectCaseFromReport}
                  onUpdateFindingReview={handleUpdateFindingReview}
                  onPromoteToDataBank={handlePromoteToDataBank}
                />
              )}

              {!isAnalyzing && !analysisResult && !analysisError && (
                <div className="rounded-lg border border-slate-200 bg-white px-5 py-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
                  <span>
                    Scan loaded. Optional: apply denoising or parenchyma masking in the left panel, then click{' '}
                    <strong className="text-slate-900">Analyze Scan</strong>.
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleAnalyzeScan()}
                    className="rounded-md bg-sky-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-sky-700 transition-colors whitespace-nowrap shrink-0"
                  >
                    Analyze Scan
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'databank' && (
          <DataBankView
            cases={allReferenceCases}
            reviewLogs={reviewLogs}
            onLoadIntoScanner={(c) => void handleLoadSampleCase(c)}
            onAddCustomCase={handleAddCustomCase}
            onDeleteCustomCase={handleDeleteCustomCase}
            selectedCaseId={selectedBankCaseId}
            onSelectCaseId={setSelectedBankCaseId}
          />
        )}

        {activeTab === 'progression' && (
          <ProgressionView
            historyRecords={historyRecords}
            referenceCases={allReferenceCases}
          />
        )}

        {activeTab === 'history' && (
          <HistoryView
            records={historyRecords}
            onOpenRecord={handleOpenHistoryRecord}
            onDeleteRecord={handleDeleteHistory}
            onClearAll={() => setHistoryRecords([])}
            onStartNewScan={() => setActiveTab('scanner')}
          />
        )}

        {activeTab === 'demo' && <DemoVideoStudio />}
      </main>

      <footer className="no-print border-t border-slate-200 bg-white mt-12">
        <div className="mx-auto flex max-w-[1380px] flex-wrap items-center justify-between gap-4 px-5 py-5 sm:px-8 text-xs text-slate-500">
          <span>PulmoScan · AI-assisted early lung nodule screening workbench</span>
          <span>Clinical decision-support only — does not replace licensed radiologist review or biopsy confirmation.</span>
        </div>
      </footer>
    </div>
  );
}
