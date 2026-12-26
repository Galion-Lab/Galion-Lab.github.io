# NMP3 Live

**NMP3 Live** — the exact 1:1 NMP3 React app (Noise, Map, Plane), published as a static single-page app at the root of GitHub Pages.

Always-on site: [https://galion-lab.github.io/](https://galion-lab.github.io/)

Repository: [https://github.com/Galion-Lab/Galion-Lab.github.io](https://github.com/Galion-Lab/Galion-Lab.github.io)

Source app: [https://github.com/galion-studio/nmp3](https://github.com/galion-studio/nmp3) (`main`). The app source (`src/routes/*`, `src/components/*`, `src/lib/*`, `src/styles.css`, `public/*`) is copied unchanged.

## GitHub Pages build

```bash
npm ci
npm run build:pages
```

`npm run build:pages` runs `scripts/build-pages.mjs`, which builds the client-only SPA with `vite.pages.config.ts` (React + Tailwind + the committed `src/routeTree.gen.ts`, no SSR server) with `base: "/"` and writes `dist-pages/`:

- `index.html` — the app shell, with the head from `src/routes/__root.tsx`
- `<route>/index.html` — the same shell for each app route, so deep links answer HTTP 200
- `404.html` — SPA fallback for unknown paths (stores path + query + hash, returns to `/`)
- `.nojekyll`, `status.json` (build metadata, `mode: "react-1to1"`)
- all `public/` assets

Pages-only files: `index.html`, `vite.pages.config.ts`, `scripts/build-pages.mjs`, `src/pages-main.tsx`, `src/pages-root.tsx` (SPA root without `<html>`/`<head>`/`<body>`), and `src/pages-base-shim.ts` (a no-op at root `/`; it only prefixes root-relative paths when the site is served under a subpath).

## Always on, self-updated, self-published

The workflow **Self-Update & Publish NMP3 Live** (`.github/workflows/deploy.yml`) runs `npm ci` and `npm run build:pages` on Node 24, then publishes `dist-pages/` to GitHub Pages. It runs on every push to `main`, on a schedule every 6 hours (`cron: '0 */6 * * *'`), and when started manually with `workflow_dispatch`.

## License

MIT License, Copyright 2026 Galion Labs.
