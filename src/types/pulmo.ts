export type ScanModality = 'CT' | 'X-Ray' | 'DICOM CT' | 'Auto-Detect';

export type LungRadsCategory = '1' | '2' | '3' | '4A' | '4B' | '4X' | 'N/A';

export type RiskTier =
  | 'Low Risk'
  | 'Indeterminate'
  | 'Moderate Risk'
  | 'Elevated Risk'
  | 'High Suspicion'
  | 'High Risk'
  | 'Non-Lung Image';

export type ReferenceClassification =
  | 'Benign'
  | 'Early Stage'
  | 'High Suspicion';

export type PathologyOutcome = 'Normal' | 'Benign' | 'Malignant' | 'Indeterminate';

export type HeatmapPalette = 'thermal' | 'cyan-amber' | 'viridis';

export interface MorphologyProfile {
  spiculation: number;
  calcification: number;
  groundGlass: number;
  borderIrregularity: number;
  vascularConvergence: number;
  pleuralTagging: number;
}

export interface ReferenceRoiBox {
  label: string;
  box: [number, number, number, number]; // [ymin, xmin, ymax, xmax] scaled 0-1000
}

export interface ReferenceCase {
  id: string;
  code: string;
  title: string;
  modality: 'CT' | 'X-Ray';
  viewLabel: string;
  lungRads: LungRadsCategory;
  classification: ReferenceClassification;
  pathologyOutcome: PathologyOutcome;
  noduleType: string;
  sizeMm: string;
  anatomicalZone: string;
  imageUrl: string;
  summary: string;
  keyFeatures: string[];
  pathologyContext: string;
  followUpGuideline: string;
  malignancyBenchmark: string;
  morphologyProfile: MorphologyProfile;
  sampleRoi?: ReferenceRoiBox;
  isCustom?: boolean;
  verifiedByRadiologist?: boolean;
  createdAt?: string;
}

export interface FeatureAttribution {
  feature: string;
  impact: 'Increases Risk' | 'Reduces Risk' | 'Neutral' | string;
  weight: number; // 0-100 contribution strength
  note: string;
}

export interface ScanFinding {
  id: string;
  label: string;
  location: string;
  sizeEstimateMm: string;
  density: string;
  margin: string;
  suspicionLevel: 'Low' | 'Moderate' | 'High' | string;
  box: [number, number, number, number];
  description: string;
  attributions?: FeatureAttribution[];
  reviewStatus?: 'pending' | 'confirmed' | 'corrected' | 'false_positive';
  reviewerNote?: string;
}

export interface DataBankMatch {
  caseId: string;
  similarityScore: number;
  matchedFeatures: string[];
  clinicalRationale: string;
}

export interface EnsembleModelScore {
  modelName: string;
  focus: string;
  riskScore: number; // 0-100
  confidence: number; // 0-100
  tier: string;
  rationale: string;
}

export interface DualPerspectiveAnalysis {
  localPerspective: {
    summary: string;
    textureFindings: string;
    marginAssessment: string;
    internalAttenuation: string;
    localWeightPercent: number;
  };
  globalPerspective: {
    summary: string;
    anatomicalRelations: string;
    parenchymaBackground: string;
    contralateralSymmetry: string;
    globalWeightPercent: number;
  };
}

export interface ScanAnalysis {
  isValidLungImage: boolean;
  imageQuality: string;
  modalityDetected: string;
  overallRiskTier: RiskTier;
  lungRadsCategory: LungRadsCategory;
  malignancyProbabilityEstimate: number;
  ensembleConfidence?: number;
  ensembleAgreement?: 'High' | 'Moderate' | 'Divergent' | string;
  ensembleBreakdown?: EnsembleModelScore[];
  dualPerspective?: DualPerspectiveAnalysis;
  executiveSummary: string;
  findings: ScanFinding[];
  dataBankMatches: DataBankMatch[];
  morphologyProfile: MorphologyProfile;
  recommendedAction: string;
  limitations: string;
}

export interface ClinicalContext {
  modality: ScanModality;
  patientId?: string;
  scanDate?: string;
  patientAge: string;
  patientSex: string;
  smokingPackYears: string;
  clinicalNotes: string;
}

export interface PreprocessingState {
  denoiseStrength: number; // 0-100
  isolateParenchyma: boolean;
  huWindowLabel: string;
  windowWidth: number;
  windowLevel: number;
  dicomImported?: boolean;
  dicomMeta?: {
    patientId?: string;
    studyDate?: string;
    modality?: string;
    rows?: number;
    cols?: number;
    sliceThicknessMm?: number;
    pixelSpacingMm?: number;
    rescaleSlope?: number;
    rescaleIntercept?: number;
  };
}

export interface ReviewLogEntry {
  id: string;
  timestamp: string;
  studyLabel: string;
  action: 'Confirmed' | 'Corrected' | 'False Positive' | 'Promoted to Data Bank';
  lungRadsBefore?: string;
  lungRadsAfter?: string;
  note: string;
}

export interface ScanHistoryRecord {
  id: string;
  label: string;
  analyzedAt: string;
  thumbnailUrl: string;
  imageName: string;
  modalitySelected: ScanModality;
  clinicalContext: ClinicalContext;
  analysis: ScanAnalysis;
  reviewStatus?: 'pending' | 'reviewed';
  dicomMeta?: PreprocessingState['dicomMeta'];
}

export type ActiveTab = 'scanner' | 'databank' | 'progression' | 'history' | 'demo';
