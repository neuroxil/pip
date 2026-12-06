import { app, BrowserWindow, clipboard, dialog, ipcMain, Menu, nativeImage, Notification,
  powerMonitor, safeStorage, screen, shell, Tray, WebContents } from 'electron';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { extname, isAbsolute, join } from 'node:path';
import { chatApi, chatCli, checkCli, endpoint, isCli, streamPipChatGPT } from './ai';
import { breeds, normalizeAppearance, themes } from './appearance';
import { createChatGPTAccount, manageChatGPTUsage } from './chatgpt';
import { conversationExport, defaultChatTitle, renameConversation, titleFromMessage } from './conversations';
import { clipboardLimit, NativeActions, nativeTools, runNative } from './desktop';
import { chatgptMode, initial, normalizeAutoNap, Profile, Provider, State } from './model';
import { advancePetCare, applyPetCare, normalizePetCare, petActions, petCondition, PetAction, PetCondition } from './pet-care';
import { commands, nextOccurrence, runTool } from './tools';

const ui = join(__dirname,'..','ui');
let pet: BrowserWindow | undefined;
let panel: BrowserWindow | undefined;
let panelOpeningView = 'chat';
let openPanelAtStartup = false;
let tray: Tray;
let quitting = false;
let state: State;
let data = '';
let cliCwd = '';
let pulse: NodeJS.Timeout;
let hitPoll: NodeJS.Timeout;
let pending: AbortController | undefined;
let modeChange = 0;
let chatgpt: ReturnType<typeof createChatGPTAccount>;
let chatgptModels: Awaited<ReturnType<typeof chatgpt.listModels>> = [];
const notices = new Set<Notification>();
let unread = '';
let ignored = false;
let drag: { cursor: Electron.Point; origin: Electron.Point; time:number } | undefined;
let dragging = false;
let petSleeping = false;
let careCondition: PetCondition = 'healthy';
let savePosition: NodeJS.Timeout | undefined;
const allowedProviders: Provider[] = ['openai','anthropic','deepseek','compatible','messages','ollama','codex','claude'];
const publicState = () => ({
  active: state.active,
  chatgptModel:state.chatgptModel,
  openingView:panelOpeningView,
  profiles: state.profiles.map(({secret, ...profile}) => ({...profile, hasKey: !!secret})),
  chats: state.chats, preferences: state.preferences, petSleeping, petCondition:careCondition,
  upcoming: state.items.filter(item => !item.delivered && item.due !== undefined)
    .sort((first,second) => first.due! - second.due!).slice(0,3)
    .map(item => ({text:item.text, due:item.due})),
  unread
});
function persist() {
  const temporary = join(data,'state.tmp');
  writeFileSync(temporary, JSON.stringify(state), {mode:0o600});
  renameSync(temporary,join(data,'state.json'));
}
function load() {
  const file = join(data,'state.json');
  if (!existsSync(file)) return initial();
  try {
    const saved = JSON.parse(readFileSync(file,'utf8'));
    if (!Array.isArray(saved.items) || !Array.isArray(saved.chats) || !Array.isArray(saved.profiles)) throw Error('Invalid data');
    const preferences = {...initial().preferences,...saved.preferences};
    preferences.appearance = normalizeAppearance(preferences.appearance);
    preferences.autoNapSeconds = normalizeAutoNap(preferences.autoNapSeconds);
    preferences.favorites = Array.isArray(preferences.favorites)
      ? commands.filter(([id]) => preferences.favorites.includes(id)).map(([id]) => id) : [];
    return {...initial(), ...saved, preferences, petCare:normalizePetCare(saved.petCare,Date.now())} as State;
  } catch {
    renameSync(file,join(data,'state-recovery-' + Date.now() + '.json'));
    unread = 'Pip recovered from an unreadable settings file. A backup is in the app data folder.';
    return initial();
  }
}
const tell = (window: BrowserWindow | undefined, channel: string, payload: unknown) => {
  if (window && !window.isDestroyed() && !window.webContents.isDestroyed()) window.webContents.send(channel,payload);
};
const status = () => tell(panel,'state',publicState());
const animate = (mood: string) => {
  tell(pet,'mood',mood);
  tell(panel,'mood',mood);
};
function refreshPetCare(now = Date.now()) {
  const next = advancePetCare(state.petCare,now);
  if (next !== state.petCare) {
    state.petCare = next;
    persist();
  }
  const condition = petCondition(state.petCare,now);
  if (condition === careCondition) return;
  careCondition = condition;
  tell(pet,'pet:condition',condition);
  status();
}
function petAction(raw: unknown) {
  if (typeof raw !== 'string' || !Object.hasOwn(petActions,raw)) throw Error('Unknown companion action.');
  const action = raw as PetAction;
  refreshPetCare();
  if (action === 'rest') {
    petSleeping = !petSleeping;
    animate(petSleeping ? 'sleep' : 'wake');
    status();
    return;
  }
  if (action === 'feed' || action === 'medicine') {
    state.petCare = applyPetCare(state.petCare,action,Date.now());
    persist();
    refreshPetCare();
  }
  if (petSleeping) {
    petSleeping = false;
    status();
  }
  animate(action);
}
function openPetMenu() {
  if (!pet || pet.isDestroyed()) return;
  refreshPetCare();
  const actionItem = (action: PetAction): Electron.MenuItemConstructorOptions => ({
    label:action === 'rest' && petSleeping ? 'Wake' : petActions[action],
    enabled:action !== 'medicine' || careCondition === 'sick',
    click:() => petAction(action)
  });
  const condition = {healthy:'Feeling good',hungry:'Hungry',sick:'Needs medicine'}[careCondition];
  Menu.buildFromTemplate([
    {label:state.preferences.catName + ' · ' + condition,enabled:false},
    {type:'separator'},
    ...(['purr','treat','feed','medicine'] as const).map(actionItem),
    {type:'separator'},
    ...(['play','wave','stretch','groom','rest'] as const).map(actionItem),
    {type:'separator'},
    {label:'Open companion panel',click:() => showPanel('chat')}
  ]).popup({window:pet});
}
function guard(contents: WebContents) {
  contents.setWindowOpenHandler(() => ({action:'deny'}));
  contents.on('will-navigate', event => event.preventDefault());
  contents.session.setPermissionRequestHandler((_page,_permission,callback) => callback(false));
}
function makeWindow(options: Electron.BrowserWindowConstructorOptions, file: string, ready?: () => void) {
  const win = new BrowserWindow({
    ...options, show:false, webPreferences: {
      preload:join(__dirname,'preload.js'), sandbox:true, contextIsolation:true, nodeIntegration:false,
      backgroundThrottling:file !== 'pet.html'
    }
  });
  guard(win.webContents);
  if (ready) win.once('ready-to-show',ready);
  void win.loadFile(join(ui,file));
  return win;
}
const overlayWidth = 164;
const overlayHeight = 150;
function safePosition(pos?: {x:number;y:number}) {
  const area = (pos ? screen.getDisplayNearestPoint({x:pos.x + 82,y:pos.y + 75}) : screen.getPrimaryDisplay()).workArea;
  return {
    x: Math.max(area.x, Math.min(pos?.x ?? area.x + area.width - overlayWidth - 32, area.x + area.width - overlayWidth)),
    y: Math.max(area.y, Math.min(pos?.y ?? area.y + area.height - overlayHeight - 24, area.y + area.height - overlayHeight))
  };
}
function rememberPosition() {
  if (!pet?.isDestroyed() && pet) {
    const {x,y} = pet.getBounds();
    state.preferences.position = {x,y};
    persist();
  }
}
function restorePosition() {
  if (!pet) return;
  const target = safePosition(state.preferences.position);
  pet.setPosition(target.x,target.y);
  rememberPosition();
}
function makePet() {
  const coords = safePosition(state.preferences.position);
  pet = makeWindow({
    ...coords,width:overlayWidth,height:overlayHeight,transparent:true,frame:false,
    alwaysOnTop:state.preferences.appearance.alwaysOnTop,
    resizable:false,skipTaskbar:true,hasShadow:false,backgroundColor:'#00000000'
  },'pet.html',() => pet?.showInactive());
  pet.setMenuBarVisibility(false);
  pet.setIgnoreMouseEvents(true,{forward:true});
  ignored = true;
  hitPoll = setInterval(() => {
    if (!pet?.isVisible()) return;
    const point = screen.getCursorScreenPoint();
    const rect = pet.getBounds();
    const x = point.x - rect.x;
    const y = point.y - rect.y;
    const ellipse = (cx:number,cy:number,rx:number,ry:number) => ((x-cx)/rx)**2 + ((y-cy)/ry)**2 <= 1;
    const hit = ellipse(81,100,50,37) || ellipse(72,70,41,40) ||
      (x >= 39 && x <= 110 && y >= 27 && y <= 55) || ellipse(128,109,22,25);
    if (drag && Date.now() - drag.time > 7000) { drag = undefined; dragging = false; rememberPosition(); }
    const next = !drag && !hit;
    if (next !== ignored) { ignored = next; pet.setIgnoreMouseEvents(next,{forward:true}); }
  },42);
}
function showPanel(view?: string) {
  if (view) panelOpeningView = view;
  if (!panel) {
    panel = makeWindow({width:540,height:720,minWidth:410,minHeight:510, title:'Pip',backgroundColor:'#161d1a',
      autoHideMenuBar:true, icon:join(ui,'pip.png')},'panel.html',() => {
      panel?.show();
      if (view) tell(panel,'view',view);
    });
    panel.on('close', event => { if (!quitting) { event.preventDefault(); panel?.hide(); } });
    return;
  }
  panel.show();
  panel.focus();
  if (view) tell(panel,'view',view);
  status();
}
function pingTimers() {
  const now = Date.now();
  refreshPetCare(now);
  const due = state.items.filter(item => !item.delivered && item.due !== undefined && item.due <= now);
  if (!due.length) return;
  const alerts = due.map(item => ({text:item.text,due:item.due!})).sort((a,b) => b.due - a.due);
  state.alerts = alerts.concat(state.alerts).slice(0,200);
  for (const item of due) {
    if (item.interval && item.due) item.due = nextOccurrence(item.due,item.interval,now,item.localTime);
    else item.delivered = true;
  }
  unread = due.length === 1 ? due[0].text : String(due.length) + ' items due: ' + due.slice(0,4).map(item => item.text).join(', ');
  persist();
  status();
  if (!Notification.isSupported()) { showPanel('tools'); return; }
  const notification = new Notification({ title:'Pip · Due now', body:unread.slice(0,240),icon:join(ui,'pip.png') });
  notices.add(notification);
  notification.on('click', () => { notices.delete(notification); showPanel('tools'); });
  notification.on('close', () => notices.delete(notification));
  notification.on('failed', () => { notices.delete(notification); showPanel('tools'); });
  notification.show();
}
function registerTray() {
  tray = new Tray(nativeImage.createFromPath(join(ui,'pip.png')).resize({width:20,height:20}));
  tray.setToolTip('Pip');
  tray.setContextMenu(Menu.buildFromTemplate([
    {label:'Open Pip',click:() => showPanel('chat')},
    {label:'Browse offline tools',click:() => showPanel('tools')},
    {label:'Pet the cat',click:() => petAction('purr')},
    {label:'Play with the cat',click:() => petAction('play')},
    {label:'Give a treat',click:() => petAction('treat')},
    {label:'Give food',click:() => petAction('feed')},
    {label:'Wave to the cat',click:() => petAction('wave')},
    {label:'Show cat',click:() => {restorePosition(); pet?.showInactive();}},
    {label:'Hide cat',click:() => pet?.hide()},
    {type:'separator'}, {label:'Quit Pip',click:() => app.quit()}
  ]));
  tray.on('click',() => showPanel('chat'));
}
function field(value: unknown, limit = 300) {
  if (typeof value !== 'string' || value.length > limit) throw Error('Invalid or oversized input.');
  return value;
}
function activeProfile(id: string) {
  const profile = state.profiles.find(item => item.id === id);
  if (!profile) throw Error('Select an AI connection in Settings.');
  return profile;
}
async function requireChatGPTPlan() {
  const session = await chatgpt.getSession();
  if (session.status !== 'connected' || !session.sharing)
    throw Error('Connect your ChatGPT plan in Settings and grant Pip plan access.');
}
function chatById(id: string) {
  const chat = state.chats.find(chat => chat.id === id);
  if (!chat) throw Error('Open a conversation first.');
  return chat;
}
async function readKey(profile: Profile) {
  if (isCli(profile) || profile.auth === 'none') return '';
  if (!profile.secret) throw Error('Add the API key in Settings.');
  try { return (await safeStorage.decryptStringAsync(Buffer.from(profile.secret,'base64'))).result; }
  catch { throw Error('Windows could not read the saved key. Enter it again in Settings.'); }
}
async function saveProfile(raw: Record<string, unknown>) {
  const id = field(raw.id ?? '',80);
  const previous = id ? activeProfile(id) : undefined;
  const provider = field(raw.provider,30) as Provider;
  if (!allowedProviders.includes(provider)) throw Error('Choose a connection type.');
  const profile: Profile = {
    id:previous?.id ?? randomUUID(), name: field(raw.name,80).trim(), provider,
    protocol:raw.protocol === 'messages' ? 'messages' : 'chat', endpoint:field(raw.endpoint,1800).trim(),
    model:field(raw.model,200).trim(), auth:raw.auth === 'bearer' || raw.auth === 'x-api-key' ? raw.auth : 'none',
    stream:raw.stream !== false, command:field(raw.command ?? '',1800).trim()
  };
  if (!profile.name) throw Error('Give this connection a name.');
  if (isCli(profile)) {
    if (profile.command && (!isAbsolute(profile.command) || extname(profile.command).toLowerCase() !== '.exe')) throw Error('Pick an installed Windows .exe.');
  } else {
    endpoint(profile.endpoint);
    if (!profile.model) throw Error('Enter a model ID from your provider.');
    const key = field(raw.key ?? '',8192).trim();
    const sameDestination = previous?.endpoint === profile.endpoint && previous?.provider === provider && previous?.auth === profile.auth;
    if (profile.auth !== 'none' && key) {
      if (!(await safeStorage.isAsyncEncryptionAvailable())) throw Error('Windows credential encryption is temporarily unavailable.');
      profile.secret = (await safeStorage.encryptStringAsync(key)).toString('base64');
    } else if (profile.auth !== 'none' && sameDestination && !raw.clearKey) profile.secret = previous?.secret;
  }
  if (previous) state.profiles[state.profiles.indexOf(previous)] = profile;
  else state.profiles.push(profile);
  persist();
  status();
  return profile.id;
}
const filePicker = async (options: Electron.OpenDialogOptions) => {
  if (!panel) throw Error('Open the Pip panel first.');
  const selection = await dialog.showOpenDialog(panel,options);
  return selection.canceled ? '' : selection.filePaths[0];
};
const desktopActions: NativeActions = {
  copy: value => clipboard.writeText(value), paste: () => clipboard.readText(), open: path => shell.openPath(path),
  pickFolder: () => filePicker({properties:['openDirectory']}),
  async pickShortcut() {
    if (!panel) throw Error('Open the Pip panel first.');
    const choice = await dialog.showMessageBox(panel, {
      type:'question',title:'Pin a shortcut',message:'What would you like to pin?',
      buttons:['App','Folder','Cancel'],cancelId:2,defaultId:0
    });
    const folder = choice.response === 1;
    const path = choice.response === 2 ? '' : await filePicker(folder ? {properties:['openDirectory']}
      : {properties:['openFile'],filters:[{name:'Windows applications',extensions:['exe','lnk']}]});
    return {path,folder};
  }
};
async function desktopTool(name: string, value: string) {
  const result = nativeTools.has(name) ? await runNative(state,desktopActions,name,value) : runTool(state,name,value);
  if (name === 'copy' || name === 'paste') return result;
  persist();
  status();
  return result;
}
function handle(name: string, fn: (payload: any) => unknown, surface: 'panel' | 'pet' | 'both' = 'panel') {
  ipcMain.handle(name, async (event,payload) => {
    const valid = (surface !== 'pet' && event.sender === panel?.webContents) ||
      (surface !== 'panel' && event.sender === pet?.webContents);
    if (!valid || event.senderFrame !== event.sender.mainFrame) throw Error('This action does not belong to this window.');
    try { return {ok:true, value:await fn(payload)}; }
    catch (error) { return {ok:false, error:error instanceof Error ? error.message : 'The action could not be completed.'}; }
  });
}
function registerIpc() {
  handle('snapshot',() => publicState());
  handle('catalog',() => commands);
  handle('tool',({id,value}) => desktopTool(field(id,60),field(value,clipboardLimit)));
  handle('ack',() => { unread = ''; status(); });
  handle('appearance:catalog',() => ({themes,breeds}));
  handle('appearance:save',data => {
    state.preferences.appearance = normalizeAppearance(data);
    pet?.setAlwaysOnTop(state.preferences.appearance.alwaysOnTop);
    tell(pet,'breed',state.preferences.appearance.breed);
    persist();
    status();
  });
  handle('tools:favorite',raw => {
    const id = field(raw,60);
    if (!commands.some(([command]) => command === id)) throw Error('Choose an offline tool.');
    const favorites = state.preferences.favorites;
    state.preferences.favorites = favorites.includes(id) ? favorites.filter(item => item !== id) : [...favorites,id];
    persist();
    status();
  });
  handle('pet:state',() => ({
    reduced:state.preferences.reduced,thinking:!!pending && !!state.active,
    breed:state.preferences.appearance.breed,sleeping:petSleeping,autoNapSeconds:state.preferences.autoNapSeconds,
    condition:careCondition
  }), 'pet');
  handle('pet:action',petAction,'both');
  handle('pet:menu',openPetMenu,'pet');
  handle('pet:reset',() => {
    clearTimeout(savePosition);
    drag = undefined;
    dragging = false;
    delete state.preferences.position;
    restorePosition();
    pet?.showInactive();
  });
  handle('pet:open',() => showPanel('chat'),'pet');
  handle('pet:drag',({phase}) => {
    if (!pet) return;
    if (phase === 'start') {
      const [x,y] = pet.getPosition();
      drag = {cursor:screen.getCursorScreenPoint(),origin:{x,y},time:Date.now()};
      dragging = false;
    } else if (phase === 'move' && drag) {
      movePetDrag();
    } else if (phase === 'end' && drag) {
      movePetDrag();
      const moved = dragging;
      drag = undefined;
      dragging = false;
      if (moved) {
        const [x,y] = pet.getPosition();
        const target = safePosition({x,y});
        pet.setPosition(target.x,target.y);
        clearTimeout(savePosition);
        savePosition = setTimeout(rememberPosition,150);
      }
      return moved;
    }
  },'pet');
  handle('preferences',({reduced,login,catName,autoNapSeconds}) => {
    state.preferences.reduced = !!reduced;
    state.preferences.catName = field(catName,30).trim() || 'Pip';
    if (autoNapSeconds !== undefined) state.preferences.autoNapSeconds = normalizeAutoNap(autoNapSeconds);
    if (app.isPackaged && !!login !== state.preferences.login) {
      app.setLoginItemSettings({openAtLogin:!!login,name:'PipDesktop'});
      state.preferences.login = app.getLoginItemSettings().openAtLogin;
    }
    persist();
    tell(pet,'reduced',!!reduced);
    tell(pet,'auto-nap',state.preferences.autoNapSeconds);
    status();
  });
  handle('profile:pick',() => filePicker({properties:['openFile'],filters:[{name:'Windows executables',extensions:['exe']}]}));
  handle('profile:save',saveProfile);
  handle('account:info',() => chatgpt.getSession());
  handle('account:usage',manageChatGPTUsage);
  handle('account:sign-in',() => withRequest(async signal => {
    chatgptModels = [];
    const session = await chatgpt.getSession();
    return chatgpt.signIn({
      signal,
      newProfile:session.status === 'disconnected' && !!session.identity,
      reconsent:session.status === 'connected' && !session.sharing
    });
  },false,300_000));
  handle('account:cancel',() => chatgpt.cancelSignIn());
  handle('account:disconnect',() => withRequest(async () => {
    await chatgpt.disconnect();
    chatgptModels = [];
    delete state.chatgptModel;
    if (state.active === chatgptMode) state.active = '';
    persist();
    status();
  },false,30_000));
  handle('account:models',() => withRequest(async signal => {
    await requireChatGPTPlan();
    const models = await chatgpt.listModels({signal});
    signal.throwIfAborted();
    chatgptModels = models;
    if (!models.some(model => model.slug === state.chatgptModel)) {
      state.chatgptModel = models[0]?.slug;
      persist();
      status();
    }
    if (!models.length) throw Error('Your ChatGPT account returned no models for plan usage.');
    return models;
  },false,35_000));
  handle('account:model',id => {
    const model = field(id,200);
    if (!chatgptModels.some(choice => choice.slug === model)) throw Error('Choose a model from your account’s model list.');
    state.chatgptModel = model;
    persist();
    status();
  });
  handle('profile:delete',id => {
    const profile = activeProfile(field(id,80));
    if (state.active === id) { stop(); state.active = ''; }
    state.profiles.splice(state.profiles.indexOf(profile),1);
    persist();
    status();
  });
  handle('profile:select',async id => {
    const change = ++modeChange;
    const value = field(id,80);
    if (value === chatgptMode) {
      await requireChatGPTPlan();
      if (!state.chatgptModel) throw Error('Load the ChatGPT model list in Settings first.');
    } else if (value) activeProfile(value);
    if (change !== modeChange) return;
    stop();
    state.active = value;
    persist();
    status();
  });
  handle('profile:test',async ({id,oneTime}) => {
    if (!state.active && oneTime !== true) throw Error('Run this as an explicit one-time test or select an AI connection first.');
    const profile = activeProfile(field(id,80));
    return withRequest(async signal => {
      if (isCli(profile)) return 'Ready · ' + await checkCli(profile,cliCwd,signal);
      let received = false;
      await chatApi(profile,await readKey(profile),[{role:'user',content:'Reply with OK.'}],signal,text => { received ||= !!text.trim(); });
      if (!received) throw Error('Connected, but the endpoint returned no text.');
      return 'Connected. The model replied.';
    },false,35_000);
  });
  handle('chat:new',() => {
    const chat = {id:randomUUID(),title:defaultChatTitle,turns:[],updatedAt:Date.now()};
    state.chats.unshift(chat);
    persist();
    status();
    return chat.id;
  });
  handle('chat:rename',({id,title}) => {
    const chat = chatById(field(id,80));
    renameConversation(chat,field(title,80));
    chat.updatedAt = Date.now();
    persist();
    status();
  });
  handle('chat:export',async id => {
    const chat = chatById(field(id,80));
    if (!chat.turns.length) throw Error('Send a message before exporting this conversation.');
    if (!panel) throw Error('Open the Pip panel first.');
    const output = conversationExport(chat,state.preferences.catName);
    const selection = await dialog.showSaveDialog(panel,{
      title:'Export conversation',defaultPath:join(app.getPath('documents'),output.fileName),
      filters:[{name:'Plain text',extensions:['txt']}]
    });
    if (selection.canceled || !selection.filePath) return false;
    await writeFile(selection.filePath,output.text,'utf8');
    return true;
  });
  handle('chat:delete',id => {
    if (pending) throw Error('Stop the current request first.');
    const chat = chatById(field(id,80));
    state.chats.splice(state.chats.indexOf(chat),1);
    persist();
    status();
  });
  handle('chat:stop',stop);
  handle('chat:send',async ({chatId, message, retry, requestId, mode}) => {
    if (mode !== undefined && mode !== state.active) throw Error('The selected AI connection changed. Send your message again.');
    const profile = state.active === chatgptMode ? undefined : activeProfile(state.active);
    const chat = chatById(field(chatId,80));
    const id = field(requestId,80);
    return withRequest(async signal => {
      const accountModel = state.chatgptModel;
      if (!profile) {
        await requireChatGPTPlan();
        if (!accountModel) throw Error('Select a ChatGPT model in Settings.');
        signal.throwIfAborted();
      }
      if (retry) {
        if (chat.turns.at(-1)?.role !== 'user') throw Error('There is no unanswered message to retry.');
      } else {
        const content = field(message,20_000).trim();
        if (!content) throw Error('Enter a message.');
        chat.turns.push({role:'user',content});
        chat.updatedAt = Date.now();
        titleFromMessage(chat,content);
        persist();
        status();
      }
      let output = '';
      const onText = (text:string) => {
        if (signal.aborted) return;
        if (output.length + text.length > 100_000) throw Error('The reply exceeded the chat size limit.');
        output += text;
        tell(panel,'chat:chunk',{id,text});
      };
      const history = chat.turns.slice(-24);
      if (history[0]?.role === 'assistant') history.shift();
      const companionName = state.preferences.catName;
      if (!profile) await streamPipChatGPT(chatgpt,accountModel!,history,signal,onText,companionName);
      else if (isCli(profile)) await chatCli(profile,cliCwd,history,signal,onText,undefined,companionName);
      else await chatApi(profile,await readKey(profile),history,signal,onText,companionName);
      if (signal.aborted) throw signal.reason;
      if (!output.trim()) throw Error('The connection returned no reply. Check the selected model or CLI.');
      chat.turns.push({role:'assistant',content:output});
      chat.updatedAt = Date.now();
      persist();
      status();
    },true,180_000);
  });
}
function movePetDrag() {
  if (!pet || !drag) return;
  const point = screen.getCursorScreenPoint();
  const dx = point.x - drag.cursor.x;
  const dy = point.y - drag.cursor.y;
  if (dragging || Math.hypot(dx,dy) > 5) {
    dragging = true;
    pet.setPosition(drag.origin.x + dx,drag.origin.y + dy);
  }
  drag.time = Date.now();
}
function stop() { pending?.abort(Error('Request stopped.')); }
async function withRequest<T>(fn: (signal: AbortSignal) => Promise<T>, showMood: boolean, limit: number) {
  if (pending) throw Error('A request is already running. Stop it or let it finish.');
  const controller = new AbortController();
  pending = controller;
  const timeout = setTimeout(() => controller.abort(Error('The request timed out. Check the connection and retry.')),limit);
  if (showMood) animate('thinking');
  try { return await fn(controller.signal); }
  catch (error) { if (controller.signal.aborted) throw controller.signal.reason; throw error; }
  finally { clearTimeout(timeout); pending = undefined; if (showMood) animate('idle'); }
}

