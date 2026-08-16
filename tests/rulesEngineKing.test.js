/* ==========================================================================
   RulesEngine 測試(國王升變)
   對應 tasks.md 任務 2.3:國王升變
   Requirements: 4.1, 4.3, 4.4
   本檔案涵蓋:一般棋子升變為國王(一般移動與吃子兩種情境)、已為國王棋子
   落於底線不受影響、國王棋子雙向(前進/後退)移動與吃子、連續吃子過程中
   途升變時立即結束該顆棋子當回合的移動(不得以國王身份繼續同回合連續吃子)。
   ========================================================================== */

const test = require("node:test");
const assert = require("node:assert/strict");
const { GameState, RulesEngine } = require("../checkers.js");

/**
 * 建立一個 8x8 全空棋盤的輔助函式,方便建構自訂測試棋局。
 */
function createEmptyBoard() {
  const board = [];
  for (let row = 0; row < 8; row++) {
    board.push(new Array(8).fill(null));
  }
  return board;
}

/**
 * 建立自訂測試用 GameState,預設欄位符合 design.md 之 GameState 型別。
 */
function createState({ board, currentPlayer = "red", forcedContinuation = null }) {
  return {
    board,
    currentPlayer,
    mode: "local-two-player",
    selected: null,
    forcedContinuation,
    status: "in-progress",
  };
}

test("applyMove: 紅方一般棋子以一般移動抵達 row 0(對方底線)時升變為國王", () => {
  const board = createEmptyBoard();
  board[1][2] = { player: "red", isKing: false };
  const state = createState({ board, currentPlayer: "red" });

  const move = {
    from: { row: 1, col: 2 },
    to: { row: 0, col: 1 },
    captures: [],
  };
  const newState = RulesEngine.applyMove(state, move);

  assert.deepEqual(newState.board[0][1], { player: "red", isKing: true });
});

test("applyMove: 黑方一般棋子以一般移動抵達 row 7(對方底線)時升變為國王", () => {
  const board = createEmptyBoard();
  board[6][3] = { player: "black", isKing: false };
  const state = createState({ board, currentPlayer: "black" });

  const move = {
    from: { row: 6, col: 3 },
    to: { row: 7, col: 4 },
    captures: [],
  };
  const newState = RulesEngine.applyMove(state, move);

  assert.deepEqual(newState.board[7][4], { player: "black", isKing: true });
});

test("applyMove: 一般棋子吃子後落點為對方底線時升變為國王", () => {
  const board = createEmptyBoard();
  board[2][3] = { player: "red", isKing: false };
  board[1][2] = { player: "black", isKing: false };
  const state = createState({ board, currentPlayer: "red" });

  const move = {
    from: { row: 2, col: 3 },
    to: { row: 0, col: 1 },
    captures: [{ row: 1, col: 2 }],
  };
  const newState = RulesEngine.applyMove(state, move);

  assert.deepEqual(newState.board[0][1], { player: "red", isKing: true });
  assert.equal(newState.board[1][2], null, "被跳過的棋子應從棋盤移除");
});

test("applyMove: 已為國王的棋子落於底線時仍維持 isKing: true(不因落地而改變)", () => {
  const board = createEmptyBoard();
  board[1][2] = { player: "red", isKing: true };
  const state = createState({ board, currentPlayer: "red" });

  const move = {
    from: { row: 1, col: 2 },
    to: { row: 0, col: 1 },
    captures: [],
  };
  const newState = RulesEngine.applyMove(state, move);

  assert.deepEqual(newState.board[0][1], { player: "red", isKing: true });
});

test("getLegalMoves: 國王棋子(紅方)在後退方向(row 增加)也有合法一般移動", () => {
  const board = createEmptyBoard();
  // 紅方一般前進方向為 row 遞減;此處驗證國王可往後退方向(row 遞增)移動
  board[4][3] = { player: "red", isKing: true };
  const state = createState({ board, currentPlayer: "red" });

  const moves = RulesEngine.getLegalMoves(state, "red");
  const targets = moves.map((m) => `${m.to.row},${m.to.col}`).sort();

  assert.deepEqual(targets, ["3,2", "3,4", "5,2", "5,4"], "國王應可四個斜向皆移動");
});

test("getLegalMoves: 一般棋子(非國王)不具備後退方向的合法移動(對照組)", () => {
  const board = createEmptyBoard();
  board[4][3] = { player: "red", isKing: false };
  const state = createState({ board, currentPlayer: "red" });

  const moves = RulesEngine.getLegalMoves(state, "red");
  const targets = moves.map((m) => `${m.to.row},${m.to.col}`).sort();

  assert.deepEqual(targets, ["3,2", "3,4"], "一般棋子僅能沿前進方向移動");
});

