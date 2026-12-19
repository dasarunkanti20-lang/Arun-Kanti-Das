import fs from 'node:fs';
import path from 'node:path';
import {
  AnalysisHistoryEntry,
  ReportRecord,
} from '../src/types/protein.js';

interface PersistedStore {
  history: AnalysisHistoryEntry[];
  reports: ReportRecord[];
  searchHistory: string[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'proteinfold-store.json');

const DEFAULT_STORE: PersistedStore = {
  history: [],
  reports: [],
  searchHistory: ['P00533', 'P04637', 'P15056', 'P01116'],
};

let memStore: PersistedStore | null = null;

function ensureStore(): PersistedStore {
  if (memStore) return memStore;
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<PersistedStore>;
      memStore = {
        history: Array.isArray(parsed.history) ? parsed.history : [],
        reports: Array.isArray(parsed.reports) ? parsed.reports : [],
        searchHistory: Array.isArray(parsed.searchHistory)
          ? parsed.searchHistory
          : [...DEFAULT_STORE.searchHistory],
      };
      return memStore;
    }
  } catch {
    // Fallback cleanly to fresh in-memory store
  }
  memStore = {
    history: [...DEFAULT_STORE.history],
    reports: [...DEFAULT_STORE.reports],
    searchHistory: [...DEFAULT_STORE.searchHistory],
  };
  return memStore;
}

function flushStore() {
  if (!memStore) return;
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = `${STORE_PATH}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(memStore, null, 2), 'utf-8');
    fs.renameSync(tmp, STORE_PATH);
  } catch {
    // Keep serving from memory if disk is read-only
  }
}

export function getHistory(): AnalysisHistoryEntry[] {
  return [...ensureStore().history].sort(
    (a, b) => new Date(b.analyzedAt).getTime() - new Date(a.analyzedAt).getTime()
  );
}

export function upsertHistoryEntry(entry: AnalysisHistoryEntry): AnalysisHistoryEntry {
  const store = ensureStore();
  const existingIdx = store.history.findIndex((h) => h.id === entry.id);
  if (existingIdx >= 0) {
    store.history[existingIdx] = entry;
  } else {
    store.history.unshift(entry);
    if (store.history.length > 100) store.history = store.history.slice(0, 100);
  }
  flushStore();
  return entry;
}

export function deleteHistoryEntry(id: string): boolean {
  const store = ensureStore();
  const before = store.history.length;
  store.history = store.history.filter((h) => h.id !== id);
  if (store.history.length !== before) {
    flushStore();
    return true;
  }
  return false;
}

export function getReports(): ReportRecord[] {
  return [...ensureStore().reports].sort(
    (a, b) => new Date(b.generatedAt).getTime() - new Date(a.generatedAt).getTime()
  );
}

export function getReportById(id: string): ReportRecord | undefined {
  return ensureStore().reports.find((r) => r.id === id);
}

export function saveReport(report: ReportRecord): ReportRecord {
  const store = ensureStore();
  store.reports.unshift(report);
  if (store.reports.length > 80) store.reports = store.reports.slice(0, 80);
  // Mark latest history item for same protein as having a report
  const hist = store.history.find((h) => h.uniprotId === report.uniprotId);
  if (hist) hist.hasReport = true;
  flushStore();
  return report;
}

export function getSearchHistory(): string[] {
  return ensureStore().searchHistory;
}

export function pushSearchHistory(term: string) {
  const clean = term.trim().toUpperCase();
  if (!clean || clean.length > 40) return;
  const store = ensureStore();
  store.searchHistory = [clean, ...store.searchHistory.filter((t) => t !== clean)].slice(0, 12);
  flushStore();
}

export function clearPersistedData() {
  memStore = {
    history: [],
    reports: [],
    searchHistory: ['P00533'],
  };
  flushStore();
}

// Simple LRU cache for public protein structure payloads (max 16 entries)
interface CachedStructure {
  content: string;
  source: 'alphafold' | 'rcsb' | 'demo_fallback';
  paeRaw: unknown | null;
  isDemoData: boolean;
  cachedAt: number;
}

const structureCache = new Map<string, CachedStructure>();
const MAX_CACHE = 16;

export function getCachedStructure(key: string): CachedStructure | undefined {
  const entry = structureCache.get(key);
  if (!entry) return undefined;
  if (Date.now() - entry.cachedAt > 1000 * 60 * 60) {
    structureCache.delete(key);
    return undefined;
  }
  return entry;
}

export function setCachedStructure(key: string, value: Omit<CachedStructure, 'cachedAt'>) {
  if (structureCache.size >= MAX_CACHE) {
    const oldest = structureCache.keys().next().value;
    if (oldest) structureCache.delete(oldest);
  }
  structureCache.set(key, { ...value, cachedAt: Date.now() });
}

export function clearStructureCache() {
  structureCache.clear();
}
