import { FormEvent, useMemo, useState } from 'react';
import { ASSETS } from '../constants';
import { downloadMVPPNG, downloadResultPNG, downloadSlotPNG, downloadStoryPNG } from '../exporters';
import { EventFilter, Gp2Event, Gp2State, RaffleItem, SponsorItem } from '../types';
import { fixUrl, fmtCD, getSlotIgInfo, isLocked30 } from '../utils';

interface ScrimsViewProps {
  state: Gp2State;
  tick: number;
  isAdmin: boolean;
  filter: EventFilter;
  onFilterChange: (f: EventFilter) => void;
  slotEventId: string;
  resultEventId: string;
  onSlotEventChange: (id: string) => void;
  onResultEventChange: (id: string) => void;
  votes: Record<string, Record<string, number>>;
  sponsors: SponsorItem[];
  raffles: RaffleItem[];
  notify: (m: string) => void;
  onSwitchTab: (tab: 'kurallar' | 'yonetici') => void;
  onOpenChat: () => void;
  onOpenCalc: () => void;
  onShareSite: () => void;
  onOpenDropzone: (evId?: string) => void;
  onOpenReport: () => void;
  onOpenInstall: () => void;
  onOpenSlotPicker: (evId: string) => void;
  onClaimSlot: (evId: string, slot: number) => void;
  onOpenRoomPass: (evId: string) => void;
  onOpenSS: (evId: string) => void;
  onOpenVS: () => void;
  onQuickAdminSlot: (evId: string) => void;
  onQuickAdminEventTab: () => void;
  onAdminCancelEvent: (evId: string) => void;
  onAdminDeleteEvent: (evId: string) => void;
  onDeleteMvp: (idx: number) => void;
  onCastVote: (evId: string, team: string) => void;
  onJoinRaffle: (raffleKey: string, nick: string, ig: string) => Promise<void>;
}

