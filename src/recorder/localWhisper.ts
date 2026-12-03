import {
    env,
    pipeline,
    Tensor,
    type AutomaticSpeechRecognitionPipeline,
    type DataType,
    type PretrainedModelOptions,
} from '@huggingface/transformers';
import { getExtResUrl } from '../service.js';
import type { LocalWhisperDevice } from '../types.js';

const TARGET_SAMPLE_RATE = 16000;
const MAX_DETECT_SAMPLES = 30 * TARGET_SAMPLE_RATE;
const CHUNK_THRESHOLD_SAMPLES = 25 * TARGET_SAMPLE_RATE;

type ModelKind = 'whisper' | 'moonshine';
type ModelDtype = DataType | Record<string, DataType>;
type RuntimeDevice = 'wasm' | 'webgpu';

interface ModelConfig {
    kind: ModelKind;
    wasmDtype: ModelDtype;
    webgpuDtype: ModelDtype;
    preferWebgpu: boolean;
}

const MODEL_CONFIGS: Record<string, ModelConfig> = {
    'onnx-community/whisper-tiny': {
        kind: 'whisper',
        wasmDtype: 'q8',
        webgpuDtype: 'q4',
        preferWebgpu: false,
    },
    'onnx-community/whisper-base': {
        kind: 'whisper',
        wasmDtype: 'q8',
        webgpuDtype: 'q4',
        preferWebgpu: false,
    },
    'onnx-community/whisper-small': {
        kind: 'whisper',
        wasmDtype: 'q8',
        webgpuDtype: 'q4',
        preferWebgpu: true,
    },
    'onnx-community/moonshine-tiny-ONNX': {
        kind: 'moonshine',
        wasmDtype: 'q8',
        webgpuDtype: { encoder_model: 'fp32', decoder_model_merged: 'q4' },
        preferWebgpu: false,
    },
    'onnx-community/moonshine-base-ONNX': {
        kind: 'moonshine',
        wasmDtype: 'q8',
        webgpuDtype: { encoder_model: 'fp32', decoder_model_merged: 'q4' },
        preferWebgpu: false,
    },
};

// ONNX Runtime loads its WASM backend from the extension package, not a CDN.
const wasmBackend = env.backends.onnx.wasm as
    | { wasmPaths?: string; numThreads?: number }
    | undefined;
if (wasmBackend) {
    wasmBackend.wasmPaths = getExtResUrl('wasm/');
    wasmBackend.numThreads =
        typeof SharedArrayBuffer !== 'undefined'
            ? Math.min(navigator.hardwareConcurrency || 2, 4)
            : 1;
}
env.allowLocalModels = false;
env.useBrowserCache = true;

let transcriber: AutomaticSpeechRecognitionPipeline | null = null;
let loadedKey: string | null = null;
let loadingPromise: Promise<AutomaticSpeechRecognitionPipeline> | null = null;
let loadingKey: string | null = null;
let loadGeneration = 0;
const failedWebGpuModels = new Set<string>();

export interface LocalTranscriptionOptions {
    modelId: string;
    language: string;
    device: LocalWhisperDevice;
    onProgress?: (percent: number) => void;
}

/**
 * Decodes a recorded blob and resamples it to the 16 kHz mono PCM Whisper expects.
 */
export async function decodeAudioBlob(blob: Blob): Promise<Float32Array> {
    const audioContext = new AudioContext();
    try {
        const audioBuffer = await audioContext.decodeAudioData(await blob.arrayBuffer());

        if (audioBuffer.sampleRate === TARGET_SAMPLE_RATE && audioBuffer.numberOfChannels === 1) {
            return audioBuffer.getChannelData(0).slice();
        }

        const frameCount = Math.max(
            1,
            Math.ceil((audioBuffer.length * TARGET_SAMPLE_RATE) / audioBuffer.sampleRate),
        );
        const offlineContext = new OfflineAudioContext(1, frameCount, TARGET_SAMPLE_RATE);
        const source = offlineContext.createBufferSource();
        source.buffer = audioBuffer;
        source.connect(offlineContext.destination);
        source.start();

        const rendered = await offlineContext.startRendering();
        return rendered.getChannelData(0).slice();
    } finally {
        await audioContext.close();
    }
}

/**
 * Transcribes 16 kHz mono audio with Whisper or Moonshine, entirely in the browser.
 */
export async function transcribeLocally(
    audio: Float32Array,
    options: LocalTranscriptionOptions,
): Promise<string> {
    const config = getModelConfig(options.modelId);
    const model = await getTranscriber(options.modelId, options.device, options.onProgress);

    if (config.kind === 'moonshine') {
        if (audio.length > CHUNK_THRESHOLD_SAMPLES) {
            console.warn('Moonshine is tuned for short recordings; the transcript may be truncated.');
        }
        const result = await model(audio);
        const output = Array.isArray(result) ? result[0] : result;
        return output.text?.trim() ?? '';
    }

    const language =
        options.language === 'auto' ? await detectLanguage(model, audio) : options.language;
    const chunked = audio.length > CHUNK_THRESHOLD_SAMPLES;

    const result = await model(audio, {
        language,
        task: 'transcribe',
        num_beams: 1,
        temperature: 0,
        repetition_penalty: 1.1,
        ...(chunked ? { chunk_length_s: 30, stride_length_s: 5 } : {}),
        // Chunked decoding needs timestamp tokens to merge overlapping windows precisely.
        return_timestamps: chunked,
    });

    const output = Array.isArray(result) ? result[0] : result;
    return output.text?.trim() ?? '';
}

function getModelConfig(modelId: string): ModelConfig {
    return (
        MODEL_CONFIGS[modelId] ?? {
            kind: 'whisper',
            wasmDtype: 'q8',
            webgpuDtype: 'q4',
            preferWebgpu: false,
        }
    );
}

