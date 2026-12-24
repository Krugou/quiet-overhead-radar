import { ACCENTS, settings } from './settings';
import { positionOf, type Traffic } from './traffic';

const BACKGROUND = '#08080A';
const SWEEP_MS = 18_000;
const SWEEP_TRAIL = 0.16; // of a full turn
const TAU = 2 * Math.PI;
const FONT = 'ui-monospace, "Cascadia Mono", Consolas, "SF Mono", Menlo, monospace';

type Box = [left: number, top: number, right: number, bottom: number];
const overlaps = (a: Box, b: Box): boolean => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

/** Three or four rings at a round spacing. */
function ringSpacing(range: number): number {
  return [10, 20, 25, 50, 75, 100].find((step) => range / step <= 4) ?? 100;
}

export class Renderer {
  private readonly ctx: CanvasRenderingContext2D;
  /** Rings and crosshair, redrawn only when they change. */
  private readonly backdrop = document.createElement('canvas');
  private backdropKey = '';

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d', { alpha: false })!;
  }

  draw(traffic: Traffic, now: number, seconds: number): void {
    const ratio = window.devicePixelRatio || 1;
    const width = window.innerWidth;
    const height = window.innerHeight;
    if (!width || !height) return;
    const accent = ACCENTS[settings.accentColor] ?? ACCENTS[0];
    const radius = Math.min(width, height) * 0.44;
    const unit = Math.min(2, Math.max(0.85, Math.min(width, height) / 1080));

    const key = [width, height, ratio, accent, settings.searchRadius].join();
    if (key !== this.backdropKey) {
      this.backdropKey = key;
      for (const c of [this.canvas, this.backdrop]) {
        c.width = Math.round(width * ratio);
        c.height = Math.round(height * ratio);
      }
      this.drawBackdrop(width, height, ratio, radius, unit, accent);
    }

    const { ctx } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.backdrop, 0, 0);
    ctx.setTransform(ratio, 0, 0, ratio, (width * ratio) / 2, (height * ratio) / 2);

    const sweep = ((now % SWEEP_MS) / SWEEP_MS) * TAU; // clockwise from north
    if (settings.sweepLine) this.drawSweep(sweep, radius, accent);
    this.drawTraffic(traffic, now, seconds, sweep, radius, unit, accent, width);
    if (traffic.simulated) {
      ctx.font = `${9 * unit}px ${FONT}`;
      ctx.textAlign = 'left';
      ctx.fillStyle = `rgba(${accent}, 0.42)`;
      ctx.fillText('SIMULATED', 8 * unit, radius - 10 * unit);
    }
  }

  private drawBackdrop(w: number, h: number, ratio: number, radius: number, unit: number, accent: string): void {
    const ctx = this.backdrop.getContext('2d')!;
    ctx.fillStyle = BACKGROUND;
    ctx.fillRect(0, 0, this.backdrop.width, this.backdrop.height);
    ctx.setTransform(ratio, 0, 0, ratio, (w * ratio) / 2, (h * ratio) / 2);
    ctx.lineWidth = 1;

    const range = settings.searchRadius;
    const spacing = ringSpacing(range);
    ctx.font = `${9 * unit}px ${FONT}`;
    ctx.textAlign = 'right';
    const ring = (km: number, alpha: number): void => {
      const r = (km / range) * radius;
      ctx.strokeStyle = `rgba(${accent}, ${alpha})`;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.stroke();
      ctx.fillStyle = `rgba(${accent}, 0.38)`;
      ctx.fillText(String(km), r - 5 * unit, -5 * unit);
    };
    // Skip a ring that would crowd the outer one.
    for (let km = spacing; km < range - spacing * 0.4; km += spacing) ring(km, 0.11);
    ring(range, 0.2);

    ctx.strokeStyle = `rgba(${accent}, 0.08)`;
    ctx.beginPath();
    ctx.moveTo(-radius, 0);
    ctx.lineTo(radius, 0);
    ctx.moveTo(0, -radius);
    ctx.lineTo(0, radius);
    ctx.stroke();

    ctx.fillStyle = `rgba(${accent}, 0.4)`;
    ctx.beginPath();
    ctx.arc(0, 0, 1.5 * unit, 0, TAU);
    ctx.fill();
  }

  private drawSweep(angle: number, radius: number, accent: string): void {
    const { ctx } = this;
    const canvasAngle = angle - TAU / 4;
    const trail = ctx.createConicGradient(canvasAngle, 0, 0);
    trail.addColorStop(0, `rgba(${accent}, 0)`);
    trail.addColorStop(1 - SWEEP_TRAIL, `rgba(${accent}, 0)`);
    trail.addColorStop(1, `rgba(${accent}, 0.06)`);
    ctx.fillStyle = trail;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, radius, canvasAngle - SWEEP_TRAIL * TAU, canvasAngle);
    ctx.fill();
    ctx.strokeStyle = `rgba(${accent}, 0.2)`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(canvasAngle) * radius, Math.sin(canvasAngle) * radius);
    ctx.stroke();
  }

  private drawTraffic(
    traffic: Traffic, now: number, seconds: number, sweep: number,
    radius: number, unit: number, accent: string, width: number,
  ): void {
    const { ctx } = this;
    const scale = radius / settings.searchRadius;
    const size = 3.6 * unit;
    const gap = 9 * unit;
    const line = 12 * unit;
    ctx.font = `${11 * unit}px ${FONT}`;
    ctx.textAlign = 'left';

    const placed: Box[] = [];
    const shown = traffic.blips.flatMap((blip) => {
      const p = positionOf(blip, now);
      const x = p.x * scale;
      const y = -p.y * scale;
      const distance = Math.hypot(x, y);
      if (distance > radius) return [];
      placed.push([x - size, y - size, x + size, y + size]);
      // Dissolve near the edge rather than popping.
      const edge = Math.min(1, (radius - distance) / (radius * 0.04));
      let glow = 0;
      if (settings.sweepLine) {
        const behind = (((sweep - Math.atan2(x, -y)) % TAU) + TAU) % TAU;
        glow = Math.exp(-behind * 1.1);
      }
      return [{ blip, x, y, alpha: blip.alpha * edge, glow }];
    });

    for (const { blip, x, y, alpha, glow } of shown) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.atan2(blip.vx, blip.vy));
      ctx.fillStyle = `rgba(${accent}, ${alpha * (0.75 + 0.25 * glow)})`;
      ctx.beginPath();
      ctx.moveTo(0, -size * 1.2);
      ctx.lineTo(size * 0.75, size * 0.8);
      ctx.lineTo(-size * 0.75, size * 0.8);
      ctx.fill();
      ctx.restore();

      if (!settings.showLabels) continue;
      const w = ctx.measureText(blip.label).width;
      const spots: [number, number][] = [
        [gap, 0],
        [-gap - w, 0],
        [-w / 2, line * 1.3],
        [-w / 2, -line * 1.3],
      ];
      const boxAt = (side: number): Box => {
        const [dx, dy] = spots[side]!;
        return [x + dx - 2, y + dy - line / 2, x + dx + w + 2, y + dy + line / 2];
      };
      const free = (side: number): boolean => {
        const box = boxAt(side);
        return box[0] > -width / 2 && box[2] < width / 2 && !placed.some((other) => overlaps(box, other));
      };
      // Keep the current side while it fits. Move only while faded out.
      const fits = free(blip.labelSide);
      if (!fits && blip.labelAlpha === 0) {
        const side = [0, 1, 2, 3].find(free);
        if (side !== undefined) blip.labelSide = side;
      }
      const visible = free(blip.labelSide);
      if (visible) placed.push(boxAt(blip.labelSide));
      blip.labelAlpha = Math.min(1, Math.max(0, blip.labelAlpha + (visible ? seconds : -seconds)));
      const [dx, dy] = spots[blip.labelSide]!;
      ctx.fillStyle = `rgba(${accent}, ${alpha * blip.labelAlpha * (0.45 + 0.25 * glow)})`;
      ctx.fillText(blip.label, x + dx, y + dy + 3.5 * unit);
    }
  }
}
