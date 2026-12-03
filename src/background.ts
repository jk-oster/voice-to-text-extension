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
    loadFromExtStorage,
    runMigration,
} from './storage.js';
import config, { ACTIONS, MIGRATION } from './config.js';
import type { StatusInfo } from './types.js';

async function runMigrationIfNeeded(): Promise<boolean> {
    const { version } = await browser.storage.local.get('version');
    if (version === MIGRATION) return false;
    await runMigration();
    return true;
}

browser.runtime.onInstalled.addListener(async () => {
    console.log('Background Service Installed');

    setBadgeStatus(config.status.offline);

    const migrated = await runMigrationIfNeeded();
    const apiKey = await loadFromExtStorage('apiKey');

    if (!apiKey || migrated) {
        console.log('no whisper api key found or settings migrated');
        await openOptionsPage();
    }
});

browser.runtime.onStartup.addListener(async () => {
    await runMigrationIfNeeded();
});

addExtensionIconClickListener(async () => {
    if (await runMigrationIfNeeded()) {
        await openOptionsPage();
        return;
    }
    await sendToCurrentTab({ action: ACTIONS.toggleRecording });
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
