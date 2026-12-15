import * as THREE from "three";
import type { RoomSky } from "../multiplayer/types";
import { atPhilippineHour, roomSkyNow, roomSkyWeather } from "./roomSky";
import { activeSeason, SEASONS, type Season } from "./seasons";
import {
  moonPhase,
  moonPosition,
  ambientTemperature,
  philippineTime,
  scheduledWeather,
  SITES,
  skyColors,
  sunDirection,
  sunPosition,
  WEATHER,
  WeatherState,
  type Site,
  type WeatherType,
} from "./weather";

/**
 * A world's sky settings (world.json `sky`). Leave it out and the world
 * keeps the original fixed sunset.
 */
export interface SkyConfig {
  /** "realtime" follows Philippine time, so every visitor sees the same
   *  sky; "fixed" is the original still sunset. */
  cycle: "realtime" | "fixed";
  /** A key of SITES, for where the sun is. Defaults to "manila". */
  site?: string;
  /** "auto" follows the shared weather schedule (scheduledWeather);
   *  a weather type holds it. Defaults to "auto". */
  weather?: "auto" | WeatherType;
  /** Speeds the clock up, for demonstrations: 60 makes an hour pass in a
   *  minute. Each visitor's clock then runs from their own page load, so
   *  visitors no longer share a sky; leave it at 1 for a shared one. */
  timeScale?: number;
  /** How vivid the sky's own colors are: 1 as designed, more for a
   *  brighter blue, a richer sunset. The sky dome only; the light it casts
   *  is unchanged. */
  vibrance?: number;
  /** Dress the outdoors by the season (src/sky/seasons.ts). Decoration
   *  only: the weather and light still follow the Philippines. */
  seasons?: boolean;
}

/**
 * The sky this frame, written by SkyClock and read by the sky shader and
 * the lights. Module state, like trackingStore: everything reading it runs
 * in a frame loop, and routing it through React would re-render the scene
 * on every tick.
 */
export const skyState = {
  /** False until SkyClock has run, and always false in a fixed-sky world. */
  active: false,
  sunDirection: new THREE.Vector3(-34, 4.6, 14).normalize(),
  elevation: 7,
  /** 0 at the original sunset and below, 1 in full day. */
  dayness: 0,
  /** 0 while the sun is up, 1 in full night. */
  night: 0,
  /** How much of the sun's disc and glow shows, 0 to 1. */
  sunVisible: 1,
  cloud: 0,
  rain: 0,
  weather: "clear" as WeatherType,
  /** Engine sky colours, linear, for the day half of the sky. */
  dayZenith: new THREE.Color(),
  dayHorizon: new THREE.Color(),
  /** Toward the moon, which follows the sun by its phase (weather.ts). */
  moonDirection: new THREE.Vector3(34, 20, -14).normalize(),
  moonElevation: -90,
  /** Fraction of the moon's disc that is lit, 0 (new) to 1 (full). */
  moonIllumination: 0,
  /** How much of the moon shows: up, and not behind cloud. 0 to 1. */
  moonVisible: 0,
  /** The simulated instant the sky shows, in ms since 1970. */
  simMs: 0,
  /** The live weather the sky is drawn from (wind, humidity, and all), so
   *  a world's own simulation reads exactly what the sky shows. */
  weatherState: null as WeatherState | null,
  /** A lightning flash on the sky, 0 to 1 (src/sky/lightning.ts), and the
   *  same on the lights, less under cover, where it only comes in at the
   *  windows. Written by Rain each frame. */
  flash: 0,
  flashLight: 0,
  /** The season the outdoors is dressed for, or null for none: the one
   *  being changed to, while a change blends in (see seasonWeight). */
  season: null as Season | null,
  /** The season being changed from, while a change blends in. */
  seasonFrom: null as Season | null,
  /** How far the change has come, 0 to 1, eased: 1 when nothing is
   *  changing. */
  seasonMix: 1,
  /** Simulated Philippine time, for anything that wants to show it. */
  dayOfYear: 1,
  hour: 18,
  /** How the stars are turned (Seigazing: src/sky/constellations.ts): the
   *  site's local sidereal angle and its latitude, radians. */
  sidereal: 0,
  latitude: 14.6 * (Math.PI / 180),
  /** The air temperature the sky's site has at its hour and weather, °C
   *  (null until SkyClock runs): what the heat index starts from. */
  temperature: null as number | null,
};

/** How long a change of season takes to blend in, in real seconds. */
const SEASON_BLEND_SECONDS = 8;
let seasonSettled = false;
let seasonChangedAt = 0;

/**
 * Moves the season toward `next`. The first season a page shows is simply
 * there; a later change (a room's pick, the calendar turning) blends in
 * over a few seconds, and one that turns back halfway reverses from where
 * it had got to rather than jumping.
 */
