/**
 * Whether a video link will play on a panel in the world, and if not, why,
 * in words a person can act on. A world video (WorldObjects.tsx) is drawn
 * as a WebGL texture, which a browser allows only for a video its host lets
 * other sites use (CORS), so most links that open fine in a tab still fail
 * here, and the browser's own error says nothing more than "not supported".
 *
 * Every check runs in this browser, against the link's own host: nothing
 * goes through Seiza's servers (no proxying, so no bandwidth or request
 * costs), and nothing is fetched beyond a video's first bytes and a HEAD.
 */

export type VideoProblem =
  /** Not an https address (the room refuses anything else). */
  | "not-https"
  /** The host doesn't let other sites show it (no CORS headers). */
  | "blocked"
  /** Nothing answered at that address. */
  | "unreachable"
  /** A web page (a share page, a player), not the video file. */
  | "not-video"
  /** Gone, private, or the link has expired. */
  | "not-found"
  /** Reached, and a video, but this browser can't play it: its format
   *  (iPhone "High Efficiency" HEVC, ProRes, .mov), or a server Safari
   *  can't stream from (no byte-range requests). */
  | "format"
  /** Nothing playable arrived in time. */
  | "timeout";

/** What to tell someone, English and Japanese. */
export function videoProblemText(problem: VideoProblem): [string, string] {
  switch (problem) {
    case "not-https":
      return ["Use an https:// link: the room only shows videos from secure addresses.", "https:// のリンクを使ってください。安全なアドレスの動画だけを表示できます。"];
    case "blocked":
      return [
        "This site doesn't let other sites show its videos (no CORS), or the link opens a web page rather than the file. Use a direct link to the .mp4 on a host that allows it, such as a Cloudflare R2 or S3 bucket with CORS on, or a CDN.",
        "このサイトは、ほかのサイトでの動画表示を許可していない(CORSなし)か、リンクが動画ファイルではなくウェブページです。CORSを有効にしたCloudflare R2やS3、CDNなどにある.mp4への直接リンクを使ってください。",
      ];
    case "unreachable":
      return ["Nothing answered at that address. Check the link opens in a new tab.", "そのアドレスから応答がありません。新しいタブで開けるか確認してください。"];
    case "not-video":
      return [
        "That's a web page, not the video file. Use the direct link to the .mp4 (Google Drive, Dropbox and YouTube share pages won't work).",
        "それは動画ファイルではなくウェブページです。.mp4への直接リンクを使ってください(Google Drive、Dropbox、YouTubeの共有ページは使えません)。",
      ];
    case "not-found":
      return ["The video isn't there, is private, or the link has expired.", "動画が見つからないか、非公開か、リンクの期限が切れています。"];
    case "format":
      return [
        "This browser can't play it. Use an MP4 in H.264 with AAC sound (iPhone “High Efficiency” HEVC and .mov files don't play everywhere), on a server that supports streaming (byte ranges: Safari needs them).",
        "このブラウザでは再生できません。H.264(音声AAC)のMP4を使ってください(iPhoneの「高効率」HEVCや.movはどこでも再生できるとは限りません)。サーバーはストリーミング(バイト範囲リクエスト)対応が必要です(Safariで必須)。",
      ];
    case "timeout":
      return [
        "It took too long to start. The file may be very large, or the server can't stream it (Safari needs byte-range requests). An MP4 saved for the web (“fast start”) starts sooner.",
        "再生の開始に時間がかかりすぎました。ファイルが大きすぎるか、サーバーがストリーミングに対応していない可能性があります(Safariはバイト範囲リクエストが必要)。Web用(ファストスタート)のMP4なら早く始まります。",
      ];
  }
}

/** Sites whose links are pages with a player, never the file itself. */
const SHARE_PAGES = /(^|\.)(drive\.google\.com|docs\.google\.com|dropbox\.com|youtube\.com|youtu\.be|vimeo\.com|onedrive\.live\.com|1drv\.ms|sharepoint\.com|icloud\.com|facebook\.com|instagram\.com|tiktok\.com)$/i;

/** A share page's link (Google Drive, Dropbox, YouTube…): a page with a
 *  player, never the video file, whatever it says it's of. */
export function isSharePage(url: string): boolean {
  try {
    const { hostname, searchParams } = new URL(url);
    // Dropbox's file host serves the file; a dropbox.com link is a page
    // (even ending in .mp4) unless it asks for the file (raw=1 or dl=1).
    if (/dl\.dropboxusercontent\.com$/i.test(hostname)) return false;
    if (/(^|\.)dropbox\.com$/i.test(hostname)) return searchParams.get("raw") !== "1" && searchParams.get("dl") !== "1";
    return SHARE_PAGES.test(hostname);
  } catch {
    return false;
  }
}

export function isHttps(url: string): boolean {
  try {
    return new URL(url).protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * Why a video that wouldn't load didn't: asks its host directly. A HEAD in
 * CORS mode tells blocked from not-found from a web page; when even that is
 * refused, one in no-cors mode tells a host that's there (so: CORS) from
 * one that isn't.
 */
export async function diagnoseVideo(url: string): Promise<VideoProblem> {
  if (!isHttps(url)) return "not-https";
  if (isSharePage(url)) return "not-video";
  let response: Response;
  try {
    response = await fetch(url, { method: "HEAD", mode: "cors", credentials: "omit", cache: "no-store" });
  } catch {
    try {
      await fetch(url, { method: "HEAD", mode: "no-cors", credentials: "omit", cache: "no-store" });
      return "blocked";
    } catch {
      return "unreachable";
    }
  }
  if (response.status === 404 || response.status === 410 || response.status === 401 || response.status === 403) return "not-found";
  const type = (response.headers.get("content-type") ?? "").toLowerCase();
  if (type.includes("text/html") || type.includes("application/xhtml")) return "not-video";
  return "format";
}

/**
 * Tries a link the way a world video will load it (CORS, muted, inline)
 * and resolves once its first frame's size is known, or with why not.
 */
export function checkVideoLink(url: string, timeoutMs = 12000): Promise<{ ok: true } | { ok: false; problem: VideoProblem }> {
  if (!isHttps(url)) return Promise.resolve({ ok: false, problem: "not-https" });
  if (isSharePage(url)) return Promise.resolve({ ok: false, problem: "not-video" });
  return new Promise((resolve) => {
    const video = document.createElement("video");
    let done = false;
    const finish = (result: { ok: true } | { ok: false; problem: VideoProblem }) => {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      video.removeAttribute("src");
      video.load();
      resolve(result);
    };
    const timer = window.setTimeout(() => finish({ ok: false, problem: "timeout" }), timeoutMs);
    video.crossOrigin = "anonymous";
    video.muted = true;
    video.playsInline = true;
    video.preload = "metadata";
    video.addEventListener("loadedmetadata", () => finish(video.videoWidth > 0 ? { ok: true } : { ok: false, problem: "format" }), { once: true });
    video.addEventListener(
      "error",
      () => {
        void diagnoseVideo(url).then((problem) => finish({ ok: false, problem }));
      },
      { once: true }
    );
    video.src = url;
  });
}
