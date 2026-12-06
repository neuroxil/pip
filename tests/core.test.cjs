const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { createServer } = require('node:http');
const path = require('node:path');
const { initial } = require('../dist/model.js');
const { commands, runTool, duration, calculate, nextOccurrence } = require('../dist/tools.js');
const { endpoint, chatApi, checkCli, chatCli } = require('../dist/ai.js');
const { runNative, nativeTools } = require('../dist/desktop.js');

test('every offline command has a unique ID and a working handler', () => {
  assert.ok(commands.length > 50);
  assert.equal(new Set(commands.map(tool => tool[0])).size,commands.length);
  const now = new Date(2026,0,6,11,30).getTime();
  const inputs = {
    timer:'1h 5m', 'timer-pause':'timer1', 'timer-resume':'timer1', 'timer-cancel':'timer1', pomodoro:'2m',
    remind:'in 5m | Appointment', daily:'09:30 | Plants', weekly:'fri 10:00 | Review',
    'reminder-delete':'rem1', event:'2026-02-01 12:00 | Dentist', 'event-move':'event1 | 2026-02-02 14:30',
    'event-delete':'event1', 'days-until':'2026-03-01', 'date-add':'2026-01-01 | 30', world:'Asia/Tehran',
    task:'Eggs', 'task-done':'task1', 'task-reopen':'task1', 'task-delete':'task1',
    note:'Meeting recap', 'note-find':'search', 'note-edit':'note1 | New text', 'note-delete':'note1',
    calc:'2*(4+5)', convert:'100 c f', tip:'45 20', split:'38 3', discount:'65 20', percent:'45 10',
    average:'4 6 8', random:'1 5', dice:'2d6', words:'hello world', chars:'a🙂', lines:'a\nb', reading:'some text',
    clean:'a    b', upper:'abc', lower:'ABC', title:'hello world', sort:'b\na', unique:'a\na\nb', slug:'Hello, Pip!',
    'url-encode':'hello world', 'url-decode':'hello%20world', unpin:'link1'
  };
  for (const [name] of commands) {
    if (nativeTools.has(name)) continue;
    const state = initial();
    state.stopwatch.started = now - 10_000;
    state.items = [
      {id:'timer1',kind:'timer',text:'Countdown',created:now,due:now+20_000},
      {id:'rem1',kind:'reminder',text:'Reminder',created:now,due:now+2000},
      {id:'event1',kind:'event',text:'Event',created:now,due:now+3000},
      {id:'task1',kind:'task',text:'Task',created:now},
      {id:'note1',kind:'note',text:'Search term',created:now},
      {id:'link1',kind:'shortcut',text:'Folder',created:now}
    ];
    if (name === 'timer-resume') { state.items[0].paused = 2000; delete state.items[0].due; }
    assert.ok(runTool(state,name,inputs[name] || '',now),name);
  }
});
test('explicit clipboard, chosen-folder search, and pinned shortcut actions', async () => {
  const state = initial();
  let clipboard = '';
  let opened = '';
  const os = {
    async copy(value) { clipboard = value; },
    async paste() { return clipboard; },
    async pickFolder() { return __dirname; },
    async pickShortcut() { return {path:__dirname,folder:true}; },
    async open(target) { opened = target; return ''; }
  };
  await runNative(state,os,'copy','Offline clipboard transition');
  assert.equal(await runNative(state,os,'paste',''),'Offline clipboard transition');
  assert.match(await runNative(state,os,'find-files','core.test'),/core\.test\.cjs/);
  const pinned = await runNative(state,os,'pin','Tests');
  assert.match(pinned,/Tests/);
  await runNative(state,os,'open',state.items[0].id);
  assert.equal(path.normalize(opened),path.normalize(__dirname));
});
test('timing and date validation preserve useful edge cases', () => {
  assert.equal(duration('1h 20m'),4_800_000);
  assert.throws(() => duration('0m'));
  assert.throws(() => duration('1h and some'));
  assert.equal(calculate('2^3^2'),512);
  assert.equal(calculate('-2^2 + 4 * (3-1)'),4);
  assert.throws(() => calculate('2(1+1)'));
  assert.throws(() => calculate('1 / 0'));
  assert.throws(() => runTool(initial(),'event','2027-02-30 13:00 | invalid',0));
  const now = new Date(2027,0,18,11).getTime();
  const old = new Date(2027,0,4,9,30).getTime();
  assert.equal(nextOccurrence(old,7*86400000,now),new Date(2027,0,25,9,30).getTime());
  const state = initial();
  runTool(state,'daily','09:30 | Water plants',now);
  assert.equal(state.items[0].due,new Date(2027,0,19,9,30).getTime());
  assert.deepEqual(state.items[0].localTime,[9,30]);
  runTool(state,'event','2027-02-02 11:00 | Review',now);
  runTool(state,'event-move',state.items[1].id + ' | 2027-02-05 12:45',now);
  assert.equal(state.items[1].due,new Date(2027,1,5,12,45).getTime());
});