export function advanceSeason(next: Season | null, realMs: number) {
  if (!seasonSettled) {
    seasonSettled = true;
    skyState.season = next;
    skyState.seasonFrom = null;
    skyState.seasonMix = 1;
    return;
  }
  if (next !== skyState.season) {
    const turningBack = next === skyState.seasonFrom && skyState.seasonMix < 1;
    const progress = turningBack ? 1 - rawSeasonProgress(realMs) : 0;
    skyState.seasonFrom = skyState.season;
    skyState.season = next;
    seasonChangedAt = realMs - progress * SEASON_BLEND_SECONDS * 1000;
  }
  const t = rawSeasonProgress(realMs);
  skyState.seasonMix = t * t * (3 - 2 * t);
  if (t >= 1) skyState.seasonFrom = null;
}

function rawSeasonProgress(realMs: number) {
  return Math.min(1, Math.max(0, (realMs - seasonChangedAt) / (SEASON_BLEND_SECONDS * 1000)));
}

/** How much of a season is showing, 0 to 1: all of it when it's the
 *  season, none when it isn't, and in between while a change blends. */
export function seasonWeight(season: Season): number {
  let weight = 0;
  if (skyState.season === season) weight += skyState.seasonMix;
  if (skyState.seasonFrom === season) weight += 1 - skyState.seasonMix;
  return weight;
}

/** Sun elevation, in degrees, of the original fixed sunset: the sky looks
 *  exactly as it was designed at and below this point. */
export const ORIGINAL_SUN_ELEVATION = 7;

/** 1 January 2000, 12:00 UT: the J2000.0 epoch sidereal time counts from. */
const J2000_MS = Date.UTC(2000, 0, 1, 12, 0, 0);

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Reads ?skyHour=, ?skyDate=, ?skyWeather=, and ?skyScale= from the page
 *  URL, for previewing a time, a moon, or weather without changing
 *  world.json. */
function urlOverrides(): { hour?: number; date?: number; weather?: WeatherType; scale?: number; season?: Season } {
  if (typeof window === "undefined") return {};
  const q = new URLSearchParams(window.location.search);
  const hour = Number(q.get("skyHour"));
  const weather = q.get("skyWeather") as WeatherType | null;
  const scale = Number(q.get("skyScale"));
  const season = q.get("skySeason") as Season | null;
  // A day (YYYY-MM-DD), at noon in the Philippines (UTC+8).
  const date = Date.parse(`${q.get("skyDate")}T12:00:00+08:00`);
  return {
    hour: q.has("skyHour") && Number.isFinite(hour) ? hour : undefined,
    date: q.has("skyDate") && Number.isFinite(date) ? date : undefined,
    weather: weather && weather in WEATHER ? weather : undefined,
    scale: Number.isFinite(scale) && scale > 0 ? scale : undefined,
    season: season && (SEASONS as readonly string[]).includes(season) ? season : undefined,
  };
}

/**
 * The weather the last clock left off with. A new clock (a reconnect, or
 * the room's sky being set) carries on from it instead of starting the
 * weather over: starting over snapped the cloud, rain, and light to the
 * new weather's settled values in one frame, a visible flash.
 */
let carried: { weather: WeatherState; simMs: number } | null = null;
/** How long, and how fast, a changed weather setting eases in: 8 simulated
 *  minutes a second for 12 seconds, about 80% of the way there in 5. */
const QUICK_CHANGE_MS = 12_000;
const QUICK_MINUTES_PER_SECOND = 8;

/**
 * Keeps skyState in step with a world's sky settings, or with the room's
 * own sky (set from the edit panel) when there is one. Priority: the
 * ?sky… URL preview, then the room sky, then world.json.
 */
export class SkyClock {
  private site: Site;
  private weather: WeatherState | null = null;
  private lastSimMs = 0;
  private lastRealMs = 0;
  /** Until when a changed weather setting is eased in quickly (real ms). */
  private quickUntil = 0;
  private readonly startReal: number;
  private readonly startSim: number;
  private readonly scale: number;
  private readonly fixedWeather: WeatherType | null;
  /** The room sky driving the time, unless a URL preview hour overrides it. */
  private readonly room: RoomSky | null;
  /** The room sky as set, for its season even while a preview drives the time. */
  private readonly roomSettings: RoomSky | null;
  /** A ?skySeason= preview, which wins over everything. */
  private readonly previewSeason: Season | undefined;

