import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const ALLOWED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

interface DataBankEntrySummary {
  id: string;
  code: string;
  title: string;
  modality: string;
  lungRads: string;
  classification: string;
  pathologyOutcome: string;
  noduleType: string;
  sizeMm: string;
  keyFeatures: string[];
  morphologyProfile: {
    spiculation: number;
    calcification: number;
    groundGlass: number;
    borderIrregularity: number;
    vascularConvergence: number;
    pleuralTagging: number;
  };
}

interface AnalyzeRequestBody {
  imageBase64?: unknown;
  mimeType?: unknown;
  modality?: unknown;
  patientAge?: unknown;
  smokingPackYears?: unknown;
  patientSex?: unknown;
  clinicalNotes?: unknown;
  preprocessingSummary?: unknown;
  dataBank?: unknown;
}

const ANALYSIS_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    isValidLungImage: {
      type: 'boolean',
      description: 'True only if the uploaded image clearly depicts a human thoracic CT slice, chest radiograph (X-ray), or lung imaging study.',
    },
    imageQuality: {
      type: 'string',
      description: 'One of: Diagnostic, Suboptimal, Non-Diagnostic',
    },
    modalityDetected: {
      type: 'string',
      description: 'Detected imaging modality, e.g., Axial Thoracic CT (Lung Window), PA Chest X-Ray, or Non-Thoracic Image',
    },
    overallRiskTier: {
      type: 'string',
      description: 'One of: Low Risk, Indeterminate, Moderate Risk, High Risk, Non-Lung Image',
    },
    lungRadsCategory: {
      type: 'string',
      description: 'One of: 1, 2, 3, 4A, 4B, 4X, N/A',
    },
    malignancyProbabilityEstimate: {
      type: 'number',
      description: 'Calibrated statistical risk estimate from 0 to 100 based on ensemble visual features and clinical context. 0 if non-lung image.',
    },
    ensembleConfidence: {
      type: 'number',
      description: 'Overall calibrated ensemble confidence score from 0 to 100.',
    },
    ensembleAgreement: {
      type: 'string',
      description: 'Agreement level across the three complementary analysis heads: High, Moderate, or Divergent',
    },
    ensembleBreakdown: {
      type: 'array',
      description: 'Exactly 3 complementary analytical head assessments: (1) Local Texture & Margin Analyzer, (2) Global Anatomical Context Analyzer, (3) ACR Lung-RADS Guideline Stratifier.',
      items: {
        type: 'object',
        properties: {
          modelName: { type: 'string' },
          focus: { type: 'string' },
          riskScore: { type: 'number' },
          confidence: { type: 'number' },
          tier: { type: 'string' },
          rationale: { type: 'string' },
        },
        required: ['modelName', 'focus', 'riskScore', 'confidence', 'tier', 'rationale'],
      },
    },
    dualPerspective: {
      type: 'object',
      description: 'Dual-perspective synthesis separating microscopic local nodule patch features from global thoracic anatomical context.',
      properties: {
        localPerspective: {
          type: 'object',
          properties: {
            summary: { type: 'string' },
            textureFindings: { type: 'string' },
            marginAssessment: { type: 'string' },
            internalAttenuation: { type: 'string' },
            localWeightPercent: { type: 'number' },
          },
          required: ['summary', 'textureFindings', 'marginAssessment', 'internalAttenuation', 'localWeightPercent'],
        },
        globalPerspective: {
          type: 'object',
          properties: {
            summary: { type: 'string' },
            anatomicalRelations: { type: 'string' },
            parenchymaBackground: { type: 'string' },
            contralateralSymmetry: { type: 'string' },
            globalWeightPercent: { type: 'number' },
          },
          required: ['summary', 'anatomicalRelations', 'parenchymaBackground', 'contralateralSymmetry', 'globalWeightPercent'],
        },
      },
      required: ['localPerspective', 'globalPerspective'],
    },
    executiveSummary: {
      type: 'string',
      description: 'Concise 2-3 sentence radiological decision-support summary integrating local, global, and databank retrieval evidence.',
    },
    findings: {
      type: 'array',
      description: 'Localized regions of interest detected in the lung fields. Empty array if normal or non-lung image.',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          label: { type: 'string', description: 'Short anatomical/morphological label, e.g., Part-Solid Nodule' },
          location: { type: 'string', description: 'Specific lung lobe or zone, e.g., Right Upper Lobe (peripheral)' },
          sizeEstimateMm: { type: 'string', description: 'Approximate visual diameter or range in millimeters, e.g., 14–16 mm' },
          density: { type: 'string', description: 'Solid, Part-Solid, Ground-Glass, Calcified, or Cavitary' },
          margin: { type: 'string', description: 'Smooth, Lobulated, Spiculated, Irregular, or Ill-Defined' },
          suspicionLevel: { type: 'string', description: 'Low, Moderate, or High' },
          box: {
            type: 'array',
            description: 'Normalized bounding box [ymin, xmin, ymax, xmax] scaled 0 to 1000 tightly enclosing the finding',
            items: { type: 'number' },
          },
          description: { type: 'string' },
          attributions: {
            type: 'array',
            description: 'Top 3-5 explainable visual features triggering this finding classification',
            items: {
              type: 'object',
              properties: {
                feature: { type: 'string' },
                impact: { type: 'string', description: 'One of: Increases Risk, Reduces Risk, Neutral' },
                weight: { type: 'number', description: 'Contribution strength 0 to 100' },
                note: { type: 'string' },
              },
              required: ['feature', 'impact', 'weight', 'note'],
            },
          },
        },
        required: [
          'id',
          'label',
          'location',
          'sizeEstimateMm',
          'density',
          'margin',
          'suspicionLevel',
          'box',
          'description',
          'attributions',
        ],
      },
    },
    dataBankMatches: {
      type: 'array',
      description: 'Top 3 closest matching reference cases selected ONLY from the provided Reference Data Bank ids.',
      items: {
        type: 'object',
        properties: {
          caseId: { type: 'string', description: 'Exact id of the reference case from the provided data bank' },
          similarityScore: { type: 'number', description: 'Visual morphological similarity score from 0 to 100' },
          matchedFeatures: {
            type: 'array',
            items: { type: 'string' },
          },
          clinicalRationale: { type: 'string' },
        },
        required: ['caseId', 'similarityScore', 'matchedFeatures', 'clinicalRationale'],
      },
    },
    morphologyProfile: {
      type: 'object',
      properties: {
        spiculation: { type: 'number' },
        calcification: { type: 'number' },
        groundGlass: { type: 'number' },
        borderIrregularity: { type: 'number' },
        vascularConvergence: { type: 'number' },
        pleuralTagging: { type: 'number' },
      },
      required: [
        'spiculation',
        'calcification',
        'groundGlass',
        'borderIrregularity',
        'vascularConvergence',
        'pleuralTagging',
      ],
    },
    recommendedAction: {
      type: 'string',
      description: 'Follow-up recommendation aligned with ACR Lung-RADS guidelines.',
    },
    limitations: {
      type: 'string',
      description: 'Explicit screening caveats and requirement for formal radiologist review.',
    },
  },
  required: [
    'isValidLungImage',
    'imageQuality',
    'modalityDetected',
    'overallRiskTier',
    'lungRadsCategory',
    'malignancyProbabilityEstimate',
    'ensembleConfidence',
    'ensembleAgreement',
    'ensembleBreakdown',
    'dualPerspective',
    'executiveSummary',
    'findings',
    'dataBankMatches',
    'morphologyProfile',
    'recommendedAction',
    'limitations',
  ],
};

