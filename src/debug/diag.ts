import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Tiny on-device event log for diagnosing background behavior. Entries are
 * kept in memory and persisted (debounced) so a log survives iOS killing the
 * app — a gap in timestamps then shows exactly when JS stopped running.
 */

export type DiagEntry = { t: number; msg: string };

const KEY = 'aura.diag';
const MAX = 200;

let entries: DiagEntry[] = [];
let loaded = false;
let saveTimer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((fn) => fn());
}

function scheduleSave() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    void AsyncStorage.setItem(KEY, JSON.stringify(entries)).catch(() => {});
  }, 2000);
}

export async function loadDiag(): Promise<void> {
  if (loaded) return;
  loaded = true;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const prior: DiagEntry[] = raw ? JSON.parse(raw) : [];
    entries = [...prior, ...entries].slice(-MAX);
    emit();
  } catch {
    // corrupt log; start fresh
  }
}

export function diag(msg: string) {
  entries.push({ t: Date.now(), msg });
  if (entries.length > MAX) entries = entries.slice(-MAX);
  scheduleSave();
  emit();
}

export function getDiag(): DiagEntry[] {
  return entries;
}

export function clearDiag() {
  entries = [];
  void AsyncStorage.removeItem(KEY).catch(() => {});
  emit();
}

export function onDiagChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
