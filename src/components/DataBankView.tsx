import React, { useMemo, useState } from 'react';
import { Search, Plus, X, Upload, ArrowRight, Trash2, ImageOff } from 'lucide-react';
import type {
  LungRadsCategory,
  MorphologyProfile,
  PathologyOutcome,
  ReferenceCase,
  ReferenceClassification,
  ReviewLogEntry,
} from '../types/pulmo';
import { LUNG_RADS_GUIDE } from '../data/referenceDataBank';
import { MorphologyRadar } from './MorphologyRadar';
import { prepareImageFromFile } from '../utils/imageUtils';

interface DataBankViewProps {
  cases: ReferenceCase[];
  reviewLogs: ReviewLogEntry[];
  onLoadIntoScanner: (refCase: ReferenceCase) => void;
  onAddCustomCase: (newCase: ReferenceCase) => void;
  onDeleteCustomCase: (id: string) => void;
  selectedCaseId: string | null;
  onSelectCaseId: (id: string | null) => void;
}

const CLASS_FILTERS: Array<'All' | ReferenceClassification> = [
  'All',
  'Benign',
  'Early Stage',
  'High Suspicion',
];

function getOutcomeColor(outcome: PathologyOutcome): string {
  if (outcome === 'Malignant') return 'text-rose-700';
  if (outcome === 'Benign' || outcome === 'Normal') return 'text-emerald-700';
  return 'text-amber-700';
}

