// What a commit says in "What's new". Shared: build.mjs reads the history
// with it at deploy, and the page imports the same file (copied to
// public/news.mjs) for commits made since.
//
// Commit messages are written for contributors, and most changes are too
// small to announce. So a commit is news only when its message has a line
// written for visitors:
//
//   News: Look up on a clear night and find the real constellations.
//
// It's tagged "New" on a feature and "Better" on anything else.

/** A commit's whole message → { tag: "new" | "better", text }, or null when it has no "News:" line. */
export function item(message) {
  const text = /^News:[ \t]*(\S.*)$/m.exec(String(message ?? ""))?.[1].trim();
  if (!text) return null;
  return { tag: /^feat\b/.test(message) ? "new" : "better", text: /[.!?]$/.test(text) ? text : `${text}.` };
}
