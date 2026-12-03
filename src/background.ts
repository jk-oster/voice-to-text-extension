import browser from 'webextension-polyfill';
import {
    sendToCurrentTab,
    addExtensionCommandListener,
    setBadgeStatus,
    addExtensionIconClickListener,
    addExtensionMessageActionListener,
    openOptionsPage,
} from './service.js';
import {
    addExtensionStorageValueListener,
    loadExtStorage,
    loadFromExtStorage,
    saveObjectToExtStorage,
} from './storage.js';
import config, { ACTIONS } from './config.js';
import type { StatusInfo } from './types.js';

browser.runtime.onInstalled.addListener(async () => {
    console.log('Background Service Installed');

    setBadgeStatus(config.status.offline);

    const oldConfig = (await loadExtStorage()) ?? {};
    saveObjectToExtStorage({ ...config, ...oldConfig });

    const apiKey = await loadFromExtStorage('apiKey');

    if (!apiKey) {
        console.log('no whisper api key found');
        await openOptionsPage();
    }
});

addExtensionIconClickListener(() => {
    void sendToCurrentTab({ action: ACTIONS.toggleRecording });
});

addExtensionCommandListener(ACTIONS.toggleRecording, () => {
    void sendToCurrentTab({ action: ACTIONS.toggleRecording });
});

addExtensionMessageActionListener<StatusInfo>(ACTIONS.badge, ({ color, text, img }) => {
    setBadgeStatus({ color, text, img });
});

addExtensionStorageValueListener('apiKey', () => {
    // Placeholder for future API-key side effects.
});
