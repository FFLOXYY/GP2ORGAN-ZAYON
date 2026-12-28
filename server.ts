import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const ADM_CFG_URL = 'https://gp2-org-default-rtdb.firebaseio.com/gp2admin.json';
const LOGS_URL = 'https://gp2-org-default-rtdb.firebaseio.com/gp2logs.json';

const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const DEFAULT_PERMS = {
  canEvents: true,
  canRoom: true,
  canSlots: true,
  canSS: true,
  canResult: true,
  canBan: true,
  canSettings: true,
  canNotif: true,
};

interface SubAdminRecord {
  id: string;
  name: string;
  pass?: string;
  passHash?: string;
}

interface PendingAdminRecord {
  sid: string;
  devId: string;
  subId: string;
  name: string;
  nick: string;
  dev: string;
  time: string;
}

interface KickedAdminRecord {
  sid?: string;
  devId?: string;
  nick?: string;
  name?: string;
}

interface RemoteAdminCfg {
  headPass?: string;
  headPassHash?: string;
  admPass?: string;
  admPassHash?: string;
  admins: SubAdminRecord[];
  kicked: KickedAdminRecord[];
  pending: Record<string, PendingAdminRecord>;
  active: Record<string, PendingAdminRecord>;
  perms: Record<string, boolean>;
}

interface SessionPayload {
  role: 'head' | 'sub';
  name: string;
  sid: string;
  exp: number;
}

function hashSecret(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

function safeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function verifySecret(input: string, plain?: string, hashed?: string): boolean {
  if (!input) return false;
  if (hashed && hashed.startsWith('scrypt:')) {
    const parts = hashed.split(':');
    if (parts.length !== 3) return false;
    const [, salt, storedHex] = parts;
    const derivedHex = crypto.scryptSync(input, salt, 64).toString('hex');
    return safeEqualString(derivedHex, storedHex);
  }
  if (plain && plain.length > 0) {
    return safeEqualString(input, plain);
  }
  return false;
}

function signToken(payload: SessionPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(token: string): SessionPayload | null {
  try {
    const [encoded, sig] = token.split('.');
    if (!encoded || !sig) return null;
    const expected = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
    if (!safeEqualString(sig, expected)) return null;
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed || typeof parsed.exp !== 'number' || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

async function fetchAdminCfg(): Promise<RemoteAdminCfg> {
  try {
    const res = await fetch(ADM_CFG_URL);
    const d = (await res.json()) as Partial<RemoteAdminCfg> | null;
    if (!d) {
      return {
        admins: [],
        kicked: [],
        pending: {},
        active: {},
        perms: { ...DEFAULT_PERMS },
      };
    }
    return {
      headPass: typeof d.headPass === 'string' ? d.headPass : undefined,
      headPassHash: typeof d.headPassHash === 'string' ? d.headPassHash : undefined,
      admPass: typeof d.admPass === 'string' ? d.admPass : undefined,
      admPassHash: typeof d.admPassHash === 'string' ? d.admPassHash : undefined,
      admins: Array.isArray(d.admins) ? d.admins : [],
      kicked: Array.isArray(d.kicked) ? d.kicked : [],
      pending: d.pending && typeof d.pending === 'object' ? d.pending : {},
      active: d.active && typeof d.active === 'object' ? d.active : {},
      perms: { ...DEFAULT_PERMS, ...(d.perms && typeof d.perms === 'object' ? d.perms : {}) },
    };
  } catch {
    return {
      admins: [],
      kicked: [],
      pending: {},
      active: {},
      perms: { ...DEFAULT_PERMS },
    };
  }
}

async function saveAdminCfg(cfg: RemoteAdminCfg): Promise<void> {
  await fetch(ADM_CFG_URL, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(cfg),
  });
}

function sanitizeCfg(cfg: RemoteAdminCfg) {
  return {
    hasHeadPass: Boolean(process.env.GP2_HEAD_ADMIN_PASS || cfg.headPassHash || cfg.headPass),
    hasSubPass: Boolean(process.env.GP2_SUB_ADMIN_PASS || cfg.admPassHash || cfg.admPass),
    admins: cfg.admins.map((a) => ({ id: a.id, name: a.name })),
    kicked: cfg.kicked,
    pending: cfg.pending,
    active: cfg.active,
    perms: cfg.perms,
  };
}

function writeLog(nick: string, status: string, dev: string): void {
  fetch(LOGS_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      nick: nick ? `@${nick}` : 'Misafir',
      status,
      dev: dev || 'Bilinmiyor',
      time: new Date().toLocaleString('tr-TR'),
    }),
  }).catch(() => {});
}

