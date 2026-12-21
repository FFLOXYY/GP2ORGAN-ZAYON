import { Gp2State, ThemeKey } from './types';

export const ASSETS = {
  logo: '/assets/aistudio/IMG-20261204-WA0000_e74239e0.jpg',
  splashBg: '/assets/aistudio/IMG-20261203-WA0010_3c7a1bff.jpg',
  slotTemplate: '/assets/aistudio/IMG_20261216_173341_729_21d762bc.jpg',
  resultTemplate: '/assets/aistudio/IMG_20261216_173359_529_017f0aa0.jpg',
  mvpTemplate: '/assets/aistudio/IMG_20261216_173344_080_b9188649.jpg',
  ogBanner: '/assets/aistudio/og-banner__1__32b910cc.png',
  appIcon: '/assets/aistudio/icon__1___1__b793b8c8.png',
};

export const FIREBASE = {
  state: 'https://gp2-org-default-rtdb.firebaseio.com/gp2state.json',
  ssBase: 'https://gp2-org-default-rtdb.firebaseio.com/gp2ss',
  chatBase: 'https://gp2-org-default-rtdb.firebaseio.com/gp2chat',
  votes: 'https://gp2-org-default-rtdb.firebaseio.com/gp2votes.json',
  sponsorsBase: 'https://gp2-org-default-rtdb.firebaseio.com/gp2sponsors',
  reportsBase: 'https://gp2-org-default-rtdb.firebaseio.com/gp2reports',
  rafflesBase: 'https://gp2-org-default-rtdb.firebaseio.com/gp2raffles',
};

export const STORAGE_KEY = 'gp2_org_state_v2';

export const PLACEMENT_POINTS: Record<number, number> = {
  1: 10,
  2: 6,
  3: 5,
  4: 4,
  5: 3,
  6: 2,
  7: 1,
  8: 1,
};

export const ALL_PERMS: Record<string, string> = {
  canEvents: 'Scrim Aç/Sil/İptal',
  canRoom: 'Oda ID & Şifre',
  canSlots: 'Slot & Rezerve',
  canSS: 'SS Gör & Sil',
  canResult: 'Result & MVP',
  canBan: 'Takım Banla/Sil',
  canSettings: 'Site Ayarları',
  canNotif: '@Herkes Bildirim',
};

export const DROP_MAPS: Record<string, string[]> = {
  Rondo: [
    'Stadium',
    'Jadena City',
    'Yu Lin',
    'Rin Jiang',
    'NEOX Factory',
    'Test Track',
    'Bamboo',
    'Lo Hua Xing',
    'Mey Ran',
    'Tin Long Garden',
    'Hung Shan',
    'Dan Ching',
  ],
  Erangel: [
    'Pochinki',
    'Georgopol',
    'Yasnaya',
    'Military Base',
    'Novorepnoye',
    'School',
    'Rozhok',
    'Mylta',
    'Lipovka',
    'Severny',
    'Primorsk',
    'Quarry',
  ],
  Miramar: [
    'Pecado',
    'Hacienda',
    'Los Leones',
    'San Martin',
    'El Pozo',
    'Chumacera',
    'Monte Nuevo',
    'La Cobreria',
    'Power Grid',
    'Cruz del Valle',
  ],
  Sanhok: ['Bootcamp', 'Paradise Resort', 'Pai Nan', 'Ruins', 'Ha Tinh', 'Quarry', 'Sahmee', 'Kampong'],
};

export const BAD_WORDS_RE =
  /\b(amk|aq|oç|oc|piç|sik|yarrak|göt|orospu|kahpe|pezevenk|ananı|sülaleni|ibne|puşt)\b/i;

export interface ThemePalette {
  bg: string;
  card: string;
  text: string;
  muted: string;
  gold: string;
  gold2: string;
  line: string;
  btnTxt: string;
  glow: string;
  light: boolean;
}

export const GP2_THEMES: Record<ThemeKey, ThemePalette> = {
  gp2: {
    bg: '#121212',
    card: '#1e1e1e',
    text: '#ffffff',
    muted: '#c0c0c0',
    gold: '#C9A227',
    gold2: '#FFD700',
    line: '#2a2a2a',
    btnTxt: '#000',
    glow: 'rgba(201,162,39,.12)',
    light: false,
  },
  buz: {
    bg: '#060a12',
    card: '#0d1526',
    text: '#ffffff',
    muted: '#93c5fd',
    gold: '#38bdf8',
    gold2: '#7dd3fc',
    line: '#1e3a5f',
    btnTxt: '#000',
    glow: 'rgba(56,189,248,.18)',
    light: false,
  },
  gri: {
    bg: '#e8e8e8',
    card: '#ffffff',
    text: '#1a1a1a',
    muted: '#555555',
    gold: '#6e6e6e',
    gold2: '#9a9a9a',
    line: '#d0d0d0',
    btnTxt: '#fff',
    glow: 'transparent',
    light: true,
  },
  beyaz: {
    bg: '#ffffff',
    card: '#f5f5f5',
    text: '#111111',
    muted: '#666666',
    gold: '#C9A227',
    gold2: '#e6c200',
    line: '#e0e0e0',
    btnTxt: '#000',
    glow: 'transparent',
    light: true,
  },
};

export const DEFAULT_STATE: Gp2State = {
  _inited: true,
  settings: {
    theme: 'gp2',
    announcement: 'GP2 ORGANİZASYON · 25 Slotlu Scrim Kayıtları Açık!',
    whatsappNumber: '905550000000',
    whatsappGroup: 'https://chat.whatsapp.com/',
    instagramLink: 'https://www.instagram.com/channel/RfyzMisGaxn8ZuzX/',
    liveLink: '',
  },
  events: [
    {
      id: 'gp2-rondo',
      title: 'GP2 DAILY · RONDO',
      type: 'scrim',
      status: 'open',
      map: 'RONDO · SQUAD',
      date: new Date(Date.now() + 86400000).toISOString(),
      prize: 'Ücretsiz',
      maxTeams: 25,
      roomId: '',
      roomPass: '',
      slots: { '1': { team: 'GP2 ESPORTS', tag: 'GP2' } },
      results: [],
    },
  ],
  teams: [
    {
      id: 'tm-1',
      name: 'GP2 ESPORTS',
      tag: 'GP2',
      captain: '@gp2_org',
      color: 'from-red-600 to-red-900',
      roster: [],
      verified: true,
    },
  ],
  applications: [],
  users: [],
  mvps: [],
};
