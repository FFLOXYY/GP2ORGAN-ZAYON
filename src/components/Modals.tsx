import { FormEvent, useEffect, useState } from 'react';
import { ASSETS, DROP_MAPS, FIREBASE, PLACEMENT_POINTS } from '../constants';
import { downloadAssetPNG } from '../exporters';
import { Gp2Event, Gp2State, RaffleWinner, SSItem } from '../types';
import {
  banLeft,
  boomConfetti,
  compressImage,
  findBannedTeam,
  findMySlot,
  FOUNDER_ERROR_MSG,
  getDevId,
  getImgHash,
  getMyIg,
  getSlotIgInfo,
  hasLordKurucuPair,
  isLocked30,
  normIg,
  playGP2Sound,
} from '../utils';

interface ModalShellProps {
  title?: string;
  subtitle?: string;
  onClose: () => void;
  maxWidth?: string;
  borderClass?: string;
  children: React.ReactNode;
}

export function ModalShell({
  title,
  subtitle,
  onClose,
  maxWidth = 'max-w-md',
  borderClass = '',
  children,
}: ModalShellProps) {
  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center bg-black/85 p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className={`gp2-card ${maxWidth} w-full max-h-[88vh] overflow-y-auto p-5 relative ${borderClass}`}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute top-3 right-4 opacity-70 hover:opacity-100 text-2xl leading-none cursor-pointer"
          aria-label="Kapat"
        >
          &times;
        </button>
        {subtitle && (
          <div className="text-xs font-bold gp2-accent-text mb-1 pr-6">{subtitle}</div>
        )}
        {title && <h3 className="font-display font-bold text-2xl mb-3 pr-6">{title}</h3>}
        {children}
      </div>
    </div>
  );
}

