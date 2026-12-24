// Reading and saving scores in the "scores" collection on Firestore.
//
// Every score is one small document:
//   { name: 'Likhith', color: '#ff8c1a', score: 42, createdAt: <server time> }
//
// Older scores (from before names could be typed) have `first` + `second`
// words instead of `name` — we join those so they still show up.
//
// Easy and Hard scores live in two separate lists ("collections") so each
// mode has its own fair Top 10: `scores` (Easy — the original list) and `scoresHard`.
//
// Add "?mock" to the page URL (http://localhost:5173/?mock) to use a pretend
// in-memory leaderboard instead — handy for testing without touching real data.

export interface ScoreEntry {
  id: string;
  name: string;
  color: string;
  score: number;
}

export type NewScore = Omit<ScoreEntry, 'id'>;

import type { Mode } from './config';

const COLLECTION: Record<Mode, string> = { easy: 'scores', hard: 'scoresHard' };
const TIMEOUT_MS = 8000;

// (VITE_PREVIEW is only set when building a stand-alone preview copy.)
export const useMock = import.meta.env.VITE_PREVIEW === '1' || new URLSearchParams(location.search).has('mock');

/** Fail instead of spinning forever when the network is slow or offline. */
function withTimeout<T>(promise: Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), TIMEOUT_MS);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

// ---------- pretend leaderboard for ?mock ----------
const mockScores: Record<Mode, ScoreEntry[]> = { easy: [
  { id: 'm1', name: 'Turbo Ninja', color: '#52c41a', score: 158 },
  { id: 'm2', name: 'Likhith', color: '#3a7bd5', score: 99 },
  { id: 'm3', name: 'Mega Frost', color: '#e85d75', score: 61 },
  { id: 'm4', name: 'Harika', color: '#b65cff', score: 44 },
  { id: 'm5', name: 'Super Splat', color: '#ff8c1a', score: 12 },
], hard: [
  { id: 'h1', name: 'Harika', color: '#b65cff', score: 240 },
  { id: 'h2', name: 'Goo Hunter', color: '#e85d75', score: 131 },
] };

// ---------- public functions ----------

export async function fetchTopScores(mode: Mode, count = 10): Promise<ScoreEntry[]> {
  if (useMock) {
    return [...mockScores[mode]].sort((a, b) => b.score - a.score).slice(0, count);
  }
  // Firebase code is loaded only when it's first needed, so the game itself
  // starts faster (the browser downloads it in the background).
  const [{ db }, fs] = await Promise.all([import('./firebase'), import('firebase/firestore/lite')]);
  const q = fs.query(fs.collection(db, COLLECTION[mode]), fs.orderBy('score', 'desc'), fs.limit(count));
  const snap = await withTimeout(fs.getDocs(q));
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      name: String(data.name ?? `${data.first ?? ''} ${data.second ?? ''}`).trim(),
      color: String(data.color ?? '#ffffff'),
      score: Number(data.score ?? 0),
    };
  });
}

/** Saves a score and returns its new id (used to highlight "that's you!"). */
export async function submitScore(mode: Mode, entry: NewScore): Promise<string> {
  if (useMock) {
    const id = `m${Date.now()}`;
    mockScores[mode].push({ id, ...entry });
    return id;
  }
  const [{ db }, fs] = await Promise.all([import('./firebase'), import('firebase/firestore/lite')]);
  const ref = await withTimeout(
    fs.addDoc(fs.collection(db, COLLECTION[mode]), {
      name: entry.name,
      color: entry.color,
      score: Math.floor(entry.score),
      // The server stamps the time, so nobody can fake it (the rules check this).
      createdAt: fs.serverTimestamp(),
    }),
  );
  return ref.id;
}

/**
 * Why a save failed, in words the game can show.
 *  - 'rules'   : Firestore said no (permission-denied). Usually the latest
 *                firestore.rules haven't been deployed yet — run `firebase deploy`.
 *  - 'offline' : timed out or no internet.
 */
export function saveErrorKind(err: unknown): 'rules' | 'offline' {
  const code = (err as { code?: string } | null)?.code ?? '';
  return code.includes('permission-denied') ? 'rules' : 'offline';
}