const profile = (route, extras = {}) => ({
  id:'profile',name:'Fixture',provider:'compatible',protocol:'chat',endpoint:route,model:'fixture',auth:'bearer',stream:true,command:'',...extras
});
const turns = [{role:'user',content:'Hello'}];
const { instructionsFor } = require('../dist/persona.js');
async function serverTest(handler, run) {
  const server = createServer(handler);
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  try { await run('http://127.0.0.1:' + server.address().port); }
  finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
}
test('API profiles stream with their selected credential format and Pip identity', async () => {
  const companionName = 'Mochi';
  const pipInstructions = instructionsFor(companionName);
  await serverTest(async (req,res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const request = JSON.parse(Buffer.concat(chunks));
    const messageApi = req.url === '/v1/messages';
    if (messageApi) {
      assert.equal(req.headers['x-api-key'],'fixture-key');
      assert.equal(req.headers['anthropic-version'],'2023-06-01');
      assert.ok(request.max_tokens);
      assert.equal(request.system,pipInstructions);
      assert.deepEqual(request.messages,turns);
    } else {
      assert.equal(req.headers.authorization,'Bearer fixture-key');
      assert.equal(request.system,undefined);
      const role = request.model === 'gpt-5-fixture' ? 'developer' : 'system';
      assert.deepEqual(request.messages,[{role,content:pipInstructions},...turns]);
    }
    res.writeHead(200,{'content-type':'text/event-stream'});
    const lines = messageApi
      ? ['event: content_block_delta\r\ndata: {"type":"content_block_delta","delta":{"type":"text_delta","text":"mew 🐱"}}\r\n\r\n',
        'data: {"type":"message_stop"}\n\n']
      : ['data: {"choices":[{"delta":{"content":"mew 🐱"}}]}\r\n\r\n','data: [DONE]\n\n'];
    const bytes = Buffer.from(lines.join(''));
    const split = bytes.indexOf(Buffer.from('🐱')) + 2;
    res.write(bytes.subarray(0,split));
    setTimeout(() => res.end(bytes.subarray(split)),10);
  }, async url => {
    for (const [protocol,provider,model] of [
      ['chat','compatible','fixture'],['chat','openai','gpt-5-fixture'],['chat','openai','gpt-4o'],['messages','anthropic','fixture']
    ]) {
      let text = '';
      await chatApi(profile(url + (protocol === 'chat' ? '/v1/chat/completions' : '/v1/messages'),{
        protocol,provider,model,auth:protocol === 'chat' ? 'bearer':'x-api-key'
      }),'fixture-key',turns,AbortSignal.timeout(2500),part => { text += part; },companionName);
      assert.equal(text,'mew 🐱');
    }
  });
});
test('API JSON fallback, malformed replies, errors, and cancellation', async () => {
  await serverTest((req,res) => {
    if (req.url === '/timeout') return;
    if (req.url === '/redirect') { res.writeHead(302,{location:'http://127.0.0.1:1'}); res.end(); return; }
    if (req.url === '/unauthorized') { res.writeHead(401); res.end('secret echoed here'); return; }
    if (req.url === '/broken') { res.writeHead(200,{'content-type':'text/event-stream'}); res.end('data: {bad}\n\n'); return; }
    if (req.url === '/truncated') { res.writeHead(200,{'content-type':'text/event-stream'}); res.end('data: {"choices":[{"delta":{"content":"partial"}}]}\n\n'); return; }
    res.writeHead(200,{'content-type':'application/json'});
    res.end('{"choices":[{"message":{"content":"available"}}]}');
  }, async url => {
    const call = (route,signal = AbortSignal.timeout(2500),output = () => {}) => chatApi(profile(url + route),'fixture-key',turns,signal,output);
    let text = '';
    await call('/json',undefined,part => { text += part; });
    assert.equal(text,'available');
    await assert.rejects(call('/broken'),/malformed JSON/);
    await assert.rejects(call('/truncated'),/ended early/);
    await assert.rejects(call('/redirect'),/Could not reach/);
    await assert.rejects(call('/unauthorized'),{ message:'Authentication failed. Check the key and its model access.' });
    await assert.rejects(call('/timeout',AbortSignal.timeout(100)),{name:'TimeoutError'});
  });
  assert.throws(() => endpoint('http://example.org/v1/messages'));
  assert.throws(() => endpoint('https://key@example.org/v1/messages'));
});
test('Codex and Claude CLI adapters launch fixture executables and read their native output events', async () => {
  const script = [
    'const args = process.argv.slice(1);',
    'if(args.includes("--version")) console.log("Agent 9.1.0");',
    'else if(args.includes("--help")) console.log("--json --ephemeral --sandbox --ignore-user-config --skip-git-repo-check --safe-mode --tools --strict-mcp-config --no-session-persistence --output-format");',
    'else { let data = ""; process.stdin.on("data",s=>data+=s); process.stdin.on("end",()=>{ if(!data.includes("Hello") || !data.includes("Pip Windows desktop cat")) process.exit(13);',
    'if(args.includes("wait")) return setInterval(()=>{},1000);',
    'if(args[0]==="exec") console.log(JSON.stringify({type:"item.completed",item:{type:"agent_message",text:"codex reply"}}));',
    'else { console.log(JSON.stringify({type:"stream_event",event:{delta:{type:"text_delta",text:"claude reply"}}}));',
    'console.log(JSON.stringify({type:"result",result:"claude reply"})); } }); }'
  ].join('\n');
  const launch = (_file,args,cwd) => spawn(process.execPath,['-e',script,'--',...args],{cwd,windowsHide:true});
  for (const provider of ['codex','claude']) {
    const connection = profile('',{provider});
    const signal = AbortSignal.timeout(3000);
    assert.equal(await checkCli(connection,process.cwd(),signal,launch),'Agent 9.1.0');
    let out = '';
    await chatCli(connection,process.cwd(),turns,signal,part => { out += part; },launch);
    assert.equal(out,provider + ' reply');
  }
  await assert.rejects(chatCli(profile('',{provider:'codex',model:'wait'}),process.cwd(),turns,
    AbortSignal.timeout(200),() => {},launch),{name:'TimeoutError'});
});
