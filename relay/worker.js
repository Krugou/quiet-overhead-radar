/**
 * Cloudflare Worker that lets a browser read OpenSky.
 *
 * OpenSky only sends CORS headers for its own website, so pages elsewhere cannot
 * read its responses. This forwards one fixed endpoint and adds the header.
 */
const UPSTREAM = 'https://opensky-network.org/api/states/all';
const BOUNDS = ['lamin', 'lamax', 'lomin', 'lomax'];
const PASSED_ON = ['content-type', 'x-rate-limit-remaining', 'x-rate-limit-retry-after-seconds'];

export default {
  /** @param {Request} request */
  async fetch(request) {
    const cors = {
      'access-control-allow-origin': '*',
      'access-control-expose-headers': PASSED_ON.join(', '),
    };
    if (request.method !== 'GET') return new Response('GET only', { status: 405, headers: cors });

    const asked = new URL(request.url).searchParams;
    const query = new URLSearchParams();
    for (const name of BOUNDS) {
      const value = asked.get(name);
      if (!value || !Number.isFinite(Number(value))) {
        return new Response(`Missing or invalid ${name}`, { status: 400, headers: cors });
      }
      query.set(name, value);
    }

    try {
      // `cf` caches at Cloudflare's edge, so several screens share one request.
      const init = /** @type {RequestInit} */ ({
        signal: AbortSignal.timeout(12_000),
        cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': 60 } },
      });
      const upstream = await fetch(`${UPSTREAM}?${query}`, init);
      const headers = new Headers(cors);
      for (const name of PASSED_ON) {
        const value = upstream.headers.get(name);
        if (value) headers.set(name, value);
      }
      return new Response(upstream.body, { status: upstream.status, headers });
    } catch {
      return new Response('OpenSky is unreachable', { status: 502, headers: cors });
    }
  },
};
