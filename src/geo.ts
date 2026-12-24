export const KM_PER_DEGREE = 111.195;
const RAD = Math.PI / 180;

export interface Point {
  /** Kilometres east of the centre. */
  x: number;
  /** Kilometres north of the centre. */
  y: number;
}

/** Azimuthal equidistant projection: true distance and bearing from the centre. */
export function project(lat: number, lon: number, centreLat: number, centreLon: number): Point {
  const a = centreLat * RAD;
  const b = lat * RAD;
  const dLon = (lon - centreLon) * RAD;
  const h = Math.sin((b - a) / 2) ** 2 + Math.cos(a) * Math.cos(b) * Math.sin(dLon / 2) ** 2;
  const distance = (2 * Math.asin(Math.min(1, Math.sqrt(h))) * KM_PER_DEGREE) / RAD;
  const bearing = Math.atan2(
    Math.sin(dLon) * Math.cos(b),
    Math.cos(a) * Math.sin(b) - Math.sin(a) * Math.cos(b) * Math.cos(dLon),
  );
  return { x: distance * Math.sin(bearing), y: distance * Math.cos(bearing) };
}

/** The point `km` along `track` (degrees). Flat approximation, for short hops only. */
export function advance(lat: number, lon: number, track: number, km: number): [lat: number, lon: number] {
  return [
    lat + (km * Math.cos(track * RAD)) / KM_PER_DEGREE,
    lon + (km * Math.sin(track * RAD)) / (KM_PER_DEGREE * Math.cos(lat * RAD)),
  ];
}
