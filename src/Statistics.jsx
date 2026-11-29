
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from './supabase';
import {
  BarChart3, Trophy, Target, Crosshair, Search, RefreshCw,
  History, UserRound, CalendarDays, ArrowLeft, Eye,
  X, CheckCircle2, AlertTriangle, Clock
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

export default function Statistics({ clubId, players = [] }) {
  const [matches, setMatches] = useState([]);
  const [visits, setVisits] = useState([]);
  const [loading, setLoading] = useState(Boolean(clubId));
  const [error, setError] = useState('');
  const [selectedPlayer, setSelectedPlayer] = useState('all');
  const [search, setSearch] = useState('');
  const [dartsColumnAvailable, setDartsColumnAvailable] = useState(true);

  const [selectedMatch, setSelectedMatch] = useState(null);
  const [matchVisits, setMatchVisits] = useState([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');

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
        .select('id, player1_id, player2_id, score1, score2, winner_id, result_confirmed_at, status')
        .eq('club_id', clubId)
        .eq('status', 'finished')
        .not('result_confirmed_at', 'is', null)
        .not('winner_id', 'is', null);

      if (matchError) throw matchError;

      const confirmedMatches = (matchRows || []).sort((a, b) =>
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
        .select('match_id, player_id, visit_score, is_bust, is_checkout, darts_thrown')
        .in('match_id', matchIds);

      let visitRows;

      if (!withDarts.error) {
        visitRows = withDarts.data || [];
        setDartsColumnAvailable(true);
      } else if (/darts_thrown|column .* does not exist|schema cache/i.test(withDarts.error.message || '')) {
        const withoutDarts = await supabase
          .from('match_visits')
          .select('match_id, player_id, visit_score, is_bust, is_checkout')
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
  }, [load]);

  const playerNames = useMemo(() => new Map(
    players.map(player => [
      String(player.id),
      player.name || 'Neznámy hráč'
    ])
  ), [players]);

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

    matches.forEach(match => {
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

    visits.forEach(visit => {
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

    return result.map(player => ({
      ...player,
      average: player.darts
        ? (player.points / player.darts) * 3
        : 0,
      winRate: percent(player.wins, player.matches),
      legDifference: player.legsFor - player.legsAgainst
    })).sort((a, b) =>
      b.wins - a.wins ||
      b.winRate - a.winRate ||
      b.legDifference - a.legDifference ||
      b.average - a.average
    );
  }, [players, matches, visits]);

  const selectedStats = selectedPlayer === 'all'
    ? null
    : rows.find(player =>
        String(player.id) === String(selectedPlayer)
      ) || null;

  const visibleRows = rows.filter(player =>
    (selectedPlayer === 'all' ||
      String(player.id) === String(selectedPlayer)) &&
    `${player.name} ${player.nickname || ''}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  const openPlayer = playerId => {
    setSelectedPlayer(String(playerId));
    setSearch('');
  };

  const showAllPlayers = () => {
    setSelectedPlayer('all');
    setSearch('');
  };

  const playerHistory = useMemo(() => matches
    .filter(match =>
      selectedPlayer === 'all' ||
      String(match.player1_id) === String(selectedPlayer) ||
      String(match.player2_id) === String(selectedPlayer)
    )
    .slice(0, selectedPlayer === 'all' ? 12 : 50)
    .map(match => {
      const isPlayer1 = selectedPlayer === 'all'
        ? true
        : String(match.player1_id) === String(selectedPlayer);

      const playerId = isPlayer1
        ? match.player1_id
        : match.player2_id;

      const opponentId = isPlayer1
        ? match.player2_id
        : match.player1_id;

      const won = String(match.winner_id) === String(playerId);

      return {
        ...match,
        playerName: playerNames.get(String(playerId)) || 'Neznámy hráč',
        opponentName: playerNames.get(String(opponentId)) || 'Neznámy hráč',
        winnerName: playerNames.get(String(match.winner_id)) || 'Neznámy hráč',
        ownScore: isPlayer1
          ? number(match.score1)
          : number(match.score2),
        opponentScore: isPlayer1
          ? number(match.score2)
          : number(match.score1),
        won
      };
    }), [matches, selectedPlayer, playerNames]);

  const totals = useMemo(() => ({
    matches: matches.length,
    visits: visits.length,
    checkouts: visits.filter(visit => visit.is_checkout).length
  }), [matches, visits]);

  const openMatchDetail = async match => {
    setSelectedMatch(match);
    setMatchVisits([]);
    setDetailError('');
    setDetailLoading(true);

    try {
      const { data, error: visitsError } = await supabase
        .from('match_visits')
        .select('*')
        .eq('match_id', match.id);

      if (visitsError) throw visitsError;

      const orderedVisits = (data || []).sort((a, b) => {
        const first = number(a.visit_number);
        const second = number(b.visit_number);

        if (first && second) return first - second;
        if (first) return -1;
        if (second) return 1;
        return 0;
      });

      setMatchVisits(orderedVisits);
    } catch (err) {
      setDetailError(
        err?.message || 'Detail zápasu sa nepodarilo načítať.'
      );
    } finally {
      setDetailLoading(false);
    }
  };

  const closeMatchDetail = () => {
    setSelectedMatch(null);
    setMatchVisits([]);
    setDetailError('');
  };

  const getVisitPlayerName = visit =>
    playerNames.get(String(visit.player_id)) || 'Neznámy hráč';

  // Výpočet štatistík každého hráča z návštev konkrétneho zápasu.
  const matchPlayerStats = useMemo(() => {
    if (!selectedMatch) return [];

    const ids = [
      selectedMatch.player1_id,
      selectedMatch.player2_id
    ];

    return ids.map((playerId, index) => {
      const ownVisits = matchVisits.filter(
        visit => String(visit.player_id) === String(playerId)
      );

      let points = 0;
      let darts = 0;
      let highVisit = 0;
      let count180 = 0;
      let checkouts = 0;
      let busts = 0;
      let checkoutAttempts = 0;
      let hasCheckoutData = true;
      let exactDarts = true;

      ownVisits.forEach(visit => {
        const isBust = visit.is_bust === true;
        const isCheckout = visit.is_checkout === true;
        const score = isBust ? 0 : number(visit.visit_score);
        const thrown = number(visit.darts_thrown);

        points += score;

        if (thrown > 0) {
          darts += thrown;
        } else {
          darts += 3;
          exactDarts = false;
        }

        if (!isBust) {
          highVisit = Math.max(highVisit, score);
          if (score === 180) count180++;
        }

        if (isBust) busts++;
        if (isCheckout) checkouts++;

        // Checkout pokus sa počíta iba vtedy, ak je uložený
        // počiatočný zostávajúci stav hráča.
        const remainingField = index === 0
          ? visit.remaining1_before
          : visit.remaining2_before;

        if (remainingField === undefined || remainingField === null) {
          hasCheckoutData = false;
        } else {
          const remaining = number(remainingField);
          if (remaining > 1 && remaining <= 170) {
            checkoutAttempts++;
          }
        }
      });

      const average = darts > 0
        ? (points / darts) * 3
        : 0;

      return {
        id: playerId,
        name: playerNames.get(String(playerId)) || `Hráč ${index + 1}`,
        visits: ownVisits.length,
        points,
        darts,
        average,
        highVisit,
        count180,
        checkouts,
        busts,
        checkoutAttempts,
        checkoutRate: hasCheckoutData && checkoutAttempts > 0
          ? Math.round((checkouts / checkoutAttempts) * 100)
          : null,
        exactDarts
      };
    });
  }, [selectedMatch, matchVisits, playerNames]);

  const matchPlayer1Name = selectedMatch
    ? playerNames.get(String(selectedMatch.player1_id)) || 'Hráč 1'
    : '';

  const matchPlayer2Name = selectedMatch
    ? playerNames.get(String(selectedMatch.player2_id)) || 'Hráč 2'
    : '';

  const matchWinnerName = selectedMatch
    ? playerNames.get(String(selectedMatch.winner_id)) || 'Neznámy hráč'
    : '';

  return (
    <div className="sp-statistics">
      <div className="sp-page-title">
        <div>
          <span className="sp-kicker">ŠÍPKY PRO / ANALYTIKA KLUBU</span>
          <h1>Štatistiky</h1>
          <p>
            Výsledky a výkonnosť hráčov klubu.
            Započítavajú sa iba potvrdené dokončené zápasy.
          </p>
        </div>

        <button
          className="sp-outline"
          onClick={load}
          disabled={loading || !clubId}
        >
          <RefreshCw size={15} /> Obnoviť
        </button>
      </div>

      {error && <div className="sp-message">{error}</div>}

      <div className="sp-overview-grid">
        <div className="sp-overview-card">
          <Trophy />
          <span>Potvrdené zápasy</span>
          <strong>{totals.matches}</strong>
        </div>

        <div className="sp-overview-card">
          <Target />
          <span>Zapísané návštevy</span>
          <strong>{totals.visits}</strong>
        </div>

        <div className="sp-overview-card">
          <Crosshair />
          <span>Checkouty</span>
          <strong>{totals.checkouts}</strong>
        </div>
      </div>

      <div className="sp-panel">
        <div className="sp-stat-toolbar">
          <div className="sp-stat-heading">
            <BarChart3 size={19} />
            <strong>
              {selectedStats
                ? `Rebríček – ${selectedStats.name}`
                : 'Rebríček hráčov'}
            </strong>
          </div>

          <div className="sp-stat-filters">
            <label>
              Hráč
              <select
                value={selectedPlayer}
                onChange={event => {
                  setSelectedPlayer(event.target.value);
                  setSearch('');
                }}
              >
                <option value="all">Všetci hráči</option>
                {players.map(player => (
                  <option key={player.id} value={player.id}>
                    {player.name || 'Neznámy hráč'}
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

        {!dartsColumnAvailable && !loading && (
          <p className="sp-stat-note">
            Priemer je orientačný: databáza zatiaľ neukladá
            presný počet šípok pri každej návšteve.
          </p>
        )}

        {loading ? (
          <p className="sp-empty">Načítavam štatistiky…</p>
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
                      <button
                        type="button"
                        className="sp-player-link"
                        onClick={() => openPlayer(player.id)}
                        title={`Otvoriť profil hráča ${player.name}`}
                      >
                        <span>{player.name}</span>
                        <Eye size={14} />
                      </button>
                      {player.nickname && <small>{player.nickname}</small>}
                    </td>
                    <td>{player.matches}</td>
                    <td>{player.wins}</td>
                    <td>{player.losses}</td>
                    <td>{player.winRate}%</td>
                    <td>{player.legsFor}:{player.legsAgainst}</td>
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
          <div className="sp-profile-toolbar">
            <div className="sp-stat-section-title">
              <UserRound size={22} />
              <div>
                <strong>Profil hráča</strong>
                <span>{selectedStats.name}</span>
              </div>
            </div>

            <button
              type="button"
              className="sp-outline"
              onClick={showAllPlayers}
            >
              <ArrowLeft size={15} />
              Všetci hráči
            </button>
          </div>

          <div className="sp-player-stat-grid">
            <div><span>Odohrané zápasy</span><strong>{selectedStats.matches}</strong></div>
            <div><span>Výhry</span><strong>{selectedStats.wins}</strong></div>
            <div><span>Prehry</span><strong>{selectedStats.losses}</strong></div>
            <div><span>Úspešnosť</span><strong>{selectedStats.winRate}%</strong></div>
            <div><span>Priemer / 3 šípky</span><strong>{selectedStats.average.toFixed(2)}</strong></div>
            <div><span>Najvyššia návšteva</span><strong>{selectedStats.highVisit}</strong></div>
            <div><span>Checkouty</span><strong>{selectedStats.checkouts}</strong></div>
            <div>
              <span>Rozdiel legov</span>
              <strong>
                {selectedStats.legDifference > 0 ? '+' : ''}
                {selectedStats.legDifference}
              </strong>
            </div>
            <div><span>Počet návštev</span><strong>{selectedStats.visits}</strong></div>
            <div><span>Počet BUST</span><strong>{selectedStats.busts}</strong></div>
            <div><span>Vyhrané legy</span><strong>{selectedStats.legsFor}</strong></div>
            <div><span>Prehrané legy</span><strong>{selectedStats.legsAgainst}</strong></div>
          </div>
        </div>
      )}

      <div className="sp-panel sp-history-panel">
        <div className="sp-stat-section-title">
          <History size={19} />
          <div>
            <strong>História zápasov</strong>
            <span>
              {selectedPlayer === 'all'
                ? 'Posledných 12 potvrdených zápasov klubu'
                : `Zápasy hráča ${selectedStats?.name || ''}`}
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
                      : match.won ? 'win' : 'loss'
                  }`}
                >
                  {selectedPlayer === 'all'
                    ? 'VÍŤAZ'
                    : match.won ? 'VÝHRA' : 'PREHRA'}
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

                <button
                  type="button"
                  className="sp-match-detail-button"
                  onClick={() => openMatchDetail(match)}
                >
                  <Eye size={15} />
                  <span>Detail</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {selectedMatch && (
        <div className="sp-match-detail-overlay">
          <div className="sp-match-detail-modal">
            <div className="sp-match-detail-header">
              <div>
                <span className="sp-kicker">ŠÍPKY PRO / DETAIL ZÁPASU</span>
                <h2>Detail zápasu</h2>
                <p>
                  <CalendarDays size={13} />
                  {dateLabel(selectedMatch.result_confirmed_at)}
                </p>
              </div>

              <button
                type="button"
                className="sp-detail-close"
                onClick={closeMatchDetail}
                aria-label="Zavrieť detail"
              >
                <X size={21} />
              </button>
            </div>

            <div className="sp-detail-scoreboard">
              <div className="sp-detail-player">
                <span>HRÁČ 1</span>
                <strong>{matchPlayer1Name}</strong>
                {String(selectedMatch.winner_id) === String(selectedMatch.player1_id) && (
                  <small><Trophy size={13} /> VÍŤAZ</small>
                )}
              </div>

              <div className="sp-detail-final-score">
                <span>KONEČNÝ VÝSLEDOK</span>
                <strong>
                  {number(selectedMatch.score1)}
                  <i>:</i>
                  {number(selectedMatch.score2)}
                </strong>
                <small>Vyhrané legy</small>
              </div>

              <div className="sp-detail-player">
                <span>HRÁČ 2</span>
                <strong>{matchPlayer2Name}</strong>
                {String(selectedMatch.winner_id) === String(selectedMatch.player2_id) && (
                  <small><Trophy size={13} /> VÍŤAZ</small>
                )}
              </div>
            </div>

            <div className="sp-detail-winner">
              <Trophy size={16} />
              Víťaz zápasu: <strong>{matchWinnerName}</strong>
            </div>

            <div className="sp-detail-stats-heading">
              <BarChart3 size={18} />
              <strong>Štatistiky hráčov v zápase</strong>
            </div>

            {!detailLoading && !detailError && matchVisits.length > 0 && (
              <>
                <div className="sp-detail-player-stats">
                  {matchPlayerStats.map((stat, index) => (
                    <div className="sp-detail-player-stat-card" key={stat.id}>
                      <div className="sp-detail-player-stat-name">
                        <span>HRÁČ {index + 1}</span>
                        <strong>{stat.name}</strong>
                      </div>

                      <div className="sp-detail-stat-grid">
                        <div>
                          <span>Priemer / 3 šípky</span>
                          <strong>{stat.average.toFixed(2)}</strong>
                        </div>
                        <div>
                          <span>Najvyššia návšteva</span>
                          <strong>{stat.highVisit}</strong>
                        </div>
                        <div>
                          <span>Počet 180</span>
                          <strong>{stat.count180}</strong>
                        </div>
                        <div>
                          <span>Checkouty</span>
                          <strong>{stat.checkouts}</strong>
                        </div>
                        <div>
                          <span>BUST</span>
                          <strong>{stat.busts}</strong>
                        </div>
                        <div>
                          <span>Checkout úspešnosť</span>
                          <strong>
                            {stat.checkoutRate === null
                              ? '—'
                              : `${stat.checkoutRate}%`}
                          </strong>
                        </div>
                      </div>

                      {!stat.exactDarts && (
                        <p className="sp-detail-stat-note">
                          Priemer je orientačný, pretože pri niektorých
                          návštevách chýba presný počet šípok.
                        </p>
                      )}

                      {stat.checkoutRate === null && (
                        <p className="sp-detail-stat-note">
                          Úspešnosť checkoutov nie je možné vypočítať:
                          chýbajú údaje o zostávajúcich bodoch pred návštevou.
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </>
            )}

            <div className="sp-detail-visits-heading">
              <div>
                <History size={18} />
                <strong>Priebeh zápasu</strong>
              </div>
              <span>{matchVisits.length} návštev</span>
            </div>

            {detailLoading ? (
              <div className="sp-detail-loading">
                <RefreshCw size={20} />
                Načítavam priebeh zápasu…
              </div>
            ) : detailError ? (
              <div className="sp-detail-error">
                <AlertTriangle size={17} />
                {detailError}
              </div>
            ) : !matchVisits.length ? (
              <div className="sp-detail-empty">
                K tomuto zápasu nie sú v databáze uložené jednotlivé návštevy.
                Konečný výsledok zápasu je dostupný vyššie.
              </div>
            ) : (
              <div className="sp-detail-visits-table-wrap">
                <table className="sp-detail-visits-table">
                  <thead>
                    <tr>
                      <th>Č.</th>
                      <th>Hráč</th>
                      <th>Skóre</th>
                      <th>Šípky</th>
                      <th>Stav</th>
                    </tr>
                  </thead>
                  <tbody>
                    {matchVisits.map((visit, index) => {
                      const isBust = visit.is_bust === true;
                      const isCheckout = visit.is_checkout === true;
                      const score = isBust ? 0 : number(visit.visit_score);

                      return (
                        <tr
                          key={visit.id || `${visit.player_id}-${index}`}
                          className={isBust ? 'bust-row' : isCheckout ? 'checkout-row' : ''}
                        >
                          <td>{number(visit.visit_number) || index + 1}</td>
                          <td className="sp-detail-visit-player">
                            {getVisitPlayerName(visit)}
                          </td>
                          <td className="sp-detail-visit-score">
                            {isBust ? 'BUST' : score}
                          </td>
                          <td>
                            {number(visit.darts_thrown) > 0
                              ? visit.darts_thrown
                              : '—'}
                          </td>
                          <td>
                            {isBust ? (
                              <span className="sp-visit-status bust">
                                <AlertTriangle size={12} /> BUST
                              </span>
                            ) : isCheckout ? (
                              <span className="sp-visit-status checkout">
                                <CheckCircle2 size={12} /> CHECKOUT
                              </span>
                            ) : (
                              <span className="sp-visit-status normal">
                                Návšteva
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <div className="sp-detail-footer">
              <span>
                <Clock size={13} />
                Potvrdené: {dateLabel(selectedMatch.result_confirmed_at)}
              </span>

              <button
                type="button"
                className="sp-outline"
                onClick={closeMatchDetail}
              >
                <ArrowLeft size={15} />
                Späť na históriu
              </button>
            </div>
          </div>
        </div>
      )}

      <style>{`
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

        .sp-stat-filters {
          display:flex;
          gap:12px;
          align-items:end;
          flex-wrap:wrap;
        }

        .sp-stat-filters label { min-width:180px; }
        .sp-stat-filters .sp-search { max-width:220px; }

        .sp-stat-note {
          color:var(--muted);
          font-size:12px;
          margin:0 0 12px;
        }

        .sp-stat-table-wrap { overflow-x:auto; }

        .sp-stat-table {
          width:100%;
          border-collapse:collapse;
          white-space:nowrap;
          font-size:12px;
        }

        .sp-stat-table th,
        .sp-stat-table td {
          padding:12px 10px;
          text-align:right;
          border-top:1px solid var(--line);
        }

        .sp-stat-table th {
          color:var(--gold);
          font-size:10px;
          text-transform:uppercase;
        }

        .sp-stat-table th:nth-child(2),
        .sp-stat-table td:nth-child(2) { text-align:left; }

        .sp-stat-table td strong,
        .sp-stat-table td small { display:block; }

        .sp-stat-table td small {
          color:var(--muted);
          margin-top:3px;
        }

        .sp-player-link {
          display:inline-flex;
          align-items:center;
          gap:7px;
          border:0;
          padding:3px 0;
          background:transparent;
          color:var(--gold2);
          font:inherit;
          font-weight:800;
          cursor:pointer;
          text-align:left;
        }

        .sp-player-link:hover {
          color:#fff;
          text-decoration:underline;
        }

        .sp-player-link svg { opacity:.65; }

        .sp-statistics .sp-stat-section-title {
          display:flex;
          align-items:center;
          gap:11px;
          color:var(--gold2);
          margin-bottom:17px;
        }

        .sp-stat-section-title>div {
          display:grid;
          gap:4px;
        }

        .sp-stat-section-title strong { font-size:16px; }

        .sp-stat-section-title span {
          font-size:11px;
          color:var(--muted);
        }

        .sp-player-stat-card,
        .sp-history-panel { margin-top:18px; }

        .sp-profile-toolbar {
          display:flex;
          align-items:center;
          justify-content:space-between;
          gap:12px;
          flex-wrap:wrap;
        }

        .sp-profile-toolbar .sp-stat-section-title {
          margin-bottom:17px;
        }

        .sp-player-stat-grid {
          display:grid;
          grid-template-columns:repeat(4,minmax(0,1fr));
          gap:10px;
        }

        .sp-player-stat-grid>div {
          background:#0d192b;
          border:1px solid var(--line);
          border-radius:10px;
          padding:13px;
          display:grid;
          gap:7px;
        }

        .sp-player-stat-grid span {
          color:var(--muted);
          font-size:11px;
        }

        .sp-player-stat-grid strong {
          font-size:21px;
          color:var(--gold2);
        }

        .sp-history-list {
          display:grid;
          gap:8px;
        }

        .sp-history-row {
          display:grid;
          grid-template-columns:75px minmax(0,1fr) auto auto;
          gap:13px;
          align-items:center;
          padding:12px;
          background:#0d192b;
          border:1px solid var(--line);
          border-radius:10px;
        }

        .sp-history-result {
          font-size:10px;
          font-weight:900;
          text-align:center;
          padding:7px 5px;
          border-radius:7px;
        }

        .sp-history-result.win {
          color:#70e0b0;
          background:#123d32;
        }

        .sp-history-result.loss {
          color:#ff9ca3;
          background:#48242b;
        }

        .sp-history-result.neutral {
          color:var(--gold2);
          background:#49371c;
        }

        .sp-history-main {
          display:grid;
          gap:6px;
          min-width:0;
        }

        .sp-history-main strong {
          font-size:12px;
          overflow-wrap:anywhere;
        }

        .sp-history-main strong span {
          color:var(--muted);
          padding:0 3px;
        }

        .sp-history-main small {
          display:flex;
          align-items:center;
          gap:5px;
          color:var(--muted);
          font-size:10px;
        }

        .sp-history-score {
          font-size:17px;
          font-weight:900;
          color:var(--gold2);
          white-space:nowrap;
        }

        .sp-match-detail-button {
          display:inline-flex;
          align-items:center;
          justify-content:center;
          gap:6px;
          padding:8px 11px;
          border:1px solid var(--line);
          border-radius:8px;
          color:var(--gold2);
          background:#17253a;
          font-size:11px;
          font-weight:800;
          cursor:pointer;
          white-space:nowrap;
        }

        .sp-match-detail-button:hover {
          border-color:var(--gold);
          background:#24344b;
        }

        .sp-match-detail-overlay {
          position:fixed;
          inset:0;
          z-index:9999;
          display:flex;
          align-items:center;
          justify-content:center;
          padding:18px;
          background:rgba(2,7,15,.88);
          backdrop-filter:blur(5px);
        }

        .sp-match-detail-modal {
          width:min(900px,100%);
          max-height:92vh;
          overflow-y:auto;
          padding:22px;
          border:1px solid var(--line);
          border-radius:16px;
          background:#101d30;
          color:#fff;
          box-shadow:0 25px 80px rgba(0,0,0,.55);
        }

        .sp-match-detail-header {
          display:flex;
          justify-content:space-between;
          align-items:flex-start;
          gap:15px;
          margin-bottom:20px;
        }

        .sp-match-detail-header h2 {
          margin:6px 0;
          font-size:24px;
        }

        .sp-match-detail-header p {
          display:flex;
          align-items:center;
          gap:6px;
          color:var(--muted);
          font-size:12px;
          margin:0;
        }

        .sp-detail-close {
          display:grid;
          place-items:center;
          width:38px;
          height:38px;
          border:1px solid var(--line);
          border-radius:9px;
          color:#fff;
          background:#19283d;
          cursor:pointer;
        }

        .sp-detail-scoreboard {
          display:grid;
          grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);
          gap:15px;
          align-items:center;
          padding:20px 14px;
          border:1px solid var(--line);
          border-radius:13px;
          background:#0b1728;
        }

        .sp-detail-player {
          display:grid;
          gap:8px;
          min-width:0;
        }

        .sp-detail-player:last-child { text-align:right; }

        .sp-detail-player>span,
        .sp-detail-final-score>span {
          color:var(--muted);
          font-size:10px;
          font-weight:800;
          letter-spacing:1px;
        }

        .sp-detail-player>strong {
          font-size:clamp(14px,2.5vw,20px);
          overflow-wrap:anywhere;
        }

        .sp-detail-player small {
          display:flex;
          align-items:center;
          gap:5px;
          color:var(--gold2);
          font-size:10px;
          font-weight:900;
        }

        .sp-detail-player:last-child small { justify-content:flex-end; }

        .sp-detail-final-score {
          display:grid;
          justify-items:center;
          gap:5px;
        }

        .sp-detail-final-score>strong {
          display:flex;
          align-items:center;
          gap:9px;
          color:var(--gold2);
          font-size:clamp(30px,5vw,46px);
          font-weight:950;
        }

        .sp-detail-final-score i {
          color:var(--muted);
          font-style:normal;
          font-size:22px;
        }

        .sp-detail-final-score small {
          color:var(--muted);
          font-size:10px;
        }

        .sp-detail-winner {
          display:flex;
          align-items:center;
          justify-content:center;
          gap:7px;
          margin:12px 0 22px;
          padding:11px;
          border:1px solid rgba(219,174,85,.25);
          border-radius:9px;
          color:var(--gold2);
          background:rgba(219,174,85,.08);
          font-size:12px;
        }

        .sp-detail-winner strong { color:#fff; }

        .sp-detail-stats-heading {
          display:flex;
          align-items:center;
          gap:9px;
          color:var(--gold2);
          margin:0 0 12px;
        }

        .sp-detail-stats-heading strong { font-size:15px; }

        .sp-detail-player-stats {
          display:grid;
          grid-template-columns:repeat(2,minmax(0,1fr));
          gap:12px;
          margin-bottom:22px;
        }

        .sp-detail-player-stat-card {
          padding:14px;
          border:1px solid var(--line);
          border-radius:11px;
          background:#0b1728;
          min-width:0;
        }

        .sp-detail-player-stat-name {
          display:grid;
          gap:5px;
          padding-bottom:11px;
          margin-bottom:11px;
          border-bottom:1px solid var(--line);
        }

        .sp-detail-player-stat-name span {
          color:var(--muted);
          font-size:9px;
          font-weight:900;
          letter-spacing:1px;
        }

        .sp-detail-player-stat-name strong {
          color:var(--gold2);
          font-size:15px;
          overflow-wrap:anywhere;
        }

        .sp-detail-stat-grid {
          display:grid;
          grid-template-columns:repeat(2,minmax(0,1fr));
          gap:9px;
        }

        .sp-detail-stat-grid>div {
          display:grid;
          gap:5px;
          padding:9px;
          border:1px solid var(--line);
          border-radius:8px;
          background:#101e32;
        }

        .sp-detail-stat-grid span {
          color:var(--muted);
          font-size:10px;
        }

        .sp-detail-stat-grid strong {
          color:var(--gold2);
          font-size:19px;
          font-weight:900;
        }

        .sp-detail-stat-note {
          margin:10px 0 0;
          color:var(--muted);
          font-size:10px;
          line-height:1.5;
        }

        .sp-detail-visits-heading {
          display:flex;
          justify-content:space-between;
          align-items:center;
          gap:10px;
          margin-bottom:12px;
        }

        .sp-detail-visits-heading>div {
          display:flex;
          align-items:center;
          gap:9px;
          color:var(--gold2);
        }

        .sp-detail-visits-heading strong { font-size:15px; }

        .sp-detail-visits-heading>span {
          color:var(--muted);
          font-size:11px;
        }

        .sp-detail-visits-table-wrap {
          overflow-x:auto;
          border:1px solid var(--line);
          border-radius:10px;
        }

        .sp-detail-visits-table {
          width:100%;
          border-collapse:collapse;
          font-size:12px;
          white-space:nowrap;
        }

        .sp-detail-visits-table th,
        .sp-detail-visits-table td {
          padding:11px 12px;
          text-align:left;
          border-bottom:1px solid var(--line);
        }

        .sp-detail-visits-table th {
          color:var(--gold);
          background:#0b1728;
          font-size:10px;
          text-transform:uppercase;
        }

        .sp-detail-visits-table tbody tr:last-child td { border-bottom:0; }
        .sp-detail-visits-table .bust-row { background:rgba(255,90,100,.07); }
        .sp-detail-visits-table .checkout-row { background:rgba(70,210,150,.07); }

        .sp-detail-visit-player { font-weight:800; }

        .sp-detail-visit-score {
          font-size:15px;
          font-weight:900;
          color:var(--gold2);
        }

        .sp-visit-status {
          display:inline-flex;
          align-items:center;
          gap:5px;
          font-size:10px;
          font-weight:900;
        }

        .sp-visit-status.bust { color:#ff8d96; }
        .sp-visit-status.checkout { color:#70e0b0; }
        .sp-visit-status.normal { color:var(--muted); }

        .sp-detail-loading,
        .sp-detail-empty,
        .sp-detail-error {
          display:flex;
          align-items:center;
          justify-content:center;
          gap:9px;
          min-height:85px;
          padding:15px;
          border:1px solid var(--line);
          border-radius:10px;
          color:var(--muted);
          background:#0b1728;
          font-size:12px;
          text-align:center;
        }

        .sp-detail-error { color:#ff9ca3; }

        .sp-detail-footer {
          display:flex;
          justify-content:space-between;
          align-items:center;
          gap:12px;
          flex-wrap:wrap;
          margin-top:18px;
          padding-top:14px;
          border-top:1px solid var(--line);
        }

        .sp-detail-footer>span {
          display:flex;
          align-items:center;
          gap:6px;
          color:var(--muted);
          font-size:10px;
        }

        @media(max-width:700px) {
          .sp-stat-filters { width:100%; }
          .sp-stat-filters label { width:100%; }
          .sp-stat-filters .sp-search { max-width:none; }

          .sp-player-stat-grid {
            grid-template-columns:repeat(2,minmax(0,1fr));
          }

          .sp-history-row {
            grid-template-columns:62px minmax(0,1fr) auto;
            gap:8px;
            padding:10px;
          }

          .sp-history-score { font-size:15px; }

          .sp-match-detail-button {
            grid-column:2 / 4;
            justify-self:end;
          }

          .sp-match-detail-modal { padding:15px; }

          .sp-detail-scoreboard {
            gap:7px;
            padding:15px 8px;
          }

          .sp-detail-player>strong { font-size:13px; }
          .sp-detail-final-score>strong { font-size:29px; }

          .sp-detail-final-score>span {
            font-size:8px;
            text-align:center;
          }

          .sp-detail-player-stats {
            grid-template-columns:1fr;
          }

          .sp-detail-visits-table th,
          .sp-detail-visits-table td {
            padding:9px 8px;
          }
        }
      `}</style>
    </div>
  );
}
