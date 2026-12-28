import { FormEvent, useEffect, useRef, useState } from 'react';
import { Gp2State } from '../types';
import { findMySlot } from '../utils';

interface Msg {
  id: string;
  role: 'user' | 'bot';
  text: string;
  pending?: boolean;
}

function renderFormattedText(text: string) {
  const lines = text.split('\n');
  return lines.map((line, li) => {
    const parts = line.split(/(\*\*[^*]+\*\*)/g);
    return (
      <span key={li}>
        {parts.map((part, pi) =>
          part.startsWith('**') && part.endsWith('**') ? (
            <strong key={pi}>{part.slice(2, -2)}</strong>
          ) : (
            <span key={pi}>{part}</span>
          )
        )}
        {li < lines.length - 1 && <br />}
      </span>
    );
  });
}

const INITIAL_ASSISTANT_MESSAGES: Msg[] = [
  {
    id: 'init',
    role: 'bot',
    text: 'Merhaba! Ben **GP2 AI Asistan**. Artık hem tüm turnuva bilgilerini canlı biliyorum hem de istediğin her soruya yapay zekayla cevap veriyorum! 🤖🔥',
  },
];

// Kept in memory across tab switches; resets automatically when the app is closed or reloaded.
let sessionMessages: Msg[] = INITIAL_ASSISTANT_MESSAGES;
let sessionDraft = '';
let sessionBusy = false;

export function AssistantView({ state }: { state: Gp2State }) {
  const [messages, setMessages] = useState<Msg[]>(() => sessionMessages);
  const [input, setInput] = useState<string>(() => sessionDraft);
  const [busy, setBusy] = useState<boolean>(() => sessionBusy);
  const bottomRef = useRef<HTMLDivElement>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  function updateMessages(updater: (prev: Msg[]) => Msg[]) {
    sessionMessages = updater(sessionMessages);
    if (mountedRef.current) setMessages(sessionMessages);
  }

  function updateBusy(next: boolean) {
    sessionBusy = next;
    if (mountedRef.current) setBusy(next);
  }

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  function buildLiveCtx(): string {
    const op =
      state.events
        .filter((e) => e.status === 'open')
        .map(
          (e) =>
            `${e.title} (${e.prize}, ${e.maxTeams - Object.keys(e.slots || {}).length}/${e.maxTeams} boş)`
        )
        .join('; ') || 'Açık scrim yok';
    const myS =
      state.events
        .map((e) => [e, findMySlot(e, state.teams)] as const)
        .filter(([, m]) => Boolean(m))
        .map(([e, m]) => `${e.title}: Slot #${m![0]} (${m![1].team})`)
        .join(', ') || 'Yok';
    const mvps =
      state.mvps
        .slice(0, 2)
        .map((m) => `${m.saat} MVP: ${m.name} (${m.team})`)
        .join(', ') || 'Yok';
    return `Açık Scrimler: [${op}]. Kullanıcının Slotu: [${myS}]. MVP: [${mvps}]. Şu anki tarih/saat: ${new Date().toLocaleString('tr-TR')}.`;
  }

  async function ask(q: string) {
    const trimmed = q.trim();
    if (!trimmed || sessionBusy) return;
    updateBusy(true);
    const waitId = `wait-${Date.now()}`;
    updateMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: 'user', text: trimmed },
      { id: waitId, role: 'bot', text: 'Düşünüyor...', pending: true },
    ]);
    try {
      const r = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ q: trimmed, ctx: buildLiveCtx() }),
      });
      const d = (await r.json()) as { ok?: boolean; text?: string; error?: string };
      updateMessages((prev) => [
        ...prev.filter((m) => m.id !== waitId),
        {
          id: `b-${Date.now()}`,
          role: 'bot',
          text:
            r.ok && d.ok && d.text
              ? d.text
              : d.error || 'Şu an yanıt veremiyorum, biraz sonra tekrar dene.',
        },
      ]);
    } catch {
      updateMessages((prev) => [
        ...prev.filter((m) => m.id !== waitId),
        { id: `b-${Date.now()}`, role: 'bot', text: 'Bağlantı hatası oluştu, tekrar dener misin?' },
      ]);
    } finally {
      updateBusy(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!input.trim()) return;
    const q = input;
    sessionDraft = '';
    setInput('');
    ask(q);
  }

  const quickPrompts = [
    ['Aktif Scrimler', 'Şu an aktif hangi scrimler ve kaç boş slot var?'],
    ['Slotum', 'Benim slotum hangisi?'],
    ['🔑 Pass', 'Pass nedir ve ne zaman gelir?'],
    ['Kurallar', 'Kurallar ve ban cezaları neler?'],
    ['PUBG Taktik', 'PUBG Mobile için en iyi yakın mesafe silah ikilisi nedir?'],
  ];

  return (
    <div className="max-w-3xl mx-auto px-4 py-10">
      <div className="flex items-center justify-between gap-2 mb-3">
        <h2 className="font-display font-bold text-3xl">GP2 AI Asistan</h2>
        <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-bold">
          ● AI Aktif
        </span>
      </div>

      <div className="flex flex-wrap gap-1.5 mb-3">
        {quickPrompts.map(([label, prompt]) => (
          <button
            key={label}
            type="button"
            onClick={() => ask(prompt)}
            className="gp2-btn !py-1.5 !px-2.5 bg-white/5 gp2-surface-soft border border-white/10"
          >
            {label}
          </button>
        ))}
      </div>

      <div className="gp2-card overflow-hidden flex flex-col h-[52vh] min-h-[340px]">
        <div className="flex-1 overflow-y-auto p-4 space-y-3 text-sm">
          {messages.map((m) =>
            m.role === 'user' ? (
              <div key={m.id} className="flex justify-end">
                <div className="max-w-[80%] p-3 rounded-2xl gp2-btn-primary">{m.text}</div>
              </div>
            ) : (
              <div key={m.id} className="flex justify-start">
                <div className="max-w-[88%] p-3 rounded-2xl bg-zinc-900 text-white border border-white/10 leading-relaxed">
                  <div className="text-[10px] text-emerald-400 font-bold mb-1">GP2 AI</div>
                  <div className={m.pending ? 'text-zinc-400 animate-pulse' : ''}>
                    {renderFormattedText(m.text)}
                  </div>
                </div>
              </div>
            )
          )}
          <div ref={bottomRef} />
        </div>

        <form onSubmit={handleSubmit} className="p-3 border-t border-white/10 flex gap-2">
          <input
            value={input}
            onChange={(e) => {
              sessionDraft = e.target.value;
              setInput(e.target.value);
            }}
            placeholder="Yapay zekaya istediğin her şeyi sor..."
            className="gp2-inp flex-1"
          />
          <button disabled={busy} type="submit" className="gp2-btn gp2-btn-primary disabled:opacity-60">
            Sor
          </button>
        </form>
      </div>
    </div>
  );
}
