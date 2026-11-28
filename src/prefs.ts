// Small per-device settings (sound on/off, favourite hero colour, last name typed).
// localStorage can be blocked (private browsing, some school iPads), so every
// read and write is wrapped in try/catch and falls back to a default.

import { HERO_COLORS } from './names';

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage unavailable — the setting just won't be remembered */
  }
}

export function getMuted(): boolean {
  return read('bb-muted') === '1';
}

export function setMuted(muted: boolean): void {
  write('bb-muted', muted ? '1' : '0');
}

export function getHeroColor(): string {
  const c = read('bb-color');
  return c && HERO_COLORS.includes(c) ? c : HERO_COLORS[0];
}

export function setHeroColor(color: string): void {
  write('bb-color', color);
}

/** The name typed last time, so a returning player doesn't retype it. */
export function getLastName(): string {
  return read('bb-name') ?? '';
}

export function setLastName(name: string): void {
  write('bb-name', name);
}
