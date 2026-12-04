# AGENTS.md

Browser extension (Chrome MV3 + Firefox MV2) that records speech and inserts the transcription into the active page. TypeScript, built with Vite + `vite-plugin-web-extension`; no framework.

## Commands

- `npm install` — use npm, and prefix with `ONNXRUNTIME_NODE_INSTALL_CUDA=skip` so onnxruntime-node skips its CUDA download (the browser build does not use it). `pnpm-lock.yaml` is stale (Vite 2 / `vite-plugin-chrome-extension` era) and does not match `package.json`.
- `npm run dev` — builds Chrome into `dist/chrome` and launches a local Chromium. The binary is auto-detected at `/usr/bin/chromium-browser` for WSL2; override with `CHROMIUM_BINARY`.
- `npm run dev:firefox` — same watch build for Firefox into `dist/firefox`.
- `npm run check-types` — `tsc --noEmit`.
- `npm run build` — type-checks, builds both browsers, then creates `dist-chrome.zip` and `dist-firefox.zip` (needs the `zip` binary). This is what CI runs.
- `npm run upload` / `npm run deploy` — Chrome Web Store upload and publish of `dist-chrome.zip`; requires `EXTENSION_ID`, `PUBLISHER_ID`, `CLIENT_ID`, `CLIENT_SECRET`, `REFRESH_TOKEN`.
- No tests, lint, or formatter scripts exist. Verify with `npm run check-types`, `npm run build`, and loading `dist/<target>` as an unpacked extension.
- Tailwind stays on v3 for the options page; v4 needs a CSS/config migration and is not part of routine updates.

## Architecture

- `src/background.ts` — service worker: runs storage migrations, routes toolbar/`Ctrl+Shift+K` commands to the active tab, and registers `BadgeService`.
- `src/storage.ts` — typed `storage.sync` helpers plus `migrate()` / `runMigration()`. `MIGRATION` in `src/config.ts` gates migrations.
- `src/background-services/BadgeService.ts` — `@webext-core/proxy-service` service. Badge updates from the recorder iframe go through this proxy instead of raw messages.
- `src/content-scripts/content.ts` — injected on every http(s) page. Always injects the recorder iframe, forwards toolbar/`Ctrl+Shift+K` toggle commands into it, uses `pageOptions` from `config.ts` to decide visibility and input selectors, and inserts the returned transcript into exactly one editable, visible target: the last focused editable element, else the first match of `insertIntoInputIds`/`pageOptions.inputSelectors`, else the first of `defaultInputQuerySelector`. `insertIntoInputAllMatches` opts into writing every matching field. Text fields go through the prototype `value` setter, contenteditables through `execCommand('insertText')` (keeps React trackers, editors, and undo stacks intact), then the target is focused with the caret at the end.
- `src/recorder/recorder.html` + `src/recorder/transcription.ts` + `src/recorder.ts` — the recorder iframe. Microphone access and transcription happen here, not in the background. API mode calls the configured endpoint; local mode runs `src/recorder/localWhisper.ts`.
- `src/recorder/localWhisper.ts` — Transformers.js automatic-speech-recognition pipeline for Whisper (tiny/base/small) and Moonshine (tiny/base). `MODEL_CONFIGS` holds per-model dtypes: q8 on WASM, q4 for Whisper on WebGPU, and fp32 encoder plus q4 decoder for Moonshine on WebGPU. Decodes recordings to 16 kHz mono, resolves `localWhisperDevice` (`auto`/`wasm`/`webgpu`), falls back to WASM when WebGPU is unavailable or fails to load, auto-detects Whisper language, and reports download progress. Moonshine is English-only and short-form, so it gets no language, task, or timestamp options.
- `src/options/options.ts` — settings page; saves every input change to `storage.sync`.
- `src/config.ts` — defaults, `ACTIONS` message vocabulary, `pageOptions` (regex + per-site selectors), `getPageOption`, `matchesUrlEntry`.
- `src/service.ts` — tab/messaging/badge helpers; `browserAction` falls back to `browser.browserAction` for MV2.

## Gotchas

- Bump `MIGRATION` in `src/config.ts` when the stored schema changes. Migration runs on install, startup, and icon click, merges defaults, and removes keys that no longer exist.
- Settings live in `browser.storage.sync`; without a `MIGRATION` bump, changed defaults in `config.ts` will not reach existing installs.
- New extension pages must be registered in `vite.config.js` `additionalInputs` (as `src/recorder/recorder.html` is) or referenced from the manifest, otherwise they are not built.
- `public/` is copied to `dist/<target>/` root. In built pages reference assets root-relative (`/assets/...`); relative paths resolve under `dist/<target>/src/options/` and break.
- `src/manifest.json` uses `{{chrome}}` / `{{firefox}}` keys templated by the Vite plugin; name, description, and version are merged from `package.json`. Manifest paths stay source-relative in `dist/`.
- Firefox uses MV2: `browser_action` (no popup unless the file exists), string-form `web_accessible_resources`, and `browser_specific_settings.gecko.id`. Don't reuse Chrome-only manifest fields.
- Toggle commands travel background → content script (`tabs.sendMessage`) → recorder iframe (`window.postMessage`). Use `getExtOrigin()` for extension origins; `new URL('chrome-extension://…').origin` can be `"null"`.
- Local Whisper needs `'wasm-unsafe-eval'` in the extension CSP and the ONNX Runtime files copied to `wasm/` by `vite.config.js`. Vite also emits duplicate `ort-wasm-*.wasm` files; the build removes them.
- Local models are fetched from Hugging Face and cached in the browser Cache API. They are pinned to transformers.js 3.8.1; model IDs are `onnx-community/whisper-{tiny,base,small}` and `onnx-community/moonshine-{tiny,base}-ONNX`. Bump `MIGRATION` when adding settings, as `useLocalWhisper`/`localWhisperModel`/`localWhisperLanguage`, the `0.3.0` `localWhisperDevice`, and the `0.4.0` `insertIntoInputAllMatches` additions did.
- Clipboard copying is gated on `copyToClipboard` and needs the `clipboardWrite` permission for `navigator.clipboard.writeText` from the recorder iframe; the `execCommand` path is only a fallback.
- WebGPU is Chrome-oriented. `resolveDevice()` checks `navigator.gpu.requestAdapter()`; `auto` only picks WebGPU for models with `preferWebgpu` (Whisper Small today); `webgpu` requests it explicitly. If pipeline creation fails, the model is marked as failed and retried on WASM. Keep the WASM path working for Firefox.
- `@` resolves to `src/` (see `vite.config.js`), though existing imports are relative.

## Release

`npm run version-patch|minor|major` bumps the version and the `post-version` hook immediately runs `git push && git push --tags`. Pushing a `v*.*.*` tag triggers the release workflow, which builds both targets and attaches `dist-chrome.zip` and `dist-firefox.zip`. Do not run these scripts unless a release is actually intended.