export function SlotPickerModal({
  ev,
  state,
  isAdmin,
  onClose,
  onClaim,
}: {
  ev: Gp2Event;
  state: Gp2State;
  isAdmin: boolean;
  onClose: () => void;
  onClaim: (evId: string, slot: number) => void;
}) {
  const mine = findMySlot(ev, state.teams);
  const filled = Object.keys(ev.slots || {}).length;
  const lk30 = ev.status === 'open' && isLocked30(ev);

  return (
    <ModalShell
      onClose={onClose}
      maxWidth="max-w-2xl"
      subtitle={`${ev.map} · ${filled}/${ev.maxTeams}`}
      title={ev.title}
    >
      <p className="text-xs opacity-75 mb-3">
        {lk30 ? (
          '⏳ Maça 30 dk kaldığı için slot alımı kapandı!'
        ) : mine ? (
          <span className="text-amber-300 font-bold">✔ Slotun: #{mine[0]}</span>
        ) : (
          'Boş slota tıklayıp Instagram adresinle slotu al.'
        )}
      </p>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        {Array.from({ length: ev.maxTeams }, (_, idx) => idx + 1).map((i) => {
          const s = ev.slots[String(i)];
          if (s?.reserved) {
            return (
              <div
                key={i}
                className="p-2 rounded-xl bg-amber-500/10 border border-amber-500/35 text-xs flex justify-between"
              >
                <strong>#{i} REZERVE</strong>
                <span>🔒</span>
              </div>
            );
          }
          if (s) {
            const ig = isAdmin ? getSlotIgInfo(s, state.teams) : null;
            return (
              <div
                key={i}
                className="p-2 rounded-xl bg-white/5 gp2-surface-soft border border-white/10 text-xs flex justify-between items-center gap-2"
              >
                <div className="min-w-0">
                  <span className="block truncate">
                    <strong className="text-red-400">#{i}</strong> {s.team}
                  </span>
                  {ig && (
                    <a
                      href={ig.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block text-[10px] text-pink-400 hover:underline truncate"
                    >
                      {ig.label}
                    </a>
                  )}
                </div>
                <span className="text-[10px] opacity-60 shrink-0">DOLU</span>
              </div>
            );
          }
          if (lk30 && !isAdmin) {
            return (
              <div
                key={i}
                className="p-2 rounded-xl bg-white/5 opacity-50 text-xs flex justify-between"
              >
                <span>#{i} KAPALI</span>
                <span>⏳</span>
              </div>
            );
          }
          return (
            <button
              key={i}
              type="button"
              onClick={() => onClaim(ev.id, i)}
              className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/35 text-xs flex justify-between items-center cursor-pointer hover:bg-emerald-500/20"
            >
              <span className="font-bold text-emerald-400">#{i} BOŞ</span>
              <span className="text-[10px] font-bold bg-red-600 text-white px-1.5 py-0.5 rounded">
                AL
              </span>
            </button>
          );
        })}
      </div>
    </ModalShell>
  );
}

export function ApplyModal({
  state,
  isAdmin,
  initialEvId,
  initialSlot,
  onClose,
  onOpenSlotPicker,
  updateRemote,
  notify,
}: {
  state: Gp2State;
  isAdmin: boolean;
  initialEvId?: string;
  initialSlot?: number;
  onClose: () => void;
  onOpenSlotPicker: (evId: string) => void;
  updateRemote: (fn: (st: Gp2State) => boolean | void) => Promise<boolean>;
  notify: (m: string) => void;
}) {
  const myTeam = state.teams.find(
    (t) =>
      t.deviceId === getDevId() || (getMyIg() && normIg(t.captain) === getMyIg())
  );
  const [evId, setEvId] = useState(initialEvId || state.events[0]?.id || '');
  const [team, setTeam] = useState(myTeam?.name || '');
  const [tag, setTag] = useState(myTeam?.tag || '');
  const [contact, setContact] = useState(
    myTeam?.captain || (getMyIg() ? `@${getMyIg()}` : '')
  );
  const [slot, setSlot] = useState(initialSlot ? String(initialSlot) : '');

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const slotNum = parseInt(slot, 10);
    if (Number.isNaN(slotNum) || slotNum < 1 || slotNum > 25) {
      onClose();
      if (evId) onOpenSlotPicker(evId);
      notify('1-25 arası boş slot seç!');
      return;
    }
    const teamU = team.trim().toUpperCase();
    const tagU = tag.trim().toUpperCase();
    const igC = normIg(contact);
    if (!igC) {
      notify('Instagram hesabını yaz!');
      return;
    }
    if (teamU.includes('REZERVE') && !isAdmin) {
      notify('Bu isim kullanılamaz!');
      return;
    }
    const ok = await updateRemote((st) => {
      const ev = st.events.find((x) => x.id === evId);
      if (!ev) return false;
      if (!isAdmin && isLocked30(ev)) {
        notify('30 dk kaldığı için kapandı!');
        return false;
      }
      if (!isAdmin) {
        const b = findBannedTeam(st.teams, teamU, tagU, igC);
        if (b) {
          notify(`🚫 ${b.name} banlı! (${banLeft(b)})`);
          return false;
        }
      }
      if (ev.slots[String(slotNum)]?.reserved) {
        notify('REZERVE slot!');
        return false;
      }
      if (ev.slots[String(slotNum)]) {
        notify('Bu slot az önce alındı!');
        return false;
      }
      if (!isAdmin) {
        const m = findMySlot(ev, st.teams);
        if (m) {
          notify(`Zaten #${m[0]} slotunu aldın!`);
          return false;
        }
        if (
          Object.values(ev.slots || {}).some(
            (s) => s && (s.team === teamU || normIg(s.contact) === igC)
          )
        ) {
          notify('Bu takım veya Instagram zaten slot almış!');
          return false;
        }
      }
      ev.slots[String(slotNum)] = {
        team: teamU,
        tag: tagU,
        contact: `@${igC}`,
        deviceId: isAdmin ? '' : getDevId(),
      };
      if (!isAdmin) {
        localStorage.setItem(`gp2_lock_${ev.id}`, String(slotNum));
        localStorage.setItem('gp2_my_ig', igC);
      }
      return true;
    });

    if (ok) {
      onClose();
      notify(`Slot #${slotNum} alındı! 🔑 Pass açıldı.`);
    }
  }

  function handleWhatsApp() {
    const ev = state.events.find((x) => x.id === evId);
    const text = `*GP2 BAŞVURU*\n${ev?.title || '-'}\nTakım: ${team} [${tag}]\nIG: ${contact}\nSlot: #${slot || 'Oto'}`;
    const num = state.settings.whatsappNumber.replace(/\D/g, '');
    const waUrl = `https://wa.me/${num}?text=${encodeURIComponent(text)}`;
    navigator.clipboard?.writeText(text).then(
      () => notify('WhatsApp başvuru mesajı kopyalandı!'),
      () => notify('Mesaj hazırlandı.')
    );
    const a = document.createElement('a');
    a.href = waUrl;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.click();
  }

  return (
    <ModalShell title="Slot Alımı" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-2.5">
        <select value={evId} onChange={(e) => setEvId(e.target.value)} className="gp2-inp">
          {state.events.map((e) => (
            <option key={e.id} value={e.id}>
              {e.title}
            </option>
          ))}
        </select>
        <div className="grid grid-cols-3 gap-2">
          <input
            value={team}
            onChange={(e) => setTeam(e.target.value)}
            required
            placeholder="Takım Adı *"
            className="col-span-2 gp2-inp"
          />
          <input
            value={tag}
            onChange={(e) => setTag(e.target.value)}
            required
            maxLength={5}
            placeholder="Tag *"
            className="gp2-inp uppercase"
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <input
            value={contact}
            onChange={(e) => setContact(e.target.value)}
            required
            placeholder="Instagram (@hesap) *"
            className="gp2-inp"
          />
          <input
            value={slot}
            onChange={(e) => setSlot(e.target.value)}
            type="number"
            min={1}
            max={25}
            placeholder="Slot (1-25)"
            className="gp2-inp"
          />
        </div>
        <div className="grid grid-cols-2 gap-2 pt-1">
          <button type="submit" className="gp2-btn gp2-btn-primary py-2.5">
            Slotu Al
          </button>
          <button
            type="button"
            onClick={handleWhatsApp}
            className="gp2-btn bg-emerald-600 text-white py-2.5"
          >
            WhatsApp&apos;a At
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

export function RoomPassModal({
  ev,
  state,
  isAdmin,
  onClose,
  onVerified,
}: {
  ev: Gp2Event;
  state: Gp2State;
  isAdmin: boolean;
  onClose: () => void;
  onVerified: () => void;
}) {
  const [ig, setIg] = useState('');
  const ok = isAdmin || Boolean(findMySlot(ev, state.teams));

  function handleVerify(e: FormEvent) {
    e.preventDefault();
    const v = normIg(ig);
    if (!v) return;
    localStorage.setItem('gp2_my_ig', v);
    onVerified();
  }

  return (
    <ModalShell
      onClose={onClose}
      maxWidth="max-w-sm"
      borderClass="border-amber-500/40"
      subtitle="🔑 ODA PASS ALANI"
      title={ev.title}
    >
      {ok ? (
        <div className="space-y-2.5 text-sm">
          <div className="p-3 rounded-xl bg-white/5 gp2-surface-soft flex justify-between">
            <span className="opacity-70">Oda ID:</span>
            <strong>{ev.roomId || 'Belirlenen saatte eklenecek'}</strong>
          </div>
          <div className="p-3 rounded-xl bg-white/5 gp2-surface-soft flex justify-between">
            <span className="opacity-70">Şifre:</span>
            <strong className="gp2-accent-text">{ev.roomPass || '-'}</strong>
          </div>
        </div>
      ) : (
        <>
          <div className="p-3.5 rounded-xl bg-red-600/15 border border-red-500/30 text-xs text-red-200 mb-3">
            🔒 Bu alan sadece bu turnuvada slot alan takımlara özeldir.
          </div>
          <form onSubmit={handleVerify} className="space-y-2">
            <input
              value={ig}
              onChange={(e) => setIg(e.target.value)}
              required
              placeholder="Slot aldığın Instagram (@hesap)"
              className="gp2-inp text-xs"
            />
            <button type="submit" className="gp2-btn bg-amber-500 text-black w-full">
              Doğrula & Pass Gör
            </button>
          </form>
        </>
      )}
    </ModalShell>
  );
}

export function SSModal({
  ev,
  state,
  isAdmin,
  onClose,
  onZoom,
  notify,
}: {
  ev: Gp2Event;
  state: Gp2State;
  isAdmin: boolean;
  onClose: () => void;
  onZoom: (src: string) => void;
  notify: (m: string) => void;
}) {
  const mine = findMySlot(ev, state.teams);
  const ok = isAdmin || Boolean(mine);
  const [verifyIg, setVerifyIg] = useState('');
  const [, setTick] = useState(0);
  const [team, setTeam] = useState(mine ? mine[1].team : '');
  const [note, setNote] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [sending, setSending] = useState(false);
  const [items, setItems] = useState<SSItem[]>([]);
  const [loading, setLoading] = useState(false);

  async function loadMySS() {
    setLoading(true);
    try {
      const r = await fetch(`${FIREBASE.ssBase}/${ev.id}.json`);
      const d = (await r.json()) as Record<string, Omit<SSItem, 'key'>> | null;
      const dv = getDevId();
      const ig = getMyIg();
      const myT = mine ? mine[1].team : '';
      const arr: SSItem[] = Object.entries(d || {})
        .filter(([, v]) => v && (isAdmin || v.deviceId === dv || (ig && v.ig === ig) || (myT && v.team === myT)))
        .map(([key, v]) => ({ key, ...v }));
      setItems(arr);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (ok) loadMySS();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ev.id, ok]);

  async function handleUpload(e: FormEvent) {
    e.preventDefault();
    if (!file) return;
    setSending(true);
    try {
      const img = await compressImage(file);
      const hash = await getImgHash(img);
      const teamU = team.trim().toUpperCase();
      const dup = await fetch(`${FIREBASE.ssBase}/_hashes/${hash}.json`)
        .then((r) => r.json())
        .catch(() => null);
      if (dup && !isAdmin) {
        notify(`🚫 Bu SS daha önce kullanılmış (${dup.team})! Sahte/tekrar SS yasaktır!`);
        setSending(false);
        return;
      }
      const hrs = Math.round((Date.now() - (file.lastModified || Date.now())) / 3600000);
      const oldWarn = hrs >= 3 ? `⏰ Dosya ${hrs} saat öncesinden!` : '';
      const item = {
        team: teamU,
        note: note.trim(),
        img,
        hash,
        oldWarn,
        deviceId: getDevId(),
        ig: getMyIg(),
        time: new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }),
      };
      await fetch(`${FIREBASE.ssBase}/_hashes/${hash}.json`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ team: teamU, evId: ev.id, t: item.time }),
      });
      await fetch(`${FIREBASE.ssBase}/${ev.id}.json`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(item),
      });
      setFile(null);
      setNote('');
      notify('SS gönderildi!');
      loadMySS();
    } catch {
      notify('Hata, tekrar dene.');
    } finally {
      setSending(false);
    }
  }

  async function handleDelete(item: SSItem) {
    if (item.hash) {
      fetch(`${FIREBASE.ssBase}/_hashes/${item.hash}.json`, { method: 'DELETE' }).catch(() => {});
    }
    await fetch(`${FIREBASE.ssBase}/${ev.id}/${item.key}.json`, { method: 'DELETE' });
    notify('Silindi.');
    loadMySS();
  }

  function handleVerify(e: FormEvent) {
    e.preventDefault();
    const v = normIg(verifyIg);
    if (!v) return;
    localStorage.setItem('gp2_my_ig', v);
    setTick((n) => n + 1);
  }

  return (
    <ModalShell
      onClose={onClose}
      maxWidth="max-w-lg"
      borderClass="border-emerald-500/40"
      subtitle="📸 MAÇ SONU SS ALANI"
      title={ev.title}
    >
      {ok ? (
        <>
          <form
            onSubmit={handleUpload}
            className="space-y-2.5 mb-5 p-3.5 rounded-xl bg-white/[0.03] border border-white/10"
          >
            <input
              required
              value={team}
              onChange={(e) => setTeam(e.target.value)}
              placeholder="Takım Adı *"
              className="gp2-inp uppercase"
            />
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Maç / Kill Notu"
              className="gp2-inp text-xs"
            />
            <input
              required
              type="file"
              accept="image/*"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="gp2-inp text-xs"
            />
            <button
              disabled={sending}
              type="submit"
              className="gp2-btn bg-emerald-600 text-white w-full py-2.5 disabled:opacity-60"
            >
              {sending ? 'Kontrol ediliyor...' : '📸 SS Yükle'}
            </button>
          </form>

          <div className="text-xs font-bold opacity-85 mb-2">Kendi Takımının SS&apos;leri</div>
          {loading ? (
            <div className="text-xs opacity-60">Yükleniyor...</div>
          ) : items.length === 0 ? (
            <div className="text-xs opacity-60">Henüz SS yok.</div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {items.map((v) => (
                <div key={v.key} className="gp2-card p-2 space-y-1.5">
                  <img
                    src={v.img}
                    alt={v.team}
                    onClick={() => onZoom(v.img)}
                    className="w-full h-36 object-cover rounded-lg cursor-pointer"
                  />
                  <div className="flex justify-between items-center px-1">
                    <div>
                      <div className="font-bold">{v.team}</div>
                      <div className="text-[10px] opacity-65">
                        {v.note || ''} · {v.time || ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDelete(v)}
                      className="text-red-400 font-bold text-[11px] cursor-pointer"
                    >
                      Sil
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      ) : (
        <>
          <div className="p-4 rounded-xl bg-red-600/15 border border-red-500/30 text-xs text-red-200 mb-3">
            🔒 Sadece bu turnuvada slotu olan takımlar SS yükleyebilir.
          </div>
          <form onSubmit={handleVerify} className="space-y-2">
            <input
              required
              value={verifyIg}
              onChange={(e) => setVerifyIg(e.target.value)}
              placeholder="Takım Adı veya Instagram"
              className="gp2-inp text-xs"
            />
            <button type="submit" className="gp2-btn bg-emerald-600 text-white w-full">
              Kontrol Et & SS Aç
            </button>
          </form>
        </>
      )}
    </ModalShell>
  );
}

export function DropzoneModal({
  ev,
  state,
  isAdmin,
  updateRemote,
  notify,
  onClose,
}: {
  ev: Gp2Event;
  state: Gp2State;
  isAdmin: boolean;
  updateRemote: (fn: (st: Gp2State) => boolean | void) => Promise<boolean>;
  notify: (m: string) => void;
  onClose: () => void;
}) {
  const mapKey =
    Object.keys(DROP_MAPS).find((k) => ev.map.toLowerCase().includes(k.toLowerCase())) || 'Rondo';
  const zones = DROP_MAPS[mapKey];
  const mine = findMySlot(ev, state.teams);
  const drops = ev.drops || {};
  const [adminSlot, setAdminSlot] = useState('1');

  async function pick(zone: string) {
    if (!mine && !isAdmin) {
      notify('Önce bu scrimden slot almalısın!');
      return;
    }
    const sl = mine ? mine[0] : adminSlot.trim();
    if (!sl) return;
    await updateRemote((st) => {
      const target = st.events.find((x) => x.id === ev.id);
      if (!target) return false;
      target.drops = target.drops || {};
      target.drops[sl] = zone;
      return true;
    });
    notify(`Slot #${sl} → ${zone} seçildi!`);
  }

  return (
    <ModalShell title={`🗺️ Dropzone · ${ev.title}`} maxWidth="max-w-xl" onClose={onClose}>
      <p className="text-xs opacity-75 mb-3">
        {mine ? (
          <>
            Senin Slotun:{' '}
            <strong className="gp2-accent-text">
              #{mine[0]} {mine[1].team}
            </strong>{' '}
            — Atlama bölgende tıkla:
          </>
        ) : isAdmin ? (
          <span className="inline-flex items-center gap-2">
            Admin Slot No:
            <input
              type="number"
              min={1}
              max={25}
              value={adminSlot}
              onChange={(e) => setAdminSlot(e.target.value)}
              className="gp2-inp !w-20 !py-1 text-xs"
            />
          </span>
        ) : (
          'Bölge seçebilmek için bu scrimde slotun olmalı.'
        )}
      </p>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        {zones.map((z) => {
          const who = Object.entries(drops)
            .filter(([, v]) => v === z)
            .map(([sl]) => `#${sl} ${ev.slots?.[sl]?.team || ''}`);
          const myPick = Boolean(mine && drops[mine[0]] === z);
          return (
            <button
              key={z}
              type="button"
              onClick={() => pick(z)}
              className={`p-2.5 rounded-xl border text-left text-xs cursor-pointer ${
                myPick
                  ? 'bg-amber-500/20 border-amber-400'
                  : 'bg-white/5 gp2-surface-soft border-white/10'
              }`}
            >
              <div className="font-bold">{z}</div>
              <div
                className={`text-[10px] truncate ${
                  who.length ? 'gp2-accent-text' : 'opacity-50'
                }`}
              >
                {who.length ? who.join(', ') : 'Boş'}
              </div>
            </button>
          );
        })}
      </div>
    </ModalShell>
  );
}

export function ReportModal({
  onClose,
  notify,
}: {
  onClose: () => void;
  notify: (m: string) => void;
}) {
  const [from, setFrom] = useState('');
  const [target, setTarget] = useState('');
  const [msg, setMsg] = useState('');
  const [sending, setSending] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (hasLordKurucuPair(`${from} ${target} ${msg}`)) {
      notify(FOUNDER_ERROR_MSG);
      return;
    }
    setSending(true);
    try {
      await fetch(`${FIREBASE.reportsBase}.json`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: from.trim(),
          target: target.trim(),
          msg: msg.trim(),
          t: new Date().toLocaleString('tr-TR'),
        }),
      });
      notify('Bildirimin yöneticilere iletildi!');
      onClose();
    } catch {
      notify('Gönderilemedi, tekrar dene.');
    } finally {
      setSending(false);
    }
  }

  return (
    <ModalShell title="🚨 İtiraz / Hile Bildir" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-2.5">
        <input
          required
          value={from}
          onChange={(e) => setFrom(e.target.value)}
          placeholder="Senin Takımın / IG *"
          className="gp2-inp text-xs"
        />
        <input
          required
          value={target}
          onChange={(e) => setTarget(e.target.value)}
          placeholder="Şüpheli Takım veya ID *"
          className="gp2-inp text-xs"
        />
        <textarea
          required
          rows={3}
          value={msg}
          onChange={(e) => setMsg(e.target.value)}
          placeholder="Sebep ve varsa ekran kaydı linki (IG/YouTube)..."
          className="gp2-inp text-xs"
        />
        <button
          disabled={sending}
          type="submit"
          className="gp2-btn bg-red-600 text-white w-full py-2.5"
        >
          Yönetime Gönder
        </button>
      </form>
    </ModalShell>
  );
}