function sanitizeString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function sanitizeDataBank(raw: unknown): DataBankEntrySummary[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, 30)
    .map((entry) => {
      const e = entry as Record<string, unknown>;
      const profile = (e.morphologyProfile ?? {}) as Record<string, unknown>;
      return {
        id: sanitizeString(e.id, 64),
        code: sanitizeString(e.code, 32),
        title: sanitizeString(e.title, 120),
        modality: sanitizeString(e.modality, 32),
        lungRads: sanitizeString(e.lungRads, 16),
        classification: sanitizeString(e.classification, 64),
        pathologyOutcome: sanitizeString(e.pathologyOutcome, 32) || 'Indeterminate',
        noduleType: sanitizeString(e.noduleType, 64),
        sizeMm: sanitizeString(e.sizeMm, 32),
        keyFeatures: Array.isArray(e.keyFeatures)
          ? e.keyFeatures.slice(0, 8).map((f) => sanitizeString(f, 80))
          : [],
        morphologyProfile: {
          spiculation: Number(profile.spiculation) || 0,
          calcification: Number(profile.calcification) || 0,
          groundGlass: Number(profile.groundGlass) || 0,
          borderIrregularity: Number(profile.borderIrregularity) || 0,
          vascularConvergence: Number(profile.vascularConvergence) || 0,
          pleuralTagging: Number(profile.pleuralTagging) || 0,
        },
      };
    })
    .filter((item) => item.id.length > 0);
}

