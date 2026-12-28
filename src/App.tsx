import { useCallback, useEffect, useRef, useState } from 'react';
import { AdminView } from './components/AdminView';
import { AssistantView } from './components/AssistantView';
import { ChatModal } from './components/ChatModal';
import {
  ApplyModal,
  CalcModal,
  DropzoneModal,
  InstallAppModal,
  KuraModal,
  ReportModal,
  RoomPassModal,
  SlotPickerModal,
  SSModal,
  TeamStatsModal,
  VSModal,
} from './components/Modals';
import { RulesView } from './components/RulesView';
import { ScrimsView } from './components/ScrimsView';
import { TeamsView } from './components/TeamsView';
import { ASSETS, DEFAULT_STATE, FIREBASE, STORAGE_KEY } from './constants';
import {
  AdminSession,
  AdminSubTab,
  EventFilter,
  Gp2State,
  MainTab,
  RaffleItem,
  RaffleWinner,
  SponsorItem,
  ThemeKey,
} from './types';
import {
  applyThemeCss,
  banLeft,
  boomConfetti,
  findBannedTeam,
  findMySlot,
  FOUNDER_ERROR_MSG,
  hasLordKurucuInValue,
  hasLordKurucuPair,
  isLocked30,
  normState,
  playGP2Sound,
} from './utils';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export default function App() {
  const [state, setState] = useState<Gp2State>(() => {
    try {
      const r = localStorage.getItem(STORAGE_KEY);
      return r ? normState(JSON.parse(r)) : structuredClone(DEFAULT_STATE);
    } catch {
      return structuredClone(DEFAULT_STATE);
    }
  });
  const lastRawRef = useRef('');
  const [tab, setTab] = useState<MainTab>('scrimler');
  const [filter, setFilter] = useState<EventFilter>('all');
  const [adminSubTab, setAdminSubTab] = useState<AdminSubTab>('genel');
  const [session, setSession] = useState<AdminSession | null>(null);
  const [theme, setTheme] = useState<ThemeKey>(() => {
    const saved = localStorage.getItem('gp2_user_theme') as ThemeKey | null;
    return saved || 'gp2';
  });

  const [slotEventId, setSlotEventId] = useState('');
  const [resultEventId, setResultEventId] = useState('');
  const [tick, setTick] = useState(0);
  const [showTopBtn, setShowTopBtn] = useState(false);

  // Splash screen
  const [splashVisible, setSplashVisible] = useState(true);
  const [splashFading, setSplashFading] = useState(false);

  // Toast
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Remote auxiliary data
  const [votes, setVotes] = useState<Record<string, Record<string, number>>>({});
  const [sponsors, setSponsors] = useState<SponsorItem[]>([]);
  const [raffles, setRaffles] = useState<RaffleItem[]>([]);

  // PWA install prompt
  const pwaPromptRef = useRef<BeforeInstallPromptEvent | null>(null);

  // Modals
  const [slotPickerEvId, setSlotPickerEvId] = useState<string | null>(null);
  const [applyModal, setApplyModal] = useState<{ evId?: string; slot?: number } | null>(null);
  const [passModalEvId, setPassModalEvId] = useState<string | null>(null);
  const [, setPassTick] = useState(0);
  const [ssModalEvId, setSsModalEvId] = useState<string | null>(null);
  const [dropzoneEvId, setDropzoneEvId] = useState<string | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [calcOpen, setCalcOpen] = useState(false);
  const [vsOpen, setVsOpen] = useState(false);
  const [teamStatsName, setTeamStatsName] = useState<string | null>(null);
  const [installOpen, setInstallOpen] = useState(false);
  const [zoomSrc, setZoomSrc] = useState<string | null>(null);
  const [kuraState, setKuraState] = useState<{
    title: string;
    entries: RaffleWinner[];
    winners: RaffleWinner[];
    reserves: RaffleWinner[];
  } | null>(null);

  const isAdmin = Boolean(session);
  const isHead = session?.role === 'head';

  const notify = useCallback((m: string) => {
    setToast(m);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 2800);
    if (/Slot #\d+ alındı|MVP eklendi|ŞAMPİYON/i.test(m)) {
      boomConfetti();
    }
  }, []);

  // Apply theme CSS vars
  useEffect(() => {
    applyThemeCss(theme);
  }, [theme]);

  // Splash timeout
  useEffect(() => {
    const t1 = setTimeout(() => setSplashFading(true), 2200);
    const t2 = setTimeout(() => setSplashVisible(false), 2900);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  // Countdown tick + scroll button + PWA prompt listener
  useEffect(() => {
    const cd = setInterval(() => setTick((t) => t + 1), 1000);
    const onScroll = () => setShowTopBtn(window.scrollY >= 320);
    const onInstallPrompt = (e: Event) => {
      e.preventDefault();
      pwaPromptRef.current = e as BeforeInstallPromptEvent;
    };
    window.addEventListener('scroll', onScroll);
    window.addEventListener('beforeinstallprompt', onInstallPrompt);
    return () => {
      clearInterval(cd);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('beforeinstallprompt', onInstallPrompt);
    };
  }, []);

  // Default event selections
  useEffect(() => {
    if (!slotEventId && state.events[0]) setSlotEventId(state.events[0].id);
    if (!resultEventId && state.events[0]) {
      const withRes = state.events.find((x) => x.results.length > 0);
      setResultEventId(withRes?.id || state.events[0].id);
    }
  }, [state.events, slotEventId, resultEventId]);

  const pushRemote = useCallback((next: Gp2State) => {
    const withInit = { ...next, _inited: true };
    const body = JSON.stringify(withInit);
    lastRawRef.current = body;
    localStorage.setItem(STORAGE_KEY, body);
    fetch(FIREBASE.state, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body,
    }).catch(() => {});
  }, []);

  const saveState = useCallback(
    (next: Gp2State) => {
      if (hasLordKurucuInValue(next)) {
        notify(FOUNDER_ERROR_MSG);
        return;
      }
      setState(next);
      pushRemote(next);
    },
    [pushRemote, notify]
  );

  useEffect(() => {
    let lastWarn = 0;
    const warn = () => {
      const now = Date.now();
      if (now - lastWarn > 1200) {
        lastWarn = now;
        notify(FOUNDER_ERROR_MSG);
      }
    };
    const onInput = (e: Event) => {
      const el = e.target;
      if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) return;
      if (hasLordKurucuPair(el.value)) {
        el.setCustomValidity(FOUNDER_ERROR_MSG);
        warn();
      } else {
        el.setCustomValidity('');
      }
    };
    const onSubmit = (e: Event) => {
      const form = e.target;
      if (!(form instanceof HTMLFormElement)) return;
      const fields = Array.from(form.querySelectorAll('input, textarea'));
      const combined = fields
        .map((f) =>
          f instanceof HTMLInputElement || f instanceof HTMLTextAreaElement ? f.value : ''
        )
        .join(' ');
      if (hasLordKurucuPair(combined)) {
        e.preventDefault();
        e.stopPropagation();
        warn();
      }
    };
    document.addEventListener('input', onInput, true);
    document.addEventListener('submit', onSubmit, true);
    return () => {
      document.removeEventListener('input', onInput, true);
      document.removeEventListener('submit', onSubmit, true);
    };
  }, [notify]);

  const pullRemote = useCallback(() => {
    fetch(FIREBASE.state)
      .then((r) => r.json())
      .then((d) => {
        if (d === null) return;
        const raw = JSON.stringify(d);
        if (raw === lastRawRef.current) return;
        lastRawRef.current = raw;
        const tag = document.activeElement?.tagName || '';
        if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) return;
        const normalized = normState(d);
        setState(normalized);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
        if (!localStorage.getItem('gp2_user_theme') && normalized.settings.theme) {
          setTheme(normalized.settings.theme);
        }
      })
      .catch(() => {});
  }, []);

  const loadVotes = useCallback(() => {
    fetch(FIREBASE.votes)
      .then((r) => r.json())
      .then((d) => {
        if (d && typeof d === 'object') setVotes(d as Record<string, Record<string, number>>);
      })
      .catch(() => {});
  }, []);

  const loadSponsors = useCallback(() => {
    fetch(`${FIREBASE.sponsorsBase}.json`)
      .then((r) => r.json())
      .then((d: Record<string, { name?: string; role?: string }> | null) => {
        const arr: SponsorItem[] = Object.entries(d || {})
          .filter(([, v]) => v && v.name)
          .map(([key, v]) => ({ key, name: v.name || '', role: v.role || 'VIP' }));
        setSponsors(arr);
      })
      .catch(() => {});
  }, []);

  const loadRaffles = useCallback(() => {
    fetch(`${FIREBASE.rafflesBase}.json`)
      .then((r) => r.json())
      .then((d: Record<string, Omit<RaffleItem, 'key'>> | null) => {
        const arr: RaffleItem[] = Object.entries(d || {})
          .filter(([, v]) => v && v.title)
          .reverse()
          .map(([key, v]) => ({ key, ...v }));
        setRaffles(arr);
        arr.forEach((r) => {
          if (
            r.winners?.length &&
            r.drawnAt &&
            Date.now() - r.drawnAt < 12000 &&
            !localStorage.getItem(`gp2_spun_${r.key}`)
          ) {
            localStorage.setItem(`gp2_spun_${r.key}`, '1');
            setKuraState({
              title: r.title,
              entries: Object.values(r.entries || {}),
              winners: r.winners,
              reserves: r.reserves || [],
            });
          }
        });
      })
      .catch(() => {});
  }, []);

  // Poll Firebase RTDB
  useEffect(() => {
    pullRemote();
    loadVotes();
    loadSponsors();
    loadRaffles();
    const t1 = setInterval(pullRemote, 5000);
    const t2 = setInterval(loadRaffles, 6000);
    return () => {
      clearInterval(t1);
      clearInterval(t2);
    };
  }, [pullRemote, loadVotes, loadSponsors, loadRaffles]);

  // Verify sub-admin session wasn't kicked
  useEffect(() => {
    if (!session || session.role !== 'sub') return;
    const t = setInterval(async () => {
      try {
        const r = await fetch('/api/admin/session-check', {
          headers: { Authorization: `Bearer ${session.token}` },
        });
        if (r.status === 403 || r.status === 401) {
          setSession(null);
          notify('🚫 Yönetici oturumunuz sonlandırıldı.');
        }
      } catch {
        // ignore transient network error
      }
    }, 8000);
    return () => clearInterval(t);
  }, [session, notify]);

  const updateRemote = useCallback(
    async (fn: (st: Gp2State) => boolean | void): Promise<boolean> => {
      try {
        const d = await fetch(FIREBASE.state).then((r) => r.json());
        const base = d ? normState(d) : structuredClone(state);
        const ok = fn(base);
        if (ok === false) return false;
        saveState(base);
        return true;
      } catch {
        notify('Bağlantı hatası!');
        return false;
      }
    },
    [state, saveState, notify]
  );

  function pickUserTheme(t: ThemeKey) {
    localStorage.setItem('gp2_user_theme', t);
    setTheme(t);
  }

  function switchMainTab(nextTab: MainTab) {
    setTab(nextTab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleClaimSlotClick(evId: string, slot: number) {
    const ev = state.events.find((e) => e.id === evId);
    if (!ev) return;
    if (ev.status !== 'open') return notify('Kayıtlar kapalı!');
    if (!isAdmin && isLocked30(ev)) return notify('Maça 30 dk kaldığı için slot alımı kapandı!');
    if (ev.slots[String(slot)]?.reserved) return notify('Bu slot REZERVE!');
    if (!isAdmin) {
      const b = findBannedTeam(state.teams);
      if (b) return notify(`🚫 ${b.name} banlı! (${banLeft(b)})`);
      const m = findMySlot(ev, state.teams);
      if (m) return notify(`Zaten #${m[0]} slotunu aldın! Herkesten 1 slot.`);
    }
    setSlotPickerEvId(null);
    setApplyModal({ evId, slot });
  }

  function handleCancelEvent(id: string) {
    const events = state.events.map((x) =>
      x.id === id
        ? { ...x, status: (x.status === 'cancelled' ? 'open' : 'cancelled') as 'open' | 'cancelled' }
        : x
    );
    const target = events.find((x) => x.id === id);
    saveState({ ...state, events });
    notify(target?.status === 'cancelled' ? 'İptal!' : 'Açıldı!');
  }

  function handleDeleteEvent(id: string) {
    localStorage.removeItem(`gp2_lock_${id}`);
    fetch(`${FIREBASE.ssBase}/${id}.json`, { method: 'DELETE' }).catch(() => {});
    fetch(`${FIREBASE.chatBase}/slot_${id}.json`, { method: 'DELETE' }).catch(() => {});
    saveState({ ...state, events: state.events.filter((e) => e.id !== id) });
    notify('Scrim ve slot listesi silindi!');
  }

  function handleDeleteMvp(idx: number) {
    saveState({ ...state, mvps: state.mvps.filter((_, i) => i !== idx) });
    notify('MVP silindi!');
  }

  async function handleCastVote(evId: string, team: string) {
    if (localStorage.getItem(`gp2_vote_${evId}`)) return notify('Zaten oy verdin!');
    try {
      const all = (await fetch(FIREBASE.votes).then((r) => r.json())) || {};
      all[evId] = all[evId] || {};
      all[evId][team] = (Number(all[evId][team]) || 0) + 1;
      await fetch(FIREBASE.votes, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(all),
      });
      localStorage.setItem(`gp2_vote_${evId}`, team);
      setVotes(all);
      boomConfetti();
      notify(`${team} takımına oy verildi!`);
    } catch {
      notify('Oy verilemedi.');
    }
  }

  async function handleJoinRaffle(key: string, nick: string, ig: string) {
    if (localStorage.getItem(`gp2_raf_${key}`)) {
      notify('Bu çekilişe zaten katıldın!');
      return;
    }
    try {
      await fetch(`${FIREBASE.rafflesBase}/${key}/entries.json`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nick, ig }),
      });
      localStorage.setItem(`gp2_raf_${key}`, `${nick} (${ig})`);
      loadRaffles();
      boomConfetti();
      notify('Çekilişe katıldın!');
    } catch {
      notify('Katılım gönderilemedi.');
    }
  }

  async function handleDrawRaffle(key: string) {
    const r = (await fetch(`${FIREBASE.rafflesBase}/${key}.json`).then((x) =>
      x.json()
    )) as Omit<RaffleItem, 'key'> | null;
    const ents = Object.values(r?.entries || {});
    if (!ents.length) return notify('Henüz katılımcı yok!');
    const shuffled = [...ents];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    const c1 = Math.min(shuffled.length, r?.cnt || 1);
    const wins = shuffled.slice(0, c1);
    const resv = shuffled.slice(c1, c1 + (r?.resCnt || 0));
    localStorage.setItem(`gp2_spun_${key}`, '1');
    await fetch(`${FIREBASE.rafflesBase}/${key}.json`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ winners: wins, reserves: resv, drawnAt: Date.now() }),
    });
    setKuraState({ title: r?.title || 'Çekiliş', entries: shuffled, winners: wins, reserves: resv });
    loadRaffles();
  }

  async function handleInstallApp() {
    if (pwaPromptRef.current) {
      await pwaPromptRef.current.prompt();
      await pwaPromptRef.current.userChoice;
      pwaPromptRef.current = null;
      return;
    }
    setInstallOpen(true);
  }

  function handleShareSite() {
    const url = window.location.origin;
    if (navigator.share) {
      navigator
        .share({
          title: 'GP2 ORGANİZASYON',
          text: 'Takımını Seç Heyecana Konuk Ol! Günlük 25 Slotlu PUBG Mobile Scrimler:',
          url,
        })
        .catch(() => {});
    } else {
      navigator.clipboard?.writeText(url).then(() => notify('Site linki kopyalandı!'));
    }
  }

  const slotPickerEvent = state.events.find((e) => e.id === slotPickerEvId);
  const passEvent = state.events.find((e) => e.id === passModalEvId);
  const ssEvent = state.events.find((e) => e.id === ssModalEvId);
  const dropzoneEvent =
    state.events.find((e) => e.id === dropzoneEvId) ||
    state.events.find((e) => e.status === 'open') ||
    state.events[0];

  return (
    <div className="min-h-screen flex flex-col pb-24">
      {/* Splash Screen */}
      {splashVisible && (
        <div
          onClick={() => {
            setSplashFading(true);
            setTimeout(() => setSplashVisible(false), 700);
          }}
          className={`fixed inset-0 z-[999] bg-[#050507] flex items-center justify-center overflow-hidden transition-opacity duration-700 gp2-splash-shine ${
            splashFading ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
        >
          <img
            src={ASSETS.splashBg}
            alt="GP2"
            className="w-full max-w-[460px] h-full object-cover gp2-splash-img"
          />
          <div className="absolute bottom-10 w-[180px] h-1 bg-white/15 rounded-full overflow-hidden">
            <div
              className="h-full gp2-splash-bar"
              style={{ background: 'linear-gradient(90deg,#C9A227,#FFD700)' }}
            />
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-[99] px-4 py-2 rounded-xl bg-amber-500 text-black font-bold text-xs shadow-xl text-center max-w-[90vw]">
          {toast}
        </div>
      )}

      {/* Announcement Band */}
      <div className="bg-red-600/15 border-b border-red-500/20 text-xs py-2 px-4 text-center">
        <span className="inline-flex items-center gap-2 font-medium">
          <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
          <span>{state.settings.announcement}</span>
        </span>
      </div>

      {/* Active Admin Ribbon */}
      {isAdmin && (
        <div className="bg-amber-500/20 border-b border-amber-500/40 px-4 py-2 text-xs">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-amber-300">
              {isHead
                ? '👑 BAŞ ADMİN MODU AKTİF'
                : `🛡️ YÖNETİCİ AKTİF (${session?.name})`}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => switchMainTab('yonetici')}
                className="px-2.5 py-1 rounded bg-amber-500 text-black font-bold cursor-pointer"
              >
                Panel
              </button>
              <button
                type="button"
                onClick={() => {
                  setSession(null);
                  notify('Çıkış yapıldı.');
                }}
                className="px-2.5 py-1 rounded bg-white/10 font-bold cursor-pointer"
              >
                Çıkış
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Header */}
      <header
        className="sticky top-0 z-40 border-b"
        style={{ background: 'var(--card)', borderColor: 'var(--line)' }}
      >
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => switchMainTab('scrimler')}
            className="flex items-center gap-2.5 text-left cursor-pointer"
          >
            <img
              src={ASSETS.logo}
              alt="GP2"
              className="w-9 h-9 rounded-xl object-cover border border-amber-400/50"
            />
            <div>
              <div className="font-display font-bold text-base sm:text-lg leading-none">
                GP2 ORGANİZASYON
              </div>
              <div className="text-[10px]" style={{ color: 'var(--muted)' }}>
                PUBG MOBILE ESPORTS
              </div>
            </div>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                playGP2Sound();
                notify('Canlı bildirimler aktif!');
              }}
              title="Bildirim"
              className="px-2 py-1.5 rounded-xl bg-white/5 gp2-surface-soft border border-white/10 text-xs cursor-pointer"
            >
              🔔
            </button>
            <button
              type="button"
              onClick={() => setChatOpen(true)}
              title="Canlı Sohbet"
              className="px-2 py-1.5 rounded-xl bg-white/5 gp2-surface-soft border border-white/10 text-xs cursor-pointer"
            >
              💬
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => switchMainTab('yonetici')}
                className="flex items-center px-2 py-1 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-300 text-xs font-bold cursor-pointer"
              >
                {isHead ? '👑 Baş Admin' : '🛡️'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setApplyModal({})}
              className="gp2-btn gp2-btn-primary"
            >
              Slot Al
            </button>
          </div>
        </div>
      </header>

      {/* Theme Switcher Strip */}
      <div
        className="border-b px-3 py-2 flex items-center justify-center gap-2 flex-wrap"
        style={{ background: 'var(--card)', borderColor: 'var(--line)' }}
      >
        <span className="text-[11px] font-bold" style={{ color: 'var(--muted)' }}>
          Tema:
        </span>
        {(
          [
            ['gri', 'Gri', 'btn-gri'],
            ['buz', 'Buz Mavisi', 'btn-buz'],
            ['beyaz', 'Beyaz', 'btn-beyaz'],
            ['gp2', 'GP2 Özel', 'btn-gp2'],
          ] as [ThemeKey, string, string][]
        ).map(([key, label, cls]) => (
          <button
            key={key}
            type="button"
            onClick={() => pickUserTheme(key)}
            className={`tema-btn ${cls} ${theme === key ? 'active' : ''}`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Main Content */}
      <main className="flex-1">
        {tab === 'scrimler' && (
          <ScrimsView
            state={state}
            tick={tick}
            isAdmin={isAdmin}
            filter={filter}
            onFilterChange={setFilter}
            slotEventId={slotEventId}
            resultEventId={resultEventId}
            onSlotEventChange={setSlotEventId}
            onResultEventChange={setResultEventId}
            votes={votes}
            sponsors={sponsors}
            raffles={raffles}
            notify={notify}
            onSwitchTab={(t) => switchMainTab(t)}
            onOpenChat={() => setChatOpen(true)}
            onOpenCalc={() => setCalcOpen(true)}
            onShareSite={handleShareSite}
            onOpenDropzone={(id) => setDropzoneEvId(id || state.events[0]?.id || null)}
            onOpenReport={() => setReportOpen(true)}
            onOpenInstall={handleInstallApp}
            onOpenSlotPicker={(evId) => setSlotPickerEvId(evId)}
            onClaimSlot={handleClaimSlotClick}
            onOpenRoomPass={(evId) => setPassModalEvId(evId)}
            onOpenSS={(evId) => setSsModalEvId(evId)}
            onOpenVS={() => {
              const names = new Set(state.teams.map((t) => t.name));
              state.events.forEach((ev) => (ev.results || []).forEach((r) => names.add(r.team)));
              if (names.size < 2) return notify('Kıyaslamak için en az 2 takım gerekli!');
              setVsOpen(true);
            }}
            onQuickAdminSlot={(evId) => {
              setSlotEventId(evId);
              setAdminSubTab('slot');
              switchMainTab('yonetici');
            }}
            onQuickAdminEventTab={() => {
              setAdminSubTab('etkinlik');
              switchMainTab('yonetici');
            }}
            onAdminCancelEvent={handleCancelEvent}
            onAdminDeleteEvent={handleDeleteEvent}
            onDeleteMvp={handleDeleteMvp}
            onCastVote={handleCastVote}
            onJoinRaffle={handleJoinRaffle}
          />
        )}

        {tab === 'kurallar' && <RulesView />}

        {tab === 'takim' && (
          <TeamsView
            state={state}
            isAdmin={isAdmin}
            updateRemote={updateRemote}
            notify={notify}
            onOpenTeamStats={(nm) => setTeamStatsName(nm)}
          />
        )}

        {tab === 'asistan' && <AssistantView state={state} />}

        {tab === 'yonetici' && (
          <AdminView
            state={state}
            session={session}
            subTab={adminSubTab}
            onSubTabChange={(t) => {
              if (t === 'head' && !isHead) return;
              setAdminSubTab(t);
            }}
            slotEventId={slotEventId}
            onSlotEventIdChange={setSlotEventId}
            sponsors={sponsors}
            raffles={raffles}
            onReloadSponsors={loadSponsors}
            onReloadRaffles={loadRaffles}
            onLoginSuccess={(s) => setSession(s)}
            onLogout={() => {
              setSession(null);
              notify('Çıkış yapıldı.');
            }}
            onSaveState={saveState}
            onResetState={() => {
              saveState(structuredClone(DEFAULT_STATE));
              notify('Sıfırlandı!');
            }}
            onCancelEvent={handleCancelEvent}
            onDeleteEvent={handleDeleteEvent}
            onDeleteMvp={handleDeleteMvp}
            onDrawRaffle={handleDrawRaffle}
            onZoom={(src) => setZoomSrc(src)}
            notify={notify}
          />
        )}
      </main>

      {/* Scroll to Top */}
      {showTopBtn && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="fixed bottom-20 right-3 z-40 w-10 h-10 rounded-full bg-amber-500 text-black font-bold shadow-xl cursor-pointer"
        >
          ↑
        </button>
      )}

      {/* Bottom Navigation */}
      <nav
        className="fixed bottom-0 inset-x-0 z-50 border-t"
        style={{ background: 'var(--card)', borderColor: 'var(--line)' }}
      >
        <div className="max-w-2xl mx-auto grid grid-cols-5 h-16 px-1 text-center">
          {(
            [
              ['scrimler', '🏆', 'Scrimler'],
              ['kurallar', '📜', 'Kurallar'],
              ['takim', '🛡️', 'Takım Kur'],
              ['asistan', '🤖', 'Asistan'],
              [
                'yonetici',
                '👑',
                !isAdmin ? 'Yönetici' : isHead ? 'Baş Admin 👑' : 'Yönetici 🛡️',
              ],
            ] as [MainTab, string, string][]
          ).map(([key, icon, label]) => {
            const active = tab === key;
            const colorCls =
              key === 'yonetici' && (active || isAdmin)
                ? 'text-amber-400 font-bold'
                : active
                ? 'gp2-accent-text font-bold'
                : 'opacity-60';
            return (
              <button
                key={key}
                type="button"
                onClick={() => switchMainTab(key)}
                className={`flex flex-col items-center justify-center gap-0.5 text-[10px] cursor-pointer ${colorCls}`}
              >
                <span className="text-[17px] leading-none">{icon}</span>
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modals */}
      {slotPickerEvent && (
        <SlotPickerModal
          ev={slotPickerEvent}
          state={state}
          isAdmin={isAdmin}
          onClose={() => setSlotPickerEvId(null)}
          onClaim={handleClaimSlotClick}
        />
      )}

      {applyModal && (
        <ApplyModal
          state={state}
          isAdmin={isAdmin}
          initialEvId={applyModal.evId}
          initialSlot={applyModal.slot}
          onClose={() => setApplyModal(null)}
          onOpenSlotPicker={(id) => setSlotPickerEvId(id)}
          updateRemote={updateRemote}
          notify={notify}
        />
      )}

      {passEvent && (
        <RoomPassModal
          ev={passEvent}
          state={state}
          isAdmin={isAdmin}
          onClose={() => setPassModalEvId(null)}
          onVerified={() => setPassTick((n) => n + 1)}
        />
      )}

      {ssEvent && (
        <SSModal
          ev={ssEvent}
          state={state}
          isAdmin={isAdmin}
          onClose={() => setSsModalEvId(null)}
          onZoom={(src) => setZoomSrc(src)}
          notify={notify}
        />
      )}

      {dropzoneEvId && dropzoneEvent && (
        <DropzoneModal
          ev={dropzoneEvent}
          state={state}
          isAdmin={isAdmin}
          updateRemote={updateRemote}
          notify={notify}
          onClose={() => setDropzoneEvId(null)}
        />
      )}

      {reportOpen && <ReportModal onClose={() => setReportOpen(false)} notify={notify} />}

      {chatOpen && (
        <ChatModal
          state={state}
          isAdmin={isAdmin}
          adminSession={session}
          notify={notify}
          onClose={() => setChatOpen(false)}
        />
      )}

      {calcOpen && <CalcModal onClose={() => setCalcOpen(false)} />}

      {vsOpen && <VSModal state={state} onClose={() => setVsOpen(false)} />}

      {teamStatsName && (
        <TeamStatsModal
          name={teamStatsName}
          state={state}
          onClose={() => setTeamStatsName(null)}
        />
      )}

      {installOpen && (
        <InstallAppModal
          isAdmin={isAdmin}
          notify={notify}
          onClose={() => setInstallOpen(false)}
        />
      )}

      {kuraState && (
        <KuraModal
          title={kuraState.title}
          entries={kuraState.entries}
          winners={kuraState.winners}
          reserves={kuraState.reserves}
          onClose={() => setKuraState(null)}
        />
      )}

      {zoomSrc && (
        <div
          onClick={() => setZoomSrc(null)}
          className="fixed inset-0 z-[98] flex items-center justify-center bg-black/90 p-3 cursor-pointer"
        >
          <img
            src={zoomSrc}
            alt="SS"
            className="max-h-[90vh] max-w-full rounded-xl border border-white/20"
          />
        </div>
      )}
    </div>
  );
}
