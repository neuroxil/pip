import { randomUUID } from 'node:crypto';
import { Item, State } from './model';

type Command = [id: string, title: string, group: string, hint?: string];
export const commands: Command[] = [
  ['timer','Start a countdown','Time','10m or 10m | Laundry'], ['timers','List timers','Time'],
  ['timer-pause','Pause a timer','Time','ID'], ['timer-resume','Resume a timer','Time','ID'],
  ['timer-cancel','Cancel a timer','Time','ID'], ['tea','Tea timer','Time'], ['stretch','Stretch timer','Time'],
  ['pomodoro','Start a focus session','Time','Optional duration, e.g. 25m'], ['break','Start a short break','Time'],
  ['long-break','Start a long break','Time'], ['focus-history','View completed focus sessions','Time'],
  ['stopwatch','Start the stopwatch','Time'], ['lap','Record a stopwatch lap','Time'],
  ['stopwatch-status','Read stopwatch and laps','Time'], ['stopwatch-stop','Pause the stopwatch','Time'],
  ['stopwatch-reset','Reset the stopwatch','Time'],
  ['remind','Set a reminder','Schedule','in 20m | Call Sam, or 2027-01-15 09:00 | Call Sam'],
  ['daily','Schedule a daily reminder','Schedule','09:30 | Water plants'],
  ['weekly','Schedule a weekly reminder','Schedule','mon 09:30 | Weekly review'],
  ['agenda','View upcoming events and reminders','Schedule'],
  ['today','View today’s agenda','Schedule'], ['reminders','List reminders','Schedule'],
  ['reminder-delete','Delete a reminder','Schedule','ID'],
  ['event','Schedule an event','Schedule','2027-01-15 15:30 | Dentist'],
  ['event-move','Reschedule an event','Schedule','ID | 2027-01-15 16:00'],
  ['event-delete','Delete an event','Schedule','ID'],
  ['alerts','Show recent alerts','Schedule'], ['date','Show today’s date','Schedule'], ['week','Show the ISO week','Schedule'],
  ['days-until','Count days until a date','Schedule','YYYY-MM-DD'],
  ['date-add','Add days to a date','Schedule','YYYY-MM-DD | 30'],
  ['world','Show time in another timezone','Schedule','Asia/Tehran'],
  ['task','Add a checklist item','Lists','Buy groceries'], ['tasks','List open tasks','Lists'],
  ['task-done','Complete a task','Lists','ID'], ['task-reopen','Reopen a task','Lists','ID'],
  ['task-done-list','List completed tasks','Lists'], ['task-delete','Delete a task','Lists','ID'],
  ['note','Save a note','Lists','Text to save'], ['notes','List notes','Lists'],
  ['note-find','Search notes','Lists','Search text'], ['note-edit','Edit a note','Lists','ID | New text'],
  ['note-delete','Delete a note','Lists','ID'],
  ['calc','Calculate an expression','Numbers','(12 + 8) * 2'],
  ['convert','Convert units','Numbers','5 km mi'], ['tip','Calculate a tip','Numbers','48 18'],
  ['split','Split a bill','Numbers','83.50 4'], ['discount','Calculate a sale price','Numbers','80 25'],
  ['percent','Find a percentage','Numbers','15 60'], ['average','Average numbers','Numbers','2 4 6'],
  ['random','Pick a random integer','Numbers','1 20'], ['coin','Flip a coin','Numbers'],
  ['dice','Roll dice','Numbers','2d6'],
  ['words','Count words','Text','Text'], ['chars','Count characters','Text','Text'],
  ['lines','Count lines','Text','Text'], ['reading','Estimate reading time','Text','Text'],
  ['clean','Clean whitespace','Text','Text'], ['upper','Convert to uppercase','Text','Text'],
  ['lower','Convert to lowercase','Text','Text'], ['title','Convert to title case','Text','Text'],
  ['sort','Sort lines','Text','One item per line'], ['unique','Remove duplicate lines','Text','One item per line'],
  ['slug','Make a URL slug','Text','Text'], ['url-encode','URL-encode text','Text','Text'],
  ['url-decode','URL-decode text','Text','Encoded text'], ['uuid','Generate a UUID','Text'],
  ['copy','Copy text to clipboard','Desktop','Text'], ['paste','Read text from clipboard','Desktop'],
  ['find-files','Find files by name','Desktop','Part of a filename'],
  ['pin','Pin an app or folder','Desktop','Shortcut label'], ['shortcuts','List pinned shortcuts','Desktop'],
  ['open','Open a pinned shortcut','Desktop','ID'], ['unpin','Remove a shortcut','Desktop','ID']
];

