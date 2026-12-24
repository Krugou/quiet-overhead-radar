import properties from '../lively/LivelyProperties.json';

export type PropertyValue = string | number | boolean;

export interface Settings {
  latitude: number;
  longitude: number;
  searchRadius: number;
  /** Index into ACCENTS, in the order of the Lively dropdown. */
  accentColor: number;
  sweepLine: boolean;
  showLabels: boolean;
  relayUrl: string;
}

/** RGB triplets, for use in rgba(). */
export const ACCENTS = ['222, 170, 78', '118, 214, 150', '205, 205, 212'] as const;
const ACCENT_NAMES = ['amber', 'green', 'mono'];

export const settings: Settings = {
  latitude: Number(properties.latitude.value),
  longitude: Number(properties.longitude.value),
  searchRadius: properties.searchRadius.value,
  accentColor: properties.accentColor.value,
  sweepLine: properties.sweepLine.value,
  showLabels: properties.showLabels.value,
  relayUrl: properties.relayUrl.value,
};

/** A finite number within range, or null. Accepts a decimal comma. */
function number(value: PropertyValue, min: number, max: number): number | null {
  const text = String(value).trim().replace(',', '.');
  const parsed = Number(text);
  return text !== '' && parsed >= min && parsed <= max ? parsed : null;
}

const flag = (value: PropertyValue): boolean => !['false', '0', 'off'].includes(String(value).toLowerCase());

/**
 * Applies one property from Lively or the page address. Lively reports text
 * boxes on every keystroke, so half-typed values are ignored, not errors.
 */
export function setProperty(name: string, value: PropertyValue): void {
  switch (name) {
    case 'latitude':
      settings.latitude = number(value, -85, 85) ?? settings.latitude;
      break;
    case 'longitude':
      settings.longitude = number(value, -180, 180) ?? settings.longitude;
      break;
    case 'searchRadius':
      settings.searchRadius =
        number(value, properties.searchRadius.min, properties.searchRadius.max) ?? settings.searchRadius;
      break;
    case 'accentColor': {
      const named = ACCENT_NAMES.indexOf(String(value).toLowerCase());
      const index = named >= 0 ? named : number(value, 0, ACCENTS.length - 1);
      settings.accentColor = Math.round(index ?? settings.accentColor);
      break;
    }
    case 'sweepLine':
      settings.sweepLine = flag(value);
      break;
    case 'showLabels':
      settings.showLabels = flag(value);
      break;
    case 'relayUrl':
      settings.relayUrl = String(value).trim();
      break;
  }
}

/** Lively has no Customise menu for wallpapers added by URL, so the address works too. */
export function readAddress(): void {
  for (const [name, value] of new URLSearchParams(location.search)) setProperty(name, value);
}
