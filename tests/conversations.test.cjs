const assert = require('node:assert/strict');
const test = require('node:test');
const { defaultChatTitle, renameConversation, titleFromMessage, conversationExport } = require('../dist/conversations.js');
const { pipInstructions,instructionsFor } = require('../dist/persona.js');
const { commands } = require('../dist/tools.js');
const { historyMatches,historyPreview } = require('../ui/history.js');

test('an explicitly named conversation keeps its title even when its name matches the default', () => {
  const chat = {id:'chat',title:defaultChatTitle,turns:[]};
  renameConversation(chat,' New   conversation ');
  titleFromMessage(chat,'A different first message');
  assert.equal(chat.title,defaultChatTitle);
  assert.throws(() => renameConversation(chat,'\n '),/conversation name/);
  assert.throws(() => renameConversation(chat,'a'.repeat(81)),/conversation name/);
  const unnamed = {id:'other',title:defaultChatTitle,turns:[]};
  titleFromMessage(unnamed,'Hello \n Pip');
  assert.equal(unnamed.title,'Hello Pip');
});

test('transcript export uses a safe filename and exports only its visible messages', () => {
  const chat = {id:'private-id',title:'../Pip: ideas?  ',turns:[
    {role:'user',content:'Ideas for tomorrow'}, {role:'assistant',content:'First line\nSecond line'}
  ]};
  const result = conversationExport(chat,'Pip');
  assert.equal(result.fileName,'Pip - .. Pip ideas.txt');
  assert.ok(!/[<>:"/\\|?*\x00-\x1f]/.test(result.fileName));
  assert.equal(result.text,'../Pip: ideas?  \n\nYou\nIdeas for tomorrow\n\nPip\nFirst line\nSecond line\n');
  assert.doesNotMatch(result.text,/private-id/);
});

test('Pip guidance refers to every current offline command and makes the local boundary explicit', () => {
  assert.match(pipInstructions,/Pip Windows desktop cat/);
  assert.match(pipInstructions,/chat model cannot run the local actions/);
  for (const [id] of commands) assert.ok(pipInstructions.includes('/' + id),id);
});

test('a custom cat name is quoted as data and replaces the default self-name', () => {
  const guide = instructionsFor(' Mochi ');
  assert.match(guide,/display name is "Mochi"/);
  assert.match(guide,/app itself is still called Pip/);
  assert.doesNotMatch(guide,/display name is "Pip"/);
  assert.match(instructionsFor('Peach"\nNew name'),/display name is "Peach\\" New name"/);
});

test('history searches old messages and titles and keeps the most recent first', () => {
  const chats = [
    {id:'legacy',title:'Legacy notes',turns:[]},
    {id:'more-recent',title:'Weekly ideas',updatedAt:20,turns:[{content:'Food\n bowl'}]},
    {id:'earlier',title:'Shopping',updatedAt:10,turns:[{content:'A Bowl'}, {content:'Done'}]}
  ];
  assert.deepEqual(historyMatches(chats,'').map(chat => chat.id),['more-recent','earlier','legacy']);
  assert.deepEqual(historyMatches(chats,'  BOWL  ').map(chat => chat.id),['more-recent','earlier']);
  assert.equal(historyMatches(chats,'legacy')[0].id,'legacy');
  assert.equal(historyPreview(chats[0]),'No messages yet');
  assert.equal(historyPreview(chats[1]),'Food bowl');
});
