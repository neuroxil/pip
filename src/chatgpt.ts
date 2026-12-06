import { app, safeStorage, shell } from 'electron';
import { join } from 'node:path';
import { CHATGPT_USAGE_URL, createChatGPT } from './vendor/siwc/index.js';

export const manageChatGPTUsage = () => shell.openExternal(CHATGPT_USAGE_URL);

export function createChatGPTAccount(dataDirectory: string) {
  return createChatGPT({
    appName:'Pip',
    appId:'pip-desktop',
    redirectPort:0,
    storageDir:join(dataDirectory,'chatgpt-account'),
    sendHostId:true,
    credentialEncryption:{
      id:'pip-electron-safe-storage-v1',
      isAvailable:() => app.isReady() && safeStorage.isAsyncEncryptionAvailable(),
      encrypt:value => safeStorage.encryptStringAsync(value),
      decrypt:async value => (await safeStorage.decryptStringAsync(Buffer.from(value))).result
    },
    openBrowser:async value => {
      const target = new URL(value);
      if (target.origin !== 'https://auth.openai.com' || target.username || target.password)
        throw Error('The ChatGPT sign-in address could not be verified.');
      await shell.openExternal(target.href);
    }
  });
}
