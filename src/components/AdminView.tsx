import { FormEvent, useEffect, useState } from 'react';
import { ALL_PERMS, FIREBASE, PLACEMENT_POINTS } from '../constants';
import {
  AdminLogItem,
  AdminSession,
  AdminSubTab,
  Gp2State,
  RaffleItem,
  ReportItem,
  SanitizedAdminCfg,
  SponsorItem,
  SSItem,
} from '../types';
import {
  banLeft,
  boomConfetti,
  compressImage,
  FOUNDER_ERROR_MSG,
  getSlotIgInfo,
  hasLordKurucuPair,
  isBanned,
} from '../utils';

interface AdminViewProps {
  state: Gp2State;
  session: AdminSession | null;
  subTab: AdminSubTab;
  onSubTabChange: (t: AdminSubTab) => void;
  slotEventId: string;
  onSlotEventIdChange: (id: string) => void;
  sponsors: SponsorItem[];
  raffles: RaffleItem[];
  onReloadSponsors: () => void;
  onReloadRaffles: () => void;
  onLoginSuccess: (s: AdminSession) => void;
  onLogout: () => void;
  onSaveState: (next: Gp2State) => void;
  onResetState: () => void;
  onCancelEvent: (id: string) => void;
  onDeleteEvent: (id: string) => void;
  onDeleteMvp: (idx: number) => void;
  onDrawRaffle: (key: string) => Promise<void>;
  onZoom: (src: string) => void;
  notify: (m: string) => void;
}

