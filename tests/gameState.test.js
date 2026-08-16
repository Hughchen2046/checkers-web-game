/* ==========================================================================
   GameState 測試
   對應 tasks.md 任務 1.2:GameState 資料模型與初始佈局建立函式
   Requirements: 1.1, 1.2, 1.3
   ========================================================================== */

const test = require("node:test");
const assert = require("node:assert/strict");
const { GameState } = require("../checkers.js");

test("createInitialState 回傳的物件具備 design.md GameState 型別所定義的欄位", () => {
  const state = GameState.createInitialState("local-two-player");

  assert.equal(state.mode, "local-two-player", "mode 應回傳傳入的模式");
  assert.equal(state.selected, null, "selected 初始應為 null");
  assert.equal(state.forcedContinuation, null, "forcedContinuation 初始應為 null");
  assert.equal(state.status, "in-progress", "status 初始應為 in-progress");
  assert.ok(
    state.currentPlayer === "red" || state.currentPlayer === "black",
    "currentPlayer 必須是 red 或 black 其中之一"
  );
});

test("createInitialState 回傳的 mode 會如實回應傳入參數 (vs-ai)", () => {
  const state = GameState.createInitialState("vs-ai");
  assert.equal(state.mode, "vs-ai");
});

test("createInitialState 產生的棋盤是 8x8 二維陣列", () => {
  const state = GameState.createInitialState("local-two-player");

  assert.equal(state.board.length, 8, "board 應有 8 列");
  for (const row of state.board) {
    assert.equal(row.length, 8, "board 每一列應有 8 欄");
  }
});

test("createInitialState 在深色格(row+col 為奇數)放置雙方各 12 顆一般棋子,淺色格保持空白", () => {
  const state = GameState.createInitialState("local-two-player");
  const { board } = state;

  let blackCount = 0;
  let redCount = 0;

  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const square = board[row][col];
      const isDarkSquare = (row + col) % 2 === 1;

      if (!isDarkSquare) {
        assert.equal(
          square,
          null,
          `淺色格 (${row}, ${col}) 不應放置棋子`
        );
        continue;
      }

      if (square === null) continue;

      assert.equal(square.isKing, false, `棋子 (${row}, ${col}) 初始不應為國王`);
      assert.ok(
        square.player === "red" || square.player === "black",
        `棋子 (${row}, ${col}) 必須屬於 red 或 black`
      );

      if (square.player === "black") blackCount++;
      if (square.player === "red") redCount++;
    }
  }

  assert.equal(blackCount, 12, "black 應有 12 顆棋子");
  assert.equal(redCount, 12, "red 應有 12 顆棋子");
});

test("createInitialState: black 棋子只出現在 row 0-2 的深色格,red 棋子只出現在 row 5-7 的深色格", () => {
  const state = GameState.createInitialState("local-two-player");
  const { board } = state;

  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const square = board[row][col];
      if (square === null) continue;

      if (square.player === "black") {
        assert.ok(row >= 0 && row <= 2, `black 棋子不應出現在 row ${row}`);
      }
      if (square.player === "red") {
        assert.ok(row >= 5 && row <= 7, `red 棋子不應出現在 row ${row}`);
      }
    }
  }
});

test("createInitialState: 中間第 3、4 列(row 3-4)完全淨空", () => {
  const state = GameState.createInitialState("local-two-player");
  const { board } = state;

  for (const row of [3, 4]) {
    for (let col = 0; col < 8; col++) {
      assert.equal(board[row][col], null, `(${row}, ${col}) 應為空`);
    }
  }
});

test("createInitialState: 每次呼叫都回傳全新且互不影響的物件", () => {
  const stateA = GameState.createInitialState("local-two-player");
  const stateB = GameState.createInitialState("local-two-player");

  stateA.board[0][1].isKing = true;
  assert.notEqual(
    stateB.board[0][1] && stateB.board[0][1].isKing,
    true,
    "修改一個 state 的棋子不應影響另一個 state"
  );
});
