import browser from 'webextension-polyfill';
import { config, MIGRATION } from './config.js';
import type { ExtensionConfig } from './types.js';

export type StorageChanges = Record<string, { oldValue?: unknown; newValue?: unknown }>;

/**
 * Saves a key-value pair to the browser's extension storage.
 */
export async function saveToExtStorage<K extends keyof ExtensionConfig>(
    propName: K,
    value: ExtensionConfig[K],
): Promise<void> {
    await browser.storage.sync.set({ [propName]: value });
}

/**
 * Saves multiple values (object) to extension storage to persist them across sessions, pages & devices.
 */
export async function saveObjectToExtStorage(obj: Partial<ExtensionConfig>): Promise<void> {
    await browser.storage.sync.set(obj);
}

/**
 * Loads a single value from extension storage.
 */
export async function loadFromExtStorage<K extends keyof ExtensionConfig>(
    propName: K,
): Promise<ExtensionConfig[K] | null> {
    const result = await browser.storage.sync.get(propName);
    return (result[propName] as ExtensionConfig[K] | undefined) ?? null;
}

/**
 * Loads all extension storage values.
 */
export async function loadExtStorage(): Promise<Partial<ExtensionConfig>> {
    return (await browser.storage.sync.get()) as Partial<ExtensionConfig>;
}

/**
 * Returns a listener that copies storage changes into the given store object.
 */
export const saveExtStorageChangesTo = (store: Partial<ExtensionConfig> = {}) =>
    (changes: StorageChanges): void => {
        for (const key of Object.keys(changes)) {
            const nextValue = changes[key].newValue;
            if ((store as Record<string, unknown>)[key] === nextValue) continue;
            (store as Record<string, unknown>)[key] = nextValue;
        }
    };

/**
 * Sets storage change listeners for both sync and local storage areas.
 */
export function setStorageChangeListeners(
    syncFunctions: Array<(changes: StorageChanges) => void> = [],
    localFunctions: Array<(changes: StorageChanges) => void> = [],
): void {
    browser.storage.onChanged.addListener((changes, areaName) => {
        const typedChanges = changes as StorageChanges;
        if (areaName === 'sync') {
            for (const func of syncFunctions) func(typedChanges);
        } else if (areaName === 'local') {
            for (const func of localFunctions) func(typedChanges);
        }
    });
}

/**
 * Keeps a store object in sync with extension storage changes.
 */
export function syncExtensionStorageChangesTo(store: Partial<ExtensionConfig> = {}): void {
    setStorageChangeListeners([saveExtStorageChangesTo(store)], [saveExtStorageChangesTo(store)]);
}

/**
 * Adds a listener for changes to a specific property in extension storage.
 */
export function addExtensionStorageValueListener<K extends keyof ExtensionConfig>(
    propName: K,
    callbackFn: (newValue: ExtensionConfig[K]) => void = () => undefined,
    storageAreaName: 'sync' | 'local' = 'sync',
): void {
    browser.storage.onChanged.addListener((changes, areaName) => {
        if (areaName !== storageAreaName || !(propName in changes)) return;
        callbackFn(changes[propName].newValue as ExtensionConfig[K]);
    });
}

/**
 * Merges defaults into existing storage, applies overrides, and removes keys that no longer exist.
 */
export async function migrate(
    defaults: ExtensionConfig,
    override: Partial<ExtensionConfig> | ((oldData: Partial<ExtensionConfig>) => Partial<ExtensionConfig>) = {},
): Promise<void> {
    const currentData = (await browser.storage.sync.get()) as Partial<ExtensionConfig>;
    const overrideValues = typeof override === 'function' ? override(currentData) : override;
    const merged = { ...defaults, ...currentData, ...overrideValues };

    const defaultKeys = Object.keys(defaults) as Array<keyof ExtensionConfig>;
    const staleKeys = Object.keys(currentData).filter(
        (key) => !defaultKeys.includes(key as keyof ExtensionConfig),
    );

    if (staleKeys.length > 0) {
        await browser.storage.sync.remove(staleKeys);
    }

    const nextStorage = defaultKeys.reduce<Partial<ExtensionConfig>>((result, key) => {
        (result as Record<string, unknown>)[key] = merged[key];
        return result;
    }, {});

    await browser.storage.sync.set(nextStorage);
}

/**
 * Applies the current schema to storage and records the migration version.
 */
export async function runMigration(): Promise<void> {
    await browser.storage.local.set({ version: MIGRATION });
    await migrate(config, {});
}