export function DataBankView({
  cases,
  reviewLogs,
  onLoadIntoScanner,
  onAddCustomCase,
  onDeleteCustomCase,
  selectedCaseId,
  onSelectCaseId,
}: DataBankViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [classFilter, setClassFilter] = useState<'All' | ReferenceClassification>('All');
  const [modalityFilter, setModalityFilter] = useState<'All' | 'CT' | 'X-Ray'>('All');
  const [showAddForm, setShowAddForm] = useState(false);

  const [title, setTitle] = useState('');
  const [modality, setModality] = useState<'CT' | 'X-Ray'>('CT');
  const [lungRads, setLungRads] = useState<LungRadsCategory>('3');
  const [classification, setClassification] = useState<ReferenceClassification>('Early Stage');
  const [pathologyOutcome, setPathologyOutcome] = useState<PathologyOutcome>('Indeterminate');
  const [noduleType, setNoduleType] = useState('');
  const [sizeMm, setSizeMm] = useState('');
  const [zone, setZone] = useState('');
  const [summary, setSummary] = useState('');
  const [featuresText, setFeaturesText] = useState('');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [profile, setProfile] = useState<MorphologyProfile>({
    spiculation: 30,
    calcification: 15,
    groundGlass: 65,
    borderIrregularity: 40,
    vascularConvergence: 35,
    pleuralTagging: 25,
  });

  const filteredCases = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return cases.filter((item) => {
      if (classFilter !== 'All' && item.classification !== classFilter) return false;
      if (modalityFilter !== 'All' && item.modality !== modalityFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.code.toLowerCase().includes(q) ||
        item.noduleType.toLowerCase().includes(q) ||
        item.pathologyOutcome.toLowerCase().includes(q) ||
        item.anatomicalZone.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        `lung-rads ${item.lungRads}`.toLowerCase().includes(q)
      );
    });
  }, [cases, searchQuery, classFilter, modalityFilter]);

  const activeCase = cases.find((c) => c.id === selectedCaseId) || null;

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setFormError(null);
      const prepared = await prepareImageFromFile(file);
      setPreviewUrl(prepared.thumbnailUrl);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to process image file.');
    }
  };

  const resetForm = () => {
    setTitle('');
    setModality('CT');
    setLungRads('3');
    setClassification('Early Stage');
    setPathologyOutcome('Indeterminate');
    setNoduleType('');
    setSizeMm('');
    setZone('');
    setSummary('');
    setFeaturesText('');
    setPreviewUrl(null);
    setFormError(null);
  };

  const handleCreateCase = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setFormError('Please enter a descriptive case title.');
      return;
    }
    if (!previewUrl) {
      setFormError('Please attach a lung scan image for this reference record.');
      return;
    }

    const customIndex = cases.filter((c) => c.isCustom).length + 1;
    const newCase: ReferenceCase = {
      id: `custom-${Date.now()}`,
      code: `USR-${String(customIndex).padStart(3, '0')}`,
      title: title.trim(),
      modality,
      viewLabel: modality === 'CT' ? 'User Axial CT' : 'User Chest X-Ray',
      lungRads,
      classification,
      pathologyOutcome,
      noduleType: noduleType.trim() || 'Unspecified Nodule',
      sizeMm: sizeMm.trim() || 'Not specified',
      anatomicalZone: zone.trim() || 'Thoracic field',
      imageUrl: previewUrl,
      summary: summary.trim() || 'Custom user-submitted reference case included in screening comparisons.',
      keyFeatures: featuresText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      pathologyContext: 'User-curated reference record stored locally in this browser data bank.',
      followUpGuideline: 'Follow ACR Lung-RADS surveillance interval corresponding to category.',
      malignancyBenchmark:
        classification === 'Benign' ? '< 1%' : classification === 'Early Stage' ? '1–15%' : '> 15%',
      morphologyProfile: profile,
      isCustom: true,
      verifiedByRadiologist: true,
      createdAt: new Date().toISOString(),
    };

    onAddCustomCase(newCase);
    resetForm();
    setShowAddForm(false);
    onSelectCaseId(newCase.id);
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Clinical Reference Data Bank
          </h1>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">
            Indexed thoracic cases paired with confirmed pathology outcomes and ACR Lung-RADS categories. Radiologist-validated additions are immediately available for similarity retrieval.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAddForm((v) => !v)}
          className="inline-flex items-center justify-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
        >
          {showAddForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          {showAddForm ? 'Close Form' : 'Add Reference Case'}
        </button>
      </div>

      {showAddForm && (
        <form
          onSubmit={handleCreateCase}
          className="rounded-lg border border-slate-200 bg-white p-6 space-y-5"
        >
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-base font-semibold text-slate-900">
              Add Labeled Reference Case
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Custom cases are stored locally and indexed for similarity-based retrieval on future scans.
            </p>
          </div>

          {formError && (
            <div className="rounded border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <label className="block text-xs font-medium text-slate-700 mb-2">
                Reference Scan Image
              </label>
              <label className="flex aspect-square cursor-pointer flex-col items-center justify-center overflow-hidden rounded-lg border border-dashed border-slate-300 bg-[#0A0F14] text-slate-300 hover:border-sky-500 transition-colors">
                {previewUrl ? (
                  <img
                    src={previewUrl}
                    alt="Uploaded reference preview"
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <div className="flex flex-col items-center gap-2 p-6 text-center">
                    <Upload className="h-6 w-6 text-slate-400" />
                    <span className="text-xs font-medium text-slate-200">
                      Upload CT slice or chest X-ray
                    </span>
                    <span className="text-[11px] text-slate-500">PNG, JPEG, or WebP</span>
                  </div>
                )}
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  className="sr-only"
                />
              </label>
            </div>

            <div className="lg:col-span-8 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Case Title *
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., Persistent Subsolid Nodule RUL"
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Nodule Morphology Type
                  </label>
                  <input
                    type="text"
                    value={noduleType}
                    onChange={(e) => setNoduleType(e.target.value)}
                    placeholder="e.g., Part-Solid, Pure GGO, Solid"
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Modality</label>
                  <select
                    value={modality}
                    onChange={(e) => setModality(e.target.value as 'CT' | 'X-Ray')}
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900"
                  >
                    <option value="CT">CT</option>
                    <option value="X-Ray">X-Ray</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Lung-RADS</label>
                  <select
                    value={lungRads}
                    onChange={(e) => setLungRads(e.target.value as LungRadsCategory)}
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900"
                  >
                    <option value="1">1</option>
                    <option value="2">2</option>
                    <option value="3">3</option>
                    <option value="4A">4A</option>
                    <option value="4B">4B</option>
                    <option value="4X">4X</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Tier</label>
                  <select
                    value={classification}
                    onChange={(e) => setClassification(e.target.value as ReferenceClassification)}
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900"
                  >
                    <option value="Benign">Benign</option>
                    <option value="Early Stage">Early Stage</option>
                    <option value="High Suspicion">High Suspicion</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Pathology</label>
                  <select
                    value={pathologyOutcome}
                    onChange={(e) => setPathologyOutcome(e.target.value as PathologyOutcome)}
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900"
                  >
                    <option value="Normal">Normal</option>
                    <option value="Benign">Benign</option>
                    <option value="Indeterminate">Indeterminate</option>
                    <option value="Malignant">Malignant</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Size (mm)</label>
                  <input
                    type="text"
                    value={sizeMm}
                    onChange={(e) => setSizeMm(e.target.value)}
                    placeholder="12 mm"
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Anatomical Zone
                  </label>
                  <input
                    type="text"
                    value={zone}
                    onChange={(e) => setZone(e.target.value)}
                    placeholder="e.g., Right Upper Lobe"
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Key Features (comma separated)
                  </label>
                  <input
                    type="text"
                    value={featuresText}
                    onChange={(e) => setFeaturesText(e.target.value)}
                    placeholder="e.g., Ground-glass halo, pleural tag"
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Summary Description
                </label>
                <textarea
                  rows={2}
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="Describe observable nodule density, margins, and surrounding parenchyma..."
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                />
              </div>

              <div className="border-t border-slate-100 pt-3">
                <div className="text-xs font-medium text-slate-700 mb-2.5">
                  Morphology Feature Weights (0–100)
                </div>
                <div className="grid grid-cols-2 gap-x-6 gap-y-2.5 sm:grid-cols-3 text-xs">
                  {(
                    [
                      ['spiculation', 'Spiculation'],
                      ['calcification', 'Calcification'],
                      ['groundGlass', 'Ground-Glass'],
                      ['borderIrregularity', 'Irregularity'],
                      ['vascularConvergence', 'Vascular Conv.'],
                      ['pleuralTagging', 'Pleural Tag'],
                    ] as Array<[keyof MorphologyProfile, string]>
                  ).map(([key, label]) => (
                    <label key={key} className="flex flex-col gap-1">
                      <span className="flex justify-between text-slate-600">
                        <span>{label}</span>
                        <span className="font-mono tabular-nums">{profile[key]}</span>
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={profile[key]}
                        onChange={(e) =>
                          setProfile((prev) => ({ ...prev, [key]: Number(e.target.value) }))
                        }
                        className="accent-sky-600"
                      />
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    resetForm();
                    setShowAddForm(false);
                  }}
                  className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-md bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-700"
                >
                  Save to Data Bank
                </button>
              </div>
            </div>
          </div>
        </form>
      )}

      {/* Search & Filter Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-md border border-slate-200 bg-slate-100 p-0.5">
            {CLASS_FILTERS.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setClassFilter(cat)}
                className={`rounded px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  classFilter === cat
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="inline-flex items-center rounded-md border border-slate-200 bg-slate-100 p-0.5">
            {(['All', 'CT', 'X-Ray'] as const).map((mod) => (
              <button
                key={mod}
                type="button"
                onClick={() => setModalityFilter(mod)}
                className={`rounded px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  modalityFilter === mod
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {mod === 'All' ? 'All Views' : mod}
              </button>
            ))}
          </div>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search cases or pathology..."
            className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none"
          />
        </div>
      </div>

      {/* Main Grid + Selected Case Detail Split */}
      <div className={`grid grid-cols-1 gap-6 ${activeCase ? 'lg:grid-cols-12' : ''}`}>
        <div
          className={`grid grid-cols-1 gap-5 sm:grid-cols-2 ${
            activeCase ? 'lg:col-span-7' : 'lg:grid-cols-3'
          }`}
        >
          {filteredCases.map((refCase) => {
            const isSelected = activeCase?.id === refCase.id;
            return (
              <article
                key={refCase.id}
                onClick={() => onSelectCaseId(isSelected ? null : refCase.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectCaseId(isSelected ? null : refCase.id);
                  }
                }}
                className={`group flex flex-col overflow-hidden rounded-lg border bg-white transition-colors cursor-pointer ${
                  isSelected
                    ? 'border-sky-600 ring-1 ring-sky-600'
                    : 'border-slate-200 hover:border-slate-400'
                }`}
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#06090D]">
                  <ReferenceImage imageUrl={refCase.imageUrl} alt={refCase.title} />
                  {refCase.sampleRoi && (
                    <div
                      style={{
                        top: `${refCase.sampleRoi.box[0] / 10}%`,
                        left: `${refCase.sampleRoi.box[1] / 10}%`,
                        width: `${(refCase.sampleRoi.box[3] - refCase.sampleRoi.box[1]) / 10}%`,
                        height: `${(refCase.sampleRoi.box[2] - refCase.sampleRoi.box[0]) / 10}%`,
                      }}
                      className="pointer-events-none absolute border border-dashed border-sky-400/90 opacity-0 group-hover:opacity-100 transition-opacity"
                    />
                  )}
                </div>

                <div className="flex flex-1 flex-col p-4">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="font-mono font-medium text-slate-700">
                      {refCase.code}
                      {refCase.verifiedByRadiologist ? ' · Verified' : ''}
                    </span>
                    <span>
                      Lung-RADS {refCase.lungRads} · {refCase.modality}
                    </span>
                  </div>

                  <h3 className="mt-1.5 text-base font-semibold text-slate-900 group-hover:text-sky-700 transition-colors">
                    {refCase.title}
                  </h3>

                  <div className="mt-1 text-xs">
                    <span className={`font-medium ${getOutcomeColor(refCase.pathologyOutcome)}`}>
                      Outcome: {refCase.pathologyOutcome}
                    </span>
                    <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
                    <span className="text-slate-600 tabular-nums">{refCase.sizeMm}</span>
                  </div>

                  <p className="mt-2.5 text-xs leading-relaxed text-slate-600 line-clamp-2">
                    {refCase.summary}
                  </p>

                  <div className="mt-auto pt-4 flex items-center justify-between border-t border-slate-100 text-xs">
                    <span className="text-slate-500 truncate">{refCase.anatomicalZone}</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onLoadIntoScanner(refCase);
                      }}
                      className="inline-flex items-center gap-1 font-medium text-sky-700 hover:text-sky-900 whitespace-nowrap shrink-0 ml-2"
                    >
                      Scan Sample
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}

          {filteredCases.length === 0 && (
            <div className="col-span-full rounded-lg border border-dashed border-slate-300 bg-white px-6 py-12 text-center text-sm text-slate-600">
              No reference cases match the current search or filter.
            </div>
          )}
        </div>

        {/* Selected Case Detail Panel */}
        {activeCase && (
          <aside className="lg:col-span-5 lg:sticky lg:top-20 h-fit rounded-lg border border-slate-200 bg-white overflow-hidden">
            <div className="flex items-start justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span className="font-mono font-medium text-slate-800">{activeCase.code}</span>
                  <span aria-hidden="true">·</span>
                  <span>{activeCase.viewLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span>Lung-RADS {activeCase.lungRads}</span>
                </div>
                <h2 className="mt-1 text-lg font-semibold text-slate-900">
                  {activeCase.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onSelectCaseId(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close details"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="relative aspect-square max-h-[280px] w-full bg-[#06090D] flex items-center justify-center overflow-hidden">
              <div className="relative inline-block max-h-full max-w-full">
                <img
                  src={activeCase.imageUrl}
                  alt={activeCase.title}
                  referrerPolicy="no-referrer"
                  className="block max-h-[280px] w-auto max-w-full object-contain"
                />
                {activeCase.sampleRoi && (
                  <div
                    style={{
                      top: `${activeCase.sampleRoi.box[0] / 10}%`,
                      left: `${activeCase.sampleRoi.box[1] / 10}%`,
                      width: `${(activeCase.sampleRoi.box[3] - activeCase.sampleRoi.box[1]) / 10}%`,
                      height: `${(activeCase.sampleRoi.box[2] - activeCase.sampleRoi.box[0]) / 10}%`,
                    }}
                    className="pointer-events-none absolute border-[1.5px] border-dashed border-sky-400"
                  />
                )}
              </div>
            </div>

            <div className="p-5 space-y-5">
              <div className="grid grid-cols-3 gap-3 border-b border-slate-100 pb-4 text-xs">
                <div>
                  <div className="text-slate-500">Pathology Outcome</div>
                  <div className={`mt-0.5 font-semibold ${getOutcomeColor(activeCase.pathologyOutcome)}`}>
                    {activeCase.pathologyOutcome}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Typical Size</div>
                  <div className="mt-0.5 font-mono font-medium text-slate-900 tabular-nums">
                    {activeCase.sizeMm}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Benchmark Risk</div>
                  <div className="mt-0.5 font-mono font-medium text-slate-900 tabular-nums">
                    {activeCase.malignancyBenchmark}
                  </div>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-semibold text-slate-900">Observable Features</h3>
                <ul className="mt-2 space-y-1 text-xs text-slate-600 list-disc pl-4">
                  {activeCase.keyFeatures.map((feat) => (
                    <li key={feat}>{feat}</li>
                  ))}
                </ul>
              </div>

              <div className="text-xs leading-relaxed text-slate-600">
                <span className="font-semibold text-slate-900">Clinical Context: </span>
                {activeCase.pathologyContext}
              </div>

              <div className="text-xs leading-relaxed text-slate-600">
                <span className="font-semibold text-slate-900">Surveillance Guideline: </span>
                {activeCase.followUpGuideline}
              </div>

              <div className="border-t border-slate-100 pt-4">
                <h3 className="text-xs font-semibold text-slate-900 mb-2">
                  Morphological Signature
                </h3>
                <MorphologyRadar
                  activeProfile={activeCase.morphologyProfile}
                  activeLabel={activeCase.code}
                  compact
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onLoadIntoScanner(activeCase)}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-md bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-700 transition-colors"
                >
                  Run in Scanner
                  <ArrowRight className="h-4 w-4" />
                </button>
                {activeCase.isCustom && (
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteCustomCase(activeCase.id);
                      onSelectCaseId(null);
                    }}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 transition-colors"
                    title="Delete custom case"
                    aria-label="Delete custom case"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          </aside>
        )}
      </div>

      {/* Human-in-the-Loop Validation Audit Log */}
      <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-slate-900">
            Radiologist Review & Retraining Log
          </h2>
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            {reviewLogs.length} entries
          </span>
        </div>
        {reviewLogs.length === 0 ? (
          <div className="px-5 py-5 text-xs text-slate-500">
            Confirm, correct, dismiss false positives, or commit validated studies from the Scanner report to log human-in-the-loop feedback here.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-5 py-2.5 font-medium">Time</th>
                  <th className="px-5 py-2.5 font-medium">Study</th>
                  <th className="px-5 py-2.5 font-medium">Action</th>
                  <th className="px-5 py-2.5 font-medium">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {reviewLogs.slice(0, 12).map((entry) => (
                  <tr key={entry.id}>
                    <td className="px-5 py-2.5 font-mono text-slate-500 tabular-nums whitespace-nowrap">
                      {new Date(entry.timestamp).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                      })}
                    </td>
                    <td className="px-5 py-2.5 font-medium text-slate-900 whitespace-nowrap">
                      {entry.studyLabel}
                    </td>
                    <td className="px-5 py-2.5 whitespace-nowrap">
                      {entry.action}
                      {entry.lungRadsAfter ? ` (LR-${entry.lungRadsAfter})` : ''}
                    </td>
                    <td className="px-5 py-2.5 text-slate-600">{entry.note || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* ACR Lung-RADS Reference Scale Table */}
      <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-slate-900">
            ACR Lung-RADS Screening Categories
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
              <tr>
                <th className="px-5 py-2.5 font-medium">Category</th>
                <th className="px-5 py-2.5 font-medium">Descriptor</th>
                <th className="px-5 py-2.5 font-medium">Baseline Malignancy Risk</th>
                <th className="px-5 py-2.5 font-medium">Typical Follow-Up Management</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {LUNG_RADS_GUIDE.map((row) => (
                <tr key={row.category} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                    {row.category}
                  </td>
                  <td className="px-5 py-3 font-medium text-slate-900 whitespace-nowrap">
                    {row.label}
                  </td>
                  <td className="px-5 py-3 font-mono tabular-nums whitespace-nowrap">
                    {row.risk}
                  </td>
                  <td className="px-5 py-3">{row.action}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function ReferenceImage({ imageUrl, alt }: { imageUrl: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-slate-900 text-slate-500">
        <ImageOff className="h-6 w-6" />
      </div>
    );
  }
  return (
    <img
      src={imageUrl}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
    />
  );
}