test("getLegalMoves: 國王棋子在後退方向(backward diagonal)具備合法吃子走法", () => {
  const board = createEmptyBoard();
  // 紅方國王位於 (4,3),前進方向為 row 遞減;此處於後退方向(row 遞增)佈置可吃子的黑方棋子
  board[4][3] = { player: "red", isKing: true };
  board[5][4] = { player: "black", isKing: false };
  // (6,5) 為空,作為落地格
  const state = createState({ board, currentPlayer: "red" });

  const moves = RulesEngine.getLegalMoves(state, "red");

  assert.equal(moves.length, 1);
  assert.deepEqual(moves[0].from, { row: 4, col: 3 });
  assert.deepEqual(moves[0].to, { row: 6, col: 5 });
  assert.deepEqual(moves[0].captures, [{ row: 5, col: 4 }]);
});

test("applyMove: 中途升變 -- 一般棋子吃子後落於底線升變,即使新位置(視為國王)存在後退方向可吃子, forcedContinuation 仍應清空且回合切換", () => {
  const board = createEmptyBoard();
  // 紅方一般棋子 (2,7),吃掉 (1,6) 落到 (0,5) -> 抵達底線(row 0)升變為國王
  board[2][7] = { player: "red", isKing: false };
  board[1][6] = { player: "black", isKing: false };
  // 於升變落點 (0,5) 的「後退方向」(對國王而言為 row 遞增)佈置另一顆黑方棋子與空落地格:
  // 若被誤判為國王並繼續連續吃子檢查,將偵測到 (0,5)->跳過(1,4)->落於(2,3) 的合法吃子,
  // 進而錯誤設定 forcedContinuation。本測試驗證此情況不應發生。
  board[1][4] = { player: "black", isKing: false };
  const state = createState({ board, currentPlayer: "red" });

  const move = {
    from: { row: 2, col: 7 },
    to: { row: 0, col: 5 },
    captures: [{ row: 1, col: 6 }],
  };
  const newState = RulesEngine.applyMove(state, move);

  assert.deepEqual(newState.board[0][5], { player: "red", isKing: true }, "應升變為國王");
  assert.equal(newState.forcedContinuation, null, "中途升變後應立即清空 forcedContinuation");
  assert.equal(newState.currentPlayer, "black", "中途升變後回合應切換,不得以國王身份繼續同回合連續吃子");
  assert.deepEqual(newState.board[1][4], { player: "black", isKing: false }, "未被吃掉的黑方棋子仍應存在(未發生本步以外的吃子)");
});

test("applyMove: 對照組 -- 已為國王的棋子(非本步升變)吃子後仍有後退方向合法吃子時, forcedContinuation 應正常設定以繼續連續吃子", () => {
  const board = createEmptyBoard();
  // 紅方國王位於 (4,3),前進方向為 row 遞減;先吃 (3,4)[前進方向]落到 (2,5)。
  // 落點 (2,5) 之後退方向(row 遞增)上有 (3,6) 可吃,落地格 (4,7) 為空,
  // 因此國王應可繼續連續吃子(此棋子在本步移動前已是國王,非本步升變)。
  board[4][3] = { player: "red", isKing: true };
  board[3][4] = { player: "black", isKing: false };
  board[3][6] = { player: "black", isKing: false };
  const state = createState({ board, currentPlayer: "red" });

  const move = {
    from: { row: 4, col: 3 },
    to: { row: 2, col: 5 },
    captures: [{ row: 3, col: 4 }],
  };
  const newState = RulesEngine.applyMove(state, move);

  assert.deepEqual(newState.board[2][5], { player: "red", isKing: true }, "移動後仍為國王(非本步升變)");
  assert.deepEqual(
    newState.forcedContinuation,
    { row: 2, col: 5 },
    "已為國王的棋子(非本步升變)仍應正常設定 forcedContinuation 以繼續連續吃子"
  );
  assert.equal(newState.currentPlayer, "red", "連續吃子情境下回合不應切換");
});

test("getLegalMoves: 一般棋子(非國王)的簡單移動與吃子行為維持不變(回歸確認)", () => {
  const board = createEmptyBoard();
  board[4][3] = { player: "red", isKing: false };
  const state = createState({ board, currentPlayer: "red" });

  const moves = RulesEngine.getLegalMoves(state, "red");
  const targets = moves.map((m) => `${m.to.row},${m.to.col}`).sort();

  assert.deepEqual(targets, ["3,2", "3,4"]);
});
