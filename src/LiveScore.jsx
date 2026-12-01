import React, { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from './supabase';

const START_SCORE = 501;
const MAX_DARTS = 45;

export default function LiveScore({
  player1 = 'Hráč 1',
  player2 = 'Hráč 2',
  onFinish,
  matchId,
  freePlay = false,
  freePlayConfig = {},
}) {
  const gameStartScore = [301, 501, 701].includes(Number(freePlayConfig.gameType)) ? Number(freePlayConfig.gameType) : START_SCORE;
  const maxDarts = Math.max(3, Math.min(90, Number(freePlayConfig.maxRounds || 15) * 3));
  const configuredLegsToWin = Math.max(1, Math.min(15, Number(freePlayConfig.legsToWin || 3)));
  const setsEnabled = Boolean(freePlay && freePlayConfig.setsEnabled);
  const setsToWin = Math.max(1, Math.min(7, Number(freePlayConfig.setsToWin || 2)));
  const legsPerSet = Math.max(1, Math.min(9, Number(freePlayConfig.legsPerSet || 3)));
  const [scores, setScores] = useState([gameStartScore, gameStartScore]);
  const [legs, setLegs] = useState([0, 0]);
  const [sets, setSets] = useState([0, 0]);
  const [legsToWin, setLegsToWin] = useState(configuredLegsToWin);
  const [currentPlayer, setCurrentPlayer] = useState(0);
  const [visitInput, setVisitInput] = useState('');
  const [doubleOut, setDoubleOut] = useState(false);
  const [bullOut, setBullOut] = useState(false);
  const checkoutMode = freePlayConfig.checkoutMode || 'double';
  const [dartsThisVisit, setDartsThisVisit] = useState(3);
  const [dartsUsed, setDartsUsed] = useState([0, 0]);
  const [history, setHistory] = useState([]);
  const [bullHistory, setBullHistory] = useState([]);
  const [bullOffPhase, setBullOffPhase] = useState(freePlay && freePlayConfig.openingBullOff === false ? null : 'opening');
  const [message, setMessage] = useState(freePlay ? 'Voľná hra – pripravené na hru.' : 'Načítavam zápas...');
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [undoConfirm, setUndoConfirm] = useState(false);
  const [finished, setFinished] = useState(false);
  const [matchCompleted, setMatchCompleted] = useState(false);
  const [pendingCheckout, setPendingCheckout] = useState(null);
  const [checkoutDart, setCheckoutDart] = useState(null);
  const freePlayUndoRef = useRef([]);

  const mountedRef = useRef(false);
  const finishingRef = useRef(false);
  const historyRef = useRef([]);
  const loadSequenceRef = useRef(0);

  const names = [player1, player2];
  const activeName = names[currentPlayer] || 'Hráč';

  const remainingDarts = Math.max(
    0,
    maxDarts - Number(dartsUsed[currentPlayer] || 0)
  );

  useEffect(() => {
    historyRef.current = history;
  }, [history]);

  const averages = useMemo(() => {
    return [0, 1].map((i) => {
      const visits = history.filter(
        (item) => item.player === i && !item.bullOff
      );

      const darts = visits.reduce(
        (sum, item) => sum + Number(item.darts || 0),
        0
      );

      const points = visits.reduce(
        (sum, item) => sum + (item.bust ? 0 : Number(item.scored || 0)),
        0
      );

      return darts ? ((points / darts) * 3).toFixed(2) : '0.00';
    });
  }, [history]);

  function getValue(data, ...keys) {
    if (!data || typeof data !== 'object') return undefined;

    for (const key of keys) {
      if (data[key] !== undefined && data[key] !== null) {
        return data[key];
      }
    }

    return undefined;
  }

  function applyDatabaseState(data) {
    if (!data || typeof data !== 'object') return;

    const remaining1 = getValue(data, 'remaining1', 'live_remaining1');
    const remaining2 = getValue(data, 'remaining2', 'live_remaining2');

    if (remaining1 !== undefined && remaining2 !== undefined) {
      setScores([Number(remaining1), Number(remaining2)]);
    }

    const legs1 = getValue(data, 'legs1', 'live_legs1');
    const legs2 = getValue(data, 'legs2', 'live_legs2');

    if (legs1 !== undefined && legs2 !== undefined) {
      setLegs([Number(legs1), Number(legs2)]);
    }

    const slot = getValue(
      data,
      'current_player_slot',
      'live_current_player'
    );

    if (slot !== undefined) {
      const numericSlot = Number(slot);

      if (numericSlot === 2) {
        setCurrentPlayer(1);
      } else if (numericSlot === 1 || numericSlot === 0) {
        setCurrentPlayer(0);
      }
    }

    const darts1 = getValue(data, 'darts1', 'live_darts1');
    const darts2 = getValue(data, 'darts2', 'live_darts2');

    if (darts1 !== undefined && darts2 !== undefined) {
      setDartsUsed([Number(darts1), Number(darts2)]);
    }

    const phase = getValue(data, 'bull_off_phase', 'live_bull_off_phase');
    const startingPlayer = getValue(
      data,
      'starting_player',
      'live_starting_player'
    );

    if (phase !== undefined) {
      setBullOffPhase(phase || null);
    } else if (startingPlayer == null) {
      setBullOffPhase('opening');
    } else {
      setBullOffPhase(null);
    }

    const bull = getValue(data, 'bull_off_history');

    if (Array.isArray(bull)) {
      setBullHistory(bull);
    }

    if (getValue(data, 'live_status') === 'finished') {
      setMatchCompleted(true);
    } else {
      setMatchCompleted(false);
    }
  }

  async function loadMatch(showLoading = false) {
    if (freePlay) {
      setLoading(false);
      setBullOffPhase(freePlayConfig.openingBullOff === false ? null : 'opening');
      setScores([gameStartScore, gameStartScore]);
      setLegsToWin(configuredLegsToWin);
      setMessage(freePlayConfig.openingBullOff === false ? 'Voľná hra – začína prvý hráč.' : 'Voľná hra – najskôr určite začínajúceho hráča rozstrelom na stred.');
      return;
    }

    if (!matchId) {
      if (mountedRef.current) {
        setMessage('Chýba ID zápasu.');
        setLoading(false);
      }
      return;
    }

    const requestId = ++loadSequenceRef.current;

    if (showLoading && mountedRef.current) {
      setLoading(true);
    }

    try {
      const { data, error } = await supabase.rpc(
        'sp_get_match_live_state',
        { p_match_id: matchId }
      );

      if (error) throw error;

      if (!mountedRef.current || requestId !== loadSequenceRef.current) {
        return;
      }

      if (!data) {
        setMessage('Databáza nevrátila stav zápasu.');
        return;
      }

      applyDatabaseState(data);

      const { data: format, error: formatError } = await supabase
        .from('matches')
        .select('live_legs_to_win')
        .eq('id', matchId)
        .maybeSingle();

      if (formatError) throw formatError;

      if (!mountedRef.current || requestId !== loadSequenceRef.current) {
        return;
      }

      const configuredLegs = Number(format?.live_legs_to_win);

      if (Number.isInteger(configuredLegs) && configuredLegs > 0) {
        setLegsToWin(configuredLegs);
      }

      const p1 = data.player1_id;
      const p2 = data.player2_id;

      const { data: visits, error: historyError } = await supabase
        .from('match_visits')
        .select(
          'visit_number,player_id,visit_score,is_bust,is_checkout,darts_thrown'
        )
        .eq('match_id', matchId)
        .order('visit_number', { ascending: false });

      if (historyError) throw historyError;

      if (!mountedRef.current || requestId !== loadSequenceRef.current) {
        return;
      }

      const mapped = (visits || []).map((item) => {
        let player = 0;

        if (p1 && item.player_id === p1) {
          player = 0;
        } else if (p2 && item.player_id === p2) {
          player = 1;
        }

        return {
          player,
          name: names[player],
          scored: Number(item.visit_score || 0),
          entered: Number(item.visit_score || 0),
          darts: Number(item.darts_thrown || 3),
          bust: Boolean(item.is_bust),
          checkout: Boolean(item.is_checkout),
          bullOff: false,
          leg: 0,
        };
      });

      setHistory(mapped);
      historyRef.current = mapped;

      if (data.live_status === 'finished') {
        setMessage('Zápas je ukončený.');
      } else if (
        getValue(data, 'starting_player', 'live_starting_player') == null
      ) {
        setMessage('Najskôr vykonajte úvodný rozstrel.');
      } else if (
        getValue(data, 'bull_off_phase', 'live_bull_off_phase') === 'final'
      ) {
        setMessage(
          'Obaja hráči vyčerpali 45 šípok. Rozhodne záverečný rozstrel.'
        );
      } else {
        setMessage('Stav zápasu bol načítaný.');
      }
    } catch (error) {
      console.error('Načítanie zápasu zlyhalo:', error);

      if (mountedRef.current && requestId === loadSequenceRef.current) {
        setMessage(
          `Zápas sa nepodarilo načítať: ${error?.message || 'Neznáma chyba'}`
        );
      }
    } finally {
      if (mountedRef.current && requestId === loadSequenceRef.current) {
        setLoading(false);
      }
    }
  }

  useEffect(() => {
    mountedRef.current = true;
    finishingRef.current = false;
    loadSequenceRef.current = 0;

    setLoading(true);
    setMatchCompleted(false);

    loadMatch(true);

    return () => {
      mountedRef.current = false;
      loadSequenceRef.current += 1;
    };
  }, [matchId, freePlay]);

  useEffect(() => {
    if (freePlay || !matchId) return undefined;

    const channel = supabase
      .channel(`live-score-${matchId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'matches',
          filter: `id=eq.${matchId}`,
        },
        () => {
          if (mountedRef.current) loadMatch(false);
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'match_visits',
          filter: `match_id=eq.${matchId}`,
        },
        () => {
          if (mountedRef.current) loadMatch(false);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [matchId]);

  function finishCallback(result) {
    if (finishingRef.current) return;

    finishingRef.current = true;

    if (typeof onFinish === 'function') {
      onFinish(result);
    }
  }

  function addDigit(value) {
    setVisitInput((old) => (old + String(value)).slice(0, 3));
    setMessage('');
  }

  function undoDigit() {
    setVisitInput((old) => old.slice(0, -1));
  }

  function saveFreePlayUndoSnapshot() {
    if (!freePlay) return;
    freePlayUndoRef.current.push({
      scores: [...scores], legs: [...legs], sets: [...sets], currentPlayer, dartsUsed: [...dartsUsed],
      history: [...historyRef.current], bullHistory: [...bullHistory],
      bullOffPhase, matchCompleted, pendingCheckout, checkoutDart, message,
    });
    if (freePlayUndoRef.current.length > 100) freePlayUndoRef.current.shift();
  }

  async function recordVisit() {
    if (saving || loading || matchCompleted || bullOffPhase) return;

    const value = Number(visitInput);

    if (
      visitInput === '' ||
      !Number.isInteger(value) ||
      value < 0 ||
      value > 180
    ) {
      setMessage('Zadaj skóre návštevy od 0 do 180.');
      return;
    }

    if (remainingDarts <= 0) {
      setMessage('Hráč už vyčerpal 45 šípok.');
      return;
    }

    const darts = Math.min(dartsThisVisit, remainingDarts);
    const before = Number(scores[currentPlayer]);
    const after = before - value;

    const checkout = after === 0 && (checkoutMode === 'straight' || (checkoutMode === 'double' && doubleOut) || (checkoutMode === 'bull' && bullOut));

    const bust =
      after < 0 ||
      after === 1 ||
      (after === 0 && !doubleOut);

    if (freePlay) {
      saveFreePlayUndoSnapshot();
      setSaving(true);
      setVisitInput('');
      setDoubleOut(false);
      setBullOut(false);
      setDartsThisVisit(3);
      const entry = {
        player: currentPlayer, name: names[currentPlayer], scored: bust ? 0 : value,
        entered: value, darts, bust, checkout, bullOff: false, leg: legs[0] + legs[1] + 1,
      };
      if (checkout) {
        setDartsUsed(old => old.map((count, index) => index === currentPlayer ? count + darts : count));
        setPendingCheckout({ player: currentPlayer, dartsThrown: darts, matchFinished: false, freePlay: true, entry });
        setCheckoutDart(null);
        setMessage(`${activeName} zavrel leg. Ktorou šípkou?`);
        setSaving(false);
        return;
      }
      setHistory(old => { const next = [...old, entry]; historyRef.current = next; return next; });
      if (!bust) setScores(old => old.map((score, index) => index === currentPlayer ? after : score));
      const nextDartsUsed = dartsUsed.map((count, index) => index === currentPlayer ? count + darts : count);
      setDartsUsed(nextDartsUsed);
      setCurrentPlayer(old => 1 - old);
      if (nextDartsUsed[0] >= maxDarts && nextDartsUsed[1] >= maxDarts) {
        setBullOffPhase('final');
        setMessage('Obaja hráči odohrali 15 kôl (45 šípok). O víťazovi rozhodne rozstrel na stred.');
      } else {
        setMessage(bust ? 'BUST – skóre sa vracia späť.' : 'Návšteva zapísaná.');
      }
      setSaving(false);
      return;
    }

    setSaving(true);
    setMessage('Ukladám návštevu...');

    try {
      const { data, error } = await supabase.rpc(
        'sp_record_match_visit_with_darts',
        {
          p_match_id: matchId,
          p_visit_score: value,
          p_double_out: doubleOut,
          p_darts_thrown: darts,
        }
      );

      if (error) throw error;

      if (data?.success === false) {
        throw new Error(data.message || 'Databáza odmietla návštevu.');
      }

      setVisitInput('');
      setDoubleOut(false);
      setBullOut(false);
      setDartsThisVisit(3);

      await loadMatch(false);

      if (!mountedRef.current) return;

      const status = getValue(data, 'live_status');

      if (status === 'finished') {
        setMatchCompleted(true);
        setMessage(`${activeName} vyhráva zápas!`);

        if (checkout) {
          setPendingCheckout({ player: currentPlayer, dartsThrown: darts, matchFinished: true, result: data });
          return;
        }

        finishCallback({
          legs: [
            Number(getValue(data, 'legs1', 'live_legs1') ?? legs[0]),
            Number(getValue(data, 'legs2', 'live_legs2') ?? legs[1]),
          ],
          history: historyRef.current,
          scores: [
            Number(
              getValue(data, 'remaining1', 'live_remaining1') ?? scores[0]
            ),
            Number(
              getValue(data, 'remaining2', 'live_remaining2') ?? scores[1]
            ),
          ],
          darts: [
            Number(getValue(data, 'darts1', 'live_darts1') ?? dartsUsed[0]),
            Number(getValue(data, 'darts2', 'live_darts2') ?? dartsUsed[1]),
          ],
          saved: true,
          databaseResult: data,
        });

        return;
      }

      const phase = getValue(data, 'bull_off_phase', 'live_bull_off_phase');

      if (phase === 'final') {
        setBullOffPhase('final');
        setMessage(
          'Obaja hráči vyčerpali 45 šípok. Rozhodne záverečný rozstrel na bull.'
        );
      } else if (checkout) {
        setPendingCheckout({ player: currentPlayer, dartsThrown: darts, matchFinished: false, result: data });
        setCheckoutDart(null);
        setMessage(`${activeName} vyhráva leg!`);
      } else if (bust) {
        setMessage('BUST – skóre sa vracia späť.');
      } else {
        setMessage('Návšteva zapísaná.');
      }
    } catch (error) {
      console.error('Uloženie návštevy zlyhalo:', error);
      setMessage(
        `Návštevu sa nepodarilo uložiť: ${error?.message || 'Neznáma chyba'}`
      );
    } finally {
      if (mountedRef.current) setSaving(false);
    }
  }

  function confirmCheckoutDart() {
    if (!pendingCheckout || !checkoutDart) return;

    const checkoutRecord = {
      player: pendingCheckout.player,
      playerName: names[pendingCheckout.player],
      dart: checkoutDart,
      label: `Zavreté ${checkoutDart}. šípkou`,
      matchFinished: pendingCheckout.matchFinished,
    };

    if (pendingCheckout.freePlay) {
      const completedEntry = { ...pendingCheckout.entry, checkoutDart, checkoutLabel: checkoutRecord.label };
      const nextHistory = [...historyRef.current, completedEntry];
      historyRef.current = nextHistory;
      setHistory(nextHistory);
      const nextLegs = [...legs];
      nextLegs[pendingCheckout.player] += 1;
      let nextSets = [...sets];
      let matchWon = false;
      if (setsEnabled && nextLegs[pendingCheckout.player] >= legsPerSet) {
        nextSets[pendingCheckout.player] += 1;
        nextLegs[0] = 0;
        nextLegs[1] = 0;
        matchWon = nextSets[pendingCheckout.player] >= setsToWin;
      } else if (!setsEnabled) {
        matchWon = nextLegs[pendingCheckout.player] >= legsToWin;
      }
      setLegs(nextLegs);
      setSets(nextSets);
      setScores([gameStartScore, gameStartScore]);
      setDartsUsed([0, 0]);
      setVisitInput('');
      setDoubleOut(false);
      setBullOut(false);
      setCurrentPlayer(1 - pendingCheckout.player);
      setPendingCheckout(null);
      setCheckoutDart(null);
      const scoreLabel = setsEnabled ? `sety ${nextSets[0]} : ${nextSets[1]}` : `legy ${nextLegs[0]} : ${nextLegs[1]}`;
      setMessage(matchWon ? `${names[pendingCheckout.player]} vyhráva voľnú hru (${scoreLabel})!` : `Leg získava ${names[pendingCheckout.player]}. ${setsEnabled && nextLegs[0] === 0 && nextLegs[1] === 0 ? 'Set je ukončený. ' : ''}Nasleduje ďalší leg.`);
      if (matchWon) {
        setMatchCompleted(true);
        finishCallback({ legs: nextLegs, sets: nextSets, history: nextHistory, scores: [gameStartScore, gameStartScore], darts: [0, 0], checkout: checkoutRecord, saved: false, freePlay: true });
      }
      return;
    }

    setHistory((old) => {
      const next = [...old];
      for (let i = next.length - 1; i >= 0; i -= 1) {
        if (next[i].player === pendingCheckout.player && next[i].checkout) {
          next[i] = { ...next[i], checkoutDart, checkoutLabel: checkoutRecord.label };
          break;
        }
      }
      historyRef.current = next;
      return next;
    });

    const finishedNow = pendingCheckout.matchFinished;
    const resultData = pendingCheckout.result;
    setPendingCheckout(null);
    setCheckoutDart(null);

    if (finishedNow) {
      finishCallback({
        legs: [
          Number(getValue(resultData, 'legs1', 'live_legs1') ?? legs[0]),
          Number(getValue(resultData, 'legs2', 'live_legs2') ?? legs[1]),
        ],
        history: historyRef.current,
        scores: [
          Number(getValue(resultData, 'remaining1', 'live_remaining1') ?? scores[0]),
          Number(getValue(resultData, 'remaining2', 'live_remaining2') ?? scores[1]),
        ],
        darts: [
          Number(getValue(resultData, 'darts1', 'live_darts1') ?? dartsUsed[0]),
          Number(getValue(resultData, 'darts2', 'live_darts2') ?? dartsUsed[1]),
        ],
        checkout: checkoutRecord,
        saved: true,
        databaseResult: resultData,
      });
    }
  }

  async function recordBullOff(winnerSlot, isTie = false) {
    if (saving || !bullOffPhase || matchCompleted) return;

    if (freePlay) {
      saveFreePlayUndoSnapshot();
      if (isTie) {
        setBullHistory(old => [...old, { phase: bullOffPhase, is_tie: true }]);
        setMessage('Rozstrel je nerozhodný. Hráči hádžu znova.');
        return;
      }
      const phase = bullOffPhase;
      setBullHistory(old => [...old, { phase, is_tie: false, winner_slot: winnerSlot + 1 }]);
      if (phase === 'opening') {
        setBullOffPhase(null);
        setCurrentPlayer(winnerSlot);
        setMessage(`${names[winnerSlot]} vyhráva úvodný rozstrel a začína.`);
      } else {
        const nextLegs = [...legs];
        nextLegs[winnerSlot] += 1;
        let nextSets = [...sets];
        let won = false;
        if (setsEnabled && nextLegs[winnerSlot] >= legsPerSet) {
          nextSets[winnerSlot] += 1;
          nextLegs[0] = 0;
          nextLegs[1] = 0;
          won = nextSets[winnerSlot] >= setsToWin;
        } else if (!setsEnabled) {
          won = nextLegs[winnerSlot] >= legsToWin;
        }
        setLegs(nextLegs);
        setSets(nextSets);
        setBullOffPhase(null);
        setScores([gameStartScore, gameStartScore]);
        setDartsUsed([0, 0]);
        setCurrentPlayer(1 - winnerSlot);
        const scoreLabel = setsEnabled ? `sety ${nextSets[0]} : ${nextSets[1]}` : `legy ${nextLegs[0]} : ${nextLegs[1]}`;
        setMessage(won ? `${names[winnerSlot]} vyhráva voľnú hru (${scoreLabel})!` : `${names[winnerSlot]} vyhráva leg rozstrelom na stred.`);
        if (won) {
          setMatchCompleted(true);
          finishCallback({ legs: nextLegs, sets: nextSets, history, scores: [gameStartScore, gameStartScore], darts: [0, 0], saved: false, freePlay: true, bullOff: true });
        }
      }
      return;
    }

    setSaving(true);
    setMessage('Ukladám výsledok rozstrelu...');

    try {
      const { data, error } = await supabase.rpc(
        'sp_record_match_bull_off',
        {
          p_match_id: matchId,
          p_phase: bullOffPhase,
          p_winner_slot: isTie ? null : winnerSlot + 1,
          p_is_tie: isTie,
        }
      );

      if (error) throw error;

      if (data?.success === false) {
        throw new Error(data.message || 'Rozstrel sa nepodarilo uložiť.');
      }

      // História rozstrelov sa načíta z databázy.
      // Nepridávame ju ručne, aby sa záznam nezobrazil dvakrát.
      await loadMatch(false);

      if (!mountedRef.current) return;

      if (isTie) {
        setMessage('Rozstrel je nerozhodný. Hráči musia hádzať znova.');
        return;
      }

      if (bullOffPhase === 'opening') {
        setBullOffPhase(null);
        setCurrentPlayer(winnerSlot);
        setMessage(
          `${names[winnerSlot]} vyhráva úvodný rozstrel a začína prvý leg.`
        );
      } else if (data?.live_status === 'finished') {
        setMatchCompleted(true);
        setMessage(`${names[winnerSlot]} vyhráva zápas rozstrelom na bull!`);

        finishCallback({
          legs: [
            Number(getValue(data, 'legs1', 'live_legs1') ?? legs[0]),
            Number(getValue(data, 'legs2', 'live_legs2') ?? legs[1]),
          ],
          history: historyRef.current,
          scores,
          darts: dartsUsed,
          saved: true,
          databaseResult: data,
        });
      } else {
        setBullOffPhase(null);
        setMessage(`${names[winnerSlot]} vyhráva leg rozstrelom na bull!`);
      }
    } catch (error) {
      console.error('Rozstrel zlyhal:', error);
      setMessage(
        `Rozstrel sa nepodarilo uložiť: ${error?.message || 'Neznáma chyba'}`
      );
    } finally {
      if (mountedRef.current) setSaving(false);
    }
  }

  async function undoLastVisit() {
    if (saving) return;
    if (freePlay) {
      const previous = freePlayUndoRef.current.pop();
      if (!previous) { setMessage('Nie je čo vrátiť.'); setUndoConfirm(false); return; }
      setScores(previous.scores); setLegs(previous.legs); setSets(previous.sets || [0, 0]); setCurrentPlayer(previous.currentPlayer);
      setDartsUsed(previous.dartsUsed); setHistory(previous.history); historyRef.current = previous.history;
      setBullHistory(previous.bullHistory); setBullOffPhase(previous.bullOffPhase);
      setMatchCompleted(previous.matchCompleted); setPendingCheckout(previous.pendingCheckout);
      setCheckoutDart(previous.checkoutDart); setMessage('Posledný krok bol vrátený.');
      setVisitInput(''); setDoubleOut(false); setBullOut(false); setDartsThisVisit(3); setUndoConfirm(false);
      finishingRef.current = false;
      return;
    }
    if (!history.length || !matchId) return;

    setSaving(true);
    setMessage('Vraciam poslednú návštevu...');

    try {
      const { data, error } = await supabase.rpc(
        'sp_undo_match_visit_with_darts',
        { p_match_id: matchId }
      );

      if (error) throw error;

      if (data?.success === false) {
        throw new Error(data.message || 'Undo sa nepodarilo.');
      }

      setVisitInput('');
      setDoubleOut(false);
      setBullOut(false);
      setDartsThisVisit(3);
      setMatchCompleted(false);
      finishingRef.current = false;

      await loadMatch(false);

      if (mountedRef.current) {
        setMessage('Posledná návšteva bola vrátená.');
      }
    } catch (error) {
      console.error('Undo zlyhalo:', error);
      setMessage(
        `Poslednú návštevu sa nepodarilo vrátiť: ${error?.message || 'Neznáma chyba'}`
      );
    } finally {
      if (mountedRef.current) {
        setSaving(false);
        setUndoConfirm(false);
      }
    }
  }

  function abandonMatch() {
    if (saving) return;

    setFinished(false);

    finishCallback({
      legs,
      history,
      scores,
      darts: dartsUsed,
      cancelled: true,
      saved: false,
    });
  }

  function closeScreen() {
    if (matchCompleted) {
      finishCallback({
        legs,
        history,
        scores,
        darts: dartsUsed,
        saved: true,
      });
      return;
    }

    finishCallback({
      legs,
      history,
      scores,
      darts: dartsUsed,
      cancelled: true,
      saved: false,
    });
  }

  const styles = {
    root: {
      position: 'fixed',
      inset: 0,
      zIndex: 99999,
      width: '100%',
      height: '100%',
      minHeight: '100vh',
      overflow: 'auto',
      background: '#081426',
      color: '#f7f8fb',
      fontFamily: 'Arial, Helvetica, sans-serif',
      padding:
        'calc(clamp(10px, 2vw, 24px) + env(safe-area-inset-top)) calc(clamp(10px, 2vw, 24px) + env(safe-area-inset-right)) calc(clamp(10px, 2vw, 24px) + env(safe-area-inset-bottom)) calc(clamp(10px, 2vw, 24px) + env(safe-area-inset-left))',
      boxSizing: 'border-box',
      display: 'flex',
      flexDirection: 'column',
      gap: 12,
    },
    header: {
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: 10,
      flexWrap: 'wrap',
    },
    brand: {
      color: '#e6b84b',
      fontWeight: 900,
      letterSpacing: 2,
      fontSize: 'clamp(17px, 2.5vw, 24px)',
    },
    button: {
      border: '1px solid #51617a',
      borderRadius: 10,
      padding: '12px 16px',
      minHeight: 48,
      background: '#172943',
      color: '#fff',
      fontWeight: 700,
      cursor: 'pointer',
    },
    players: {
      display: 'grid',
      gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
      gap: 12,
    },
    panel: {
      background: '#142943',
      border: '1px solid #314762',
      borderRadius: 16,
      padding: 'clamp(12px, 2.4vw, 24px)',
      textAlign: 'center',
      minWidth: 0,
    },
    playerName: {
      fontSize: 'clamp(14px, 2vw, 22px)',
      fontWeight: 800,
      overflowWrap: 'anywhere',
    },
    score: {
      fontSize: 'clamp(52px, 11vw, 108px)',
      lineHeight: 1.05,
      fontWeight: 900,
      color: '#fff',
      fontVariantNumeric: 'tabular-nums',
    },
    small: {
      color: '#b9c7d9',
      fontSize: 'clamp(11px, 1.4vw, 14px)',
    },
    center: {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 18,
      flexWrap: 'wrap',
      textAlign: 'center',
    },
    legScore: {
      color: '#e6b84b',
      fontSize: 'clamp(30px, 5vw, 48px)',
      fontWeight: 900,
    },
    section: {
      background: '#101f34',
      border: '1px solid #2b4059',
      borderRadius: 14,
      padding: 14,
    },
    keypad: {
      display: 'grid',
      gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
      gap: 8,
    },
    key: {
      border: '1px solid #415775',
      borderRadius: 12,
      minHeight: 58,
      background: '#1b3452',
      color: '#fff',
      fontSize: 22,
      fontWeight: 800,
      cursor: 'pointer',
    },
    gold: {
      background: '#bd9136',
      color: '#101827',
      border: 'none',
    },
    input: {
      fontSize: 30,
      fontWeight: 900,
      color: '#e6b84b',
      minHeight: 42,
      textAlign: 'center',
      fontVariantNumeric: 'tabular-nums',
    },
    lower: {
      display: 'grid',
      gridTemplateColumns: 'minmax(0, 1.15fr) minmax(0, .85fr)',
      gap: 12,
    },
    list: {
      maxHeight: 240,
      overflow: 'auto',
      display: 'flex',
      flexDirection: 'column',
      gap: 6,
    },
    row: {
      display: 'flex',
      justifyContent: 'space-between',
      gap: 10,
      padding: '9px 10px',
      borderRadius: 8,
      background: '#172b44',
      fontSize: 13,
    },
    overlay: {
      position: 'fixed',
      inset: 0,
      zIndex: 100000,
      background: 'rgba(0,0,0,.88)',
      display: 'grid',
      placeItems: 'center',
      padding: 20,
    },
  };

  const disabled = saving || loading || matchCompleted;

  return (
    <div style={styles.root}>
      <style>{`
        * { box-sizing: border-box; }
        button:focus-visible {
          outline: 3px solid #e6b84b;
          outline-offset: 2px;
        }
        button:disabled {
          opacity: .45;
          cursor: not-allowed;
        }
        @media (max-width: 850px) {
          .sp-lower { grid-template-columns: 1fr !important; }
          .sp-history { max-height: 170px !important; }
        }
      `}</style>

      <header style={styles.header}>
        <div style={styles.brand}>
          ŠÍPKY PRO
          <span style={{ color: '#fff', fontWeight: 500 }}>
            {' '} / LIVE ZÁPAS
          </span>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            style={styles.button}
            disabled={disabled}
            onClick={() => setFinished(true)}
          >
            Predčasne ukončiť
          </button>
          <button style={styles.button} onClick={closeScreen}>
            Späť
          </button>
        </div>
      </header>

      <div style={styles.players}>
        {[0, 1].map((i) => (
          <section
            key={i}
            style={{
              ...styles.panel,
              borderColor:
                currentPlayer === i && !bullOffPhase
                  ? '#e6b84b'
                  : '#314762',
              boxShadow:
                currentPlayer === i && !bullOffPhase
                  ? '0 0 0 2px rgba(230,184,75,.18)'
                  : 'none',
            }}
          >
            <div style={styles.playerName}>{names[i]}</div>
            <div style={styles.score}>{scores[i]}</div>

            <div style={styles.small}>
              PRIEMER / 3 ŠÍPKY:
              <strong style={{ color: '#fff' }}> {averages[i]}</strong>
            </div>

            <div style={{ ...styles.small, marginTop: 6 }}>
              KOLÁ: {Math.ceil(dartsUsed[i] / 3)} / {Math.round(maxDarts / 3)} · ŠÍPKY: {dartsUsed[i]} / {maxDarts}
            </div>

            <div
              style={{
                height: 6,
                background: '#263c57',
                borderRadius: 9,
                marginTop: 9,
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  height: '100%',
                  width: `${Math.min(100, (dartsUsed[i] / maxDarts) * 100)}%`,
                  background: '#e6b84b',
                }}
              />
            </div>

            {currentPlayer === i && !bullOffPhase && (
              <div style={{ color: '#e6b84b', fontWeight: 900, marginTop: 8 }}>
                NA ŤAHU
              </div>
            )}

            {dartsUsed[i] >= maxDarts && !matchCompleted && (
              <div style={{ color: '#f3cc70', marginTop: 8, fontWeight: 800 }}>
                LIMIT VYČERPANÝ
              </div>
            )}
          </section>
        ))}
      </div>

      <div style={styles.center}>
        <div>
          <div style={styles.small}>{setsEnabled ? 'SETY' : 'LEGY'}</div>
          <div style={styles.legScore}>{setsEnabled ? `${sets[0]} : ${sets[1]}` : `${legs[0]} : ${legs[1]}`}</div>
          {setsEnabled && <div style={styles.small}>LEGY V SETE: {legs[0]} : {legs[1]} / {legsPerSet}</div>}
        </div>
        <div>
          <div style={styles.small}>HRA</div>
          <div style={{ fontSize: 22, fontWeight: 900 }}>{gameStartScore} · {checkoutMode === 'double' ? 'DOUBLE OUT' : checkoutMode === 'bull' ? 'BULL OUT' : 'STRAIGHT OUT'}</div>
        </div>
        <div>
          <div style={styles.small}>AKTUÁLNY STAV</div>
          <div style={{ fontSize: 20, color: '#e6b84b', fontWeight: 900 }}>
            {bullOffPhase === 'opening'
              ? 'ÚVODNÝ ROZSTREL'
              : bullOffPhase === 'final'
                ? 'ZÁVEREČNÝ ROZSTREL'
                : activeName}
          </div>
        </div>
      </div>

      <section
        style={{
          ...styles.section,
          borderColor: '#bd9136',
          textAlign: 'center',
          padding: '10px 14px',
        }}
      >
        <div
          style={{
            color: '#e6b84b',
            fontSize: 'clamp(17px, 2.5vw, 22px)',
            fontWeight: 900,
            letterSpacing: 1,
          }}
        >
          {setsEnabled ? `HRA NA ${setsToWin} VÍŤAZNÝCH SETOV` : `HRA NA ${legsToWin} VÍŤAZNÝCH LEGOV`}
        </div>
        <div style={{ ...styles.small, marginTop: 4 }}>
          {setsEnabled ? `Každý set sa hrá na ${legsPerSet} legov.` : `Víťaz zápasu musí získať ${legsToWin} legov.`}
        </div>
      </section>

      {message && (
        <div
          role="status"
          style={{
            ...styles.section,
            color: '#f3cc70',
            textAlign: 'center',
            fontWeight: 700,
          }}
        >
          {message}
        </div>
      )}

      {bullOffPhase && !matchCompleted && (
        <section
          style={{
            ...styles.section,
            borderColor: '#bd9136',
            textAlign: 'center',
          }}
        >
          <div
            style={{
              color: '#e6b84b',
              fontSize: 22,
              fontWeight: 900,
              marginBottom: 8,
            }}
          >
            {bullOffPhase === 'opening'
              ? 'ÚVODNÝ ROZSTREL – KTO ZAČÍNA?'
              : 'ZÁVEREČNÝ ROZSTREL – KTO VYHRÁVA LEG?'}
          </div>

          <div style={{ ...styles.small, marginBottom: 14 }}>
            Rozhodca vyberie hráča, ktorého šípka je bližšie k stredu.
            Pri rovnakej vzdialenosti zvolí nerozhodný rozstrel.
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
              gap: 8,
            }}
          >
            <button
              style={{ ...styles.key, ...styles.gold, fontSize: 15 }}
              disabled={disabled}
              onClick={() => recordBullOff(0, false)}
            >
              {names[0]} – BLIŽŠIE K STREDU
            </button>
            <button
              style={{ ...styles.key, ...styles.gold, fontSize: 15 }}
              disabled={disabled}
              onClick={() => recordBullOff(1, false)}
            >
              {names[1]} – BLIŽŠIE K STREDU
            </button>
          </div>

          <button
            style={{
              ...styles.button,
              width: '100%',
              marginTop: 9,
              borderColor: '#e6b84b',
            }}
            disabled={disabled}
            onClick={() => recordBullOff(null, true)}
          >
            NEROZHODNÉ – OPAKOVAŤ ROZSTREL
          </button>
          {freePlay && bullOffPhase === 'opening' && (
            <button style={{ ...styles.button, width: '100%', marginTop: 8 }} disabled={disabled} onClick={() => { setBullOffPhase(null); setCurrentPlayer(0); setMessage('Rozstrel preskočený. Začína prvý hráč.'); }}>PRESKOČIŤ ROZSTREL – ZAČÍNA PRVÝ HRÁČ</button>
          )}

          <div style={{ ...styles.small, marginTop: 12 }}>
            Počet zaznamenaných pokusov:{' '}
            {bullHistory.filter((item) => item.phase === bullOffPhase).length}
          </div>
        </section>
      )}

      <div className="sp-lower" style={styles.lower}>
        <section style={styles.section}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 8,
              marginBottom: 8,
            }}
          >
            <strong>ZADANIE NÁVŠTEVY</strong>
            <span style={styles.small}>
              {bullOffPhase
                ? 'Čaká sa na rozstrel'
                : `Zostáva ${remainingDarts} šípok`}
            </span>
          </div>

          <div style={styles.input}>{visitInput || '—'}</div>

          <div style={styles.keypad}>
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
              <button
                key={n}
                style={styles.key}
                disabled={disabled || !!bullOffPhase}
                onClick={() => addDigit(n)}
              >
                {n}
              </button>
            ))}

            <button
              style={styles.key}
              disabled={disabled || !!bullOffPhase}
              onClick={() => setVisitInput('')}
            >
              C
            </button>
            <button
              style={styles.key}
              disabled={disabled || !!bullOffPhase}
              onClick={() => addDigit(0)}
            >
              0
            </button>
            <button
              style={styles.key}
              disabled={disabled || !!bullOffPhase}
              onClick={undoDigit}
            >
              ⌫
            </button>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 10,
              flexWrap: 'wrap',
              marginTop: 10,
            }}
          >
            {checkoutMode === 'double' && <label style={{display:'flex',alignItems:'center',gap:7,fontSize:13}}>
              <input type="checkbox" checked={doubleOut} onChange={(e) => setDoubleOut(e.target.checked)} disabled={disabled || !!bullOffPhase}/>
              Posledná šípka bola Double
            </label>}
            {checkoutMode === 'bull' && <label style={{display:'flex',alignItems:'center',gap:7,fontSize:13}}>
              <input type="checkbox" checked={bullOut} onChange={(e) => setBullOut(e.target.checked)} disabled={disabled || !!bullOffPhase}/>
              Posledná šípka bola Bull
            </label>}
            {checkoutMode === 'straight' && <span style={styles.small}>Zatváranie: Straight Out</span>}

            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 7,
                fontSize: 13,
              }}
            >
              Šípok:
              <select
                value={dartsThisVisit}
                onChange={(e) => setDartsThisVisit(Number(e.target.value))}
                disabled={disabled || !!bullOffPhase}
                style={{
                  background: '#1b3452',
                  color: '#fff',
                  padding: 7,
                  borderRadius: 7,
                  border: '1px solid #52647d',
                }}
              >
                <option value={1}>1</option>
                <option value={2}>2</option>
                <option value={3}>3</option>
              </select>
            </label>
          </div>

          <button
            style={{
              ...styles.key,
              ...styles.gold,
              width: '100%',
              marginTop: 10,
              fontSize: 17,
            }}
            disabled={disabled || !!bullOffPhase}
            onClick={recordVisit}
          >
            {saving ? 'UKLADÁM...' : 'POTVRDIŤ NÁVŠTEVU'}
          </button>

          <button
            style={{
              ...styles.button,
              width: '100%',
              marginTop: 8,
              borderColor: '#bd9136',
              color: '#f3cc70',
            }}
            disabled={
              (!history.length && !(freePlay && freePlayUndoRef.current.length)) ||
              saving ||
              loading ||
              matchCompleted ||
              !!bullOffPhase
            }
            onClick={() => setUndoConfirm(true)}
          >
            KROK SPÄŤ – VRÁTIŤ POSLEDNÚ NÁVŠTEVU
          </button>
        </section>

        <section style={styles.section}>
          <strong>HISTÓRIA NÁVŠTEV</strong>

          <div className="sp-history" style={{ ...styles.list, marginTop: 9 }}>
            {history.length === 0 && (
              <div style={styles.small}>Zatiaľ bez zapísaných návštev.</div>
            )}

            {history.map((item, index) => (
              <div key={`${index}-${item.leg || 0}`} style={styles.row}>
                <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                  {item.name}
                  {item.bust ? ' · BUST' : item.checkout ? ` · CHECKOUT${item.checkoutLabel ? ` · ${item.checkoutLabel}` : ''}` : ''}
                </span>
                <strong>
                  {item.entered}
                  <span style={styles.small}> ({item.darts} š.)</span>
                </strong>
              </div>
            ))}
          </div>

          <div
            style={{
              marginTop: 12,
              borderTop: '1px solid #314762',
              paddingTop: 10,
            }}
          >
            <div style={styles.small}>POSLEDNÉ SKÓRE</div>
            <div
              style={{
                fontSize: 20,
                fontWeight: 900,
                color: '#e6b84b',
              }}
            >
              {scores[0]} : {scores[1]}
            </div>
          </div>

          <div
            style={{
              marginTop: 12,
              borderTop: '1px solid #314762',
              paddingTop: 10,
            }}
          >
            <div style={styles.small}>HISTÓRIA ROZSTRELOV</div>

            {bullHistory.length === 0 && (
              <div style={styles.small}>Zatiaľ bez rozstrelov.</div>
            )}

            {bullHistory.map((item, index) => (
              <div key={index} style={styles.row}>
                <span>
                  {item.phase === 'opening' ? 'Úvodný' : 'Záverečný'} rozstrel
                </span>
                <strong>
                  {item.is_tie
                    ? 'Remíza'
                    : names[(item.winner_slot || 1) - 1]}
                </strong>
              </div>
            ))}
          </div>
        </section>
      </div>

      {undoConfirm && (
        <div style={styles.overlay}>
          <div style={{ ...styles.panel, width: 'min(440px, 100%)' }}>
            <div
              style={{
                color: '#e6b84b',
                fontSize: 21,
                fontWeight: 900,
              }}
            >
              VRÁTIŤ POSLEDNÚ NÁVŠTEVU?
            </div>
            <div style={{ margin: '14px 0', color: '#d7e0ec' }}>
              {freePlay ? 'Posledná návšteva alebo rozstrel sa vráti späť iba v tejto voľnej hre. Nič sa neukladá do databázy.' : 'Posledná návšteva bude odstránená zo zápasu. Táto zmena sa uloží aj do databázy.'}
            </div>
            <div
              style={{
                display: 'flex',
                gap: 8,
                justifyContent: 'center',
                flexWrap: 'wrap',
              }}
            >
              <button
                style={styles.button}
                disabled={saving}
                onClick={() => setUndoConfirm(false)}
              >
                ZRUŠIŤ
              </button>
              <button
                style={{
                  ...styles.button,
                  background: '#bd9136',
                  color: '#101827',
                }}
                disabled={saving}
                onClick={undoLastVisit}
              >
                {saving ? 'VRACIAM...' : 'ÁNO, VRÁTIŤ'}
              </button>
            </div>
          </div>
        </div>
      )}

      {finished && (
        <div style={styles.overlay}>
          <div style={{ ...styles.panel, width: 'min(440px, 100%)' }}>
            <div
              style={{
                color: '#e6b84b',
                fontSize: 22,
                fontWeight: 900,
              }}
            >
              PREDČASNE UKONČIŤ ZÁPAS?
            </div>
            <div style={{ margin: '14px 0', fontSize: 28, fontWeight: 900 }}>
              {legs[0]} : {legs[1]}
            </div>
            <div style={{ margin: '0 0 14px', color: '#d7e0ec' }}>
              Zápas sa ukončí bez uloženia oficiálneho výsledku.
              Nedokončený zápas sa nebude počítať do výsledkov.
            </div>
            <div
              style={{
                display: 'flex',
                gap: 8,
                justifyContent: 'center',
                flexWrap: 'wrap',
              }}
            >
              <button
                style={styles.button}
                onClick={() => setFinished(false)}
              >
                Pokračovať v zápase
              </button>
              <button
                style={{
                  ...styles.button,
                  background: '#bd9136',
                  color: '#101827',
                }}
                disabled={saving}
                onClick={abandonMatch}
              >
                ÁNO, UKONČIŤ BEZ VÝSLEDKU
              </button>
            </div>
          </div>
        </div>
      )}

      {pendingCheckout && (
        <div style={styles.overlay}>
          <div style={{ ...styles.panel, width: 'min(460px, 100%)', textAlign: 'center' }}>
            <div style={{ color: '#e6b84b', fontSize: 24, fontWeight: 900 }}>
              LEG ZAVRETÝ!
            </div>
            <div style={{ margin: '10px 0 5px', fontSize: 19, fontWeight: 800 }}>
              {names[pendingCheckout.player]} – ktorou šípkou zavrel?
            </div>
            <div style={{ color: '#b9c7d8', marginBottom: 16 }}>
              Vyber šípku, ktorou hráč dosiahol checkout.
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
              {[1, 2, 3].map((dart) => (
                <button
                  key={dart}
                  type="button"
                  disabled={dart > pendingCheckout.dartsThrown}
                  onClick={() => setCheckoutDart(dart)}
                  style={{
                    ...styles.key,
                    minHeight: 76,
                    fontSize: 28,
                    fontWeight: 900,
                    background: checkoutDart === dart ? '#e6b84b' : '#1b3452',
                    color: checkoutDart === dart ? '#101827' : '#fff',
                    border: checkoutDart === dart ? '2px solid #fff' : '1px solid #52647d',
                    opacity: dart > pendingCheckout.dartsThrown ? 0.35 : 1,
                  }}
                >
                  {dart}
                  <span style={{ display: 'block', fontSize: 11, fontWeight: 600 }}>ŠÍPKA</span>
                </button>
              ))}
            </div>
            <div style={{ margin: '14px 0', color: '#e6b84b', fontWeight: 800, minHeight: 22 }}>
              {checkoutDart ? `Zavreté ${checkoutDart}. šípkou` : 'Vyber 1., 2. alebo 3. šípku'}
            </div>
            <button
              type="button"
              style={{ ...styles.key, ...styles.gold, width: '100%', opacity: checkoutDart ? 1 : 0.5 }}
              disabled={!checkoutDart}
              onClick={confirmCheckoutDart}
            >
              POTVRDIŤ ZAVRETIE
            </button>
          </div>
        </div>
      )}

      {matchCompleted && (
        <div style={styles.overlay}>
          <div style={{ ...styles.panel, width: 'min(440px, 100%)' }}>
            <div
              style={{
                color: '#e6b84b',
                fontSize: 25,
                fontWeight: 900,
              }}
            >
              ZÁPAS UKONČENÝ
            </div>
            <div style={{ margin: '15px 0', fontSize: 30, fontWeight: 900 }}>
              {legs[0]} : {legs[1]}
            </div>
            <button
              style={{
                ...styles.key,
                ...styles.gold,
                width: '100%',
              }}
              onClick={closeScreen}
            >
              ZAVRIEŤ ZÁPAS
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
