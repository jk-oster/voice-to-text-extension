![release badge](https://github.com/jk-oster/voice-to-text-extension/actions/workflows/release.yaml/badge.svg)

# Voice to Text Extension
## Overview
The Voice to Text extension provides an open transcription integration for any webpage, allowing you to use your voice as prompt input. While initially designed to bring the voice input feature from the ChatGPT mobile app to the browser, this extension can be utilized on any website.

## 🚀 Features
- **Voice to Text**: Record your speech and use the transcription as input for ChatGPT or any other webpage.
- **Text Insertion**: Automatically insert the transcription into the active input field on the page.
- **Copy to Clipboard**: Automatically copy the transcription to your clipboard for easy pasting.
- **UI Integration**: Seamlessly injects a recording button into every page, naturally integrated into the UI.
- **Local Whisper**: Run Whisper entirely in the browser with Transformers.js and ONNX Runtime — no API key and no audio upload. The model is downloaded once and cached.
- **Customizable**: Customize the transcription endpoint, request form data, button injection, and styling according to your preferences.

## 💬 Usage
1. Open the extension settings and choose a transcription engine: enter an (OpenAI-compatible) API key, or enable **Run Whisper locally in the browser**.
2. Click on the "record" button 🎙️ on the page or the extension icon in the browser toolbar to start recording (grant microphone usage permission when prompted).
3. Finish/stop ⏹️ the recording by clicking the button again.
4. Once the transcription 🔤 is finished, the resulting text will be inserted into the active input field and copied to your clipboard by default.

Use the keyboard ⌨️ shortcut ``Ctrl + Shift + K`` to start ▶️ and stop ⏹️ the recording.

## 🧠 Local Whisper
Enable local transcription in the settings to keep audio on your machine. The first recording downloads the selected model (Tiny ~41 MB, Base ~77 MB, or Small ~325 MB) from Hugging Face; later recordings reuse the browser cache. Local inference runs on ONNX Runtime WebAssembly, so short prompts work best. Language can be auto-detected or fixed in the settings.

## 🛡️ Privacy
In API mode, recordings are sent to OpenAI Whisper or the custom endpoint you configure, offering fast transcriptions in a variety of languages. In local mode, audio stays in the browser and is processed by a downloaded Whisper model; the only network request is the one-time model download. The only data stored permanently in the browser are the extension settings and the model cache.

## 🛡️ Extension Permissions
- **microphone**: Requested at runtime when you start recording.
- **tabs**: Required to inject the recording button into the ChatGPT interface (and other pages) and paste transcriptions.
- **storage**: Required to store the settings you find below.

## 🏗️ Development
- clone this repo
- install dependencies with `ONNXRUNTIME_NODE_INSTALL_CUDA=skip npm install` (the flag skips onnxruntime-node's CUDA download; the browser build does not use it)
- run `npm run dev` to build the Chrome extension into `dist/chrome` and launch Chromium with the extension loaded
- use `npm run dev:firefox` for Firefox; it writes to `dist/firefox`
- if the browser does not launch automatically, open the browser's extension settings, enable developer mode, and load `dist/chrome` (or `dist/firefox`) as an unpacked extension
- the options page should open automatically now
- run `npm run check-types` to type-check the TypeScript sources

## 📦 Build & publish
- `npm run build` type-checks, builds Chrome and Firefox, and creates `dist-chrome.zip` / `dist-firefox.zip` with `manifest.json` at the archive root
- `npm run upload` uploads `dist-chrome.zip` to the Chrome Web Store
- `npm run deploy` publishes the uploaded version
- both publishing scripts require `EXTENSION_ID`, `PUBLISHER_ID`, `CLIENT_ID`, `CLIENT_SECRET`, and `REFRESH_TOKEN` in the environment

## Contact & contribution
If you need any support feel free to comment in de discussions or open up an issue. You can also contact me though my [website](https://jakobosterberger.com). Contribution, pull requests and suggestions for improvements are very welcome.

## Credits
Thank's to OpenAI Whisper for their awesome translation service. Furthermore, kodos to the creator of the Vite Chrome Extension Plugin for enabling fast and easy extension development! Local transcription is powered by [Transformers.js](https://github.com/huggingface/transformers.js), [ONNX Runtime](https://onnxruntime.ai/), and the quantized [onnx-community Whisper models](https://huggingface.co/onnx-community).

## 🙏 Appreciation
The local transcription mode was informed by two projects, and I'm grateful for the work they shared:

- [A Chrome Extension for Local Transcription Processing](https://ainoya.dev/posts/chrome-extension-for-edge-transcription/) by Naoki Ainoya, and its [extension source](https://github.com/ainoya/chrome-extension-web-transcriptor-ai) — a clear demonstration of running Whisper locally with Transformers.js.
- [Voice-Message-Transcriber](https://github.com/RobertoReale/Voice-Message-Transcriber) by Roberto Reale — a thorough reference for Transformers.js/ONNX Runtime model selection, WASM asset loading, and language handling in a browser extension.

Neither project is affiliated with this extension; any mistakes here are my own.