export function ScrimsView({
  state,
  tick,
  isAdmin,
  filter,
  onFilterChange,
  slotEventId,
  resultEventId,
  onSlotEventChange,
  onResultEventChange,
  votes,
  sponsors,
  raffles,
  notify,
  onSwitchTab,
  onOpenChat,
  onOpenCalc,
  onShareSite,
  onOpenDropzone,
  onOpenReport,
  onOpenInstall,
  onOpenSlotPicker,
  onClaimSlot,
  onOpenRoomPass,
  onOpenSS,
  onOpenVS,
  onQuickAdminSlot,
  onQuickAdminEventTab,
  onAdminCancelEvent,
  onAdminDeleteEvent,
  onDeleteMvp,
  onCastVote,
  onJoinRaffle,
}: ScrimsViewProps) {
  const [slotSearch, setSlotSearch] = useState('');
  const [confirmDelId, setConfirmDelId] = useState<string | null>(null);
  const [rafInputs, setRafInputs] = useState<Record<string, { nick: string; ig: string }>>({});

  // keep tick referenced so countdowns re-render smoothly every second
  void tick;

  const activeEventsCount = state.events.filter((e) => e.status === 'open').length;
  const filteredEvents = state.events.filter((e) => (filter === 'all' ? true : e.type === filter));

  const slotEvent: Gp2Event | undefined =
    state.events.find((e) => e.id === slotEventId) || state.events[0];
  const resultEvent: Gp2Event | undefined =
    state.events.find((e) => e.id === resultEventId) ||
    state.events.find((e) => e.results.length > 0) ||
    state.events[0];

  const igUrl = fixUrl(state.settings.instagramLink, true);
  const wpUrl = fixUrl(state.settings.whatsappGroup);
  const liveUrl = fixUrl(state.settings.liveLink);

  const sortedResults = useMemo(() => {
    if (!resultEvent?.results?.length) return [];
    return [...resultEvent.results]
      .map((r) => ({ ...r, total: r.kills + r.placement }))
      .sort((a, b) => b.total - a.total || b.wwcd - a.wwcd);
  }, [resultEvent]);

  const seasonTop10 = useMemo(() => {
    const map: Record<string, { team: string; m: number; w: number; k: number; p: number }> = {};
    state.events.forEach((ev) => {
      (ev.results || []).forEach((r) => {
        if (!map[r.team]) map[r.team] = { team: r.team, m: 0, w: 0, k: 0, p: 0 };
        map[r.team].m += r.matches || 0;
        map[r.team].w += r.wwcd || 0;
        map[r.team].k += r.kills || 0;
        map[r.team].p += (r.kills || 0) + (r.placement || 0);
      });
    });
    return Object.values(map)
      .sort((a, b) => b.p - a.p || b.w - a.w)
      .slice(0, 10);
  }, [state.events]);

  const voteEvent = state.events.find((e) => e.status === 'open') || state.events[0];
  const voteTeams = voteEvent
    ? Object.values(voteEvent.slots || {})
        .filter((s) => s && !s.reserved)
        .map((s) => s.team)
    : [];
  const voteMap = (voteEvent && votes[voteEvent.id]) || {};
  const voteTotal = Object.values(voteMap).reduce((a, b) => a + (Number(b) || 0), 0);
  const myVote = voteEvent ? localStorage.getItem(`gp2_vote_${voteEvent.id}`) : null;
  const topVoteTeams = [...voteTeams]
    .map((t) => ({ t, c: Number(voteMap[t]) || 0 }))
    .sort((a, b) => b.c - a.c)
    .slice(0, 4);

  function jumpToSlots(id: string) {
    onSlotEventChange(id);
    document.getElementById('slotlar-sec')?.scrollIntoView({ behavior: 'smooth' });
  }

  function jumpToResult(id: string) {
    onResultEventChange(id);
    document.getElementById('result-sec')?.scrollIntoView({ behavior: 'smooth' });
  }

  function handleDeleteClick(evId: string) {
    if (confirmDelId !== evId) {
      setConfirmDelId(evId);
      setTimeout(() => setConfirmDelId((cur) => (cur === evId ? null : cur)), 3000);
      return;
    }
    setConfirmDelId(null);
    onAdminDeleteEvent(evId);
  }

  async function handleRaffleSubmit(e: FormEvent, key: string) {
    e.preventDefault();
    const cur = rafInputs[key] || { nick: '', ig: '' };
    if (!cur.nick.trim() || !cur.ig.trim()) return;
    await onJoinRaffle(key, cur.nick.trim(), cur.ig.trim());
    setRafInputs((prev) => ({ ...prev, [key]: { nick: '', ig: '' } }));
  }

  const slotRows: number[] = [];
  if (slotEvent) {
    const q = slotSearch.trim().toLowerCase();
    for (let i = 1; i <= slotEvent.maxTeams; i++) {
      const sl = slotEvent.slots[String(i)];
      const nm = sl ? (sl.reserved ? 'REZERVE' : sl.team) : 'BOŞ SLOT';
      if (!q || nm.toLowerCase().includes(q) || String(i).includes(q)) {
        slotRows.push(i);
      }
    }
  }

  return (
    <div>
      {/* Hero Section */}
      <section className="border-b py-10 px-4 max-w-7xl mx-auto" style={{ borderColor: 'var(--line)' }}>
        <div className="inline-block px-3 py-1 rounded-full bg-white/5 gp2-surface-soft text-xs font-bold gp2-accent-text mb-3">
          GP2 ORGANİZASYON · RESMİ ARENA
        </div>
        <h1 className="gp2-hero-title font-display font-bold text-4xl sm:text-6xl leading-tight">
          TAKIMINI HAZIRLA. ARENAYA HÜKMET.
        </h1>
        <div className="gold-line" />
        <p className="text-sm mb-5 max-w-xl" style={{ color: 'var(--muted)' }}>
          Günlük PUBG Mobile Scrim odaları, ödüllü turnuvalar, canlı slot tablosu ve Result arşivi.
        </p>

        <div className="flex flex-wrap gap-2 mb-6">
          <a href="#turnuvalar-list" className="gp2-btn gp2-btn-primary">
            Aktif Scrimler
          </a>
          <button type="button" onClick={() => onSwitchTab('kurallar')} className="gp2-btn bg-white/10 gp2-surface-soft">
            Kurallar
          </button>
          <a
            href={igUrl || '#'}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => {
              if (!igUrl) {
                e.preventDefault();
                notify('Instagram linki eklenmedi!');
              }
            }}
            className="gp2-btn bg-pink-500/15 text-pink-400 border border-pink-500/30"
          >
            Instagram
          </a>
          <a
            href={wpUrl || '#'}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => {
              if (!wpUrl) {
                e.preventDefault();
                notify('WhatsApp linki eklenmedi!');
              }
            }}
            className="gp2-btn bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
          >
            WhatsApp
          </a>
          <a
            href={liveUrl || '#'}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => {
              if (!liveUrl) {
                e.preventDefault();
                notify('Şu an aktif canlı yayın linki yok!');
              }
            }}
            className="gp2-btn bg-purple-500/15 text-purple-400 border border-purple-500/30 inline-flex items-center gap-1.5"
          >
            <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
            Canlı Yayın
          </a>
          <button
            type="button"
            onClick={onOpenChat}
            className="gp2-btn bg-blue-500/20 text-blue-300 border border-blue-500/30"
          >
            💬 Canlı Sohbet
          </button>
          <button
            type="button"
            onClick={onOpenCalc}
            className="gp2-btn bg-white/10 gp2-surface-soft"
          >
            🧮 Puan Hesapla
          </button>
          <button
            type="button"
            onClick={onShareSite}
            className="gp2-btn bg-white/10 gp2-surface-soft"
          >
            📤 Paylaş
          </button>
          <button
            type="button"
            onClick={() => onOpenDropzone()}
            className="gp2-btn bg-cyan-500/20 text-cyan-300 border border-cyan-500/30"
          >
            🗺️ Dropzone
          </button>
          <button
            type="button"
            onClick={onOpenReport}
            className="gp2-btn bg-red-600/20 text-red-300 border border-red-500/30"
          >
            🚨 İtiraz / Hile
          </button>
          <a
            href="#gp2-raffle-sec"
            className="gp2-btn bg-amber-500/20 text-amber-300 border border-amber-500/30"
          >
            🎁 Çekilişler
          </a>
          <button
            type="button"
            onClick={onOpenInstall}
            className="gp2-btn bg-amber-500 text-black inline-flex items-center gap-1"
          >
            📱 Uygulamayı İndir
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="gp2-card p-3.5">
            <div className="text-2xl font-display font-bold">{activeEventsCount}</div>
            <div className="text-xs" style={{ color: 'var(--muted)' }}>
              Aktif Etkinlik
            </div>
          </div>
          <div className="gp2-card p-3.5">
            <div className="text-2xl font-display font-bold text-amber-400">
              {state.teams.length}
            </div>
            <div className="text-xs" style={{ color: 'var(--muted)' }}>
              Kayıtlı Takım
            </div>
          </div>
          <div className="gp2-card p-3.5">
            <div className="text-2xl font-display font-bold text-red-400">25 Slot</div>
            <div className="text-xs" style={{ color: 'var(--muted)' }}>
              Kapasite
            </div>
          </div>
          <div className="gp2-card p-3.5">
            <div className="text-2xl font-display font-bold text-emerald-400">7/24</div>
            <div className="text-xs" style={{ color: 'var(--muted)' }}>
              Asistan
            </div>
          </div>
        </div>
      </section>

      {/* Schedule Strip */}
      {state.events.length > 0 && (
        <div className="max-w-7xl mx-auto px-4 pt-6">
          <div className="flex items-center gap-2 overflow-x-auto pb-2">
            <span className="text-xs font-bold text-amber-400 shrink-0">📅 PROGRAM:</span>
            {state.events.slice(0, 6).map((ev) => {
              const filled = Object.keys(ev.slots || {}).length;
              const timeStr = new Date(ev.date).toLocaleTimeString('tr-TR', {
                hour: '2-digit',
                minute: '2-digit',
              });
              const empty = ev.maxTeams - filled;
              return (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => onOpenSlotPicker(ev.id)}
                  className="shrink-0 px-3 py-2 rounded-xl gp2-card text-xs flex items-center gap-2 cursor-pointer"
                >
                  <strong>{timeStr}</strong>
                  <span className="opacity-80 truncate max-w-[120px]">{ev.title}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                      ev.status !== 'open'
                        ? 'bg-zinc-800 text-zinc-400'
                        : empty > 0
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-red-600/25 text-red-300'
                    }`}
                  >
                    {ev.status !== 'open' ? 'Bitti' : empty > 0 ? `${empty} Boş` : 'Dolu'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Events Section */}
      <section id="turnuvalar-list" className="max-w-7xl mx-auto px-4 py-10">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <h2 className="font-display font-bold text-3xl">Scrim & Turnuvalar</h2>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['all', 'Tümü'],
                ['scrim', 'Scrim'],
                ['tournament', 'Ödüllü'],
                ['completed', 'Bitenler'],
              ] as [EventFilter, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => onFilterChange(key)}
                className={`gp2-btn ${
                  filter === key ? 'gp2-btn-primary' : 'bg-white/5 gp2-surface-soft'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredEvents.map((ev) => {
            const filled = Object.keys(ev.slots || {}).length;
            const pct = Math.min(100, Math.round((filled / ev.maxTeams) * 100));
            const comp = ev.status === 'completed';
            const canc = ev.status === 'cancelled';
            const lk = ev.status === 'open' && isLocked30(ev);

            return (
              <div
                key={ev.id}
                className={`gp2-card p-5 flex flex-col justify-between ${
                  isAdmin ? '!border-amber-500/40' : ''
                }`}
              >
                <div onClick={() => onOpenSlotPicker(ev.id)} className="cursor-pointer">
                  <div className="flex justify-between mb-2">
                    {canc ? (
                      <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-red-600/25 text-red-400">
                        İptal
                      </span>
                    ) : comp ? (
                      <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-zinc-800 text-zinc-300">
                        Bitti
                      </span>
                    ) : lk ? (
                      <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-amber-500/20 text-amber-300">
                        30dk Kapandı
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-500/20 text-emerald-400">
                        Açık
                      </span>
                    )}
                    <span className="text-xs font-bold gp2-accent-text">{ev.prize}</span>
                  </div>
                  <div className="text-[11px] gp2-accent-text font-semibold">{ev.map}</div>
                  <h3 className="font-display font-bold text-2xl mb-2">{ev.title}</h3>
                  <div className="text-xs mb-3" style={{ color: 'var(--muted)' }}>
                    Süre:{' '}
                    <strong className="gp2-accent-text">
                      {canc ? 'İptal' : fmtCD(ev.date)}
                    </strong>{' '}
                    · {filled}/{ev.maxTeams}
                  </div>
                  <div className="w-full h-1.5 bg-zinc-800 rounded-full mb-4 overflow-hidden">
                    <div
                      className="h-full"
                      style={{
                        width: `${pct}%`,
                        background: 'linear-gradient(90deg,var(--gold),var(--gold2))',
                      }}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => jumpToSlots(ev.id)}
                      className="gp2-btn !px-2 bg-white/5 gp2-surface-soft"
                    >
                      Slot Listesi
                    </button>
                    {canc ? (
                      <span className="gp2-btn !px-2 bg-zinc-800 text-zinc-500 text-center">
                        İptal
                      </span>
                    ) : comp ? (
                      <button
                        type="button"
                        onClick={() => jumpToResult(ev.id)}
                        className="gp2-btn !px-2 bg-amber-500 text-black"
                      >
                        Result
                      </button>
                    ) : lk && !isAdmin ? (
                      <span className="gp2-btn !px-2 bg-zinc-800 text-zinc-400 text-center">
                        Kapandı
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onOpenSlotPicker(ev.id)}
                        className="gp2-btn !px-2 gp2-btn-primary"
                      >
                        Slot Al
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onOpenRoomPass(ev.id)}
                      className="gp2-btn !px-2 bg-amber-500/20 text-amber-300 border border-amber-500/30"
                    >
                      🔑 Pass
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenSS(ev.id)}
                      className="gp2-btn !px-2 bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                    >
                      📸 SS At
                    </button>
                  </div>

                  {isAdmin && (
                    <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-white/10">
                      <button
                        type="button"
                        onClick={onQuickAdminEventTab}
                        className="py-1 rounded bg-amber-500/20 text-amber-300 text-[11px] font-bold cursor-pointer"
                      >
                        👑 Oda
                      </button>
                      <button
                        type="button"
                        onClick={() => onAdminCancelEvent(ev.id)}
                        className="py-1 rounded bg-orange-500/20 text-orange-300 text-[11px] font-bold cursor-pointer"
                      >
                        {ev.status === 'cancelled' ? 'Aç' : 'İptal'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteClick(ev.id)}
                        className="py-1 rounded bg-red-600/25 text-red-300 text-[11px] font-bold cursor-pointer"
                      >
                        {confirmDelId === ev.id ? 'Emin misin?' : 'Sil'}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
          {filteredEvents.length === 0 && (
            <div className="col-span-full text-center text-xs opacity-60 py-8">
              Bu filtrede etkinlik bulunamadı.
            </div>
          )}
        </div>

        {/* Fan Vote Box */}
        {voteEvent && voteTeams.length >= 2 && (
          <div className="mt-8 gp2-card p-5 space-y-3 border-amber-500/30">
            <div className="flex flex-wrap justify-between items-center gap-2">
              <div>
                <div className="text-[11px] font-bold gp2-accent-text">
                  🔥 TARAFTAR TAHMİNİ ({voteTotal} Oy)
                </div>
                <h3 className="font-display font-bold text-xl">
                  Bugün Kim Şampiyon Olur? · {voteEvent.title}
                </h3>
              </div>
              {myVote && (
                <span className="text-xs text-emerald-400 font-bold">✔ Oyun: {myVote}</span>
              )}
            </div>

            {!myVote && (
              <div className="flex flex-wrap gap-1.5">
                {voteTeams.slice(0, 12).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => onCastVote(voteEvent.id, t)}
                    className="px-2.5 py-1 rounded-lg bg-white/5 gp2-surface-soft hover:bg-amber-500 hover:text-black text-xs font-bold transition cursor-pointer"
                  >
                    {t}
                  </button>
                ))}
              </div>
            )}

            <div className="space-y-1.5">
              {topVoteTeams.map((x) => {
                const p = voteTotal ? Math.round((x.c / voteTotal) * 100) : 0;
                return (
                  <div key={x.t} className="text-xs">
                    <div className="flex justify-between mb-0.5">
                      <strong>{x.t}</strong>
                      <span className="gp2-accent-text">
                        %{p} ({x.c})
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-zinc-800 rounded-full overflow-hidden">
                      <div className="h-full bg-amber-500" style={{ width: `${p}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Slot List Section */}
      <section id="slotlar-sec" className="border-y py-10 px-4" style={{ borderColor: 'var(--line)' }}>
        <div className="max-w-7xl mx-auto">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <h2 className="font-display font-bold text-3xl">Slot Listesi</h2>
            <div className="flex flex-wrap gap-2">
              <select
                value={slotEvent?.id || ''}
                onChange={(e) => onSlotEventChange(e.target.value)}
                className="gp2-inp !w-auto"
              >
                {state.events.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.title}
                  </option>
                ))}
              </select>
              <input
                value={slotSearch}
                onChange={(e) => setSlotSearch(e.target.value)}
                placeholder="Takım ara..."
                className="gp2-inp !w-36"
              />
              <button
                type="button"
                onClick={() => slotEvent && downloadSlotPNG(slotEvent, notify)}
                className="gp2-btn gp2-btn-primary"
              >
                Slot PNG
              </button>
              <button
                type="button"
                onClick={() => slotEvent && downloadStoryPNG('scrim', slotEvent, notify)}
                className="gp2-btn bg-pink-600 text-white"
              >
                📱 Story PNG
              </button>
            </div>
          </div>

          {!slotEvent ? (
            <div className="text-center py-6 text-xs opacity-60">Aktif scrim yok.</div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {slotRows.map((i) => {
                const sl = slotEvent.slots[String(i)];
                const nm = sl ? (sl.reserved ? '🔒 REZERVE' : sl.team) : 'BOŞ SLOT';
                const ig = isAdmin ? getSlotIgInfo(sl, state.teams) : null;
                return (
                  <div
                    key={i}
                    className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border ${
                      sl?.reserved
                        ? 'bg-amber-500/10 border-amber-500/35'
                        : sl
                        ? 'gp2-card'
                        : 'border-dashed border-white/15'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-7 h-7 rounded font-display font-bold flex items-center justify-center text-xs shrink-0 ${
                          sl?.reserved
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-red-600/20 text-red-400'
                        }`}
                      >
                        #{i}
                      </span>
                      <div className="min-w-0">
                        <span
                          className={`block text-xs font-bold truncate ${
                            sl?.reserved ? 'text-amber-300' : sl ? '' : 'opacity-45'
                          }`}
                        >
                          {nm}
                        </span>
                        {ig && (
                          <a
                            href={ig.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="block text-[10px] text-pink-400 hover:underline truncate"
                          >
                            {ig.label}
                          </a>
                        )}
                      </div>
                    </div>
                    {isAdmin ? (
                      <button
                        type="button"
                        onClick={() => onQuickAdminSlot(slotEvent.id)}
                        className="text-[11px] gp2-accent-text font-bold shrink-0 cursor-pointer"
                      >
                        Düzenle
                      </button>
                    ) : !sl ? (
                      <button
                        type="button"
                        onClick={() => onClaimSlot(slotEvent.id, i)}
                        className="text-[11px] text-red-400 font-bold shrink-0 cursor-pointer"
                      >
                        Al
                      </button>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Result & Leaderboard Section */}
      <section id="result-sec" className="max-w-7xl mx-auto px-4 py-10">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <h2 className="font-display font-bold text-3xl">Result & Puan Tablosu</h2>
          <div className="flex flex-wrap gap-2">
            <select
              value={resultEvent?.id || ''}
              onChange={(e) => onResultEventChange(e.target.value)}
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
              onClick={() => resultEvent && downloadResultPNG(resultEvent, notify)}
              className="gp2-btn bg-amber-500 text-black"
            >
              Result PNG
            </button>
            <button
              type="button"
              onClick={() => resultEvent && downloadStoryPNG('result', resultEvent, notify)}
              className="gp2-btn bg-pink-600 text-white"
            >
              📱 Result Story
            </button>
            <button
              type="button"
              onClick={onOpenVS}
              className="gp2-btn bg-cyan-500/20 text-cyan-300 border border-cyan-500/30"
            >
              ⚔️ Takım Kıyasla
            </button>
          </div>
        </div>

        {sortedResults.length > 0 && (
          <div className="gp2-card p-4 border-amber-500/40 bg-amber-500/10 flex justify-between items-center mb-4">
            <div>
              <div className="text-[11px] gp2-accent-text font-bold">🏆 ŞAMPİYON</div>
              <div className="font-display font-bold text-2xl">{sortedResults[0].team}</div>
            </div>
            <div className="font-display font-bold text-2xl text-red-400">
              {sortedResults[0].total} P
            </div>
          </div>
        )}

        <div className="gp2-card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr
                className="border-b text-[11px] uppercase"
                style={{ borderColor: 'var(--line)', color: 'var(--muted)' }}
              >
                <th className="p-3">#</th>
                <th className="p-3">Takım</th>
                <th className="p-3 text-center">Maç</th>
                <th className="p-3 text-center">WWCD</th>
                <th className="p-3 text-center">Kill</th>
                <th className="p-3 text-center">Sıra P.</th>
                <th className="p-3 text-right">Toplam</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {sortedResults.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-6 text-center opacity-60">
                    Henüz Result yok.
                  </td>
                </tr>
              ) : (
                sortedResults.map((r, i) => (
                  <tr key={`${r.team}-${i}`}>
                    <td className={`p-3 font-bold ${i === 0 ? 'text-amber-400' : 'opacity-65'}`}>
                      #{i + 1}
                    </td>
                    <td className="p-3 font-bold">{r.team}</td>
                    <td className="p-3 text-center">{r.matches}</td>
                    <td className="p-3 text-center text-amber-400">{r.wwcd}</td>
                    <td className="p-3 text-center">{r.kills}</td>
                    <td className="p-3 text-center">{r.placement}</td>
                    <td className="p-3 text-right font-bold">{r.total}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* MVP Banners */}
        {state.mvps.length > 0 && (
          <div className="mt-6 space-y-3">
            {state.mvps.map((m, i) => (
              <div
                key={`${m.name}-${i}`}
                className="gp2-card p-5 border-amber-500/40 bg-gradient-to-r from-amber-500/15 to-transparent flex flex-wrap items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3">
                  <img
                    src={m.photo || ASSETS.logo}
                    alt={m.name}
                    className="w-14 h-14 rounded-xl object-cover border border-amber-400/50"
                  />
                  <div>
                    <div className="text-[11px] font-bold gp2-accent-text">
                      👑 {m.saat || 'SCRİM'} MVP OYUNCUSU
                    </div>
                    <div className="font-display font-bold text-2xl">
                      {m.name}{' '}
                      <span className="text-sm opacity-65">{m.team || ''}</span>
                    </div>
                    <div className="text-xs opacity-85">
                      K/D: <strong>{m.kd || '-'}</strong> · Kills: <strong>{m.kills || '-'}</strong> ·
                      ADR: <strong>{m.adr || '-'}</strong> · Rating:{' '}
                      <strong className="gp2-accent-text">{m.rating || '-'}</strong>
                    </div>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => downloadMVPPNG(m, notify)}
                    className="gp2-btn bg-amber-500 text-black"
                  >
                    MVP PNG
                  </button>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => onDeleteMvp(i)}
                      className="gp2-btn bg-red-600/30 text-red-300"
                    >
                      Sil
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Season Top 10 Board */}
        {seasonTop10.length > 0 && (
          <div className="mt-8 gp2-card p-5 space-y-3">
            <div className="flex justify-between items-center">
              <h3 className="font-display font-bold text-2xl gp2-accent-text">
                🏆 Genel Sezon Sıralaması (Top 10)
              </h3>
              <span className="text-xs opacity-65">Tüm Maçlar</span>
            </div>
            <div className="space-y-1.5 text-xs">
              {seasonTop10.map((r, i) => (
                <div
                  key={r.team}
                  className="p-2.5 rounded-xl bg-white/5 gp2-surface-soft flex flex-wrap justify-between items-center gap-2"
                >
                  <span>
                    <strong className={`${i < 3 ? 'text-amber-400' : 'opacity-60'} mr-2`}>
                      #{i + 1}
                    </strong>
                    <strong>{r.team}</strong>
                  </span>
                  <span className="opacity-85">
                    {r.m} Maç · {r.w} WWCD · {r.k} Kill ·{' '}
                    <strong className="gp2-accent-text">{r.p} P</strong>
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* VIP & Sponsors */}
      {sponsors.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 pb-10">
          <div className="gp2-card p-5 space-y-3">
            <h3 className="font-display font-bold text-2xl gp2-accent-text">
              🤝 GP2 Yönetim & VIP Partnerler
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {sponsors.map((s) => (
                <div
                  key={s.key}
                  className="p-3 rounded-xl bg-white/5 gp2-surface-soft border border-white/10"
                >
                  <div className="font-bold text-sm">{s.name}</div>
                  <div className="text-[11px] gp2-accent-text">{s.role || 'VIP'}</div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Raffles Section */}
      {raffles.length > 0 && (
        <section id="gp2-raffle-sec" className="max-w-7xl mx-auto px-4 pb-12">
          <div className="space-y-4">
            <h2 className="font-display font-bold text-3xl gp2-accent-text">🎁 GP2 Çekilişler</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {raffles.map((r) => {
                const ents = Object.values(r.entries || {});
                const wins = r.winners || [];
                const resv = r.reserves || [];
                const joined = localStorage.getItem(`gp2_raf_${r.key}`);
                const inp = rafInputs[r.key] || { nick: '', ig: '' };
                return (
                  <div key={r.key} className="gp2-card p-5 border-amber-500/35 space-y-3">
                    <div className="flex justify-between items-start gap-2">
                      <div>
                        <div className="text-[11px] font-bold gp2-accent-text">
                          {r.cnt || 1} ASIL · {r.resCnt || 0} YEDEK · {ents.length} KATILIMCI
                        </div>
                        <h3 className="font-display font-bold text-2xl">{r.title}</h3>
                        <div className="text-xs opacity-70">{r.note || ''}</div>
                      </div>
                      <span
                        className={`px-2 py-1 rounded text-[11px] font-bold ${
                          wins.length
                            ? 'bg-zinc-800 text-zinc-300'
                            : 'bg-emerald-500/20 text-emerald-300'
                        }`}
                      >
                        {wins.length ? 'Çekildi' : 'Aktif'}
                      </span>
                    </div>

                    {wins.length > 0 ? (
                      <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/40 text-xs space-y-1">
                        <div className="font-bold text-amber-300">🏆 ASIL KAZANANLAR:</div>
                        {wins.map((w, i) => (
                          <div key={`w-${i}`}>
                            {i + 1}. <strong>{w.nick}</strong> ({w.ig})
                          </div>
                        ))}
                        {resv.length > 0 && (
                          <>
                            <div className="font-bold text-cyan-300 pt-1.5">
                              🥈 YEDEK KAZANANLAR:
                            </div>
                            {resv.map((w, i) => (
                              <div key={`r-${i}`}>
                                Yedek {i + 1}. <strong>{w.nick}</strong> ({w.ig})
                              </div>
                            ))}
                          </>
                        )}
                      </div>
                    ) : joined ? (
                      <div className="p-3 rounded-xl bg-emerald-500/15 text-xs text-emerald-300 font-bold">
                        ✔ Katıldın: {joined}
                      </div>
                    ) : (
                      <form
                        onSubmit={(e) => handleRaffleSubmit(e, r.key)}
                        className="flex flex-wrap gap-2"
                      >
                        <input
                          required
                          value={inp.nick}
                          onChange={(e) =>
                            setRafInputs((p) => ({
                              ...p,
                              [r.key]: { ...inp, nick: e.target.value },
                            }))
                          }
                          placeholder="Nick / Takım *"
                          className="gp2-inp !w-32 flex-1 text-xs"
                        />
                        <input
                          required
                          value={inp.ig}
                          onChange={(e) =>
                            setRafInputs((p) => ({
                              ...p,
                              [r.key]: { ...inp, ig: e.target.value },
                            }))
                          }
                          placeholder="Instagram (@...) *"
                          className="gp2-inp !w-32 flex-1 text-xs"
                        />
                        <button type="submit" className="gp2-btn bg-amber-500 text-black">
                          🎟️ Katıl
                        </button>
                      </form>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
