export interface FormField {
    key: string;
    value: string;
}

export interface StatusInfo {
    text: string;
    color: string;
    img: string;
}

export interface StatusMap {
    stop: StatusInfo;
    start: StatusInfo;
    offline: StatusInfo;
    fetching: StatusInfo;
}

export interface PageOption {
    name: string;
    url: string;
    regex: RegExp;
    showButton?: boolean;
    inputSelectors?: string[];
}

export type LocalWhisperDevice = 'auto' | 'wasm' | 'webgpu';

export interface ExtensionConfig {
    allowRecoring: boolean;
    allowClipboard: boolean;
    customEndpoint: boolean;
    advancedDisplaySettings: boolean;
    extBtnId: string;
    apiUrl: string;
    apiKey: string;
    formFields: FormField[];
    btnCss: string;
    copyToClipboard: boolean;
    insertIntoInput: boolean;
    insertIntoInputAllMatches: boolean;
    insertIntoInputIds: string;
    showButton: boolean;
    showButtonSelectedUrls: boolean;
    defaultInputQuerySelector: string[];
    injectRecordButtonUrls: string;
    useLocalWhisper: boolean;
    localWhisperModel: string;
    localWhisperLanguage: string;
    localWhisperDevice: LocalWhisperDevice;
    status: StatusMap;
}

export interface ExtensionMessage<TData = unknown> {
    action: string;
    data?: TData;
}
