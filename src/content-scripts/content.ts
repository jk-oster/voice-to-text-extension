import { ACTIONS } from '../config.js';
import { getExtResUrl } from '../service.js';
import { loadFromExtStorage } from '../storage.js';

void injectRecorderIframe();

window.addEventListener('message', (event: MessageEvent) => {
    const url = getExtResUrl('src/recorder/recorder.html');
    const origin = new URL(url).origin;

    if (event.origin !== origin) return;

    const data = event.data as { action?: string; text?: string };
    if (data.action === ACTIONS.transcriptReady && data.text) {
        void insertTextIntoInput(data.text);
    }
});

let lastFocusedElement: Element | null = document.activeElement;
window.addEventListener('focusin', (event: FocusEvent) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (target === lastFocusedElement) return;
    if (target.tagName === 'IFRAME') return;

    lastFocusedElement = target;
});

async function injectRecorderIframe(): Promise<HTMLIFrameElement> {
    const url = getExtResUrl('src/recorder/recorder.html');
    const iframe = document.createElement('iframe');
    iframe.allow = 'microphone';
    iframe.setAttribute('allowtransparency', 'true');
    iframe.setAttribute('frame-border', '0');
    iframe.style.position = 'fixed';
    iframe.style.bottom = '10px';
    iframe.style.right = '10px';
    iframe.style.zIndex = '9999';
    iframe.style.width = '40px';
    iframe.style.borderRadius = '50%';
    iframe.style.height = '40px';
    iframe.style.border = '0';
    iframe.style.background = 'none transparent';
    iframe.src = url;

    const showButton = await loadFromExtStorage('showButton');
    const injectRecordButtonUrls = await loadFromExtStorage('injectRecordButtonUrls');

    const matchedUrl = injectRecordButtonUrls
        ?.split(',')
        .some((configuredUrl) => window.location.href.includes(configuredUrl.trim()));
    const shouldShow = showButton || matchedUrl;

    if (!shouldShow) {
        iframe.hidden = true;
        iframe.style.display = 'none';
    }

    document.body.appendChild(iframe);

    return iframe;
}

async function insertTextIntoInput(text: string): Promise<void> {
    if (!text || typeof text !== 'string') return;

    const insertIntoInput = await loadFromExtStorage('insertIntoInput');
    const insertIntoInputIds = (await loadFromExtStorage('insertIntoInputIds')) ?? '#ihopefillydontexistlol';

    if (lastFocusedElement && insertIntoInput) {
        insert(lastFocusedElement, text);
    }

    try {
        const inputs = document.querySelectorAll(insertIntoInputIds);
        for (const input of inputs) {
            insert(input, text);
        }
    } catch (error) {
        console.warn(error);
    }
}

function insert(element: Element, text: string): void {
    if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
        const hasText = element.value.trim() !== '';
        element.value += (hasText ? ' ' : '') + text;
        return;
    }

    if (element instanceof HTMLElement && element.isContentEditable) {
        const hasText = (element.textContent?.trim() ?? '') !== '';
        element.textContent += (hasText ? ' ' : '') + text;
    }
}
