
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from './supabase';
import LiveScore from './LiveScore';
import { Monitor, Target, RefreshCw, LogOut } from 'lucide-react';

export default function TabletMode({ club, tournaments = [], players = [] }) {
  const [tournamentId, setTournamentId] = useState('');
  const [boardNumber, setBoardNumber] = useState('');
  const [matches, setMatches] = useState([]);
  const [tournamentPlayerNames, setTournamentPlayerNames] = useState({});
  const [activeMatch, setActiveMatch] = useState(null);
  const [activeFreePlay, setActiveFreePlay] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [lastUpdated, setLastUpdated] = useState(null);

  const selectedTournament = useMemo(
    () => tournaments.find(t => t.id === tournamentId),
    [tournaments, tournamentId]
  );

  const boardCount = Math.max(
    1,
    Number(selectedTournament?.board_count || 1)
  );

  const playerMap = useMemo(
    () => ({
      ...Object.fromEntries(players.map(p => [p.id, p.name])),
      ...tournamentPlayerNames,
    }),
    [players, tournamentPlayerNames]
  );

  const loadMatches = useCallback(async () => {
    if (!club?.id || !tournamentId || !boardNumber) {
      setMatches([]);
      return;
    }

    setLoading(true);
    setError('');

    try {
      const { data, error: queryError } = await supabase
        .from('matches')
        .select(`
          id,
          tournament_id,
          board_number,
          player1_id,
          player2_id,
          score1,
          score2,
          status,
          round_number,
          match_number,
          live_status,
          live_remaining1,
          live_remaining2,
          live_legs1,
          live_legs2
        `)
        .eq('club_id', club.id)
        .eq('tournament_id', tournamentId)
        .eq('board_number', Number(boardNumber))
        .order('round_number', { ascending: true })
        .order('match_number', { ascending: true });

      if (queryError) throw queryError;

      setMatches(data || []);

      // Mená načítame podľa ID hráčov použitých v tomto turnaji.
      // RPC používa SECURITY DEFINER a kontroluje oprávnenie správcu turnaja,
      // takže funguje aj pri voľných hráčoch, ktorých RLS bežne skryje.
      const { data: nameRows, error: namesError } = await supabase.rpc(
        'get_tournament_player_names',
        { p_tournament_id: tournamentId }
      );
      if (namesError) throw namesError;

      const resolvedNames = Object.fromEntries(
        (nameRows || []).map(row => [row.player_id, row.player_name])
      );
      setTournamentPlayerNames(resolvedNames);
      setLastUpdated(new Date());
    } catch (err) {
      setError(`Rozpis sa nepodarilo načítať: ${err.message}`);
    } finally {
      setLoading(false);
    }
  }, [club?.id, tournamentId, boardNumber]);

  useEffect(() => {
    if (!tournamentId || !boardNumber || !club?.id) {
      setMatches([]);
      return;
    }

    loadMatches();

    const channel = supabase
      .channel(`tablet-board-${club.id}-${tournamentId}-${boardNumber}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'matches',
          filter: `club_id=eq.${club.id}`,
        },
        () => {
          loadMatches();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [club?.id, tournamentId, boardNumber, loadMatches]);

  const boardMatches = useMemo(() => {
    return [...matches].sort((a, b) => {
      const roundA = Number(a.round_number || 0);
      const roundB = Number(b.round_number || 0);

      if (roundA !== roundB) return roundA - roundB;

      return Number(a.match_number || 0) -
        Number(b.match_number || 0);
    });
  }, [matches]);

  const isCompleted = match =>
    match.status === 'completed' ||
    match.status === 'finished' ||
    match.live_status === 'finished';

  const isRunning = match =>
    !isCompleted(match) &&
    (
      match.status === 'ongoing' ||
      match.live_status === 'playing'
    );

  const openMatch = match => {
    if (!match.player1_id || !match.player2_id) {
      setError('Tento zápas ešte nemá priradených oboch hráčov.');
      return;
    }

    if (isCompleted(match)) {
      setError('Tento zápas je už ukončený.');
      return;
    }

    setError('');
    setActiveMatch(match);
  };

  const closeMatch = async () => {
    setActiveMatch(null);
    await loadMatches();
  };

  const leaveTabletMode = () => {
    const url = new URL(window.location.href);
    url.searchParams.delete('tablet');
    window.location.href = url.toString();
  };

  if (activeFreePlay) {
    return <GuestFreePlay onClose={() => setActiveFreePlay(false)} />;
  }

  if (activeMatch) {
    return (
      <div className="sp-tablet-live">
        <LiveScore
          key={activeMatch.id}
          matchId={activeMatch.id}
          player1={playerMap[activeMatch.player1_id] || 'Hráč 1'}
          player2={playerMap[activeMatch.player2_id] || 'Hráč 2'}
          onFinish={async result => {
            await closeMatch();

            if (result?.cancelled) {
              setError('');
            }
          }}
        />
      </div>
    );
  }

  return (
    <div className="sp-tablet">
      <header className="sp-tablet-header">
        <div className="sp-tablet-brand">
          <div className="sp-tablet-logo">SP</div>
          <div>
            <strong>ŠÍPKY PRO</strong>
            <span>TABLETOVÝ REŽIM</span>
          </div>
        </div>

        <div className="sp-tablet-club">
          {club?.name || 'Klub'}
        </div>

        <button
          className="sp-tablet-exit"
          onClick={leaveTabletMode}
        >
          <LogOut size={17} />
          Hlavná aplikácia
        </button>
      </header>

      <main className="sp-tablet-content">
        <div className="sp-tablet-heading">
          <div>
            <span>RIADENIE ZÁPASOV</span>
            <h1>Rozpis terča</h1>
            <p>
              Vyber turnaj a terč, na ktorom bude tablet zapisovať zápasy.
            </p>
          </div>

          <div style={{ display: 'flex', gap: 9, flexWrap: 'wrap' }}>
            <button
              className="sp-tablet-refresh"
              onClick={() => setActiveFreePlay(true)}
            >
              <Target size={17} />
              Voľná hra
            </button>
            <button
              className="sp-tablet-refresh"
              onClick={loadMatches}
              disabled={loading}
            >
              <RefreshCw size={17} />
              Obnoviť
            </button>
          </div>
        </div>

        <section className="sp-tablet-selectors">
          <label>
            Turnaj
            <select
              value={tournamentId}
              onChange={e => {
                setTournamentId(e.target.value);
                setBoardNumber('');
                setMatches([]);
                setTournamentPlayerNames({});
                setError('');
              }}
            >
              <option value="">Vyber turnaj</option>
              {tournaments.map(t => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>

          <label>
            Číslo terča
            <select
              value={boardNumber}
              onChange={e => setBoardNumber(e.target.value)}
              disabled={!tournamentId}
            >
              <option value="">Vyber terč</option>
              {Array.from({ length: boardCount }, (_, i) => i + 1).map(n => (
                <option key={n} value={n}>
                  Terč {n}
                </option>
              ))}
            </select>
          </label>
        </section>

        {error && (
          <div className="sp-tablet-error">
            {error}
          </div>
        )}

        {!tournamentId || !boardNumber ? (
          <div className="sp-tablet-empty">
            <Monitor size={42} />
            <h2>Tablet čaká na výber</h2>
            <p>Najskôr vyber turnaj a číslo terča.</p>
          </div>
        ) : (
          <>
            <div className="sp-tablet-board-title">
              <div>
                <span>{selectedTournament?.name}</span>
                <h2><Target size={24} /> TERČ {boardNumber}</h2>
              </div>

              <div className="sp-tablet-update">
                {loading
                  ? 'Načítavam zápasy…'
                  : lastUpdated
                    ? `Aktualizované ${lastUpdated.toLocaleTimeString('sk-SK')}`
                    : 'Čakám na dáta'}
              </div>
            </div>

            <section className="sp-tablet-match-list">
              {boardMatches.map((match, index) => {
                const completed = isCompleted(match);
                const running = isRunning(match);

                return (
                  <article
                    key={match.id}
                    className={`sp-tablet-match ${
                      completed ? 'completed' : running ? 'running' : ''
                    }`}
                  >
                    <div className="sp-tablet-match-number">
                      <span>ZÁPAS</span>
                      <strong>{index + 1}</strong>
                    </div>

                    <div className="sp-tablet-match-players">
                      <strong>
                        {playerMap[match.player1_id] || 'Čaká sa na hráča'}
                      </strong>
                      <span>VS</span>
                      <strong>
                        {playerMap[match.player2_id] || 'Čaká sa na hráča'}
                      </strong>
                    </div>

                    <div className="sp-tablet-match-info">
                      <span>
                        Kolo {match.round_number || '—'}
                      </span>
                      <span>
                        {completed
                          ? 'UKONČENÝ'
                          : running
                            ? 'PREBIEHA'
                            : 'ČAKÁ NA ZÁPAS'}
                      </span>
                      {completed && (
                        <strong>
                          {match.score1 ?? 0} : {match.score2 ?? 0}
                        </strong>
                      )}
                    </div>

                    <button
                      className="sp-tablet-start"
                      disabled={
                        completed ||
                        !match.player1_id ||
                        !match.player2_id
                      }
                      onClick={() => openMatch(match)}
                    >
                      {completed
                        ? 'Dokončené'
                        : running
                          ? 'Pokračovať'
                          : 'Otvoriť zápas'}
                    </button>
                  </article>
                );
              })}

              {!loading && boardMatches.length === 0 && (
                <div className="sp-tablet-empty">
                  <Target size={42} />
                  <h2>Na tomto terči zatiaľ nie sú zápasy</h2>
                  <p>
                    Zápasy sa zobrazia po ich vytvorení a priradení
                    k turnaju a terču {boardNumber}.
                  </p>
                </div>
              )}
            </section>
          </>
        )}
      </main>

      <style>{`
        .sp-tablet {
          min-height:100vh;
          background:#081426;
          color:#f5f7fb;
          font-family:Inter,system-ui,sans-serif;
          padding-bottom:30px;
        }
        .sp-tablet-header {
          min-height:76px;
          display:flex;
          align-items:center;
          justify-content:space-between;
          gap:18px;
          padding:14px 28px;
          background:#0a1221;
          border-bottom:1px solid #293b53;
        }
        .sp-tablet-brand {
          display:flex;
          align-items:center;
          gap:12px;
        }
        .sp-tablet-logo {
          width:44px;
          height:44px;
          display:grid;
          place-items:center;
          border-radius:12px;
          background:#d9b45c;
          color:#101827;
          font-weight:950;
          font-size:18px;
        }
        .sp-tablet-brand strong,
        .sp-tablet-brand span {
          display:block;
        }
        .sp-tablet-brand strong {
          letter-spacing:1px;
          font-size:17px;
        }
        .sp-tablet-brand span {
          color:#d9b45c;
          font-size:9px;
          letter-spacing:2px;
          margin-top:4px;
        }
        .sp-tablet-club {
          color:#f1d58d;
          font-weight:800;
        }
        .sp-tablet-exit,
        .sp-tablet-refresh {
          display:flex;
          align-items:center;
          justify-content:center;
          gap:8px;
          border:1px solid #52647d;
          border-radius:10px;
          padding:11px 14px;
          color:white;
          background:#172943;
          font-weight:700;
        }
        .sp-tablet-content {
          max-width:1250px;
          margin:auto;
          padding:30px 24px;
        }
        .sp-tablet-heading,
        .sp-tablet-board-title {
          display:flex;
          justify-content:space-between;
          align-items:center;
          gap:15px;
        }
        .sp-tablet-heading > div > span,
        .sp-tablet-board-title > div > span {
          color:#d9b45c;
          font-size:11px;
          font-weight:800;
          letter-spacing:2px;
        }
        .sp-tablet-heading h1 {
          font-size:32px;
          margin:7px 0;
        }
        .sp-tablet-heading p {
          color:#9eacc1;
          margin:0;
        }
        .sp-tablet-selectors {
          display:grid;
          grid-template-columns:2fr 1fr;
          gap:16px;
          margin:28px 0;
          padding:20px;
          border:1px solid #293b53;
          border-radius:15px;
          background:#111f35;
        }
        .sp-tablet-selectors label {
          display:grid;
          gap:8px;
          color:#c2cee0;
          font-size:13px;
          font-weight:700;
        }
        .sp-tablet-selectors select {
          min-height:50px;
          background:#0d192b;
          border:1px solid #52647d;
          border-radius:9px;
          color:white;
          padding:10px 12px;
          font-size:16px;
        }
        .sp-tablet-board-title {
          margin:28px 0 15px;
        }
        .sp-tablet-board-title h2 {
          display:flex;
          align-items:center;
          gap:10px;
          color:#f1d58d;
          font-size:27px;
          margin:7px 0 0;
        }
        .sp-tablet-update {
          color:#9eacc1;
          font-size:12px;
        }
        .sp-tablet-match-list {
          display:grid;
          gap:11px;
        }
        .sp-tablet-match {
          display:grid;
          grid-template-columns:75px minmax(0,1fr) 150px 170px;
          align-items:center;
          gap:18px;
          padding:17px;
          background:#111f35;
          border:1px solid #293b53;
          border-radius:14px;
        }
        .sp-tablet-match.running {
          border-color:#d9b45c;
          box-shadow:inset 4px 0 #d9b45c;
        }
        .sp-tablet-match.completed {
          opacity:.65;
        }
        .sp-tablet-match-number {
          display:grid;
          justify-items:center;
          gap:3px;
          border-right:1px solid #293b53;
          padding-right:12px;
        }
        .sp-tablet-match-number span {
          color:#9eacc1;
          font-size:9px;
          letter-spacing:1px;
        }
        .sp-tablet-match-number strong {
          font-size:25px;
          color:#f1d58d;
        }
        .sp-tablet-match-players {
          display:grid;
          grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);
          align-items:center;
          gap:12px;
        }
        .sp-tablet-match-players strong {
          font-size:17px;
          overflow-wrap:anywhere;
        }
        .sp-tablet-match-players span {
          color:#d9b45c;
          font-weight:900;
          font-size:12px;
        }
        .sp-tablet-match-info {
          display:grid;
          gap:5px;
          color:#9eacc1;
          font-size:11px;
        }
        .sp-tablet-match-info span:last-of-type {
          color:#d9b45c;
          font-weight:800;
        }
        .sp-tablet-start {
          min-height:48px;
          border:0;
          border-radius:10px;
          padding:10px 13px;
          background:linear-gradient(135deg,#f1d58d,#bd903c);
          color:#101827;
          font-weight:900;
        }
        .sp-tablet-start:disabled {
          opacity:.45;
          cursor:not-allowed;
        }
        .sp-tablet-empty {
          display:grid;
          justify-items:center;
          text-align:center;
          gap:10px;
          padding:65px 20px;
          border:1px dashed #52647d;
          border-radius:16px;
          color:#9eacc1;
          margin-top:22px;
        }
        .sp-tablet-empty svg {
          color:#d9b45c;
        }
        .sp-tablet-empty h2 {
          color:white;
          margin:4px 0;
        }
        .sp-tablet-error {
          margin:15px 0;
          padding:13px;
          border:1px solid #9b444b;
          background:#3a202a;
          border-radius:10px;
          color:#ffb4b8;
        }
        .sp-tablet-live {
          min-height:100vh;
        }
        @media(max-width:750px) {
          .sp-tablet-header {
            padding:12px 14px;
            flex-wrap:wrap;
          }
          .sp-tablet-club {
            order:3;
            width:100%;
          }
          .sp-tablet-content {
            padding:22px 13px;
          }
          .sp-tablet-heading {
            align-items:flex-start;
          }
          .sp-tablet-heading h1 {
            font-size:26px;
          }
          .sp-tablet-selectors {
            grid-template-columns:1fr;
            padding:14px;
          }
          .sp-tablet-match {
            grid-template-columns:55px minmax(0,1fr);
            gap:12px;
          }
          .sp-tablet-match-number {
            grid-row:span 2;
          }
          .sp-tablet-match-players {
            grid-column:2;
          }
          .sp-tablet-match-info {
            grid-column:2;
          }
          .sp-tablet-start {
            grid-column:1/-1;
            width:100%;
          }
        }
      `}</style>
    </div>
  );
}

// Samostatný lokálny režim pre návštevníkov – bez zápisu do Supabase.

const STARTS = { '301': 301, '501': 501, '701': 701 };
const CRICKET_TARGETS = [20, 19, 18, 17, 16, 15, 25];

function GuestFreePlay({ onClose }) {
  const [setup, setSetup] = useState(true);
  const [mode, setMode] = useState('501');
  const [outRule, setOutRule] = useState('double');
  const [names, setNames] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('sipkypro_freeplay_player_names') || 'null');
      if (Array.isArray(saved)) {
        const clean = saved.map(value => String(value || '').trim()).filter(Boolean).slice(0, 8);
        if (clean.length >= 2) return clean;
      }
    } catch (error) {
      console.warn('Mená voľnej hry sa nepodarilo načítať:', error);
    }
    return ['Hráč 1', 'Hráč 2'];
  });
  const [nameDraft, setNameDraft] = useState('');
  const [players, setPlayers] = useState([]);
  const [turn, setTurn] = useState(0);
  const [entry, setEntry] = useState('');
  const [checkoutType, setCheckoutType] = useState('single');
  const [cricketEntry, setCricketEntry] = useState('');
  const [history, setHistory] = useState([]);
  const [undoStack, setUndoStack] = useState([]);
  const [winner, setWinner] = useState(null);
  const [notice, setNotice] = useState('');
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [liveScoreStarted, setLiveScoreStarted] = useState(false);
  const [legsToWin, setLegsToWin] = useState(3);
  const [setsEnabled, setSetsEnabled] = useState(false);
  const [setsToWin, setSetsToWin] = useState(2);
  const [legsPerSet, setLegsPerSet] = useState(3);
  const [maxRounds, setMaxRounds] = useState(15);
  const [openingBullOff, setOpeningBullOff] = useState(true);
  const [openingBullOffPending, setOpeningBullOffPending] = useState(false);

  useEffect(() => {
    try {
      const clean = names.map(value => String(value || '').trim()).filter(Boolean).slice(0, 8);
      if (clean.length >= 2) localStorage.setItem('sipkypro_freeplay_player_names', JSON.stringify(clean));
    } catch (error) {
      console.warn('Mená voľnej hry sa nepodarilo uložiť:', error);
    }
  }, [names]);

  const activePlayers = useMemo(() => players.filter(p => p.active), [players]);
  const activeIndex = activePlayers.findIndex(p => p.id === players[turn]?.id);
  const current = players[turn];

  if (liveScoreStarted) {
    return (
      <div className="sp-tablet-live">
        <LiveScore
          key={`guest-${mode}-${names[0]}-${names[1]}`}
          freePlay
          player1={names[0] || 'Hráč 1'}
          player2={names[1] || 'Hráč 2'}
          freePlayConfig={{
            gameType: Number(mode),
            checkoutMode: outRule,
            legsToWin,
            setsEnabled,
            setsToWin,
            legsPerSet,
            maxRounds,
            openingBullOff,
          }}
          onFinish={() => setLiveScoreStarted(false)}
        />
      </div>
    );
  }

  const addName = () => {
    const value = nameDraft.trim();
    if (!value) return;
    if (names.length >= 8) return;
    setNames(old => [...old, value]);
    setNameDraft('');
  };
  const rename = (index, value) => setNames(old => old.map((n, i) => i === index ? value : n));
  const removeName = index => setNames(old => old.filter((_, i) => i !== index));

  const start = () => {
    const clean = names.map(n => n.trim()).filter(Boolean).slice(0, 8);
    if (clean.length < 2) {
      setNotice('Pre voľnú hru zadaj aspoň dvoch hráčov.');
      return;
    }
    // X01 používa plnohodnotný zapisovač LiveScore, ktorý vyhodnocuje
    // checkout, legy, sety, limit kôl aj rozstrel na stred.
    // Tento režim je určený pre dvoch hráčov; Cricket podporuje až 8.
    if (mode !== 'Cricket') {
      if (clean.length !== 2) {
        setNotice('Hra 301/501/701 s legmi a setmi je určená presne pre 2 hráčov. Uprav zoznam hráčov na dvoch.');
        return;
      }
      setNotice('');
      setLiveScoreStarted(true);
      return;
    }

    setPlayers(clean.map((name, i) => ({
      id: `${Date.now()}-${i}`,
      name,
      active: true,
      score: 0,
      marks: Object.fromEntries(CRICKET_TARGETS.map(t => [t, 0])),
      points: 0,
    })));
    setTurn(0);
    setHistory([]);
    setUndoStack([]);
    setWinner(null);
    setEntry('');
    setCricketEntry('');
    setCheckoutType('single');
    setNotice('');
    setConfirmEnd(false);
    setOpeningBullOffPending(false);
    setSetup(false);
  };

  const nextActive = (list, from) => {
    if (!list.some(p => p.active)) return -1;
    for (let step = 1; step <= list.length; step++) {
      const idx = (from + step) % list.length;
      if (list[idx]?.active) return idx;
    }
    return -1;
  };

  const finishTurn = (updated, logText, winningPlayer = null) => {
    setUndoStack(old => [...old, {
      players: players.map(p => ({ ...p, marks: p.marks ? { ...p.marks } : p.marks })),
      turn, winner, notice, entry, cricketEntry, checkoutType,
      history: history.slice(),
    }].slice(-50));
    setPlayers(updated);
    setHistory(old => [{ text: logText, id: Date.now() }, ...old].slice(0, 30));
    setEntry(''); setCricketEntry(''); setCheckoutType('single');
    if (winningPlayer) {
      setWinner(winningPlayer);
      setNotice(`${winningPlayer.name} vyhráva!`);
      return;
    }
    const next = nextActive(updated, turn);
    if (next >= 0) setTurn(next);
  };

  const submitX01 = () => {
    if (!current || !entry.trim()) return;
    const score = Number(entry);
    if (!Number.isInteger(score) || score < 0 || score > 180) { setNotice('Zadaj skóre od 0 do 180.'); return; }
    const before = current.score;
    const after = before - score;
    // Hodnoty z výberu režimu sú 'double', 'bull' a 'straight'.
    // Pri Double Out musí posledná šípka zasiahnuť double.
    const checkoutAllowed =
      outRule === 'straight' ||
      (outRule === 'double' && checkoutType === 'double') ||
      (outRule === 'bull' && checkoutType === 'double');
    const bust = after < 0 || after === 1 || (after === 0 && !checkoutAllowed);
    if (after === 0 && !bust) {
      const updated = players.map(p => p.id === current.id ? { ...p, score: 0, active: false } : p);
      finishTurn(updated, `${current.name}: ${score} – víťaz`, current);
      return;
    }
    const updated = players.map(p => p.id === current.id ? { ...p, score: bust ? before : after } : p);
    finishTurn(updated, `${current.name}: ${score}${bust ? ' (BUST)' : ` – ${bust ? before : after} zostáva`}`);
  };

  const submitCricket = () => {
    if (!current || !cricketEntry.trim()) return;
    const tokens = cricketEntry.toUpperCase().split(/[ ,;]+/).filter(Boolean);
    if (!tokens.length || tokens.some(t => !/^[SDT](20|19|18|17|16|15|25)$/.test(t))) {
      setNotice('Zadaj zásahy napr. T20,S20,D19. Povolené: 20 až 15 a BULL (25).'); return;
    }
    const marks = { ...current.marks };
    let points = current.points;
    tokens.slice(0, 3).forEach(token => {
      const multiplier = token[0] === 'S' ? 1 : token[0] === 'D' ? 2 : 3;
      const target = Number(token.slice(1));
      const old = marks[target] || 0;
      const total = old + multiplier;
      const overflow = Math.max(0, total - 3);
      marks[target] = Math.min(3, total);
      if (overflow && old < 3 && activePlayers.length > 1) {
        const opponents = players.filter(p => p.active && p.id !== current.id && (p.marks[target] || 0) < 3);
        if (opponents.length) points += overflow * target;
      }
    });
    const allClosed = CRICKET_TARGETS.every(t => marks[t] >= 3);
    const opponentsBehind = players.filter(p => p.active && p.id !== current.id).every(p => p.points <= points);
    const won = allClosed && opponentsBehind;
    const updated = players.map(p => p.id === current.id ? { ...p, marks, points, active: !won } : p);
    finishTurn(updated, `${current.name}: ${tokens.slice(0, 3).join(', ')}${won ? ' – víťaz' : ''}`, won ? current : null);
  };

  const undoLastStep = () => {
    if (!undoStack.length) return;
    const previous = undoStack[undoStack.length - 1];
    setPlayers(previous.players);
    setTurn(previous.turn);
    setWinner(previous.winner);
    setNotice(previous.notice || 'Posledný krok bol vrátený.');
    setEntry(previous.entry || '');
    setCricketEntry(previous.cricketEntry || '');
    setCheckoutType(previous.checkoutType || 'single');
    setHistory(previous.history || []);
    setUndoStack(stack => stack.slice(0, -1));
  };

  const continueAfterWin = () => {
    setUndoStack(old => [...old, {
      players: players.map(p => ({ ...p, marks: p.marks ? { ...p.marks } : p.marks })),
      turn, winner, notice, entry, cricketEntry, checkoutType,
      history: history.slice(),
    }].slice(-50));
    const remaining = players.filter(p => p.active);
    if (!remaining.length) { setNotice('Hra sa skončila – nezostal žiadny hráč.'); return; }
    setWinner(null); setNotice('Víťaz bol vyradený. Ostatní pokračujú so svojím skóre.');
    const next = nextActive(players, turn);
    if (next >= 0) setTurn(next);
  };

  const endGame = () => { setPlayers([]); setHistory([]); setUndoStack([]); setWinner(null); setSetup(true); setEntry(''); setCricketEntry(''); setNotice(''); setConfirmEnd(false); setOpeningBullOffPending(false); };

  const styles = {
    root: { minHeight: '100vh', background: '#081426', color: '#f5f7fb', padding: 18, fontFamily: 'Inter,system-ui,sans-serif' },
    panel: { maxWidth: 1100, margin: '0 auto', background: '#111f35', border: '1px solid #293b53', borderRadius: 16, padding: 20 },
    button: { minHeight: 46, border: '1px solid #52647d', borderRadius: 9, background: '#172943', color: 'white', padding: '10px 15px', fontWeight: 800, cursor: 'pointer' },
    gold: { background: 'linear-gradient(135deg,#f1d58d,#bd903c)', color: '#101827', border: 0 },
    input: { minHeight: 48, border: '1px solid #52647d', borderRadius: 9, background: '#0d192b', color: 'white', padding: '10px 12px', fontSize: 17, width: '100%' },
  };

  if (setup) return <div style={styles.root}><div style={styles.panel}>
    <div style={{ display:'flex', justifyContent:'space-between', gap:12, alignItems:'center', flexWrap:'wrap' }}><div><div style={{ color:'#d9b45c', fontSize:12, fontWeight:900, letterSpacing:2 }}>ŠÍPKY PRO / VOĽNÁ HRA</div><h1 style={{ margin:'8px 0' }}>Hráči bez registrácie</h1><p style={{ color:'#9eacc1', margin:0 }}>Dočasná hra pre návštevníkov. Výsledky sa neukladajú. Mená hráčov sa uložia v tomto tablete.</p></div><button style={styles.button} onClick={onClose}>Späť na rozpis terča</button></div>
    <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(210px,1fr))', gap:14, marginTop:24 }}><label style={{ display:'grid', gap:8 }}>Herný režim<select style={styles.input} value={mode} onChange={e=>setMode(e.target.value)}><option value="301">301</option><option value="501">501</option><option value="701">701</option><option value="Cricket">Cricket</option></select></label>{mode !== 'Cricket' && <label style={{ display:'grid', gap:8 }}>Ukončenie hry<select style={styles.input} value={outRule} onChange={e=>setOutRule(e.target.value)}><option value="double">Double Out</option><option value="bull">Bull Out</option><option value="straight">Straight Out</option></select></label>}</div>
    {mode !== 'Cricket' && <section style={{ marginTop:18, padding:14, border:'1px solid #344963', borderRadius:12, background:'#0d192b' }}><h3 style={{ marginTop:0 }}>Nastavenie zápasu</h3><div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(145px,1fr))', gap:12 }}><label style={{ display:'grid', gap:6 }}>Legy na výhru<input type="number" min="1" max="15" style={styles.input} value={legsToWin} onChange={e=>setLegsToWin(Math.max(1,Math.min(15,Number(e.target.value)||1)))} /></label><label style={{ display:'grid', gap:6 }}>Limit kôl na hráča<input type="number" min="1" max="30" style={styles.input} value={maxRounds} onChange={e=>setMaxRounds(Math.max(1,Math.min(30,Number(e.target.value)||1)))} /></label><label style={{ display:'grid', gap:6 }}>Sety na výhru<input type="number" min="1" max="7" style={styles.input} value={setsToWin} onChange={e=>setSetsToWin(Math.max(1,Math.min(7,Number(e.target.value)||1)))} disabled={!setsEnabled} /></label><label style={{ display:'grid', gap:6 }}>Legy v jednom sete<input type="number" min="1" max="9" style={styles.input} value={legsPerSet} onChange={e=>setLegsPerSet(Math.max(1,Math.min(9,Number(e.target.value)||1)))} disabled={!setsEnabled} /></label></div><label style={{ display:'flex', alignItems:'center', gap:9, marginTop:12 }}><input type="checkbox" checked={setsEnabled} onChange={e=>setSetsEnabled(e.target.checked)} /> Hrať na sety</label><label style={{ display:'flex', alignItems:'center', gap:9, marginTop:10 }}><input type="checkbox" checked={openingBullOff} onChange={e=>setOpeningBullOff(e.target.checked)} /> Úvodný rozstrel na stred</label><p style={{ color:'#9eacc1', fontSize:13, marginBottom:0 }}>Po dosiahnutí limitu kôl (3 šípky v každom kole) rozhodne o legu rozstrel na stred.</p></section>}
    <h3 style={{ marginTop:24 }}>Zoznam hráčov ({names.length}/8)</h3><p style={{ color:'#9eacc1', fontSize:13, marginTop:-8 }}>Mená zostanú uložené v tomto tablete aj po zatvorení hry. Výsledky zápasov sa neukladajú. Režim 301/501/701 používa legy a sety pre presne dvoch hráčov; Cricket podporuje 2 až 8 hráčov.</p><div style={{ display:'grid', gap:9 }}>{names.map((n,i)=><div key={i} style={{ display:'flex', gap:8 }}><input style={styles.input} value={n} onChange={e=>rename(i,e.target.value)} placeholder={`Meno hráča ${i+1}`} /><button style={styles.button} onClick={()=>removeName(i)}>Odstrániť</button></div>)}</div>
    {names.length<8 && <div style={{ display:'flex', gap:8, marginTop:10 }}><input style={styles.input} value={nameDraft} onChange={e=>setNameDraft(e.target.value)} placeholder="Meno ďalšieho hráča" onKeyDown={e=>e.key==='Enter'&&addName()} /><button style={styles.button} onClick={addName}>Pridať hráča</button></div>}
    {notice && <p style={{ color:'#ffb4b8' }}>{notice}</p>}<button style={{ ...styles.button, ...styles.gold, width:'100%', marginTop:22 }} onClick={start}>SPUSTIŤ VOĽNÚ HRU</button>
  </div></div>;

  return <div style={styles.root}>
  {openingBullOffPending && <div style={{ position:'fixed', inset:0, zIndex:10000, background:'rgba(0,0,0,.88)', display:'grid', placeItems:'center', padding:18 }}>
    <div style={{ ...styles.panel, width:'min(560px,100%)', textAlign:'center' }}>
      <div style={{ color:'#d9b45c', fontWeight:900, letterSpacing:2 }}>ÚVODNÝ ROZSTREL</div>
      <h1>Hod na stred terča</h1>
      <p style={{ color:'#9eacc1' }}>Hráči vykonajú rozstrel na stred mimo aplikácie. Vyber hráča, ktorý vyhral rozstrel a začne hru.</p>
      <div style={{ display:'grid', gap:9 }}>
        {players.map(p=><button key={p.id} style={{ ...styles.button, ...styles.gold, width:'100%', minHeight:54 }} onClick={()=>{
          const idx=players.findIndex(x=>x.id===p.id);
          setTurn(idx);
          setOpeningBullOffPending(false);
          setNotice(`${p.name} vyhral úvodný rozstrel a začína.`);
        }}>{p.name} – VYHRAL ROZSTREL</button>)}
      </div>
    </div>
  </div>}
  <div style={styles.panel}>
    <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', gap:10, flexWrap:'wrap' }}><div><div style={{ color:'#d9b45c', fontSize:12, fontWeight:900, letterSpacing:2 }}>VOĽNÁ HRA / {mode}</div><h1 style={{ margin:'7px 0' }}>{mode==='Cricket'?'Cricket':'Zapisovanie skóre'}</h1><div style={{ color:'#9eacc1' }}>Bez registrácie · Bez ukladania výsledkov</div></div><div style={{ display:'flex', gap:8, flexWrap:'wrap' }}><button style={{ ...styles.button, opacity:undoStack.length ? 1 : .45, borderColor:'#d9b45c' }} disabled={!undoStack.length} onClick={undoLastStep}>↶ KROK SPÄŤ</button><button style={styles.button} onClick={()=>setConfirmEnd(true)}>Ukončiť hru</button></div></div>
    <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(180px,1fr))', gap:10, marginTop:20 }}>{players.map((p,i)=><div key={p.id} style={{ padding:14, borderRadius:12, border:`1px solid ${i===turn&&p.active?'#d9b45c':'#293b53'}`, background:p.active?'#0d192b':'#182235', opacity:p.active?1:.5 }}><div style={{ fontWeight:900, overflowWrap:'anywhere' }}>{p.name}</div>{mode==='Cricket'?<><div style={{ fontSize:25, fontWeight:900, color:'#f1d58d' }}>{p.points} bodov</div><div style={{ fontSize:12, color:'#9eacc1' }}>{CRICKET_TARGETS.map(t=>`${t}:${p.marks[t]}`).join(' · ')}</div></>:<div style={{ fontSize:36, fontWeight:950, color:'#f1d58d' }}>{p.score}</div>}{p.active&&i===turn&&<div style={{ color:'#d9b45c', fontWeight:900, marginTop:6 }}>NA ŤAHU</div>}{!p.active&&<div style={{ color:'#d9b45c', fontWeight:900, marginTop:6 }}>VYRADENÝ</div>}</div>)}</div>
    {!winner && current?.active && <div style={{ marginTop:22, padding:16, borderRadius:12, background:'#0d192b' }}><h2 style={{ marginTop:0 }}>Na ťahu: {current.name}</h2>{mode==='Cricket'?<><p style={{ color:'#9eacc1' }}>Zadaj najviac tri zásahy v jednom ťahu, napr. T20,S20,D19. S = jednoduchá, D = dvojitá, T = trojitá.</p><input style={styles.input} value={cricketEntry} onChange={e=>setCricketEntry(e.target.value)} placeholder="T20,S20,D19" onKeyDown={e=>e.key==='Enter'&&submitCricket()} /><button style={{ ...styles.button, ...styles.gold, width:'100%', marginTop:10 }} onClick={submitCricket}>ZAPÍSAŤ ŤAH</button></>:<><p style={{ color:'#9eacc1' }}>Zadaj súčet troch šípok (0–180). Ak zatváraš na nulu, označ typ poslednej šípky.</p><label style={{ display:'grid', gap:6, marginBottom:9 }}>Posledná šípka pri zatvorení<select style={styles.input} value={checkoutType} onChange={e=>setCheckoutType(e.target.value)}><option value="single">Single</option><option value="double">Double</option><option value="triple">Triple</option></select></label><input style={styles.input} inputMode="numeric" value={entry} onChange={e=>setEntry(e.target.value.replace(/\D/g,'').slice(0,3))} placeholder="Skóre návštevy" onKeyDown={e=>e.key==='Enter'&&submitX01()} /><div style={{ display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:8, marginTop:10 }}>{[1,2,3,4,5,6,7,8,9,0,'⌫','Zmazať'].map(v=><button key={v} style={styles.button} onClick={()=>v==='⌫'?setEntry(s=>s.slice(0,-1)):v==='Zmazať'?setEntry(''):setEntry(s=>(s+v).slice(0,3))}>{v}</button>)}</div><button style={{ ...styles.button, ...styles.gold, width:'100%', marginTop:10 }} onClick={submitX01}>ZAPÍSAŤ NÁVŠTEVU</button></>}</div>}
    {notice && <p style={{ color:'#f1d58d', fontWeight:800 }}>{notice}</p>}
    <h3 style={{ margin:'12px 0' }}>História ťahov</h3><div style={{ display:'grid', gap:6, maxHeight:190, overflowY:'auto' }}>{history.map(h=><div key={h.id} style={{ padding:9, background:'#0d192b', borderRadius:7, color:'#c2cee0' }}>{h.text}</div>)}</div>
  </div>
  {winner && <div style={{ position:'fixed', inset:0, zIndex:10000, background:'rgba(0,0,0,.82)', display:'grid', placeItems:'center', padding:18 }}><div style={{ ...styles.panel, width:'min(480px,100%)', textAlign:'center' }}><div style={{ color:'#d9b45c', fontWeight:900, letterSpacing:2 }}>VÍŤAZ</div><h1 style={{ fontSize:34 }}>{winner.name}</h1><p style={{ color:'#9eacc1' }}>Víťaz sa vyradí. Ostatní hráči si ponechajú svoje aktuálne skóre.</p>{players.some(p=>p.active)&&<button style={{ ...styles.button, ...styles.gold, width:'100%', marginBottom:10 }} onClick={continueAfterWin}>POKRAČOVAŤ S OSTATNÝMI</button>}<button style={{ ...styles.button, width:'100%' }} onClick={endGame}>UKONČIŤ A VYMAZAŤ HRU</button></div></div>}
  {confirmEnd&&!winner&&<div style={{ position:'fixed', inset:0, zIndex:10000, background:'rgba(0,0,0,.82)', display:'grid', placeItems:'center', padding:18 }}><div style={{ ...styles.panel, width:'min(440px,100%)', textAlign:'center' }}><h2>Ukončiť voľnú hru?</h2><p style={{ color:'#9eacc1' }}>Všetky dočasné mená a skóre sa vymažú.</p><button style={{ ...styles.button, ...styles.gold, width:'100%', marginBottom:8 }} onClick={endGame}>ÁNO, UKONČIŤ</button><button style={{ ...styles.button, width:'100%' }} onClick={()=>setConfirmEnd(false)}>Pokračovať v hre</button></div></div>}
  </div>;
}