interface AuthedRequest extends Request {
  adminSession?: SessionPayload;
}

function requireAdmin(headOnly = false) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    const auth = req.headers.authorization || '';
    const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
    const session = verifyToken(token);
    if (!session) {
      res.status(401).json({ ok: false, error: 'Oturum gerekli.' });
      return;
    }
    if (headOnly && session.role !== 'head') {
      res.status(403).json({ ok: false, error: 'Bu işlem sadece Baş Admin içindir.' });
      return;
    }
    req.adminSession = session;
    next();
  };
}

function ensureGeminiKey(res: Response): boolean {
  if (!process.env.GEMINI_API_KEY) {
    res.status(500).json({ ok: false, error: 'GEMINI_API_KEY sunucuda tanımlı değil!' });
    return false;
  }
  return true;
}

function getGeminiErrorMessage(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err || '');
  if (/API_KEY_INVALID|403|PERMISSION_DENIED/i.test(msg)) {
    return { status: 403, message: 'API anahtarı geçersiz. Settings > Secrets panelinden kontrol edin.' };
  }
  if (/429|RESOURCE_EXHAUSTED/i.test(msg)) {
    return { status: 429, message: 'Kota doldu veya geçici limit aşıldı. Biraz sonra tekrar deneyin.' };
  }
  return { status: 500, message: 'Yapay zeka servisi şu an yanıt veremedi.' };
}

const app = express();
app.use(express.json({ limit: '10mb' }));

const FOUNDER_ERROR_MSG =
  '❌ Hata: Kurucusu sen değilsin! GP2 ORGANİZASYON’un tek kurucusu FORULESS (diğer adıyla FF LOXY)’dir.';

function hasLordKurucuPair(text: string): boolean {
  const normalized = String(text || '').toLocaleLowerCase('tr-TR');
  return normalized.includes('lord') && normalized.includes('kurucu');
}

