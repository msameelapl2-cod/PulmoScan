/**
 * Lightweight browser-side parser for uncompressed Part 10 DICOM (.dcm) files.
 * Extracts thoracic metadata and converts raw pixel values into Hounsfield Units (HU)
 * with standard lung-window rendering.
 */

export interface DicomMetadata {
  patientId?: string;
  studyDate?: string;
  modality?: string;
  rows: number;
  cols: number;
  bitsAllocated: number;
  pixelRepresentation: number;
  rescaleSlope: number;
  rescaleIntercept: number;
  windowCenter?: number;
  windowWidth?: number;
  sliceThicknessMm?: number;
  pixelSpacingMm?: number;
}

export interface ParsedDicom {
  metadata: DicomMetadata;
  huPixels: Float32Array;
  dataUrl: string;
}

function readAscii(view: DataView, offset: number, length: number): string {
  let out = '';
  for (let i = 0; i < length && offset + i < view.byteLength; i++) {
    const code = view.getUint8(offset + i);
    if (code === 0) break;
    out += String.fromCharCode(code);
  }
  return out.trim();
}

function formatDicomDate(raw: string): string {
  if (/^\d{8}$/.test(raw)) {
    return `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`;
  }
  return raw;
}

function parseFirstNumber(raw: string, fallback: number): number {
  const first = raw.split('\\')[0]?.trim();
  const num = Number(first);
  return Number.isFinite(num) ? num : fallback;
}

const LONG_VRS = new Set(['OB', 'OD', 'OF', 'OL', 'OW', 'SQ', 'UC', 'UN', 'UR', 'UT']);

export function isDicomFile(file: File): boolean {
  const lower = file.name.toLowerCase();
  return lower.endsWith('.dcm') || lower.endsWith('.dicom') || file.type === 'application/dicom';
}

