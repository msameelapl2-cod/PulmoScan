import type { ReferenceCase, ReviewLogEntry, ScanHistoryRecord } from '../types/pulmo';

const CUSTOM_CASES_KEY = 'pulmoscan.customReferenceCases.v1';
const HISTORY_KEY = 'pulmoscan.scanHistory.v1';
const REVIEW_LOG_KEY = 'pulmoscan.reviewLog.v1';
const MAX_HISTORY_ITEMS = 25;
const MAX_REVIEW_LOGS = 50;

export function loadCustomReferenceCases(): ReferenceCase[] {
  try {
    const raw = window.localStorage.getItem(CUSTOM_CASES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomReferenceCases(cases: ReferenceCase[]): void {
  try {
    window.localStorage.setItem(CUSTOM_CASES_KEY, JSON.stringify(cases));
  } catch {
    if (cases.length > 1) {
      saveCustomReferenceCases(cases.slice(0, -1));
    }
  }
}

export function loadScanHistory(): ScanHistoryRecord[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveScanHistory(records: ScanHistoryRecord[]): void {
  const trimmed = records.slice(0, MAX_HISTORY_ITEMS);
  try {
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(trimmed));
  } catch {
    if (trimmed.length > 1) {
      saveScanHistory(trimmed.slice(0, -1));
    }
  }
}

export function loadReviewLogs(): ReviewLogEntry[] {
  try {
    const raw = window.localStorage.getItem(REVIEW_LOG_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveReviewLogs(logs: ReviewLogEntry[]): void {
  try {
    window.localStorage.setItem(REVIEW_LOG_KEY, JSON.stringify(logs.slice(0, MAX_REVIEW_LOGS)));
  } catch {
    // Ignore quota errors on log archive
  }
}
