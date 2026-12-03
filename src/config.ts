import type { ExtensionConfig, StatusMap } from './types.js';

/**
 * Bump this whenever the storage schema changes so existing installs run the migration.
 */
export const MIGRATION = '0.1.1';

export const COLORS = {
    blue: '#236dc9',
    red: '#d53032',
    yellow: '#ffe834',
    green: '#8fce00',
    gray: '#444444',
    violet: '#ab68ff',
    orange: '#ff8c00',
};

export const STATUS: StatusMap = {
    stop: {
        text: '🎙️',
        color: COLORS.violet,
        img: 'assets/micro.svg',
    },
    start: {
        text: '⏹',
        color: COLORS.red,
        img: 'assets/puff.svg',
    },
    offline: {
        text: '🎙️',
        color: COLORS.gray,
        img: 'assets/micro.svg',
    },
    fetching: {
        text: '⌛',
        color: COLORS.orange,
        img: 'assets/oval.svg',
    },
};

export const ACTIONS = {
    toggleRecording: 'toggleRecording',
    startedRecording: 'startedRecording',
    stoppedRecording: 'stoppedRecording',
    audioBlobAvailable: 'audioBlobAvailable',
    badge: 'badge',
    copyToClipboard: 'copyToClipboard',
    insertIntoInput: 'insertIntoInput',
    showButton: 'showButton',
    apiKeyAdded: 'apiKeyAdded',
    resetRecording: 'resetRecording',
    fetching: 'fetching',
    transcriptReady: 'transcriptReady',
};

export type Action = (typeof ACTIONS)[keyof typeof ACTIONS];

export const config: ExtensionConfig = {
    // Kept with the original spelling for storage compatibility.
    allowRecoring: false,
    allowClipboard: false,
    customEndpoint: false,
    advancedDisplaySettings: false,
    extBtnId: 'ext-voice-to-text',
    apiUrl: 'https://api.openai.com/v1/audio/transcriptions',
    apiKey: '',
    formFields: [
        {
            key: 'model',
            value: 'whisper-1',
        },
    ],
    btnCss: `background-color: ${COLORS.violet}; 
transition-duration: .15s;
transition-property: color,background-color,border-color,text-decoration-color,fill,stroke;
border-radius: 50%; 
width: 40px; 
height: 40px;
display: flex;
justify-content: center;
align-items: center;
center; cursor: pointer;`,
    copyToClipboard: true,
    insertIntoInput: true,
    insertIntoInputIds: '#prompt-textarea',
    showButton: true,
    showButtonSelectedUrls: true,
    defaultInputQuerySelector: [
        'input[type="text"]',
        'input[type="search"]',
        'textarea',
        '[contenteditable]',
        'input',
        '[role="textbox"]',
    ],
    injectRecordButtonUrls: 'chat.openai.com,chatgpt.com',
    status: STATUS,
};

export default config;
