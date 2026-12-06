import { randomUUID } from 'node:crypto';
import { readdir, stat } from 'node:fs/promises';
import { basename, extname, join } from 'node:path';
import { State } from './model';

export type NativeActions = {
  copy: (value: string) => Promise<void>;
  paste: () => Promise<string>;
  pickFolder: () => Promise<string>;
  pickShortcut: () => Promise<{path: string; folder: boolean}>;
  open: (path: string) => Promise<string>;
};
export const nativeTools = new Set(['copy','paste','pin','open','find-files']);
export const clipboardLimit = 100_000;

export async function runNative(state: State, actions: NativeActions, name: string, value: string) {
  switch (name) {
    case 'copy': await actions.copy(value); return 'Copied to the clipboard.';
    case 'paste': return (await actions.paste()).slice(0,clipboardLimit) || 'The clipboard has no text.';
    case 'pin': {
      const label = value.trim().slice(0,180);
      if (!label) throw Error('Enter a shortcut label.');
      const selected = await actions.pickShortcut();
      if (!selected.path) return 'Cancelled.';
      if (!selected.folder && !['.exe','.lnk'].includes(extname(selected.path).toLowerCase())) throw Error('Select an application or Windows shortcut.');
      const pathInfo = await stat(selected.path);
      if (selected.folder ? !pathInfo.isDirectory() : !pathInfo.isFile()) throw Error('Select a valid path.');
      let id: string;
      do { id = randomUUID().slice(0,6); } while (state.items.some(item => item.id === id));
      state.items.push({id,kind:'shortcut',text:label,path:selected.path,created:Date.now()});
      return 'Pinned · ' + id + '  ' + label;
    }
    case 'open': {
      const shortcut = state.items.find(item => item.kind === 'shortcut' && item.id === value.trim().toLowerCase());
      if (!shortcut?.path) throw Error('Use an ID from pinned shortcuts.');
      const error = await actions.open(shortcut.path);
      if (error) throw Error('Windows could not open this shortcut. Check that its target still exists.');
      return 'Opened · ' + shortcut.text;
    }
    case 'find-files': {
      const query = value.trim().toLowerCase();
      if (!query) throw Error('Enter part of a filename.');
      const folder = await actions.pickFolder();
      if (!folder) return 'Cancelled.';
      const queue = [''];
      const found: string[] = [];
      let entriesSeen = 0;
      let skipped = 0;
      while (queue.length && found.length < 100 && entriesSeen < 20000) {
        const sub = queue.pop()!;
        let entries;
        try { entries = await readdir(join(folder,sub),{withFileTypes:true}); }
        catch { skipped++; continue; }
        for (const entry of entries) {
          if (++entriesSeen > 20000 || found.length >= 100) break;
          const path = join(sub,entry.name);
          if (entry.isDirectory() && !entry.isSymbolicLink()) queue.push(path);
          else if (entry.isFile() && entry.name.toLowerCase().includes(query)) found.push(path);
        }
      }
      const qualifier = queue.length || found.length >= 100 || entriesSeen >= 20000 ? '\nSearch capped at 100 matches or 20,000 entries.' : '';
      return ['In ' + basename(folder), ...(found.length ? found.sort() : ['No matching filenames.'])].join('\n') +
        qualifier + (skipped ? '\nSkipped ' + skipped + ' inaccessible folders.' : '');
    }
    default: throw Error('Unknown desktop tool.');
  }
}
