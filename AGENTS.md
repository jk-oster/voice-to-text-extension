# AGENTS.md

Browser extension (Chrome MV3) that records speech and inserts the transcription into the active page. Built with Vite + `vite-plugin-web-extension`; plain ESM JavaScript, no framework.

## Commands

- `npm install` — use npm. `.github/workflows/release.yaml` uses npm, and `pnpm-lock.yaml` is stale (Vite 2 / `vite-plugin-chrome-extension` era) and does not match `package.json`.
- `npm run dev` — watch-builds into `dist/` and starts a Vite server on 517x that the extension does not use. No HMR: reload the extension and the page after changes.
- `npm run build` — production build plus `dist.zip` (needs the `zip` binary). This is what CI runs.
- No test, lint, typecheck, or formatter scripts exist. `typescript` is a devDependency but unused (no `tsconfig`); don't add TS tooling unless asked. Verify via `npm run build` and loading `dist/` as an unpacked extension.
- Chrome only in practice: `TARGET=firefox npm run build` fails because the MV2 manifest references `popup/popup.html`, which doesn't exist.

## Architecture

- `src/background.js` — service worker. Seeds defaults on install, routes toolbar icon and `Ctrl+Shift+K` to the active tab, updates the badge. All `browser.*` calls come from `webextension-polyfill`.
- `src/content-scripts/content.js` — injected on every http(s) page. Always injects a fixed-position iframe pointing at `src/recorder/recorder.html`, then hides it unless `showButton` is on or the URL matches `injectRecordButtonUrls`. On a `transcriptReady` postMessage it inserts text into the last focused field and the `insertIntoInputIds` selectors.
- `src/recorder/recorder.html` + `src/recorder/transcription.js` + `src/recorder.js` — the actual recorder, running as an extension-page iframe (this is where microphone access and the transcription API `fetch` happen, not in the background). It posts the transcript back to the content script and copies it to the clipboard.
- `src/service.js` — shared messaging/storage/tab/badge helpers. `src/config.js` — default settings, `STATUS`, and the `ACTIONS` message vocabulary; use those constants instead of string literals.
- `src/options/*` — settings page; every input change is saved directly to `browser.storage.sync`.

## Gotchas

- Settings live in `browser.storage.sync`. Defaults from `src/config.js` are written only on install as `{ ...config, ...oldConfig }`, so stored values win: editing a default will not affect an existing install. Remove/reinstall the extension or clear its storage when testing new defaults.
- `src/manifest.json` uses `{{chrome}}` / `{{firefox}}` keys templated by the Vite plugin; name, description, and version are merged from `package.json`. Paths in the manifest stay source-relative in `dist/`.
- New extension pages must be registered in `vite.config.js` `additionalInputs` (as `src/recorder/recorder.html` is) or referenced from the manifest, otherwise they are not built.
- `public/` is copied to the `dist/` root. In built pages reference assets root-relative (`/assets/icon.svg`); the relative `../assets/...` links already in `options.html` break because the page builds to `dist/src/options/`.
- `@` resolves to `src/` (see `vite.config.js`), though existing imports are relative.

## Release

`npm run version-patch|minor|major` bumps the version and the `post-version` hook immediately runs `git push && git push --tags`. Pushing a `v*.*.*` tag triggers the release workflow, which builds and attaches `dist.zip`. Do not run these scripts unless a release is actually intended.
