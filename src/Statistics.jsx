
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from './supabase';
import {
  BarChart3, Trophy, Target, Crosshair, Search, RefreshCw,
  History, UserRound, CalendarDays, Settings, Save, Medal,
  TrendingUp
} from 'lucide-react';

const number = value => Number(value) || 0;

const percent = (wins, matches) =>
  matches ? Math.round((wins / matches) * 100) : 0;

const dateLabel = value => {
  if (!value) return 'Dátum nezadaný';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Dátum nezadaný';

  return new Intl.DateTimeFormat('sk-SK', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(date);
};

const today = () => new Date().toISOString().slice(0, 10);

export default function Statistics({
  clubId,
  players = [],
  role = 'viewer'
}) {
  const [matches, setMatches] = useState([]);
  const [visits, setVisits] = useState([]);
  const [loading, setLoading] = useState(Boolean(clubId));
  const [error, setError] = useState('');

  const [selectedPlayer, setSelectedPlayer] = useState('all');
  const [search, setSearch] = useState('');

  const [view, setView] = useState('season');

  const [seasonStart, setSeasonStart] = useState('');
  const [seasonEnd, setSeasonEnd] = useState('');
  const [savedStart, setSavedStart] = useState('');
  const [savedEnd, setSavedEnd] = useState('');

  const [seasonLoading, setSeasonLoading] = useState(true);
  const [seasonSaving, setSeasonSaving] = useState(false);
  const [seasonMessage, setSeasonMessage] = useState('');

  const [showSeasonSettings, setShowSeasonSettings] = useState(false);
  const [dartsColumnAvailable, setDartsColumnAvailable] = useState(true);

  const canManageSeason = ['admin', 'owner'].includes(
    String(role || '').toLowerCase()
  );

  const loadSeason = useCallback(async () => {
    if (!clubId) {
      setSeasonLoading(false);
      return;
    }

    setSeasonLoading(true);

    try {
      const { data, error } = await supabase
        .from('clubs')
        .select('season_start_date, season_end_date')
        .eq('id', clubId)
        .single();

      if (error) throw error;

      const start = data?.season_start_date || '';
      const end = data?.season_end_date || '';

      setSeasonStart(start);
      setSeasonEnd(end);
      setSavedStart(start);
      setSavedEnd(end);
    } catch (err) {
      setSeasonMessage(
        err?.message || 'Nastavenie sezóny sa nepodarilo načítať.'
      );
    } finally {
      setSeasonLoading(false);
    }
  }, [clubId]);

  const saveSeason = async event => {
    event.preventDefault();

    if (!clubId || !canManageSeason) return;

    if (!seasonStart || !seasonEnd) {
      setSeasonMessage('Vyber začiatok aj koniec sezóny.');
      return;
    }

    if (seasonStart > seasonEnd) {
      setSeasonMessage('Začiatok sezóny nemôže byť po jej konci.');
      return;
    }

    setSeasonSaving(true);
    setSeasonMessage('');

    try {
      const { error } = await supabase
        .from('clubs')
        .update({
          season_start_date: seasonStart,
          season_end_date: seasonEnd
        })
        .eq('id', clubId);

      if (error) throw error;

      setSavedStart(seasonStart);
      setSavedEnd(seasonEnd);
      setSeasonMessage('Nastavenie sezóny bolo úspešne uložené.');
      setShowSeasonSettings(false);
    } catch (err) {
      setSeasonMessage(
        err?.message || 'Sezónu sa nepodarilo uložiť.'
      );
    } finally {
      setSeasonSaving(false);
    }
  };

  const load = useCallback(async () => {
    if (!clubId) {
      setMatches([]);
      setVisits([]);
      setError('Najprv vyber klub, pre ktorý chceš zobraziť štatistiky.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');

    try {
      const { data: matchRows, error: matchError } = await supabase
        .from('matches')
        .select(`
          id,
          player1_id,
          player2_id,
          score1,
          score2,
          winner_id,
          result_confirmed_at,
          status
        `)
        .eq('club_id', clubId)
        .eq('status', 'finished')
        .not('result_confirmed_at', 'is', null)
        .not('winner_id', 'is', null);

      if (matchError) throw matchError;

      const confirmedMatches = (matchRows || []).sort(
        (a, b) =>
          new Date(b.result_confirmed_at || 0).getTime() -
          new Date(a.result_confirmed_at || 0).getTime()
      );

      setMatches(confirmedMatches);

      if (!confirmedMatches.length) {
        setVisits([]);
        return;
      }

      const matchIds = confirmedMatches.map(match => match.id);

      const withDarts = await supabase
        .from('match_visits')
        .select(`
          match_id,
          player_id,
          visit_score,
          is_bust,
          is_checkout,
          darts_thrown
        `)
        .in('match_id', matchIds);

      let visitRows = [];

      if (!withDarts.error) {
        visitRows = withDarts.data || [];
        setDartsColumnAvailable(true);
      } else if (
        /darts_thrown|column .* does not exist|schema cache/i.test(
          withDarts.error.message || ''
        )
      ) {
        const withoutDarts = await supabase
          .from('match_visits')
          .select(`
            match_id,
            player_id,
            visit_score,
            is_bust,
            is_checkout
          `)
          .in('match_id', matchIds);

        if (withoutDarts.error) throw withoutDarts.error;

        visitRows = withoutDarts.data || [];
        setDartsColumnAvailable(false);
      } else {
        throw withDarts.error;
      }

      setVisits(visitRows);
    } catch (err) {
      setError(err?.message || 'Štatistiky sa nepodarilo načítať.');
    } finally {
      setLoading(false);
    }
  }, [clubId]);

  useEffect(() => {
    load();
    loadSeason();
  }, [load, loadSeason]);

  const playerNames = useMemo(
    () =>
      new Map(
        players.map(player => [
          String(player.id),
          player.name || 'Neznámy hráč'
        ])
      ),
    [players]
  );

  // Historický zoznam zápasov bez obmedzenia dátumom.
  // Sezónny zoznam používa nastavený interval vrátane oboch dní.
  const seasonMatches = useMemo(() => {
    if (!savedStart || !savedEnd) return [];

    return matches.filter(match => {
      if (!match.result_confirmed_at) return false;

      const matchDate = new Date(match.result_confirmed_at)
        .toISOString()
        .slice(0, 10);

      return matchDate >= savedStart && matchDate <= savedEnd;
    });
  }, [matches, savedStart, savedEnd]);

  const activeMatches = view === 'season'
    ? seasonMatches
    : matches;

  const activeVisits = useMemo(() => {
    const ids = new Set(activeMatches.map(match => String(match.id)));

    return visits.filter(visit =>
      ids.has(String(visit.match_id))
    );
  }, [activeMatches, visits]);

  const rows = useMemo(() => {
    const result = players.map(player => ({
      id: player.id,
      name: player.name || 'Neznámy hráč',
      nickname: player.nickname,
      matches: 0,
      wins: 0,
      losses: 0,
      legsFor: 0,
      legsAgainst: 0,
      points: 0,
      darts: 0,
      visits: 0,
      highVisit: 0,
      checkouts: 0,
      busts: 0
    }));

    const byId = new Map(
      result.map(player => [String(player.id), player])
    );

    activeMatches.forEach(match => {
      const player1 = byId.get(String(match.player1_id));
      const player2 = byId.get(String(match.player2_id));

      if (!player1 || !player2) return;

      player1.matches++;
      player2.matches++;

      if (String(match.winner_id) === String(player1.id)) {
        player1.wins++;
        player2.losses++;
      } else if (String(match.winner_id) === String(player2.id)) {
        player2.wins++;
        player1.losses++;
      }

      player1.legsFor += number(match.score1);
      player1.legsAgainst += number(match.score2);

      player2.legsFor += number(match.score2);
      player2.legsAgainst += number(match.score1);
    });

    activeVisits.forEach(visit => {
      const player = byId.get(String(visit.player_id));
      if (!player) return;

      const isBust = visit.is_bust === true;
      const score = isBust ? 0 : number(visit.visit_score);
      const darts = number(visit.darts_thrown) > 0
        ? number(visit.darts_thrown)
        : 3;

      player.visits++;
      player.points += score;
      player.darts += darts;

      if (!isBust) {
        player.highVisit = Math.max(player.highVisit, score);
      }

      if (isBust) player.busts++;
      if (visit.is_checkout) player.checkouts++;
    });

    return result
      .map(player => ({
        ...player,
        average: player.darts
          ? (player.points / player.darts) * 3
          : 0,
        winRate: percent(player.wins, player.matches),
        legDifference: player.legsFor - player.legsAgainst
      }))
      .sort(
        (a, b) =>
          b.wins - a.wins ||
          b.winRate - a.winRate ||
          b.legDifference - a.legDifference ||
          b.average - a.average
      );
  }, [players, activeMatches, activeVisits]);

  const visibleRows = rows.filter(player =>
    (selectedPlayer === 'all' ||
      String(player.id) === String(selectedPlayer)) &&
    `${player.name} ${player.nickname || ''}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  const selectedStats = selectedPlayer === 'all'
    ? null
    : rows.find(
        player => String(player.id) === String(selectedPlayer)
      ) || null;

  const playerHistory = useMemo(
    () =>
      activeMatches
        .filter(
          match =>
            selectedPlayer === 'all' ||
            String(match.player1_id) === String(selectedPlayer) ||
            String(match.player2_id) === String(selectedPlayer)
        )
        .slice(0, selectedPlayer === 'all' ? 12 : 50)
        .map(match => {
          const isPlayer1 =
            selectedPlayer === 'all' ||
            String(match.player1_id) === String(selectedPlayer);

          const playerId = isPlayer1
            ? match.player1_id
            : match.player2_id;

          const opponentId = isPlayer1
            ? match.player2_id
            : match.player1_id;

          const won = String(match.winner_id) === String(playerId);

          return {
            ...match,
            playerName:
              playerNames.get(String(playerId)) || 'Neznámy hráč',
            opponentName:
              playerNames.get(String(opponentId)) || 'Neznámy hráč',
            won,
            winnerName:
              playerNames.get(String(match.winner_id)) || 'Neznámy hráč',
            ownScore: isPlayer1
              ? number(match.score1)
              : number(match.score2),
            opponentScore: isPlayer1
              ? number(match.score2)
              : number(match.score1)
          };
        }),
    [activeMatches, selectedPlayer, playerNames]
  );

  const totals = useMemo(
    () => ({
      matches: activeMatches.length,
      visits: activeVisits.length,
      checkouts: activeVisits.filter(
        visit => visit.is_checkout
      ).length
    }),
    [activeMatches, activeVisits]
  );

  const seasonConfigured = Boolean(savedStart && savedEnd);

  const seasonLabel = seasonConfigured
    ? `${dateLabel(savedStart).slice(0, 10)} – ${dateLabel(savedEnd).slice(0, 10)}`
    : 'Sezóna nie je nastavená';

  return (
    <div className="sp-statistics">
      <div className="sp-page-title">
        <div>
          <span className="sp-kicker">
            ŠÍPKY PRO / ANALYTIKA KLUBU
          </span>
          <h1>Štatistiky</h1>
          <p>
            Sezónne a historické výsledky hráčov klubu.
            Započítavajú sa iba potvrdené dokončené zápasy.
          </p>
        </div>

        <button
          className="sp-outline"
          onClick={() => {
            load();
            loadSeason();
          }}
          disabled={loading || seasonLoading}
        >
          <RefreshCw size={15} />
          Obnoviť
        </button>
      </div>

      {error && <div className="sp-message">{error}</div>}

      {seasonMessage && (
        <div className="sp-message">{seasonMessage}</div>
      )}

      <div className="sp-season-panel">
        <div className="sp-season-info">
          <div className="sp-season-icon">
            <CalendarDays size={22} />
          </div>

          <div>
            <span className="sp-kicker">AKTUÁLNA SEZÓNA</span>
            <strong>{seasonLabel}</strong>
            <small>
              {seasonConfigured
                ? `${seasonMatches.length} dokončených zápasov v sezóne`
                : 'Administrátor musí nastaviť dátum začiatku a konca.'}
            </small>
          </div>
        </div>

        {canManageSeason && (
          <button
            className="sp-outline"
            onClick={() => setShowSeasonSettings(value => !value)}
          >
            <Settings size={15} />
            Nastaviť sezónu
          </button>
        )}
      </div>

      {showSeasonSettings && canManageSeason && (
        <form className="sp-panel sp-season-form" onSubmit={saveSeason}>
          <div className="sp-stat-section-title">
            <Settings size={19} />
            <div>
              <strong>Nastavenie sezóny</strong>
              <span>
                Dátumy sa ukladajú do nastavení aktuálneho klubu.
              </span>
            </div>
          </div>

          <div className="sp-season-fields">
            <label>
              Začiatok sezóny
              <input
                type="date"
                value={seasonStart}
                onChange={event => setSeasonStart(event.target.value)}
                required
              />
            </label>

            <label>
              Koniec sezóny
              <input
                type="date"
                value={seasonEnd}
                min={seasonStart || undefined}
                onChange={event => setSeasonEnd(event.target.value)}
                required
              />
            </label>
          </div>

          <div className="sp-season-actions">
            <button
              type="button"
              className="sp-outline"
              onClick={() => {
                setSeasonStart(savedStart);
                setSeasonEnd(savedEnd);
                setShowSeasonSettings(false);
              }}
            >
              Zrušiť
            </button>

            <button
              type="submit"
              className="sp-primary"
              disabled={seasonSaving || seasonLoading}
            >
              <Save size={15} />
              {seasonSaving ? 'Ukladám…' : 'Uložiť sezónu'}
            </button>
          </div>
        </form>
      )}

      <div className="sp-overview-grid">
        <div className="sp-overview-card">
          <Trophy />
          <span>Dokončené zápasy</span>
          <strong>{loading ? '…' : totals.matches}</strong>
        </div>

        <div className="sp-overview-card">
          <Target />
          <span>Zapísané návštevy</span>
          <strong>{loading ? '…' : totals.visits}</strong>
        </div>

        <div className="sp-overview-card">
          <Crosshair />
          <span>Checkouty</span>
          <strong>{loading ? '…' : totals.checkouts}</strong>
        </div>
      </div>

      <div className="sp-panel">
        <div className="sp-stat-toolbar">
          <div className="sp-stat-heading">
            <BarChart3 size={19} />
            <strong>Rebríček hráčov</strong>
          </div>

          <div className="sp-stat-filters">
            <label>
              Hráč
              <select
                value={selectedPlayer}
                onChange={event =>
                  setSelectedPlayer(event.target.value)
                }
              >
                <option value="all">Všetci hráči</option>
                {players.map(player => (
                  <option key={player.id} value={player.id}>
                    {player.name}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Hľadať
              <div className="sp-search">
                <Search size={16} />
                <input
                  value={search}
                  onChange={event => setSearch(event.target.value)}
                  placeholder="Meno hráča"
                />
              </div>
            </label>
          </div>
        </div>

        <div className="sp-ranking-tabs">
          <button
            className={view === 'season' ? 'active' : ''}
            onClick={() => {
              setView('season');
              setSelectedPlayer('all');
            }}
          >
            <Medal size={16} />
            Sezónny rebríček
          </button>

          <button
            className={view === 'all' ? 'active' : ''}
            onClick={() => {
              setView('all');
              setSelectedPlayer('all');
            }}
          >
            <TrendingUp size={16} />
            Celkový rebríček
          </button>
        </div>

        {view === 'season' && !seasonConfigured && (
          <p className="sp-stat-note">
            Sezónny rebríček zatiaľ nie je dostupný.
            Administrátor musí najskôr nastaviť obdobie sezóny.
          </p>
        )}

        {!dartsColumnAvailable && !loading && (
          <p className="sp-stat-note">
            Priemer je orientačný: databáza zatiaľ neukladá
            presný počet šípok pri každej návšteve.
          </p>
        )}

        {loading ? (
          <p className="sp-empty">Načítavam štatistiky…</p>
        ) : view === 'season' && !seasonConfigured ? (
          <p className="sp-empty">
            Nastavte dátumy sezóny pre zobrazenie rebríčka.
          </p>
        ) : !visibleRows.length ? (
          <p className="sp-empty">
            Zatiaľ nie sú dostupné žiadne štatistiky.
          </p>
        ) : (
          <div className="sp-stat-table-wrap">
            <table className="sp-stat-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Hráč</th>
                  <th>Z</th>
                  <th>V</th>
                  <th>P</th>
                  <th>Úspešnosť</th>
                  <th>Legy</th>
                  <th>Rozdiel</th>
                  <th>Priemer / 3 šípky</th>
                  <th>Najvyššia návšteva</th>
                  <th>Checkout</th>
                  <th>BUST</th>
                </tr>
              </thead>

              <tbody>
                {visibleRows.map((player, index) => (
                  <tr
                    key={player.id}
                    className={
                      String(player.id) === String(selectedPlayer)
                        ? 'selected'
                        : ''
                    }
                  >
                    <td>{index + 1}</td>

                    <td>
                      <strong>{player.name}</strong>
                      {player.nickname && (
                        <small>{player.nickname}</small>
                      )}
                    </td>

                    <td>{player.matches}</td>
                    <td>{player.wins}</td>
                    <td>{player.losses}</td>
                    <td>{player.winRate}%</td>
                    <td>
                      {player.legsFor}:{player.legsAgainst}
                    </td>
                    <td>
                      {player.legDifference > 0 ? '+' : ''}
                      {player.legDifference}
                    </td>
                    <td>{player.average.toFixed(2)}</td>
                    <td>{player.highVisit}</td>
                    <td>{player.checkouts}</td>
                    <td>{player.busts}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {selectedStats && (
        <div className="sp-panel sp-player-stat-card">
          <div className="sp-stat-section-title">
            <UserRound size={19} />
            <div>
              <strong>Profil hráča</strong>
              <span>{selectedStats.name}</span>
            </div>
          </div>

          <div className="sp-player-stat-grid">
            <div>
              <span>Odohrané zápasy</span>
              <strong>{selectedStats.matches}</strong>
            </div>
            <div>
              <span>Výhry</span>
              <strong>{selectedStats.wins}</strong>
            </div>
            <div>
              <span>Prehry</span>
              <strong>{selectedStats.losses}</strong>
            </div>
            <div>
              <span>Úspešnosť</span>
              <strong>{selectedStats.winRate}%</strong>
            </div>
            <div>
              <span>Priemer / 3 šípky</span>
              <strong>{selectedStats.average.toFixed(2)}</strong>
            </div>
            <div>
              <span>Najvyššia návšteva</span>
              <strong>{selectedStats.highVisit}</strong>
            </div>
            <div>
              <span>Checkouty</span>
              <strong>{selectedStats.checkouts}</strong>
            </div>
            <div>
              <span>Rozdiel legov</span>
              <strong>
                {selectedStats.legDifference > 0 ? '+' : ''}
                {selectedStats.legDifference}
              </strong>
            </div>
          </div>
        </div>
      )}

      <div className="sp-panel sp-history-panel">
        <div className="sp-stat-section-title">
          <History size={19} />
          <div>
            <strong>História zápasov</strong>
            <span>
              {view === 'season'
                ? 'Zápasy v nastavenej sezóne'
                : 'Všetky potvrdené dokončené zápasy'}
            </span>
          </div>
        </div>

        {loading ? (
          <p className="sp-empty">Načítavam históriu…</p>
        ) : !playerHistory.length ? (
          <p className="sp-empty">
            Pre zvolený výber zatiaľ nie je dostupná história zápasov.
          </p>
        ) : (
          <div className="sp-history-list">
            {playerHistory.map(match => (
              <div className="sp-history-row" key={match.id}>
                <div
                  className={`sp-history-result ${
                    selectedPlayer === 'all'
                      ? 'neutral'
                      : match.won
                        ? 'win'
                        : 'loss'
                  }`}
                >
                  {selectedPlayer === 'all'
                    ? 'VÍŤAZ'
                    : match.won
                      ? 'VÝHRA'
                      : 'PREHRA'}
                </div>

                <div className="sp-history-main">
                  <strong>
                    {match.playerName}
                    <span> – </span>
                    {match.opponentName}
                  </strong>

                  <small>
                    <CalendarDays size={12} />
                    {dateLabel(match.result_confirmed_at)}
                    {selectedPlayer === 'all'
                      ? ` · Víťaz: ${match.winnerName}`
                      : ''}
                  </small>
                </div>

                <div className="sp-history-score">
                  {match.ownScore} : {match.opponentScore}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <style>{`
        .sp-statistics .sp-season-panel {
          display:flex;
          justify-content:space-between;
          align-items:center;
          gap:15px;
          flex-wrap:wrap;
          padding:17px;
          margin-bottom:18px;
          background:#111f33;
          border:1px solid var(--line);
          border-radius:14px;
        }

        .sp-statistics .sp-season-info {
          display:flex;
          align-items:center;
          gap:13px;
        }

        .sp-statistics .sp-season-icon {
          width:45px;
          height:45px;
          display:grid;
          place-items:center;
          border-radius:12px;
          color:var(--gold2);
          background:#49371c;
        }

        .sp-statistics .sp-season-info>div:last-child {
          display:grid;
          gap:5px;
        }

        .sp-statistics .sp-season-info strong {
          font-size:16px;
        }

        .sp-statistics .sp-season-info small {
          color:var(--muted);
          font-size:11px;
        }

        .sp-statistics .sp-season-form {
          margin-bottom:18px;
        }

        .sp-statistics .sp-season-fields {
          display:grid;
          grid-template-columns:repeat(2,minmax(0,1fr));
          gap:14px;
          margin-top:15px;
        }

        .sp-statistics .sp-season-fields label {
          display:grid;
          gap:7px;
          color:var(--muted);
          font-size:12px;
        }

        .sp-statistics .sp-season-fields input {
          width:100%;
          min-height:42px;
          padding:9px 11px;
          border:1px solid var(--line);
          border-radius:9px;
          background:#0d192b;
          color:var(--text);
          color-scheme:dark;
        }

        .sp-statistics .sp-season-actions {
          display:flex;
          justify-content:flex-end;
          gap:10px;
          margin-top:16px;
        }

        .sp-statistics .sp-ranking-tabs {
          display:flex;
          gap:8px;
          flex-wrap:wrap;
          margin-bottom:15px;
        }

        .sp-statistics .sp-ranking-tabs button {
          display:flex;
          align-items:center;
          gap:8px;
          padding:10px 14px;
          border:1px solid var(--line);
          border-radius:9px;
          color:var(--muted);
          background:#0d192b;
          cursor:pointer;
          font-weight:700;
          font-size:12px;
        }

        .sp-statistics .sp-ranking-tabs button.active {
          color:var(--gold2);
          border-color:var(--gold);
          background:#49371c;
        }

        .sp-statistics .sp-stat-toolbar {
          display:flex;
          justify-content:space-between;
          gap:18px;
          align-items:center;
          margin-bottom:18px;
          flex-wrap:wrap;
        }

        .sp-statistics .sp-stat-heading {
          display:flex;
          align-items:center;
          gap:10px;
          color:var(--gold2);
        }

        .sp-statistics .sp-stat-filters {
          display:flex;
          gap:12px;
          align-items:end;
          flex-wrap:wrap;
        }

        .sp-statistics .sp-stat-filters label {
          min-width:180px;
        }

        .sp-statistics .sp-stat-filters .sp-search {
          max-width:220px;
        }

        .sp-statistics .sp-stat-note {
          color:var(--muted);
          font-size:12px;
          margin:0 0 12px;
        }

        .sp-statistics .sp-stat-table-wrap {
          overflow-x:auto;
        }

        .sp-statistics .sp-stat-table {
          width:100%;
          border-collapse:collapse;
          white-space:nowrap;
          font-size:12px;
        }

        .sp-statistics .sp-stat-table th,
        .sp-statistics .sp-stat-table td {
          padding:12px 10px;
          text-align:right;
          border-top:1px solid var(--line);
        }

        .sp-statistics .sp-stat-table th {
          color:var(--gold);
          font-size:10px;
          text-transform:uppercase;
        }

        .sp-statistics .sp-stat-table th:nth-child(2),
        .sp-statistics .sp-stat-table td:nth-child(2) {
          text-align:left;
        }

        .sp-statistics .sp-stat-table td strong,
        .sp-statistics .sp-stat-table td small {
          display:block;
        }

        .sp-statistics .sp-stat-table td small {
          color:var(--muted);
          margin-top:3px;
        }

        .sp-statistics .sp-stat-section-title {
          display:flex;
          align-items:center;
          gap:11px;
          color:var(--gold2);
          margin-bottom:17px;
        }

        .sp-statistics .sp-stat-section-title>div {
          display:grid;
          gap:4px;
        }

        .sp-statistics .sp-stat-section-title strong {
          font-size:16px;
        }

        .sp-statistics .sp-stat-section-title span {
          font-size:11px;
          color:var(--muted);
        }

        .sp-statistics .sp-player-stat-card,
        .sp-statistics .sp-history-panel {
          margin-top:18px;
        }

        .sp-statistics .sp-player-stat-grid {
          display:grid;
          grid-template-columns:repeat(4,minmax(0,1fr));
          gap:10px;
        }

        .sp-statistics .sp-player-stat-grid>div {
          background:#0d192b;
          border:1px solid var(--line);
          border-radius:10px;
          padding:13px;
          display:grid;
          gap:7px;
        }

        .sp-statistics .sp-player-stat-grid span {
          color:var(--muted);
          font-size:11px;
        }

        .sp-statistics .sp-player-stat-grid strong {
          font-size:21px;
          color:var(--gold2);
        }

        .sp-statistics .sp-history-list {
          display:grid;
          gap:8px;
        }

        .sp-statistics .sp-history-row {
          display:grid;
          grid-template-columns:75px minmax(0,1fr) auto;
          gap:13px;
          align-items:center;
          padding:12px;
          background:#0d192b;
          border:1px solid var(--line);
          border-radius:10px;
        }

        .sp-statistics .sp-history-result {
          font-size:10px;
          font-weight:900;
          text-align:center;
          padding:7px 5px;
          border-radius:7px;
        }

        .sp-statistics .sp-history-result.win {
          color:#70e0b0;
          background:#123d32;
        }

        .sp-statistics .sp-history-result.loss {
          color:#ff9ca3;
          background:#48242b;
        }

        .sp-statistics .sp-history-result.neutral {
          color:var(--gold2);
          background:#49371c;
        }

        .sp-statistics .sp-history-main {
          display:grid;
          gap:6px;
          min-width:0;
        }

        .sp-statistics .sp-history-main strong {
          font-size:12px;
          overflow-wrap:anywhere;
        }

        .sp-statistics .sp-history-main strong span {
          color:var(--muted);
          padding:0 3px;
        }

        .sp-statistics .sp-history-main small {
          display:flex;
          align-items:center;
          gap:5px;
          color:var(--muted);
          font-size:10px;
        }

        .sp-statistics .sp-history-score {
          font-size:17px;
          font-weight:900;
          color:var(--gold2);
          white-space:nowrap;
        }

        @media(max-width:700px) {
          .sp-statistics .sp-stat-filters {
            width:100%;
          }

          .sp-statistics .sp-stat-filters label {
            width:100%;
          }

          .sp-statistics .sp-stat-filters .sp-search {
            max-width:none;
          }

          .sp-statistics .sp-player-stat-grid {
            grid-template-columns:repeat(2,minmax(0,1fr));
          }

          .sp-statistics .sp-season-fields {
            grid-template-columns:1fr;
          }

          .sp-statistics .sp-history-row {
            grid-template-columns:62px minmax(0,1fr) auto;
            gap:8px;
            padding:10px;
          }

          .sp-statistics .sp-history-score {
            font-size:15px;
          }
        }
      `}</style>
    </div>
  );
}
