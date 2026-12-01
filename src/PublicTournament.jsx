
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from './supabase';
import { Trophy, Radio, RefreshCw, CalendarDays, MapPin, Target, Users, MonitorPlay } from 'lucide-react';

export default function PublicTournament({ token }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [updatedAt, setUpdatedAt] = useState(null);
  const [selectedMatchId, setSelectedMatchId] = useState(null);
  const [matchFilter, setMatchFilter] = useState('all');
  const [tvMode, setTvMode] = useState(false);

  const load = useCallback(async (silent = false) => {
    if (!token) return;
    if (!silent) setLoading(true);
    const { data: result, error: requestError } = await supabase.rpc('sp_get_public_tournament', { p_token: token });
    if (requestError) {
      setError(requestError.message || 'Turnaj sa nepodarilo načítať.');
      setData(null);
    } else if (!result?.tournament) {
      setError('Tento verejný odkaz je neplatný alebo jeho platnosť vypršala.');
      setData(null);
    } else {
      setError('');
      setData(result);
      setUpdatedAt(new Date());
    }
    setLoading(false);
  }, [token]);

  useEffect(() => {
    load();
    const timer = window.setInterval(() => load(true), 5000);
    return () => window.clearInterval(timer);
  }, [load]);

  const playerNames = useMemo(() => {
    const map = {};
    (data?.registrations || []).forEach(p => { map[p.player_id] = p.name || p.nickname || 'Hráč'; });
    (data?.matches || []).forEach(m => {
      if (m.player1_id && m.player1_name) map[m.player1_id] = m.player1_name;
      if (m.player2_id && m.player2_name) map[m.player2_id] = m.player2_name;
      if (m.winner_id && m.winner_name) map[m.winner_id] = m.winner_name;
    });
    return map;
  }, [data]);

  const standings = useMemo(() => (data?.groups || []).map(group => {
    const rows = (data?.registrations || []).filter(r => r.group_id === group.id).map(r => ({
      player_id: r.player_id,
      name: r.name || r.nickname || 'Hráč',
      played: 0,
      wins: 0,
      losses: 0,
      points: 0,
      legsFor: 0,
      legsAgainst: 0,
    }));
    const byId = Object.fromEntries(rows.map(r => [r.player_id, r]));
    (data?.matches || [])
      .filter(m => m.group_id === group.id && ['completed', 'finished'].includes(String(m.status || '').toLowerCase()) && m.winner_id)
      .forEach(m => {
        const a = byId[m.player1_id], b = byId[m.player2_id];
        if (!a || !b) return;
        a.played++;
        b.played++;
        a.legsFor += Number(m.score1 || 0);
        a.legsAgainst += Number(m.score2 || 0);
        b.legsFor += Number(m.score2 || 0);
        b.legsAgainst += Number(m.score1 || 0);
        if (m.winner_id === a.player_id) {
          a.wins++;
          a.points += 2;
          b.losses++;
        } else if (m.winner_id === b.player_id) {
          b.wins++;
          b.points += 2;
          a.losses++;
        }
      });
    rows.sort((a, b) =>
      b.points - a.points ||
      b.wins - a.wins ||
      (b.legsFor - b.legsAgainst) - (a.legsFor - a.legsAgainst) ||
      a.name.localeCompare(b.name, 'sk')
    );
    return { ...group, rows };
  }), [data]);

  const matches = data?.matches || [];
  const selectedMatch = matches.find(m => String(m.id) === String(selectedMatchId)) || null;
  const isForfeit = m => m?.is_forfeit === true || m?.is_forfeit === 'true';
  const winnerName = m =>
    m?.winner_name ||
    (m?.winner_id === m?.player1_id
      ? (m?.player1_name || playerNames[m?.player1_id])
      : m?.winner_id === m?.player2_id
        ? (m?.player2_name || playerNames[m?.player2_id])
        : null) ||
    'určený víťaz';
  const isCompleted = m => ['completed', 'finished'].includes(String(m.status || '').toLowerCase());
  const isLive = m =>
    ['ongoing', 'playing'].includes(String(m.status || '').toLowerCase()) ||
    String(m.live_status || '').toLowerCase() === 'playing';
  const scoreDisplay1 = m => isLive(m) ? (m.live_remaining1 ?? m.score1 ?? '–') : (m.score1 ?? '–');
  const scoreDisplay2 = m => isLive(m) ? (m.live_remaining2 ?? m.score2 ?? '–') : (m.score2 ?? '–');
  const legsDisplay1 = m => isLive(m) ? (m.live_legs1 ?? 0) : (m.score1 ?? 0);
  const legsDisplay2 = m => isLive(m) ? (m.live_legs2 ?? 0) : (m.score2 ?? 0);
  const completed = matches.filter(isCompleted);
  const live = matches.filter(isLive);
  const waiting = matches.filter(m => !isCompleted(m) && !isLive(m));
  const boardCount = Math.max(0, Math.min(128, Math.floor(Number(data?.tournament?.board_count) || 0)));
  const boardOverview = useMemo(() => {
    const byBoard = new Map();
    matches.forEach(match => {
      const number = Number(match.board_number);
      if (!Number.isInteger(number) || number < 1 || number > boardCount || isCompleted(match)) return;
      if (!byBoard.has(number)) byBoard.set(number, []);
      byBoard.get(number).push(match);
    });

    return Array.from({ length: boardCount }, (_, index) => {
      const number = index + 1;
      const assigned = byBoard.get(number) || [];
      const liveMatch = assigned.find(isLive) || null;
      const match = liveMatch || assigned[0] || null;
      return {
        number,
        match,
        assignedCount: assigned.length,
        status: liveMatch ? 'live' : assigned.length ? 'assigned' : 'free',
      };
    });
  }, [matches, boardCount]);
  const unassignedWaiting = waiting.filter(m => !Number(m.board_number));
  const filteredMatches = matches.filter(m =>
    matchFilter === 'live' ? isLive(m) :
    matchFilter === 'completed' ? isCompleted(m) :
    matchFilter === 'waiting' ? !isCompleted(m) && !isLive(m) : true
  );
  const rounds = [...new Set(
    matches.filter(m => !m.group_id).map(m => Number(m.round_number)).filter(Number.isFinite)
  )].sort((a, b) => a - b);

  const roundName = n =>
    n === Math.max(...rounds) && rounds.length
      ? 'Finále'
      : rounds.length && n === rounds[rounds.length - 1] - 1
        ? 'Semifinále'
        : `Kolo ${n}`;

  if (loading && !data) {
    return <div className="pt-page"><div className="pt-state">Načítavam verejný turnaj…</div></div>;
  }

  if (error && !data) {
    return (
      <div className={`pt-page${tvMode ? ' pt-tv-mode' : ''}`}>
        <div className="pt-state">
          <Trophy size={30} />
          <h1>Šípky Pro</h1>
          <p>{error}</p>
        </div>
      </div>
    );
  }

  const t = data.tournament;
  const publicUrl = typeof window !== 'undefined' ? window.location.href : '';
  const qrImageUrl = publicUrl
    ? `https://api.qrserver.com/v1/create-qr-code/?size=320x320&margin=12&data=${encodeURIComponent(publicUrl)}`
    : '';

  return (
    <div className={`pt-page${tvMode ? ' pt-tv-mode' : ''}`}>
      <header className="pt-header">
        <div className="pt-brand">
          <span>SP</span>
          <div>
            <b>ŠÍPKY PRO</b>
            <small>VEREJNÉ SLEDOVANIE TURNAJA</small>
          </div>
        </div>
        <div className="pt-live">
          <i /> LIVE PRENOS
          <button onClick={() => load()} title="Obnoviť">
            <RefreshCw size={16} />
          </button>
          <button
            type="button"
            className="pt-tv-toggle"
            onClick={() => setTvMode(value => !value)}
            aria-pressed={tvMode}
            title={tvMode ? 'Vypnúť TV režim' : 'Zapnúť TV režim'}
          >
            <MonitorPlay size={16} />
            <span>{tvMode ? 'Bežné zobrazenie' : 'TV režim'}</span>
          </button>
        </div>
      </header>

      <main className="pt-main">
        <section className="pt-hero">
          <div className="pt-kicker">TURNAJOVÉ CENTRUM</div>
          <h1>{t.name}</h1>
          <div className="pt-meta">
            {t.event_date && <span><CalendarDays size={15} />{t.event_date} {t.start_time || ''}</span>}
            {t.location && <span><MapPin size={15} />{t.location}</span>}
            <span><Users size={15} />{data.registrations?.length || 0} hráčov</span>
            <span><Target size={15} />{t.board_count || '–'} terčov</span>
          </div>
          <div className="pt-stats">
            <div><strong>{matches.length}</strong><span>Zápasov</span></div>
            <div><strong>{completed.length}</strong><span>Ukončených</span></div>
            <div><strong>{live.length}</strong><span>Práve sa hrá</span></div>
            <div><strong>{Math.max(0, matches.length - completed.length - live.length)}</strong><span>Čaká na hru</span></div>
          </div>
        </section>

        <section className="pt-section pt-qr-section">
          <div className="pt-qr-card pt-qr-print">
            <div className="pt-qr-copy">
              <span className="pt-kicker">JEDEN ODKAZ PRE VŠETKÝCH</span>
              <h2>QR kód turnaja</h2>
              <p>Naskenuj QR kód mobilom a otvoríš verejné centrum turnaja s programom, výsledkami a živými zápasmi.</p>
              <div className="pt-qr-actions">
                <button type="button" onClick={() => window.print()}>Vytlačiť QR kód</button>
                <button type="button" onClick={() => navigator.clipboard?.writeText(publicUrl)}>Kopírovať odkaz</button>
              </div>
              <small className="pt-qr-url">{publicUrl}</small>
            </div>
            <div className="pt-qr-image-wrap">
              {qrImageUrl ? <img src={qrImageUrl} alt={`QR kód turnaja ${t.name}`} /> : <span>QR kód nie je dostupný</span>}
              <b>ŠÍPKY PRO · {t.name}</b>
            </div>
          </div>
        </section>

        {boardCount > 0 && (
          <section className="pt-section pt-boards-section">
            <h2><Target size={19} /> Prehľad terčov</h2>
            <div className="pt-board-summary">
              <span><i className="pt-board-dot live" /> {boardOverview.filter(b => b.status === 'live').length} LIVE</span>
              <span><i className="pt-board-dot assigned" /> {boardOverview.filter(b => b.status === 'assigned').length} Pridelené</span>
              <span><i className="pt-board-dot free" /> {boardOverview.filter(b => b.status === 'free').length} Voľné</span>
            </div>
            <div className="pt-board-grid">
              {boardOverview.map(board => (
                <article className={`pt-board-card pt-board-${board.status}`} key={board.number}>
                  <div className="pt-board-card-top">
                    <strong>TERČ {board.number}</strong>
                    <span>{board.status === 'live' ? 'LIVE' : board.status === 'assigned' ? 'PRIDELENÝ' : 'VOĽNÝ'}</span>
                  </div>
                  {board.match ? (
                    <>
                      <div className="pt-board-players">
                        <b>{board.match.player1_name || playerNames[board.match.player1_id] || 'Čaká na hráča'}</b>
                        <small>vs</small>
                        <b>{board.match.player2_name || playerNames[board.match.player2_id] || 'Čaká na hráča'}</b>
                      </div>
                      <div className="pt-board-match-bottom">
                        <span>{board.status === 'live' ? 'Práve sa hrá' : 'Čaká na spustenie'}</span>
                        <strong>{isLive(board.match) ? `Body ${scoreDisplay1(board.match)} : ${scoreDisplay2(board.match)} · Legy ${legsDisplay1(board.match)} : ${legsDisplay2(board.match)}` : `${scoreDisplay1(board.match)} : ${scoreDisplay2(board.match)}`}</strong>
                      </div>
                      {board.assignedCount > 1 && (
                        <small className="pt-board-conflict">Pozor: na tento terč je pridelených {board.assignedCount} neukončených zápasov.</small>
                      )}
                    </>
                  ) : (
                    <p>Terč je momentálne voľný</p>
                  )}
                </article>
              ))}
            </div>
            {unassignedWaiting.length > 0 && (
              <p className="pt-board-unassigned">
                {unassignedWaiting.length} čakajúcich {unassignedWaiting.length === 1 ? 'zápas' : 'zápasov'} zatiaľ nemá pridelený terč.
              </p>
            )}
          </section>
        )}

        {live.length > 0 && (
          <section className="pt-section">
            <h2><Radio size={19} /> Práve sa hrá</h2>
            <div className="pt-match-grid">
              {live.map(m => (
                <article
                  className="pt-match pt-match-live pt-clickable"
                  key={m.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedMatchId(m.id)}
                  onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelectedMatchId(m.id); } }}
                  aria-label={`Otvoriť detail zápasu ${m.player1_name || 'hráč 1'} proti ${m.player2_name || 'hráč 2'}`}
                >
                  <div className="pt-match-top">
                    <span>TERČ {m.board_number || '–'}</span>
                    <b>LIVE</b>
                  </div>
                  <div className="pt-player">
                    <strong>{m.player1_name || playerNames[m.player1_id] || 'Hráč 1'}</strong>
                    <em>{m.live_remaining1 ?? m.score1 ?? '–'}</em>
                  </div>
                  <div className="pt-player">
                    <strong>{m.player2_name || playerNames[m.player2_id] || 'Hráč 2'}</strong>
                    <em>{m.live_remaining2 ?? m.score2 ?? '–'}</em>
                  </div>
                  <footer>Legy {m.live_legs1 ?? m.score1 ?? 0} : {m.live_legs2 ?? m.score2 ?? 0}</footer>
                </article>
              ))}
            </div>
          </section>
        )}

        {standings.length > 0 && (
          <section className="pt-section">
            <h2><Users size={19} /> Skupinové tabuľky</h2>
            <div className="pt-groups">
              {standings.map(g => (
                <article className="pt-panel" key={g.id}>
                  <h3>{g.name}</h3>
                  <div className="pt-table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>#</th><th>Hráč</th><th>Z</th><th>V</th><th>Body</th><th>Legy</th>
                        </tr>
                      </thead>
                      <tbody>
                        {g.rows.map((r, i) => (
                          <tr key={r.player_id}>
                            <td>{i + 1}</td>
                            <td>{r.name}</td>
                            <td>{r.played}</td>
                            <td>{r.wins}</td>
                            <td><b>{r.points}</b></td>
                            <td>{r.legsFor}:{r.legsAgainst}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </article>
              ))}
            </div>
            {matches.some(m => m.group_id && isForfeit(m)) && (
              <p className="pt-forfeit-note">
                Kontumované zápasy sa započítavajú do tabuľky podľa potvrdeného víťaza. Skóre legov zobrazuje iba skutočne uložený výsledok.
              </p>
            )}
          </section>
        )}

        {rounds.length > 0 && (
          <section className="pt-section">
            <h2><Trophy size={19} /> Playoff pavúk</h2>
            <div className="pt-rounds">
              {rounds.map(n => (
                <div className="pt-round" key={n}>
                  <h3>{roundName(n)}</h3>
                  {matches
                    .filter(m => !m.group_id && Number(m.round_number) === n)
                    .sort((a, b) => Number(a.match_number) - Number(b.match_number))
                    .map(m => (
                      <article
                        className="pt-bracket-match pt-clickable"
                        key={m.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => setSelectedMatchId(m.id)}
                        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelectedMatchId(m.id); } }}
                      >
                        <div className={m.winner_id === m.player1_id ? 'winner' : ''}>
                          {m.player1_name || playerNames[m.player1_id] || 'Čaká na postup'}
                          <b>{m.score1 ?? 0}</b>
                        </div>
                        <div className={m.winner_id === m.player2_id ? 'winner' : ''}>
                          {m.player2_name || playerNames[m.player2_id] || 'Čaká na postup'}
                          <b>{m.score2 ?? 0}</b>
                        </div>
                        <small>
                          {isForfeit(m)
                            ? `KONTUMÁCIA · Víťaz: ${winnerName(m)}${m.forfeit_reason ? ` · Dôvod: ${m.forfeit_reason}` : ''}`
                            : ['completed', 'finished'].includes(String(m.status).toLowerCase())
                              ? 'Ukončené'
                              : m.status === 'ongoing'
                                ? 'Prebieha'
                                : `Terč ${m.board_number || '–'}`}
                        </small>
                      </article>
                    ))}
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="pt-section">
          <h2><Target size={19} /> Program a výsledky zápasov</h2>
          <div className="pt-panel pt-schedule">
            <div className="pt-match-filters" role="group" aria-label="Filtrovať zápasy podľa stavu">
              {[
                ['all', 'Všetky', matches.length],
                ['live', 'LIVE', live.length],
                ['waiting', 'Čakajúce', waiting.length],
                ['completed', 'Ukončené', completed.length],
              ].map(([key, label, count]) => (
                <button
                  type="button"
                  key={key}
                  className={matchFilter === key ? 'active' : ''}
                  aria-pressed={matchFilter === key}
                  onClick={() => setMatchFilter(key)}
                >
                  {label} <span>{count}</span>
                </button>
              ))}
            </div>
            {filteredMatches
              .slice()
              .sort((a, b) =>
                Number(a.round_number || 0) - Number(b.round_number || 0) ||
                Number(a.match_number || 0) - Number(b.match_number || 0)
              )
              .map(m => (
                <div
                  className="pt-schedule-row pt-clickable"
                  key={m.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedMatchId(m.id)}
                  onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelectedMatchId(m.id); } }}
                >
                  <span className="pt-board">{m.board_number ? `Terč ${m.board_number}` : 'Bez terča'}</span>
                  <div>
                    <b>{m.player1_name || playerNames[m.player1_id] || 'Čaká na hráča'}</b>
                    <small>vs</small>
                    <b>{m.player2_name || playerNames[m.player2_id] || 'Čaká na hráča'}</b>
                  </div>
                  <strong>{`${scoreDisplay1(m)} : ${scoreDisplay2(m)}`}</strong>
                  <span className="pt-status" title={isForfeit(m) && m.forfeit_reason ? `Dôvod: ${m.forfeit_reason}` : undefined}>
                    {isForfeit(m)
                      ? `KONTUMÁCIA · Víťaz: ${winnerName(m)}`
                      : ['completed', 'finished'].includes(String(m.status).toLowerCase())
                        ? 'Koniec'
                        : m.live_status === 'playing'
                          ? 'LIVE'
                          : m.status === 'ongoing'
                            ? 'Prebieha'
                            : 'Naplánované'}
                  </span>
                </div>
              ))}
            {!matches.length && <p className="pt-empty">Zápasy zatiaľ neboli vytvorené.</p>}
            {!!matches.length && !filteredMatches.length && (
              <p className="pt-empty">V tejto kategórii momentálne nie sú žiadne zápasy.</p>
            )}
          </div>
        </section>

        {selectedMatch && (
          <div className="pt-modal-backdrop" onClick={() => setSelectedMatchId(null)}>
            <section
              className="pt-modal"
              role="dialog"
              aria-modal="true"
              aria-label="Detail zápasu"
              onClick={e => e.stopPropagation()}
            >
              <div className="pt-modal-head">
                <div>
                  <span className="pt-kicker">DETAIL ZÁPASU</span>
                  <h2>{selectedMatch.player1_name || playerNames[selectedMatch.player1_id] || 'Hráč 1'} vs {selectedMatch.player2_name || playerNames[selectedMatch.player2_id] || 'Hráč 2'}</h2>
                </div>
                <button className="pt-modal-close" onClick={() => setSelectedMatchId(null)} aria-label="Zavrieť detail">×</button>
              </div>
              <div className="pt-modal-board">
                <div>
                  <small>{selectedMatch.player1_name || playerNames[selectedMatch.player1_id] || 'Hráč 1'}</small>
                  <strong>{scoreDisplay1(selectedMatch)}</strong>
                  <span>{isLive(selectedMatch) ? 'ZOSTÁVAJÚCE BODY' : 'VÝSLEDOK'}</span>
                </div>
                <div>
                  <small>{selectedMatch.player2_name || playerNames[selectedMatch.player2_id] || 'Hráč 2'}</small>
                  <strong>{scoreDisplay2(selectedMatch)}</strong>
                  <span>{isLive(selectedMatch) ? 'ZOSTÁVAJÚCE BODY' : 'VÝSLEDOK'}</span>
                </div>
              </div>
              <div className="pt-modal-info">
                <div><small>LEGY</small><b>{legsDisplay1(selectedMatch)} : {legsDisplay2(selectedMatch)}</b></div>
                <div><small>TERČ</small><b>{selectedMatch.board_number || '–'}</b></div>
                <div><small>STAV</small><b>{selectedMatch.live_status === 'playing' || ['ongoing', 'playing'].includes(String(selectedMatch.status || '').toLowerCase()) ? 'PREBIEHA' : ['completed', 'finished'].includes(String(selectedMatch.status || '').toLowerCase()) ? 'UKONČENÝ' : 'NAPLÁNOVANÝ'}</b></div>
              </div>
              <p className="pt-modal-note">
                Tento detail sa obnovuje spolu s turnajovým centrom každých 5 sekúnd.
                Verejný turnajový prehľad neposkytuje históriu jednotlivých návštev; tá zostáva dostupná v samostatnom verejnom detaile zápasu.
              </p>
            </section>
          </div>
        )}

        <footer className="pt-footer">
          Automaticky aktualizované každých 5 sekúnd · {updatedAt ? `Posledná aktualizácia ${updatedAt.toLocaleTimeString('sk-SK')}` : ''}
          <br />Šípky Pro – turnajové centrum
        </footer>
      </main>

      <style>{`
        .pt-page{min-height:100vh;background:#080f1c;color:#f8fafc;font-family:Inter,system-ui,sans-serif}
        .pt-tv-toggle{display:flex;align-items:center;gap:7px;border:1px solid #475569;background:#17263b;color:#e2e8f0;border-radius:9px;padding:8px 11px;font-size:11px;font-weight:800;cursor:pointer}
        .pt-tv-toggle[aria-pressed="true"]{background:#5b21b6;border-color:#a78bfa;color:#fff}
        .pt-tv-mode .pt-header{height:76px;padding-left:28px;padding-right:28px}
        .pt-tv-mode .pt-main{width:min(1800px,100%);padding:24px 28px 50px}
        .pt-tv-mode .pt-qr-section{display:none}
        .pt-tv-mode .pt-hero{padding:34px}
        .pt-tv-mode .pt-hero h1{font-size:clamp(38px,4vw,60px)}
        .pt-tv-mode .pt-stats strong{font-size:34px}
        .pt-tv-mode .pt-stats span{font-size:13px}
        .pt-tv-mode .pt-section{margin-top:36px}
        .pt-tv-mode .pt-section h2{font-size:27px}
        .pt-tv-mode .pt-match-grid{grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:18px}
        .pt-tv-mode .pt-board-grid{grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:16px}
        .pt-tv-mode .pt-board-card{padding:22px}
        .pt-tv-mode .pt-board-card-top strong{font-size:20px}
        .pt-tv-mode .pt-board-card-top span{font-size:12px}
        .pt-tv-mode .pt-board-players b{font-size:18px}
        .pt-tv-mode .pt-board-match-bottom{font-size:13px}
        .pt-tv-mode .pt-board-match-bottom strong{font-size:22px}

        .pt-tv-mode .pt-match{padding:24px}
        .pt-tv-mode .pt-match-top{font-size:13px}
        .pt-tv-mode .pt-player strong{font-size:20px}
        .pt-tv-mode .pt-player em{font-size:38px}
        .pt-tv-mode .pt-match footer{font-size:14px}
        .pt-tv-mode .pt-schedule{padding:0 24px}
        .pt-tv-mode .pt-schedule-row{grid-template-columns:110px minmax(0,1fr) 90px 130px;gap:18px;padding:18px 0;font-size:16px}
        .pt-tv-mode .pt-board,.pt-tv-mode .pt-status{font-size:13px}
        .pt-tv-mode .pt-schedule-row>strong{font-size:20px}
        .pt-tv-mode .pt-match-filters button{font-size:13px;padding:10px 15px}
        .pt-tv-mode .pt-round{min-width:280px}
        .pt-tv-mode .pt-bracket-match{padding:16px}
        .pt-tv-mode .pt-bracket-match div{font-size:15px}
        .pt-tv-mode .pt-bracket-match small{font-size:12px}
        .pt-tv-mode .pt-panel{padding:22px}
        .pt-tv-mode table{font-size:15px}
        .pt-tv-mode th,.pt-tv-mode td{padding:12px 10px}
        .pt-board-summary{display:flex;gap:16px;flex-wrap:wrap;margin:-3px 0 14px;color:#cbd5e1;font-size:11px;font-weight:800}
        .pt-board-summary span{display:flex;align-items:center;gap:7px}
        .pt-board-dot{width:9px;height:9px;border-radius:50%;display:inline-block}
        .pt-board-dot.live{background:#22c55e;box-shadow:0 0 9px #22c55e88}
        .pt-board-dot.assigned{background:#f59e0b}
        .pt-board-dot.free{background:#64748b}
        .pt-board-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:12px}
        .pt-board-card{min-width:0;padding:16px;border:1px solid #334155;border-radius:14px;background:#111e31}
        .pt-board-live{border-color:#16a34a99;background:linear-gradient(145deg,#123326,#111e31)}
        .pt-board-assigned{border-color:#b4530988}
        .pt-board-card-top{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px}
        .pt-board-card-top strong{font-size:15px;letter-spacing:.08em}
        .pt-board-card-top span{font-size:9px;font-weight:900;letter-spacing:.1em;color:#94a3b8}
        .pt-board-live .pt-board-card-top span{color:#86efac}
        .pt-board-assigned .pt-board-card-top span{color:#fbbf24}
        .pt-board-players{display:flex;flex-direction:column;gap:5px;min-height:54px}
        .pt-board-players b{font-size:13px;overflow-wrap:anywhere}
        .pt-board-players small{font-size:9px;color:#64748b}
        .pt-board-match-bottom{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:12px;padding-top:10px;border-top:1px solid #334155;color:#94a3b8;font-size:10px}
        .pt-board-match-bottom strong{color:#c4b5fd;font-size:17px}
        .pt-board-card>p{margin:18px 0 5px;color:#94a3b8;font-size:12px}
        .pt-board-unassigned{margin:12px 2px 0;color:#fbbf24;font-size:11px}
        .pt-board-conflict{display:block;margin-top:9px;color:#fca5a5;font-size:10px;line-height:1.4}
        .pt-header{height:68px;padding:0 clamp(16px,4vw,48px);display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #263449;background:#0b1525;position:sticky;top:0;z-index:5}
        .pt-brand{display:flex;align-items:center;gap:12px}
        .pt-brand>span{display:grid;place-items:center;width:38px;height:38px;border-radius:12px;background:linear-gradient(135deg,#7c3aed,#2563eb);font-weight:900}
        .pt-brand b,.pt-brand small{display:block;letter-spacing:.1em}
        .pt-brand small{font-size:9px;color:#94a3b8;margin-top:3px}
        .pt-live{display:flex;align-items:center;gap:8px;color:#86efac;font-size:11px;font-weight:800;letter-spacing:.1em}
        .pt-live i{width:8px;height:8px;border-radius:50%;background:#22c55e;box-shadow:0 0 12px #22c55e}
        .pt-live button{border:1px solid #334155;background:#152238;color:#cbd5e1;border-radius:8px;padding:7px;display:grid;place-items:center}
        .pt-main{width:min(1180px,100%);margin:auto;padding:30px 20px 60px}
        .pt-qr-card{display:grid;grid-template-columns:minmax(0,1fr) 230px;gap:24px;align-items:center;padding:22px;border:1px solid #334155;border-radius:18px;background:linear-gradient(135deg,#17263b,#101b2c)}
        .pt-qr-copy h2{margin:8px 0;font-size:23px}
        .pt-qr-copy p{max-width:560px;color:#aebbd0;font-size:13px;line-height:1.6}
        .pt-qr-actions{display:flex;gap:9px;flex-wrap:wrap;margin:16px 0}
        .pt-qr-actions button{border:1px solid #64748b;background:#26364d;color:#fff;border-radius:9px;padding:10px 14px;font-weight:700;cursor:pointer}
        .pt-qr-actions button:first-child{background:#6d28d9;border-color:#8b5cf6}
        .pt-qr-url{display:block;color:#94a3b8;font-size:10px;overflow-wrap:anywhere}
        .pt-qr-image-wrap{display:flex;flex-direction:column;align-items:center;gap:8px;padding:12px;background:#fff;border-radius:14px;color:#0f172a;text-align:center}
        .pt-qr-image-wrap img{display:block;width:100%;max-width:200px;height:auto;image-rendering:pixelated}
        .pt-qr-image-wrap b{font-size:10px;overflow-wrap:anywhere}
        .pt-hero{padding:30px;border:1px solid #29384d;border-radius:22px;background:radial-gradient(circle at 90% 0%,#6d28d933,transparent 45%),linear-gradient(140deg,#17263b,#101b2c)}
        .pt-kicker{font-size:10px;font-weight:800;letter-spacing:.18em;color:#a78bfa}
        .pt-hero h1{font-size:clamp(28px,5vw,46px);margin:10px 0 18px;letter-spacing:-.04em}
        .pt-meta{display:flex;gap:16px;flex-wrap:wrap;color:#aebbd0;font-size:12px}
        .pt-meta span{display:flex;gap:7px;align-items:center}
        .pt-stats{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-top:26px}
        .pt-stats div{padding:14px;background:#0b1526;border:1px solid #2b3a50;border-radius:13px}
        .pt-stats strong,.pt-stats span{display:block}
        .pt-stats strong{font-size:25px;color:#c4b5fd}
        .pt-stats span{font-size:10px;color:#94a3b8;margin-top:3px}
        .pt-section{margin-top:30px}
        .pt-section h2{display:flex;align-items:center;gap:10px;font-size:20px;margin:0 0 15px}
        .pt-section h2 svg{color:#a78bfa}
        .pt-match-grid,.pt-groups{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:13px}
        .pt-panel,.pt-match{background:#111e31;border:1px solid #2a3a50;border-radius:16px;padding:17px}
        .pt-match-live{border-color:#16a34a88;box-shadow:0 0 24px #16a34a12}
        .pt-match-top{display:flex;justify-content:space-between;color:#94a3b8;font-size:10px;letter-spacing:.1em;margin-bottom:12px}
        .pt-match-top b{color:#86efac}
        .pt-player{display:flex;justify-content:space-between;align-items:center;padding:11px 0;border-bottom:1px solid #29384d;gap:10px}
        .pt-player strong{font-size:14px}
        .pt-player em{font-size:25px;font-style:normal;font-weight:900;color:#c4b5fd}
        .pt-match footer{padding-top:12px;color:#94a3b8;font-size:11px}
        .pt-panel h3,.pt-round h3{margin:0 0 12px;color:#c4b5fd}
        .pt-table-wrap{overflow:auto}
        table{width:100%;border-collapse:collapse;font-size:12px}
        th,td{text-align:left;padding:9px 7px;border-bottom:1px solid #29384d;white-space:nowrap}
        th{font-size:10px;color:#94a3b8}
        .pt-rounds{display:flex;gap:14px;overflow-x:auto;padding-bottom:8px}
        .pt-round{min-width:220px;flex:1}
        .pt-bracket-match{background:#111e31;border:1px solid #2a3a50;border-radius:12px;padding:11px;margin-bottom:10px}
        .pt-bracket-match div{display:flex;justify-content:space-between;gap:8px;padding:6px 0;font-size:12px;border-bottom:1px solid #29384d}
        .pt-bracket-match .winner{color:#86efac;font-weight:800}
        .pt-bracket-match small{display:block;color:#94a3b8;padding-top:8px}
        .pt-forfeit-note{margin:12px 2px 0;color:#fbbf24;font-size:11px;line-height:1.6}
        .pt-status{line-height:1.5}
        .pt-schedule{padding:0 16px}
        .pt-match-filters{display:flex;gap:8px;flex-wrap:wrap;padding:14px 0 4px;border-bottom:1px solid #29384d}
        .pt-match-filters button{display:flex;align-items:center;gap:8px;border:1px solid #334155;background:#17263b;color:#cbd5e1;border-radius:999px;padding:8px 12px;font-size:11px;font-weight:800;cursor:pointer}
        .pt-match-filters button span{display:inline-grid;place-items:center;min-width:20px;height:20px;padding:0 5px;border-radius:999px;background:#0b1526;color:#a78bfa;font-size:10px}
        .pt-match-filters button.active{background:#5b21b6;border-color:#8b5cf6;color:#fff}
        .pt-match-filters button.active span{background:#7c3aed;color:#fff}
        .pt-schedule-row{display:grid;grid-template-columns:80px minmax(0,1fr) 65px 90px;gap:12px;align-items:center;padding:13px 0;border-bottom:1px solid #29384d;font-size:12px}
        .pt-schedule-row:last-child{border:0}
        .pt-schedule-row>div{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
        .pt-schedule-row small{color:#64748b}
        .pt-board,.pt-status{font-size:10px;color:#94a3b8}
        .pt-schedule-row>strong{font-size:15px;color:#c4b5fd}
        .pt-empty,.pt-state{color:#94a3b8;text-align:center;padding:28px}
        .pt-state{min-height:100vh;display:flex;flex-direction:column;justify-content:center;align-items:center}
        .pt-footer{text-align:center;color:#64748b;font-size:10px;line-height:1.8;margin-top:34px}
        .pt-clickable{cursor:pointer;transition:border-color .15s,transform .15s}
        .pt-clickable:hover,.pt-clickable:focus-visible{border-color:#a78bfa;outline:2px solid #a78bfa55;outline-offset:2px}
        .pt-modal-backdrop{position:fixed;inset:0;z-index:20;background:#020617dd;display:flex;align-items:center;justify-content:center;padding:16px}
        .pt-modal{width:min(680px,100%);max-height:90vh;overflow:auto;background:#111e31;border:1px solid #475569;border-radius:20px;padding:22px;box-shadow:0 24px 80px #0009}
        .pt-modal-head{display:flex;justify-content:space-between;align-items:flex-start;gap:14px}
        .pt-modal-head h2{font-size:clamp(18px,4vw,25px);margin:8px 0 18px}
        .pt-modal-close{border:1px solid #475569;background:#1e293b;color:#fff;border-radius:10px;width:40px;height:40px;font-size:26px;cursor:pointer}
        .pt-modal-board{display:grid;grid-template-columns:1fr 1fr;gap:12px}
        .pt-modal-board>div{background:#0b1526;border:1px solid #334155;border-radius:14px;padding:16px;text-align:center;min-width:0}
        .pt-modal-board small,.pt-modal-board strong,.pt-modal-board span{display:block;overflow-wrap:anywhere}
        .pt-modal-board small{font-weight:800;font-size:14px}
        .pt-modal-board strong{font-size:clamp(48px,12vw,76px);line-height:1.2;color:#c4b5fd;font-variant-numeric:tabular-nums}
        .pt-modal-board span,.pt-modal-info small{font-size:9px;letter-spacing:.1em;color:#94a3b8}
        .pt-modal-info{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:12px}
        .pt-modal-info>div{padding:13px;background:#0b1526;border-radius:12px;text-align:center}
        .pt-modal-info small,.pt-modal-info b{display:block}
        .pt-modal-info b{margin-top:5px;color:#c4b5fd;font-size:17px}
        .pt-modal-note{color:#94a3b8;font-size:11px;line-height:1.6;margin:16px 2px 0}
        @media(max-width:620px){
          .pt-main{padding:16px 12px 40px}
          .pt-tv-mode .pt-main{padding:18px 12px 40px}
          .pt-tv-mode .pt-header{padding:0 12px}
          .pt-tv-mode .pt-tv-toggle{padding:7px 8px}
          .pt-tv-mode .pt-tv-toggle span{font-size:10px}
          .pt-tv-mode .pt-schedule-row{grid-template-columns:62px minmax(0,1fr) 52px;gap:7px;font-size:12px;padding:13px 0}
          .pt-tv-mode .pt-schedule-row .pt-status{grid-column:2/-1}
          .pt-tv-mode .pt-player strong{font-size:15px}
          .pt-tv-mode .pt-player em{font-size:28px}
          .pt-qr-card{grid-template-columns:1fr;gap:16px}
          .pt-qr-image-wrap{justify-self:center;width:min(230px,100%)}
          .pt-hero{padding:20px}
          .pt-stats{grid-template-columns:repeat(2,1fr)}
          .pt-schedule-row{grid-template-columns:62px minmax(0,1fr) 52px;gap:7px}
          .pt-match-filters{gap:6px}
          .pt-match-filters button{padding:7px 9px;font-size:10px}
          .pt-schedule-row .pt-status{grid-column:2/-1}
          .pt-schedule-row>strong{font-size:13px}
          .pt-header{height:58px}
          .pt-brand small{font-size:8px}
        }
        @media print{
          body{background:#fff!important}
          .pt-page *{visibility:hidden!important}
          .pt-qr-print,.pt-qr-print *{visibility:visible!important}
          .pt-qr-print{position:absolute!important;left:0!important;top:0!important;width:100%!important;max-width:none!important;background:#fff!important;color:#111!important;border:0!important;box-shadow:none!important;grid-template-columns:1fr 240px!important}
          .pt-qr-copy h2,.pt-qr-copy p,.pt-qr-copy .pt-kicker,.pt-qr-url{color:#111!important}
          .pt-qr-actions{display:none!important}
          .pt-qr-image-wrap{border:1px solid #ddd!important}
        }
      `}</style>
    </div>
  );
}

