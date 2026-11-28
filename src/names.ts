// Preset words for leaderboard names.
// Players build a name from these buttons instead of typing, so nobody can
// put rude words on a board a young kid reads.
//
// IMPORTANT: firestore.rules has the same three lists. If you change a word
// here, change it there too — the rules reject any name not on their list.

export const FIRST_WORDS = ['Captain', 'Super', 'Turbo', 'Mega'];
export const SECOND_WORDS = ['Splat', 'Ninja', 'Blaster', 'Frost'];

/** Hero colours (also the colour chip shown next to a name). */
export const HERO_COLORS = ['#ff8c1a', '#3a7bd5', '#52c41a', '#e85d75', '#b65cff'];