export function CalcModal({ onClose }: { onClose: () => void }) {
  const [rank, setRank] = useState(1);
  const [kills, setKills] = useState(8);
  const placePts = PLACEMENT_POINTS[rank] || 0;
  const k = Math.max(0, kills || 0);

  return (
    <ModalShell
      title="🧮 Puan Hesaplayıcı"
      maxWidth="max-w-sm"
      borderClass="border-amber-500/40"
      onClose={onClose}
    >
      <div className="space-y-2">
        <label className="text-xs opacity-70 block">Maç Sıralamanız</label>
        <select
          value={rank}
          onChange={(e) => setRank(parseInt(e.target.value, 10))}
          className="gp2-inp text-xs"
        >
          {Array.from({ length: 25 }, (_, i) => i + 1).map((i) => (
            <option key={i} value={i}>
              {i}. Sıra {i === 1 ? '(WWCD)' : ''} → {PLACEMENT_POINTS[i] || 0} Puan
            </option>
          ))}
        </select>
        <label className="text-xs opacity-70 block">Toplam Takım Kill Sayısı</label>
        <input
          type="number"
          min={0}
          value={kills}
          onChange={(e) => setKills(parseInt(e.target.value, 10) || 0)}
          className="gp2-inp"
        />
      </div>
      <div className="mt-4 p-4 rounded-xl bg-amber-500/15 border border-amber-500/40 text-center">
        <div className="text-xs opacity-80">
          Sıralama: <strong>{placePts} P</strong> + Kill: <strong>{k} P</strong>
        </div>
        <div className="font-display font-bold text-3xl gp2-accent-text mt-1">
          TOPLAM: {placePts + k} PUAN
        </div>
      </div>
    </ModalShell>
  );
}

