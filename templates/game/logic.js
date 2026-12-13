// __TITLE__: the rules. No DOM in this file: pure functions on a plain, JSON-safe state
// object (it is saved as is). Pass `rng` in, so tests can fix the random choices.
//
// TEMPLATE: the example game below is "tap the lit square". Replace it with the real rules.

export const SIZE = 4;
const CELLS = SIZE * SIZE;

/** A random cell other than `not`. */
function pick(rng, not) {
  const i = Math.floor(rng() * (CELLS - 1));
  return not >= 0 && i >= not ? i + 1 : i;
}

export function newGame(rng = Math.random) {
  return { lit: pick(rng, -1), score: 0, moves: 0, over: false };
}

/** Tap a cell: the lit one scores and lights another, any other ends the game. */
export function tap(state, cell, rng = Math.random) {
  if (state.over) return state;
  const moves = state.moves + 1;
  if (cell !== state.lit) return { ...state, moves, over: true };
  return { ...state, moves, score: state.score + 1, lit: pick(rng, state.lit) };
}

/** Is `s` a game this version can resume? (A save from a bug or an old shape is not.) */
export function isValidState(s) {
  return (
    !!s &&
    Number.isInteger(s.lit) && s.lit >= 0 && s.lit < CELLS &&
    Number.isInteger(s.score) && Number.isInteger(s.moves) &&
    typeof s.over === 'boolean'
  );
}