app.post('/api/chat', async (req: Request, res: Response) => {
  try {
    const q = String(req.body?.q || '').trim().slice(0, 1200);
    const ctx = String(req.body?.ctx || '').trim().slice(0, 1500);
    if (!q) {
      res.status(400).json({ ok: false, error: 'Soru boş.' });
      return;
    }
    if (hasLordKurucuPair(q)) {
      res.json({ ok: true, text: FOUNDER_ERROR_MSG });
      return;
    }

    const qLow = q.toLocaleLowerCase('tr-TR').replace(/[?!.,]+$/g, '').trim();
    if (/^(selam|slm|sa|merhaba|mrb|hey|naber|selamun aleyküm|selamün aleyküm)$/.test(qLow)) {
      res.json({ ok: true, text: 'Selam! GP2 Asistan hazır — scrim, slot, kurallar veya başka ne sormak istersin?' });
      return;
    }
    if (
      qLow.includes('kurucu') &&
      (qLow.includes('kim') || qLow.includes('kimin') || qLow.includes('adı') || qLow.includes('adi'))
    ) {
      res.json({ ok: true, text: 'GP2 ORGANİZASYON’un kurucusu **FORULESS** (diğer adıyla **FF LOXY**)’dir.' });
      return;
    }
    if (qLow.includes('sahibi kim') || qLow.includes('buranın sahibi')) {
      res.json({ ok: true, text: 'GP2 ORGANİZASYON’un kurucusu **FORULESS** (diğer adıyla **FF LOXY**)’dir.' });
      return;
    }

    if (!ensureGeminiKey(res)) return;

    const sys = `Sen GP2 ORGANİZASYON resmi yapay zeka asistanı "GP2 Asistan"sın.
Bilgiler:
- Kurucu: FORULESS (diğer adıyla FF LOXY). Kurucu/sahip sorulursa bunu söyle.
- "LORD" ve "KURUCU" aynı metinde asla geçmez; geçerse "${FOUNDER_ERROR_MSG}" de.
- Kayıt yok; Takım Adı, Tag ve Instagram ile 25 slottan 1 slot alınır (cihaz/IG başına 1, maçtan 30 dk önce kapanır).
- Rezerve slotlar yöneticilerindir. Pass (Oda ID/Şifre) sadece slotu olanlara görünür. SS'te herkes sadece kendi SS'ini görür.
- Cezalar: Katılmama 2 gün, Yasaklı öğe 1 gün, Küfür/Hile/Config/Emülatör Perma Ban.
- Puan: 1.=10, 2.=6, 3.=5, 4.=4, 5.=3, 6.=2, 7-8.=1 + Kill=1.
Canlı Durum: ${ctx}
Kısa, net, samimi Türkçe cevap ver (1-3 cümle). Bilmiyorsan uydurma.`;

    let text = '';
    let lastErr: unknown = null;
    for (const mdl of ['gemini-3.5-flash-lite', 'gemini-helium'] as const) {
      try {
        const interaction = await ai.interactions.create({
          model: mdl,
          system_instruction: sys,
          input: q,
          generation_config: { thinking_level: 'minimal' },
          store: false,
        });
        const candidate = interaction.output_text?.trim();
        if (candidate) {
          text = candidate;
          break;
        }
      } catch (e) {
        lastErr = e;
      }
    }

    if (!text) {
      if (lastErr) throw lastErr;
      res.status(502).json({ ok: false, error: 'Yanıt alınamadı.' });
      return;
    }
    res.json({ ok: true, text: hasLordKurucuPair(text) ? FOUNDER_ERROR_MSG : text });
  } catch (err) {
    const e = getGeminiErrorMessage(err);
    res.status(e.status).json({ ok: false, error: e.message });
  }
});

