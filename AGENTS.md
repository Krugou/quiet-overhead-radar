# Agent instructions

## Shipping changes

- **Always push all completed changes directly to the `main` branch.** Do not leave finished work on another branch, in a pull request or uncommitted.
- **Changes must build cleanly.** Run `npm run build` (type check plus production build) before every push, and do not push if it fails.
- **Every push to `main` deploys automatically to GitHub Pages** through `.github/workflows/deploy.yml`. After pushing, confirm the run succeeded (`gh run watch`) and that https://krugou.github.io/quiet-overhead-radar/ loads. If the deployment fails, fix it straight away.

## Project notes

- `lively/LivelyProperties.json` is the single source of setting names, defaults and ranges. `src/settings.ts` imports it. The accent order must match `ACCENTS`.
- `lively/` is copied into `dist/`, and the build zips `dist/` into `quiet-overhead-radar.zip`, the importable Lively package.
- Lively gives wallpapers added by URL no properties and no pause events, so every property also works as a query parameter. Keep both routes working.
- Lively's pause callback is `livelyWallpaperPlaybackChanged`, enabled by `--pause-event true` in `LivelyInfo.json`.
- The build must also run from `file://`, so the script is a plain deferred one, not a module.
- OpenSky only allows cross-origin reads from its own website. Live data needs `relay/worker.js`, which the dev server also serves: open `/?relayUrl=/relay`.
- Anonymous OpenSky access allows 400 credits a day. Do not shorten the polling interval in `src/opensky.ts`.
- Simulated traffic must always be labelled as simulated.
- Keep it calm: no map tiles, no flashes, no hard cuts, and nothing drawn or requested while paused.