const formatter = new Intl.NumberFormat(undefined, { maximumFractionDigits: 8 });
const units: Record<string, [string, number]> = {
  mm: ['length', .001], cm: ['length', .01], m: ['length', 1], km: ['length', 1000],
  in: ['length', .0254], ft: ['length', .3048], yd: ['length', .9144], mi: ['length', 1609.344],
  g: ['mass', .001], kg: ['mass', 1], oz: ['mass', .028349523125], lb: ['mass', .45359237],
  ml: ['volume', .001], l: ['volume', 1], 'fl-oz': ['volume', .0295735295625], gal: ['volume', 3.785411784],
  s: ['time', 1], min: ['time', 60], h: ['time', 3600], d: ['time', 86400]
};
const requireText = (value: string, hint = 'Enter a value.') => {
  if (!value.trim()) throw Error(hint);
  return value.trim();
};
export function duration(value: string) {
  const input = value.toLowerCase().trim();
  const parts = Array.from(input.matchAll(/(\d+(?:\.\d+)?)\s*([dhms])/g));
  const factors: Record<string, number> = { d: 86400000, h: 3600000, m: 60000, s: 1000 };
  if (!parts.length || parts.map(part => part[0].replace(/\s/g, '')).join('') !== input.replace(/\s/g, ''))
    throw Error('Enter a duration such as 15m or 1h 20m.');
  const ms = parts.reduce((sum, part) => sum + Number(part[1]) * factors[part[2]], 0);
  if (ms < 1000 || ms > 365 * 86400000) throw Error('Choose a duration from one second to 365 days.');
  return ms;
}
export function calculate(input: string): number {
  if (/[\d.]\s+[\d.]/.test(input)) throw Error('Separate numbers with an operator.');
  const compact = input.replace(/\s/g, '');
  const tokens = compact.match(/\d+(?:\.\d*)?|\.\d+|[()+\-*/%^]/g) ?? [];
  if (!tokens.length || tokens.length > 150 || tokens.join('') !== compact) throw Error('Enter a numeric expression.');
  let cursor = 0;
  const order: Record<string, number> = { '+': 1, '-': 1, '*': 2, '/': 2, '%': 2, '^': 3 };
  function expr(minimum: number): number {
    const token = tokens[cursor++];
    let left: number;
    if (token === '(') {
      left = expr(1);
      if (tokens[cursor++] !== ')') throw Error('Missing closing parenthesis.');
    } else if (token === '+' || token === '-') {
      left = expr(3) * (token === '-' ? -1 : 1);
    } else if (token && /^\d|^\./.test(token)) {
      left = Number(token);
    } else throw Error('Expected a number.');
    while (order[tokens[cursor]] >= minimum) {
      const op = tokens[cursor++];
      const right = expr(order[op] + (op === '^' ? 0 : 1));
      switch (op) {
        case '+': left += right; break;
        case '-': left -= right; break;
        case '*': left *= right; break;
        case '/': left /= right; break;
        case '%': left %= right; break;
        case '^': left **= right; break;
      }
    }
    return left;
  }
  const result = expr(1);
  if (cursor !== tokens.length || !Number.isFinite(result)) throw Error('That expression has no finite result.');
  return result;
}
function localDate(value: string, timeRequired = false) {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?$/.exec(value);
  if (!match || (timeRequired && !match[4])) throw Error('Use YYYY-MM-DD and add HH:MM for a scheduled time.');
  const [,y,m,d,h='0',min='0'] = match;
  const date = new Date(+y, +m-1, +d, +h, +min);
  if (date.getFullYear() !== +y || date.getMonth() !== +m-1 || date.getDate() !== +d ||
      date.getHours() !== +h || date.getMinutes() !== +min) throw Error('That local date or time is invalid.');
  return date;
}
const dayStamp = (date: Date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
const timeText = (ms: number) => new Date(ms).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const elapsedText = (ms: number) => {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map(n => String(n).padStart(2,'0')).join(':');
};
const words = (text: string) => text.trim().split(/\s+/u).filter(Boolean).length;
const pair = (text: string) => {
  const index = text.indexOf('|');
  if (index < 0) throw Error('Separate the two values with |.');
  return [requireText(text.slice(0,index)), requireText(text.slice(index+1))];
};
function numbers(text: string, count = 0) {
  const safe = requireText(text).split(/\s+/).map(Number);
  if ((count && safe.length !== count) || safe.some(n => !Number.isFinite(n))) throw Error('Enter numbers separated by spaces.');
  return safe;
}

export function nextOccurrence(due: number, interval: number, now: number, localTime?: [number, number]) {
  const next = new Date(due);
  const [hour,minute] = localTime ?? [next.getHours(),next.getMinutes()];
  const step = interval / 86400000;
  const days = Math.max(step, Math.floor((dayStamp(new Date(now)) - dayStamp(next)) / 86400000 / step) * step);
  next.setDate(next.getDate() + days);
  next.setHours(hour, minute, 0, 0);
  if (next.getTime() <= now) {
    next.setDate(next.getDate() + step);
    next.setHours(hour, minute, 0, 0);
  }
  return next.getTime();
}

export function runTool(state: State, name: string, input: string, now = Date.now()): string {
  const arg = input.trim();
  const describe = (item: Item) => {
    const timing = item.paused !== undefined ? ' · paused ' + elapsedText(item.paused) : item.due === undefined ? '' : ' · ' + timeText(item.due);
    return item.id + '  ' + item.text + timing;
  };
  const list = (filter: (item: Item) => boolean) =>
    state.items.filter(filter).sort((a,b) => (a.due ?? a.created) - (b.due ?? b.created)).map(describe).join('\n') || 'Nothing here yet.';
  const lookup = (kind: Item['kind'], id: string) => {
    const item = state.items.find(entry => entry.kind === kind && entry.id === id.toLowerCase());
    if (!item) throw Error('No matching item. Use its ID from the list.');
    return item;
  };
  const add = (kind: Item['kind'], text: string, due?: number, interval?: number, localTime?: [number,number]) => {
    let id: string;
    do { id = randomUUID().slice(0,6); } while (state.items.some(item => item.id === id));
    const item = { id, kind, text: requireText(text), due, interval, localTime, created: now };
    state.items.push(item);
    return 'Saved · ' + describe(item);
  };
  const deleteItem = (kind: Item['kind']) => {
    const item = lookup(kind, arg);
    state.items.splice(state.items.indexOf(item), 1);
    return 'Removed · ' + item.text;
  };
  const timer = (text: string, value: string, kind: 'focus' | 'timer' = 'timer') => add(kind, text, now + duration(value));
  const future = (value: string) => {
    const date = localDate(value,true).getTime();
    if (date <= now) throw Error('Choose a future date and time.');
    return date;
  };
  const runningFor = () => state.stopwatch.elapsed + (state.stopwatch.started === undefined ? 0 : now - state.stopwatch.started);
  const schedule = (weekly: boolean) => {
    const [spec, label] = pair(arg);
    const match = (weekly ? /^(sun|mon|tue|wed|thu|fri|sat)\s+(\d\d):(\d\d)$/i : /^()(\d\d):(\d\d)$/).exec(spec);
    if (!match || +match[2] > 23 || +match[3] > 59) throw Error('Use ' + (weekly ? 'mon 09:30' : '09:30') + ' | Reminder.');
    const due = new Date(now);
    const days = weekly ? 7 : 1;
    if (weekly) {
      const weekday = ['sun','mon','tue','wed','thu','fri','sat'].indexOf(match[1].toLowerCase());
      due.setDate(due.getDate() + (weekday - due.getDay() + 7) % 7);
    }
    due.setHours(+match[2], +match[3], 0, 0);
    if (due.getTime() <= now) due.setDate(due.getDate() + days);
    due.setHours(+match[2], +match[3], 0, 0);
    return add('reminder', label, due.getTime(), days * 86400000, [+match[2],+match[3]]);
  };
  const agenda = (item: Item) => (item.kind === 'event' || item.kind === 'reminder') && !item.delivered && (item.due ?? 0) >= now;
  switch (name) {
    case 'timer': {
      if (!arg.includes('|')) return timer('Countdown',arg);
      const [length,label] = pair(arg);
      return timer(label,length);
    }
    case 'tea': return timer('Tea is ready','4m');
    case 'stretch': return timer('Time to stretch','45m');
    case 'break': return timer('Short break','5m');
    case 'long-break': return timer('Long break','15m');
    case 'pomodoro': return timer('Focus session',arg || '25m','focus');
    case 'timers': return list(i => (i.kind === 'timer' || i.kind === 'focus') && !i.delivered);
    case 'focus-history': return list(i => i.kind === 'focus' && !!i.delivered);
    case 'timer-pause':
    case 'timer-resume':
    case 'timer-cancel': {
      const item = state.items.find(i => (i.kind === 'timer' || i.kind === 'focus') && i.id === arg.toLowerCase() && !i.delivered);
      if (!item) throw Error('No matching active timer.');
      if (name === 'timer-cancel') {
        state.items.splice(state.items.indexOf(item),1);
        return 'Timer cancelled.';
      }
      if (name === 'timer-pause') {
        if (item.paused !== undefined || !item.due || item.due <= now) throw Error('That timer is already paused or has ended.');
        item.paused = item.due - now;
        delete item.due;
        return 'Paused · ' + describe(item);
      }
      if (item.paused === undefined) throw Error('That timer is already running.');
      item.due = now + item.paused;
      delete item.paused;
      return 'Resumed · ' + describe(item);
    }
    case 'stopwatch': state.stopwatch.started ??= now; return 'Stopwatch running · ' + elapsedText(runningFor());
    case 'lap': {
      if (state.stopwatch.started === undefined) throw Error('Start the stopwatch first.');
      const lap = runningFor();
      state.stopwatch.laps.push(lap);
      return 'Lap ' + state.stopwatch.laps.length + ' · ' + elapsedText(lap);
    }
    case 'stopwatch-status': return [
      elapsedText(runningFor()), ...state.stopwatch.laps.map((lap,index) => 'Lap ' + (index + 1) + ' · ' + elapsedText(lap))
    ].join('\n');
    case 'stopwatch-stop': state.stopwatch.elapsed = runningFor(); delete state.stopwatch.started; return elapsedText(state.stopwatch.elapsed);
    case 'stopwatch-reset': state.stopwatch = { elapsed:0, laps:[] }; return 'Stopwatch reset.';
    case 'remind': {
      const [when,label] = pair(arg);
      return add('reminder',label,when.startsWith('in ') ? now + duration(when.slice(3)) : future(when));
    }
    case 'daily': return schedule(false);
    case 'weekly': return schedule(true);
    case 'agenda': return list(agenda);
    case 'today': return list(i => (i.kind === 'reminder' || i.kind === 'event') && i.due !== undefined && dayStamp(new Date(i.due)) === dayStamp(new Date(now)));
    case 'reminders': return list(i => i.kind === 'reminder' && !i.delivered);
    case 'reminder-delete': return deleteItem('reminder');
    case 'event': { const [when,label] = pair(arg); return add('event',label,future(when)); }
    case 'event-move': {
      const [id, when] = pair(arg);
      const item = lookup('event',id);
      item.due = future(when);
      item.delivered = false;
      return 'Rescheduled · ' + describe(item);
    }
    case 'event-delete': return deleteItem('event');
    case 'alerts': return state.alerts.map(alert => timeText(alert.due) + ' · ' + alert.text).join('\n') || 'No alerts yet.';
    case 'date': return new Date(now).toLocaleDateString(undefined, { dateStyle:'full' });
    case 'week': {
      const date = new Date(dayStamp(new Date(now)));
      date.setUTCDate(date.getUTCDate() + 4 - (date.getUTCDay() || 7));
      const week = Math.ceil(((date.getTime() - Date.UTC(date.getUTCFullYear(),0,1)) / 86400000 + 1) / 7);
      return 'ISO week ' + week + ' of ' + date.getUTCFullYear();
    }
    case 'days-until': return String((dayStamp(localDate(arg)) - dayStamp(new Date(now))) / 86400000) + ' days';
    case 'date-add': {
      const [date, amount] = pair(arg);
      const result = localDate(date);
      const offset = Number(amount);
      if (!Number.isInteger(offset) || Math.abs(offset) > 100000) throw Error('Enter a whole number of days.');
      result.setDate(result.getDate() + offset);
      return result.toLocaleDateString(undefined, { dateStyle:'full' });
    }
    case 'world': return new Intl.DateTimeFormat(undefined, { timeZone:requireText(arg), dateStyle:'medium', timeStyle:'long' }).format(now);
    case 'task': return add('task',arg);
    case 'tasks': return list(i => i.kind === 'task' && !i.done);
    case 'task-done-list': return list(i => i.kind === 'task' && !!i.done);
    case 'task-done':
    case 'task-reopen': {
      const item = lookup('task',arg); item.done = name === 'task-done'; return describe(item) + (item.done ? ' · done' : ' · open');
    }
    case 'task-delete': return deleteItem('task');
    case 'note': return add('note',arg);
    case 'notes': return list(i => i.kind === 'note');
    case 'note-find': {
      const query = requireText(arg).toLowerCase();
      return list(i => i.kind === 'note' && i.text.toLowerCase().includes(query));
    }
    case 'note-edit': {
      const [id,value] = pair(arg); const item = lookup('note',id); item.text = value; return describe(item);
    }
    case 'note-delete': return deleteItem('note');
    case 'unpin': return deleteItem('shortcut');
    case 'shortcuts': return list(i => i.kind === 'shortcut');
    case 'calc': return formatter.format(calculate(arg));
    case 'convert': {
      const [qty, from, to, extra] = arg.toLowerCase().split(/\s+/);
      const amount = Number(qty);
      if (!qty || !Number.isFinite(amount) || !from || !to || extra) throw Error('Use a number and two units, such as 5 km mi.');
      if (['c','f','k'].includes(from) && ['c','f','k'].includes(to)) {
        const celsius = from === 'f' ? (amount - 32) * 5/9 : from === 'k' ? amount - 273.15 : amount;
        const converted = to === 'f' ? celsius * 9/5 + 32 : to === 'k' ? celsius + 273.15 : celsius;
        return formatter.format(converted) + ' ' + to.toUpperCase();
      }
      if (!Object.hasOwn(units,from) || !Object.hasOwn(units,to) || units[from][0] !== units[to][0]) throw Error('Choose compatible units, such as km mi, kg lb, ml l, min h, or C F.');
      return formatter.format(amount * units[from][1] / units[to][1]) + ' ' + to;
    }
    case 'tip':
    case 'split':
    case 'discount':
    case 'percent': {
      const [a,b] = numbers(arg,2);
      if (name === 'split' && (b <= 0 || !Number.isInteger(b))) throw Error('The number of people must be a positive integer.');
      if (name === 'split') return (a/b).toFixed(2) + ' per person';
      if (name === 'tip') return (a*b/100).toFixed(2) + ' tip · ' + (a + a*b/100).toFixed(2) + ' total';
      return name === 'discount' ? (a * (1 - b/100)).toFixed(2) : formatter.format(a * b / 100);
    }
    case 'average': { const values = numbers(arg); return formatter.format(values.reduce((a,b) => a+b,0)/values.length); }
    case 'random': {
      const [a,b] = numbers(arg,2);
      if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b) || a > b || !Number.isSafeInteger(b-a+1)) throw Error('Enter two whole numbers in ascending order.');
      return String(a + Math.floor(Math.random() * (b-a+1)));
    }
    case 'coin': return Math.random() < 0.5 ? 'Heads' : 'Tails';
    case 'dice': {
      const match = /^(\d{1,2})d(\d{1,3})$/i.exec(arg);
      if (!match || +match[1] < 1 || +match[2] < 2) throw Error('Use dice notation such as 2d6.');
      const rolls = Array.from({length:+match[1]}, () => 1 + Math.floor(Math.random() * +match[2]));
      return rolls.join(' + ') + ' = ' + rolls.reduce((a,b) => a+b,0);
    }
    case 'words': return String(words(input)) + ' words';
    case 'chars': return String(Array.from(input).length) + ' characters';
    case 'lines': return String(input ? input.split(/\r\n|\n|\r/).length : 0) + ' lines';
    case 'reading': return Math.max(1,Math.ceil(words(input)/220)) + ' min at 220 words per minute';
    case 'clean': return arg.split(/\r?\n/).map(line => line.trim().replace(/[ \t]+/g,' ')).join('\n').replace(/\n{3,}/g,'\n\n');
    case 'upper': return input.toLocaleUpperCase();
    case 'lower': return input.toLocaleLowerCase();
    case 'title': return input.toLocaleLowerCase().replace(/(^|[^\p{L}\p{N}])(\p{L})/gu, (_, prefix, ch) => prefix + ch.toLocaleUpperCase());
    case 'sort': return input.split(/\r?\n/).sort((a,b) => a.localeCompare(b)).join('\n');
    case 'unique': return [...new Set(input.split(/\r?\n/))].join('\n');
    case 'slug': return arg.normalize('NFKD').toLocaleLowerCase().replace(/\p{M}/gu,'').replace(/[^\p{L}\p{N}]+/gu,'-').replace(/^-|-$/g,'');
    case 'url-encode': return encodeURIComponent(input);
    case 'url-decode': return decodeURIComponent(input);
    case 'uuid': return randomUUID();
    default: throw Error('Choose a command from the Tools view.');
  }
}
