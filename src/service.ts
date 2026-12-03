import browser from 'webextension-polyfill';
import type { ExtensionMessage, StatusInfo } from './types.js';

// Firefox Manifest v2 exposes the toolbar API as `browserAction`.
export const browserAction: typeof browser.action =
    (browser.action ?? browser.browserAction) as typeof browser.action;

//----------------------------------------------------------------
// Extension Tab Service
//----------------------------------------------------------------

/**
 * (BG only) Creates a new tab in the browser.
 */
export async function createTab(url: string, active = true): Promise<number | undefined> {
    const tab = await browser.tabs.create({ url, active });
    return tab.id;
}

/**
 * (BG only) Closes a tab in the browser.
 */
export async function closeTab(tabId: number): Promise<void> {
    await browser.tabs.remove(tabId);
}

/**
 * (BG only) Reloads a tab in the browser.
 */
export async function reloadTab(tabId: number): Promise<void> {
    await browser.tabs.reload(tabId);
}

/**
 * (BG only) Reloads all tabs in the browser.
 */
export async function reloadAllTabs(): Promise<void> {
    const tabs = await browser.tabs.query({});
    await Promise.all(tabs.map((tab) => (tab.id != null ? reloadTab(tab.id) : undefined)));
}

/**
 * (BG only) Gets the URL of the current tab in the browser.
 */
export async function getCurrTabUrl(): Promise<string | undefined> {
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
    return tab?.url;
}

/**
 * (BG only) Returns the ID of the currently active tab in the current window, if it matches the given URL pattern.
 */
export async function getCurrTabId(matches: RegExp | null = null): Promise<number | undefined> {
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
    if (tab?.id == null) return undefined;
    if (matches && !matches.test(tab.url ?? '')) return undefined;
    return tab.id;
}

/**
 * Gets the URL for an extension page.
 */
export function getExtResUrl(pagePath: string): string {
    return browser.runtime.getURL(pagePath);
}

/**
 * (BG only) Gets the ID of the last focused tab in the browser.
 */
export async function getLastFocusedTabId(): Promise<number | undefined> {
    const [tab] = await browser.tabs.query({ active: true, lastFocusedWindow: true });
    return tab?.id;
}

/**
 * (BG only) Focuses a specified tab.
 */
export async function focusTab(tabId: number): Promise<void> {
    await browser.tabs.update(tabId, { active: true });
}

/**
 * (BG only) Focuses the last focused tab in the browser.
 */
export async function focusLastFocusedTab(): Promise<void> {
    const tabId = await getLastFocusedTabId();
    if (tabId != null) await focusTab(tabId);
}

/**
 * Opens the options page for the extension.
 */
export async function openOptionsPage(path = 'src/options/options.html'): Promise<void> {
    if (typeof browser.runtime.openOptionsPage === 'function') {
        await browser.runtime.openOptionsPage();
        return;
    }
    window.open(browser.runtime.getURL(path));
}

//----------------------------------------------------------------
// Extension Messaging Service
//----------------------------------------------------------------

/**
 * (BG only) Sends a message to the current tab (content script).
 */
export async function sendToCurrentTab(message: ExtensionMessage = { action: '' }): Promise<void> {
    try {
        const tabId = await getCurrTabId(/^https?:\/\//);
        if (tabId != null) await sendToTab(tabId, message);
    } catch (error) {
        console.log(error);
    }
}

/**
 * (BG only) Sends a message to a specified tab (content script).
 */
export async function sendToTab(
    tabId: number,
    message: ExtensionMessage = { action: '' },
): Promise<void> {
    try {
        await browser.tabs.sendMessage(tabId, message);
    } catch (error) {
        console.log(error);
    }
}

/**
 * (CS only) Sends a message to the browser runtime (background service).
 */
export async function sendToRuntime(message: ExtensionMessage): Promise<unknown> {
    try {
        return await browser.runtime.sendMessage(message);
    } catch (error) {
        console.log(error);
        return undefined;
    }
}

/**
 * (BG only) Sends a message to all tabs matching the query and URL pattern.
 */
export async function sendToAllTabsMatching(
    { query = {}, urlMatch = null }: {
        query?: browser.Tabs.QueryQueryInfoType;
        urlMatch?: RegExp | null;
    },
    { action = '', data = null }: ExtensionMessage,
): Promise<void> {
    try {
        const tabs = await browser.tabs.query(query);
        for (const tab of tabs) {
            if (tab.id == null) continue;
            if (urlMatch && !urlMatch.test(tab.url ?? '')) continue;
            await sendToTab(tab.id, { action, data });
        }
    } catch (error) {
        console.log(error);
    }
}

/**
 * Adds a listener for extension messages with a specified action.
 */
export function addExtensionMessageActionListener<TData = unknown>(
    action: string,
    responseFn: ((data: TData, sender: browser.Runtime.MessageSender) => unknown) | null = () => undefined,
): void {
    browser.runtime.onMessage.addListener((message: ExtensionMessage<TData>, sender, sendResponse) => {
        if (!message || typeof message !== 'object' || !('action' in message)) return;
        if (message.action !== action) return;
        if (responseFn === null) return;

        // The webextension-polyfill types declare sendResponse without arguments.
        const respond = sendResponse as unknown as (response: unknown) => void;
        respond(responseFn((message.data ?? message) as TData, sender));
    });
}

/**
 * (BG only) Adds a listener for clicks on the extension icon in the browser toolbar.
 */
export function addExtensionIconClickListener(
    callbackFn: (tab: browser.Tabs.Tab, info: browser.Action.OnClickData | undefined) => void = () => undefined,
): void {
    browserAction?.onClicked.addListener((tab, info) => callbackFn(tab, info));
}

/**
 * (BG only) Adds a listener for a specific extension command (keyboard shortcut).
 */
export function addExtensionCommandListener(
    command: string,
    callbackFn: (command: string) => void = () => undefined,
): void {
    browser.commands.onCommand.addListener((receivedCommand) => {
        if (receivedCommand === command) callbackFn(receivedCommand);
    });
}

/**
 * (CS only) Dispatches a custom event with the specified action and data to the window object.
 */
export function dispatchWindowMessage<TData = unknown>(action = '', data?: TData): CustomEvent<TData> | undefined {
    if (typeof window !== 'object' || !window) {
        console.log('no window context found');
        return undefined;
    }
    const event = new CustomEvent<TData>(action, { detail: data });
    window.dispatchEvent(event);
    return event;
}

//----------------------------------------------------------------
// Extension Badge Service
//----------------------------------------------------------------

/**
 * (BG only) Sets the badge text for the browser action on the current tab.
 */
export async function setBadgeText(text: string, matches: RegExp | null = null): Promise<void> {
    const tabId = await getCurrTabId(matches);
    if (tabId == null) {
        console.log('no tab id found');
        return;
    }
    await browserAction?.setBadgeText({ text, tabId });
}

/**
 * (BG only) Sets the badge background color on the current tab.
 */
export async function setBadgeColor(color: string, matches: RegExp | null = null): Promise<void> {
    const tabId = await getCurrTabId(matches);
    if (tabId == null) {
        console.log('no tab id found');
        return;
    }
    await browserAction?.setBadgeBackgroundColor({ color, tabId });
}

/**
 * (BG only) Sets the badge text and background color on the current tab.
 */
export function setBadgeStatus(status: StatusInfo, matches: RegExp | null = null): void {
    void setBadgeColor(status.color, matches);
    void setBadgeText(status.text, matches);
}
