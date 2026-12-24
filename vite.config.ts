import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { zipSync } from 'fflate';
import { defineConfig, type Plugin } from 'vite';
import relay from './relay/worker.js';

const PACKAGE_NAME = 'quiet-overhead-radar.zip';

/** Makes dist/ double as a Lively project folder, then zips it for import into Lively. */
function livelyPackage(): Plugin {
  const source = resolve(import.meta.dirname, 'lively');
  let outDir = '';
  return {
    name: 'lively-package',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    // Installed packages may load over file://, where module scripts and
    // crossorigin assets are blocked. Emit a plain deferred script.
    transformIndexHtml: {
      order: 'post',
      handler: (html) =>
        html.replace(/<script type="module" crossorigin/g, '<script defer').replace(/ crossorigin(?=[ >])/g, ''),
    },
    generateBundle() {
      for (const fileName of readdirSync(source)) {
        this.emitFile({ type: 'asset', fileName, source: readFileSync(join(source, fileName)) });
      }
    },
    closeBundle() {
      const files: Record<string, Uint8Array> = {};
      for (const entry of readdirSync(outDir, { recursive: true, withFileTypes: true })) {
        if (!entry.isFile() || entry.name === PACKAGE_NAME) continue;
        const path = join(entry.parentPath, entry.name);
        files[relative(outDir, path).replaceAll('\\', '/')] = readFileSync(path);
      }
      writeFileSync(join(outDir, PACKAGE_NAME), zipSync(files, { level: 9 }));
    },
  };
}

/** Serves the relay worker at /relay in development: open `/?relayUrl=/relay`. */
function devRelay(): Plugin {
  return {
    name: 'dev-relay',
    configureServer(server) {
      server.middlewares.use('/relay', async (req, res) => {
        const answer = await relay.fetch(new Request(`http://localhost${req.url}`, { method: req.method ?? 'GET' }));
        res.statusCode = answer.status;
        answer.headers.forEach((value, name) => res.setHeader(name, value));
        res.end(await answer.text());
      });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [livelyPackage(), devRelay()],
  build: {
    target: 'es2022',
    modulePreload: false,
    rolldownOptions: { output: { format: 'iife' } },
  },
});
