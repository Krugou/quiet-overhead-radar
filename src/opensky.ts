import { KM_PER_DEGREE } from './geo';
import { settings } from './settings';

export interface Aircraft {
  id: string;
  callsign: string;
  lat: number;
  lon: number;
  /** When the position was measured, ms since the epoch. */
  at: number;
  /** Metres, if reported. */
  altitude: number | null;
  /** Metres per second. */
  speed: number;
  climb: number;
  /** Degrees clockwise from north. */
  track: number;
}

interface Snapshot {
  at: number;
  aircraft: Aircraft[];
}

const DIRECT = 'https://opensky-network.org/api/states/all';
const CACHE_KEY = 'quiet-overhead-radar';

/**
 * Anonymous callers get 400 credits a day. One request every four minutes uses
 * 360 of them, leaving a few for restarts.
 */
const POLL_MS = 240_000;
const MAX_BACKOFF_MS = 3_600_000;
/** OpenSky keeps listing aircraft it can hear but no longer place. */
const MAX_POSITION_AGE_S = 300;
/** Lets Lively deliver its properties, and the user finish typing, before a request. */
const SETTLE_MS = 1_500;

function request(): { url: string; interval: number } {
  const { latitude, longitude, searchRadius, relayUrl } = settings;
  const dLat = searchRadius / KM_PER_DEGREE;
  const dLon = dLat / Math.cos((latitude * Math.PI) / 180);
  const box = {
    lamin: Math.max(-90, latitude - dLat),
    lamax: Math.min(90, latitude + dLat),
    lomin: Math.max(-180, longitude - dLon),
    lomax: Math.min(180, longitude + dLon),
  };
  // OpenSky charges by area, in square degrees.
  const area = (box.lamax - box.lamin) * (box.lomax - box.lomin);
  const credits = area <= 25 ? 1 : area <= 100 ? 2 : area <= 400 ? 3 : 4;

  const url = new URL(relayUrl || DIRECT, location.href);
  for (const [name, value] of Object.entries(box)) url.searchParams.set(name, value.toFixed(3));
  return { url: url.href, interval: POLL_MS * credits };
}

/** Field order is fixed by the API: https://openskynetwork.github.io/opensky-api/rest.html */
function parse(body: { time: number; states: unknown[][] | null }, now: number): Snapshot {
  // Trust this computer's clock unless it is plainly wrong.
  const skew = now - body.time * 1000;
  const offset = Math.abs(skew) > 120_000 ? skew : 0;
  const aircraft: Aircraft[] = [];
  for (const s of body.states ?? []) {
    const [id, callsign, , measured, , lon, lat, altitude, onGround, speed, track, climb] = s;
    if (onGround || typeof lat !== 'number' || typeof lon !== 'number' || typeof measured !== 'number') continue;
    if (body.time - measured > MAX_POSITION_AGE_S) continue;
    aircraft.push({
      id: String(id),
      callsign: String(callsign ?? '').trim() || String(id).toUpperCase(),
      lat,
      lon,
      at: measured * 1000 + offset,
      altitude: typeof altitude === 'number' ? altitude : null,
      speed: Number(speed ?? 0),
      track: Number(track ?? 0),
      climb: Number(climb ?? 0),
    });
  }
  return { at: now, aircraft };
}

/** Shared between screens and restarts, so neither spends extra credits. */
function readCache(url: string): Snapshot | null {
  try {
    const cached = JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null') as (Snapshot & { url: string }) | null;
    return cached?.url === url ? cached : null;
  } catch {
    return null;
  }
}

function writeCache(url: string, snapshot: Snapshot): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ url, ...snapshot }));
  } catch {
    // Storage can be unavailable or full. Polling works without it.
  }
}

export class Feed {
  private timer = 0;
  private failures = 0;
  private running = false;
  /** Earliest next request, so pausing and resuming cannot cause extra ones. */
  private due = 0;
  /** Raised by restart(), so an answer for the previous location is dropped. */
  private generation = 0;

  constructor(
    private readonly onAircraft: (aircraft: Aircraft[], at: number) => void,
    private readonly onFailure: () => void,
  ) {}

  /** Call at start-up and whenever the location, radius or relay changes. */
  restart(): void {
    this.generation++;
    this.failures = 0;
    this.due = Date.now() + SETTLE_MS;
    this.schedule();
  }

  setRunning(running: boolean): void {
    this.running = running;
    this.schedule();
  }

  private schedule(): void {
    clearTimeout(this.timer);
    if (this.running) this.timer = window.setTimeout(() => void this.poll(), Math.max(0, this.due - Date.now()));
  }

  private async poll(): Promise<void> {
    const generation = this.generation;
    const { url, interval } = request();
    // Holds off a second request if the wallpaper is paused and resumed mid-flight.
    this.due = Date.now() + interval;

    const cached = readCache(url);
    const age = cached ? Date.now() - cached.at : Infinity;
    if (cached && age >= 0 && age < interval) {
      this.due = cached.at + interval;
      this.onAircraft(cached.aircraft, cached.at);
      this.schedule();
      return;
    }

    let wait = interval;
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(15_000), credentials: 'omit' });
      if (!response.ok) {
        wait = Number(response.headers.get('x-rate-limit-retry-after-seconds') ?? 0) * 1000;
        throw new Error(`OpenSky answered ${response.status}`);
      }
      const snapshot = parse(await response.json(), Date.now());
      if (generation !== this.generation) return;
      this.failures = 0;
      writeCache(url, snapshot);
      this.onAircraft(snapshot.aircraft, snapshot.at);
    } catch {
      if (generation !== this.generation) return;
      wait = Math.max(wait, Math.min(MAX_BACKOFF_MS, interval * 2 ** this.failures++));
      this.onFailure();
    }
    this.due = Date.now() + wait;
    this.schedule();
  }
}
