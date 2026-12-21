import { ASSETS } from './constants';
import { Gp2Event, Gp2Mvp } from './types';

function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const i = new Image();
    i.crossOrigin = 'anonymous';
    i.onload = () => res(i);
    i.onerror = rej;
    i.src = src;
  });
}

function triggerDownload(dataUrl: string, filename: string): void {
  const a = document.createElement('a');
  a.download = filename;
  a.href = dataUrl;
  a.click();
}

export async function downloadSlotPNG(ev: Gp2Event, notify: (m: string) => void): Promise<void> {
  notify('Slot görseli hazırlanıyor...');
  try {
    const img = await loadImg(ASSETS.slotTemplate);
    const c = document.createElement('canvas');
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const W = (c.width = img.naturalWidth);
    const H = (c.height = img.naturalHeight);
    ctx.drawImage(img, 0, 0, W, H);
    const cols = [0.137, 0.325, 0.507, 0.687, 0.867];
    const rows = [0.442, 0.526, 0.608, 0.69, 0.771];
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 ${Math.round(W * 0.0165)}px Inter, sans-serif`;
    for (let i = 1; i <= 25; i++) {
      const x = cols[(i - 1) % 5] * W;
      const y = rows[Math.floor((i - 1) / 5)] * H;
      const sl = ev.slots[String(i)];
      ctx.fillStyle = sl?.reserved ? '#b45309' : sl ? '#111827' : '#9ca3af';
      ctx.fillText(
        sl ? (sl.reserved ? `#${i} REZERVE` : `#${i} ${sl.team}`) : `#${i} BOŞ`,
        x,
        y,
        W * 0.132
      );
    }
    triggerDownload(c.toDataURL('image/png'), `GP2-Slot-${ev.id}.png`);
  } catch {
    notify('Slot şablon resmi yüklenemedi!');
  }
}

export async function downloadResultPNG(ev: Gp2Event, notify: (m: string) => void): Promise<void> {
  if (!ev.results.length) {
    notify('Result yok.');
    return;
  }
  notify('Result görseli hazırlanıyor...');
  try {
    const img = await loadImg(ASSETS.resultTemplate);
    const c = document.createElement('canvas');
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const W = (c.width = img.naturalWidth);
    const H = (c.height = img.naturalHeight);
    ctx.drawImage(img, 0, 0, W, H);
    const sorted = [...ev.results]
      .map((r) => ({ ...r, total: r.kills + r.placement }))
      .sort((a, b) => b.total - a.total || b.wwcd - a.wwcd)
      .slice(0, 8);
    ctx.textBaseline = 'middle';
    sorted.forEach((r, i) => {
      const y = (0.456 + i * 0.0512) * H;
      ctx.font = `800 ${Math.round(W * 0.017)}px Inter, sans-serif`;
      ctx.textAlign = 'left';
      ctx.fillStyle = i === 0 ? '#FFD700' : '#ffffff';
      ctx.fillText(r.team, 0.238 * W, y, 0.34 * W);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#e4e4e7';
      ctx.fillText(String(r.matches), 0.643 * W, y);
      ctx.fillStyle = '#fbbf24';
      ctx.fillText(`${r.wwcd} - ${r.kills}`, 0.742 * W, y);
      ctx.fillStyle = '#FFD700';
      ctx.fillText(String(r.total), 0.84 * W, y);
    });
    triggerDownload(c.toDataURL('image/png'), `GP2-Result-${ev.id}.png`);
  } catch {
    notify('Result şablon resmi yüklenemedi!');
  }
}

export async function downloadMVPPNG(m: Gp2Mvp, notify: (m: string) => void): Promise<void> {
  notify('MVP görseli hazırlanıyor...');
  try {
    const img = await loadImg(ASSETS.mvpTemplate);
    const c = document.createElement('canvas');
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const W = (c.width = img.naturalWidth);
    const H = (c.height = img.naturalHeight);
    ctx.drawImage(img, 0, 0, W, H);
    try {
      const pImg = await loadImg(m.photo || ASSETS.logo);
      const fx = 0.068 * W;
      const fy = 0.415 * H;
      const fw = 0.21 * W;
      const fh = 0.353 * H;
      const sc = Math.max(fw / pImg.width, fh / pImg.height);
      ctx.save();
      ctx.beginPath();
      ctx.rect(fx, fy, fw, fh);
      ctx.clip();
      ctx.drawImage(
        pImg,
        fx + (fw - pImg.width * sc) / 2,
        fy + (fh - pImg.height * sc) / 2,
        pImg.width * sc,
        pImg.height * sc
      );
      ctx.restore();
    } catch {
      // Optional photo fallback
    }
    ctx.fillStyle = 'rgba(10,12,14,0.94)';
    ctx.fillRect(0.31 * W, 0.793 * H, 0.38 * W, 0.056 * H);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFD700';
    ctx.font = `900 ${Math.round(W * 0.022)}px Inter, sans-serif`;
    ctx.fillText(`${m.name}${m.team ? ` · ${m.team}` : ''}`, 0.5 * W, 0.822 * H, 0.36 * W);
    const rows: [string, string, number][] = [
      ['K/D', m.kd || '-', 0.544],
      ['KILLS', m.kills || '-', 0.635],
      ['ADR', m.adr || '-', 0.725],
      ['RATING', m.rating || '-', 0.822],
    ];
    rows.forEach(([lbl, val, yf]) => {
      const y = yf * H;
      ctx.fillStyle = 'rgba(10,12,14,0.92)';
      ctx.fillRect(0.745 * W, y - 0.024 * H, 0.195 * W, 0.048 * H);
      ctx.font = `800 ${Math.round(W * 0.013)}px Inter, sans-serif`;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#d4d4d8';
      ctx.fillText(lbl, 0.758 * W, y);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#FFD700';
      ctx.fillText(String(val), 0.93 * W, y);
    });
    triggerDownload(c.toDataURL('image/png'), `GP2-MVP-${m.saat || '1'}.png`);
  } catch {
    notify('MVP şablon resmi yüklenemedi!');
  }
}

