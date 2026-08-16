/* ==========================================================================
   RulesEngine 測試(勝負判定)
   對應 tasks.md 任務 2.4:勝負判定
   Requirements: 5.1, 5.2
   涵蓋:一方無棋子、一方無合法走法、正常進行中對局、連續吃子強制狀態下未結束、
   getWinner 與 isGameOver 一致性。
   ========================================================================== */

const test = require("node:test");
const assert = require("node:assert/strict");
const { RulesEngine } = require("../checkers.js");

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

test("isGameOver/getWinner: 黑方所有棋子皆被移除時,對局結束且紅方獲勝", () => {
  const board = createEmptyBoard();
  board[4][3] = { player: "red", isKing: false };
  // 沒有任何 black 棋子在棋盤上
  const state = createState({ board, currentPlayer: "black" });

  assert.equal(RulesEngine.isGameOver(state), true);
  assert.equal(RulesEngine.getWinner(state), "red");
});

test("isGameOver/getWinner: 紅方所有棋子皆被移除時,對局結束且黑方獲勝", () => {
  const board = createEmptyBoard();
  board[3][2] = { player: "black", isKing: false };
  const state = createState({ board, currentPlayer: "red" });

  assert.equal(RulesEngine.isGameOver(state), true);
  assert.equal(RulesEngine.getWinner(state), "black");
});

test("isGameOver/getWinner: 輪到的一方雙方皆有棋子,但該方完全被封鎖(無一般移動也無吃子)時,對局結束且對方獲勝", () => {
  const board = createEmptyBoard();
  // 紅方棋子 (4,3) 前方兩個斜格皆被黑方棋子占據,且黑方棋子後方(跳吃落點)也被占據,
  // 因此紅方此棋子完全沒有合法一般移動或吃子走法。
  board[4][3] = { player: "red", isKing: false };
  board[3][2] = { player: "black", isKing: false };
  board[2][1] = { player: "black", isKing: false }; // 阻擋跳吃落點
  board[3][4] = { player: "black", isKing: false };
  board[2][5] = { player: "black", isKing: false }; // 阻擋跳吃落點
  const state = createState({ board, currentPlayer: "red" });

  // 先確認 getLegalMoves 對紅方確實回傳空集合(前置條件)
  assert.deepEqual(RulesEngine.getLegalMoves(state, "red"), []);

  assert.equal(RulesEngine.isGameOver(state), true);
  assert.equal(RulesEngine.getWinner(state), "black");
});

test("isGameOver/getWinner: 雙方皆有棋子且輪到的一方尚有合法走法時,對局未結束,getWinner 回傳 null", () => {
  const board = createEmptyBoard();
  board[4][3] = { player: "red", isKing: false };
  board[3][6] = { player: "black", isKing: false };
  const state = createState({ board, currentPlayer: "red" });

  assert.equal(RulesEngine.isGameOver(state), false);
  assert.equal(RulesEngine.getWinner(state), null);
});

test("isGameOver: 連續吃子強制狀態(forcedContinuation)下,該棋子仍有合法吃子時對局未結束", () => {
  const board = createEmptyBoard();
  // 紅方棋子 (4,3) 剛完成一次吃子,forcedContinuation 鎖定該棋子;
  // 其前方 (3,2) 有黑方棋子可跳吃,落點 (2,1) 為空,因此仍有合法連續吃子。
  board[4][3] = { player: "red", isKing: false };
  board[3][2] = { player: "black", isKing: false };
  const state = createState({
    board,
    currentPlayer: "red",
    forcedContinuation: { row: 4, col: 3 },
  });

  const moves = RulesEngine.getLegalMoves(state, "red");
  assert.ok(moves.length > 0, "前置條件:forcedContinuation 棋子應仍有合法吃子走法");

  assert.equal(RulesEngine.isGameOver(state), false);
  assert.equal(RulesEngine.getWinner(state), null);
});

test("getWinner: 對局未結束時一律回傳 null(與 isGameOver 保持一致)", () => {
  const board = createEmptyBoard();
  board[4][3] = { player: "red", isKing: false };
  board[3][0] = { player: "black", isKing: false };
  const state = createState({ board, currentPlayer: "black" });

  assert.equal(RulesEngine.isGameOver(state), false);
  assert.equal(RulesEngine.getWinner(state), null);
});

test("isGameOver/getWinner: 純函式,不修改傳入的 state", () => {
  const board = createEmptyBoard();
  board[4][3] = { player: "red", isKing: false };
  const state = createState({ board, currentPlayer: "black" });
  const stateCopy = JSON.parse(JSON.stringify(state));

  RulesEngine.isGameOver(state);
  RulesEngine.getWinner(state);

  assert.deepEqual(state, stateCopy);
});
