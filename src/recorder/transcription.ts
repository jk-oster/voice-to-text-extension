import {
    getExtResUrl,
    dispatchWindowMessage,
    openOptionsPage,
} from '../service.js';
import { getBadgeService } from '../background-services/BadgeService.js';
import { fetchWithTimeout } from '../fetch.js';
import { loadExtStorage, loadFromExtStorage } from '../storage.js';
import { STATUS, ACTIONS, COLORS, config as defaultConf } from '../config.js';
import type { StatusInfo } from '../types.js';
import recorder from '../recorder.js';
import { decodeAudioBlob, transcribeLocally } from './localWhisper.js';

console.log('Voice Extension Recorder iFrame loaded'); // debug-ok: recorder lifecycle trace

void injectStyles();
let config = defaultConf;
let transcribing = false;
let lastProgress = -1;
const recordButton = document.querySelector('button');
const img = document.querySelector('img');

if (!recordButton || !img) {
    throw new Error('Recorder UI is missing its button or image element');
}

setStatus(STATUS.stop);

void (async () => {
    config = { ...defaultConf, ...(await loadExtStorage()) };

    recordButton.addEventListener('click', () => {
        void toggleRecording();
    });

    window.addEventListener('message', (event: MessageEvent) => {
        if (event.source !== window.parent) return;
        const data = event.data as { action?: string };
        if (data?.action !== ACTIONS.toggleRecording) return;
        void toggleRecording();
    });

    addEventListener(ACTIONS.startedRecording, () => {
        setStatus(STATUS.start);
        recordButton.ariaPressed = 'true';
    });

    addEventListener(ACTIONS.stoppedRecording, () => {
        setStatus(STATUS.stop);
        recordButton.ariaPressed = 'false';
    });

    addEventListener(ACTIONS.audioBlobAvailable, (event: Event) => {
        const blob = (event as CustomEvent<Blob>).detail;
        console.log(ACTIONS.audioBlobAvailable, blob); // debug-ok: recorder event trace
        console.log('sending audio data for transcription'); // debug-ok: request trace
        void transcribeAudio(blob);
    });

    addEventListener(ACTIONS.fetching, (event: Event) => {
        const fetching = (event as CustomEvent<boolean>).detail;
        setStatus(fetching ? STATUS.fetching : STATUS.stop);
    });
})();

async function toggleRecording(): Promise<void> {
    if (transcribing) return;
    if (await canTranscribe()) {
        await recorder.toggleRecording();
    }
}

async function canTranscribe(): Promise<boolean> {
    const useLocalWhisper =
        (await loadFromExtStorage('useLocalWhisper')) ?? defaultConf.useLocalWhisper;
    if (useLocalWhisper) return true;
    return checkApiKey();
}

async function checkApiKey(): Promise<boolean> {
    const apiKey = await loadFromExtStorage('apiKey');
    if (!apiKey) {
        openOptionsPageDialog('No API key set!');
        return false;
    }
    return true;
}

function openOptionsPageDialog(message = ''): void {
    const choice = confirm(message + ' Would you like to open the options page and set your API key?');
    if (choice) {
        void openOptionsPage();
        location.reload();
    }
}

async function injectStyles(): Promise<void> {
    const style = document.createElement('style');
    const btnCss = await loadFromExtStorage('btnCss');

    style.innerHTML = `
        #${config.extBtnId} {
            ${btnCss}
        }
        #${config.extBtnId} > img { 
            width: 16; 
            height: 16;
        }
    `;
    document.head.appendChild(style);
}

function setStatus(status: StatusInfo): void {
    img!.src = getExtResUrl(status.img);
    recordButton!.style.background = status.color;
    setBadge(status);
}

function setBadge(status: StatusInfo): void {
    void getBadgeService()
        .setStatus(status)
        .catch((error: unknown) => console.warn('Could not update the extension badge', error));
}

