import { FormEvent, useEffect, useRef, useState } from 'react';
import { BAD_WORDS_RE, FIREBASE } from '../constants';
import { AdminSession, ChatConfig, ChatMessage, Gp2State } from '../types';
import { findMySlot, FOUNDER_ERROR_MSG, getMyIg, hasLordKurucuPair, normIg } from '../utils';

interface ChatModalProps {
  state: Gp2State;
  isAdmin: boolean;
  adminSession: AdminSession | null;
  notify: (m: string) => void;
  onClose: () => void;
}

export function ChatModal({
  state,
  isAdmin,
  adminSession,
  notify,
  onClose,
}: ChatModalProps) {
  const [tab, setTab] = useState<'genel' | 'slot'>('genel');
  const [evId, setEvId] = useState(state.events[0]?.id || '');
  const [cfg, setCfg] = useState<ChatConfig>({
    genOpen: true,
    genWrite: true,
    slotOpen: true,
    slotWrite: true,
    aiMod: true,
  });
  const [msgs, setMsgs] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [verifyIg, setVerifyIg] = useState('');
  const [, setVerifyTick] = useState(0);
  const [nick, setNick] = useState('');
  const [txt, setTxt] = useState('');
  const [sending, setSending] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const lastSendRef = useRef(0);
  const boxRef = useRef<HTMLDivElement>(null);

  const isG = tab === 'genel';
  const ev = state.events.find((e) => e.id === evId) || state.events[0];
  const mySlot = findMySlot(ev, state.teams);
  const roomKey = isG ? 'genel' : `slot_${ev?.id || 'x'}`;
  const openFlag = isG ? cfg.genOpen : cfg.slotOpen;
  const writeFlag = isG ? cfg.genWrite : cfg.slotWrite;
  const slotOk = isG ? true : isAdmin || Boolean(mySlot);

  const defaultNick = isAdmin
    ? adminSession?.role === 'head'
      ? '👑 Baş Admin'
      : `🛡️ ${adminSession?.name || 'Yönetici'}`
    : mySlot
    ? mySlot[1].team
    : getMyIg()
    ? `@${getMyIg()}`
    : '';

  useEffect(() => {
    setNick(defaultNick);
  }, [defaultNick, tab, evId]);

  async function loadCfg() {
    try {
      const d = (await fetch(`${FIREBASE.chatBase}/cfg.json`).then((r) =>
        r.json()
      )) as Partial<ChatConfig> | null;
      if (d) {
        setCfg({
          genOpen: d.genOpen !== false,
          genWrite: d.genWrite !== false,
          slotOpen: d.slotOpen !== false,
          slotWrite: d.slotWrite !== false,
          aiMod: d.aiMod !== false,
        });
      }
    } catch {
      // ignore fetch error
    }
  }

  async function loadMsgs() {
    try {
      const d = (await fetch(`${FIREBASE.chatBase}/${roomKey}.json`).then((r) =>
        r.json()
      )) as Record<string, Omit<ChatMessage, 'key'>> | null;
      const arr: ChatMessage[] = Object.entries(d || {})
        .filter(([, v]) => v && v.txt)
        .slice(-50)
        .map(([key, v]) => ({ key, ...v }));
      setMsgs(arr);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setLoading(true);
    loadCfg();
    loadMsgs();
    const timer = setInterval(() => {
      loadCfg();
      loadMsgs();
    }, 3000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomKey]);

  useEffect(() => {
    if (boxRef.current) {
      boxRef.current.scrollTop = boxRef.current.scrollHeight;
    }
  }, [msgs.length]);

  async function toggleCfg(k: keyof ChatConfig) {
    if (!isAdmin) return;
    const next = { ...cfg, [k]: !cfg[k] };
    setCfg(next);
    await fetch(`${FIREBASE.chatBase}/cfg.json`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(next),
    });
    notify('Sohbet ayarı güncellendi!');
  }

  async function handleClear() {
    if (!isAdmin) return;
    if (!confirmClear) {
      setConfirmClear(true);
      setTimeout(() => setConfirmClear(false), 3000);
      return;
    }
    setConfirmClear(false);
    await fetch(`${FIREBASE.chatBase}/${roomKey}.json`, { method: 'DELETE' });
    loadMsgs();
    notify('Temizlendi!');
  }

  async function handleDelete(key: string) {
    if (!isAdmin) return;
    await fetch(`${FIREBASE.chatBase}/${roomKey}/${key}.json`, { method: 'DELETE' });
    loadMsgs();
  }

  async function handleSend(e: FormEvent) {
    e.preventDefault();
    if (Date.now() - lastSendRef.current < 2000) {
      notify('Çok hızlı yazıyorsun!');
      return;
    }
    if (!isAdmin && ((isG && !cfg.genWrite) || (!isG && !cfg.slotWrite))) {
      notify('Yazma kapalı!');
      return;
    }
    const n = nick.trim();
    const t = txt.trim();
    if (!n || !t) return;
    if (hasLordKurucuPair(`${n} ${t}`) || hasLordKurucuPair(t)) {
      notify(FOUNDER_ERROR_MSG);
      return;
    }
    if (!isAdmin && BAD_WORDS_RE.test(t)) {
      notify('🚫 Küfür ve hakaret yasaktır (Perma Ban sebebi)!');
      return;
    }
    setSending(true);
    try {
      if (!isAdmin && cfg.aiMod) {
        const r = await fetch('/api/ai', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mode: 'mod', text: t }),
        });
        const d = (await r.json()) as { ok?: boolean; data?: { bad?: boolean } };
        if (d.ok && d.data?.bad) {
          notify('🤖 AI Koruma: Küfür/hakaret tespit edildi, gönderilmedi!');
          setSending(false);
          return;
        }
      }
      lastSendRef.current = Date.now();
      setTxt('');
      await fetch(`${FIREBASE.chatBase}/${roomKey}.json`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nick: n,
          txt: t,
          adm: isAdmin,
          t: new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }),
        }),
      });
      loadMsgs();
    } catch {
      notify('Mesaj gönderilemedi.');
    } finally {
      setSending(false);
    }
  }

  function handleVerify(e: FormEvent) {
    e.preventDefault();
    const v = normIg(verifyIg);
    if (!v) return;
    localStorage.setItem('gp2_pass_key', v);
    setVerifyTick((x) => x + 1);
  }

  return (
    <div
      className="fixed inset-0 z-[72] flex items-center justify-center bg-black/85 p-3"
      onClick={onClose}
    >
      <div
        className="gp2-card max-w-lg w-full h-[84vh] flex flex-col p-4 relative border-blue-500/30 space-y-2.5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-center">
          <div className="font-display font-bold text-2xl">💬 GP2 Canlı Sohbet</div>
          <button
            type="button"
            onClick={onClose}
            className="text-2xl opacity-75 hover:opacity-100 cursor-pointer"
          >
            &times;
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setTab('genel')}
            className={`gp2-btn ${
              isG ? 'gp2-btn-primary' : 'bg-white/5 gp2-surface-soft'
            }`}
          >
            🌍 Genel Sohbet
          </button>
          <button
            type="button"
            onClick={() => setTab('slot')}
            className={`gp2-btn ${
              !isG ? 'bg-amber-500 text-black' : 'bg-white/5 gp2-surface-soft'
            }`}
          >
            🔑 Slot Sohbeti
          </button>
        </div>

        {!isG && (
          <select
            value={ev?.id || ''}
            onChange={(e) => setEvId(e.target.value)}
            className="gp2-inp text-xs"
          >
            {state.events.map((e) => (
              <option key={e.id} value={e.id}>
                {e.title}
              </option>
            ))}
          </select>
        )}

        {isAdmin && (
          <div className="flex flex-wrap gap-1.5 p-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px]">
            <button
              type="button"
              onClick={() => toggleCfg(isG ? 'genWrite' : 'slotWrite')}
              className={`px-2 py-1 rounded font-bold cursor-pointer ${
                writeFlag ? 'bg-orange-500/30 text-orange-200' : 'bg-emerald-600 text-white'
              }`}
            >
              {writeFlag ? '🔒 Yazmayı Kapat' : '🔓 Yazmayı Aç'}
            </button>
            <button
              type="button"
              onClick={() => toggleCfg(isG ? 'genOpen' : 'slotOpen')}
              className={`px-2 py-1 rounded font-bold cursor-pointer ${
                openFlag ? 'bg-red-600/30 text-red-200' : 'bg-emerald-600 text-white'
              }`}
            >
              {openFlag ? '🚫 Odayı Kapat' : '👁️ Odayı Aç'}
            </button>
            <button
              type="button"
              onClick={() => toggleCfg('aiMod')}
              className={`px-2 py-1 rounded font-bold cursor-pointer ${
                cfg.aiMod ? 'bg-purple-600/40 text-purple-200' : 'bg-white/10 opacity-70'
              }`}
            >
              🤖 AI Koruma: {cfg.aiMod ? 'Açık' : 'Kapalı'}
            </button>
            <button
              type="button"
              onClick={handleClear}
              className="px-2 py-1 rounded bg-white/10 font-bold cursor-pointer"
            >
              {confirmClear ? 'Emin misin?' : '🗑️'}
            </button>
          </div>
        )}

        {!openFlag && !isAdmin ? (
          <div className="flex-1 flex items-center justify-center text-center p-6 text-xs text-red-300 bg-red-600/10 rounded-xl">
            🚫 Sohbet odası kapalı.
          </div>
        ) : !slotOk ? (
          <div className="flex-1 flex flex-col justify-center p-5 text-center space-y-3 bg-white/[0.02] rounded-xl">
            <div className="text-xs text-red-200">
              🔒 Bu sohbet sadece bu scrimde <strong>slot alan</strong> takımlara özeldir.
            </div>
            <form onSubmit={handleVerify} className="space-y-2">
              <input
                required
                value={verifyIg}
                onChange={(e) => setVerifyIg(e.target.value)}
                placeholder="Takım veya Instagram"
                className="gp2-inp text-xs"
              />
              <button type="submit" className="gp2-btn bg-amber-500 text-black w-full">
                Doğrula
              </button>
            </form>
          </div>
        ) : (
          <>
            <div
              ref={boxRef}
              className="flex-1 overflow-y-auto p-3 space-y-2 bg-black/25 rounded-xl border border-white/5 text-xs"
            >
              {loading ? (
                <p className="text-center opacity-50 py-4">Yükleniyor...</p>
              ) : msgs.length === 0 ? (
                <p className="text-center opacity-50 py-4">Henüz mesaj yok!</p>
              ) : (
                msgs.map((v) => (
                  <div
                    key={v.key}
                    className={`p-2 rounded-lg flex justify-between gap-2 ${
                      v.adm ? 'bg-amber-500/15 border border-amber-500/30' : 'bg-white/5'
                    }`}
                  >
                    <div className="break-words min-w-0">
                      <strong className={v.adm ? 'text-amber-300' : 'text-red-400'}>
                        {v.nick}:
                      </strong>{' '}
                      <span className="opacity-90">{v.txt}</span>{' '}
                      <span className="text-[9px] opacity-50 ml-1">{v.t || ''}</span>
                    </div>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => handleDelete(v.key)}
                        className="text-red-400 font-bold shrink-0 cursor-pointer"
                      >
                        &times;
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>

            {!writeFlag && !isAdmin ? (
              <div className="p-2.5 rounded-xl bg-zinc-900 text-center text-xs text-amber-300 font-bold">
                🔒 Yönetici yazmayı kapattı.
              </div>
            ) : (
              <form onSubmit={handleSend} className="flex gap-1.5">
                <input
                  required
                  value={nick}
                  readOnly={isAdmin}
                  onChange={(e) => setNick(e.target.value)}
                  placeholder="Ad/Takım"
                  className="gp2-inp !w-28 text-xs"
                />
                <input
                  required
                  maxLength={200}
                  value={txt}
                  onChange={(e) => setTxt(e.target.value)}
                  placeholder="Mesaj yaz..."
                  className="gp2-inp flex-1 text-xs"
                />
                <button
                  disabled={sending}
                  type="submit"
                  className="gp2-btn gp2-btn-primary disabled:opacity-60"
                >
                  At
                </button>
              </form>
            )}
          </>
        )}
      </div>
    </div>
  );
}
