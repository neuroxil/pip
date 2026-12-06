import { Appearance, normalizeAppearance } from './appearance';
import { normalizePetCare, PetCare } from './pet-care';

export type Provider = 'openai' | 'anthropic' | 'deepseek' | 'compatible' | 'messages' | 'ollama' | 'codex' | 'claude';
export type Profile = {
  id: string; name: string; provider: Provider; protocol: 'chat' | 'messages';
  endpoint: string; model: string; auth: 'bearer' | 'x-api-key' | 'none'; stream: boolean;
  command: string; secret?: string;
};
export type Turn = { role: 'user' | 'assistant'; content: string };
export type Conversation = { id: string; title: string; turns: Turn[]; customTitle?: boolean; updatedAt?: number };
export type Item = {
  id: string; kind: 'task' | 'note' | 'reminder' | 'timer' | 'event' | 'shortcut' | 'focus';
  text: string; created: number; done?: boolean; due?: number; interval?: number;
  paused?: number; path?: string; delivered?: boolean; localTime?: [number, number];
};
export type State = {
  profiles: Profile[]; active: string; chats: Conversation[]; items: Item[];
  chatgptModel?: string;
  petCare: PetCare;
  preferences: {
    reduced: boolean; login: boolean; position?: { x: number; y: number }; catName: string;
    appearance: Appearance; favorites: string[]; autoNapSeconds: number;
  };
  stopwatch: { elapsed: number; started?: number; laps: number[] };
  alerts: { text: string; due: number }[];
};
export const chatgptMode = 'chatgpt-account';
export const autoNapOptions = [0,30,80,180,300] as const;
export function normalizeAutoNap(value: unknown): number {
  return autoNapOptions.find(option => option === value) ?? 80;
}
export const initial = (): State => ({
  profiles: [], active: '', chats: [], items: [],
  petCare: normalizePetCare(undefined,Date.now()),
  preferences: { reduced:false,login:false,catName:'Pip',appearance:normalizeAppearance(undefined),favorites:[],autoNapSeconds:80 },
  stopwatch: { elapsed: 0, laps: [] }, alerts: []
});
