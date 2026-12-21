import { FormEvent, useState } from 'react';
import { Gp2State, Gp2Team } from '../types';
import { banLeft, findMyTeam, getDevId, isBanned, normIg } from '../utils';

interface TeamsViewProps {
  state: Gp2State;
  isAdmin: boolean;
  updateRemote: (fn: (st: Gp2State) => boolean | void) => Promise<boolean>;
  notify: (m: string) => void;
  onOpenTeamStats: (name: string) => void;
}

export function TeamsView({
  state,
  isAdmin,
  updateRemote,
  notify,
  onOpenTeamStats,
}: TeamsViewProps) {
  const [name, setName] = useState('');
  const [tag, setTag] = useState('');
  const [captain, setCaptain] = useState('');
  const [search, setSearch] = useState('');

  const myTeam = findMyTeam(state.teams);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    const igC = normIg(captain);
    if (!igC) {
      notify('Instagram yaz!');
      return;
    }
    const newTeam: Gp2Team = {
      id: `tm-${Date.now()}`,
      name: name.trim().toUpperCase(),
      tag: tag.trim().toUpperCase(),
      captain: `@${igC}`,
      deviceId: isAdmin ? '' : getDevId(),
      color: 'from-red-600 to-red-900',
      verified: false,
      roster: [],
    };
    const ok = await updateRemote((st) => {
      if (!isAdmin && findMyTeam(st.teams)) {
        notify('Her cihaz/Instagram sadece 1 takım kurabilir!');
        return false;
      }
      if (st.teams.some((x) => x.name === newTeam.name || normIg(x.captain) === igC)) {
        notify('Bu takım adı veya Instagram zaten kayıtlı!');
        return false;
      }
      st.teams.unshift(newTeam);
      if (!isAdmin) {
        localStorage.setItem('gp2_my_team_id', newTeam.id);
        localStorage.setItem('gp2_my_ig', igC);
      }
      return true;
    });
    if (ok) {
      setName('');
      setTag('');
      setCaptain('');
      notify('Takım oluşturuldu!');
    }
  }

  const q = search.trim().toLocaleLowerCase('tr-TR');
  const filteredTeams = state.teams.filter((t) => {
    if (!q) return true;
    return `${t.name} ${t.tag} ${t.captain}`.toLocaleLowerCase('tr-TR').includes(q);
  });

  return (
    <div className="max-w-5xl mx-auto px-4 py-10">
      <h2 className="font-display font-bold text-3xl mb-4">Takım Oluştur</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
        <div className="gp2-card p-5">
          {myTeam && !isAdmin ? (
            <div className="p-4 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-xs text-emerald-200 leading-relaxed">
              ✔ Kayıtlı takımın: <strong>{myTeam.name} [{myTeam.tag}]</strong>
              <br />
              Her cihaz/hesaptan sadece 1 takım oluşturulabilir.
            </div>
          ) : (
            <form onSubmit={handleCreate} className="space-y-3">
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                placeholder="Takım Adı *"
                className="gp2-inp"
              />
              <input
                value={tag}
                onChange={(e) => setTag(e.target.value)}
                required
                maxLength={5}
                placeholder="Takım Tagı *"
                className="gp2-inp uppercase"
              />
              <input
                value={captain}
                onChange={(e) => setCaptain(e.target.value)}
                required
                placeholder="Instagram (@kullaniciadi) *"
                className="gp2-inp"
              />
              <button type="submit" className="gp2-btn bg-amber-500 text-black w-full py-3">
                Takımı Kaydet (1 Cihaz = 1 Takım)
              </button>
            </form>
          )}
        </div>

        <div className="gp2-card p-5 flex flex-col justify-between">
          <div>
            <div className="text-xs opacity-65 mb-2">ÖNİZLEME</div>
            <div className="rounded-2xl p-5 bg-gradient-to-br from-red-600 to-red-900 border border-white/20">
              <span className="px-2 py-0.5 rounded bg-black/40 text-xs font-bold text-white">
                [{(tag.trim() || 'TAG').toUpperCase()}]
              </span>
              <div className="font-display font-bold text-3xl mt-2 text-white">
                {(name.trim() || 'TAKIM ADINIZ').toUpperCase()}
              </div>
              <div className="text-xs text-white/80">Instagram: {captain.trim() || '-'}</div>
            </div>
          </div>
          <p className="text-xs opacity-70 mt-3">Her cihaz/Instagram sadece 1 takım oluşturabilir.</p>
        </div>
      </div>

      <h3 className="font-display font-bold text-2xl mb-3">Kayıtlı Takımlar</h3>
      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="🔍 Takım adı, Tag veya @Instagram ara..."
        className="gp2-inp mb-4"
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredTeams.map((t) => {
          const banned = isBanned(t);
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onOpenTeamStats(t.name)}
              className={`gp2-card p-4 text-left cursor-pointer ${
                banned ? '!border-red-500/50 opacity-80' : ''
              }`}
            >
              <div
                className={`rounded-xl p-4 bg-gradient-to-br ${t.color || 'from-red-600 to-red-900'}`}
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="px-2 py-0.5 rounded bg-black/40 text-[11px] font-bold text-white">
                    [{t.tag}]
                  </span>
                  {t.verified && <span className="text-amber-300 font-bold text-xs">✔</span>}
                  {banned && (
                    <span className="px-2 py-0.5 rounded bg-red-600 text-[10px] font-bold text-white">
                      🚫 BANLI ({banLeft(t)})
                    </span>
                  )}
                </div>
                <div className="font-display font-bold text-2xl mt-1 text-white">{t.name}</div>
                <div className="text-xs text-white/80">Instagram: {t.captain}</div>
              </div>
            </button>
          );
        })}
        {filteredTeams.length === 0 && (
          <div className="col-span-full text-center text-xs opacity-60 py-6">
            Aramaya uygun takım bulunamadı.
          </div>
        )}
      </div>
    </div>
  );
}