app.post('/api/ai', async (req: Request, res: Response) => {
  if (!ensureGeminiKey(res)) return;
  try {
    const mode = String(req.body?.mode || 'mod');
    const textInput = String(req.body?.text || '').trim();

    if (hasLordKurucuPair(textInput)) {
      if (mode === 'mod') {
        res.json({ ok: true, data: { bad: true, reason: FOUNDER_ERROR_MSG } });
        return;
      }
      res.status(400).json({ ok: false, error: FOUNDER_ERROR_MSG });
      return;
    }

    if (mode === 'mod') {
      const prompt = `Türkçe bir oyun sohbet mesajını denetle. Küfür, argo hakaret, ailevi küfür veya adminlere küfür/hakaret var mı?\nMesaj: "${textInput.slice(0, 220)}"`;
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        generation_config: { thinking_level: 'minimal' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              bad: { type: 'boolean' },
              reason: { type: 'string' },
            },
            required: ['bad', 'reason'],
          },
        },
        store: false,
      });
      const data = JSON.parse(interaction.output_text?.trim() || '{"bad":false,"reason":""}');
      res.json({ ok: true, data });
      return;
    }

    if (mode === 'scrim') {
      const now = new Date(Date.now() + 3 * 3600000).toISOString().slice(0, 16);
      const prompt = `Şu an Türkiye saati: ${now}. Yönetici talimatından PUBG Mobile scrim/turnuva bilgisi ve havalı Türkçe WhatsApp/Instagram duyuru metni çıkar.\nTalimat: "${textInput.slice(0, 500)}"`;
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              map: { type: 'string' },
              prize: { type: 'string' },
              type: { type: 'string' },
              dateISO: { type: 'string' },
              postText: { type: 'string' },
            },
            required: ['title', 'map', 'prize', 'type', 'dateISO', 'postText'],
          },
        },
        store: false,
      });
      const data = JSON.parse(interaction.output_text?.trim() || '{}');
      if (hasLordKurucuPair(JSON.stringify(data))) {
        res.status(400).json({ ok: false, error: FOUNDER_ERROR_MSG });
        return;
      }
      res.json({ ok: true, data });
      return;
    }

    if (mode === 'recap') {
      const prompt = `Aşağıdaki PUBG Mobile turnuva sonuçlarına göre Instagram ve WhatsApp'ta paylaşılacak kısa, heyecanlı, emojili şampiyon tebrik ve MVP özet metni yaz.\nVeri: ${textInput.slice(0, 1500)}`;
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        generation_config: { thinking_level: 'low' },
        store: false,
      });
      const out = interaction.output_text?.trim();
      if (!out) {
        res.status(502).json({ ok: false, error: 'Özet oluşturulamadı.' });
        return;
      }
      if (hasLordKurucuPair(out)) {
        res.status(400).json({ ok: false, error: FOUNDER_ERROR_MSG });
        return;
      }
      res.json({ ok: true, text: out });
      return;
    }

    res.status(400).json({ ok: false, error: 'Geçersiz mod.' });
  } catch (err) {
    const e = getGeminiErrorMessage(err);
    res.status(e.status).json({ ok: false, error: e.message });
  }
});

app.post('/api/ocr', async (req: Request, res: Response) => {
  if (!ensureGeminiKey(res)) return;
  try {
    const rawImg = String(req.body?.img || '');
    const m = rawImg.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,(.+)$/i);
    if (!m) {
      res.status(400).json({ ok: false, error: 'Geçersiz görsel formatı.' });
      return;
    }
    const mimeType = m[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : m[1].toLowerCase();
    const base64Data = m[2];
    const prompt = `Bu görüntüyü bir PUBG Mobile maç sonu ekran görüntüsü (SS) olarak incele:
1) Sıralamayı (#1/25 -> 1) ve takımın TOPLAM kill sayısını bul.
2) Emülatör belirtisi (WASD tuşları, Gameloop/BlueStacks barı, PC simgesi) var mı?
3) Sahte/Montaj kontrolü: Gerçek bir PUBG Mobile maç sonu skoru mu, yoksa yazılar/rakamlar üstüne sonradan yazılmış montaj veya alakasız bir fotoğraf mı?
4) Ekranda görünen oyuncu nicklerini ve varsa harita/saat/tarih bilgisini yaz.`;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: [
        { type: 'image', mime_type: mimeType, data: base64Data },
        { type: 'text', text: prompt },
      ],
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            rank: { type: 'number' },
            kills: { type: 'number' },
            emu: { type: 'boolean' },
            emuNote: { type: 'string' },
            fake: { type: 'boolean' },
            fakeNote: { type: 'string' },
            players: { type: 'string' },
            mapInfo: { type: 'string' },
          },
          required: ['rank', 'kills', 'emu', 'emuNote', 'fake', 'fakeNote', 'players', 'mapInfo'],
        },
      },
      store: false,
    });

    const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
    res.json({
      ok: true,
      rank: Number(parsed.rank) || 1,
      kills: Number(parsed.kills) || 0,
      emu: Boolean(parsed.emu),
      emuNote: String(parsed.emuNote || 'Mobil'),
      fake: Boolean(parsed.fake),
      fakeNote: String(parsed.fakeNote || 'Doğal SS'),
      players: String(parsed.players || '-'),
      mapInfo: String(parsed.mapInfo || '-'),
    });
  } catch (err) {
    const e = getGeminiErrorMessage(err);
    res.status(e.status).json({ ok: false, error: e.message });
  }
});

