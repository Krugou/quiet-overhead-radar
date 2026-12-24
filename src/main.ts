import { bindLively } from './lively';
import { Feed } from './opensky';
import { Renderer } from './renderer';
import { readAddress, setProperty, settings } from './settings';
import { Traffic } from './traffic';

const FRAME_MS = 1000 / 30;

const traffic = new Traffic();
const renderer = new Renderer(document.querySelector<HTMLCanvasElement>('#radar')!);
const feed = new Feed(
  (aircraft, at) => traffic.showLive(aircraft, at),
  () => traffic.showSimulated(),
);

let pausedByLively = false;
let frame = 0;
let last = 0;

function loop(time: number): void {
  frame = requestAnimationFrame(loop);
  // The slack keeps 60 Hz screens at a steady 30 rather than 20.
  if (time - last < FRAME_MS - 4) return;
  const seconds = Math.min(0.5, (time - last) / 1000);
  last = time;
  const now = Date.now();
  traffic.update(now, seconds);
  renderer.draw(traffic, now, seconds);
}

/** While paused or hidden, nothing is drawn and nothing is requested. */
function updateRunning(): void {
  const running = !pausedByLively && !document.hidden;
  cancelAnimationFrame(frame);
  if (running) frame = requestAnimationFrame(loop);
  feed.setRunning(running);
}

const area = (): string =>
  [settings.latitude, settings.longitude, settings.searchRadius, settings.relayUrl].join();

readAddress();
bindLively(
  (name, value) => {
    const before = area();
    setProperty(name, value);
    if (area() === before) return;
    traffic.clear();
    feed.restart();
  },
  (paused) => {
    pausedByLively = paused;
    updateRunning();
  },
);
document.addEventListener('visibilitychange', updateRunning);
feed.restart();
updateRunning();
