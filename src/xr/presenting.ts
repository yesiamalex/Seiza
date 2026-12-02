/**
 * Whether a headset session is running, for code outside the canvas that
 * can't reach the XR store (a world's own HUD): App keeps it up to date.
 * In a headset, focusing a page's text box brings the headset's own
 * keyboard up over everything, so such code asks here first.
 */
let presenting = false;

export const xrPresenting = (): boolean => presenting;

export function setXrPresenting(next: boolean): void {
  presenting = next;
}