if (process.env.PIP_SMOKE_DATA && !app.isPackaged) app.setPath('userData',process.env.PIP_SMOKE_DATA);
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.setAppUserModelId(process.defaultApp ? process.execPath : 'app.pip.desktop');
  app.on('second-instance', () => {
    if (!state) openPanelAtStartup = true;
    else showPanel();
  });
  app.whenReady().then(() => {
    data = app.getPath('userData');
    cliCwd = join(data,'agent-workspace');
    mkdirSync(cliCwd,{recursive:true});
    state = load();
    refreshPetCare();
    chatgpt = createChatGPTAccount(data);
    registerIpc();
    makePet();
    registerTray();
    if (openPanelAtStartup) showPanel();
    pulse = setInterval(pingTimers,1000);
    powerMonitor.on('resume',pingTimers);
    screen.on('display-removed',restorePosition);
    screen.on('display-metrics-changed',restorePosition);
    setTimeout(pingTimers,1000);
  }).catch(error => { dialog.showErrorBox('Pip could not start',String(error)); app.quit(); });
  app.on('before-quit',() => {
    quitting = true;
    stop();
    clearInterval(pulse);
    clearInterval(hitPoll);
    clearTimeout(savePosition);
    if (state) rememberPosition();
  });
  app.on('window-all-closed',() => {});
}