function extractGeminiError(err: unknown): { status: number; message: string } {
  const anyErr = err as { status?: number; code?: number; message?: string };
  const rawMessage =
    typeof anyErr?.message === 'string'
      ? anyErr.message
      : 'Analysis failed due to an unexpected error.';
  const statusCandidate = Number(anyErr?.status || anyErr?.code);
  const status =
    Number.isFinite(statusCandidate) && statusCandidate >= 400 && statusCandidate < 600
      ? statusCandidate
      : 500;

  if (rawMessage.includes('API_KEY_INVALID') || rawMessage.includes('PERMISSION_DENIED')) {
    return {
      status: 403,
      message: 'API key validation failed. Please verify the API key configured in Settings > Secrets.',
    };
  }
  if (rawMessage.includes('RESOURCE_EXHAUSTED') || status === 429) {
    return {
      status: 429,
      message: 'Screening quota reached for this API key. Please try again shortly or check Settings > Secrets.',
    };
  }
  return { status, message: rawMessage };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', apiConfigured: Boolean(process.env.GEMINI_API_KEY) });
  });

  app.post('/api/analyze', async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({
          error: 'GEMINI_API_KEY is not configured on the server. Please check Settings > Secrets.',
        });
        return;
      }

      const body = (req.body ?? {}) as AnalyzeRequestBody;
      const imageBase64Raw = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
      const mimeType = sanitizeString(body.mimeType, 40).toLowerCase();

      if (!imageBase64Raw || !ALLOWED_MIME_TYPES.has(mimeType)) {
        res.status(400).json({
          error: 'Please provide a valid lung scan image (PNG, JPEG, WebP, or GIF).',
        });
        return;
      }

      const base64Data = imageBase64Raw.includes(',')
        ? imageBase64Raw.slice(imageBase64Raw.indexOf(',') + 1)
        : imageBase64Raw;

      if (base64Data.length < 100 || base64Data.length > 14_000_000) {
        res.status(400).json({
          error: 'Image payload size is invalid. Please upload an image under 10 MB.',
        });
        return;
      }

      const modality = sanitizeString(body.modality, 40) || 'Auto-Detect';
      const patientAge = sanitizeString(body.patientAge, 16);
      const smokingPackYears = sanitizeString(body.smokingPackYears, 24);
      const patientSex = sanitizeString(body.patientSex, 24);
      const clinicalNotes = sanitizeString(body.clinicalNotes, 600);
      const preprocessingSummary = sanitizeString(body.preprocessingSummary, 240);
      const dataBank = sanitizeDataBank(body.dataBank);

      const contextLines: string[] = [`Expected/selected modality: ${modality}`];
      if (preprocessingSummary) contextLines.push(`Applied preprocessing pipeline: ${preprocessingSummary}`);
      if (patientAge) contextLines.push(`Patient age: ${patientAge} years`);
      if (patientSex) contextLines.push(`Sex: ${patientSex}`);
      if (smokingPackYears) contextLines.push(`Smoking history: ${smokingPackYears} pack-years`);
      if (clinicalNotes) contextLines.push(`Clinical notes: ${clinicalNotes}`);

      const prompt = [
        'Perform a dual-perspective thoracic radiology decision-support analysis on the attached image.',
        '',
        '1) Validity check: Confirm if this clearly shows a human thoracic CT slice or chest radiograph (X-ray). If NOT, set isValidLungImage=false, overallRiskTier="Non-Lung Image", lungRadsCategory="N/A", malignancyProbabilityEstimate=0, findings=[].',
        '',
        '2) Dual-Perspective Analysis:',
        '- LOCAL PERSPECTIVE (fine-grained patch view): Inspect microscopic nodule textures, margin sharpness, spiculation, lobulation, internal attenuation (solid core vs ground-glass halo vs calcification vs cavitation).',
        '- GLOBAL PERSPECTIVE (full thoracic anatomical view): Evaluate lobe location (remember: patient RIGHT lung is on viewer LEFT side), proximity to pleura/fissures, vascular convergence, contralateral symmetry, and background parenchyma (clear vs emphysema/fibrosis).',
        '- Set localWeightPercent and globalWeightPercent so they sum to 100 reflecting how much each perspective drove the final impression.',
        '',
        '3) Localization & Explainable Feature Attributions:',
        '- Return tight normalized bounding boxes [ymin, xmin, ymax, xmax] scaled 0 to 1000 for each suspicious or notable lesion.',
        '- For each finding, supply 3-4 concise explainable `attributions` listing the exact visual features (e.g., Corona radiata spiculation, Ground-glass halo, Dense central calcification, Pleural tethering) that increased or reduced risk, with strength weight 0-100.',
        '',
        '4) Ensemble Risk Stratification (3 complementary perspectives):',
        '- Provide exactly 3 `ensembleBreakdown` items:',
        '  a. "Local Texture & Margin Analyzer" (focus: Microscopic lesion texture, core density & border irregularity)',
        '  b. "Global Anatomical Context Analyzer" (focus: Lobar distribution, vascular/pleural relations & symmetry)',
        '  c. "ACR Lung-RADS Guideline Stratifier" (focus: Size thresholds, nodule class & clinical risk factors)',
        '- Compute calibrated `ensembleConfidence` (0-100), `ensembleAgreement` (High / Moderate / Divergent), and final `malignancyProbabilityEstimate` (0-100).',
        '',
        '5) Similarity-Based Databank Retrieval:',
        '- Select the top 3 closest historical matches ONLY from these exact Reference Data Bank `id` values:',
        JSON.stringify(dataBank, null, 2),
        '',
        'Clinical context supplied:',
        ...contextLines,
        '',
        'Respond strictly in the requested JSON schema. Be objective, clinically grounded, and concise.',
      ].join('\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction:
          'You are an objective thoracic radiology clinical decision-support engine. Perform dual-perspective (local texture + global anatomical context) lung nodule screening aligned with ACR Lung-RADS criteria. Provide calibrated ensemble scores, tight normalized bounding boxes, explainable visual feature attributions, and similarity matches grounded strictly in observable image features and the provided Reference Data Bank. Never fabricate lesions on normal scans.',
        input: [
          {
            type: 'image',
            mime_type: mimeType as 'image/png' | 'image/jpeg' | 'image/webp' | 'image/gif',
            data: base64Data,
          },
          {
            type: 'text',
            text: prompt,
          },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: ANALYSIS_RESPONSE_SCHEMA,
        },
        generation_config: {
          thinking_level: 'low',
        },
        store: false,
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({
          error: 'The screening model returned an empty response. Please try again.',
        });
        return;
      }

      const parsed = JSON.parse(rawText);
      res.json({ analysis: parsed, analyzedAt: new Date().toISOString() });
    } catch (err) {
      const { status, message } = extractGeminiError(err);
      console.error('[/api/analyze error]', message);
      res.status(status).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PulmoScan server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
