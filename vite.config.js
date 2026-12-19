import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { existsSync, readFileSync } from 'node:fs';

const root = import.meta.dirname;

const PAGES = ['index', 'shipping', 'returns', 'privacy', 'terms', 'contact', '404', 'success', 'cancel'];

/** Replaces `<!-- @include name -->` with the contents of src/partials/name.html. */
function partials() {
  return {
    name: 'vf-partials',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        return html.replace(/<!--\s*@include\s+([\w-]+)\s*-->/g, (_, name) =>
          readFileSync(resolve(root, 'src/partials', `${name}.html`), 'utf8'),
        );
      },
    },
  };
}

/**
 * Cloudflare Pages serves /shipping for shipping.html. Mirror that in
 * `npm run dev` and `npm run preview` so links behave the same locally.
 */
function cleanUrls() {
  const middleware = (dir) => (req, _res, next) => {
    const [path, query] = (req.url || '/').split('?');
    if (path !== '/' && !/\.[a-z0-9]+$/i.test(path) && !path.startsWith('/@')) {
      if (existsSync(resolve(dir, `.${path}.html`))) {
        req.url = `${path}.html${query ? `?${query}` : ''}`;
      }
    }
    next();
  };
  return {
    name: 'vf-clean-urls',
    configureServer(server) {
      server.middlewares.use(middleware(root));
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware(resolve(root, 'dist')));
    },
  };
}

export default defineConfig({
  appType: 'mpa',
  plugins: [partials(), cleanUrls()],
  build: {
    outDir: 'dist',
    // Hashed build output goes to /static so it can be cached forever;
    // /assets holds the (unhashed) images from public/assets.
    assetsDir: 'static',
    rollupOptions: {
      input: Object.fromEntries(PAGES.map((p) => [p, resolve(root, `${p}.html`)])),
    },
  },
});
