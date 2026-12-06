'use strict';

const $ = id => document.getElementById(id);
const call = (action, payload) => window.pip.call(action,payload);
const listen = (action, handler) => window.pip.listen(action,handler);
const CHATGPT = 'chatgpt-account';
const modes = {
  openai:['OpenAI','https://api.openai.com/v1/chat/completions','chat','bearer'],
  anthropic:['Anthropic','https://api.anthropic.com/v1/messages','messages','x-api-key'],
  deepseek:['DeepSeek','https://api.deepseek.com/chat/completions','chat','bearer'],
  compatible:['OpenAI-compatible endpoint','','chat','bearer'],
  messages:['Anthropic-compatible endpoint','','messages','x-api-key'],
  ollama:['Ollama','http://127.0.0.1:11434/v1/chat/completions','chat','none'],
  codex:['Codex CLI','','chat','none'],
  claude:['Claude Code','','chat','none']
};
let snapshot = {active:'',profiles:[],chats:[],preferences:{catName:'Pip'}};
let catalog = [];
let current = 'chat';
let viewArrived = false;
let group = 'All';
let selectedTool;
let toolRevision = 0;
let chatId = '';
let renameChatId = '';
let savingTitle = false;
let exportingChat = false;
let editId = '';
let profileHadKey = false;
let busy = false;
let activeRequest = '';
let requestMode = '';
let partial = '';
let offlineMessages = [];
let testing = '';
let editingPreferences = false;
let account = {status:'disconnected',sharing:false};
let accountModels = [];
let accountWorking = '';
let appearanceOptions = {themes:[],breeds:[]};
let appearanceDraft;
let appearanceDirty = false;
let portraitFrame = 0;
let portraitPose = 'idle';
let portraitStart = 0;
let portraitUntil = 0;

