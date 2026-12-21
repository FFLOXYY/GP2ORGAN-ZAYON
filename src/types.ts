export type ThemeKey = 'gp2' | 'buz' | 'gri' | 'beyaz';
export type MainTab = 'scrimler' | 'kurallar' | 'takim' | 'asistan' | 'yonetici';
export type EventFilter = 'all' | 'scrim' | 'tournament' | 'completed';
export type AdminSubTab = 'genel' | 'etkinlik' | 'slot' | 'ss' | 'result' | 'takimlar' | 'head';

export interface SiteSettings {
  theme: ThemeKey;
  announcement: string;
  whatsappNumber: string;
  whatsappGroup: string;
  instagramLink: string;
  liveLink: string;
}

export interface SlotEntry {
  team: string;
  tag: string;
  contact?: string;
  deviceId?: string;
  reserved?: boolean;
}

export interface EventResult {
  team: string;
  matches: number;
  wwcd: number;
  kills: number;
  placement: number;
}

export interface Gp2Event {
  id: string;
  title: string;
  type: 'scrim' | 'tournament' | 'completed';
  status: 'open' | 'completed' | 'cancelled';
  map: string;
  date: string;
  prize: string;
  maxTeams: number;
  roomId: string;
  roomPass: string;
  slots: Record<string, SlotEntry>;
  results: EventResult[];
  drops?: Record<string, string>;
}

export interface Gp2Team {
  id: string;
  name: string;
  tag: string;
  captain: string;
  color: string;
  deviceId?: string;
  verified?: boolean;
  roster: string[];
  banUntil?: number | 'perma';
}

export interface Gp2Mvp {
  saat: string;
  name: string;
  team: string;
  kd: string;
  kills: string;
  adr: string;
  rating: string;
  photo: string;
}

export interface Gp2State {
  _inited: boolean;
  settings: SiteSettings;
  events: Gp2Event[];
  teams: Gp2Team[];
  applications: unknown[];
  users: unknown[];
  mvps: Gp2Mvp[];
}

export interface SSItem {
  key: string;
  team: string;
  note: string;
  img: string;
  hash: string;
  oldWarn?: string;
  deviceId?: string;
  ig?: string;
  time: string;
}

export interface ChatConfig {
  genOpen: boolean;
  genWrite: boolean;
  slotOpen: boolean;
  slotWrite: boolean;
  aiMod: boolean;
}

export interface ChatMessage {
  key: string;
  nick: string;
  txt: string;
  adm?: boolean;
  t: string;
}

export interface SponsorItem {
  key: string;
  name: string;
  role: string;
}

export interface ReportItem {
  key: string;
  from: string;
  target: string;
  msg: string;
  t: string;
}

export interface RaffleWinner {
  nick: string;
  ig: string;
}

export interface RaffleItem {
  key: string;
  title: string;
  note?: string;
  cnt: number;
  resCnt: number;
  entries?: Record<string, RaffleWinner>;
  winners?: RaffleWinner[];
  reserves?: RaffleWinner[];
  drawnAt?: number;
}

export interface AdminLogItem {
  nick: string;
  status: string;
  dev: string;
  time: string;
}

export interface SanitizedAdminCfg {
  hasHeadPass: boolean;
  hasSubPass: boolean;
  admins: { id: string; name: string }[];
  kicked: { sid?: string; devId?: string; nick?: string; name?: string }[];
  pending: Record<
    string,
    { sid: string; devId: string; subId: string; name: string; nick: string; dev: string; time: string }
  >;
  active: Record<
    string,
    { sid: string; devId: string; subId: string; name: string; nick: string; dev: string; time: string }
  >;
  perms: Record<string, boolean>;
}

export interface AdminSession {
  role: 'head' | 'sub';
  name: string;
  sid: string;
  token: string;
  perms: Record<string, boolean>;
}
