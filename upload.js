import chromeWebstoreUpload from 'chrome-webstore-upload';

const { REFRESH_TOKEN, EXTENSION_ID, PUBLISHER_ID, CLIENT_ID, CLIENT_SECRET } = process.env;

if (!REFRESH_TOKEN || !EXTENSION_ID || !PUBLISHER_ID || !CLIENT_ID || !CLIENT_SECRET) {
    throw new Error(
        'Missing environment variables: REFRESH_TOKEN, EXTENSION_ID, PUBLISHER_ID, CLIENT_ID, CLIENT_SECRET',
    );
}

const store = chromeWebstoreUpload({
    extensionId: EXTENSION_ID,
    publisherId: PUBLISHER_ID,
    clientId: CLIENT_ID,
    clientSecret: CLIENT_SECRET,
    refreshToken: REFRESH_TOKEN,
});

const result = await store.uploadExisting('./dist-chrome.zip');
console.log(`Uploaded ${result.crxVersion} (${result.uploadState})`);