export function VSModal({ state, onClose }: { state: Gp2State; onClose: () => void }) {
  const namesSet = new Set(state.teams.map((t) => t.name));
  state.events.forEach((ev) => (ev.results || []).forEach((r) => namesSet.add(r.team)));
  const names = [...namesSet];

  const [aName, setAName] = useState(names[0] || '');
  const [bName, setBName] = useState(names[1] || names[0] || '');

  function statOf(nm: string) {
    let m = 0;
    let w = 0;
    let k = 0;
    let p = 0;
    state.events.forEach((ev) =>
      (ev.results || []).forEach((r) => {
        if (r.team === nm) {
          m += r.matches || 0;
          w += r.wwcd || 0;
          k += r.kills || 0;
          p += (r.kills || 0) + (r.placement || 0);
        }
      })
    );
    return { m, w, k, p, avg: m ? Number((k / m).toFixed(1)) : 0 };
  }

  const a = statOf(aName);
  const b = statOf(bName);

  const rows: [string, number, number][] = [
    ['Maç', a.m, b.m],
    ['WWCD 🏆', a.w, b.w],
    ['Kill 💥', a.k, b.k],
    ['Kill / Maç', a.avg, b.avg],
    ['Toplam Puan', a.p, b.p],
  ];

  return (
    <ModalShell
      title="⚔️ Takım Kıyaslama (VS)"
      borderClass="border-cyan-500/40"
      onClose={onClose}
    >
      <div className="grid grid-cols-2 gap-2 mb-3">
        <select
          value={aName}
          onChange={(e) => setAName(e.target.value)}
          className="gp2-inp text-xs"
        >
          {names.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
        <select
          value={bName}
          onChange={(e) => setBName(e.target.value)}
          className="gp2-inp text-xs"
        >
          {names.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-2 text-xs">
        {rows.map(([lbl, va, vb]) => (
          <div
            key={lbl}
            className="p-2.5 rounded-xl bg-white/5 gp2-surface-soft grid grid-cols-3 text-center items-center"
          >
            <strong className={va > vb ? 'text-emerald-400 text-base' : ''}>{va}</strong>
            <span className="opacity-70">{lbl}</span>
            <strong className={vb > va ? 'text-emerald-400 text-base' : ''}>{vb}</strong>
          </div>
        ))}
      </div>
    </ModalShell>
  );
}

export function TeamStatsModal({
  name,
  state,
  onClose,
}: {
  name: string;
  state: Gp2State;
  onClose: () => void;
}) {
  let m = 0;
  let w = 0;
  let k = 0;
  let p = 0;
  let ch = 0;
  state.events.forEach((ev) => {
    const rs = ev.results || [];
    if (rs.length) {
      const top = [...rs].sort((a, b) => b.kills + b.placement - (a.kills + a.placement))[0];
      if (top?.team === name) ch++;
    }
    rs.forEach((r) => {
      if (r.team === name) {
        m += r.matches || 0;
        w += r.wwcd || 0;
        k += r.kills || 0;
        p += (r.kills || 0) + (r.placement || 0);
      }
    });
  });
  const tm = state.teams.find((t) => t.name === name);

  return (
    <ModalShell
      onClose={onClose}
      maxWidth="max-w-sm"
      borderClass="border-amber-500/40"
      subtitle="📊 TAKIM İSTATİSTİK KARTI"
      title={`${name} ${tm?.verified ? '✔' : ''}`}
    >
      <div className="text-xs opacity-70 mb-3">
        Tag: [{tm?.tag || '-'}] · IG: {tm?.captain || '-'}
      </div>
      <div className="grid grid-cols-2 gap-2 text-center text-xs mb-3">
        <div className="p-3 rounded-xl bg-white/5 gp2-surface-soft">
          <div className="text-xl font-bold">{m}</div>Maç
        </div>
        <div className="p-3 rounded-xl bg-white/5 gp2-surface-soft">
          <div className="text-xl font-bold text-amber-400">{w}</div>WWCD
        </div>
        <div className="p-3 rounded-xl bg-white/5 gp2-surface-soft">
          <div className="text-xl font-bold">{k}</div>Toplam Kill
        </div>
        <div className="p-3 rounded-xl bg-white/5 gp2-surface-soft">
          <div className="text-xl font-bold text-red-400">{p}</div>Toplam Puan
        </div>
      </div>
      <div className="p-2.5 rounded-xl bg-amber-500/15 text-center text-xs font-bold gp2-accent-text">
        🏆 {ch} Turnuva Şampiyonluğu · Ort. {m ? (k / m).toFixed(1) : '0'} Kill/Maç
      </div>
    </ModalShell>
  );
}

export function InstallAppModal({
  isAdmin,
  notify,
  onClose,
}: {
  isAdmin: boolean;
  notify: (m: string) => void;
  onClose: () => void;
}) {
  const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent);
  return (
    <ModalShell maxWidth="max-w-sm" borderClass="border-amber-500/40" onClose={onClose}>
      <div className="space-y-3">
        <div className="flex items-center gap-3">
          <img
            src={ASSETS.logo}
            alt="GP2"
            className="w-12 h-12 rounded-xl object-cover border border-amber-400/50"
          />
          <div>
            <div className="font-display font-bold text-xl">GP2 ORGANİZASYON</div>
            <div className="text-xs gp2-accent-text">Ana Ekrana Kur</div>
          </div>
        </div>
        {isIOS ? (
          <div className="p-3 rounded-xl bg-white/5 gp2-surface-soft text-xs space-y-1">
            <strong>iPhone (Safari):</strong>
            <div>
              1. Alttaki <strong>Paylaş (↑)</strong> simgesine bas.
            </div>
            <div>
              2. <strong>&quot;Ana Ekrana Ekle&quot;</strong> de.
            </div>
          </div>
        ) : (
          <div className="p-3 rounded-xl bg-white/5 gp2-surface-soft text-xs space-y-1">
            <strong>Android (Chrome):</strong>
            <div>
              1. Sağ üstteki <strong>⋮ (üç nokta)</strong> menüsüne bas.
            </div>
            <div>
              2. <strong>&quot;Uygulamayı yükle / Ana ekrana ekle&quot;</strong> de.
            </div>
          </div>
        )}
        {isAdmin && (
          <div className="space-y-2 pt-1">
            <button
              type="button"
              onClick={() => downloadAssetPNG(ASSETS.appIcon, 'icon.png', 512, 512, notify)}
              className="gp2-btn bg-white/10 gp2-surface-soft w-full text-[11px]"
            >
              👑 Logoyu PNG İndir (icon.png)
            </button>
            <button
              type="button"
              onClick={() => downloadAssetPNG(ASSETS.ogBanner, 'og-banner.png', 1200, 630, notify)}
              className="gp2-btn bg-amber-500/20 text-amber-300 w-full text-[11px]"
            >
              👑 Link Banner İndir (og-banner.png)
            </button>
          </div>
        )}
      </div>
    </ModalShell>
  );
}

export function KuraModal({
  title,
  entries,
  winners,
  reserves,
  onClose,
}: {
  title: string;
  entries: RaffleWinner[];
  winners: RaffleWinner[];
  reserves: RaffleWinner[];
  onClose: () => void;
}) {
  const [displayText, setDisplayText] = useState('...');
  const [done, setDone] = useState(false);

  useEffect(() => {
    const delays = [45, 50, 55, 60, 70, 85, 100, 120, 145, 175, 210, 260, 320, 400];
    let step = 0;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      if (step < delays.length && entries.length > 0) {
        const rnd = entries[Math.floor(Math.random() * entries.length)];
        setDisplayText(`${rnd.nick} (${rnd.ig})`);
        timer = setTimeout(tick, delays[step++]);
      } else {
        setDone(true);
        playGP2Sound();
        boomConfetti();
      }
    };
    tick();
    return () => clearTimeout(timer);
  }, [entries]);

  return (
    <div className="fixed inset-0 z-[95] flex items-center justify-center bg-black/90 p-4">
      <div className="gp2-card max-w-md w-full p-6 border-amber-500 text-center space-y-4">
        <div className="text-xs font-bold gp2-accent-text">🎡 KURA ÇEKİLİYOR · {title}</div>
        <div className="py-6 px-4 rounded-2xl bg-black/60 border-2 border-amber-400 font-display font-bold text-3xl text-white">
          {done && winners[0] ? (
            <>
              🏆 {winners[0].nick}
              <div className="text-sm text-amber-300 mt-1">{winners[0].ig}</div>
            </>
          ) : (
            displayText
          )}
        </div>
        {done && (
          <>
            <div className="space-y-2 text-xs text-left">
              <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/40 space-y-1">
                <strong className="text-amber-300 block">🏆 ASIL KAZANANLAR:</strong>
                {winners.map((x, i) => (
                  <div key={`kw-${i}`}>
                    {i + 1}. <strong>{x.nick}</strong> ({x.ig})
                  </div>
                ))}
              </div>
              {reserves.length > 0 && (
                <div className="p-3 rounded-xl bg-cyan-500/15 border border-cyan-500/35 space-y-1">
                  <strong className="text-cyan-300 block">🥈 YEDEK KAZANANLAR:</strong>
                  {reserves.map((x, i) => (
                    <div key={`kr-${i}`}>
                      Yedek {i + 1}. <strong>{x.nick}</strong> ({x.ig})
                    </div>
                  ))}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="gp2-btn bg-amber-500 text-black w-full"
            >
              Kapat
            </button>
          </>
        )}
      </div>
    </div>
  );
}
