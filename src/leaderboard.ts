// Reading and saving scores in the "scores" collection on Firestore.
//
// Every score is one small document:
//   { name: 'Likhith', color: '#ff8c1a', score: 42, createdAt: <server time> }
//
// Older scores (from before names could be typed) have `first` + `second`
// words instead of `name` — we join those so they still show up.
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

const COLLECTION = 'scores';
const TIMEOUT_MS = 8000;

export const useMock = new URLSearchParams(location.search).has('mock');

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
const mockScores: ScoreEntry[] = [
  { id: 'm1', name: 'Turbo Ninja', color: '#52c41a', score: 158 },
  { id: 'm2', name: 'Likhith', color: '#3a7bd5', score: 99 },
  { id: 'm3', name: 'Mega Frost', color: '#e85d75', score: 61 },
  { id: 'm4', name: 'Harika', color: '#b65cff', score: 44 },
  { id: 'm5', name: 'Super Splat', color: '#ff8c1a', score: 12 },
];

// ---------- public functions ----------

export async function fetchTopScores(count = 10): Promise<ScoreEntry[]> {
  if (useMock) {
    return [...mockScores].sort((a, b) => b.score - a.score).slice(0, count);
  }
  // Firebase code is loaded only when it's first needed, so the game itself
  // starts faster (the browser downloads it in the background).
  const [{ db }, fs] = await Promise.all([import('./firebase'), import('firebase/firestore/lite')]);
  const q = fs.query(fs.collection(db, COLLECTION), fs.orderBy('score', 'desc'), fs.limit(count));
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
export async function submitScore(entry: NewScore): Promise<string> {
  if (useMock) {
    const id = `m${Date.now()}`;
    mockScores.push({ id, ...entry });
    return id;
  }
  const [{ db }, fs] = await Promise.all([import('./firebase'), import('firebase/firestore/lite')]);
  const ref = await withTimeout(
    fs.addDoc(fs.collection(db, COLLECTION), {
      name: entry.name,
      color: entry.color,
      score: Math.floor(entry.score),
      // The server stamps the time, so nobody can fake it (the rules check this).
      createdAt: fs.serverTimestamp(),
    }),
  );
  return ref.id;
}
