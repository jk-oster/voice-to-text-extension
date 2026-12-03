import { ACTIONS } from './config.js';

/**
 * Wrapper for the mediaRecorder API.
 * Records audio and creates a blob from it.
 */
class AudioRecorder {
    private mediaRecorder: MediaRecorder | null = null;
    private recordedChunks: Blob[] = [];

    constructor() {
        window.addEventListener(ACTIONS.resetRecording, () => {
            this.recordedChunks = [];
        });
    }

    async startRecording(): Promise<void> {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            this.mediaRecorder = new MediaRecorder(stream);

            this.mediaRecorder.ondataavailable = (event: BlobEvent) => {
                if (event.data.size > 0) {
                    this.recordedChunks.push(event.data);
                }
            };

            this.mediaRecorder.onstop = () => {
                const mimeType =
                    this.mediaRecorder?.mimeType || this.recordedChunks[0]?.type || 'audio/webm';
                const audioBlob = new Blob(this.recordedChunks, { type: mimeType });
                window.dispatchEvent(
                    new CustomEvent<Blob>(ACTIONS.audioBlobAvailable, { detail: audioBlob }),
                );
            };

            this.mediaRecorder.start();
            window.dispatchEvent(new CustomEvent(ACTIONS.startedRecording));
        } catch (error) {
            console.error('Error starting recording:', error);
        }
    }

    stopRecording(): void {
        if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
            this.mediaRecorder.stop();
        }
        window.dispatchEvent(new CustomEvent(ACTIONS.stoppedRecording));
    }

    getState(): RecordingState | 'inactive' {
        return this.mediaRecorder?.state ?? 'inactive';
    }

    async toggleRecording(): Promise<void> {
        if (this.getState() === 'recording') {
            this.stopRecording();
        } else {
            await this.startRecording();
        }
    }
}

const recorder = new AudioRecorder();
export default recorder;
