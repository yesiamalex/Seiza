import { afterEach, describe, expect, it, vi } from "vitest";
import { diagnoseVideo, isHttps, isSharePage, videoProblemText, type VideoProblem } from "./videoLink";

const respond = (status: number, type = "video/mp4") => Promise.resolve(new Response(null, { status, headers: { "content-type": type } }));

describe("why a video link won't play", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("wants https", async () => {
    expect(isHttps("https://cdn.example.com/a.mp4")).toBe(true);
    expect(isHttps("http://cdn.example.com/a.mp4")).toBe(false);
    expect(isHttps("not a url")).toBe(false);
    expect(await diagnoseVideo("http://cdn.example.com/a.mp4")).toBe("not-https");
  });

  it("tells a host that blocks other sites from one that isn't there", async () => {
    // CORS refused, but the host answers without it: blocked.
    vi.stubGlobal("fetch", vi.fn((_: string, init: RequestInit) => (init.mode === "cors" ? Promise.reject(new TypeError("cors")) : respond(200))));
    expect(await diagnoseVideo("https://files.example.com/a.mp4")).toBe("blocked");
    // Nothing answers at all.
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new TypeError("offline"))));
    expect(await diagnoseVideo("https://nowhere.example.com/a.mp4")).toBe("unreachable");
  });

  it("tells a missing or private file, a web page, and a format the browser can't play", async () => {
    vi.stubGlobal("fetch", vi.fn(() => respond(404)));
    expect(await diagnoseVideo("https://cdn.example.com/gone.mp4")).toBe("not-found");
    vi.stubGlobal("fetch", vi.fn(() => respond(403)));
    expect(await diagnoseVideo("https://cdn.example.com/private.mp4")).toBe("not-found");
    vi.stubGlobal("fetch", vi.fn(() => respond(200, "text/html; charset=utf-8")));
    expect(await diagnoseVideo("https://drive.example.com/file/d/abc/view")).toBe("not-video");
    vi.stubGlobal("fetch", vi.fn(() => respond(200, "video/quicktime")));
    expect(await diagnoseVideo("https://cdn.example.com/clip.mov")).toBe("format");
  });

  it("knows a share page from a file, without asking", async () => {
    for (const url of ["https://drive.google.com/file/d/abc/view?usp=sharing", "https://www.dropbox.com/s/abc/clip.mp4?dl=0", "https://youtu.be/abc", "https://www.youtube.com/watch?v=abc", "https://onedrive.live.com/?id=abc"])
      expect(isSharePage(url), url).toBe(true);
    expect(isSharePage("https://www.dropbox.com/s/abc/clip.mp4?raw=1")).toBe(false);
    expect(isSharePage("https://dl.dropboxusercontent.com/s/abc/clip.mp4")).toBe(false);
    expect(isSharePage("https://cdn.example.com/clip.mp4")).toBe(false);
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new TypeError("should not be asked"))));
    expect(await diagnoseVideo("https://drive.google.com/file/d/abc/view")).toBe("not-video");
  });

  it("says each in both languages", () => {
    const all: VideoProblem[] = ["not-https", "blocked", "unreachable", "not-video", "not-found", "format", "timeout"];
    for (const p of all) for (const text of videoProblemText(p)) expect(text.length, p).toBeGreaterThan(20);
  });
});