function setProgress(percent: number): void {
    const rounded = Math.round(percent);
    if (rounded === lastProgress) return;
    lastProgress = rounded;

    setBadge({
        text: `${rounded}%`,
        color: COLORS.orange,
        img: STATUS.fetching.img,
    });
}

async function transcribeAudio(blob: Blob): Promise<void> {
    if (transcribing) return;
    transcribing = true;
    lastProgress = -1;
    dispatchWindowMessage(ACTIONS.fetching, true);

    try {
        const useLocalWhisper =
            (await loadFromExtStorage('useLocalWhisper')) ?? defaultConf.useLocalWhisper;
        const text = useLocalWhisper
            ? await transcribeWithLocalWhisper(blob)
            : await transcribeWithApi(blob);

        if (text) {
            deliverTranscript(text);
        }
    } catch (error) {
        console.warn('Transcription failed:', error);
    } finally {
        transcribing = false;
        dispatchWindowMessage(ACTIONS.fetching, false);
        dispatchWindowMessage(ACTIONS.resetRecording);
    }
}

async function transcribeWithApi(blob: Blob): Promise<string> {
    const apiKey = await loadFromExtStorage('apiKey');
    if (!apiKey) {
        throw new Error('No transcription API key configured');
    }

    const apiUrl = (await loadFromExtStorage('apiUrl')) ?? defaultConf.apiUrl;
    const formFields = (await loadFromExtStorage('formFields')) ?? defaultConf.formFields;

    const formData = new FormData();
    const extension = blob.type.includes('ogg')
        ? 'ogg'
        : blob.type.includes('wav')
          ? 'wav'
          : blob.type.includes('mp4')
            ? 'mp4'
            : 'webm';
    formData.append('file', blob, `audio.${extension}`);
    formFields.forEach(({ key, value }) => {
        formData.append(key, value);
    });

    const options: RequestInit = {
        headers: {
            Authorization: `Bearer ${apiKey}`,
        },
        method: 'POST',
        body: formData,
    };

    console.log('Sending audio data to Whisper API', { // debug-ok: request trace
        apiUrl,
        formFields: formFields.map(({ key }) => key),
    });

    const response = await fetchWithTimeout(apiUrl, options, 60000);

    if (!response.ok) {
        const errorBody = await response.text();
        throw new Error(
            `Transcription failed: HTTP ${response.status} ${response.statusText} - ${errorBody}`,
        );
    }

    const data = (await response.json()) as { text?: string };
    return data.text?.trim() ?? '';
}

async function transcribeWithLocalWhisper(blob: Blob): Promise<string> {
    const modelId =
        (await loadFromExtStorage('localWhisperModel')) ?? defaultConf.localWhisperModel;
    const language =
        (await loadFromExtStorage('localWhisperLanguage')) ?? defaultConf.localWhisperLanguage;
    const device = (await loadFromExtStorage('localWhisperDevice')) ?? defaultConf.localWhisperDevice;

    const audio = await decodeAudioBlob(blob);
    return transcribeLocally(audio, {
        modelId,
        language,
        device,
        onProgress: setProgress,
    });
}

function deliverTranscript(text: string): void {
    console.log('Transcript:', text); // debug-ok: transcript trace
    void copyTextToClipboard(text).finally(() => {
        window.parent.postMessage({ action: ACTIONS.transcriptReady, text }, '*');
    });
}

async function copyTextToClipboard(text: string): Promise<void> {
    const copyToClipboard =
        (await loadFromExtStorage('copyToClipboard')) ?? defaultConf.copyToClipboard;
    if (!copyToClipboard) return;

    if (!document.hasFocus()) window.focus();

    try {
        await navigator.clipboard.writeText(text);
        return;
    } catch (error) {
        console.warn('Clipboard API write failed, falling back to execCommand', error);
    }

    // Legacy fallback for contexts without the clipboard permission.
    const textarea = document.createElement('textarea');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    textarea.value = text;
    document.body.appendChild(textarea);

    try {
        textarea.select();
        document.execCommand('copy');
    } finally {
        document.body.removeChild(textarea);
    }
}
