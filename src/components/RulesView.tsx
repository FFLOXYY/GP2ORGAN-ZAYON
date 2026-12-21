export function RulesView() {
  return (
    <div className="max-w-4xl mx-auto px-4 py-10">
      <div className="mb-6">
        <div className="text-xs font-bold text-red-400 uppercase tracking-widest mb-1">
          GP2 DİSİPLİN & CEZA SİSTEMİ
        </div>
        <h2 className="font-display font-bold text-3xl sm:text-4xl">Turnuva & Scrim Kuralları</h2>
      </div>

      <div className="p-4 rounded-2xl bg-red-600/15 border border-red-500/40 text-sm text-red-200 font-bold mb-6">
        ⚠️ Aşağıdaki kurallara uymayan takımlara ve oyunculara kesinlikle ban işlemi uygulanır!
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6">
        <div className="gp2-card p-4 border-orange-500/40 flex justify-between items-center gap-3">
          <div>
            <div className="font-bold">Scrim&apos;e Katılmama</div>
            <div className="text-xs opacity-70">Slot alıp maça gelmeme</div>
          </div>
          <span className="px-3 py-1 rounded-lg bg-orange-500/20 text-orange-300 font-bold text-xs shrink-0">
            2 GÜN BAN
          </span>
        </div>

        <div className="gp2-card p-4 border-amber-500/40 flex justify-between items-center gap-3">
          <div>
            <div className="font-bold">Yasaklı Öğe Kullanma</div>
            <div className="text-xs opacity-70">Yasaklı silah/eşya ihlali</div>
          </div>
          <span className="px-3 py-1 rounded-lg bg-amber-500/20 text-amber-300 font-bold text-xs shrink-0">
            1 GÜN BAN
          </span>
        </div>

        <div className="gp2-card p-4 border-red-500/40 flex justify-between items-center gap-3">
          <div>
            <div className="font-bold">Adminlere Küfür</div>
            <div className="text-xs opacity-70">Yönetime hakaret/saygısızlık</div>
          </div>
          <span className="px-3 py-1 rounded-lg bg-red-600 text-white font-bold text-xs shrink-0">
            PERMA BAN
          </span>
        </div>

        <div className="gp2-card p-4 border-red-500/40 flex justify-between items-center gap-3">
          <div>
            <div className="font-bold">Ailevi Küfür</div>
            <div className="text-xs opacity-70">Ailevi değerlere hakaret</div>
          </div>
          <span className="px-3 py-1 rounded-lg bg-red-600 text-white font-bold text-xs shrink-0">
            PERMA BAN
          </span>
        </div>

        <div className="gp2-card p-4 border-red-500/40 flex justify-between items-center gap-3 sm:col-span-2">
          <div>
            <div className="font-bold">Hile / Config / Emülatör Kullanma</div>
            <div className="text-xs opacity-70">3. parti yazılım ve teaming dahil</div>
          </div>
          <span className="px-3 py-1 rounded-lg bg-red-600 text-white font-bold text-xs shrink-0">
            PERMA BAN
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="gp2-card p-5 space-y-2 text-xs leading-relaxed opacity-90">
          <h3 className="font-display font-bold text-xl mb-2">Genel Kurallar</h3>
          <p>• Slot alımları maç başlamadan <strong>30 dakika önce</strong> otomatik kapanır.</p>
          <p>• Herkes kendi aldığı slot numarasına geçmelidir.</p>
          <p>• Oda ID & Şifre belirlenen saatte <strong>🔑 Pass</strong> alanında açılır.</p>
          <p>• İtirazlar ekran kaydı ile 30 dk içinde yönetime iletilmelidir.</p>
        </div>

        <div className="gp2-card p-5">
          <h3 className="font-display font-bold text-xl mb-2">Resmi Puanlama</h3>
          <div className="grid grid-cols-4 gap-2 text-center text-xs">
            <div className="p-2 rounded bg-amber-500/20 font-bold text-amber-300">1. = 10P</div>
            <div className="p-2 rounded bg-white/5 gp2-surface-soft">2. = 6P</div>
            <div className="p-2 rounded bg-white/5 gp2-surface-soft">3. = 5P</div>
            <div className="p-2 rounded bg-white/5 gp2-surface-soft">4. = 4P</div>
            <div className="p-2 rounded bg-white/5 gp2-surface-soft">5. = 3P</div>
            <div className="p-2 rounded bg-white/5 gp2-surface-soft">6. = 2P</div>
            <div className="p-2 rounded bg-white/5 gp2-surface-soft">7-8. = 1P</div>
            <div className="p-2 rounded bg-red-600/25 font-bold text-red-300">Kill = +1P</div>
          </div>
        </div>
      </div>
    </div>
  );
}
