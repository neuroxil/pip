import type { Conversation } from './model';

export const defaultChatTitle = 'New conversation';

export function renameConversation(chat: Conversation, title: string) {
  const clean = title.replace(/\s+/g,' ').trim();
  if (!clean || clean.length > 80) throw Error('Enter a conversation name of 1 to 80 characters.');
  chat.title = clean;
  chat.customTitle = true;
}

export function titleFromMessage(chat: Conversation, message: string) {
  if (!chat.customTitle && chat.title === defaultChatTitle) {
    chat.title = message.replace(/\s+/g,' ').trim().slice(0,52);
  }
}

export function conversationExport(chat: Conversation, catName: string) {
  // Prefixing the filename also avoids reserved Windows names such as CON and NUL.
  const safeTitle = chat.title.replace(/[<>:"/\\|?*\x00-\x1f]/g,' ').replace(/\s+/g,' ').trim()
    .slice(0,70).replace(/[. ]+$/,'') || 'Conversation';
  return {
    fileName:'Pip - ' + safeTitle + '.txt',
    text:[chat.title, ...chat.turns.map(turn => (turn.role === 'user' ? 'You' : catName) + '\n' + turn.content)].join('\n\n') + '\n'
  };
}
