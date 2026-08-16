/* ==========================================================================
   AIEngine 測試(Minimax 搜尋與評估函數)
   對應 tasks.md 任務 4.1:Minimax 搜尋與評估函數
   Requirements: 7.1, 7.2
   涵蓋:selectMove 回傳值必為 getLegalMoves 集合成員、無合法走法時回傳 null、
   強制吃子情境下正確委派 RulesEngine 產生走法、簡易「避免白送棋子」判斷、
   效能(可接受時間內回傳)、不可變性(不修改傳入 state)。
   ========================================================================== */

const test = require("node:test");
const assert = require("node:assert/strict");
const { GameState, RulesEngine, AIEngine } = require("../checkers.js");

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
    mode: "vs-ai",
    selected: null,
    forcedContinuation,
    status: "in-progress",
  };
}

function findMatchingMove(moves, candidate) {
  return moves.find(
    (m) =>
      m.from.row === candidate.from.row &&
      m.from.col === candidate.from.col &&
      m.to.row === candidate.to.row &&
      m.to.col === candidate.to.col &&
      JSON.stringify(m.captures) === JSON.stringify(candidate.captures)
  );
}

test("selectMove: 標準初始棋局下,回傳值為 getLegalMoves 結果集合中的一員", () => {
  const state = GameState.createInitialState("vs-ai");
  const legalMoves = RulesEngine.getLegalMoves(state, "red");

  const move = AIEngine.selectMove(state, "red");

  assert.ok(move, "應回傳一個走法");
  const match = findMatchingMove(legalMoves, move);
  assert.ok(match, "回傳的走法必須是 getLegalMoves 結果集合中的一員");
});

test("selectMove: 該玩家目前無任何合法走法時,回傳 null", () => {
  const board = createEmptyBoard();
  // 紅方棋子 (4,3) 完全被封鎖(無一般移動也無吃子),與 rulesEngineWin.test.js
  // 中相同構造的封鎖棋局。
  board[4][3] = { player: "red", isKing: false };
  board[3][2] = { player: "black", isKing: false };
  board[2][1] = { player: "black", isKing: false };
  board[3][4] = { player: "black", isKing: false };
  board[2][5] = { player: "black", isKing: false };
  const state = createState({ board, currentPlayer: "red" });

  assert.deepEqual(RulesEngine.getLegalMoves(state, "red"), []);
  assert.equal(AIEngine.selectMove(state, "red"), null);
});

test("selectMove: 強制吃子情境下(getLegalMoves 僅回傳吃子走法),回傳值仍為其中一員", () => {
  const board = createEmptyBoard();
  // 紅方棋子 (4,3) 前方有一顆黑方棋子可吃,落點淨空 -> 強制吃子。
  board[4][3] = { player: "red", isKing: false };
  board[3][2] = { player: "black", isKing: false };
  // 另一顆紅方棋子若無強制吃子規則,理論上也能一般移動,但強制吃子應排除它。
  board[6][5] = { player: "red", isKing: false };
  const state = createState({ board, currentPlayer: "red" });

  const legalMoves = RulesEngine.getLegalMoves(state, "red");
  assert.ok(
    legalMoves.every((m) => m.captures.length > 0),
    "前置條件:此棋局下 getLegalMoves 應僅回傳吃子走法"
  );

  const move = AIEngine.selectMove(state, "red");
  assert.ok(move, "應回傳一個走法");
  const match = findMatchingMove(legalMoves, move);
  assert.ok(match, "回傳的走法必須是強制吃子集合中的一員,證明委派 RulesEngine 產生走法");
  assert.ok(match.captures.length > 0, "回傳的走法必須是吃子走法");
});

test("selectMove: 兩個候選走法中,一個會在下一步被吃、另一個不會時,優先選擇不會白送棋子的走法", () => {
  const board = createEmptyBoard();
  // 紅方棋子 (4,3):若移動到 (3,4),黑方棋子 (2,5) 可立即跳吃(落點 (4,3) 恰為空);
  // 若移動到 (3,2),則不在黑方任何棋子的吃子路徑上,是安全的走法。
  board[4][3] = { player: "red", isKing: false };
  board[2][5] = { player: "black", isKing: false };
  const state = createState({ board, currentPlayer: "red" });

  const legalMoves = RulesEngine.getLegalMoves(state, "red");
  const riskyMove = legalMoves.find((m) => m.to.row === 3 && m.to.col === 4);
  const safeMove = legalMoves.find((m) => m.to.row === 3 && m.to.col === 2);
  assert.ok(riskyMove, "前置條件:應存在一個會被吃的候選走法");
  assert.ok(safeMove, "前置條件:應存在一個安全的候選走法");

  const move = AIEngine.selectMove(state, "red");
  assert.equal(move.to.row, safeMove.to.row);
  assert.equal(move.to.col, safeMove.to.col);
});

test("selectMove: 在可接受時間內回傳(標準初始棋局)", () => {
  const state = GameState.createInitialState("vs-ai");

  const start = Date.now();
  const move = AIEngine.selectMove(state, "red");
  const elapsed = Date.now() - start;

  assert.ok(move);
  assert.ok(
    elapsed < 2000,
    `selectMove 應在可接受時間內回傳(實測 ${elapsed}ms,門檻 2000ms 以避免 CI 抖動誤判)`
  );
});

test("selectMove: 不修改傳入的 state(不可變性)", () => {
  const state = GameState.createInitialState("vs-ai");
  const stateCopy = JSON.parse(JSON.stringify(state));

  AIEngine.selectMove(state, "red");

  assert.deepEqual(state, stateCopy);
});
