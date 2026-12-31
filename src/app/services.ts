// 폰 저장소, 계산 일꾼, 새 회차 받기
import { Preferences } from '@capacitor/preferences';
import config from '../config.json';
import bundled from '../data/draws.json';
import { isValidNumbers, mergeNewDraws, type Draw, type DrawFile } from '../lib/data.ts';
import { runJob, type Job, type JobResult } from '../lib/engine.ts';
import EngineWorker from '../lib/worker.ts?worker&inline';

const bundledFile: DrawFile = bundled;
export const isSample = bundledFile.sample;
export const dataUrl: string = config.dataUrl;

// ---- 저장 ----

const KEYS = { conditions: 'conditions', saved: 'saved', extraDraws: 'extraDraws' } as const;

async function read(key: string): Promise<unknown> {
  try {
    const { value } = await Preferences.get({ key });
    return value === null ? null : JSON.parse(value);
  } catch {
    return null;
  }
}

async function write(key: string, value: unknown): Promise<boolean> {
  try {
    await Preferences.set({ key, value: JSON.stringify(value) });
    return true;
  } catch {
    return false;
  }
}

export interface Saved {
  id: string;
  /** 이 번호로 확인할 회차 */
  round: number;
  /** 그 회차의 추첨일 */
  drawDate: string;
  savedAt: string;
  games: number[][];
}

function isSaved(v: unknown): v is Saved {
  const s = v as Saved;
  return (
    typeof v === 'object' &&
    v !== null &&
    typeof s.id === 'string' &&
    Number.isInteger(s.round) &&
    typeof s.drawDate === 'string' &&
    typeof s.savedAt === 'string' &&
    Array.isArray(s.games) &&
    s.games.length > 0 &&
    s.games.every(isValidNumbers)
  );
}

export const loadConditions = () => read(KEYS.conditions);
export const saveConditions = (v: unknown) => write(KEYS.conditions, v);

export async function loadSaved(): Promise<Saved[]> {
  const raw = await read(KEYS.saved);
  return Array.isArray(raw) ? raw.filter(isSaved) : [];
}
export const storeSaved = (v: Saved[]) => write(KEYS.saved, v);

// ---- 당첨번호 ----

/** 앱에 든 데이터에, 전에 받아 둔 새 회차를 붙인다. */
export async function loadDraws(): Promise<Draw[]> {
  return mergeNewDraws(bundledFile.draws, await read(KEYS.extraDraws));
}

/** 설정 파일에 주소가 있을 때만 새 회차를 받는다. 실패하면 가진 데이터를 그대로 쓴다. */
export async function fetchNewDraws(current: Draw[]): Promise<Draw[]> {
  if (!dataUrl) return current;
  try {
    const res = await fetch(dataUrl, { cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return current;
    const file = (await res.json()) as Partial<DrawFile>;
    if (file.sample) return current;
    const merged = mergeNewDraws(current, file.draws);
    if (merged !== current) await write(KEYS.extraDraws, merged.slice(bundledFile.draws.length));
    return merged;
  } catch {
    return current;
  }
}

// ---- 계산 ----

let worker: Worker | null = null;
let nextId = 1;
const waiting = new Map<number, { resolve: (r: JobResult) => void; reject: (e: Error) => void }>();

function getWorker(): Worker {
  if (worker) return worker;
  const w = new EngineWorker();
  w.onmessage = (e: MessageEvent<{ id: number; result?: JobResult; error?: string }>) => {
    const job = waiting.get(e.data.id);
    waiting.delete(e.data.id);
    if (e.data.result) job?.resolve(e.data.result);
    else job?.reject(new Error(e.data.error));
  };
  w.onerror = () => {
    for (const job of waiting.values()) job.reject(new Error('worker'));
    waiting.clear();
    worker = null;
  };
  worker = w;
  return w;
}

export async function calculate(job: Job): Promise<JobResult> {
  try {
    return await new Promise<JobResult>((resolve, reject) => {
      const w = getWorker();
      const id = nextId++;
      waiting.set(id, { resolve, reject });
      w.postMessage({ id, job });
    });
  } catch {
    // 일꾼을 못 쓰는 환경에서는 직접 계산한다
    await new Promise((r) => setTimeout(r, 50));
    return runJob(job);
  }
}
