/**
 * Seiza's own counted things that only a visitor's device sees (a "track"
 * marked core): a sorbetes bought, the stars looked up at, a constellation
 * read. Counted as themselves, from this list only; anything else claiming
 * to be core is dropped, so no client can make up rows on the dashboard.
 */
export const CORE_TRACK = /^(had\.sorbetes|stars\.look|star\.[a-z][a-z-]{0,23})$/;
