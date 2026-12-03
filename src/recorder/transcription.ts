import {
    getExtResUrl,
    dispatchWindowMessage,
    openOptionsPage,
} from '../service.js';
import { getBadgeService } from '../background-services/BadgeService.js';
import { fetchWithTimeout } from '../fetch.js';
import { loadExtStorage, loadFromExtStorage } from '../storage.js';
import { STATUS, ACTIONS, config as defaultConf } from '../config.js';
import type { StatusInfo } from '../types.js';
import recorder from '../recorder.js';

console.log('Voice Extension Recorder iFrame loaded');

void injectStyles();
let config = defaultConf;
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
        console.log(ACTIONS.audioBlobAvailable, blob);
        console.log('sending audio data to whisper api');
        void sendToWhisperAPI(blob);
    });

    addEventListener(ACTIONS.fetching, (event: Event) => {
        const fetching = (event as CustomEvent<boolean>).detail;
        setStatus(fetching ? STATUS.fetching : STATUS.stop);
    });
})();

async function toggleRecording(): Promise<void> {
    if (await checkApiKey()) {
        await recorder.toggleRecording();
    }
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
    void getBadgeService()
        .setStatus(status)
        .catch((error: unknown) => console.warn('Could not update the extension badge', error));
}

async function sendToWhisperAPI(blob: Blob): Promise<void> {
    try {
        const apiKey = await loadFromExtStorage('apiKey');
        const apiUrl = (await loadFromExtStorage('apiUrl')) ?? defaultConf.apiUrl;
        const formFields = (await loadFromExtStorage('formFields')) ?? defaultConf.formFields;

        const formData = new FormData();
        formData.append('file', blob, 'audio.wav');
        formFields.forEach(({ key, value }) => {
            formData.append(key, value);
        });

        dispatchWindowMessage(ACTIONS.fetching, true);

        const options: RequestInit = {
            headers: {
                Authorization: `Bearer ${apiKey}`,
            },
            method: 'POST',
            body: formData,
        };

        console.log('Sending audio data to Whisper API:', options);

        const response = await fetchWithTimeout(apiUrl, options, 60000);
        dispatchWindowMessage(ACTIONS.fetching, false);

        if (!response.ok) {
            const errorBody = await response.text();
            throw new Error(
                `Transcription failed: HTTP ${response.status} ${response.statusText} - ${errorBody}`,
            );
        }

        const data = (await response.json()) as { text?: string };

        if (data.text) {
            console.log('Transcript:', data.text);
            window.parent.postMessage({ action: ACTIONS.transcriptReady, text: data.text }, '*');
            copyTextToClipboard(data.text);
        }
    } catch (error) {
        dispatchWindowMessage(ACTIONS.fetching, false);
        console.warn('Error sending audio data to Whisper API:', error);
    } finally {
        dispatchWindowMessage(ACTIONS.resetRecording);
    }
}

function copyTextToClipboard(text: string): void {
    // Create a temporary textarea element and use the old execCommand API.
    const textarea = document.createElement('textarea');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    textarea.value = text;
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand('copy');
    document.body.removeChild(textarea);
}
