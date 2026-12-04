import browser from 'webextension-polyfill';
import defaultConfig, { ACTIONS, getPageOption, matchesUrlEntry } from '../config.js';
import { getExtOrigin, getExtResUrl } from '../service.js';
import { loadFromExtStorage } from '../storage.js';

type VisibilityCheck = (options?: {
    checkOpacity?: boolean;
    checkVisibilityCSS?: boolean;
}) => boolean;

const INPUT_TYPES = new Set(['text', 'search', 'email', 'url', 'tel', 'password', 'number']);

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

let lastFocusedElement: HTMLElement | null = isEditableElement(document.activeElement)
    ? document.activeElement
    : null;
window.addEventListener('focusin', (event: FocusEvent) => {
    const { target } = event;
    if (!isEditableElement(target)) return;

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
    iframe.allow = 'microphone; clipboard-write';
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
    const insertIntoInputAllMatches =
        (await loadFromExtStorage('insertIntoInputAllMatches')) ??
        defaultConfig.insertIntoInputAllMatches;
    const pageOption = getPageOption(window.location.href);

    const configuredSelectors = [
        ...insertIntoInputIds.split(','),
        ...(pageOption?.inputSelectors ?? []),
    ];
    const configuredTargets = collectTargets(configuredSelectors);
    const targets =
        configuredTargets.length > 0
            ? configuredTargets
            : collectTargets(defaultConfig.defaultInputQuerySelector);

    const receivers: HTMLElement[] = [];
    if (insertIntoInput && isEditableElement(lastFocusedElement) && isVisible(lastFocusedElement)) {
        receivers.push(lastFocusedElement);
    }
    if (insertIntoInputAllMatches) {
        receivers.push(...targets);
    } else if (receivers.length === 0 && targets.length > 0) {
        receivers.push(targets[0]);
    }

    new Set(receivers).forEach((element) => insert(element, text));
}

/**
 * Resolves selectors to the first layer that yields editable, visible elements.
 */
function collectTargets(selectors: string[]): HTMLElement[] {
    const targets: HTMLElement[] = [];
    const seen = new Set<Element>();

    for (const selector of selectors) {
        const trimmed = selector.trim();
        if (!trimmed) continue;

        let matches: NodeListOf<Element>;
        try {
            matches = document.querySelectorAll(trimmed);
        } catch (error) {
            console.warn(`Invalid input selector: ${trimmed}`, error);
            continue;
        }

        for (const element of matches) {
            if (seen.has(element)) continue;
            if (!isEditableElement(element) || !isVisible(element)) continue;
            seen.add(element);
            targets.push(element);
        }
    }

    return targets;
}

function isEditableElement(element: unknown): element is HTMLElement {
    if (!(element instanceof Element)) return false;
    if (element instanceof HTMLTextAreaElement) {
        return !element.disabled && !element.readOnly;
    }
    if (element instanceof HTMLInputElement) {
        return INPUT_TYPES.has(element.type) && !element.disabled && !element.readOnly;
    }
    return element instanceof HTMLElement && element.isContentEditable;
}

function isVisible(element: Element): boolean {
    if (!(element instanceof HTMLElement) || !element.isConnected) return false;

    const checkVisibility = (element as HTMLElement & { checkVisibility?: VisibilityCheck })
        .checkVisibility;
    if (checkVisibility) {
        return checkVisibility.call(element, { checkOpacity: true, checkVisibilityCSS: true });
    }

    const { width, height } = element.getBoundingClientRect();
    return width > 0 && height > 0;
}

function insert(element: HTMLElement, text: string): void {
    if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
        insertIntoTextField(element, text);
        return;
    }
    if (element.isContentEditable) {
        insertIntoEditable(element, text);
    }
}

function insertIntoTextField(element: HTMLInputElement | HTMLTextAreaElement, text: string): void {
    const separator = element.value.trim() === '' ? '' : ' ';

    element.focus();
    setNativeValue(element, element.value + separator + text);
    element.dispatchEvent(new Event('input', { bubbles: true }));

    const caret = element.value.length;
    try {
        element.setSelectionRange(caret, caret);
    } catch (error) {
        // Input types without a selection API (number, email, date, ...).
    }
}

function insertIntoEditable(element: HTMLElement, text: string): void {
    const separator = (element.textContent?.trim() ?? '') === '' ? '' : ' ';

    element.focus();
    placeCaretAtEnd(element);

    if (document.execCommand('insertText', false, separator + text)) return;

    element.textContent += separator + text;
    element.dispatchEvent(
        new InputEvent('input', { bubbles: true, data: text, inputType: 'insertText' }),
    );
}

function placeCaretAtEnd(element: HTMLElement): void {
    const selection = window.getSelection();
    if (!selection) return;

    const range = document.createRange();
    range.selectNodeContents(element);
    range.collapse(false);
    selection.removeAllRanges();
    selection.addRange(range);
}

/**
 * Writes through the prototype setter so controlled inputs (React) notice the change.
 */
function setNativeValue(element: HTMLInputElement | HTMLTextAreaElement, value: string): void {
    const prototype =
        element instanceof HTMLTextAreaElement
            ? HTMLTextAreaElement.prototype
            : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(prototype, 'value')?.set;

    if (setter) {
        setter.call(element, value);
        return;
    }
    element.value = value;
}
