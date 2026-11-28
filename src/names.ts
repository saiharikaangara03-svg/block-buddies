// Leaderboard names: players type their own, up to 10 letters.
//
// The leaderboard is public and a young kid reads it, so a name must pass
// two checks before it's saved:
//   1. Only letters, numbers and spaces, 1–10 characters long.
//   2. No rude words — even sneaky spellings like "b4d" or "B A D".
//
// The same rules live in firestore.rules (the server "bouncer"), so nobody can
// skip these checks by editing the game code in their browser.
// If you add a word to BLOCKED here, add it to the list in firestore.rules too.

export const NAME_MAX = 10;

/** Letters, numbers and spaces only. */
const ALLOWED = /^[A-Za-z0-9 ]+$/;

// Checked as "contains", after squashing spaces and swapping look-alike
// numbers for letters. Keep it to words that rarely hide inside normal names.
export const BLOCKED = [
  'fuck', 'fuk', 'shit', 'bitch', 'cunt', 'dick', 'cock', 'pussy', 'penis', 'vagina',
  'boob', 'tits', 'slut', 'whore', 'porn', 'sex', 'nazi', 'hitler', 'rape', 'fag',
  'nigg', 'retard', 'bastard', 'wank', 'twat', 'piss', 'asshole', 'kkk', 'stupid', 'idiot',
];

/** Hero colours (also the colour chip shown next to a name). */
export const HERO_COLORS = ['#ff8c1a', '#3a7bd5', '#52c41a', '#e85d75', '#b65cff'];

/** Tidy what was typed: drop odd characters, squash double spaces, cut to 10. */
export function cleanName(raw: string): string {
  return raw
    .replace(/[^A-Za-z0-9 ]/g, '')
    .replace(/ {2,}/g, ' ')
    .slice(0, NAME_MAX);
}

/** Turn "B 4 D" into "bad" so look-alike spellings are caught too. */
function squash(name: string): string {
  return name
    .toLowerCase()
    .replace(/ /g, '')
    .replace(/0/g, 'o')
    .replace(/1/g, 'i')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/5/g, 's')
    .replace(/7/g, 't')
    .replace(/8/g, 'b');
}

export type NameProblem = 'empty' | 'letters' | 'rude' | null;

/** Returns what's wrong with a name, or null if it's fine to save. */
export function checkName(name: string): NameProblem {
  const n = name.trim();
  if (n.length === 0) return 'empty';
  if (n.length > NAME_MAX || !ALLOWED.test(n)) return 'letters';
  const s = squash(n);
  if (BLOCKED.some((w) => s.includes(w))) return 'rude';
  return null;
}
