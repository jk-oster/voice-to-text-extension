![release badge](https://github.com/jk-oster/voice-to-text-extension/actions/workflows/release.yaml/badge.svg)

# Voice to Text Extension

Voice to Text records speech on any webpage and writes the transcript into the focused input. I built it for ChatGPT prompts, but it works in any text field.

## Features

- Works on any http(s) page, not only ChatGPT.
- Two transcription engines: an OpenAI-compatible endpoint, or Whisper running locally.
- Configurable button visibility, input selectors, and button CSS.

## Usage

1. Open the extension settings.
2. Pick API mode or local mode. API mode needs an API key. Local mode downloads a Whisper model on the first recording.
3. Click the record button, the toolbar icon, or press `Ctrl+Shift+K`.
4. Click again to stop. The transcript is inserted into the last focused field and copied to the clipboard.

## Local Whisper

Local mode is the right choice if you do not want audio leaving the browser. API mode is faster and needs no model download.

Local mode runs Whisper with `transformers.js` and ONNX Runtime WebAssembly inside the extension. Pick Tiny (41 MB), Base (77 MB), or Small (325 MB) in the settings. Base is the default. The first recording downloads the model from Hugging Face, and later recordings use the browser cache. Language is detected automatically by default, or you can pick one from the list.

Local inference runs on the CPU, so short prompts work best. WebGPU is not enabled yet.

### Thanks

I did not work out this path alone. Naoki Ainoya's [A Chrome Extension for Local Transcription Processing](https://ainoya.dev/posts/chrome-extension-for-edge-transcription/) and its [extension source](https://github.com/ainoya/chrome-extension-web-transcriptor-ai) showed how to run Whisper with Transformers.js in a Chrome extension. Roberto Reale's [Voice-Message-Transcriber](https://github.com/RobertoReale/Voice-Message-Transcriber) gave me the model and dtype choices, the WASM file layout, and the language detection approach. Both saved me from guessing at ONNX Runtime details, and I'm grateful. Neither project is affiliated with this extension.

## Privacy

API mode sends the recording to the endpoint you configure, OpenAI by default. Local mode keeps audio in the browser and only downloads model files. Settings live in `browser.storage.sync`. The [privacy statement](Privacy.md) has the details.

## Permissions

- `microphone`: requested when recording starts.
- `tabs`: used to inject the recorder and insert the transcript.
- `storage`: used for settings and the local model cache.

## Development

- The extension builds with Vite and `vite-plugin-web-extension`.
- `ONNXRUNTIME_NODE_INSTALL_CUDA=skip npm install`. The flag skips a CUDA download for `onnxruntime-node`; the extension uses the browser runtime.
- `npm run dev` builds Chrome into `dist/chrome` and launches Chromium. `npm run dev:firefox` builds Firefox into `dist/firefox`.
- If the browser does not launch, load `dist/chrome` or `dist/firefox` as an unpacked extension.
- `npm run check-types` runs `tsc --noEmit`.
- `npm run build` type-checks, builds both browsers, and writes `dist-chrome.zip` and `dist-firefox.zip` with `manifest.json` at the archive root.

## Publishing

- `npm run upload` uploads `dist-chrome.zip` to the Chrome Web Store.
- `npm run deploy` publishes the uploaded version.
- Both scripts need `EXTENSION_ID`, `PUBLISHER_ID`, `CLIENT_ID`, `CLIENT_SECRET`, and `REFRESH_TOKEN` in the environment.

## Contact

If you find a bug, open an issue. If you want to change something, send a pull request. You can also reach me through [jakobosterberger.com](https://jakobosterberger.com).
