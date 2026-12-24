import { advance, project, type Point } from './geo';
import type { Aircraft } from './opensky';
import { settings } from './settings';

export interface Blip extends Point {
  id: string;
  label: string;
  /** Velocity, km/s. */
  vx: number;
  vy: number;
  /** When x and y were true, ms since the epoch. */
  at: number;
  /** Seconds after `at` when a descending aircraft would reach the ground. */
  landsAfter: number;
  /** Offset from the previous estimate, eased to zero from `correctedAt`. */
  ex: number;
  ey: number;
  correctedAt: number;
  /** Current opacity, and whether it is heading back to zero. */
  alpha: number;
  leaving: boolean;
  labelAlpha: number;
  labelSide: number;
}

const FADE_S = 2.5;
const CORRECTION_MS = 8_000;
/** Beyond this, dead reckoning is guesswork. */
const MAX_LIVE_AGE_MS = 15 * 60_000;
const SIMULATED_COUNT = 9;
const SIMULATED_AIRLINES = ['FIN', 'SAS', 'NOZ', 'BTI', 'DLH', 'KLM', 'AFR', 'BAW', 'THY'];

const between = (min: number, max: number): number => min + Math.random() * (max - min);

function label(callsign: string, altitude: number | null): string {
  if (altitude === null) return callsign;
  const level = Math.max(0, Math.round(altitude / 30.48));
  return `${callsign} · FL${String(level).padStart(3, '0')}`;
}

export function positionOf(blip: Blip, now: number): Point {
  const seconds = (now - blip.at) / 1000;
  const error = Math.exp(-(now - blip.correctedAt) / CORRECTION_MS);
  return { x: blip.x + blip.vx * seconds + blip.ex * error, y: blip.y + blip.vy * seconds + blip.ey * error };
}

export class Traffic {
  blips: Blip[] = [];
  simulated = false;
  private liveAt = 0;

  /** Forgets everything, for when the centre or range changes. */
  clear(): void {
    this.blips = [];
    this.simulated = false;
    this.liveAt = 0;
  }

  showLive(aircraft: Aircraft[], at: number): void {
    const now = Date.now();
    this.simulated = false;
    this.liveAt = at;
    const previous = new Map(this.blips.filter((b) => !b.leaving).map((b) => [b.id, b]));
    for (const blip of this.blips) blip.leaving = true;

    for (const a of aircraft) {
      const start = project(a.lat, a.lon, settings.latitude, settings.longitude);
      // Projecting a second point turns the track into the map's own directions.
      const next = project(
        ...advance(a.lat, a.lon, a.track, (a.speed * 60) / 1000),
        settings.latitude,
        settings.longitude,
      );
      const blip = this.add(a.id, label(a.callsign, a.altitude), start, a.at);
      blip.vx = (next.x - start.x) / 60;
      blip.vy = (next.y - start.y) / 60;
      if (a.altitude !== null && a.climb < -1) blip.landsAfter = Math.max(0, a.altitude / -a.climb);

      const old = previous.get(a.id);
      if (!old) continue;
      const was = positionOf(old, now);
      const is = positionOf(blip, now);
      // Glide small corrections. Cross-fade ones too large to pass for flight.
      if (Math.hypot(was.x - is.x, was.y - is.y) > settings.searchRadius * 0.08) continue;
      blip.ex = was.x - is.x;
      blip.ey = was.y - is.y;
      blip.alpha = old.alpha;
      blip.labelAlpha = old.labelAlpha;
      blip.labelSide = old.labelSide;
      this.blips.splice(this.blips.indexOf(old), 1);
    }
  }

  /** Falls back to invented aircraft, unless recent live data is still good. */
  showSimulated(): void {
    if (this.simulated || Date.now() - this.liveAt < MAX_LIVE_AGE_MS) return;
    this.simulated = true;
    for (const blip of this.blips) blip.leaving = true;
    for (let i = 0; i < SIMULATED_COUNT; i++) this.simulate(Math.random());
  }

  /** Advances fades and drops aircraft that have left. `seconds` since the last call. */
  update(now: number, seconds: number): void {
    const range = settings.searchRadius;
    for (const blip of this.blips) {
      const { x, y } = positionOf(blip, now);
      const outside = Math.hypot(x, y) > range && x * blip.vx + y * blip.vy >= 0;
      if (outside || (now - blip.at) / 1000 > blip.landsAfter) blip.leaving = true;
      const step = seconds / FADE_S;
      blip.alpha = Math.min(1, Math.max(0, blip.alpha + (blip.leaving ? -step : step)));
    }
    this.blips = this.blips.filter((b) => !b.leaving || b.alpha > 0);
    if (this.simulated) {
      for (let n = this.blips.filter((b) => !b.leaving).length; n < SIMULATED_COUNT; n++) this.simulate(0);
    }
  }

  private add(id: string, text: string, { x, y }: Point, at: number): Blip {
    const blip: Blip = {
      id, label: text, x, y, vx: 0, vy: 0, at, landsAfter: Infinity,
      ex: 0, ey: 0, correctedAt: Date.now(),
      alpha: 0, leaving: false, labelAlpha: 0, labelSide: 0,
    };
    this.blips.push(blip);
    return blip;
  }

  /** Adds an aircraft crossing the range on a straight line, `progress` (0–1) of the way over. */
  private simulate(progress: number): void {
    const range = settings.searchRadius;
    const heading = between(0, 2 * Math.PI);
    const offset = between(-0.75, 0.75) * range;
    const along = (progress * 2 - 1) * Math.sqrt(range ** 2 - offset ** 2) * 0.99;
    const [dx, dy] = [Math.sin(heading), Math.cos(heading)];
    const level = Math.round(between(9, 39)) * 10;
    const speed = 0.13 + level * 0.0003;
    const airline = SIMULATED_AIRLINES[Math.floor(Math.random() * SIMULATED_AIRLINES.length)];
    const callsign = `${airline}${Math.floor(between(100, 1999))}`;
    const start = { x: dx * along + dy * offset, y: dy * along - dx * offset };
    const blip = this.add(callsign, label(callsign, level * 30.48), start, Date.now());
    blip.vx = dx * speed;
    blip.vy = dy * speed;
  }
}
