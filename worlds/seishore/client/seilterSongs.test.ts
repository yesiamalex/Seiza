import { describe, expect, it } from "vitest";
import { arrange, CUES, cueSeconds, hangoutAt, lyricTimes, parseShow, showAt, showSeconds, showValue, SONGS } from "./seilterSongs";

describe("Seisoku Band's songs", () => {
  it("arranges each song for all four, the same every time", () => {
    for (const song of SONGS) {
      const a = arrange(song);
      const b = arrange(song);
      expect(a.events).toEqual(b.events);
      for (const who of ["hikari", "michi", "akane", "sora"]) expect(a.events.some((e) => e.who === who), `${song.id} ${who}`).toBe(true);
      expect(a.events.every((e) => e.step >= 0 && e.step < a.steps)).toBe(true);
      expect(a.sections.map((s) => s.name)).toEqual(["intro", "verse", "chorus", "solo", "chorus2", "outro"]);
      // A song of thirty seconds or more, but well under two minutes.
      const length = (a.steps * 60) / song.bpm / 4;
      expect(length).toBeGreaterThan(30);
      expect(length).toBeLessThan(120);
    }
  });
  it("runs a show in order: gather, hello, count, play, bow, done", () => {
    const song = SONGS[0];
    const a = arrange(song);
    const total = showSeconds(song, a);
    const phases = [0, 15, 18.5, 25, total - 3, total + 1].map((t) => showAt(song, a, t).phase);
    expect(phases).toEqual(["gather", "hello", "count", "play", "bow", "done"]);
    expect(showAt(song, a, 30).section).not.toBeNull();
  });
  it("cues lines and lyrics inside the show", () => {
    const song = SONGS[1];
    const a = arrange(song);
    const total = showSeconds(song, a);
    for (const cue of CUES) expect(cueSeconds(cue, song, a)).toBeLessThan(total);
    expect(lyricTimes(song, a).length).toBe(6);
  });
  it("shares a show through the world's state", () => {
    expect(parseShow(showValue(2, 1700000000000))).toEqual({ song: 2, start: 1700000000000 });
    expect(parseShow("nonsense")).toBeNull();
    expect(parseShow(undefined)).toBeNull();
  });
  it("gathers the band to talk now and then", () => {
    expect(hangoutAt(0)?.line).toBe(-1);
    expect(hangoutAt(20)?.line).toBeGreaterThanOrEqual(0);
    expect(hangoutAt(200)).toBeNull();
  });
});
