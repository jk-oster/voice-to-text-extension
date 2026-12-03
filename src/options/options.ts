import { loadExtStorage, saveObjectToExtStorage } from '../storage.js';
import { checkMediaAccess, requestMediaAccess } from '../permissions.js';
import defaultConfig from '../config.js';
import type { ExtensionConfig } from '../types.js';

let config: ExtensionConfig = defaultConfig;
const inputs = document.querySelectorAll<HTMLInputElement>('input');
const textareas = document.querySelectorAll<HTMLTextAreaElement>('textarea');
const selects = document.querySelectorAll<HTMLSelectElement>('select');

function inIframe(): boolean {
    try {
        return window.self !== window.top || window.window !== window.parent || Boolean(window.frameElement);
    } catch (error) {
        return true;
    }
}

function get(path = '', nestedObject: Record<string, unknown> = {}): unknown {
    let data: unknown = nestedObject;
    for (const segment of path.split('.')) {
        try {
            data = (data as Record<string, unknown>)[segment];
        } catch (error) {
            console.warn('Attribute not found', error);
            return undefined;
        }
    }
    return data;
}

function set(path = '', nestedObj: Record<string, unknown>, value: unknown): void {
    const segments = path.split('.');
    let schema = nestedObj;
    for (let index = 0; index < segments.length - 1; index++) {
        const element = segments[index];
        if (!schema[element]) schema[element] = {};
        schema = schema[element] as Record<string, unknown>;
    }
    schema[segments[segments.length - 1]] = value;
}

function save(): void {
    for (const element of [...inputs, ...textareas, ...selects]) {
        if (!element.name) continue;

        if (element instanceof HTMLInputElement && element.type === 'checkbox') {
            set(element.name, config as unknown as Record<string, unknown>, element.checked);
        } else if (
            element instanceof HTMLInputElement ||
            element instanceof HTMLTextAreaElement ||
            element instanceof HTMLSelectElement
        ) {
            set(element.name, config as unknown as Record<string, unknown>, element.value);
        }
    }

    void saveObjectToExtStorage(config);
}

window.addEventListener('DOMContentLoaded', async () => {
    config = { ...defaultConfig, ...(await loadExtStorage()) };

    const customEndpoint = document.getElementById('customEndpoint');
    customEndpoint?.addEventListener('click', toggleHidden('#custom-endpoint-options'));
    const advancedDisplaySettings = document.getElementById('advancedDisplaySettings');
    advancedDisplaySettings?.addEventListener('click', toggleHidden('#advanced-display-settings'));
    const showButton = document.getElementById('showButton');
    showButton?.addEventListener('click', toggleHidden('#injectRecordButtonUrlsField'));
    const useLocalWhisper = document.getElementById('useLocalWhisper');
    useLocalWhisper?.addEventListener('click', toggleHidden('#local-whisper-options'));

    for (const element of [...inputs, ...textareas, ...selects]) {
        if (!element.name) continue;

        const value = get(element.name, config as unknown as Record<string, unknown>);

        if (element instanceof HTMLInputElement && element.type === 'checkbox') {
            element.checked = Boolean(value);
            element.addEventListener('click', save);
        } else if (
            element instanceof HTMLInputElement ||
            element instanceof HTMLTextAreaElement ||
            element instanceof HTMLSelectElement
        ) {
            element.value = value == null ? '' : String(value);
            element.addEventListener(element instanceof HTMLSelectElement ? 'change' : 'input', save);
        }
    }

    if (!config.customEndpoint) {
        toggleHidden('#custom-endpoint-options')();
    }
    if (!config.advancedDisplaySettings) {
        toggleHidden('#advanced-display-settings')();
    }
    if (config.showButton) {
        toggleHidden('#injectRecordButtonUrlsField')();
    }
    if (!config.useLocalWhisper) {
        toggleHidden('#local-whisper-options')();
    }

    const allowRecoringElem = document.getElementById('allowRecording') as HTMLInputElement | null;
    if (allowRecoringElem) {
        allowRecoringElem.checked = await checkMediaAccess((permission) => {
            allowRecoringElem.checked = permission.state === 'granted';
        });

        allowRecoringElem.addEventListener('click', async (event) => {
            event.preventDefault();

            let hasPermission = await checkMediaAccess();
            if (hasPermission) {
                alert('Microphone access already given to Voice Extension ✅');
                return;
            }

            hasPermission = await requestMediaAccess();

            if (!hasPermission) {
                allowRecoringElem.checked = false;
                alert(
                    'Microphone access not given to Voice Extension ❌ Please change your page permission settings to use this extension!',
                );
            }
        });
    }
});

const toggleHidden = (selector: string) => (): void => {
    const element = document.querySelector(selector);
    element?.classList.toggle('hidden');
};
