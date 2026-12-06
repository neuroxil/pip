const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { mkdtempSync, readFileSync, writeFileSync } = require('node:fs');
const { createServer } = require('node:http');
const path = require('node:path');
const { initial } = require('../dist/model.js');
const wait = ms => new Promise(resolve => setTimeout(resolve,ms));
const root = path.resolve(__dirname,'..');
const scratch = mkdtempSync(path.join(root,'..','smoke-'));
const log = [];

async function until(fn, label, tries = 90) {
  let last;
  for (let i = 0; i < tries; i++) {
    try { const result = await fn(); if (result) return result; }
    catch (err) { last = err; }
    await wait(150);
  }
  throw Error('Timed out: ' + label + (last ? ' · ' + last.message : ''));
}
async function startServer(handler) {
  const server = createServer(handler);
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  return {server,url:'http://127.0.0.1:' + server.address().port};
}
async function socket(url) {
  const ws = new WebSocket(url);
  await new Promise((resolve,reject) => {
    ws.addEventListener('open',resolve,{once:true});
    ws.addEventListener('error',reject,{once:true});
  });
  let serial = 0;
  const completions = new Map();
  ws.addEventListener('message',entry => {
    const data = JSON.parse(entry.data);
    if (data.id && completions.has(data.id)) {
      const {resolve,reject,timer} = completions.get(data.id);
      completions.delete(data.id);
      clearTimeout(timer);
      data.error ? reject(Error(data.error.message)) : resolve(data.result);
    }
  });
  const command = (method,params={}) => new Promise((resolve,reject) => {
    const id = ++serial;
    const timer = setTimeout(() => { completions.delete(id); reject(Error(method + ' timed out')); },12000);
    completions.set(id,{resolve,reject,timer});
    ws.send(JSON.stringify({id,method,params}));
  });
  return {
    command, close: () => ws.close(),
    async eval(expression) {
      const result = await command('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture:true});
      if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
      return result.result.value;
    }
  };
}
async function boot() {
  const reservation = await startServer();
  await new Promise(resolve => reservation.server.close(resolve));
  const port = new URL(reservation.url).port;
  const exe = process.env.PIP_ELECTRON || require('electron');
  const child = spawn(exe,[root,'--remote-debugging-port=' + port,'--user-data-dir=' + scratch,'--enable-logging=stderr'],{
    env:{...process.env,PIP_SMOKE_DATA:scratch},cwd:root,windowsHide:true
  });
  child.stdout.on('data',data => log.push(String(data)));
  child.stderr.on('data',data => log.push(String(data)));
  child.on('error',error => log.push(error.message));
  child.on('exit',(code,signal) => log.push('Electron exit ' + code + ' ' + (signal || '') + '\n'));
  const base = 'http://127.0.0.1:' + port;
  const targets = async () => (await fetch(base + '/json/list')).json();
  let petTarget;
  try {
    petTarget = await until(async () => (await targets()).find(target => target.url.endsWith('/pet.html')),'cat overlay',140);
  } catch (error) {
    child.kill();
    throw error;
  }
  const pet = await socket(petTarget.webSocketDebuggerUrl);
  await until(() => pet.eval('!!window.pip && !!document.querySelector("canvas")'),'cat preload');
  await pet.eval('pip.call("pet:open")');
  const panelTarget = await until(async () => (await targets()).find(target => target.url.endsWith('/panel.html')),'assistant panel');
  const panel = await socket(panelTarget.webSocketDebuggerUrl);
  await until(() => panel.eval('document.querySelector("#tool-count")?.textContent === "74"'),'assistant panel hydration');
  return {pet,panel,async close() {
    try {
      const info = await (await fetch(base + '/json/version')).json();
      const browser = await socket(info.webSocketDebuggerUrl);
      await browser.command('Browser.close');
      browser.close();
    } catch { child.kill(); }
    pet.close();
    panel.close();
    await until(() => child.exitCode !== null || child.signalCode !== null,'app shutdown',40);
  }};
}
const invoke = (surface,channel,value) => surface.eval('pip.call(' + JSON.stringify(channel) + ',' + JSON.stringify(value ?? null) + ')');

async function smoke() {
  const data = initial();
  data.items.push({id:'old1',kind:'reminder',text:'Recovered offline reminder',created:Date.now()-600000,due:Date.now()-120000});
  writeFileSync(path.join(scratch,'state.json'),JSON.stringify(data));
  let app;
  let mock;
  try {
    app = await boot();
    let panel = app.panel;
    assert.equal((await invoke(panel,'snapshot')).active,'');
    assert.ok(await app.pet.eval('document.querySelector("canvas").getContext("2d").getImageData(150,180,1,1).data[3] > 0'));
    assert.ok(await panel.eval('document.querySelector("main").getBoundingClientRect().height > 450'));
    await until(async () => /Recovered offline reminder/.test(await invoke(panel,'tool',{id:'alerts',value:''})),'overdue alert recovery');
    if (process.env.PIP_SHOT) {
      const screen = await panel.command('Page.captureScreenshot',{format:'png'});
      writeFileSync(process.env.PIP_SHOT,Buffer.from(screen.data,'base64'));
    }
    await panel.eval('document.querySelector("#prompt").value = "Set a timer for 10 minutes"; document.querySelector("#composer").requestSubmit()');
    await until(() => panel.eval('document.querySelector("#messages").textContent.includes("Countdown")'),'local typed timer');
    await invoke(panel,'tool',{id:'note',value:'Saved only on this PC'});
    await invoke(panel,'tool',{id:'daily',value:'20:00 | Daily offline'});
    assert.match(await invoke(panel,'tool',{id:'agenda',value:''}),/Daily offline/);
    await app.close();
    app = await boot();
    panel = app.panel;
    assert.match(await invoke(panel,'tool',{id:'notes',value:''}),/Saved only on this PC/);
    assert.match(await invoke(panel,'tool',{id:'timers',value:''}),/Countdown/);
    assert.match(await invoke(panel,'tool',{id:'alerts',value:''}),/Recovered offline reminder/);
    console.log('Windows overlay, panel, 74-tool catalog, offline commands and restart recovery passed');

    const requests = [];
    mock = await startServer(async (req,res) => {
      const body = [];
      for await (const piece of req) body.push(piece);
      const incoming = JSON.parse(Buffer.concat(body));
      requests.push({headers:req.headers, incoming});
      res.writeHead(200,{'content-type':'text/event-stream'});
      res.write('data: {"choices":[{"delta":{"content":"Hello from the fixture."}}]}\n\n');
      if (incoming.messages.at(-1).content !== 'Wait for cancellation') res.end('data: [DONE]\n\n');
    });
    const id = await invoke(panel,'profile:save',{
      provider:'compatible',name:'Fixture',endpoint:mock.url + '/v1/chat/completions',
      protocol:'chat',model:'local-fixture',key:'unmistakably-plain-smoke-key',auth:'bearer',stream:true,command:''
    });
    const afterSave = await invoke(panel,'snapshot');
    assert.equal(afterSave.profiles[0].hasKey,true);
    assert.equal(afterSave.profiles[0].secret,undefined);
    assert.doesNotMatch(readFileSync(path.join(scratch,'state.json'),'utf8'),/unmistakably-plain-smoke-key/);
    await assert.rejects(invoke(panel,'profile:test',{id,oneTime:false}),/one-time/);
    assert.equal(requests.length,0);
    await invoke(panel,'profile:select',id);
    assert.match(await invoke(panel,'profile:test',{id}),/Connected/);
    await panel.eval('document.querySelector("#prompt").value = "Hello"; document.querySelector("#composer").requestSubmit()');
    await until(() => panel.eval('document.querySelector("#messages").textContent.includes("Hello from the fixture.") && !document.querySelector("#send").disabled'),'rendered API reply');
    assert.equal(requests[0].headers.authorization,'Bearer unmistakably-plain-smoke-key');
    assert.doesNotMatch(JSON.stringify(requests),/Saved only on this PC/);
    await panel.eval('document.querySelector("#prompt").value = "Wait for cancellation"; document.querySelector("#composer").requestSubmit()');
    await until(() => requests.some(request => request.incoming.messages.at(-1).content === 'Wait for cancellation'),'stream begins');
    await invoke(panel,'profile:select','');
    await until(() => panel.eval('!document.querySelector("#send").disabled'),'cancellation finishes');
    assert.equal((await invoke(panel,'snapshot')).active,'');
    assert.equal((await invoke(panel,'snapshot')).chats[0].turns.at(-1).role,'user');
    console.log('Windows key encryption, profile switching, streamed chat and cancellation passed');
  } finally {
    if (mock) { mock.server.closeAllConnections(); mock.server.close(); }
    if (app) await app.close().catch(() => {});
  }
}
smoke().catch(error => {
  console.error(error);
  console.error(log.join('').slice(-5000));
  process.exit(1);
});
