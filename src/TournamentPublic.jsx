import React, { useEffect, useMemo, useState } from 'react';
import { supabase } from './supabase';

const REFRESH_INTERVAL = 5000;

const TABS = [
  ['overview', 'Prehľad'],
  ['live', 'Živé zápasy'],
  ['results', 'Výsledky'],
  ['groups', 'Skupiny a tabuľky'],
  ['playoff', 'Playoff pavúk'],
  ['stats', 'Štatistiky'],
];

const finished = m =>
  ['completed', 'finished'].includes(String(m.status || '').toLowerCase());

const live = m =>
  ['ongoing', 'playing', 'live'].includes(String(m.status || '').toLowerCase()) ||
  String(m.live_status || '').toLowerCase() === 'playing';

const playerName = (players, id) =>
  players.find(p => String(p.id) === String(id))?.name || 'Neznámy hráč';

const roundName = round => {
  if (round === 1) return '1. kolo';
  if (round === 2) return '2. kolo';
  if (round === 3) return 'Semifinále';
  if (round === 4) return 'Finále';
  return `${round}. kolo`;
};

export default function TournamentPublic({ tournamentId, onBack }) {
  const [tournament, setTournament] = useState(null);
  const [registrations, setRegistrations] = useState([]);
  const [matches, setMatches] = useState([]);
  const [groups, setGroups] = useState([]);
  const [players, setPlayers] = useState([]);
  const [tab, setTab] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updatedAt, setUpdatedAt] = useState(null);

  async function loadData() {
    if (!tournamentId) {
      setError('Chýba identifikátor turnaja.');
      setLoading(false);
      return;
    }

    try {
      const { data: tournamentData, error: tournamentError } = await supabase
        .from('tournaments')
        .select('*')
        .eq('id', tournamentId)
        .single();

      if (tournamentError) throw tournamentError;

      const [
        registrationResult,
        matchResult,
        groupResult,
        playerResult,
      ] = await Promise.all([
        supabase
          .from('tournament_registrations')
          .select('id, tournament_id, player_id, group_id, status, registered_at, players(id, name, nickname)')
          .eq('tournament_id', tournamentId)
          .in('status', ['registered', 'confirmed'])
          .order('registered_at'),

        supabase
          .from('matches')
          .select('*')
          .eq('tournament_id', tournamentId)
          .order('round_number')
          .order('match_number'),

        supabase
          .from('tournament_groups')
          .select('*')
          .eq('tournament_id', tournamentId)
          .order('name'),

        supabase
          .from('players')
          .select('id, name, nickname')
          .eq('club_id', tournamentData.club_id)
          .order('name'),
      ]);

      if (registrationResult.error) throw registrationResult.error;
      if (matchResult.error) throw matchResult.error;
      if (groupResult.error) throw groupResult.error;
      if (playerResult.error) throw playerResult.error;

      setTournament(tournamentData);
      setRegistrations(registrationResult.data || []);
      setMatches(matchResult.data || []);
      setGroups(groupResult.data || []);
      setPlayers(playerResult.data || []);
      setUpdatedAt(new Date());
      setError('');
    } catch (err) {
      setError(err.message || 'Turnaj sa nepodarilo načítať.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;

    const refresh = async () => {
      if (active) await loadData();
    };

    refresh();

    const interval = setInterval(refresh, REFRESH_INTERVAL);

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [tournamentId]);

  const confirmedMatches = useMemo(
    () => matches.filter(finished),
    [matches]
  );

  const liveMatches = useMemo(
    () => matches.filter(live),
    [matches]
  );

  const groupMatches = useMemo(
    () => matches.filter(m => !!m.group_id),
    [matches]
  );

  const playoffMatches = useMemo(
    () => matches.filter(m => !m.group_id),
    [matches]
  );

  const standings = useMemo(() => {
    return groups.map(group => {
      const entrants = registrations.filter(
        r => String(r.group_id) === String(group.id)
      );

      const rows = entrants.map(registration => ({
        playerId: registration.player_id,
        name: registration.players?.name ||
          playerName(players, registration.player_id),
        played: 0,
        wins: 0,
        losses: 0,
        points: 0,
        legsFor: 0,
        legsAgainst: 0,
      }));

      const byId = new Map(
        rows.map(row => [String(row.playerId), row])
      );

      groupMatches
        .filter(m => String(m.group_id) === String(group.id))
        .filter(m => finished(m) && m.winner_id)
        .forEach(match => {
          const a = byId.get(String(match.player1_id));
          const b = byId.get(String(match.player2_id));

          if (!a || !b) return;

          a.played++;
          b.played++;

          a.legsFor += Number(match.score1 || 0);
          a.legsAgainst += Number(match.score2 || 0);
          b.legsFor += Number(match.score2 || 0);
          b.legsAgainst += Number(match.score1 || 0);

          if (String(match.winner_id) === String(a.playerId)) {
            a.wins++;
            a.points += 2;
            b.losses++;
          } else if (String(match.winner_id) === String(b.playerId)) {
            b.wins++;
            b.points += 2;
            a.losses++;
          }
        });

      rows.sort((a, b) =>
        b.points - a.points ||
        b.wins - a.wins ||
        (b.legsFor - b.legsAgainst) -
          (a.legsFor - a.legsAgainst) ||
        b.legsFor - a.legsFor ||
        a.name.localeCompare(b.name, 'sk')
      );

      return { group, rows };
    });
  }, [groups, registrations, groupMatches, players]);

  const playoffRounds = useMemo(() => {
    const rounds = [...new Set(
      playoffMatches
        .map(m => Number(m.round_number))
        .filter(Number.isFinite)
    )].sort((a, b) => a - b);

    return rounds.map(round => ({
      round,
      matches: playoffMatches
        .filter(m => Number(m.round_number) === round)
        .sort((a, b) => Number(a.match_number) - Number(b.match_number)),
    }));
  }, [playoffMatches]);

  const tournamentStats = useMemo(() => {
    const totalLegs = confirmedMatches.reduce(
      (sum, m) => sum + Number(m.score1 || 0) + Number(m.score2 || 0),
      0
    );

    return {
      players: registrations.length,
      matches: matches.length,
      live: liveMatches.length,
      finished: confirmedMatches.length,
      remaining: matches.filter(m => !finished(m) && !live(m)).length,
      legs: totalLegs,
    };
  }, [registrations, matches, liveMatches, confirmedMatches]);

  const finalWinner = useMemo(() => {
    const lastRound = playoffRounds[playoffRounds.length - 1];
    if (!lastRound || lastRound.matches.length !== 1) return null;

    const finalMatch = lastRound.matches[0];
    if (!finished(finalMatch) || !finalMatch.winner_id) return null;

    return playerName(players, finalMatch.winner_id);
  }, [playoffRounds, players]);

  const styles = {
    page: {
      minHeight: '100vh',
      background: '#091426',
      color: '#f5f7fb',
      fontFamily: 'Inter, system-ui, Arial, sans-serif',
      padding: 'clamp(12px, 3vw, 30px)',
    },
    container: {
      maxWidth: 1250,
      margin: '0 auto',
    },
    panel: {
      background: '#14243b',
      border: '1px solid #30435c',
      borderRadius: 14,
      padding: 17,
      marginBottom: 15,
    },
    muted: { color: '#a9b8cc' },
    gold: { color: '#e6c16b' },
    button: {
      background: '#192d47',
      color: '#dce6f4',
      border: '1px solid #40536d',
      padding: '10px 13px',
      borderRadius: 9,
      cursor: 'pointer',
    },
  };

  const buttonStyle = active => ({
    ...styles.button,
    background: active ? '#e6c16b' : '#192d47',
    color: active ? '#101b2c' : '#dce6f4',
    borderColor: active ? '#e6c16b' : '#40536d',
    fontWeight: 800,
  });

  function MatchRow({ match }) {
    const name1 = playerName(players, match.player1_id);
    const name2 = playerName(players, match.player2_id);
    const isLive = live(match);
    const isDone = finished(match);

    return (
      <div style={{
        display: 'grid',
        gridTemplateColumns: '1fr auto 1fr',
        gap: 10,
        alignItems: 'center',
        padding: '13px 0',
        borderTop: '1px solid #30435c',
      }}>
        <div>
          <strong>{name1}</strong>
          {String(match.winner_id) === String(match.player1_id) && isDone &&
            <span style={styles.gold}> · VÍŤAZ</span>}
        </div>

        <div style={{
          textAlign: 'center',
          minWidth: 75,
          fontWeight: 900,
          color: isLive ? '#63dfa6' : '#e6c16b',
          fontSize: 19,
        }}>
          {isLive
            ? `${match.live_remaining1 ?? match.score1 ?? 501} : ${match.live_remaining2 ?? match.score2 ?? 501}`
            : `${match.score1 ?? 0} : ${match.score2 ?? 0}`}
          <small style={{
            display: 'block',
            fontSize: 9,
            color: '#a9b8cc',
          }}>
            {isLive ? 'LIVE' : isDone ? 'KONIEC' : 'ČAKÁ'}
          </small>
        </div>

        <div style={{ textAlign: 'right' }}>
          {String(match.winner_id) === String(match.player2_id) && isDone &&
            <span style={styles.gold}>VÍŤAZ · </span>}
          <strong>{name2}</strong>
        </div>
      </div>
    );
  }

  if (loading && !tournament) {
    return (
      <main style={styles.page}>
        <div style={styles.container}>
          <h1 style={styles.gold}>ŠÍPKY PRO</h1>
          <div style={styles.panel}>Načítavam turnaj…</div>
        </div>
      </main>
    );
  }

  if (error && !tournament) {
    return (
      <main style={styles.page}>
        <div style={styles.container}>
          <h1 style={styles.gold}>ŠÍPKY PRO</h1>
          <div style={styles.panel}>
            <h2>Turnaj nie je dostupný</h2>
            <p>{error}</p>
            {onBack && (
              <button style={styles.button} onClick={onBack}>
                Späť
              </button>
            )}
          </div>
        </div>
      </main>
    );
  }

  return (
    <main style={styles.page}>
      <div style={styles.container}>
        <header style={{
          ...styles.panel,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
        }}>
          <div>
            <div style={{
              ...styles.gold,
              fontWeight: 900,
              letterSpacing: 2,
            }}>
              ŠÍPKY PRO
            </div>
            <h1 style={{ margin: '8px 0' }}>{tournament.name}</h1>
            <div style={styles.muted}>
              {tournament.event_date || 'Dátum neurčený'}
              {tournament.location ? ` · ${tournament.location}` : ''}
              {tournament.start_time
                ? ` · ${String(tournament.start_time).slice(0, 5)}`
                : ''}
            </div>
          </div>

          {onBack && (
            <button style={styles.button} onClick={onBack}>
              Späť do aplikácie
            </button>
          )}
        </header>

        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit,minmax(135px,1fr))',
          gap: 10,
          marginBottom: 18,
        }}>
          {[
            ['Hráči', tournamentStats.players],
            ['Zápasy', tournamentStats.matches],
            ['Živé', tournamentStats.live],
            ['Ukončené', tournamentStats.finished],
            ['Čakajúce', tournamentStats.remaining],
          ].map(([label, value]) => (
            <div key={label} style={{ ...styles.panel, margin: 0 }}>
              <div style={styles.muted}>{label}</div>
              <div style={{
                ...styles.gold,
                fontSize: 27,
                fontWeight: 900,
              }}>
                {value}
              </div>
            </div>
          ))}
        </div>

        <nav style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 8,
          marginBottom: 18,
        }}>
          {TABS.map(([id, label]) => (
            <button
              key={id}
              style={buttonStyle(tab === id)}
              onClick={() => setTab(id)}
            >
              {label}
            </button>
          ))}
        </nav>

        {tab === 'overview' && (
          <>
            <section style={styles.panel}>
              <h2>Stav turnaja</h2>
              <p style={styles.muted}>
                {tournament.status === 'ongoing'
                  ? 'Turnaj práve prebieha.'
                  : tournament.status === 'completed'
                    ? 'Turnaj je ukončený.'
                    : 'Turnaj je pripravený.'}
              </p>
              {finalWinner && (
                <h2 style={styles.gold}>
                  🏆 Víťaz turnaja: {finalWinner}
                </h2>
              )}
              <p style={styles.muted}>
                Údaje sa automaticky obnovujú každých 5 sekúnd.
              </p>
            </section>

            <section style={styles.panel}>
              <h2>Práve prebiehajúce zápasy</h2>
              {liveMatches.length
                ? liveMatches.map(m => (
                    <MatchRow key={m.id} match={m} />
                  ))
                : <p style={styles.muted}>
                    Momentálne neprebieha žiadny zápas.
                  </p>}
            </section>

            <section style={styles.panel}>
              <h2>Posledné výsledky</h2>
              {confirmedMatches.slice(-5).reverse().map(m => (
                <MatchRow key={m.id} match={m} />
              ))}
              {!confirmedMatches.length && (
                <p style={styles.muted}>
                  Zatiaľ nie sú potvrdené výsledky.
                </p>
              )}
            </section>
          </>
        )}

        {tab === 'live' && (
          <section style={styles.panel}>
            <h2>Živé zápasy</h2>
            {liveMatches.length
              ? liveMatches.map(m => (
                  <MatchRow key={m.id} match={m} />
                ))
              : <p style={styles.muted}>
                  Momentálne nie sú aktívne zápasy.
                </p>}
          </section>
        )}

        {tab === 'results' && (
          <section style={styles.panel}>
            <h2>Ukončené zápasy</h2>
            {confirmedMatches.length
              ? [...confirmedMatches].reverse().map(m => (
                  <MatchRow key={m.id} match={m} />
                ))
              : <p style={styles.muted}>
                  Zatiaľ nie sú ukončené zápasy.
                </p>}
          </section>
        )}

        {tab === 'groups' && (
          <>
            {!standings.length && (
              <section style={styles.panel}>
                Skupiny zatiaľ neboli vytvorené.
              </section>
            )}

            {standings.map(({ group, rows }) => (
              <section key={group.id} style={styles.panel}>
                <h2>{group.name}</h2>

                <div style={{ overflowX: 'auto' }}>
                  <table style={{
                    width: '100%',
                    borderCollapse: 'collapse',
                    minWidth: 460,
                    textAlign: 'center',
                  }}>
                    <thead>
                      <tr style={{ color: '#e6c16b' }}>
                        {['#', 'Hráč', 'Z', 'V', 'P', 'Body', 'Legy'].map(h => (
                          <th key={h} style={{ padding: 9 }}>{h}</th>
                        ))}
                      </tr>
                    </thead>

                    <tbody>
                      {rows.map((row, index) => (
                        <tr key={row.playerId} style={{
                          borderTop: '1px solid #30435c',
                        }}>
                          <td style={{ padding: 10 }}>{index + 1}.</td>
                          <td style={{
                            textAlign: 'left',
                            padding: 10,
                          }}>
                            <strong>{row.name}</strong>
                          </td>
                          <td>{row.played}</td>
                          <td>{row.wins}</td>
                          <td>{row.losses}</td>
                          <td style={styles.gold}>{row.points}</td>
                          <td>{row.legsFor}:{row.legsAgainst}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            ))}
          </>
        )}

        {tab === 'playoff' && (
          <>
            {!playoffRounds.length && (
              <section style={styles.panel}>
                Playoff pavúk zatiaľ nebol vytvorený.
              </section>
            )}

            {playoffRounds.map(({ round, matches: roundMatches }) => (
              <section key={round} style={styles.panel}>
                <h2>{roundName(round)}</h2>
                {roundMatches.map(m => (
                  <MatchRow key={m.id} match={m} />
                ))}
              </section>
            ))}

            {finalWinner && (
              <section style={styles.panel}>
                <h2 style={styles.gold}>
                  🏆 Víťaz turnaja: {finalWinner}
                </h2>
              </section>
            )}
          </>
        )}

        {tab === 'stats' && (
          <section style={styles.panel}>
            <h2>Štatistiky turnaja</h2>
            {[
              ['Počet hráčov', tournamentStats.players],
              ['Počet zápasov', tournamentStats.matches],
              ['Ukončené zápasy', tournamentStats.finished],
              ['Živé zápasy', tournamentStats.live],
              ['Zostávajúce zápasy', tournamentStats.remaining],
              ['Zahrané legy', tournamentStats.legs],
            ].map(([label, value]) => (
              <div key={label} style={{
                display: 'flex',
                justifyContent: 'space-between',
                padding: '12px 0',
                borderTop: '1px solid #30435c',
              }}>
                <span style={styles.muted}>{label}</span>
                <strong style={styles.gold}>{value}</strong>
              </div>
            ))}
          </section>
        )}

        <footer style={{
          textAlign: 'center',
          color: '#8294aa',
          fontSize: 11,
          padding: 15,
        }}>
          {updatedAt
            ? `Aktualizované ${updatedAt.toLocaleTimeString('sk-SK')}`
            : 'Čakám na údaje'}
          {' · '}ŠÍPKY PRO · Online turnajová tabuľa
        </footer>

        {error && (
          <div style={{ ...styles.panel, color: '#ffaaaa' }}>
            Nepodarilo sa obnoviť všetky údaje: {error}
          </div>
        )}
      </div>
    </main>
  );
}
