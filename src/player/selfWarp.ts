/**
 * Moving this visitor somewhere, from anywhere in the scene: the app hands
 * in its warp (App), and a place that sends you somewhere (the beach's pier,
 * launching you in its bangka) calls it. World modules get the same warp as
 * a prop; this is for the built-in scenery, which doesn't.
 */
let warp: ((at: [number, number, number]) => void) | null = null;

export function registerSelfWarp(fn: typeof warp): void {
  warp = fn;
}

export function warpSelf(at: [number, number, number]): void {
  warp?.(at);
}
