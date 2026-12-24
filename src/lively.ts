import type { PropertyValue } from './settings';

declare global {
  interface Window {
    livelyPropertyListener(name: string, val: PropertyValue): void;
    livelyWallpaperPlaybackChanged(data: string): void;
  }
}

/** Binds the global functions Lively Wallpaper calls. */
export function bindLively(
  onProperty: (name: string, value: PropertyValue) => void,
  onPaused: (paused: boolean) => void,
): void {
  window.livelyPropertyListener = onProperty;
  // Needs `--pause-event true` in LivelyInfo.json.
  window.livelyWallpaperPlaybackChanged = (data) => {
    const state = JSON.parse(data) as { IsPaused: boolean };
    onPaused(state.IsPaused);
  };
}