export async function parseDicomFile(file: File): Promise<ParsedDicom> {
  const buffer = await file.arrayBuffer();
  const view = new DataView(buffer);

  if (buffer.byteLength < 140) {
    throw new Error('This file is too small to be a valid DICOM image.');
  }

  const magic = readAscii(view, 128, 4);
  if (magic !== 'DICM') {
    throw new Error('Missing DICOM header signature. Please upload a standard Part 10 .dcm file.');
  }

  let offset = 132;
  let explicitVR = true;
  let transferSyntax = '';

  const metadata: DicomMetadata = {
    rows: 0,
    cols: 0,
    bitsAllocated: 16,
    pixelRepresentation: 0,
    rescaleSlope: 1,
    rescaleIntercept: 0,
  };

  let pixelDataOffset = -1;
  let pixelDataLength = 0;

  // Walk DICOM tags safely
  while (offset + 8 <= view.byteLength) {
    const group = view.getUint16(offset, true);
    const element = view.getUint16(offset + 2, true);
    const tagKey = ((group << 16) | element) >>> 0;

    // Group 0x0002 is always Explicit VR Little Endian
    const useExplicit = group === 0x0002 || explicitVR;
    let vr = '';
    let valueLength = 0;
    let valueOffset = 0;

    if (useExplicit) {
      vr = readAscii(view, offset + 4, 2);
      if (LONG_VRS.has(vr)) {
        if (offset + 12 > view.byteLength) break;
        valueLength = view.getUint32(offset + 8, true);
        valueOffset = offset + 12;
      } else {
        valueLength = view.getUint16(offset + 6, true);
        valueOffset = offset + 8;
      }
    } else {
      valueLength = view.getUint32(offset + 4, true);
      valueOffset = offset + 8;
    }

    // Undefined length sequence/pixel data
    if (valueLength === 0xffffffff) {
      if (tagKey === 0x7fe00010) {
        throw new Error(
          'Compressed DICOM transfer syntax detected. Export as uncompressed Little Endian DICOM or PNG/JPEG.'
        );
      }
      // Cannot safely skip arbitrary undefined sequences in minimal parser
      break;
    }

    if (valueOffset + valueLength > view.byteLength) break;

    switch (tagKey) {
      case 0x00020010: {
        transferSyntax = readAscii(view, valueOffset, valueLength);
        if (transferSyntax === '1.2.840.10008.1.2') {
          explicitVR = false;
        } else if (
          transferSyntax &&
          transferSyntax !== '1.2.840.10008.1.2.1' &&
          transferSyntax !== '1.2.840.10008.1.2.1.99'
        ) {
          throw new Error(
            'This DICOM uses a compressed transfer syntax. Please convert to uncompressed DICOM or PNG/JPEG.'
          );
        }
        break;
      }
      case 0x00080020:
        metadata.studyDate = formatDicomDate(readAscii(view, valueOffset, valueLength));
        break;
      case 0x00080060:
        metadata.modality = readAscii(view, valueOffset, valueLength);
        break;
      case 0x00100020:
        metadata.patientId = readAscii(view, valueOffset, valueLength);
        break;
      case 0x00180050: {
        const st = parseFirstNumber(readAscii(view, valueOffset, valueLength), NaN);
        if (Number.isFinite(st)) metadata.sliceThicknessMm = st;
        break;
      }
      case 0x00280010:
        metadata.rows = view.getUint16(valueOffset, true);
        break;
      case 0x00280011:
        metadata.cols = view.getUint16(valueOffset, true);
        break;
      case 0x00280030: {
        const ps = parseFirstNumber(readAscii(view, valueOffset, valueLength), NaN);
        if (Number.isFinite(ps)) metadata.pixelSpacingMm = ps;
        break;
      }
      case 0x00280100:
        metadata.bitsAllocated = view.getUint16(valueOffset, true);
        break;
      case 0x00280103:
        metadata.pixelRepresentation = view.getUint16(valueOffset, true);
        break;
      case 0x00281050: {
        const wc = parseFirstNumber(readAscii(view, valueOffset, valueLength), NaN);
        if (Number.isFinite(wc)) metadata.windowCenter = wc;
        break;
      }
      case 0x00281051: {
        const ww = parseFirstNumber(readAscii(view, valueOffset, valueLength), NaN);
        if (Number.isFinite(ww)) metadata.windowWidth = ww;
        break;
      }
      case 0x00281052:
        metadata.rescaleIntercept = parseFirstNumber(readAscii(view, valueOffset, valueLength), 0);
        break;
      case 0x00281053:
        metadata.rescaleSlope = parseFirstNumber(readAscii(view, valueOffset, valueLength), 1);
        break;
      case 0x7fe00010:
        pixelDataOffset = valueOffset;
        pixelDataLength = valueLength;
        break;
      default:
        break;
    }

    if (pixelDataOffset !== -1) break;
    offset = valueOffset + valueLength;
  }

  if (pixelDataOffset === -1 || metadata.rows <= 0 || metadata.cols <= 0) {
    throw new Error('Could not locate uncompressed pixel data in this DICOM file.');
  }

  const pixelCount = metadata.rows * metadata.cols;
  const huPixels = new Float32Array(pixelCount);

  if (metadata.bitsAllocated === 16) {
    if (pixelDataLength < pixelCount * 2) {
      throw new Error('DICOM 16-bit pixel buffer is truncated.');
    }
    for (let i = 0; i < pixelCount; i++) {
      const raw =
        metadata.pixelRepresentation === 1
          ? view.getInt16(pixelDataOffset + i * 2, true)
          : view.getUint16(pixelDataOffset + i * 2, true);
      huPixels[i] = raw * metadata.rescaleSlope + metadata.rescaleIntercept;
    }
  } else if (metadata.bitsAllocated === 8) {
    for (let i = 0; i < pixelCount && pixelDataOffset + i < view.byteLength; i++) {
      const raw = view.getUint8(pixelDataOffset + i);
      huPixels[i] = raw * metadata.rescaleSlope + metadata.rescaleIntercept;
    }
  } else {
    throw new Error(`Unsupported DICOM bit depth (${metadata.bitsAllocated}-bit).`);
  }

  // Render initial Lung Window (or DICOM default for X-ray)
  const isCT = (metadata.modality || '').toUpperCase().includes('CT');
  const ww = isCT ? 1500 : metadata.windowWidth ?? 2000;
  const wl = isCT ? -600 : metadata.windowCenter ?? 1000;
  const dataUrl = renderHuBufferToDataUrl(huPixels, metadata.cols, metadata.rows, ww, wl);

  return { metadata, huPixels, dataUrl };
}

export function renderHuBufferToDataUrl(
  huPixels: Float32Array,
  width: number,
  height: number,
  windowWidth: number,
  windowLevel: number
): string {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas context unavailable.');

  const imgData = ctx.createImageData(width, height);
  const data = imgData.data;
  const minVal = windowLevel - windowWidth / 2;
  const range = Math.max(1, windowWidth);

  for (let i = 0; i < huPixels.length; i++) {
    const normalized = Math.max(0, Math.min(255, Math.round(((huPixels[i] - minVal) / range) * 255)));
    const p = i * 4;
    data[p] = normalized;
    data[p + 1] = normalized;
    data[p + 2] = normalized;
    data[p + 3] = 255;
  }

  ctx.putImageData(imgData, 0, 0);
  return canvas.toDataURL('image/png');
}
