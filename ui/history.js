'use strict';

function historyMatches(chats, query) {
  const needle = query.trim().toLocaleLowerCase();
  return chats.filter(chat => !needle || chat.title.toLocaleLowerCase().includes(needle)
    || chat.turns.some(turn => turn.content.toLocaleLowerCase().includes(needle)))
    .sort((left,right) => (right.updatedAt ?? 0) - (left.updatedAt ?? 0));
}

function historyPreview(chat) {
  return chat.turns.at(-1)?.content.replace(/\s+/g,' ').trim().slice(0,110) || 'No messages yet';
}

if (typeof module !== 'undefined') module.exports = {historyMatches,historyPreview};
