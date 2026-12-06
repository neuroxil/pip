import { ChildProcessWithoutNullStreams, spawn } from 'node:child_process';
import { win32 } from 'node:path';
import { Profile, Turn } from './model';
import { instructionsFor } from './persona';
import type { ChatGPTClient } from './vendor/siwc/index.js';

export const isCli = (profile: Profile) => profile.provider === 'codex' || profile.provider === 'claude';
export function endpoint(value: string): URL {
  let url: URL;
  try { url = new URL(value); } catch { throw Error('Enter a valid full API endpoint.'); }
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
  if (url.username || url.password || url.hash || url.search || (url.protocol !== 'https:' && !(local && url.protocol === 'http:')))
    throw Error('Use HTTPS, or HTTP on this PC. Enter the credential in the API key field.');
  return url;
}
export function failure(status: number) {
  if (status === 401 || status === 403) return 'Authentication failed. Check the key and its model access.';
  if (status === 404 || status === 400 || status === 422) return 'The server rejected the request. Check the endpoint, model ID, protocol, and streaming setting.';
  if (status === 402) return 'The provider requires available credit or an active billing account.';
  if (status === 429) return 'The provider is rate limiting this request. Wait and retry, or check your quota.';
  if (status >= 500) return 'The server is temporarily unavailable. Retry when it is ready.';
  return 'The selected endpoint returned HTTP ' + status + '.';
}
type EventPayload = {
  type?: string; error?: unknown; delta?: { type?: string; text?: string };
  choices?: Array<{ delta?: { content?: string }; finish_reason?: string; message?: { content?: string } }>;
  content?: Array<{ type: string; text?: string }>;
};
function parseJson(text: string): EventPayload {
  let value: unknown;
  try { value = JSON.parse(text); } catch { throw Error('The selected server returned malformed JSON.'); }
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('The selected server returned an invalid response.');
  return value as EventPayload;
}
export async function readStream(
  body: ReadableStream<Uint8Array>, protocol: Profile['protocol'], onText: (chunk: string) => void
) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let data: string[] = [];
  let eventLength = 0;
  let finished = false;
  let ended = false;
  const dispatch = () => {
    if (!data.length) return;
    const payload = data.join('\n');
    data = [];
    eventLength = 0;
    if (payload === '[DONE]') { finished = true; ended = true; return; }
    const value = parseJson(payload);
    if (value.type === 'error' || value.error) throw Error('The provider reported an error while streaming. Retry the request.');
    if (protocol === 'messages') {
      if (value.type === 'message_stop') { finished = true; ended = true; }
      if (value.type === 'content_block_delta' && value.delta?.type === 'text_delta' && typeof value.delta.text === 'string') onText(value.delta.text);
    } else {
      if (value.choices?.[0]?.finish_reason) finished = true;
      const delta = value.choices?.[0]?.delta?.content;
      if (typeof delta === 'string') onText(delta);
    }
  };
  const line = (value: string) => {
    if (!value) dispatch();
    else if (value.startsWith('data:')) {
      eventLength += value.length;
      if (eventLength > 2_000_000) throw Error('The server sent an oversized event.');
      data.push(value.slice(5).replace(/^ /,''));
    }
  };
  try {
    for (;;) {
      const read = await reader.read();
      buffer += decoder.decode(read.value, { stream:!read.done });
      if (buffer.length > 2_000_000) throw Error('The server sent an oversized event.');
      let newline = buffer.indexOf('\n');
      while (newline >= 0 && !ended) {
        line(buffer.slice(0,newline).replace(/\r$/,''));
        buffer = buffer.slice(newline + 1);
        newline = buffer.indexOf('\n');
      }
      if (read.done || ended) break;
    }
    if (!ended) { line(buffer.replace(/\r$/,'')); dispatch(); }
    if (!finished) throw Error('The response stream ended early. Retry to get a complete reply.');
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
export async function chatApi(profile: Profile, key: string, turns: Turn[], signal: AbortSignal,
  onText: (chunk: string) => void, companionName?: string) {
  const url = endpoint(profile.endpoint);
  const headers: Record<string,string> = { 'content-type': 'application/json', accept:'application/json, text/event-stream' };
  if (profile.auth === 'bearer') headers.authorization = 'Bearer ' + key;
  if (profile.auth === 'x-api-key') headers['x-api-key'] = key;
  if (profile.protocol === 'messages') headers['anthropic-version'] = '2023-06-01';
  const instructionRole = profile.provider === 'openai' && /^(?:o\d|gpt-[5-9])/i.test(profile.model)
    ? 'developer' : 'system';
  const instructions = instructionsFor(companionName);
  const request = {
    model:profile.model,stream:profile.stream,
    ...(profile.protocol === 'messages'
      ? {messages:turns,system:instructions,max_tokens:2048}
      : {messages:[{role:instructionRole,content:instructions},...turns]}),
    ...(profile.provider === 'deepseek' ? {thinking:{type:'disabled'}} : {})
  };
  let response: Response;
  try { response = await fetch(url, { method:'POST',headers,body:JSON.stringify(request),signal,redirect:'error' }); }
  catch (error) { if (signal.aborted) throw error; throw Error('Could not reach the selected endpoint. Check its address, certificate, or local server.'); }
  if (!response.ok) { await response.body?.cancel(); throw Error(failure(response.status)); }
  if (response.body && (response.headers.get('content-type') ?? '').includes('text/event-stream')) {
    await readStream(response.body,profile.protocol,onText);
    return;
  }
  const value = parseJson(await response.text());
  if (value.error) throw Error('The selected server could not complete this request.');
  const text = profile.protocol === 'chat'
    ? value.choices?.[0]?.message?.content
    : Array.isArray(value.content) ? value.content.filter(block => block.type === 'text').map(block => block.text || '').join('') : '';
  if (typeof text !== 'string' || !text.trim()) throw Error('The provider returned no text for this request.');
  onText(text);
}

export function streamPipChatGPT(client: Pick<ChatGPTClient,'streamResponse'>, model: string,
  turns: Turn[], signal: AbortSignal, onText: (chunk: string) => void, companionName?: string) {
  return client.streamResponse({model,input:turns,instructions:instructionsFor(companionName),signal,onDelta:onText});
}

type Launcher = (file: string, args: string[], cwd: string, env?: NodeJS.ProcessEnv) => ChildProcessWithoutNullStreams;
const nativeLaunch: Launcher = (file,args,cwd,env) => spawn(file,args, { cwd, env, windowsHide:true, shell:false });
function stopChild(child: ChildProcessWithoutNullStreams) {
  if (process.platform === 'win32' && child.pid) {
    const system = process.env.SystemRoot || 'C:\\Windows';
    const killer = spawn(win32.join(system,'System32','taskkill.exe'), ['/PID', String(child.pid), '/T', '/F'], {windowsHide:true,stdio:'ignore'});
    killer.on('error', () => child.kill());
    killer.on('exit', code => { if (code) child.kill(); });
  } else child.kill();
}
function executable(profile: Profile) {
  return profile.command || (profile.provider === 'codex' ? 'codex.exe' : 'claude.exe');
}
function runProcess(
  profile: Profile, args: string[], cwd: string, signal: AbortSignal, stdin: string,
  onLine: (line: string) => void, launch = nativeLaunch, env?: NodeJS.ProcessEnv
) {
  return new Promise<void>((resolve,reject) => {
    if (signal.aborted) { reject(signal.reason); return; }
    let child: ChildProcessWithoutNullStreams;
    try { child = launch(executable(profile),args,cwd,env); }
    catch { reject(Error('Could not start the CLI. Select its installed .exe file.')); return; }
    const cancel = () => finish(signal.reason ?? Error('Request stopped.'), true);
    let settled = false;
    let buffer = '';
    let diagnostic = '';
    function finish(error?: unknown, terminate = false) {
      if (settled) return;
      settled = true;
      signal.removeEventListener('abort',cancel);
      if (terminate) stopChild(child);
      if (error) reject(error); else resolve();
    }
    signal.addEventListener('abort',cancel,{once:true});
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', data => { if (diagnostic.length < 5000) diagnostic += data.slice(0,5000); });
    child.stdout.on('data', data => {
      if (settled) return;
      try {
        buffer += data;
        if (buffer.length > 2_000_000) throw Error('The CLI returned oversized output.');
        let end = buffer.indexOf('\n');
        while (end >= 0) {
          onLine(buffer.slice(0,end).trim());
          buffer = buffer.slice(end + 1);
          end = buffer.indexOf('\n');
        }
      } catch (error) { finish(error,true); }
    });
    child.on('error', () => finish(Error('Could not start the CLI. Install it or select its native .exe file.')));
    child.stdin.on('error', () => {});
    child.on('close', code => {
      if (settled) return;
      try {
        if (buffer.trim()) onLine(buffer.trim());
        if (code !== 0) {
          const auth = /log.?in|authenticat|unauthorized|api.key|credential/i.test(diagnostic);
          throw Error(auth ? 'Open the CLI directly and sign in, then retry.' : 'The CLI exited with code ' + code + '. Check its version and run its sign-in command if needed.');
        }
        finish();
      } catch (error) { finish(error); }
    });
    child.stdin.end(stdin,'utf8');
  });
}
export async function checkCli(profile: Profile, cwd: string, signal: AbortSignal, launch?: Launcher) {
  let version = '';
  let help = '';
  await runProcess(profile,['--version'],cwd,signal,'',line => { version += line + ' '; },launch);
  await runProcess(profile,profile.provider === 'codex' ? ['exec','--help'] : ['--help'],cwd,signal,'',line => { help += line + '\n'; },launch);
  const flags = profile.provider === 'codex'
    ? ['--json','--ephemeral','--sandbox','--ignore-user-config','--skip-git-repo-check']
    : ['--safe-mode','--tools','--strict-mcp-config','--no-session-persistence','--output-format'];
  if (!/\d+\.\d+/.test(version) || flags.some(flag => !help.includes(flag))) throw Error('This CLI version lacks required options. Update it and try again.');
  return version.trim().slice(0,100);
}
export async function chatCli(profile: Profile, cwd: string, turns: Turn[], signal: AbortSignal, onText: (chunk: string) => void,
  launch?: Launcher, companionName?: string) {
  const codex = profile.provider === 'codex';
  let env: NodeJS.ProcessEnv | undefined;
  if (!codex) {
    if (!launch && !process.env.ANTHROPIC_API_KEY?.trim())
      throw Error('Claude Code in Pip requires ANTHROPIC_API_KEY. You can also add an Anthropic API profile in Settings.');
    const blocked = /^(CLAUDE_CODE_OAUTH_TOKEN|ANTHROPIC_AUTH_TOKEN|CLAUDE_CODE_USE_(BEDROCK|VERTEX|FOUNDRY))$/i;
    env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !blocked.test(key)));
  }
  const args = codex
    ? ['exec','--json','--ephemeral','--ignore-user-config','--sandbox','read-only','--skip-git-repo-check','-c','approval_policy="never"','-c','web_search="disabled"']
    : ['--print','--safe-mode','--tools','','--strict-mcp-config','--mcp-config','{"mcpServers":{}}','--no-session-persistence','--no-chrome','--output-format','stream-json','--verbose','--include-partial-messages'];
  if (profile.model) args.push('--model',profile.model);
  if (codex) args.push('-');
  const prompt = instructionsFor(companionName) + '\nReply in text to the last user message. Do not use tools.\nConversation (JSON):\n' + JSON.stringify(turns);
  let pending = '';
  let streamed = false;
  let failed = false;
  await runProcess(profile,args,cwd,signal,prompt,line => {
    if (!line.startsWith('{')) return;
    const event = JSON.parse(line);
    if (event.type === 'turn.failed' || event.type === 'error' || event.is_error) failed = true;
    if (codex && event.type === 'item.completed' && event.item?.type === 'agent_message') pending = event.item.text ?? '';
    if (!codex && event.type === 'result' && typeof event.result === 'string') pending = event.result;
    const delta = event.event?.delta;
    if (!codex && delta?.type === 'text_delta' && typeof delta.text === 'string') { streamed = true; onText(delta.text); }
  },launch,env);
  if (failed) throw Error('The CLI reported an error. Check authentication and model access in the CLI.');
  if (!streamed && pending) onText(pending);
}
