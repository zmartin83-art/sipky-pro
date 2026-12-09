import test from "node:test";
import assert from "node:assert/strict";
import { createGame, scoreVisit, undoVisit } from "./src/gameEngine.js";

test("supports a match with eight players", () => {
  const game = createGame(["A","B","C","D","E","F","G","H"], 501);
  assert.equal(game.players.length, 8);
  assert.equal(game.players[7].remaining, 501);
});

test("rejects fewer than two players", () => {
  assert.throws(() => createGame(["A"], 501));
});

test("rotates the turn after a valid visit", () => {
  const game = createGame(["A","B","C"], 501);
  const next = scoreVisit(game, 60, 3);
  assert.equal(next.players[0].remaining, 441);
  assert.equal(next.currentPlayer, 1);
});

test("bust preserves the score and advances the turn", () => {
  const game = createGame(["A","B"], 301);
  const next = scoreVisit(game, 302, 3);
  assert.equal(next.players[0].remaining, 301);
  assert.equal(next.currentPlayer, 1);
});

test("double-out rejects leaving one point", () => {
  const game = createGame(["A","B"], 301);
  const next = scoreVisit(game, 300, 3, "single");
  assert.equal(next.players[0].remaining, 301);
  assert.equal(next.currentPlayer, 1);
});

test("double-out accepts a double checkout", () => {
  const game = createGame(["A","B"], 40);
  const next = scoreVisit(game, 40, 2, "double");
  assert.equal(next.status, "finished");
  assert.equal(next.winnerId, 0);
});

test("straight-out accepts a single checkout", () => {
  const game = createGame(["A","B"], 40, "straight");
  const next = scoreVisit(game, 40, 1, "single");
  assert.equal(next.status, "finished");
});

test("undo restores the exact previous game state", () => {
  const game = createGame(["A","B"], 501);
  const next = scoreVisit(game, 100, 3);
  const restored = undoVisit(next);
  assert.equal(restored.players[0].remaining, 501);
  assert.equal(restored.currentPlayer, 0);
  assert.equal(restored.history.length, 0);
});
