import { contextBridge, ipcRenderer } from 'electron';

const commands = new Set(['snapshot','catalog','tool','ack','pet:state','pet:action','pet:menu','pet:open','pet:drag','pet:reset','preferences',
  'appearance:catalog','appearance:save','tools:favorite',
  'profile:pick','profile:save','profile:delete','profile:select','profile:test','chat:new','chat:rename','chat:export','chat:delete','chat:stop','chat:send',
  'account:info','account:usage','account:sign-in','account:cancel','account:disconnect','account:models','account:model']);
const events = new Set(['state','view','mood','reduced','breed','auto-nap','pet:condition','chat:chunk']);
contextBridge.exposeInMainWorld('pip', {
  async call(channel: string, payload: unknown) {
    if (!commands.has(channel)) throw Error('Unknown desktop action.');
    const result = await ipcRenderer.invoke(channel,payload);
    if (!result.ok) throw Error(result.error);
    return result.value;
  },
  listen(channel: string, handler: (payload: unknown) => void) {
    if (!events.has(channel) || typeof handler !== 'function') return;
    ipcRenderer.on(channel,(_event,payload) => handler(payload));
  }
});
