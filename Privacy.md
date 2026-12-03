# Data Privacy Statement

The extension handles recordings in one of two modes. API mode sends audio to the transcription endpoint you configure. Local mode processes audio in the browser.

## Collection and use

- **API mode:** When you start a recording, the extension captures microphone audio and sends it to the endpoint in the settings, OpenAI by default, with the API key you entered. The endpoint returns a transcript. The extension inserts that text into the page and copies it to the clipboard.
- **Local mode:** When you start a recording, the extension captures microphone audio and passes it to a Whisper or Moonshine model running in the browser. Audio is not uploaded. The first use downloads model files from Hugging Face. Those requests do not contain audio or transcripts.
- **Settings:** The API key, endpoint, model choice, processing device, and display options are stored in `browser.storage.sync`, which may sync them to other browsers signed into the same account.
- **Model cache:** The browser Cache API stores the local model files.
- **Analytics:** The extension has no analytics or telemetry.

## Sharing

- **API mode:** Audio goes to the endpoint you choose. OpenAI's privacy policy applies when you use their endpoint. A custom endpoint receives the audio and is operated by whoever runs it.
- **Local mode:** No audio or transcript is shared. Hugging Face serves model files only.

## Retention

The extension keeps settings until you change them or remove the extension. The browser keeps the local model cache until you clear extension data. Transcripts are not stored by the extension; they go to the page input and the clipboard.

## Contact

If you have a question about this statement, contact me through [jakobosterberger.com/contact](https://jakobosterberger.com/contact).

*Last updated: 03.12.2026*