app.get('/api/admin/status', async (_req: Request, res: Response) => {
  const cfg = await fetchAdminCfg();
  const hasHead = Boolean(process.env.GP2_HEAD_ADMIN_PASS || cfg.headPassHash || cfg.headPass);
  res.json({ ok: true, needsSetup: !hasHead });
});

app.post('/api/admin/setup', async (req: Request, res: Response) => {
  const cfg = await fetchAdminCfg();
  const hasHead = Boolean(process.env.GP2_HEAD_ADMIN_PASS || cfg.headPassHash || cfg.headPass);
  if (hasHead) {
    res.status(409).json({ ok: false, error: 'Baş Admin şifresi zaten ayarlanmış.' });
    return;
  }
  const password = String(req.body?.password || '').trim();
  if (password.length < 4) {
    res.status(400).json({ ok: false, error: 'Şifre en az 4 karakter olmalı.' });
    return;
  }
  cfg.headPassHash = hashSecret(password);
  delete cfg.headPass;
  await saveAdminCfg(cfg);
  const sid = `head-${Date.now()}`;
  const token = signToken({ role: 'head', name: 'Baş Admin', sid, exp: Date.now() + 1000 * 60 * 60 * 12 });
  res.json({ ok: true, role: 'head', name: 'Baş Admin', sid, token, cfg: sanitizeCfg(cfg) });
});

