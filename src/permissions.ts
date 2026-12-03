import { saveToExtStorage } from './storage.js';

export function requestMediaAccess(
    permissionChange: (permissionStatus: PermissionStatus) => void = () => undefined,
): Promise<boolean> {
    void permissionChange;

    return new Promise((resolve) => {
        navigator.mediaDevices
            .getUserMedia({ audio: true })
            .then((stream) => {
                console.log('Microphone access granted to Voice Extension');

                // Stop the tracks to prevent the recording indicator from being shown.
                stream.getTracks().forEach((track) => track.stop());
                resolve(true);
            })
            .catch((error) => {
                console.warn('Error requesting microphone permission for Voice Extension', error);
                void saveToExtStorage('allowRecoring', false);
                resolve(false);
            });
    });
}

export async function checkMediaAccess(
    permissionChange: (permissionStatus: PermissionStatus) => void = () => undefined,
): Promise<boolean> {
    try {
        const permissionStatus = await navigator.permissions.query({
            name: 'microphone' as PermissionName,
        });

        permissionStatus.onchange = () => {
            console.log('Microphone permission status changed to:', permissionStatus.state);
            permissionChange(permissionStatus);
            void saveToExtStorage('allowRecoring', permissionStatus.state === 'granted');
        };

        const granted = permissionStatus.state === 'granted';
        await saveToExtStorage('allowRecoring', granted);
        return granted;
    } catch (error) {
        console.warn('Could not query microphone permission', error);
        await saveToExtStorage('allowRecoring', false);
        return false;
    }
}

export async function requestClipboardAccess(): Promise<void> {
    const text = await navigator.clipboard.readText();
    await navigator.clipboard.writeText(text);
}
