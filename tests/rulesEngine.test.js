/* ==========================================================================
   RulesEngine 測試(一般移動)
   對應 tasks.md 任務 2.1:一般移動驗證與套用
   Requirements: 2.1, 2.2, 2.3, 2.4, 2.5
   本檔案僅涵蓋一般棋子的單步斜向移動,不涉及吃子/強制吃子(任務 2.2)。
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
function createState({ board, currentPlayer = "red" }) {
  return {
    board,
    currentPlayer,
    mode: "local-two-player",
    selected: null,
    forcedContinuation: null,
    status: "in-progress",
  };
}

test("getLegalMoves: 紅方一般棋子前方兩個斜格皆空時,兩者皆為合法目標", () => {
  const board = createEmptyBoard();
  board[4][3] = { player: "red", isKing: false };
  const state = createState({ board, currentPlayer: "red" });

  const moves = RulesEngine.getLegalMoves(state, "red");
  const targets = moves.map((m) => `${m.to.row},${m.to.col}`).sort();

  assert.deepEqual(targets, ["3,2", "3,4"]);
  for (const move of moves) {
    assert.deepEqual(move.from, { row: 4, col: 3 });
    assert.deepEqual(move.captures, []);
  }
});

test("getLegalMoves: 黑方一般棋子前方兩個斜格皆空時,兩者皆為合法目標(前進方向為 row 增加)", () => {
  const board = createEmptyBoard();
  board[3][2] = { player: "black", isKing: false };
  const state = createState({ board, currentPlayer: "black" });

  const moves = RulesEngine.getLegalMoves(state, "black");
  const targets = moves.map((m) => `${m.to.row},${m.to.col}`).sort();

  assert.deepEqual(targets, ["4,1", "4,3"]);
});

test("getLegalMoves: 前方斜格被己方棋子占據時,該格不得出現在合法走法中", () => {
  const board = createEmptyBoard();
  board[4][3] = { player: "red", isKing: false };
  board[3][2] = { player: "red", isKing: false };
  const state = createState({ board, currentPlayer: "red" });

  const moves = RulesEngine.getLegalMoves(state, "red")
    .filter((m) => m.from.row === 4 && m.from.col === 3);
  const targets = moves.map((m) => `${m.to.row},${m.to.col}`);

  assert.ok(!targets.includes("3,2"), "被己方棋子占據的格不應是合法目標");
  assert.deepEqual(targets, ["3,4"]);
});

test("getLegalMoves: 前方斜格被對方棋子占據且該方向無法吃子(落地格越界)時,該格不得出現在合法走法中", () => {
  // 注意:此案例刻意將被占據的對方棋子放在棋盤邊緣(落地格 col=-1 越界),
  // 使該方向不構成合法吃子,藉此維持任務 2.1「對方棋子單純阻擋一般移動」
  // 的驗證意圖,不與任務 2.2 新增的強制吃子規則(Requirement 3.1)衝突——
  // 若落地格未越界,該情境將轉為強制吃子情境,getLegalMoves 依規則應僅
  // 回傳吃子走法(見 tests/rulesEngineCapture.test.js)。
  const board = createEmptyBoard();
  board[4][1] = { player: "red", isKing: false };
  board[3][0] = { player: "black", isKing: false };
  const state = createState({ board, currentPlayer: "red" });

  const moves = RulesEngine.getLegalMoves(state, "red");
  const targets = moves.map((m) => `${m.to.row},${m.to.col}`);

  assert.ok(!targets.includes("3,0"), "被對方棋子占據的格不應是合法目標");
  assert.deepEqual(targets, ["3,2"]);
});

test("getLegalMoves: 棋子位於棋盤邊緣時,超出邊界的斜格不得產生走法", () => {
  const board = createEmptyBoard();
  // row 0 是紅方前進方向(row 遞減)的邊界:row -1 不存在
  board[0][1] = { player: "red", isKing: false };
  const state = createState({ board, currentPlayer: "red" });

  const moves = RulesEngine.getLegalMoves(state, "red");
  assert.deepEqual(moves, [], "已在邊界的棋子不應有任何合法一般移動");
});

test("getLegalMoves: 棋子位於欄邊界(col=0)時,只產生棋盤內的合法目標,不越界", () => {
  const board = createEmptyBoard();
  board[4][0] = { player: "red", isKing: false };
  const state = createState({ board, currentPlayer: "red" });

  const moves = RulesEngine.getLegalMoves(state, "red");
  const targets = moves.map((m) => `${m.to.row},${m.to.col}`);

  assert.deepEqual(targets, ["3,1"], "col=0 時只有 col+1 方向的斜格有效");
});

test("getLegalMoves: 只回傳指定 player 的棋子走法,不含對方棋子的走法", () => {
  const board = createEmptyBoard();
  board[4][3] = { player: "red", isKing: false };
  board[3][6] = { player: "black", isKing: false };
  const state = createState({ board, currentPlayer: "red" });

  const moves = RulesEngine.getLegalMoves(state, "red");

  for (const move of moves) {
    assert.deepEqual(move.from, { row: 4, col: 3 }, "不應包含黑方棋子的走法");
  }
  assert.ok(moves.length > 0);
});

test("applyMove: 正確將棋子移動到目標格,清空原本位置,並切換 currentPlayer", () => {
  const board = createEmptyBoard();
  board[4][3] = { player: "red", isKing: false };
  const state = createState({ board, currentPlayer: "red" });

  const move = { from: { row: 4, col: 3 }, to: { row: 3, col: 4 }, captures: [] };
  const newState = RulesEngine.applyMove(state, move);

  assert.deepEqual(newState.board[3][4], { player: "red", isKing: false });
  assert.equal(newState.board[4][3], null);
  assert.equal(newState.currentPlayer, "black");
});

test("applyMove: 不可變更新,不修改傳入的原始 state 與其棋盤", () => {
  const board = createEmptyBoard();
  board[4][3] = { player: "red", isKing: false };
  const state = createState({ board, currentPlayer: "red" });

  const move = { from: { row: 4, col: 3 }, to: { row: 3, col: 4 }, captures: [] };
  const newState = RulesEngine.applyMove(state, move);

  assert.notEqual(newState, state, "applyMove 應回傳新的 GameState 物件");
  assert.deepEqual(state.board[4][3], { player: "red", isKing: false }, "原始 state 的棋子位置不應被修改");
  assert.equal(state.board[3][4], null, "原始 state 的目標格不應被修改");
  assert.equal(state.currentPlayer, "red", "原始 state 的 currentPlayer 不應被修改");
});
