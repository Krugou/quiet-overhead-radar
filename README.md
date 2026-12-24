# Quiet Overhead Radar

A calm, dark radar of the aircraft above you, made for [Lively Wallpaper](https://www.rocksdanister.com/lively/).

**Live:** https://krugou.github.io/quiet-overhead-radar/

![Preview](lively/thumbnail.png)

## Add it to Lively

**As a package (recommended).** Download [quiet-overhead-radar.zip](https://krugou.github.io/quiet-overhead-radar/quiet-overhead-radar.zip) and drag it into Lively. You get the Customise menu, and drawing and requests stop while Lively pauses the wallpaper.

**By URL.** Paste the live address into Lively. Lively gives URL wallpapers no Customise menu and no pause events, so put settings in the address:

```
https://krugou.github.io/quiet-overhead-radar/?latitude=60.19&longitude=24.80&searchRadius=150&accentColor=green
```

| Setting | Values | Default |
| --- | --- | --- |
| `latitude`, `longitude` | decimal degrees | `60.19`, `24.80` (Espoo/Helsinki) |
| `searchRadius` | 25–300 km | `150` |
| `accentColor` | `amber`, `green`, `mono` | `amber` |
| `sweepLine`, `showLabels` | `true`, `false` | `true` |
| `relayUrl` | address of your relay | none |

## Live traffic needs a relay

[OpenSky](https://opensky-network.org/) only lets its own website read its API from a browser. Everywhere else the browser blocks the response, and the radar shows invented traffic marked `SIMULATED`.

`relay/worker.js` is a small Cloudflare Worker that forwards that one request and adds the missing header. To deploy it to your own account:

```
cd relay
npx wrangler deploy
```

Then set `relayUrl` to the address it prints. OpenSky may refuse or limit requests from cloud providers. If it does, the radar falls back to simulated traffic.

The radar polls every 4 minutes, less often for larger areas, to stay within OpenSky's anonymous allowance of 400 credits a day. Between polls it moves each aircraft along its last known speed and heading.

## Develop

```
npm install
npm run dev
```

The dev server includes the relay. Open `/?relayUrl=/relay` for live traffic.

Pushing to `main` builds and deploys to GitHub Pages.

Flight data: [The OpenSky Network](https://opensky-network.org).
