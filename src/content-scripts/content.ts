import browser from 'webextension-polyfill';
import defaultConfig, { ACTIONS, getPageOption, matchesUrlEntry } from '../config.js';
import { getExtOrigin, getExtResUrl } from '../service.js';
import { loadFromExtStorage } from '../storage.js';

let recorderIframe: HTMLIFrameElement | null = null;
let recorderLoaded = false;
let pendingToggle = false;

void injectRecorderIframe()
    .then((iframe) => {
        recorderIframe = iframe;
        iframe.addEventListener('load', () => {
            recorderLoaded = true;
            if (pendingToggle) {
                pendingToggle = false;
                postToggleToRecorder();
            }
        });
    })
    .catch((error) => console.warn('Could not inject the recorder iframe', error));

browser.runtime.onMessage.addListener((message: unknown) => {
    if (!isToggleRecordingMessage(message)) return;
    requestToggleRecording();
});

window.addEventListener('message', (event: MessageEvent) => {
    if (event.origin !== getExtOrigin()) return;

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

function isToggleRecordingMessage(message: unknown): boolean {
    return Boolean(
        message &&
            typeof message === 'object' &&
            'action' in message &&
            (message as { action?: unknown }).action === ACTIONS.toggleRecording,
    );
}

function requestToggleRecording(): void {
    if (recorderLoaded) {
        postToggleToRecorder();
        return;
    }
    pendingToggle = true;
}

function postToggleToRecorder(): void {
    if (!recorderIframe?.contentWindow) return;
    recorderIframe.contentWindow.postMessage(
        { action: ACTIONS.toggleRecording },
        getExtOrigin(),
    );
}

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

    const showButton = (await loadFromExtStorage('showButton')) ?? defaultConfig.showButton;
    const injectRecordButtonUrls =
        (await loadFromExtStorage('injectRecordButtonUrls')) ?? defaultConfig.injectRecordButtonUrls;
    const pageOption = getPageOption(window.location.href);

    const matchedUrl = injectRecordButtonUrls
        .split(',')
        .some((configuredUrl) => matchesUrlEntry(configuredUrl, window.location.href));
    const shouldShow = showButton || pageOption?.showButton === true || matchedUrl;

    if (!shouldShow) {
        iframe.hidden = true;
        iframe.style.display = 'none';
    }

    document.body.appendChild(iframe);

    return iframe;
}

async function insertTextIntoInput(text: string): Promise<void> {
    if (!text || typeof text !== 'string') return;

    const insertIntoInput =
        (await loadFromExtStorage('insertIntoInput')) ?? defaultConfig.insertIntoInput;
    const insertIntoInputIds =
        (await loadFromExtStorage('insertIntoInputIds')) ?? defaultConfig.insertIntoInputIds;
    const pageOption = getPageOption(window.location.href);

    const inserted = new Set<Element>();
    const insertOnce = (element: Element): void => {
        if (inserted.has(element)) return;
        inserted.add(element);
        insert(element, text);
    };

    if (lastFocusedElement && insertIntoInput) {
        insertOnce(lastFocusedElement);
    }

    const selectors = new Set(
        [
            ...insertIntoInputIds.split(','),
            ...(pageOption?.inputSelectors ?? []),
        ]
            .map((selector) => selector.trim())
            .filter(Boolean),
    );

    for (const selector of selectors) {
        try {
            document.querySelectorAll(selector).forEach(insertOnce);
        } catch (error) {
            console.warn(`Invalid input selector: ${selector}`, error);
        }
    }

    if (inserted.size === 0) {
        for (const selector of defaultConfig.defaultInputQuerySelector) {
            try {
                document.querySelectorAll(selector).forEach(insertOnce);
            } catch (error) {
                console.warn(`Invalid fallback input selector: ${selector}`, error);
            }
        }
    }
}

function insert(element: Element, text: string): void {
    if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
        const hasText = element.value.trim() !== '';
        element.value += (hasText ? ' ' : '') + text;
        element.dispatchEvent(new Event('input', { bubbles: true }));
        return;
    }

    if (element instanceof HTMLElement && element.isContentEditable) {
        const hasText = (element.textContent?.trim() ?? '') !== '';
        element.textContent += (hasText ? ' ' : '') + text;
        element.dispatchEvent(
            new InputEvent('input', { bubbles: true, data: text, inputType: 'insertText' }),
        );
    }
}
