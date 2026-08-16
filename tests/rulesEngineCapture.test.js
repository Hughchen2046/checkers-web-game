/* ==========================================================================
   RulesEngine 測試(吃子與強制吃子、連續跳吃)
   對應 tasks.md 任務 2.2:吃子與強制吃子、連續跳吃
   Requirements: 3.1, 3.2, 3.3, 3.4, 3.5
   本檔案僅涵蓋一般棋子(非國王)的吃子規則;國王吃子屬於任務 2.3 範圍。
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

test("getLegalMoves: 存在吃子走法時,僅回傳吃子走法,排除該玩家其他棋子的一般移動", () => {
  const board = createEmptyBoard();
  // 紅方棋子在 (4,3),前方 (3,2) 為黑方棋子,(2,1) 為空 -> 可吃子
  board[4][3] = { player: "red", isKing: false };
  board[3][2] = { player: "black", isKing: false };
  // 紅方另一顆棋子,若無強制吃子規則,理應有一般移動可走
  board[4][7] = { player: "red", isKing: false };
  const state = createState({ board, currentPlayer: "red" });

  const moves = RulesEngine.getLegalMoves(state, "red");

  assert.equal(moves.length, 1, "只應回傳一個吃子走法");
  assert.deepEqual(moves[0].from, { row: 4, col: 3 });
  assert.deepEqual(moves[0].to, { row: 2, col: 1 });
  assert.deepEqual(moves[0].captures, [{ row: 3, col: 2 }]);

  // 另一顆棋子 (4,7) 的一般移動不應出現在結果中
  const otherPieceMoves = moves.filter(
    (m) => m.from.row === 4 && m.from.col === 7
  );
  assert.deepEqual(otherPieceMoves, [], "強制吃子時不得包含其他棋子的一般移動");
});

test("getLegalMoves: 無吃子走法時,回退為一般移動(2.1 行為無退化)", () => {
  const board = createEmptyBoard();
  board[4][3] = { player: "red", isKing: false };
  const state = createState({ board, currentPlayer: "red" });

  const moves = RulesEngine.getLegalMoves(state, "red");
  const targets = moves.map((m) => `${m.to.row},${m.to.col}`).sort();

  assert.deepEqual(targets, ["3,2", "3,4"]);
  for (const move of moves) {
    assert.deepEqual(move.captures, []);
  }
});

test("getLegalMoves: 落地格被占據時,不構成合法吃子(退回一般移動或無走法)", () => {
  const board = createEmptyBoard();
  board[4][3] = { player: "red", isKing: false };
  board[3][2] = { player: "black", isKing: false };
  board[2][1] = { player: "black", isKing: false }; // 落地格被占據
  const state = createState({ board, currentPlayer: "red" });

  const moves = RulesEngine.getLegalMoves(state, "red");
  const captureMoves = moves.filter((m) => m.captures.length > 0);

  assert.deepEqual(captureMoves, [], "落地格被占據時不應產生吃子走法");
});

test("applyMove: 執行吃子移動後,被跳過的棋子從棋盤上移除,且吃子棋子落於正確位置", () => {
  const board = createEmptyBoard();
  board[4][3] = { player: "red", isKing: false };
  board[3][2] = { player: "black", isKing: false };
  const state = createState({ board, currentPlayer: "red" });

  const move = {
    from: { row: 4, col: 3 },
    to: { row: 2, col: 1 },
    captures: [{ row: 3, col: 2 }],
  };
  const newState = RulesEngine.applyMove(state, move);

  assert.deepEqual(newState.board[2][1], { player: "red", isKing: false });
  assert.equal(newState.board[4][3], null);
  assert.equal(newState.board[3][2], null, "被跳過的棋子應從棋盤移除");
});

test("applyMove: 連續跳吃 -- 吃子後同一棋子仍有合法吃子時,設定 forcedContinuation 並保留回合", () => {
  const board = createEmptyBoard();
  // 紅方棋子在 (6,5),吃掉 (5,4) 落到 (4,3);(4,3) 再吃掉 (3,2) 落到 (2,1)
  board[6][5] = { player: "red", isKing: false };
  board[5][4] = { player: "black", isKing: false };
  board[3][2] = { player: "black", isKing: false };
  // (2,1) 保持空,供第二次吃子的落地格
  const state = createState({ board, currentPlayer: "red" });

  const move = {
    from: { row: 6, col: 5 },
    to: { row: 4, col: 3 },
    captures: [{ row: 5, col: 4 }],
  };
  const newState = RulesEngine.applyMove(state, move);

  assert.deepEqual(newState.forcedContinuation, { row: 4, col: 3 });
  assert.equal(newState.currentPlayer, "red", "連續吃子情境下回合不應切換");
  assert.equal(newState.board[5][4], null);
  assert.deepEqual(newState.board[4][3], { player: "red", isKing: false });
});

test("applyMove: 連續跳吃結束(無更多合法吃子)時,清空 forcedContinuation 並切換回合", () => {
  const board = createEmptyBoard();
  board[4][3] = { player: "red", isKing: false };
  board[3][2] = { player: "black", isKing: false };
  // (2,1) 之後沒有更多可吃的黑方棋子
  const state = createState({
    board,
    currentPlayer: "red",
    forcedContinuation: { row: 4, col: 3 },
  });

  const move = {
    from: { row: 4, col: 3 },
    to: { row: 2, col: 1 },
    captures: [{ row: 3, col: 2 }],
  };
  const newState = RulesEngine.applyMove(state, move);

  assert.equal(newState.forcedContinuation, null);
  assert.equal(newState.currentPlayer, "black", "無更多連續吃子時應切換回合");
});

test("getLegalMoves: 當 state.forcedContinuation 已設定時,僅回傳該棋子的吃子走法,即使其他棋子也可吃子", () => {
  const board = createEmptyBoard();
  // 鎖定的棋子:(4,3),可吃 (3,2) 落到 (2,1)
  board[4][3] = { player: "red", isKing: false };
  board[3][2] = { player: "black", isKing: false };
  // 另一顆紅方棋子也存在合法吃子,但不應出現在結果中
  board[4][7] = { player: "red", isKing: false };
  board[3][6] = { player: "black", isKing: false };
  const state = createState({
    board,
    currentPlayer: "red",
    forcedContinuation: { row: 4, col: 3 },
  });

  const moves = RulesEngine.getLegalMoves(state, "red");

  assert.equal(moves.length, 1);
  assert.deepEqual(moves[0].from, { row: 4, col: 3 });
  const otherPieceMoves = moves.filter((m) => m.from.row === 4 && m.from.col === 7);
  assert.deepEqual(otherPieceMoves, [], "forcedContinuation 設定時不得回傳其他棋子的走法");
});

test("applyMove: 執行吃子時不可變更新,不修改傳入的原始 state 與其棋盤", () => {
  const board = createEmptyBoard();
  board[4][3] = { player: "red", isKing: false };
  board[3][2] = { player: "black", isKing: false };
  const state = createState({ board, currentPlayer: "red" });

  const move = {
    from: { row: 4, col: 3 },
    to: { row: 2, col: 1 },
    captures: [{ row: 3, col: 2 }],
  };
  const newState = RulesEngine.applyMove(state, move);

  assert.notEqual(newState, state);
  assert.deepEqual(state.board[4][3], { player: "red", isKing: false }, "原始 state 的棋子位置不應被修改");
  assert.deepEqual(state.board[3][2], { player: "black", isKing: false }, "原始 state 的被吃棋子不應被修改");
  assert.equal(state.board[2][1], null, "原始 state 的落地格不應被修改");
  assert.equal(state.currentPlayer, "red", "原始 state 的 currentPlayer 不應被修改");
  assert.equal(state.forcedContinuation, null, "原始 state 的 forcedContinuation 不應被修改");
});
