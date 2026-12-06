const assert = require('node:assert/strict');
const { createHash, randomBytes, createCipheriv, createDecipheriv } = require('node:crypto');
const { mkdtemp, readdir, readFile, rm } = require('node:fs/promises');
const { get } = require('node:http');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const test = require('node:test');
const { exportJWK, generateKeyPair, SignJWT } = require('jose');
const { createChatGPT } = require('../dist/vendor/siwc/index.js');
const { streamPipChatGPT } = require('../dist/ai.js');
const { instructionsFor } = require('../dist/persona.js');
const companionName = 'Mochi';

const issuer = 'https://auth.openai.com';
const clientId = 'oaiapp_pip_fixture';
const token = 'pip-test-oauth-access-token';
const scope = 'openid profile email offline_access resource.invoke chatgpt.tokens.use.direct';
const signingKeys = generateKeyPair('RS256');
const fixture = async (t, grantedScope) => {
  const directory = await mkdtemp(join(tmpdir(),'pip-account-test-'));
  t.after(() => rm(directory,{recursive:true,force:true}));
  const key = randomBytes(32);
  const {publicKey,privateKey} = await signingKeys;
  const jwk = {...await exportJWK(publicKey),kid:'pip-test',alg:'RS256',use:'sig'};
  let authorization;
  const requests = [];
  t.mock.method(globalThis,'fetch',async (target,init) => {
    const url = String(target);
    requests.push(url);
    if (url === issuer + '/.well-known/openid-configuration') {
      return Response.json({issuer,authorization_endpoint:issuer+'/authorize',token_endpoint:issuer+'/oauth/token',jwks_uri:issuer+'/jwks'});
    }
    if (url === issuer + '/jwks') return Response.json({keys:[jwk]});
    if (url === issuer + '/oauth/token') {
      assert.equal(init.body.get('client_id'),clientId);
      assert.equal(init.body.get('grant_type'),'authorization_code');
      assert.equal(createHash('sha256').update(init.body.get('code_verifier')).digest('base64url'),
        authorization.searchParams.get('code_challenge'));
      const idToken = await new SignJWT({nonce:authorization.searchParams.get('nonce'),email:'pip@example.invalid'})
        .setProtectedHeader({alg:'RS256',kid:'pip-test'}).setIssuer(issuer).setAudience(clientId)
        .setSubject('pip-test-user').setIssuedAt().setExpirationTime('1h').sign(privateKey);
      return Response.json({id_token:idToken,access_token:token,refresh_token:'pip-test-refresh',token_type:'Bearer',
        scope:grantedScope, expires_in:3600});
    }
    const auth = new Headers(init.headers).get('authorization');
    assert.equal(auth,'Bearer ' + token);
    if (url === 'https://api.openai.com/v1/models') return Response.json({models:[
      {slug:'fixture-model',display_name:'Fixture model',visibility:'list'},
      {slug:'hidden-model',display_name:'Fixture hidden',visibility:'hidden'}
    ]});
    assert.equal(url,'https://api.openai.com/v1/responses');
    assert.deepEqual(JSON.parse(init.body),{
      model:'fixture-model',input:[{role:'user',content:'Hello'}],instructions:instructionsFor(companionName),store:false,stream:true
    });
    const frames = [{type:'response.output_text.delta',delta:'Hello from Pip.'},{type:'response.completed',response:{status:'completed'}}];
    return new Response(frames.map(event => 'data: ' + JSON.stringify(event) + '\n\n').join(''),
      {headers:{'content-type':'text/event-stream'}});
  });
  const client = createChatGPT({
    appName:'Pip',appId:'pip-test',redirectPort:0,storageDir:directory,sendHostId:true,
    credentialEncryption:{
      id:'test-aes-gcm',isAvailable:() => true,
      encrypt(value) {
        const iv = randomBytes(12);
        const cipher = createCipheriv('aes-256-gcm',key,iv);
        return Buffer.concat([iv,cipher.update(value,'utf8'),cipher.final(),cipher.getAuthTag()]);
      },
      decrypt(value) {
        const buffer = Buffer.from(value);
        const decipher = createDecipheriv('aes-256-gcm',key,buffer.subarray(0,12));
        decipher.setAuthTag(buffer.subarray(-16));
        return Buffer.concat([decipher.update(buffer.subarray(12,-16)),decipher.final()]).toString('utf8');
      }
    },
    async openBrowser(value) {
      authorization = new URL(value);
      assert.equal(authorization.origin,issuer);
      assert.equal(authorization.searchParams.get('client_id'),'dynamic_agent_client');
      assert.ok(authorization.searchParams.get('scope').includes('chatgpt.tokens.use.direct'));
      assert.match(authorization.searchParams.get('ext_agent_host_id'),/^urn:uuid:/);
      const callback = new URL(authorization.searchParams.get('redirect_uri'));
      assert.equal(callback.hostname,'127.0.0.1');
      callback.searchParams.set('client_id',clientId);
      callback.searchParams.set('code','pip-test-code');
      const visit = () => new Promise((resolve,reject) => get(callback,res => {
        res.resume();
        res.on('end',() => resolve(res.statusCode));
        res.on('error',reject);
      }).on('error',reject));
      callback.searchParams.set('state','invalid');
      assert.equal(await visit(),400);
      callback.searchParams.set('state',authorization.searchParams.get('state'));
      assert.equal(await visit(),200);
    }
  });
  return {client,requests,directory};
};

test('ChatGPT account chat streams with Pip identity and a protected sign-in token',async t => {
  const {client,requests,directory} = await fixture(t,scope);
  assert.equal((await client.getSession()).status,'disconnected');
  assert.deepEqual(requests,[]);
  const connection = await client.signIn({signal:AbortSignal.timeout(5000)});
  assert.equal(connection.status,'connected');
  assert.equal(connection.sharing,true);
  assert.equal(connection.identity.email,'pip@example.invalid');
  assert.doesNotMatch(JSON.stringify(connection),new RegExp(token));
  for (const file of await readdir(directory,{withFileTypes:true})) {
    if (file.isFile()) assert.ok(!(await readFile(join(directory,file.name))).includes(token));
  }
  assert.deepEqual(await client.listModels(),[{slug:'fixture-model',displayName:'Fixture model'}]);
  let output = '';
  await streamPipChatGPT(client,'fixture-model',[{role:'user',content:'Hello'}],AbortSignal.timeout(5000),text => { output += text; },companionName);
  assert.equal(output,'Hello from Pip.');
});

test('a ChatGPT identity without plan consent cannot send inference requests',async t => {
  const {client,requests} = await fixture(t,'openid profile email offline_access');
  const connection = await client.signIn({signal:AbortSignal.timeout(5000)});
  assert.equal(connection.status,'connected');
  assert.equal(connection.sharing,false);
  await assert.rejects(client.listModels());
  await assert.rejects(streamPipChatGPT(client,'fixture-model',[{role:'user',content:'Hello'}],AbortSignal.timeout(5000),() => {}));
  assert.ok(!requests.some(url => url.startsWith('https://api.openai.com/')));
});