function el(tag, text, css) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (css) node.className = css;
  return node;
}
function button(text, action, css = 'quiet') {
  const control = el('button',text,css);
  control.type = 'button';
  control.addEventListener('click',action);
  return control;
}
function option(text,value) {
  const opt = el('option',text);
  opt.value = value;
  return opt;
}
function messageError(id,error) {
  $(id).hidden = false;
  $(id).textContent = typeof error === 'string' ? error : error.message;
}
function view(id) {
  if (!['chat','tools','settings'].includes(id)) return;
  current = id;
  document.querySelectorAll('[data-view]').forEach(control => {
    if (control.dataset.view === id) control.setAttribute('aria-current','page');
    else control.removeAttribute('aria-current');
  });
  for (const name of ['chat','tools','settings']) $(name).hidden = name !== id;
  if (id === 'settings' && !accountWorking) void refreshAccount();
}
function chatStatus(text) {
  const element = $('chat-status');
  element.textContent = text || '';
  element.hidden = !text;
}
function bubble(role, text, pending = false) {
  const element = el('article',undefined,'bubble ' + role);
  const heading = el('div',undefined,'bubble-head');
  heading.append(el('span',role === 'user' ? 'You' : snapshot.preferences.catName || 'Pip','speaker'));
  if (role === 'assistant' && !pending) {
    const copy = button('Copy',async () => {
      try { await call('tool',{id:'copy',value:text}); chatStatus('Reply copied.'); }
      catch (error) { messageError('chat-error',error); }
    });
    copy.setAttribute('aria-label','Copy Pip’s reply');
    heading.append(copy);
  }
  element.append(heading,el('p',text));
  return element;
}
function renderChat() {
  const ai = !!snapshot.active;
  const conversation = snapshot.chats.find(chat => chat.id === chatId);
  const turns = ai ? conversation?.turns ?? [] : offlineMessages;
  const transcript = $('transcript');
  const nearBottom = transcript.scrollHeight - transcript.clientHeight - transcript.scrollTop < 120;
  $('welcome').hidden = !!(turns.length || partial);
  $('welcome-title').textContent = ai ? 'What’s on your mind?' : 'What’s on your list?';
  $('welcome-text').textContent = ai ? 'Send a message, or use a slash command to run an offline tool.' : 'Set a timer, save a note, or plan your day. Your offline tools are ready.';
  $('messages').replaceChildren(...turns.map(turn => bubble(turn.role,turn.content)));
  if (ai && partial) $('messages').append(bubble('assistant',partial,true));
  if (nearBottom || busy) transcript.scrollTop = transcript.scrollHeight;
  $('history-bar').hidden = !ai;
  $('active-chat-title').textContent = conversation?.title || 'No conversation selected';
  $('active-chat-title').title = conversation?.title || '';
  if (!ai && $('history-drawer').open) $('history-drawer').close();
  if ($('history-drawer').open) renderHistory();
  $('delete-chat').disabled = !conversation || busy;
  $('rename-chat').disabled = !conversation || busy || savingTitle;
  $('export-chat').disabled = !conversation?.turns.length || busy || exportingChat;
  $('rename-chat-form').hidden = !ai || !conversation || conversation.id !== renameChatId;
  $('save-chat-title').disabled = savingTitle || busy;
  $('new-chat').disabled = busy;
  $('history-new').disabled = busy;
  $('send').disabled = busy;
  $('retry').hidden = !ai || conversation?.turns.at(-1)?.role !== 'user' || busy;
  $('stop').hidden = !busy || !activeRequest;
  $('compose-hint').textContent = ai ? 'Slash commands run locally.' : 'Your commands run on this PC.';
  $('prompt').placeholder = ai ? 'Message ' + (snapshot.preferences.catName || 'Pip') + '…' : 'Try /remind in 20m | Take a break';
}
function renderHistory() {
  const query = $('history-search').value;
  const matches = historyMatches(snapshot.chats,query);
  $('history-count').textContent = matches.length
    ? matches.length + (matches.length === 1 ? ' conversation' : ' conversations')
    : query.trim() ? 'No conversations match your search.' : 'No saved conversations yet.';
  const focused = document.activeElement?.dataset.chatId;
  const entries = matches.map(chat => {
    const entry = button(undefined,() => {
      chatId = chat.id;
      renameChatId = '';
      $('chat-error').hidden = true;
      chatStatus('');
      $('history-drawer').close();
      renderChat();
      $('prompt').focus();
    },'history-entry');
    entry.dataset.chatId = chat.id;
    if (chatId === chat.id) entry.setAttribute('aria-current','true');
    entry.disabled = busy;
    entry.append(el('strong',chat.title),el('small',historyPreview(chat)));
    return entry;
  });
  $('history-list').replaceChildren(...entries);
  if (focused) entries.find(entry => entry.dataset.chatId === focused)?.focus();
}
function openHistory() {
  if (!snapshot.active || $('history-drawer').open) return;
  $('history-search').value = '';
  $('history-drawer').showModal();
  renderHistory();
  $('history-search').focus();
}
function renderProfiles() {
  const profiles = snapshot.profiles.map(profile => {
    const entry = el('div',undefined,'profile-entry row');
    const label = el('div');
    label.append(el('strong',profile.name),el('small',modes[profile.provider][0] + (snapshot.active === profile.id ? ' · Active' : '')));
    const controls = el('div',undefined,'controls');
    const use = button('Use',() => setMode(profile.id));
    use.disabled = snapshot.active === profile.id;
    const test = button(testing === profile.id ? 'Testing…' : 'Test',async () => {
      let oneTime = false;
      if (!snapshot.active) {
        oneTime = window.confirm('Run one connection test while No AI is selected? An API test sends “Reply with OK.” to this endpoint. A CLI test checks the installed program and its version.');
        if (!oneTime) return;
      }
      testing = profile.id;
      renderProfiles();
      await showSettingsResult(async () => await call('profile:test',{id:profile.id,oneTime}));
      testing = '';
      renderProfiles();
    });
    test.disabled = !!testing;
    controls.append(use,test,button('Edit',() => editProfile(profile)),button('Remove',async () => {
      if (window.confirm('Remove the connection “' + profile.name + '”?')) await showSettingsResult(async () => {
        await call('profile:delete',profile.id);
        if (editId === profile.id) $('profile-form').hidden = true;
        return 'Connection removed.';
      });
    }));
    entry.append(label,controls);
    return entry;
  });
  $('profile-list').replaceChildren(...(profiles.length ? profiles : [el('p','No AI connections saved.','muted')]));
}
function update(next) {
  if (next.active !== snapshot.active) {
    partial = '';
    activeRequest = '';
    renameChatId = '';
    chatStatus('');
  }
  const favoritesChanged = JSON.stringify(next.preferences.favorites) !== JSON.stringify(snapshot.preferences.favorites);
  snapshot = next;
  if (chatId && !next.chats.some(chat => chat.id === chatId)) chatId = '';
  if (!chatId && next.chats.length) chatId = next.chats[0].id;
  $('name').textContent = next.preferences.catName;
  renderMode();
  renderAccount();
  $('notice').hidden = !next.unread;
  $('notice-text').textContent = next.unread ? 'Due · ' + next.unread : '';
  displayUpcoming();
  if (!editingPreferences) {
    $('cat-name').value = next.preferences.catName;
    $('reduced').checked = next.preferences.reduced;
    $('login').checked = next.preferences.login;
    $('auto-nap').value = String(next.preferences.autoNapSeconds ?? 80);
  }
  if (!appearanceDirty && appearanceOptions.themes.length) {
    const saved = next.preferences.appearance;
    appearanceDraft = {...saved,accents:{...saved.accents}};
    renderAppearance();
  }
  if (favoritesChanged && catalog.length) renderTools();
  $('pet-rest').textContent = next.petSleeping ? 'Wake' : 'Nap';
  const condition = next.petCondition || 'healthy';
  $('pet-condition').textContent = {healthy:'Feeling good',hungry:'Hungry',sick:'Needs medicine'}[condition];
  $('pet-condition').dataset.condition = condition;
  $('pet-medicine').disabled = condition !== 'sick';
  drawPortrait();
  renderChat();
  renderProfiles();
}
function renderAppearance() {
  const theme = appearanceOptions.themes.find(item => item.id === appearanceDraft.theme);
  const breed = appearanceOptions.breeds.find(item => item.id === appearanceDraft.breed);
  if (!theme || !breed) return;
  const root = document.documentElement;
  const colors = accentColors(appearanceDraft.accents[theme.id] || theme.accent,theme.background,theme.dark);
  root.dataset.theme = theme.id;
  root.style.setProperty('--green',colors.fill);
  root.style.setProperty('--green-ink',colors.ink);
  root.style.setProperty('--accent-text',colors.text);
  $('theme-choice').value = theme.id;
  $('theme-color').value = colors.fill;
  $('theme-color-reset').disabled = !appearanceDraft.accents[theme.id];
  $('breed-choice').value = breed.id;
  $('breed-description').textContent = breed.description;
  $('cat-on-top').checked = appearanceDraft.alwaysOnTop;
  drawCat(document.querySelector('.breed-preview canvas'),0,'idle',true,breed.id);
}
function previewAppearance() {
  appearanceDirty = true;
  $('appearance-status').textContent = 'Save appearance to keep these changes.';
  renderAppearance();
}
function drawPortrait(now = performance.now()) {
  const breed = snapshot.preferences.appearance?.breed || 'orange';
  const reduced = !!snapshot.preferences.reduced || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isEffect = now < portraitUntil;
  const pose = isEffect ? portraitPose : snapshot.petSleeping ? 'nap' : 'idle';
  const progress = isEffect ? (now-portraitStart)/CAT_ACTION_MS[pose] : 0;
  drawCat(document.querySelector('.portrait canvas'),now/1000,pose,reduced,breed,progress,snapshot.petCondition);
  if (portraitFrame) cancelAnimationFrame(portraitFrame);
  if (isEffect) portraitFrame = requestAnimationFrame(drawPortrait);
}
function companionEffect(mood) {
  if (!Object.hasOwn(CAT_ACTION_MS,mood)) return;
  portraitPose = mood;
  portraitStart = performance.now();
  portraitUntil = portraitStart + CAT_ACTION_MS[mood];
  drawPortrait();
}
function renderMode() {
  const options = [option('No AI',''),...snapshot.profiles.map(profile => option(profile.name,profile.id))];
  if (account.sharing || snapshot.active === CHATGPT) options.splice(1,0,option('ChatGPT account',CHATGPT));
  $('mode').replaceChildren(...options);
  $('mode').value = snapshot.active;
  $('mode').parentElement.classList.toggle('online',!!snapshot.active);
}
function renderAccount() {
  const connected = account.status === 'connected';
  const eligible = connected && account.sharing;
  const identity = account.identity?.email || account.identity?.name;
  $('account-status').textContent = accountWorking === 'sign-in' ? 'Finish signing in in your browser.' :
    eligible ? (identity ? identity + ' · ' : '') + 'ChatGPT plan connected' :
    connected ? 'Signed in. Grant permission to use your ChatGPT plan in Pip.' :
    account.status === 'reauth_required' ? 'Sign in again to reconnect your ChatGPT plan.' : 'No ChatGPT account connected.';
  $('account-connect').hidden = eligible || accountWorking === 'sign-in';
  $('account-connect').disabled = !!accountWorking;
  $('account-connect').textContent = connected ? 'Enable ChatGPT plan usage' : 'Continue with ChatGPT';
  $('account-cancel').hidden = accountWorking !== 'sign-in';
  $('account-usage').hidden = !connected;
  $('account-disconnect').hidden = !connected && account.status !== 'reauth_required';
  $('account-disconnect').disabled = !!accountWorking;
  $('account-tools').hidden = !eligible;
  $('account-model').replaceChildren(...(accountModels.length
    ? accountModels.map(model => option(model.displayName,model.slug))
    : [option(snapshot.chatgptModel || 'Load models',snapshot.chatgptModel || '')]));
  $('account-model').value = snapshot.chatgptModel || (accountModels[0]?.slug ?? '');
  $('account-model').disabled = !accountModels.length || !!accountWorking;
  $('account-load').disabled = !!accountWorking;
  $('account-load').textContent = accountModels.length ? 'Refresh models' : 'Load models';
  $('account-use').disabled = !snapshot.chatgptModel || !!accountWorking || snapshot.active === CHATGPT;
  $('account-use').textContent = snapshot.active === CHATGPT ? 'In use' : 'Use ChatGPT account';
}
async function refreshAccount() {
  try { account = await call('account:info'); renderMode(); renderAccount(); }
  catch (error) { messageError('account-error',error); }
}
async function accountAction(action, callback) {
  if (accountWorking) return;
  accountWorking = action;
  $('account-error').hidden = true;
  renderAccount();
  try { await callback(); }
  catch (error) { messageError('account-error',error); }
  finally { accountWorking = ''; await refreshAccount(); }
}
function displayUpcoming() {
  const items = snapshot.upcoming || [];
  $('upcoming').hidden = !(items.length || snapshot.unread);
  const date = new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short'});
  $('due-list').replaceChildren(...items.map(item => {
    const remaining = item.due - Date.now();
    const when = remaining <= 0 ? 'Due now' : remaining < 60000
      ? Math.ceil(remaining / 1000) + ' sec' : remaining < 3600000
      ? Math.ceil(remaining / 60000) + ' min' : date.format(item.due);
    return el('li',item.text + ' · ' + when);
  }));
}
async function setMode(id) {
  $('chat-error').hidden = true;
  try { await call('profile:select',id); }
  catch (error) {
    renderMode();
    messageError(current === 'settings' ? (id === CHATGPT ? 'account-error' : 'settings-status') : 'chat-error',error);
  }
}
async function showSettingsResult(action) {
  try { $('settings-status').textContent = await action(); }
  catch (error) { messageError('settings-status',error); }
}
function providerDetails() {
  const cli = ['codex','claude'].includes($('provider').value);
  $('api-fields').hidden = cli;
  $('cli-fields').hidden = !cli;
  $('cli-auth-note').textContent = $('provider').value === 'claude'
    ? 'Claude Code in Pip uses ANTHROPIC_API_KEY from your environment.'
    : 'Uses the CLI’s existing sign-in. The CLI may connect to its provider over the internet.';
  $('model-label').textContent = cli ? 'Model override (optional)' : 'Model ID';
  $('model').required = !cli;
  $('endpoint').required = !cli;
  $('key-row').hidden = $('auth').value === 'none';
  $('clear-row').hidden = $('key-row').hidden || !profileHadKey;
}
function editProfile(profile) {
  editId = profile?.id || '';
  profileHadKey = !!profile?.hasKey;
  $('profile-title').textContent = editId ? 'Edit connection' : 'New connection';
  $('provider').value = profile?.provider || 'openai';
  const preset = modes[$('provider').value];
  $('profile-name').value = profile?.name ?? preset[0];
  $('endpoint').value = profile?.endpoint ?? preset[1];
  $('protocol').value = profile?.protocol ?? preset[2];
  $('auth').value = profile?.auth ?? preset[3];
  $('model').value = profile?.model || '';
  $('command').value = profile?.command || '';
  $('key').value = '';
  $('key').placeholder = profileHadKey ? 'Saved key · leave blank to keep' : 'Enter your API key';
  $('clear-key').checked = false;
  $('stream').checked = profile?.stream ?? true;
  $('profile-form').hidden = false;
  providerDetails();
  $('provider').focus();
}
function renderTools() {
  const query = $('tool-search').value.toLowerCase().trim();
  const groups = ['All','Favorites', ...new Set(catalog.map(tool => tool[2]))];
  const favoriteTools = snapshot.preferences.favorites || [];
  const focusedTile = document.activeElement?.dataset.toolAction;
  const controls = Array.from($('categories').children);
  if (!controls.length && catalog.length) {
    for (const name of groups) {
      const control = button(name,() => { group = name; renderTools(); },'');
      $('categories').append(control);
    }
  }
  for (const control of $('categories').children) control.setAttribute('aria-pressed', String(control.textContent === group));
  const relevant = catalog.filter(tool => (group === 'All' || tool[2] === group ||
    (group === 'Favorites' && favoriteTools.includes(tool[0]))) && tool.join(' ').toLowerCase().includes(query));
  $('tool-grid').replaceChildren(...(relevant.length ? relevant.map(tool => {
    const control = button(tool[1],() => openTool(tool),'tool-tile');
    control.dataset.toolAction = 'open-' + tool[0];
    control.append(el('span','/' + tool[0]));
    const starred = favoriteTools.includes(tool[0]);
    const star = button(starred ? '★' : '☆',async () => {
      star.disabled = true;
      $('tool-search-error').hidden = true;
      try { await call('tools:favorite',tool[0]); }
      catch (error) { messageError('tool-search-error',error); }
      finally { star.disabled = false; }
    },'tool-star');
    star.dataset.toolAction = 'star-' + tool[0];
    star.setAttribute('aria-label','Favorite ' + tool[1]);
    star.setAttribute('aria-pressed',String(starred));
    const card = el('div',undefined,'tool-card');
    card.append(control,star);
    return card;
  }) : [el('p',group === 'Favorites' && !query ? 'Use a star to save a favorite tool.' : 'No matching tools.','muted')]));
  if (focusedTile) {
    const target = Array.from($('tool-grid').querySelectorAll('button')).find(item => item.dataset.toolAction === focusedTile);
    (target || $('categories').querySelector('[aria-pressed=true]'))?.focus();
  }
}
function openTool(tool) {
  selectedTool = tool;
  toolRevision++;
  $('run-tool').disabled = false;
  $('selected-tool').hidden = false;
  $('tool-form').hidden = false;
  $('tool-title').textContent = tool[1];
  $('argument-label').textContent = tool[3] || '';
  $('argument-label').hidden = !tool[3];
  $('tool-argument').hidden = !tool[3];
  $('tool-argument').value = '';
  $('tool-result').hidden = true;
  $('copy-result').hidden = true;
  $('tool-action-status').hidden = true;
  $('selected-tool').scrollIntoView({block:'nearest'});
  $(tool[3] ? 'tool-argument' : 'run-tool').focus();
}
async function runLocal(content) {
  const durationWords = value => value.replace(/(\d+(?:\.\d+)?)\s*(days?|hours?|hrs?|minutes?|mins?|seconds?|secs?)\b/gi, (_, amount, unit) => amount + unit[0].toLowerCase());
  const aliases = [
    [/^(?:start|set)(?: a)? timer (?:for )?(.+)$/i, value => '/timer ' + durationWords(value)],
    [/^remind me in (.+?) to (.+)$/i, (when,what) => '/remind in ' + durationWords(when) + ' | ' + what],
    [/^(?:add a task|add task|new task)(?:\s*:\s*|\s+)(.+)$/i, value => '/task ' + value],
    [/^(?:save a note|take a note|new note)(?:\s*:\s*|\s+)(.+)$/i, value => '/note ' + value],
    [/^(?:show (?:my )?agenda|what(?:’|')s on my agenda)\??$/i, () => '/agenda'],
    [/^(?:show (?:my )?tasks|list (?:my )?tasks)$/i, () => '/tasks']
  ];
  for (const [pattern,convert] of aliases) {
    const match = pattern.exec(content);
    if (match) { content = convert(...match.slice(1)); break; }
  }
  const match = /^\/([\w-]+)(?:[ \t\r\n]([\s\S]*))?$/.exec(content);
  if (!match || !catalog.some(tool => tool[0] === match[1])) {
    const query = (match?.[1] || content).toLowerCase().replace(/^\//,'').split(/\s+/)[0];
    const suggestions = catalog.filter(tool => tool.join(' ').toLowerCase().includes(query)).slice(0,5);
    return 'Choose an offline tool or enter a slash command.\n' + (suggestions.length ? suggestions : catalog.slice(0,4))
      .map(tool => '/' + tool[0] + ' · ' + tool[1]).join('\n');
  }
  return call('tool',{id:match[1],value:match[2] || ''});
}
async function post(content, retry = false) {
  if (busy || (!content && !retry)) return;
  $('chat-error').hidden = true;
  chatStatus('');
  if (!snapshot.active || content.startsWith('/')) {
    busy = true;
    renderChat();
    try {
      const result = await runLocal(content);
      if (snapshot.active) {
        view('tools');
        const tool = catalog.find(tool => tool[0] === content.slice(1).split(/\s/)[0]);
        if (tool) openTool(tool);
        else {
          selectedTool = undefined;
          $('selected-tool').hidden = false;
          $('tool-title').textContent = 'Command help';
          $('tool-form').hidden = true;
        }
        $('tool-result').textContent = result;
        $('tool-result').hidden = false;
        $('copy-result').hidden = false;
      } else {
        offlineMessages.push({role:'user',content},{role:'assistant',content:result});
        if (offlineMessages.length > 100) offlineMessages = offlineMessages.slice(-100);
      }
    } catch (error) { messageError('chat-error',error); }
    finally { busy = false; renderChat(); $('transcript').scrollTop = $('transcript').scrollHeight; }
    return;
  }
  busy = true;
  partial = '';
  const requestId = crypto.randomUUID();
  activeRequest = requestId;
  requestMode = snapshot.active;
  const recoverDraft = () => {
    if (!retry && !$('prompt').value) $('prompt').value = content;
  };
  renderChat();
  try {
    if (!chatId) chatId = await call('chat:new');
    if (requestId !== activeRequest) { recoverDraft(); return; }
    await call('chat:send',{chatId,message:content,retry,requestId,mode:requestMode});
  } catch (error) {
    if (/selected AI connection changed/.test(error.message)) recoverDraft();
    if (requestId === activeRequest) messageError('chat-error',error);
  }
  finally { busy = false; partial = ''; activeRequest = ''; requestMode = ''; renderChat(); }
}

document.querySelectorAll('[data-view]').forEach(control => control.addEventListener('click',() => view(control.dataset.view)));
document.querySelectorAll('[data-go]').forEach(control => control.addEventListener('click',() => view(control.dataset.go)));
document.querySelectorAll('[data-shortcut]').forEach(control => control.addEventListener('click',() => void post('/' + control.dataset.shortcut)));
$('mode').addEventListener('change',() => void setMode($('mode').value));
$('account-connect').addEventListener('click',() => void accountAction('sign-in',async () => {
  accountModels = [];
  account = await call('account:sign-in');
  if (account.error) throw Error(account.error.message);
  if (account.sharing) accountModels = await call('account:models');
}));
$('account-cancel').addEventListener('click',() => void call('account:cancel'));
$('account-load').addEventListener('click',() => void accountAction('models',async () => {
  accountModels = await call('account:models');
}));
$('account-use').addEventListener('click',() => void setMode(CHATGPT));
$('account-model').addEventListener('change',() => {
  const model = $('account-model').value;
  void accountAction('model',() => call('account:model',model));
});
$('account-usage').addEventListener('click',async () => {
  try { await call('account:usage'); }
  catch (error) { messageError('account-error',error); }
});
$('account-disconnect').addEventListener('click',() => void accountAction('disconnect',async () => {
  await call('account:disconnect');
  accountModels = [];
}));
$('ack').addEventListener('click',() => void call('ack'));
for (const [id,action] of [
  ['pet-button','purr'],['pet-play','play'],['pet-treat','treat'],['pet-feed','feed'],
  ['pet-medicine','medicine'],['pet-wave','wave'],['pet-rest','rest']
]) {
  $(id).addEventListener('click',async () => {
    try {
      $('pet-status').textContent = '';
      await call('pet:action',action);
      if (action === 'rest') $('pet-status').textContent = snapshot.petSleeping ? 'Time for a nap.' : 'Wide awake.';
      if (action === 'wave') $('pet-status').textContent = (snapshot.preferences.catName || 'Pip') + ' waves back.';
      if (action === 'feed') $('pet-status').textContent = 'Meal served.';
      if (action === 'medicine') $('pet-status').textContent = (snapshot.preferences.catName || 'Pip') + ' feels better.';
    } catch (error) { messageError('pet-status',error); }
  });
}
$('history-open').addEventListener('click',openHistory);
$('history-close').addEventListener('click',() => $('history-drawer').close());
$('history-search').addEventListener('input',renderHistory);
$('history-search').addEventListener('keydown',event => {
  const first = $('history-list').querySelector('button:not(:disabled)');
  if (!first || (event.key !== 'ArrowDown' && event.key !== 'Enter') || event.isComposing) return;
  event.preventDefault();
  if (event.key === 'Enter') first.click();
  else first.focus();
});
$('history-list').addEventListener('keydown',event => {
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
  const rows = [...$('history-list').querySelectorAll('button:not(:disabled)')];
  const cursor = rows.indexOf(document.activeElement);
  if (cursor < 0) return;
  event.preventDefault();
  if (event.key === 'ArrowUp' && cursor === 0) $('history-search').focus();
  else rows[cursor+(event.key === 'ArrowDown' ? 1 : -1)]?.focus();
});
document.addEventListener('keydown',event => {
  if (current === 'chat' && snapshot.active && event.ctrlKey && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    openHistory();
  }
});
let creatingChat = false;
async function newChat() {
  if (creatingChat || busy) return;
  creatingChat = true;
  $('new-chat').disabled = true;
  $('history-new').disabled = true;
  try {
    chatId = await call('chat:new');
    if ($('history-drawer').open) $('history-drawer').close();
    renameChatId = '';
    chatStatus('');
    $('prompt').focus();
  } catch (error) { messageError('chat-error',error); }
  finally { creatingChat = false; renderChat(); }
}
$('new-chat').addEventListener('click',newChat);
$('history-new').addEventListener('click',newChat);
$('rename-chat').addEventListener('click',() => {
  const conversation = snapshot.chats.find(chat => chat.id === chatId);
  if (!conversation) return;
  renameChatId = conversation.id;
  $('chat-title').value = conversation.title;
  renderChat();
  $('chat-title').focus();
  $('chat-title').select();
});
function cancelRename() {
  renameChatId = '';
  renderChat();
  $('rename-chat').focus();
}
$('cancel-chat-title').addEventListener('click',cancelRename);
$('rename-chat-form').addEventListener('keydown',event => {
  if (event.key === 'Escape') { event.preventDefault(); cancelRename(); }
});
$('rename-chat-form').addEventListener('submit',async event => {
  event.preventDefault();
  const id = renameChatId;
  if (savingTitle || busy || !id) return;
  savingTitle = true;
  $('chat-error').hidden = true;
  renderChat();
  try {
    await call('chat:rename',{id,title:$('chat-title').value});
    renameChatId = '';
    chatStatus('Conversation renamed.');
  } catch (error) { messageError('chat-error',error); }
  finally {
    savingTitle = false;
    renderChat();
    $(renameChatId ? 'chat-title' : 'rename-chat').focus();
  }
});
$('export-chat').addEventListener('click',async () => {
  if (!chatId || exportingChat) return;
  exportingChat = true;
  $('chat-error').hidden = true;
  chatStatus('');
  renderChat();
  try { if (await call('chat:export',chatId)) chatStatus('Conversation exported.'); }
  catch (error) { messageError('chat-error',error); }
  finally { exportingChat = false; renderChat(); }
});
$('delete-chat').addEventListener('click',async () => {
  if (!chatId || !window.confirm('Delete this conversation?')) return;
  try {
    await call('chat:delete',chatId);
    renameChatId = '';
    chatStatus('');
    renderChat();
  } catch (error) { messageError('chat-error',error); }
});
$('stop').addEventListener('click',() => void call('chat:stop'));
$('retry').addEventListener('click',() => void post('',true));
$('composer').addEventListener('submit',event => {
  event.preventDefault();
  const input = $('prompt').value.trimStart();
  const value = input.startsWith('/') ? input : input.trimEnd();
  if (!busy && value) { $('prompt').value = ''; void post(value); }
});
$('prompt').addEventListener('keydown',event => {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) { event.preventDefault(); $('composer').requestSubmit(); }
});
$('tool-search').addEventListener('input',renderTools);
$('show-alerts').addEventListener('click',() => {
  const tool = catalog.find(tool => tool[0] === 'alerts');
  if (tool) { openTool(tool); $('tool-form').requestSubmit(); }
});
$('close-tool').addEventListener('click',() => {
  selectedTool = undefined;
  toolRevision++;
  $('selected-tool').hidden = true;
  $('tool-search').focus();
});
$('tool-form').addEventListener('submit',async event => {
  event.preventDefault();
  const tool = selectedTool;
  if (!tool) return;
  const revision = ++toolRevision;
  $('run-tool').disabled = true;
  try {
    const result = await call('tool',{id:tool[0],value:$('tool-argument').value});
    if (revision === toolRevision) {
      $('tool-result').textContent = result;
      $('tool-result').hidden = false;
      $('copy-result').hidden = false;
    }
  } catch (error) {
    if (revision === toolRevision) { messageError('tool-result',error); $('copy-result').hidden = true; }
  }
  finally { if (revision === toolRevision) $('run-tool').disabled = false; }
});
$('copy-result').addEventListener('click',async () => {
  $('tool-action-status').hidden = true;
  try {
    await call('tool',{id:'copy',value:$('tool-result').textContent});
    $('copy-result').textContent = 'Copied';
    setTimeout(() => { $('copy-result').textContent = 'Copy result'; },1000);
  } catch (error) { messageError('tool-action-status',error); }
});
$('theme-choice').addEventListener('change',() => { appearanceDraft.theme = $('theme-choice').value; previewAppearance(); });
$('theme-color').addEventListener('input',() => {
  appearanceDraft.accents[appearanceDraft.theme] = $('theme-color').value;
  previewAppearance();
});
$('theme-color-reset').addEventListener('click',() => {
  delete appearanceDraft.accents[appearanceDraft.theme];
  previewAppearance();
});
$('breed-choice').addEventListener('change',() => { appearanceDraft.breed = $('breed-choice').value; previewAppearance(); });
$('cat-on-top').addEventListener('change',() => { appearanceDraft.alwaysOnTop = $('cat-on-top').checked; previewAppearance(); });
$('appearance-form').addEventListener('submit',async event => {
  event.preventDefault();
  if (!appearanceDraft) return;
  const submit = event.submitter || $('appearance-form').querySelector('button[type=submit]');
  const submitted = JSON.stringify(appearanceDraft);
  submit.disabled = true;
  try {
    await call('appearance:save',appearanceDraft);
    appearanceDirty = JSON.stringify(appearanceDraft) !== submitted;
    if (!appearanceDirty) $('appearance-status').textContent = 'Appearance saved.';
  } catch (error) { messageError('appearance-status',error); }
  finally { submit.disabled = false; }
});
$('cat-position-reset').addEventListener('click',async () => {
  try { await call('pet:reset'); $('appearance-status').textContent = 'Cat position reset.'; }
  catch (error) { messageError('appearance-status',error); }
});
$('preferences').addEventListener('input',() => { editingPreferences = true; });
$('preferences').addEventListener('submit',async event => {
  event.preventDefault();
  editingPreferences = false;
  await showSettingsResult(async () => {
    await call('preferences',{
      catName:$('cat-name').value,reduced:$('reduced').checked,login:$('login').checked,autoNapSeconds:Number($('auto-nap').value)
    });
    return 'Preferences saved.';
  });
});
$('provider').replaceChildren(...Object.entries(modes).map(([key,preset]) => option(preset[0],key)));
$('add-profile').addEventListener('click',() => editProfile());
$('cancel-profile').addEventListener('click',() => { $('profile-form').hidden = true; $('key').value = ''; $('add-profile').focus(); });
$('auth').addEventListener('change',providerDetails);
$('provider').addEventListener('change',() => {
  const [name,endpoint,protocol,auth] = modes[$('provider').value];
  $('profile-name').value = name;
  $('endpoint').value = endpoint;
  $('protocol').value = protocol;
  $('auth').value = auth;
  $('key').value = '';
  profileHadKey = false;
  providerDetails();
});
$('protocol').addEventListener('change',() => {
  if ($('provider').value === 'ollama') $('endpoint').value = $('protocol').value === 'messages'
    ? 'http://127.0.0.1:11434/v1/messages' : modes.ollama[1];
});
$('choose-exe').addEventListener('click',async () => {
  const path = await call('profile:pick');
  if (path) $('command').value = path;
});
$('profile-form').addEventListener('submit',async event => {
  event.preventDefault();
  const save = event.submitter || $('profile-form').querySelector('button[type=submit]');
  save.disabled = true;
  await showSettingsResult(async () => {
    await call('profile:save',{
      id:editId,provider:$('provider').value,name:$('profile-name').value,endpoint:$('endpoint').value,
      protocol:$('protocol').value,auth:$('auth').value,model:$('model').value,key:$('key').value,
      command:$('command').value,stream:$('stream').checked,clearKey:$('clear-key').checked
    });
    $('key').value = '';
    $('profile-form').hidden = true;
    $('add-profile').focus();
    return 'Connection saved. Test it or select Use.';
  });
  save.disabled = false;
});
listen('state',update);
listen('view',id => { viewArrived = true; view(id); });
listen('mood',companionEffect);
listen('chat:chunk',chunk => {
  if (chunk.id !== activeRequest || snapshot.active !== requestMode) return;
  partial += chunk.text;
  renderChat();
});
drawPortrait();
setInterval(() => { if (current === 'tools') displayUpcoming(); },1000);
Promise.all([call('snapshot'),call('catalog'),call('appearance:catalog')]).then(([state,tools,options]) => {
  catalog = tools;
  appearanceOptions = options;
  $('theme-choice').replaceChildren(...options.themes.map(item => option(item.name,item.id)));
  $('breed-choice').replaceChildren(...options.breeds.map(item => option(item.name,item.id)));
  $('tool-count').textContent = catalog.length;
  renderTools();
  update(state);
  if (!viewArrived && state.openingView) view(state.openingView);
  void refreshAccount();
}).catch(error => messageError('chat-error',error));