export async function downloadStoryPNG(
  mode: 'scrim' | 'result',
  ev: Gp2Event,
  notify: (m: string) => void
): Promise<void> {
  if (mode === 'result' && !ev.results.length) {
    notify('Result yok.');
    return;
  }
  notify('9:16 Hikaye görseli hazırlanıyor...');
  const c = document.createElement('canvas');
  c.width = 1080;
  c.height = 1920;
  const ctx = c.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#07080d';
  ctx.fillRect(0, 0, 1080, 1920);
  try {
    const bg = await loadImg(ASSETS.splashBg);
    ctx.globalAlpha = 0.22;
    ctx.drawImage(bg, 0, 0, 1080, 1920);
    ctx.globalAlpha = 1;
  } catch {
    // fallback dark background
  }
  const g = ctx.createLinearGradient(0, 0, 0, 1920);
  g.addColorStop(0, 'rgba(8,8,12,.85)');
  g.addColorStop(1, 'rgba(8,8,12,.95)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1080, 1920);
  try {
    const lg = await loadImg(ASSETS.logo);
    ctx.save();
    ctx.beginPath();
    ctx.arc(540, 150, 78, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(lg, 462, 72, 156, 156);
    ctx.restore();
  } catch {
    // logo optional
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = '#FFD700';
  ctx.font = 'bold 44px sans-serif';
  ctx.fillText('GP2 ORGANİZASYON', 540, 280);

  if (mode === 'scrim') {
    const emp: string[] = [];
    for (let i = 1; i <= 25; i++) {
      if (!ev.slots?.[String(i)]) emp.push(`#${i}`);
    }
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 54px sans-serif';
    ctx.fillText(ev.title, 540, 380, 960);
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText(`${ev.map}  ·  ${ev.prize}`, 540, 445, 960);
    ctx.fillStyle = '#ef4444';
    ctx.font = 'bold 58px sans-serif';
    ctx.fillText(emp.length ? `🔥 SON ${emp.length} BOŞ SLOT!` : '🔥 TÜM SLOTLAR DOLU!', 540, 560);
    for (let i = 1; i <= 25; i++) {
      const col = (i - 1) % 2;
      const row = Math.floor((i - 1) / 2);
      const x = col === 0 ? 70 : 555;
      const y = 640 + row * 84;
      const sl = ev.slots?.[String(i)];
      ctx.fillStyle = sl?.reserved
        ? 'rgba(245,158,11,.2)'
        : sl
        ? 'rgba(255,255,255,.08)'
        : 'rgba(16,185,129,.18)';
      ctx.fillRect(x, y, 455, 68);
      ctx.textAlign = 'left';
      ctx.fillStyle = sl?.reserved ? '#FFD700' : sl ? '#fff' : '#34d399';
      ctx.font = 'bold 26px sans-serif';
      ctx.fillText(
        sl ? (sl.reserved ? `#${i} REZERVE` : `#${i} ${sl.team}`) : `#${i} BOŞ - HEMEN KAP`,
        x + 20,
        y + 43,
        415
      );
    }
  } else {
    const sorted = [...ev.results]
      .map((r) => ({ ...r, tot: r.kills + r.placement }))
      .sort((a, b) => b.tot - a.tot || b.wwcd - a.wwcd)
      .slice(0, 10);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 50px sans-serif';
    ctx.fillText(`🏆 ${ev.title} RESULT`, 540, 380, 960);
    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 42px sans-serif';
    ctx.fillText(`ŞAMPİYON: ${sorted[0].team}`, 540, 455, 960);
    sorted.forEach((r, i) => {
      const y = 530 + i * 110;
      ctx.fillStyle = i === 0 ? 'rgba(245,158,11,.25)' : 'rgba(255,255,255,.07)';
      ctx.fillRect(70, y, 940, 90);
      ctx.textAlign = 'left';
      ctx.fillStyle = i === 0 ? '#FFD700' : '#fff';
      ctx.font = 'bold 32px sans-serif';
      ctx.fillText(`#${i + 1}  ${r.team}`, 100, y + 56, 480);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#fbbf24';
      ctx.fillText(`${r.wwcd}W · ${r.kills}K · ${r.tot} P`, 980, y + 56);
    });
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = '#a1a1aa';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText('gp2organizasyon.vercel.app', 540, 1855);
  triggerDownload(c.toDataURL('image/png'), `GP2-Story-${mode}.png`);
}

export async function downloadAssetPNG(src: string, filename: string, w: number, h: number, notify: (m: string) => void): Promise<void> {
  try {
    const img = await loadImg(src);
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#08080b';
    ctx.fillRect(0, 0, w, h);
    const sc = Math.max(w / img.width, h / img.height);
    ctx.drawImage(img, (w - img.width * sc) / 2, (h - img.height * sc) / 2, img.width * sc, img.height * sc);
    triggerDownload(c.toDataURL('image/png'), filename);
    notify(`${filename} indirildi!`);
  } catch {
    notify('Görsel indirilemedi.');
  }
}