app.post('/api/admin/login', async (req: Request, res: Response) => {
  try {
    const pw = String(req.body?.password || '').trim();
    const devId = String(req.body?.devId || '').trim();
    const nick = String(req.body?.nick || '').trim().toLowerCase().replace(/^@/, '');
    const dev = String(req.body?.dev || 'PC').trim();
    const prevSid = String(req.body?.prevSid || '').trim();

    if (!pw) {
      res.status(400).json({ ok: false, error: 'Şifre gerekli.' });
      return;
    }

    const cfg = await fetchAdminCfg();
    const envHead = process.env.GP2_HEAD_ADMIN_PASS?.trim();
    const envSub = process.env.GP2_SUB_ADMIN_PASS?.trim();

    const isHead = envHead
      ? safeEqualString(pw, envHead)
      : verifySecret(pw, cfg.headPass, cfg.headPassHash);

    if (isHead) {
      const sid = `head-${Date.now()}`;
      writeLog(nick, '👑 Baş Admin Girişi', dev);
      const token = signToken({ role: 'head', name: 'Baş Admin', sid, exp: Date.now() + 1000 * 60 * 60 * 12 });
      res.json({ ok: true, role: 'head', name: 'Baş Admin', sid, token, cfg: sanitizeCfg(cfg) });
      return;
    }

    const isKicked = cfg.kicked.some(
      (x) =>
        (x.devId && devId && x.devId === devId) ||
        (prevSid && x.sid && x.sid === prevSid) ||
        (nick && x.nick && x.nick.toLowerCase() === nick)
    );
    if (isKicked) {
      writeLog(nick, '🚫 Kovulmuş Giriş Denemesi', dev);
      res.status(403).json({ ok: false, kicked: true, error: '🚫 Baş Admin tarafından kovuldunuz, giremezsiniz!' });
      return;
    }

    const matchedSub = cfg.admins.find((a) => verifySecret(pw, a.pass, a.passHash));
    const isGeneralSub = envSub
      ? safeEqualString(pw, envSub)
      : verifySecret(pw, cfg.admPass, cfg.admPassHash);

    if (isGeneralSub || matchedSub) {
      const sid = `s-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const name = matchedSub ? matchedSub.name : nick ? `@${nick}` : 'Yönetici';
      cfg.pending[sid] = {
        sid,
        devId,
        subId: matchedSub ? matchedSub.id : '',
        name,
        nick,
        dev,
        time: new Date().toLocaleString('tr-TR'),
      };
      await saveAdminCfg(cfg);
      writeLog(nick, `⏳ Onay Bekliyor (${name})`, dev);
      res.json({ ok: true, pending: true, sid, name });
      return;
    }

    writeLog(nick, '❌ Hatalı Yönetici Şifresi', dev);
    res.status(401).json({ ok: false, error: 'Hatalı şifre!' });
  } catch {
    res.status(500).json({ ok: false, error: 'Giriş sırasında hata oluştu.' });
  }
});

app.get('/api/admin/pending/:sid', async (req: Request, res: Response) => {
  const sid = String(req.params.sid || '').trim();
  const cfg = await fetchAdminCfg();
  if (cfg.active[sid]) {
    const record = cfg.active[sid];
    const token = signToken({ role: 'sub', name: record.name, sid, exp: Date.now() + 1000 * 60 * 60 * 12 });
    res.json({ ok: true, status: 'approved', role: 'sub', name: record.name, sid, token, perms: cfg.perms });
    return;
  }
  if (cfg.pending[sid]) {
    res.json({ ok: true, status: 'pending' });
    return;
  }
  const wasKicked = cfg.kicked.some((k) => k.sid === sid);
  res.json({ ok: true, status: wasKicked ? 'kicked' : 'rejected' });
});

app.delete('/api/admin/pending/:sid', async (req: Request, res: Response) => {
  const sid = String(req.params.sid || '').trim();
  const cfg = await fetchAdminCfg();
  if (cfg.pending[sid]) {
    delete cfg.pending[sid];
    await saveAdminCfg(cfg);
  }
  res.json({ ok: true });
});

app.get('/api/admin/session-check', requireAdmin(false), async (req: AuthedRequest, res: Response) => {
  const session = req.adminSession!;
  const cfg = await fetchAdminCfg();
  if (session.role === 'sub' && !cfg.active[session.sid]) {
    res.status(403).json({ ok: false, kicked: true, error: 'Yönetici oturumunuz sonlandırıldı.' });
    return;
  }
  res.json({ ok: true, role: session.role, name: session.name, perms: cfg.perms });
});

app.get('/api/admin/cfg', requireAdmin(false), async (_req: Request, res: Response) => {
  const cfg = await fetchAdminCfg();
  res.json({ ok: true, cfg: sanitizeCfg(cfg) });
});

app.post('/api/admin/action', requireAdmin(true), async (req: Request, res: Response) => {
  try {
    const action = String(req.body?.action || '');
    const cfg = await fetchAdminCfg();

    if (action === 'approve') {
      const sid = String(req.body?.sid || '');
      const p = cfg.pending[sid];
      if (!p) {
        res.status(404).json({ ok: false, error: 'Bekleyen istek bulunamadı.' });
        return;
      }
      cfg.active[sid] = p;
      delete cfg.pending[sid];
      await saveAdminCfg(cfg);
      writeLog('', `✅ Baş Admin Onayladı (${p.name})`, 'Panel');
      res.json({ ok: true, cfg: sanitizeCfg(cfg) });
      return;
    }

    if (action === 'reject') {
      const sid = String(req.body?.sid || '');
      const kick = Boolean(req.body?.kick);
      const p = cfg.pending[sid];
      if (p) {
        if (kick) {
          cfg.kicked.push({ sid, devId: p.devId || '', nick: p.nick || '', name: p.name });
        }
        delete cfg.pending[sid];
        await saveAdminCfg(cfg);
        writeLog('', `❌ Baş Admin Reddetti (${p.name})`, 'Panel');
      }
      res.json({ ok: true, cfg: sanitizeCfg(cfg) });
      return;
    }

    if (action === 'togglePerm') {
      const key = String(req.body?.key || '');
      const val = Boolean(req.body?.value);
      if (key in DEFAULT_PERMS) {
        cfg.perms[key] = val;
        await saveAdminCfg(cfg);
      }
      res.json({ ok: true, cfg: sanitizeCfg(cfg) });
      return;
    }

    if (action === 'updatePasses') {
      const newHead = String(req.body?.headPass || '').trim();
      const newSub = typeof req.body?.admPass === 'string' ? req.body.admPass.trim() : undefined;
      if (newHead) {
        if (newHead.length < 4) {
          res.status(400).json({ ok: false, error: 'Baş Admin şifresi en az 4 karakter olmalı.' });
          return;
        }
        cfg.headPassHash = hashSecret(newHead);
        delete cfg.headPass;
      }
      if (newSub !== undefined) {
        if (newSub === '') {
          delete cfg.admPass;
          delete cfg.admPassHash;
        } else {
          cfg.admPassHash = hashSecret(newSub);
          delete cfg.admPass;
        }
      }
      await saveAdminCfg(cfg);
      res.json({ ok: true, cfg: sanitizeCfg(cfg) });
      return;
    }

    if (action === 'addSub') {
      const name = String(req.body?.name || '').trim();
      const pass = String(req.body?.pass || '').trim();
      if (!name || !pass) {
        res.status(400).json({ ok: false, error: 'Ad ve şifre gerekli.' });
        return;
      }
      cfg.admins.push({ id: `adm-${Date.now()}`, name, passHash: hashSecret(pass) });
      await saveAdminCfg(cfg);
      res.json({ ok: true, cfg: sanitizeCfg(cfg) });
      return;
    }

    if (action === 'removeSub') {
      const id = String(req.body?.id || '');
      cfg.admins = cfg.admins.filter((a) => a.id !== id);
      Object.entries(cfg.active).forEach(([k, v]) => {
        if (v.subId === id) {
          cfg.kicked.push({ sid: k, devId: v.devId || '', nick: v.nick || '', name: v.name });
          delete cfg.active[k];
        }
      });
      await saveAdminCfg(cfg);
      res.json({ ok: true, cfg: sanitizeCfg(cfg) });
      return;
    }

    if (action === 'kickActive') {
      const sid = String(req.body?.sid || '');
      const act = cfg.active[sid];
      if (act) {
        cfg.kicked.push({
          sid,
          devId: act.devId || '',
          nick: (act.nick || '').toLowerCase(),
          name: act.name || 'Yönetici',
        });
        if (act.subId) cfg.admins = cfg.admins.filter((a) => a.id !== act.subId);
        delete cfg.active[sid];
        await saveAdminCfg(cfg);
      }
      res.json({ ok: true, cfg: sanitizeCfg(cfg) });
      return;
    }

    if (action === 'forgive') {
      const index = Number(req.body?.index);
      if (Number.isInteger(index) && index >= 0 && index < cfg.kicked.length) {
        cfg.kicked.splice(index, 1);
        await saveAdminCfg(cfg);
      }
      res.json({ ok: true, cfg: sanitizeCfg(cfg) });
      return;
    }

    res.status(400).json({ ok: false, error: 'Bilinmeyen işlem.' });
  } catch {
    res.status(500).json({ ok: false, error: 'İşlem gerçekleştirilemedi.' });
  }
});

app.get('/api/admin/logs', requireAdmin(true), async (_req: Request, res: Response) => {
  try {
    const r = await fetch(LOGS_URL);
    const d = await r.json();
    const list = Object.values(d || {}).filter(Boolean).reverse();
    res.json({ ok: true, logs: list });
  } catch {
    res.status(500).json({ ok: false, error: 'Loglar yüklenemedi.' });
  }
});

app.delete('/api/admin/logs', requireAdmin(true), async (_req: Request, res: Response) => {
  try {
    await fetch(LOGS_URL, { method: 'DELETE' });
    res.json({ ok: true });
  } catch {
    res.status(500).json({ ok: false, error: 'Loglar silinemedi.' });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`GP2 ORGANİZASYON server running on http://0.0.0.0:${PORT}`);
  });
}

if (!process.env.VERCEL) {
  startServer();
}

export default app;
