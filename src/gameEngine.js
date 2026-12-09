export const X01_STARTS = [301, 501, 701, 901];

export function createGame(names, startScore = 501, outMode = "double") {
  if (!Array.isArray(names) || names.length < 2 || names.length > 8) {
    throw new Error("Hra vyžaduje 2 až 8 hráčov.");
  }
  const cleanNames = names.map((name, i) => String(name || "").trim() || `Hráč ${i + 1}`);
  if (!X01_STARTS.includes(Number(startScore))) throw new Error("Neplatný štartovací počet bodov.");
  return {
    startScore: Number(startScore),
    outMode,
    players: cleanNames.map((name, id) => ({ id, name, remaining: Number(startScore), visits: 0, darts: 0, finished: false })),
    currentPlayer: 0,
    status: "playing",
    winnerId: null,
    history: []
  };
}

export function scoreVisit(game, score, darts = 3, checkout = "single") {
  if (!game || game.status !== "playing") throw new Error("Hra nie je aktívna.");
  const value = Number(score);
  const dartCount = Number(darts);
  if (!Number.isInteger(value) || value < 0 || value > 180) throw new Error("Návšteva musí byť celé číslo od 0 do 180.");
  if (!Number.isInteger(dartCount) || dartCount < 1 || dartCount > 3) throw new Error("Počet šípok musí byť 1 až 3.");
  const snapshot = structuredClone({ ...game, history: [] });
  const player = game.players[game.currentPlayer];
  const next = structuredClone(game);
  const target = next.players[next.currentPlayer];
  const remaining = target.remaining - value;
  const isDoubleOut = next.outMode === "double";
  const validFinish = next.outMode !== "double" || checkout === "double" || checkout === "bull";
  const bust = remaining < 0 || (isDoubleOut && remaining === 1) || (remaining === 0 && !validFinish);
  target.visits += 1;
  target.darts += dartCount;
  if (!bust) target.remaining = remaining;
  next.history = [...game.history, { snapshot, playerId: player.id, score: value, darts: dartCount, bust }];
  if (!bust && remaining === 0) {
    target.finished = true;
    next.status = "finished";
    next.winnerId = target.id;
    return next;
  }
  next.currentPlayer = (game.currentPlayer + 1) % next.players.length;
  return next;
}

export function undoVisit(game) {
  if (!game?.history?.length) return game;
  const previous = game.history[game.history.length - 1].snapshot;
  return { ...previous, history: game.history.slice(0, -1) };
}
