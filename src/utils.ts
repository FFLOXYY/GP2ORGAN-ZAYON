import { DEFAULT_STATE, GP2_THEMES } from './constants';
import { Gp2Event, Gp2State, Gp2Team, SlotEntry, ThemeKey } from './types';

export function normIg(s?: string): string {
  return (s || '').trim().toLowerCase().replace(/^@/, '');
}

export const FOUNDER_ERROR_MSG =
  '❌ Hata: Kurucusu sen değilsin! GP2 ORGANİZASYON’un tek kurucusu FORULESS (diğer adıyla FF LOXY)’dir.';

export function hasLordKurucuPair(text?: string): boolean {
  if (!text) return false;
  const normalized = String(text).toLocaleLowerCase('tr-TR');
  return (
    /lord[\s.,\-_:;!?/\\()[\]{}'"*]*kurucu/.test(normalized) ||
    /kurucu[\s.,\-_:;!?/\\()[\]{}'"*]*lord/.test(normalized)
  );
}

export function hasLordKurucuInValue(val: unknown): boolean {
  if (typeof val === 'string') return hasLordKurucuPair(val);
  if (Array.isArray(val)) return val.some(hasLordKurucuInValue);
  if (val && typeof val === 'object') return Object.values(val).some(hasLordKurucuInValue);
  return false;
}

export function getMyIg(): string {
  return normIg(localStorage.getItem('gp2_my_ig') || '');
}

export function getSlotIgInfo(
  sl: SlotEntry | undefined,
  teams: Gp2Team[]
): { handle: string; label: string; url: string } | null {
  if (!sl || sl.reserved) return null;
  const raw =
    (sl.contact || '').trim() ||
    (teams.find((t) => t.name.toUpperCase() === (sl.team || '').toUpperCase())?.captain || '').trim();
  if (!raw) return null;
  const cleaned = raw
    .replace(/^https?:\/\/(www\.)?instagram\.com\//i, '')
    .split(/[/?#]/)[0]
    .replace(/^@+/, '')
    .trim();
  if (!cleaned) return null;
  return {
    handle: cleaned,
    label: `@${cleaned}`,
    url: `https://www.instagram.com/${encodeURIComponent(cleaned)}/`,
  };
}

export function getDevId(): string {
  let id = localStorage.getItem('gp2_dev_id');
  if (!id) {
    id = `d-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    localStorage.setItem('gp2_dev_id', id);
  }
  return id;
}

export function getDeviceType(): string {
  const u = navigator.userAgent;
  if (/Android/i.test(u)) return 'Android';
  if (/iPhone|iPad/i.test(u)) return 'iPhone';
  return 'PC';
}

export function fixUrl(u?: string, ig = false): string {
  const v = (u || '').trim();
  if (!v) return '';
  if (ig && v.startsWith('@')) {
    return `https://www.instagram.com/${v.slice(1)}/`;
  }
  const candidate = /^https?:\/\//i.test(v) ? v : `https://${v}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    return parsed.href;
  } catch {
    return '';
  }
}

export function fixSlots(sl?: Record<string, SlotEntry>): Record<string, SlotEntry> {
  const o: Record<string, SlotEntry> = {};
  if (sl && typeof sl === 'object') {
    Object.entries(sl).forEach(([k, v]) => {
      if (v && (v.team || v.reserved)) {
        o[k] = v;
      }
    });
  }
  return o;
}

export function isBanned(t?: Gp2Team | null): boolean {
  if (!t?.banUntil) return false;
  if (t.banUntil === 'perma') return true;
  if (Date.now() >= t.banUntil) return false;
  return true;
}

export function banLeft(t?: Gp2Team | null): string {
  if (!t || !isBanned(t)) return '';
  if (t.banUntil === 'perma') return 'Perma Ban';
  const h = Math.max(1, Math.ceil(((t.banUntil as number) - Date.now()) / 3600000));
  return h >= 24 ? `${Math.floor(h / 24)}g ${h % 24}s` : `${h} saat`;
}

export function isLocked30(ev: Gp2Event): boolean {
  return new Date(ev.date).getTime() - Date.now() <= 1800000;
}

export function fmtCD(iso: string): string {
  const d = new Date(iso).getTime() - Date.now();
  if (Number.isNaN(d) || d <= 0) return 'Bitti';
  const g = Math.floor(d / 86400000);
  const h = Math.floor((d % 86400000) / 3600000);
  const m = Math.floor((d % 3600000) / 60000);
  const s = Math.floor((d % 60000) / 1000);
  return `${g > 0 ? `${g}g ` : ''}${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function normState(raw: unknown): Gp2State {
  const p = (raw && typeof raw === 'object' ? raw : {}) as Partial<Gp2State> & { mvp?: Gp2State['mvps'][0] };
  const evs = Array.isArray(p.events) ? p.events : p._inited ? [] : DEFAULT_STATE.events;
  const tms = (Array.isArray(p.teams) ? p.teams : DEFAULT_STATE.teams).map((t) => {
    const c: Gp2Team = { ...t, roster: Array.isArray(t.roster) ? t.roster : [] };
    if (c.banUntil && c.banUntil !== 'perma' && Date.now() >= c.banUntil) {
      delete c.banUntil;
    }
    return c;
  });
  const mvps = Array.isArray(p.mvps) ? p.mvps : p.mvp ? [p.mvp] : [];
  return {
    _inited: true,
    settings: { ...DEFAULT_STATE.settings, ...(p.settings || {}) },
    events: evs.map((e) => ({
      ...e,
      maxTeams: 25,
      slots: fixSlots(e.slots),
      results: Array.isArray(e.results) ? e.results : [],
      drops: e.drops && typeof e.drops === 'object' ? e.drops : {},
    })),
    teams: tms,
    applications: Array.isArray(p.applications) ? p.applications : [],
    users: Array.isArray(p.users) ? p.users : [],
    mvps,
  };
}

export function applyThemeCss(themeKey: ThemeKey): void {
  const key: ThemeKey = GP2_THEMES[themeKey] ? themeKey : 'gp2';
  const p = GP2_THEMES[key];
  const root = document.documentElement;
  root.style.setProperty('--bg', p.bg);
  root.style.setProperty('--card', p.card);
  root.style.setProperty('--text', p.text);
  root.style.setProperty('--muted', p.muted);
  root.style.setProperty('--gold', p.gold);
  root.style.setProperty('--gold2', p.gold2);
  root.style.setProperty('--line', p.line);
  root.style.setProperty('--btn-txt', p.btnTxt);
  root.style.setProperty('--glow', p.glow);
  root.classList.toggle('gp2-light', p.light);
  root.classList.toggle('dark', !p.light);
}

export function findMyTeam(teams: Gp2Team[]): Gp2Team | undefined {
  const dv = getDevId();
  const ig = getMyIg();
  const tid = localStorage.getItem('gp2_my_team_id');
  return teams.find(
    (t) =>
      (t.deviceId && t.deviceId === dv) ||
      (ig && normIg(t.captain) === ig) ||
      (tid && t.id === tid)
  );
}

export function findMySlot(ev: Gp2Event | undefined, teams: Gp2Team[]): [string, SlotEntry] | null {
  if (!ev) return null;
  const dv = getDevId();
  const ig = getMyIg();
  const pk = normIg(localStorage.getItem('gp2_pass_key') || '');
  const tid = localStorage.getItem('gp2_my_team_id');
  const mt = teams.find(
    (t) =>
      (t.deviceId && t.deviceId === dv) ||
      (tid && t.id === tid) ||
      (ig && normIg(t.captain) === ig)
  );
  const found = Object.entries(ev.slots || {}).find(
    ([, v]) =>
      v &&
      !v.reserved &&
      ((v.deviceId && v.deviceId === dv) ||
        (ig && (normIg(v.contact) === ig || v.team.toUpperCase() === ig.toUpperCase())) ||
        (pk && (normIg(v.contact) === pk || v.team.toUpperCase() === pk.toUpperCase())) ||
        (mt && v.team === mt.name))
  );
  if (found) return found;
  const lk = localStorage.getItem(`gp2_lock_${ev.id}`);
  if (lk && ev.slots?.[lk] && !ev.slots[lk].reserved) {
    return [lk, ev.slots[lk]];
  }
  return null;
}

export function findBannedTeam(
  teams: Gp2Team[],
  team?: string,
  tag?: string,
  ig?: string
): Gp2Team | undefined {
  const igC = normIg(ig || getMyIg());
  const dv = getDevId();
  return teams.find(
    (t) =>
      isBanned(t) &&
      ((team && t.name === team) ||
        (tag && t.tag === tag) ||
        (igC && normIg(t.captain) === igC) ||
        (t.deviceId && t.deviceId === dv))
  );
}

export function boomConfetti(): void {
  const cols = ['#FFD700', '#C9A227', '#ef4444', '#38bdf8', '#fff'];
  for (let i = 0; i < 32; i++) {
    const d = document.createElement('div');
    d.className = 'gp2-conf';
    d.style.left = `${Math.random() * 100}vw`;
    d.style.background = cols[i % cols.length];
    d.style.animationDuration = `${1.2 + Math.random() * 1}s`;
    document.body.appendChild(d);
    setTimeout(() => d.remove(), 2300);
  }
}

export function playGP2Sound(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const c = new AudioCtx();
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(880, c.currentTime);
    o.frequency.setValueAtTime(1175, c.currentTime + 0.12);
    g.gain.setValueAtTime(0.12, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.35);
    o.connect(g);
    g.connect(c.destination);
    o.start();
    o.stop(c.currentTime + 0.35);
  } catch {
    // Audio playback blocked
  }
}

export function compressImage(file: File): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const sc = Math.min(1, 900 / img.width);
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * sc);
        c.height = Math.round(img.height * sc);
        c.getContext('2d')?.drawImage(img, 0, 0, c.width, c.height);
        res(c.toDataURL('image/jpeg', 0.6));
      };
      img.onerror = rej;
      img.src = String(e.target?.result || '');
    };
    r.onerror = rej;
    r.readAsDataURL(file);
  });
}

export function getImgHash(src: string): Promise<string> {
  return new Promise((res) => {
    const i = new Image();
    i.onload = () => {
      const c = document.createElement('canvas');
      c.width = 9;
      c.height = 8;
      const x = c.getContext('2d');
      if (!x) return res(`h${Date.now()}`);
      x.drawImage(i, 0, 0, 9, 8);
      const d = x.getImageData(0, 0, 9, 8).data;
      let h = '';
      for (let y = 0; y < 8; y++) {
        for (let k = 0; k < 8; k++) {
          const p = (y * 9 + k) * 4;
          h += d[p] + d[p + 1] + d[p + 2] > d[p + 4] + d[p + 5] + d[p + 6] ? '1' : '0';
        }
      }
      res(`h${parseInt(h.slice(0, 32), 2).toString(36)}${parseInt(h.slice(32), 2).toString(36)}`);
    };
    i.onerror = () => res(`h${Date.now()}`);
    i.src = src;
  });
}
