/**
 * Installing Seiza as an app, from the browser itself: no store involved.
 *
 * Chrome, Edge, and Android offer it through `beforeinstallprompt`, which
 * fires once the page qualifies (it has a manifest: vite.config.ts,
 * appManifest). Kept here, it lets Seiza's own Install button open the
 * browser's dialog. iPhones and iPads have no such event; there it's Share,
 * then Add to Home Screen, so the button says that instead. Anywhere else
 * (a headset's browser, Firefox), or once installed, there's no button.
 */
import { useSyncExternalStore } from "react";

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export type InstallWay = "prompt" | "ios" | null;

let prompt: InstallPromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((l) => l());

/** Opened as an installed app (or from an iPhone's home screen). */
export function standalone(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia?.("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

function isIos(): boolean {
  if (typeof navigator === "undefined") return false;
  // iPadOS asks for the desktop site and calls itself a Mac, with touch.
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
}

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    // Seiza's button opens it, instead of the browser's own banner.
    event.preventDefault();
    prompt = event as InstallPromptEvent;
    changed();
  });
  window.addEventListener("appinstalled", () => {
    prompt = null;
    installed = true;
    changed();
  });
}

export function installWay(): InstallWay {
  if (installed || standalone()) return null;
  if (prompt) return "prompt";
  return isIos() ? "ios" : null;
}

/** Opens the browser's install dialog; resolves whether it was accepted. */
export async function installApp(): Promise<boolean> {
  const event = prompt;
  if (!event) return false;
  // A prompt can be shown once.
  prompt = null;
  changed();
  await event.prompt();
  const { outcome } = await event.userChoice;
  return outcome === "accepted";
}

export function useInstallWay(): InstallWay {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    installWay,
    () => null
  );
}