export function AdminView({
  state,
  session,
  subTab,
  onSubTabChange,
  slotEventId,
  onSlotEventIdChange,
  sponsors,
  raffles,
  onReloadSponsors,
  onReloadRaffles,
  onLoginSuccess,
  onLogout,
  onSaveState,
  onResetState,
  onCancelEvent,
  onDeleteEvent,
  onDeleteMvp,
  onDrawRaffle,
  onZoom,
  notify,
}: AdminViewProps) {
  const isAdmin = Boolean(session);
  const isHead = session?.role === 'head';

  const needPerm = (k: string): boolean => {
    if (!session) return false;
    if (session.role === 'head') return true;
    if (session.perms?.[k] === false) {
      notify('🔒 Bu işlem Baş Admin tarafından kısıtlandı!');
      return false;
    }
    return true;
  };

  // Auth states
  const [needsSetup, setNeedsSetup] = useState(false);
  const [pwInput, setPwInput] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [pendingSid, setPendingSid] = useState<string | null>(() =>
    localStorage.getItem('gp2_pending_sid')
  );

  // Settings tab
  const [cfgAnn, setCfgAnn] = useState(state.settings.announcement);
  const [cfgWpNum, setCfgWpNum] = useState(state.settings.whatsappNumber);
  const [cfgWpLink, setCfgWpLink] = useState(state.settings.whatsappGroup);
  const [cfgIgLink, setCfgIgLink] = useState(state.settings.instagramLink);
  const [cfgLiveLink, setCfgLiveLink] = useState(state.settings.liveLink || '');
  const [spName, setSpName] = useState('');
  const [spRole, setSpRole] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  // Event tab
  const [aiScrimText, setAiScrimText] = useState('');
  const [aiScrimBusy, setAiScrimBusy] = useState(false);
  const [aiScrimOut, setAiScrimOut] = useState('');
  const [evTitle, setEvTitle] = useState('');
  const [evMap, setEvMap] = useState('');
  const [evPrize, setEvPrize] = useState('');
  const [evDate, setEvDate] = useState('');
  const [evType, setEvType] = useState<'scrim' | 'tournament'>('scrim');
  const [roomEdits, setRoomEdits] = useState<Record<string, { id: string; pass: string }>>({});
  const [confirmDelEv, setConfirmDelEv] = useState<string | null>(null);

  // Raffle form
  const [rafTitle, setRafTitle] = useState('');
  const [rafNote, setRafNote] = useState('');
  const [rafCnt, setRafCnt] = useState('1');
  const [rafRes, setRafRes] = useState('1');

  // Slot tab
  const [slotEdits, setSlotEdits] = useState<Record<string, string>>({});
  const [confirmClearSlots, setConfirmClearSlots] = useState(false);

  // SS tab
  const [ssEventId, setSsEventId] = useState(state.events[0]?.id || '');
  const [ssList, setSsList] = useState<SSItem[]>([]);
  const [ssLoading, setSsLoading] = useState(false);
  const [ssInputs, setSsInputs] = useState<Record<string, { r: string; k: string }>>({});
  const [ocrResults, setOcrResults] = useState<
    Record<
      string,
      { fake: boolean; fakeNote: string; emu: boolean; emuNote: string; players: string; mapInfo: string }
    >
  >({});
  const [ocrBusy, setOcrBusy] = useState<Record<string, boolean>>({});

  // Result & MVP tab
  const [resEventId, setResEventId] = useState(state.events[0]?.id || '');
  const [resTeam, setResTeam] = useState('');
  const [resRank, setResRank] = useState('');
  const [resKills, setResKills] = useState('');
  const [mvpSaat, setMvpSaat] = useState('');
  const [mvpName, setMvpName] = useState('');
  const [mvpTeam, setMvpTeam] = useState('');
  const [mvpKd, setMvpKd] = useState('');
  const [mvpKills, setMvpKills] = useState('');
  const [mvpAdr, setMvpAdr] = useState('');
  const [mvpRating, setMvpRating] = useState('');
  const [mvpPhoto, setMvpPhoto] = useState<File | null>(null);
  const [aiRecapBusy, setAiRecapBusy] = useState(false);
  const [aiRecapOut, setAiRecapOut] = useState('');
  const [grpA, setGrpA] = useState(state.events[0]?.id || '');
  const [grpB, setGrpB] = useState(state.events[1]?.id || state.events[0]?.id || '');
  const [grpTopN, setGrpTopN] = useState('12');
  const [grpFinTitle, setGrpFinTitle] = useState('GP2 BÜYÜK FİNAL');

  // Teams & Reports tab
  const [teamSearch, setTeamSearch] = useState('');
  const [banDurs, setBanDurs] = useState<Record<string, string>>({});
  const [reports, setReports] = useState<ReportItem[]>([]);

  // Head Admin tab
  const [headCfg, setHeadCfg] = useState<SanitizedAdminCfg | null>(null);
  const [newHeadPass, setNewHeadPass] = useState('');
  const [newAdmPass, setNewAdmPass] = useState('');
  const [subAdmName, setSubAdmName] = useState('');
  const [subAdmPass, setSubAdmPass] = useState('');
  const [logs, setLogs] = useState<AdminLogItem[]>([]);
  const [confirmClearLogs, setConfirmClearLogs] = useState(false);

  // Sync settings inputs when state loads
  useEffect(() => {
    setCfgAnn(state.settings.announcement);
    setCfgWpNum(state.settings.whatsappNumber);
    setCfgWpLink(state.settings.whatsappGroup);
    setCfgIgLink(state.settings.instagramLink);
    setCfgLiveLink(state.settings.liveLink || '');
  }, [state.settings]);

  // Check if initial setup is required when logged out
  useEffect(() => {
    if (!session) {
      fetch('/api/admin/status')
        .then((r) => r.json())
        .then((d: { needsSetup?: boolean }) => setNeedsSetup(Boolean(d.needsSetup)))
        .catch(() => {});
    }
  }, [session]);

  // Poll pending sub-admin login approval
  useEffect(() => {
    if (!pendingSid || session) return;
    const timer = setInterval(async () => {
      try {
        const r = await fetch(`/api/admin/pending/${encodeURIComponent(pendingSid)}`);
        const d = (await r.json()) as {
          status?: string;
          token?: string;
          role?: 'sub';
          name?: string;
          sid?: string;
          perms?: Record<string, boolean>;
        };
        if (d.status === 'approved' && d.token && d.sid) {
          localStorage.removeItem('gp2_pending_sid');
          setPendingSid(null);
          onLoginSuccess({
            role: 'sub',
            name: d.name || 'Yönetici',
            sid: d.sid,
            token: d.token,
            perms: d.perms || {},
          });
          notify('👑 Baş Admin girişinizi onayladı!');
        } else if (d.status === 'rejected' || d.status === 'kicked') {
          localStorage.removeItem('gp2_pending_sid');
          setPendingSid(null);
          notify(
            d.status === 'kicked'
              ? '🚫 Baş Admin tarafından kovuldunuz!'
              : '❌ Giriş isteğiniz reddedildi.'
          );
        }
      } catch {
        // retry next tick
      }
    }, 3000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingSid, session]);

  async function loadReports() {
    try {
      const d = (await fetch(`${FIREBASE.reportsBase}.json`).then((r) =>
        r.json()
      )) as Record<string, Omit<ReportItem, 'key'>> | null;
      const arr: ReportItem[] = Object.entries(d || {})
        .filter(([, v]) => Boolean(v))
        .reverse()
        .map(([key, v]) => ({ key, ...v }));
      setReports(arr);
    } catch {
      setReports([]);
    }
  }

  async function loadSS(targetEvId = ssEventId) {
    if (!targetEvId) return;
    if (!session || (session.role !== 'head' && session.perms?.canSS === false)) return;
    setSsLoading(true);
    try {
      const d = (await fetch(`${FIREBASE.ssBase}/${targetEvId}.json`).then((r) =>
        r.json()
      )) as Record<string, Omit<SSItem, 'key'>> | null;
      const arr: SSItem[] = Object.entries(d || {})
        .filter(([, v]) => Boolean(v))
        .map(([key, v]) => ({ key, ...v }));
      setSsList(arr);
    } catch {
      setSsList([]);
    } finally {
      setSsLoading(false);
    }
  }

  async function loadHeadCfg() {
    if (!session || session.role !== 'head') return;
    try {
      const r = await fetch('/api/admin/cfg', {
        headers: { Authorization: `Bearer ${session.token}` },
      });
      const d = (await r.json()) as { ok?: boolean; cfg?: SanitizedAdminCfg };
      if (d.ok && d.cfg) setHeadCfg(d.cfg);
    } catch {
      // ignore
    }
  }

  async function loadLogs() {
    if (!session || session.role !== 'head') return;
    try {
      const r = await fetch('/api/admin/logs', {
        headers: { Authorization: `Bearer ${session.token}` },
      });
      const d = (await r.json()) as { ok?: boolean; logs?: AdminLogItem[] };
      if (d.ok && d.logs) setLogs(d.logs);
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    if (!session) return;
    if (subTab === 'ss') loadSS(ssEventId || state.events[0]?.id);
    if (subTab === 'takimlar') loadReports();
    if (subTab === 'head' && isHead) {
      loadHeadCfg();
      loadLogs();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, subTab, ssEventId]);

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setAuthBusy(true);
    try {
      if (needsSetup) {
        const r = await fetch('/api/admin/setup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password: pwInput.trim() }),
        });
        const d = (await r.json()) as {
          ok?: boolean;
          error?: string;
          token?: string;
          sid?: string;
          cfg?: SanitizedAdminCfg;
        };
        if (!r.ok || !d.ok || !d.token || !d.sid) {
          notify(d.error || 'Kurulum yapılamadı.');
          return;
        }
        setNeedsSetup(false);
        setPwInput('');
        onLoginSuccess({
          role: 'head',
          name: 'Baş Admin',
          sid: d.sid,
          token: d.token,
          perms: d.cfg?.perms || {},
        });
        notify('👑 Baş Admin şifresi oluşturuldu ve giriş yapıldı!');
        return;
      }

      const r = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          password: pwInput.trim(),
          devId: localStorage.getItem('gp2_dev_id') || '',
          nick: localStorage.getItem('gp2_my_ig') || '',
          dev: /Android/i.test(navigator.userAgent)
            ? 'Android'
            : /iPhone|iPad/i.test(navigator.userAgent)
            ? 'iPhone'
            : 'PC',
        }),
      });
      const raw = await r.text();
      let d: {
        ok?: boolean;
        error?: string;
        pending?: boolean;
        sid?: string;
        role?: 'head' | 'sub';
        name?: string;
        token?: string;
        cfg?: SanitizedAdminCfg;
      } = {};
      try {
        d = raw ? JSON.parse(raw) : {};
      } catch {
        notify(`Sunucu hatası (${r.status}).`);
        return;
      }
      if (!r.ok || !d.ok) {
        notify(d.error || 'Hatalı şifre!');
        return;
      }
      setPwInput('');
      if (d.pending && d.sid) {
        localStorage.setItem('gp2_pending_sid', d.sid);
        setPendingSid(d.sid);
        notify('Onay bekleniyor...');
        return;
      }
      if (d.token && d.sid) {
        onLoginSuccess({
          role: d.role || 'head',
          name: d.name || 'Baş Admin',
          sid: d.sid,
          token: d.token,
          perms: d.cfg?.perms || {},
        });
        notify('👑 Baş Admin girişi yapıldı!');
      }
    } catch {
      notify('Bağlantı hatası, tekrar dene.');
    } finally {
      setAuthBusy(false);
    }
  }

  async function cancelPending() {
    if (pendingSid) {
      await fetch(`/api/admin/pending/${encodeURIComponent(pendingSid)}`, {
        method: 'DELETE',
      }).catch(() => {});
    }
    localStorage.removeItem('gp2_pending_sid');
    setPendingSid(null);
    notify('İptal edildi.');
  }

  async function headAction(body: Record<string, unknown>, successMsg?: string) {
    if (!session || session.role !== 'head') return;
    const r = await fetch('/api/admin/action', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.token}`,
      },
      body: JSON.stringify(body),
    });
    const d = (await r.json()) as { ok?: boolean; error?: string; cfg?: SanitizedAdminCfg };
    if (!r.ok || !d.ok) {
      notify(d.error || 'İşlem başarısız.');
      return;
    }
    if (d.cfg) setHeadCfg(d.cfg);
    if (successMsg) notify(successMsg);
  }

  if (!isAdmin) {
    return (
      <div className="max-w-md mx-auto px-4 py-10">
        <div className="gp2-card p-6 border-amber-500/30">
          {pendingSid ? (
            <div className="text-center py-4 space-y-3">
              <div className="text-4xl animate-pulse">⏳</div>
              <h3 className="font-display font-bold text-2xl gp2-accent-text">
                Baş Admin Onayı Bekleniyor...
              </h3>
              <p className="text-xs opacity-70">
                Şifre doğrulandı. Baş Admin girişinizi onayladığında otomatik olarak içeri alınacaksınız.
              </p>
              <button
                type="button"
                onClick={cancelPending}
                className="gp2-btn bg-white/10 gp2-surface-soft"
              >
                İptal Et
              </button>
            </div>
          ) : (
            <>
              <div className="text-3xl mb-2">👑</div>
              <h2 className="font-display font-bold text-3xl mb-1">
                {needsSetup ? 'Baş Admin Kurulumu' : 'Yönetici Girişi'}
              </h2>
              <p className="text-xs opacity-70 mb-4">
                {needsSetup
                  ? 'Henüz Baş Admin şifresi belirlenmemiş. İlk şifreni şimdi oluştur.'
                  : 'Yönetici şifreni gir.'}
              </p>
              <form onSubmit={handleLogin} className="space-y-3">
                <input
                  value={pwInput}
                  onChange={(e) => setPwInput(e.target.value)}
                  required
                  type="password"
                  placeholder={needsSetup ? 'Yeni Baş Admin Şifresi (en az 4 karakter)' : 'Şifre'}
                  className="gp2-inp"
                />
                <button
                  disabled={authBusy}
                  type="submit"
                  className="gp2-btn bg-amber-500 text-black w-full py-3 disabled:opacity-60"
                >
                  {needsSetup ? 'Şifreyi Kaydet & Giriş Yap' : 'Giriş Yap'}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    );
  }

  const slotEvent = state.events.find((e) => e.id === slotEventId) || state.events[0];
  const resEvent = state.events.find((e) => e.id === resEventId) || state.events[0];

  const filteredTeams = state.teams.filter((t) => {
    const q = teamSearch.trim().toLocaleLowerCase('tr-TR');
    if (!q) return true;
    return `${t.name} ${t.tag} ${t.captain}`.toLocaleLowerCase('tr-TR').includes(q);
  });

  // Group SS items by team
  const ssGroups: Record<string, SSItem[]> = {};
  ssList.forEach((v) => {
    const t = (v.team || 'TAKIM').toUpperCase();
    (ssGroups[t] = ssGroups[t] || []).push(v);
  });

  function handleSaveSettings() {
    if (!needPerm('canSettings')) return;
    onSaveState({
      ...state,
      settings: {
        ...state.settings,
        announcement: cfgAnn.trim(),
        whatsappNumber: cfgWpNum.trim(),
        whatsappGroup: cfgWpLink.trim(),
        instagramLink: cfgIgLink.trim(),
        liveLink: cfgLiveLink.trim(),
      },
    });
    notify('Kaydedildi!');
  }

  async function handleAddSponsor() {
    if (!needPerm('canSettings')) return;
    if (!spName.trim()) {
      notify('İsim yaz!');
      return;
    }
    if (hasLordKurucuPair(`${spName} ${spRole}`)) {
      notify(FOUNDER_ERROR_MSG);
      return;
    }
    await fetch(`${FIREBASE.sponsorsBase}.json`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: spName.trim(), role: spRole.trim() || 'VIP Partner' }),
    });
    setSpName('');
    setSpRole('');
    onReloadSponsors();
    notify('Eklendi!');
  }

  async function handleDelSponsor(key: string) {
    if (!needPerm('canSettings')) return;
    await fetch(`${FIREBASE.sponsorsBase}/${key}.json`, { method: 'DELETE' });
    onReloadSponsors();
  }

  function handleCopyEmptySlots() {
    const ev = state.events.find((e) => e.status === 'open') || state.events[0];
    if (!ev) return notify('Açık scrim yok!');
    const empty: string[] = [];
    for (let i = 1; i <= ev.maxTeams; i++) {
      if (!ev.slots?.[String(i)]) empty.push(`#${i}`);
    }
    if (!empty.length) return notify('Tüm slotlar dolu!');
    const txt = `🔥 *GP2 ORGANİZASYON · SON ${empty.length} SLOT!*\n📌 *${ev.title}* (${ev.map})\n🏆 Ödül: ${ev.prize}\n🪑 Boş Slotlar: ${empty.join(', ')}\n\n👉 Hemen kap: https://gp2organizasyon.vercel.app`;
    navigator.clipboard?.writeText(txt).then(() => notify(`Son ${empty.length} slot mesajı kopyalandı!`));
  }

  async function handleAIScrim() {
    if (!needPerm('canEvents')) return;
    if (!aiScrimText.trim()) return notify('Bir talimat yaz!');
    setAiScrimBusy(true);
    try {
      const r = await fetch('/api/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'scrim', text: aiScrimText.trim() }),
      });
      const d = (await r.json()) as {
        ok?: boolean;
        error?: string;
        data?: {
          title?: string;
          map?: string;
          prize?: string;
          type?: string;
          dateISO?: string;
          postText?: string;
        };
      };
      if (!r.ok || !d.ok || !d.data) {
        notify(d.error || 'AI oluşturamadı!');
        return;
      }
      const x = d.data;
      const newEv = {
        id: `gp2-${Date.now()}`,
        title: x.title || 'GP2 SCRIM',
        type: (x.type === 'tournament' ? 'tournament' : 'scrim') as 'scrim' | 'tournament',
        status: 'open' as const,
        map: x.map || 'RONDO',
        prize: x.prize || 'Ücretsiz',
        date: x.dateISO && !Number.isNaN(new Date(x.dateISO).getTime())
          ? new Date(x.dateISO).toISOString()
          : new Date(Date.now() + 3600000 * 3).toISOString(),
        maxTeams: 25,
        roomId: '',
        roomPass: '',
        slots: {},
        results: [],
      };
      onSaveState({ ...state, events: [newEv, ...state.events] });
      setAiScrimText('');
      setAiScrimOut(x.postText || '');
      notify('Scrim eklendi!');
    } catch {
      notify('Bağlantı hatası!');
    } finally {
      setAiScrimBusy(false);
    }
  }

  function handleCreateEvent() {
    if (!needPerm('canEvents')) return;
    if (!evTitle.trim()) return notify('Başlık girin!');
    if (hasLordKurucuPair(`${evTitle} ${evMap} ${evPrize}`)) {
      notify(FOUNDER_ERROR_MSG);
      return;
    }
    const newEv = {
      id: `gp2-${Date.now()}`,
      title: evTitle.trim(),
      type: evType,
      status: 'open' as const,
      map: evMap.trim() || 'RONDO',
      prize: evPrize.trim() || 'Ücretsiz',
      date: evDate
        ? new Date(evDate).toISOString()
        : new Date(Date.now() + 86400000).toISOString(),
      maxTeams: 25,
      roomId: '',
      roomPass: '',
      slots: {},
      results: [],
    };
    onSaveState({ ...state, events: [newEv, ...state.events] });
    setEvTitle('');
    notify('Eklendi!');
  }

  async function handleAddRaffle() {
    if (!needPerm('canEvents')) return;
    if (!rafTitle.trim()) return notify('Ödül yaz!');
    if (hasLordKurucuPair(`${rafTitle} ${rafNote}`)) {
      notify(FOUNDER_ERROR_MSG);
      return;
    }
    await fetch(`${FIREBASE.rafflesBase}.json`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: rafTitle.trim(),
        note: rafNote.trim(),
        cnt: Math.max(1, parseInt(rafCnt, 10) || 1),
        resCnt: Math.max(0, parseInt(rafRes, 10) || 0),
        entries: {},
        winners: [],
        reserves: [],
      }),
    });
    setRafTitle('');
    setRafNote('');
    onReloadRaffles();
    notify('Çekiliş açıldı!');
  }

  async function handleDelRaffle(key: string) {
    if (!needPerm('canEvents')) return;
    await fetch(`${FIREBASE.rafflesBase}/${key}.json`, { method: 'DELETE' });
    onReloadRaffles();
  }

  function handleSaveSlotItem(n: number) {
    if (!needPerm('canSlots') || !slotEvent) return;
    const rawVal = slotEdits[`${slotEvent.id}-${n}`] ?? slotEvent.slots[String(n)]?.team ?? '';
    const v = rawVal.trim().toUpperCase();
    const events = state.events.map((ev) => {
      if (ev.id !== slotEvent.id) return ev;
      const slots = { ...ev.slots };
      const prev = slots[String(n)];
      if (!v) delete slots[String(n)];
      else if (v === 'REZERVE') slots[String(n)] = { team: 'REZERVE', tag: 'RSV', reserved: true };
      else {
        slots[String(n)] = {
          ...(prev && !prev.reserved ? prev : {}),
          team: v,
          tag: prev && !prev.reserved && prev.team === v ? prev.tag : v.slice(0, 3),
        };
      }
      return { ...ev, slots };
    });
    onSaveState({ ...state, events });
    notify(`Slot #${n} kaydedildi!`);
  }

  function handleToggleReserve(n: number) {
    if (!needPerm('canSlots') || !slotEvent) return;
    let isNowReserved = false;
    const events = state.events.map((ev) => {
      if (ev.id !== slotEvent.id) return ev;
      const slots = { ...ev.slots };
      if (slots[String(n)]?.reserved) {
        delete slots[String(n)];
      } else {
        slots[String(n)] = { team: 'REZERVE', tag: 'RSV', reserved: true };
        isNowReserved = true;
      }
      return { ...ev, slots };
    });
    onSaveState({ ...state, events });
    notify(isNowReserved ? `Slot #${n} rezerve!` : `Slot #${n} açıldı!`);
  }

  function handleClearAllSlots() {
    if (!needPerm('canSlots') || !slotEvent) return;
    if (!confirmClearSlots) {
      setConfirmClearSlots(true);
      setTimeout(() => setConfirmClearSlots(false), 3000);
      return;
    }
    setConfirmClearSlots(false);
    const events = state.events.map((ev) => (ev.id === slotEvent.id ? { ...ev, slots: {} } : ev));
    onSaveState({ ...state, events });
    notify('Boşaltıldı!');
  }

  async function handleOcr(item: SSItem) {
    setOcrBusy((p) => ({ ...p, [item.key]: true }));
    try {
      const r = await fetch('/api/ocr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ img: item.img }),
      });
      const d = (await r.json()) as {
        ok?: boolean;
        error?: string;
        rank: number;
        kills: number;
        fake: boolean;
        fakeNote: string;
        emu: boolean;
        emuNote: string;
        players: string;
        mapInfo: string;
      };
      if (!r.ok || !d.ok) {
        notify(d.error || 'AI okuyamadı!');
        return;
      }
      setSsInputs((p) => ({
        ...p,
        [item.key]: { r: String(d.rank), k: String(d.kills) },
      }));
      setOcrResults((p) => ({ ...p, [item.key]: d }));
      notify(`🤖 AI Okudu: #${d.rank} · ${d.kills} Kill`);
    } catch {
      notify('Bağlantı hatası!');
    } finally {
      setOcrBusy((p) => ({ ...p, [item.key]: false }));
    }
  }

  function handleAddSSScore(item: SSItem) {
    if (!needPerm('canResult')) return;
    const inp = ssInputs[item.key] || { r: '', k: '' };
    const rank = parseInt(inp.r, 10);
    const kills = parseInt(inp.k, 10) || 0;
    if (Number.isNaN(rank)) return notify('Sıra girin!');
    const placePts = PLACEMENT_POINTS[rank] || 0;
    const wwcd = rank === 1 ? 1 : 0;
    const events = state.events.map((ev) => {
      if (ev.id !== ssEventId) return ev;
      const results = [...ev.results];
      const idx = results.findIndex((x) => x.team === item.team);
      if (idx >= 0) {
        results[idx] = {
          ...results[idx],
          matches: results[idx].matches + 1,
          wwcd: results[idx].wwcd + wwcd,
          kills: results[idx].kills + kills,
          placement: results[idx].placement + placePts,
        };
      } else {
        results.push({ team: item.team, matches: 1, wwcd, kills, placement: placePts });
      }
      return { ...ev, status: 'completed' as const, type: 'completed' as const, results };
    });
    onSaveState({ ...state, events });
    notify(`${item.team}: +${placePts + kills} Puan!`);
  }

  async function handleDeleteSS(item: SSItem) {
    if (item.hash) {
      fetch(`${FIREBASE.ssBase}/_hashes/${item.hash}.json`, { method: 'DELETE' }).catch(() => {});
    }
    await fetch(`${FIREBASE.ssBase}/${ssEventId}/${item.key}.json`, { method: 'DELETE' });
    notify('Silindi.');
    loadSS(ssEventId);
  }

  function handleAddResult() {
    if (!needPerm('canResult') || !resEvent) return;
    const t = resTeam.trim().toUpperCase();
    const r = parseInt(resRank, 10);
    const k = parseInt(resKills, 10) || 0;
    if (!t || Number.isNaN(r)) return notify('Eksik bilgi!');
    const p = PLACEMENT_POINTS[r] || 0;
    const w = r === 1 ? 1 : 0;
    const events = state.events.map((ev) => {
      if (ev.id !== resEvent.id) return ev;
      const results = [...ev.results];
      const idx = results.findIndex((x) => x.team === t);
      if (idx >= 0) {
        results[idx] = {
          ...results[idx],
          matches: results[idx].matches + 1,
          wwcd: results[idx].wwcd + w,
          kills: results[idx].kills + k,
          placement: results[idx].placement + p,
        };
      } else {
        results.push({ team: t, matches: 1, wwcd: w, kills: k, placement: p });
      }
      return { ...ev, status: 'completed' as const, type: 'completed' as const, results };
    });
    onSaveState({ ...state, events });
    setResTeam('');
    setResRank('');
    setResKills('');
    notify('Puan eklendi!');
  }

  async function handleSaveMVP() {
    if (!needPerm('canResult')) return;
    const name = mvpName.trim().toUpperCase();
    if (!name) return notify('Oyuncu adı yaz!');
    let photo = '';
    if (mvpPhoto) photo = await compressImage(mvpPhoto);
    const nextMvps = [
      {
        saat: mvpSaat.trim() || 'SCRİM',
        name,
        team: mvpTeam.trim().toUpperCase(),
        kd: mvpKd.trim(),
        kills: mvpKills.trim(),
        adr: mvpAdr.trim(),
        rating: mvpRating.trim(),
        photo,
      },
      ...state.mvps,
    ];
    onSaveState({ ...state, mvps: nextMvps });
    setMvpSaat('');
    setMvpName('');
    setMvpTeam('');
    setMvpKd('');
    setMvpKills('');
    setMvpAdr('');
    setMvpRating('');
    setMvpPhoto(null);
    notify('MVP eklendi!');
  }

  async function handleAIRecap() {
    if (!resEvent || !resEvent.results.length) return notify('Önce bu etkinlikte Result ekli olmalı!');
    setAiRecapBusy(true);
    try {
      const top = [...resEvent.results]
        .map((r) => ({ ...r, total: r.kills + r.placement }))
        .sort((a, b) => b.total - a.total)
        .slice(0, 5)
        .map((r, i) => `#${i + 1} ${r.team}: ${r.total} P (${r.wwcd} WWCD, ${r.kills} Kill)`)
        .join('; ');
      const mvp = state.mvps[0]
        ? `${state.mvps[0].name} (${state.mvps[0].kills} Kill, ${state.mvps[0].adr} ADR)`
        : 'Belirtilmedi';
      const r = await fetch('/api/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'recap',
          text: `Etkinlik: ${resEvent.title}. İlk 5: ${top}. MVP: ${mvp}`,
        }),
      });
      const d = (await r.json()) as { ok?: boolean; text?: string; error?: string };
      if (!r.ok || !d.ok || !d.text) return notify(d.error || 'Yazılamadı!');
      setAiRecapOut(d.text);
    } catch {
      notify('Bağlantı hatası!');
    } finally {
      setAiRecapBusy(false);
    }
  }

  function handleCreateGrandFinal() {
    if (!needPerm('canEvents')) return;
    const a = state.events.find((e) => e.id === grpA);
    const b = state.events.find((e) => e.id === grpB);
    if (!a || !b) return notify('Grup A ve B seçin!');
    const n = Math.min(12, Math.max(1, parseInt(grpTopN, 10) || 12));
    const title = grpFinTitle.trim() || 'GP2 BÜYÜK FİNAL';
    const topOf = (ev: typeof a) =>
      [...(ev.results || [])]
        .map((r) => ({ ...r, tot: (r.kills || 0) + (r.placement || 0) }))
        .sort((x, y) => y.tot - x.tot || y.wwcd - x.wwcd)
        .slice(0, n);
    const listA = topOf(a);
    const listB = topOf(b);
    if (!listA.length && !listB.length) return notify('Gruplarda henüz Result puanı yok!');
    const slots: Record<string, { team: string; tag: string }> = {};
    let idx = 1;
    [...listA, ...listB].forEach((r) => {
      if (idx <= 25 && !Object.values(slots).some((s) => s.team === r.team)) {
        slots[String(idx++)] = { team: r.team, tag: r.team.slice(0, 3) };
      }
    });
    const finalEv = {
      id: `gp2-fin-${Date.now()}`,
      title,
      type: 'tournament' as const,
      status: 'open' as const,
      map: a.map || 'ERANGEL + RONDO',
      prize: 'Büyük Final',
      date: new Date(Date.now() + 86400000).toISOString(),
      maxTeams: 25,
      roomId: '',
      roomPass: '',
      slots,
      results: [],
    };
    onSaveState({ ...state, events: [finalEv, ...state.events] });
    boomConfetti();
    notify(`🏆 ${title} (${idx - 1} takımla) oluşturuldu!`);
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-10 space-y-5">
      <div className="gp2-card p-5 border-amber-500/30 flex flex-wrap justify-between items-center gap-3">
        <div>
          <div className="text-xs font-bold gp2-accent-text">
            {isHead ? '👑 BAŞ ADMİN YETKİSİ' : '🛡️ YARDIMCI YÖNETİCİ'}
          </div>
          <h2 className="font-display font-bold text-2xl">
            {isHead ? 'Hoş Geldin, Baş Admin!' : `Hoş Geldin, ${session?.name}`}
          </h2>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() =>
              navigator.clipboard
                ?.writeText(JSON.stringify(state, null, 2))
                .then(() => notify('Kopyalandı!'))
            }
            className="gp2-btn bg-white text-black"
          >
            Yedek
          </button>
          <button type="button" onClick={onLogout} className="gp2-btn bg-red-600 text-white">
            Çıkış
          </button>
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            ['genel', 'Genel'],
            ['etkinlik', 'Scrim & Oda'],
            ['slot', 'Slotlar'],
            ['ss', "📸 SS'ler"],
            ['result', 'Result & MVP'],
            ['takimlar', 'Takımlar & Ban'],
          ] as [AdminSubTab, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => onSubTabChange(key)}
            className={`gp2-btn ${
              subTab === key ? 'bg-amber-500 text-black' : 'bg-white/5 gp2-surface-soft'
            }`}
          >
            {label}
          </button>
        ))}
        {isHead && (
          <button
            type="button"
            onClick={() => onSubTabChange('head')}
            className={`gp2-btn ${
              subTab === 'head'
                ? 'bg-amber-500 text-black'
                : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
            }`}
          >
            👑 Baş Admin
          </button>
        )}
      </div>

      {/* Genel */}
      {subTab === 'genel' && (
        <div className="gp2-card p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="text-xs opacity-70">Duyuru Bandı</label>
              <input value={cfgAnn} onChange={(e) => setCfgAnn(e.target.value)} className="gp2-inp mt-1" />
            </div>
            <div>
              <label className="text-xs opacity-70">WhatsApp No</label>
              <input value={cfgWpNum} onChange={(e) => setCfgWpNum(e.target.value)} className="gp2-inp mt-1" />
            </div>
            <div>
              <label className="text-xs opacity-70">WhatsApp Link</label>
              <input value={cfgWpLink} onChange={(e) => setCfgWpLink(e.target.value)} className="gp2-inp mt-1" />
            </div>
            <div>
              <label className="text-xs opacity-70">Instagram Link</label>
              <input value={cfgIgLink} onChange={(e) => setCfgIgLink(e.target.value)} className="gp2-inp mt-1" />
            </div>
            <div className="md:col-span-2">
              <label className="text-xs opacity-70">📺 Canlı Yayın Linki (YouTube/Kick)</label>
              <input
                value={cfgLiveLink}
                onChange={(e) => setCfgLiveLink(e.target.value)}
                placeholder="https://..."
                className="gp2-inp mt-1"
              />
            </div>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={handleSaveSettings} className="gp2-btn bg-emerald-600 text-white">
              Kaydet
            </button>
            <button
              type="button"
              onClick={() => {
                if (!needPerm('canSettings')) return;
                if (!confirmReset) {
                  setConfirmReset(true);
                  setTimeout(() => setConfirmReset(false), 3000);
                  return;
                }
                setConfirmReset(false);
                onResetState();
              }}
              className="gp2-btn bg-red-600/20 text-red-300"
            >
              {confirmReset ? 'Emin misin?' : 'Sıfırla'}
            </button>
          </div>

          <div className="pt-4 mt-2 border-t border-white/10 space-y-2.5">
            <div className="text-xs font-bold gp2-accent-text">🤝 KURUCU / SPONSOR / VIP EKLE</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                value={spName}
                onChange={(e) => setSpName(e.target.value)}
                placeholder="İsim / Klan *"
                className="gp2-inp text-xs"
              />
              <input
                value={spRole}
                onChange={(e) => setSpRole(e.target.value)}
                placeholder="Rol (Kurucu / Sponsor)"
                className="gp2-inp text-xs"
              />
              <button type="button" onClick={handleAddSponsor} className="gp2-btn bg-amber-500 text-black">
                + Ekle
              </button>
            </div>
            <div className="space-y-1.5 text-xs">
              {sponsors.map((s) => (
                <div key={s.key} className="p-2 rounded bg-white/5 gp2-surface-soft flex justify-between">
                  <span>
                    <strong>{s.name}</strong> ({s.role})
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDelSponsor(s.key)}
                    className="text-red-400 font-bold cursor-pointer"
                  >
                    Sil
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Scrim & Oda */}
      {subTab === 'etkinlik' && (
        <div className="space-y-4">
          <div className="gp2-card p-4 border-purple-500/40 space-y-2.5">
            <div className="text-xs font-bold text-purple-300">
              🤖 AI İLE TEK CÜMLEYLE SCRİM & DUYURU OLUŞTUR
            </div>
            <div className="flex gap-2">
              <input
                value={aiScrimText}
                onChange={(e) => setAiScrimText(e.target.value)}
                placeholder="Örn: Bu akşam 22:00'de 2000 TL Rondo scrim aç"
                className="gp2-inp text-xs flex-1"
              />
              <button
                disabled={aiScrimBusy}
                type="button"
                onClick={handleAIScrim}
                className="gp2-btn bg-purple-600 text-white disabled:opacity-60"
              >
                {aiScrimBusy ? 'Hazırlıyor...' : 'Oluştur'}
              </button>
            </div>
            {aiScrimOut && (
              <div className="p-3 rounded-xl bg-white/5 text-xs space-y-2">
                <div className="text-emerald-300 font-bold">✔ Scrim eklendi! Hazır duyuru:</div>
                <div className="whitespace-pre-wrap opacity-90">{aiScrimOut}</div>
                <button
                  type="button"
                  onClick={() =>
                    navigator.clipboard?.writeText(aiScrimOut).then(() => notify('Duyuru kopyalandı!'))
                  }
                  className="gp2-btn bg-amber-500 text-black"
                >
                  Duyuruyu Kopyala
                </button>
              </div>
            )}
          </div>

          <div className="gp2-card p-4 border-cyan-500/35 flex flex-wrap justify-between items-center gap-2">
            <span className="text-xs font-bold text-cyan-300">📋 BOŞ SLOT ÇAĞRI MESAJI</span>
            <button type="button" onClick={handleCopyEmptySlots} className="gp2-btn bg-cyan-500 text-black">
              Boş Slotları Kopyala
            </button>
          </div>

          <div className="gp2-card p-5 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input value={evTitle} onChange={(e) => setEvTitle(e.target.value)} placeholder="Başlık" className="gp2-inp" />
            <input value={evMap} onChange={(e) => setEvMap(e.target.value)} placeholder="Harita" className="gp2-inp" />
            <input value={evPrize} onChange={(e) => setEvPrize(e.target.value)} placeholder="Ödül" className="gp2-inp" />
            <input value={evDate} onChange={(e) => setEvDate(e.target.value)} type="datetime-local" className="gp2-inp" />
            <select
              value={evType}
              onChange={(e) => setEvType(e.target.value as 'scrim' | 'tournament')}
              className="gp2-inp"
            >
              <option value="scrim">Daily Scrim</option>
              <option value="tournament">Ödüllü</option>
            </select>
            <button type="button" onClick={handleCreateEvent} className="gp2-btn gp2-btn-primary">
              + Ekle
            </button>
          </div>

          <div className="space-y-3">
            {state.events.map((ev) => {
              const r = roomEdits[ev.id] || { id: ev.roomId || '', pass: ev.roomPass || '' };
              return (
                <div key={ev.id} className="gp2-card p-4 space-y-2">
                  <div className="flex flex-wrap justify-between gap-2">
                    <strong>{ev.title}</strong>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          if (!needPerm('canEvents')) return;
                          const events = state.events.map((x) =>
                            x.id === ev.id
                              ? {
                                  ...x,
                                  status: (x.status === 'open' ? 'completed' : 'open') as 'open' | 'completed',
                                  type: (x.status === 'open' ? 'completed' : 'scrim') as 'scrim' | 'completed',
                                }
                              : x
                          );
                          onSaveState({ ...state, events });
                        }}
                        className="px-2 py-1 rounded bg-white/10 text-xs text-amber-300 font-bold cursor-pointer"
                      >
                        {ev.status === 'open' ? 'Bitir' : 'Aç'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (!needPerm('canEvents')) return;
                          onCancelEvent(ev.id);
                        }}
                        className="px-2 py-1 rounded bg-orange-500/20 text-xs text-orange-300 font-bold cursor-pointer"
                      >
                        {ev.status === 'cancelled' ? 'Aç' : 'İptal Et'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (!needPerm('canEvents')) return;
                          if (confirmDelEv !== ev.id) {
                            setConfirmDelEv(ev.id);
                            setTimeout(() => setConfirmDelEv(null), 3000);
                            return;
                          }
                          setConfirmDelEv(null);
                          onDeleteEvent(ev.id);
                        }}
                        className="px-2 py-1 rounded bg-red-600/25 text-xs text-red-300 font-bold cursor-pointer"
                      >
                        {confirmDelEv === ev.id ? 'Emin misin?' : 'Sil'}
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      value={r.id}
                      onChange={(e) =>
                        setRoomEdits((p) => ({ ...p, [ev.id]: { ...r, id: e.target.value } }))
                      }
                      placeholder="Oda ID"
                      className="gp2-inp text-xs"
                    />
                    <input
                      value={r.pass}
                      onChange={(e) =>
                        setRoomEdits((p) => ({ ...p, [ev.id]: { ...r, pass: e.target.value } }))
                      }
                      placeholder="Şifre"
                      className="gp2-inp text-xs"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (!needPerm('canRoom')) return;
                          const events = state.events.map((x) =>
                            x.id === ev.id ? { ...x, roomId: r.id, roomPass: r.pass } : x
                          );
                          onSaveState({ ...state, events });
                          notify('Kaydedildi!');
                        }}
                        className="gp2-btn bg-emerald-600 text-white flex-1"
                      >
                        Kaydet
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (!needPerm('canRoom')) return;
                          navigator.clipboard
                            ?.writeText(`🔥 GP2 ODA\n${ev.title}\nID: ${r.id}\nŞifre: ${r.pass}`)
                            .then(() => notify('Kopyalandı!'));
                        }}
                        className="gp2-btn bg-amber-500 text-black"
                      >
                        Kopyala
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Raffles Admin */}
          <div className="gp2-card p-5 border-amber-500/40 space-y-3">
            <div className="text-xs font-bold gp2-accent-text">🎁 ÇEKİLİŞ OLUŞTUR (ASIL + YEDEK)</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                value={rafTitle}
                onChange={(e) => setRafTitle(e.target.value)}
                placeholder="Ödül (Örn: 660 UC Çekilişi)"
                className="gp2-inp text-xs"
              />
              <input
                value={rafNote}
                onChange={(e) => setRafNote(e.target.value)}
                placeholder="Şart / Not (Örn: Takip + IG)"
                className="gp2-inp text-xs"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input
                value={rafCnt}
                onChange={(e) => setRafCnt(e.target.value)}
                type="number"
                min={1}
                max={10}
                placeholder="Asıl"
                className="gp2-inp text-xs"
              />
              <input
                value={rafRes}
                onChange={(e) => setRafRes(e.target.value)}
                type="number"
                min={0}
                max={10}
                placeholder="Yedek"
                className="gp2-inp text-xs"
              />
              <button type="button" onClick={handleAddRaffle} className="gp2-btn bg-amber-500 text-black">
                + Çekiliş Aç
              </button>
            </div>
            <div className="space-y-2 text-xs">
              {raffles.map((r) => {
                const ents = Object.values(r.entries || {});
                const wins = r.winners || [];
                return (
                  <div
                    key={r.key}
                    className="p-3 rounded-xl bg-white/5 gp2-surface-soft flex flex-wrap justify-between items-center gap-2"
                  >
                    <div>
                      <strong>{r.title}</strong> ({r.cnt || 1}+{r.resCnt || 0}) · {ents.length} Kişi
                    </div>
                    <div className="flex gap-1.5">
                      {!wins.length && (
                        <button
                          type="button"
                          onClick={() => needPerm('canEvents') && onDrawRaffle(r.key)}
                          className="px-2.5 py-1 rounded bg-emerald-600 text-white font-bold cursor-pointer"
                        >
                          🎲 Başlat
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDelRaffle(r.key)}
                        className="px-2.5 py-1 rounded bg-red-600/25 text-red-300 font-bold cursor-pointer"
                      >
                        Sil
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Slotlar */}
      {subTab === 'slot' && (
        <div className="gp2-card p-5 space-y-3">
          <div className="flex flex-wrap justify-between gap-2">
            <select
              value={slotEvent?.id || ''}
              onChange={(e) => onSlotEventIdChange(e.target.value)}
              className="gp2-inp !w-auto"
            >
              {state.events.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.title}
                </option>
              ))}
            </select>
            <div className="flex flex-wrap gap-2">
              {slotEvent && (
                <button
                  type="button"
                  onClick={() => {
                    const lines: string[] = [];
                    for (let i = 1; i <= slotEvent.maxTeams; i++) {
                      const sl = slotEvent.slots[String(i)];
                      if (!sl || sl.reserved) continue;
                      const ig = getSlotIgInfo(sl, state.teams);
                      lines.push(`#${i} ${sl.team} - ${ig ? ig.label : 'IG yok'}`);
                    }
                    if (!lines.length) {
                      notify('Dolu slot yok.');
                      return;
                    }
                    navigator.clipboard
                      ?.writeText(lines.join('\n'))
                      .then(() => notify(`${lines.length} takımın Instagram listesi kopyalandı!`))
                      .catch(() => notify('Kopyalanamadı.'));
                  }}
                  className="gp2-btn bg-pink-500/20 text-pink-300 border border-pink-500/30"
                >
                  📸 IG Listesini Kopyala
                </button>
              )}
              <button
                type="button"
                onClick={handleClearAllSlots}
                className="gp2-btn bg-red-600/20 text-red-300"
              >
                {confirmClearSlots ? 'Emin misin?' : 'Boşalt'}
              </button>
            </div>
          </div>
          {!slotEvent ? (
            <p className="text-xs opacity-60">Etkinlik yok.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {Array.from({ length: slotEvent.maxTeams }, (_, idx) => idx + 1).map((i) => {
                const sl = slotEvent.slots[String(i)];
                const rsv = Boolean(sl?.reserved);
                const key = `${slotEvent.id}-${i}`;
                const val = slotEdits[key] !== undefined ? slotEdits[key] : sl?.team || '';
                const ig = getSlotIgInfo(sl, state.teams);
                return (
                  <div
                    key={i}
                    className={`p-2 rounded-xl space-y-1.5 ${
                      rsv ? 'bg-amber-500/15 border border-amber-500/40' : 'bg-white/5 gp2-surface-soft'
                    }`}
                  >
                    <div className="flex gap-1.5 items-center">
                      <span className="gp2-accent-text font-bold w-6 text-xs">#{i}</span>
                      <input
                        value={val}
                        onChange={(e) => setSlotEdits((p) => ({ ...p, [key]: e.target.value }))}
                        className="gp2-inp !py-1 !px-2 text-xs flex-1 min-w-0"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveSlotItem(i)}
                        className="px-2 py-1 rounded bg-emerald-600 text-white text-[11px] font-bold cursor-pointer"
                      >
                        Kaydet
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleReserve(i)}
                        className={`px-2 py-1 rounded text-[11px] font-bold cursor-pointer ${
                          rsv ? 'bg-orange-500 text-black' : 'bg-amber-500/20 text-amber-300'
                        }`}
                      >
                        {rsv ? 'Aç' : '🔒'}
                      </button>
                    </div>
                    {sl && !rsv && (
                      <div className="pl-7 flex items-center justify-between gap-2 text-[11px]">
                        {ig ? (
                          <>
                            <a
                              href={ig.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-pink-400 hover:underline font-medium truncate"
                            >
                              {ig.label}
                            </a>
                            <button
                              type="button"
                              onClick={() =>
                                navigator.clipboard
                                  ?.writeText(ig.label)
                                  .then(() => notify(`${ig.label} kopyalandı!`))
                                  .catch(() => notify('Kopyalanamadı.'))
                              }
                              className="text-[10px] opacity-70 hover:opacity-100 shrink-0 cursor-pointer"
                            >
                              Kopyala
                            </button>
                          </>
                        ) : (
                          <span className="opacity-45">Instagram bilgisi yok</span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SS'ler */}
      {subTab === 'ss' && (
        <div className="gp2-card p-5 space-y-4">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <select
              value={ssEventId}
              onChange={(e) => setSsEventId(e.target.value)}
              className="gp2-inp !w-auto"
            >
              {state.events.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.title}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => loadSS(ssEventId)}
              className="gp2-btn bg-emerald-600 text-white"
            >
              Yenile
            </button>
          </div>
          {!isHead && session?.perms?.canSS === false ? (
            <div className="text-xs opacity-70">🔒 Yetkiniz kısıtlı.</div>
          ) : ssLoading ? (
            <div className="text-xs opacity-60">Yükleniyor...</div>
          ) : Object.keys(ssGroups).length === 0 ? (
            <div className="text-xs opacity-60">SS yok.</div>
          ) : (
            <div className="space-y-4">
              {Object.entries(ssGroups).map(([teamName, items]) => (
                <div
                  key={teamName}
                  className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3"
                >
                  <div className="flex justify-between border-b border-white/10 pb-2">
                    <div className="font-display font-bold text-xl gp2-accent-text">
                      🛡️ {teamName}
                    </div>
                    <span className="text-xs font-bold text-emerald-300">{items.length} SS</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {items.map((v) => {
                      const inp = ssInputs[v.key] || { r: '', k: '' };
                      const ocr = ocrResults[v.key];
                      return (
                        <div key={v.key} className="gp2-card p-2.5 space-y-2">
                          <img
                            src={v.img}
                            alt={v.team}
                            onClick={() => onZoom(v.img)}
                            className="w-full h-40 object-cover rounded-lg cursor-pointer"
                          />
                          <div className="flex justify-between items-center text-xs">
                            <div>
                              <strong className="block">{v.team}</strong>
                              <span className="text-[10px] opacity-65">
                                {v.note || ''} · {v.time || ''}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleDeleteSS(v)}
                              className="text-red-400 font-bold cursor-pointer"
                            >
                              Sil
                            </button>
                          </div>
                          {v.oldWarn && (
                            <div className="text-[10px] font-bold text-orange-300 bg-orange-500/15 px-2 py-1 rounded">
                              {v.oldWarn}
                            </div>
                          )}
                          {ocr && (
                            <div
                              className={`text-[10px] p-1.5 rounded space-y-0.5 ${
                                ocr.emu || ocr.fake
                                  ? 'bg-red-600/25 text-red-200'
                                  : 'bg-emerald-500/15 text-emerald-300'
                              }`}
                            >
                              <div>
                                <strong>
                                  {ocr.fake ? `🚨 SAHTE ŞÜPHESİ: ${ocr.fakeNote}` : '✅ Doğal SS'}
                                </strong>{' '}
                                · {ocr.emu ? `⚠️ ${ocr.emuNote}` : '📱 Mobil'}
                              </div>
                              <div className="opacity-85">
                                👥 {ocr.players} · 🗺️ {ocr.mapInfo}
                              </div>
                            </div>
                          )}
                          <div className="flex gap-1 pt-1 border-t border-white/10">
                            <button
                              type="button"
                              disabled={ocrBusy[v.key]}
                              onClick={() => handleOcr(v)}
                              className="px-2 py-1 rounded bg-purple-600/30 text-purple-200 text-[10px] font-bold cursor-pointer"
                            >
                              {ocrBusy[v.key] ? 'AI...' : '🤖 AI Oku'}
                            </button>
                            <input
                              type="number"
                              min={1}
                              max={25}
                              value={inp.r}
                              onChange={(e) =>
                                setSsInputs((p) => ({
                                  ...p,
                                  [v.key]: { ...inp, r: e.target.value },
                                }))
                              }
                              placeholder="Sıra"
                              className="gp2-inp !py-1 !px-1.5 text-[11px] !w-14"
                            />
                            <input
                              type="number"
                              min={0}
                              value={inp.k}
                              onChange={(e) =>
                                setSsInputs((p) => ({
                                  ...p,
                                  [v.key]: { ...inp, k: e.target.value },
                                }))
                              }
                              placeholder="Kill"
                              className="gp2-inp !py-1 !px-1.5 text-[11px] !w-14"
                            />
                            <button
                              type="button"
                              onClick={() => handleAddSSScore(v)}
                              className="px-2 py-1 rounded bg-amber-500 text-black text-[10px] font-bold cursor-pointer"
                            >
                              +Ekle
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Result & MVP */}
      {subTab === 'result' && (
        <div className="space-y-5">
          <div className="gp2-card p-5 space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
              <select
                value={resEvent?.id || ''}
                onChange={(e) => setResEventId(e.target.value)}
                className="col-span-2 gp2-inp"
              >
                {state.events.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.title}
                  </option>
                ))}
              </select>
              <input
                value={resTeam}
                onChange={(e) => setResTeam(e.target.value)}
                placeholder="Takım"
                className="col-span-2 sm:col-span-1 gp2-inp"
              />
              <input
                value={resRank}
                onChange={(e) => setResRank(e.target.value)}
                type="number"
                min={1}
                max={25}
                placeholder="Sıra"
                className="gp2-inp"
              />
              <input
                value={resKills}
                onChange={(e) => setResKills(e.target.value)}
                type="number"
                min={0}
                placeholder="Kill"
                className="gp2-inp"
              />
              <button type="button" onClick={handleAddResult} className="gp2-btn bg-amber-500 text-black">
                + Ekle
              </button>
            </div>

            <div className="space-y-2">
              {resEvent?.results.length ? (
                resEvent.results.map((r, i) => (
                  <div
                    key={`${r.team}-${i}`}
                    className="p-2 rounded bg-white/5 gp2-surface-soft flex justify-between text-xs"
                  >
                    <span>
                      {r.team} · {r.kills + r.placement} P
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        if (!needPerm('canResult')) return;
                        const events = state.events.map((ev) =>
                          ev.id === resEvent.id
                            ? { ...ev, results: ev.results.filter((_, idx) => idx !== i) }
                            : ev
                        );
                        onSaveState({ ...state, events });
                      }}
                      className="text-red-400 font-bold cursor-pointer"
                    >
                      Sil
                    </button>
                  </div>
                ))
              ) : (
                <div className="text-xs opacity-60">Kayıt yok.</div>
              )}
            </div>
          </div>

          <div className="gp2-card p-5 space-y-3 border-amber-500/30">
            <h3 className="font-bold text-sm gp2-accent-text">👑 MVP Ekle / Sil</h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              <input
                value={mvpSaat}
                onChange={(e) => setMvpSaat(e.target.value)}
                placeholder="Saat (Örn: 18.00) *"
                className="gp2-inp text-xs"
              />
              <input
                value={mvpName}
                onChange={(e) => setMvpName(e.target.value)}
                placeholder="Oyuncu Adı *"
                className="gp2-inp text-xs"
              />
              <input
                value={mvpTeam}
                onChange={(e) => setMvpTeam(e.target.value)}
                placeholder="Takım"
                className="gp2-inp text-xs"
              />
              <input value={mvpKd} onChange={(e) => setMvpKd(e.target.value)} placeholder="K/D" className="gp2-inp text-xs" />
              <input value={mvpKills} onChange={(e) => setMvpKills(e.target.value)} placeholder="Kills" className="gp2-inp text-xs" />
              <input value={mvpAdr} onChange={(e) => setMvpAdr(e.target.value)} placeholder="ADR" className="gp2-inp text-xs" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                value={mvpRating}
                onChange={(e) => setMvpRating(e.target.value)}
                placeholder="Rating"
                className="gp2-inp text-xs"
              />
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setMvpPhoto(e.target.files?.[0] || null)}
                className="gp2-inp text-xs"
              />
            </div>
            <button type="button" onClick={handleSaveMVP} className="gp2-btn bg-emerald-600 text-white w-full">
              + MVP Ekle
            </button>
            <div className="space-y-2 pt-2">
              {state.mvps.length ? (
                state.mvps.map((m, i) => (
                  <div
                    key={`${m.name}-${i}`}
                    className="p-2.5 rounded-xl bg-white/5 gp2-surface-soft flex justify-between items-center text-xs"
                  >
                    <span>
                      👑 <strong>{m.saat || 'SCRİM'} MVP OYUNCUSU</strong> · {m.name} ({m.team || '-'})
                    </span>
                    <button
                      type="button"
                      onClick={() => needPerm('canResult') && onDeleteMvp(i)}
                      className="px-2 py-1 rounded bg-red-600/30 text-red-300 font-bold cursor-pointer"
                    >
                      Sil
                    </button>
                  </div>
                ))
              ) : (
                <div className="text-xs opacity-60">Henüz MVP yok.</div>
              )}
            </div>
          </div>

          <div className="gp2-card p-4 border-purple-500/40 space-y-2.5">
            <div className="flex justify-between items-center">
              <span className="text-xs font-bold text-purple-300">🏅 AI ŞAMPİYON & MVP ÖZETİ YAZ</span>
              <button
                disabled={aiRecapBusy}
                type="button"
                onClick={handleAIRecap}
                className="gp2-btn bg-purple-600 text-white disabled:opacity-60"
              >
                {aiRecapBusy ? 'Yazıyor...' : 'Özet Yaz'}
              </button>
            </div>
            {aiRecapOut && (
              <div className="p-3 rounded-xl bg-white/5 text-xs space-y-2">
                <div className="whitespace-pre-wrap opacity-90">{aiRecapOut}</div>
                <button
                  type="button"
                  onClick={() =>
                    navigator.clipboard?.writeText(aiRecapOut).then(() => notify('Özet kopyalandı!'))
                  }
                  className="gp2-btn bg-amber-500 text-black"
                >
                  Özeti Kopyala
                </button>
              </div>
            )}
          </div>

          <div className="gp2-card p-4 border-cyan-500/40 space-y-2.5">
            <div className="text-xs font-bold text-cyan-300">
              🏆 GRUP A / B → BÜYÜK FİNAL AKTARICI
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <select value={grpA} onChange={(e) => setGrpA(e.target.value)} className="gp2-inp text-xs">
                {state.events.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.title}
                  </option>
                ))}
              </select>
              <select value={grpB} onChange={(e) => setGrpB(e.target.value)} className="gp2-inp text-xs">
                {state.events.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.title}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              <input
                value={grpTopN}
                onChange={(e) => setGrpTopN(e.target.value)}
                type="number"
                min={1}
                max={12}
                placeholder="Gruptan İlk Kaç?"
                className="gp2-inp text-xs"
              />
              <input
                value={grpFinTitle}
                onChange={(e) => setGrpFinTitle(e.target.value)}
                placeholder="Final Başlığı"
                className="gp2-inp text-xs"
              />
              <button
                type="button"
                onClick={handleCreateGrandFinal}
                className="gp2-btn bg-cyan-500 text-black sm:col-span-1 col-span-2"
              >
                🏆 Finali Oluştur
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Takımlar & Ban */}
      {subTab === 'takimlar' && (
        <div className="gp2-card p-5 space-y-3">
          <h3 className="font-bold text-sm opacity-85">Kayıtlı Takımlar & Ban</h3>
          <input
            value={teamSearch}
            onChange={(e) => setTeamSearch(e.target.value)}
            placeholder="🔍 Takım adı veya @Instagram ara..."
            className="gp2-inp text-xs"
          />
          <div className="space-y-2.5">
            {filteredTeams.map((t) => {
              const banned = isBanned(t);
              const dur = banDurs[t.id] || '1';
              return (
                <div
                  key={t.id}
                  className="p-3 rounded-xl bg-white/5 gp2-surface-soft space-y-2 text-xs"
                >
                  <div className="flex flex-wrap justify-between gap-2">
                    <div>
                      <strong>
                        {t.name} [{t.tag}]
                      </strong>{' '}
                      · {t.captain}{' '}
                      {banned && (
                        <span className="px-2 py-0.5 rounded bg-red-600 text-white font-bold ml-1">
                          🚫 {banLeft(t)}
                        </span>
                      )}
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          if (!needPerm('canBan')) return;
                          const teams = state.teams.map((x) =>
                            x.id === t.id ? { ...x, verified: !x.verified } : x
                          );
                          onSaveState({ ...state, teams });
                        }}
                        className="px-2 py-1 rounded bg-amber-500/20 text-amber-300 font-bold cursor-pointer"
                      >
                        {t.verified ? 'Kaldır' : 'Onayla'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (!needPerm('canBan')) return;
                          onSaveState({ ...state, teams: state.teams.filter((x) => x.id !== t.id) });
                        }}
                        className="px-2 py-1 rounded bg-red-600/20 text-red-300 font-bold cursor-pointer"
                      >
                        Sil
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5 items-center pt-1 border-t border-white/10">
                    <select
                      value={dur}
                      onChange={(e) => setBanDurs((p) => ({ ...p, [t.id]: e.target.value }))}
                      className="gp2-inp !w-auto !py-1 !px-2 text-xs"
                    >
                      <option value="1">1 Gün</option>
                      <option value="2">2 Gün</option>
                      <option value="3">3 Gün</option>
                      <option value="7">7 Gün</option>
                      <option value="14">14 Gün</option>
                      <option value="perma">Perma Ban</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        if (!needPerm('canBan')) return;
                        const banUntil: number | 'perma' =
                          dur === 'perma' ? 'perma' : Date.now() + parseInt(dur, 10) * 86400000;
                        const teams = state.teams.map((x) =>
                          x.id === t.id ? { ...x, banUntil } : x
                        );
                        onSaveState({ ...state, teams });
                        notify(`${t.name} banlandı!`);
                      }}
                      className="px-2.5 py-1 rounded bg-red-600 text-white font-bold cursor-pointer"
                    >
                      🚫 Banla
                    </button>
                    {banned && (
                      <button
                        type="button"
                        onClick={() => {
                          if (!needPerm('canBan')) return;
                          const teams = state.teams.map((x) => {
                            if (x.id !== t.id) return x;
                            const copy = { ...x };
                            delete copy.banUntil;
                            return copy;
                          });
                          onSaveState({ ...state, teams });
                          notify(`${t.name} banı kalktı!`);
                        }}
                        className="px-2.5 py-1 rounded bg-emerald-600 text-white font-bold cursor-pointer"
                      >
                        ✔ Kaldır
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-4 mt-4 border-t border-white/10 space-y-2">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-sm text-red-300">
                🚨 Gelen İtiraz & Hile Bildirimleri
              </h3>
              <button
                type="button"
                onClick={loadReports}
                className="px-2.5 py-1 rounded bg-white/10 text-xs font-bold cursor-pointer"
              >
                Yenile
              </button>
            </div>
            <div className="space-y-2 text-xs">
              {reports.length ? (
                reports.map((v) => (
                  <div
                    key={v.key}
                    className="p-2.5 rounded-xl bg-red-600/10 border border-red-500/25 flex justify-between gap-2"
                  >
                    <div>
                      <strong>{v.from}</strong> → <strong className="text-red-300">{v.target}</strong>
                      <div className="opacity-85">{v.msg}</div>
                      <div className="text-[10px] opacity-55">{v.t}</div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch(`${FIREBASE.reportsBase}/${v.key}.json`, { method: 'DELETE' });
                        loadReports();
                      }}
                      className="text-red-400 font-bold shrink-0 cursor-pointer"
                    >
                      Sil
                    </button>
                  </div>
                ))
              ) : (
                <div className="opacity-60">İtiraz/bildirim yok.</div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Baş Admin */}
      {subTab === 'head' && isHead && (
        <div className="gp2-card p-5 space-y-5">
          {!headCfg ? (
            <div className="text-xs opacity-60">Yükleniyor...</div>
          ) : (
            <>
              <div className="border-b border-white/10 pb-4 space-y-2">
                <div className="text-xs font-bold gp2-accent-text">
                  ⏳ ONAY BEKLEYEN YÖNETİCİLER ({Object.values(headCfg.pending || {}).length})
                </div>
                {Object.values(headCfg.pending || {}).length ? (
                  Object.values(headCfg.pending).map((p) => (
                    <div
                      key={p.sid}
                      className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/40 flex flex-wrap justify-between items-center gap-2 text-xs"
                    >
                      <span>
                        ⏳ <strong>{p.name}</strong> {p.nick ? `(@${p.nick})` : ''} · {p.dev} ·{' '}
                        {p.time}
                      </span>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => headAction({ action: 'approve', sid: p.sid }, `${p.name} onaylandı!`)}
                          className="px-2.5 py-1 rounded bg-emerald-600 text-white font-bold cursor-pointer"
                        >
                          ✔ Onayla
                        </button>
                        <button
                          type="button"
                          onClick={() => headAction({ action: 'reject', sid: p.sid, kick: false }, 'Reddedildi!')}
                          className="px-2.5 py-1 rounded bg-red-600/30 font-bold cursor-pointer"
                        >
                          ✖ Reddet
                        </button>
                        <button
                          type="button"
                          onClick={() => headAction({ action: 'reject', sid: p.sid, kick: true }, 'Reddedildi ve kovuldu!')}
                          className="px-2 py-1 rounded bg-red-600 text-white font-bold cursor-pointer"
                        >
                          🚫 Kov
                        </button>
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="text-xs opacity-60">Onay bekleyen yönetici yok.</p>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 border-b border-white/10 pb-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold gp2-accent-text">👑 Yeni Baş Admin Şifresi</label>
                  <div className="flex gap-2">
                    <input
                      type="password"
                      value={newHeadPass}
                      onChange={(e) => setNewHeadPass(e.target.value)}
                      placeholder="Değiştirmek için yaz..."
                      className="gp2-inp text-xs flex-1"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        if (newHeadPass.trim().length < 4) return notify('En az 4 karakter!');
                        await headAction(
                          { action: 'updatePasses', headPass: newHeadPass.trim() },
                          'Baş Admin şifresi güncellendi!'
                        );
                        setNewHeadPass('');
                      }}
                      className="gp2-btn bg-amber-500 text-black"
                    >
                      Kaydet
                    </button>
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold opacity-85">🛡️ Genel Yönetici Şifresi</label>
                  <div className="flex gap-2">
                    <input
                      type="password"
                      value={newAdmPass}
                      onChange={(e) => setNewAdmPass(e.target.value)}
                      placeholder={headCfg.hasSubPass ? 'Değiştirmek için yaz / Boş=Kapat' : 'Şifre belirle...'}
                      className="gp2-inp text-xs flex-1"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        await headAction(
                          { action: 'updatePasses', admPass: newAdmPass.trim() },
                          'Genel yönetici şifresi güncellendi!'
                        );
                        setNewAdmPass('');
                      }}
                      className="gp2-btn bg-emerald-600 text-white"
                    >
                      Kaydet
                    </button>
                  </div>
                </div>
              </div>

              <div className="border-b border-white/10 pb-4">
                <div className="text-xs font-bold gp2-accent-text mb-2">
                  ⚙️ YÖNETİCİLERE SINIRLAMA VER
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                  {Object.entries(ALL_PERMS).map(([k, lbl]) => (
                    <label
                      key={k}
                      className="flex items-center gap-2 p-2 rounded-lg bg-white/5 gp2-surface-soft cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={headCfg.perms?.[k] !== false}
                        onChange={(e) =>
                          headAction(
                            { action: 'togglePerm', key: k, value: e.target.checked },
                            'Yetki güncellendi!'
                          )
                        }
                      />
                      <span>{lbl}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="border-b border-white/10 pb-4 space-y-2">
                <div className="text-xs font-bold text-emerald-300">
                  🛡️ AKTİF & ÖZEL YÖNETİCİLER ({Object.values(headCfg.active || {}).length} Aktif)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    value={subAdmName}
                    onChange={(e) => setSubAdmName(e.target.value)}
                    placeholder="Özel Ad"
                    className="gp2-inp text-xs"
                  />
                  <input
                    type="password"
                    value={subAdmPass}
                    onChange={(e) => setSubAdmPass(e.target.value)}
                    placeholder="Özel Şifre"
                    className="gp2-inp text-xs"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      if (!subAdmName.trim() || !subAdmPass.trim()) return notify('Ad ve şifre gir!');
                      await headAction(
                        { action: 'addSub', name: subAdmName.trim(), pass: subAdmPass.trim() },
                        `${subAdmName.trim()} eklendi!`
                      );
                      setSubAdmName('');
                      setSubAdmPass('');
                    }}
                    className="gp2-btn bg-emerald-600 text-white"
                  >
                    + Ekle
                  </button>
                </div>

                <div className="space-y-1.5">
                  {Object.values(headCfg.active || {}).length ? (
                    Object.values(headCfg.active).map((a) => (
                      <div
                        key={a.sid}
                        className="p-2.5 rounded-xl bg-white/5 gp2-surface-soft flex justify-between items-center text-xs"
                      >
                        <span>
                          🟢 <strong>{a.name}</strong> · {a.dev} · {a.time}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            headAction({ action: 'kickActive', sid: a.sid }, `${a.name} kovuldu!`)
                          }
                          className="px-2.5 py-1 rounded bg-red-600 text-white font-bold cursor-pointer"
                        >
                          🚫 Kov
                        </button>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs opacity-60">Aktif yönetici yok.</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  {headCfg.admins.map((a) => (
                    <div
                      key={a.id}
                      className="p-2 rounded-xl bg-white/[0.03] flex justify-between items-center text-xs"
                    >
                      <span>
                        🔑 <strong>{a.name}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          headAction({ action: 'removeSub', id: a.id }, 'Silindi ve kovuldu!')
                        }
                        className="px-2 py-1 rounded bg-red-600/30 text-red-300 font-bold cursor-pointer"
                      >
                        Sil
                      </button>
                    </div>
                  ))}
                </div>

                {headCfg.kicked.length > 0 && (
                  <div className="pt-1">
                    {headCfg.kicked.map((k, i) => (
                      <span
                        key={`${k.sid || i}`}
                        className="inline-flex items-center gap-1.5 px-2 py-1 rounded bg-red-600/20 text-xs mr-1.5 mb-1"
                      >
                        🚫 {k.name || 'Yönetici'}
                        <button
                          type="button"
                          onClick={() => headAction({ action: 'forgive', index: i }, 'Affedildi!')}
                          className="text-emerald-300 font-bold cursor-pointer"
                        >
                          Affet
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-xs font-bold gp2-accent-text">📜 GİRİŞ LOGLARI</span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={loadLogs}
                      className="px-2.5 py-1 rounded bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                    >
                      Yenile
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!confirmClearLogs) {
                          setConfirmClearLogs(true);
                          setTimeout(() => setConfirmClearLogs(false), 3000);
                          return;
                        }
                        setConfirmClearLogs(false);
                        await fetch('/api/admin/logs', {
                          method: 'DELETE',
                          headers: { Authorization: `Bearer ${session.token}` },
                        });
                        loadLogs();
                        notify('Temizlendi!');
                      }}
                      className="px-2.5 py-1 rounded bg-red-600/25 text-xs font-bold text-red-300 cursor-pointer"
                    >
                      {confirmClearLogs ? 'Emin misin?' : 'Temizle'}
                    </button>
                  </div>
                </div>
                <div className="max-h-44 overflow-y-auto space-y-1.5 text-xs">
                  {logs.length ? (
                    logs.map((x, i) => (
                      <div
                        key={i}
                        className="p-2.5 rounded-xl bg-white/5 gp2-surface-soft flex flex-wrap justify-between gap-2"
                      >
                        <div>
                          <strong>{x.status}</strong> · {x.nick}
                        </div>
                        <div className="opacity-65">
                          {x.dev} · {x.time}
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="opacity-60">Henüz kayıt yok.</div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