  constructor(private readonly config: SkyConfig, room: RoomSky | null = null) {
    const o = urlOverrides();
    const now = Date.now();
    this.site = SITES[config.site ?? "manila"] ?? SITES.manila;
    const roomWeather = roomSkyWeather(room);
    const configWeather = config.weather && config.weather !== "auto" ? config.weather : null;
    // A room sky decides the weather completely, "auto" included.
    this.fixedWeather = o.weather ?? (room ? roomWeather : configWeather);

    // A preview hour starts the clock at that Philippine hour, today or on
    // the preview date. A room sky's time comes from roomSkyNow, shared
    // with Seizora's control room.
    const previewing = o.hour !== undefined || o.date !== undefined;
    this.room = previewing ? null : room;
    this.roomSettings = room;
    this.previewSeason = o.season;
    this.startReal = now;
    const day = o.date ?? now;
    this.startSim = o.hour !== undefined ? atPhilippineHour(day, o.hour) : day;
    this.scale = o.scale ?? config.timeScale ?? 1;
  }

  /** The simulated instant now. */
  now(): Date {
    if (this.room) return roomSkyNow(this.room);
    return new Date(this.startSim + (Date.now() - this.startReal) * this.scale);
  }

  update(): void {
    const date = this.now();
    const simMs = date.getTime();
    const type = this.fixedWeather ?? scheduledWeather(date);
    const realMs = performance.now();
    if (!this.weather && carried) {
      // Ease from where the sky was toward the (possibly new) weather. A
      // changed setting (a weather button pressed) eases in over a few
      // seconds rather than the schedule's 25 simulated minutes, which
      // in real time are 25 real minutes: the button seemed to do nothing.
      this.weather = carried.weather;
      if (this.weather.type !== type) this.quickUntil = realMs + QUICK_CHANGE_MS;
      this.weather.setType(type);
      this.weather.step(Math.min(Math.max(0, (simMs - carried.simMs) / 60000), 24 * 60), simMs / 60000);
    } else if (!this.weather) {
      this.weather = new WeatherState(type);
      // Seeds the passing clouds now, so they don't pop in on frame two.
      this.weather.step(0, simMs / 60000);
    } else {
      this.weather.setType(type);
      let minutes = Math.max(0, (simMs - this.lastSimMs) / 60000);
      if (realMs < this.quickUntil) minutes = Math.max(minutes, ((realMs - this.lastRealMs) / 1000) * QUICK_MINUTES_PER_SECOND);
      this.weather.step(minutes, simMs / 60000);
    }
    this.lastSimMs = simMs;
    this.lastRealMs = realMs;
    carried = { weather: this.weather, simMs };

    const { dayOfYear, hour } = philippineTime(date);
    const sun = sunPosition(dayOfYear, hour, this.site);
    const phase = moonPhase(date);
    const moon = moonPosition(dayOfYear, hour, phase.phase, this.site);
    const cloud = this.weather.effectiveCloud();
    const colors = skyColors(sun.elevation, cloud, this.weather.rain);

    skyState.active = true;
    skyState.sunDirection.set(...sunDirection(sun));
    skyState.elevation = sun.elevation;
    skyState.dayness = smoothstep(ORIGINAL_SUN_ELEVATION, 30, sun.elevation);
    skyState.night = smoothstep(-1, -12, sun.elevation);
    skyState.sunVisible = smoothstep(-3, 1, sun.elevation) * (1 - 0.85 * cloud);
    skyState.moonDirection.set(...sunDirection(moon));
    skyState.moonElevation = moon.elevation;
    skyState.moonIllumination = phase.illumination;
    skyState.moonVisible = smoothstep(-2, 2, moon.elevation) * (1 - 0.9 * cloud);
    skyState.cloud = cloud;
    skyState.rain = this.weather.rain;
    skyState.weather = this.weather.type;
    skyState.dayZenith.setRGB(colors.top[0] / 255, colors.top[1] / 255, colors.top[2] / 255, THREE.SRGBColorSpace);
    skyState.dayHorizon.setRGB(colors.bottom[0] / 255, colors.bottom[1] / 255, colors.bottom[2] / 255, THREE.SRGBColorSpace);
    skyState.simMs = simMs;
    skyState.weatherState = this.weather;
    skyState.dayOfYear = dayOfYear;
    skyState.hour = hour;
    // Greenwich mean sidereal time from J2000.0 (IAU 1982, to well under a
    // degree), turned to the site's longitude: the same instant the sun is
    // placed for, so the stars and the sun always agree.
    const days = (simMs - J2000_MS) / 86400000;
    skyState.sidereal = ((((280.46061837 + 360.98564736629 * days + this.site.lon) % 360) + 360) % 360) * (Math.PI / 180);
    skyState.latitude = this.site.lat * (Math.PI / 180);
    skyState.temperature = ambientTemperature(hour, this.site, this.weather.tempOffset, dayOfYear);
    advanceSeason(this.previewSeason ?? activeSeason(this.config.seasons === true, this.roomSettings, date), realMs);
  }
}
