/**
 * Whether an Escape press is free for a room mode to use (putting an
 * instrument away, sheathing a weapon, getting off a ride): no menu,
 * popover, or dialog is open for it to close first. One step back a press,
 * as games do: an open Band menu closes, then the next Escape puts the
 * guitar down, rather than both at once.
 *
 * Read from the page as the key arrives, before React redraws: whatever
 * closes on this same press is still there, whichever listener runs first.
 */
export function escapeIsFree(): boolean {
  if (typeof document === "undefined") return true;
  return !document.querySelector('.seiza-popover, [role="dialog"], [aria-modal="true"]');
}

/** An Escape press for a room mode: Escape alone, not in a text field, and
 *  nothing open for it to close first (escapeIsFree). */
export function freeEscape(e: KeyboardEvent): boolean {
  if (e.key !== "Escape" || e.ctrlKey || e.metaKey || e.altKey) return false;
  const t = e.target as HTMLElement | null;
  if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return false;
  return escapeIsFree();
}