async function isWebGpuAvailable(): Promise<boolean> {
    const gpu = (navigator as Navigator & {
        gpu?: { requestAdapter(): Promise<unknown> };
    }).gpu;
    if (!gpu) return false;

    try {
        return Boolean(await gpu.requestAdapter());
    } catch (error) {
        console.warn('WebGPU adapter request failed', error);
        return false;
    }
}

async function resolveDevice(
    modelId: string,
    config: ModelConfig,
    preference: LocalWhisperDevice,
): Promise<RuntimeDevice> {
    if (preference === 'wasm') return 'wasm';
    if (failedWebGpuModels.has(modelId)) return 'wasm';
    if (preference === 'auto' && !config.preferWebgpu) return 'wasm';

    const available = await isWebGpuAvailable();
    if (!available) {
        if (preference === 'webgpu') {
            console.warn('WebGPU is not available; falling back to WebAssembly.');
        }
        return 'wasm';
    }

    if (preference === 'webgpu' || config.preferWebgpu) return 'webgpu';
    return 'wasm';
}

async function getTranscriber(
    modelId: string,
    preference: LocalWhisperDevice,
    onProgress?: (percent: number) => void,
): Promise<AutomaticSpeechRecognitionPipeline> {
    const config = getModelConfig(modelId);
    const requestedDevice = await resolveDevice(modelId, config, preference);
    const requestedKey = `${modelId}:${requestedDevice}`;

    if (transcriber && loadedKey === requestedKey) {
        onProgress?.(100);
        return transcriber;
    }

    if (loadingPromise && loadingKey === requestedKey) {
        return loadingPromise;
    }

    const generation = ++loadGeneration;
    loadingKey = requestedKey;
    const filesProgress: Record<string, { loaded: number; total: number }> = {};

    const createPipeline = async (device: RuntimeDevice) => {
        const pipelineOptions: PretrainedModelOptions = {
            device,
            dtype: device === 'webgpu' ? config.webgpuDtype : config.wasmDtype,
            progress_callback: (info) => {
                const progress = info as {
                    status?: string;
                    file?: string;
                    loaded?: number;
                    total?: number;
                };
                if (progress.status !== 'progress' || !progress.file || !progress.total) return;

                filesProgress[progress.file] = {
                    loaded: progress.loaded ?? 0,
                    total: progress.total,
                };

                let loaded = 0;
                let total = 0;
                for (const entry of Object.values(filesProgress)) {
                    loaded += entry.loaded;
                    total += entry.total;
                }

                if (total > 0) onProgress?.(Math.round((loaded / total) * 100));
            },
        };

        return (await pipeline<'automatic-speech-recognition'>(
            'automatic-speech-recognition',
            modelId,
            pipelineOptions,
        )) as AutomaticSpeechRecognitionPipeline;
    };

    const promise = (async () => {
        let device = requestedDevice;
        let instance: AutomaticSpeechRecognitionPipeline;

        try {
            instance = await createPipeline(device);
        } catch (error) {
            if (device !== 'webgpu') throw error;

            console.warn('WebGPU pipeline failed; falling back to WebAssembly.', error);
            failedWebGpuModels.add(modelId);
            device = 'wasm';
            for (const key of Object.keys(filesProgress)) {
                delete filesProgress[key];
            }
            onProgress?.(0);
            instance = await createPipeline(device);
        }

        if (generation === loadGeneration) {
            transcriber = instance;
            loadedKey = `${modelId}:${device}`;
        }
        onProgress?.(100);
        return instance;
    })();

    loadingPromise = promise;
    void promise.finally(() => {
        if (loadingPromise === promise) {
            loadingPromise = null;
            loadingKey = null;
        }
    });

    return promise;
}

/**
 * Whisper's language tokens are the only reliable auto-detect signal exposed by
 * the pipeline; leaving `language` unset makes transformers.js default to English.
 */
async function detectLanguage(
    model: AutomaticSpeechRecognitionPipeline,
    audio: Float32Array,
): Promise<string> {
    try {
        const internal = model as unknown as {
            model?: {
                generation_config?: {
                    lang_to_id?: Record<string, number>;
                    decoder_start_token_id?: number;
                };
                forward?: (input: unknown) => Promise<
                    Record<string, { data?: Float32Array; dispose?: () => void } | undefined>
                >;
            };
            processor?: (audio: Float32Array) => Promise<{ input_features: unknown }>;
        };

        const config = internal.model?.generation_config;
        const langToId = config?.lang_to_id;
        const startToken = config?.decoder_start_token_id;
        if (!internal.model?.forward || !internal.processor || !langToId || typeof startToken !== 'number') {
            return 'en';
        }

        const window = audio.length > MAX_DETECT_SAMPLES ? audio.slice(0, MAX_DETECT_SAMPLES) : audio;
        const { input_features } = await internal.processor(window);
        const outputs = await internal.model.forward({
            input_features,
            decoder_input_ids: new Tensor('int64', new BigInt64Array([BigInt(startToken)]), [1, 1]),
        });

        const logits = outputs.logits?.data;
        if (!logits) return 'en';

        let bestToken = 'en';
        let bestScore = -Infinity;
        for (const [token, id] of Object.entries(langToId)) {
            const score = logits[id];
            if (score !== undefined && score > bestScore) {
                bestScore = score;
                bestToken = token;
            }
        }

        for (const value of Object.values(outputs)) {
            value?.dispose?.();
        }

        const match = /^<\|([a-z]{2,3}(?:-[a-z]+)?)\|>$/i.exec(bestToken);
        return match?.[1] ?? 'en';
    } catch (error) {
        console.warn('Local Whisper language detection failed, using English', error);
        return 'en';
    }
}
