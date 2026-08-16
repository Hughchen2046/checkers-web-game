/* ==========================================================================
   UIController 測試(對戰模式選擇 UI 與模式切換邏輯)
   對應 tasks.md 任務 5.1:對戰模式選擇 UI 與模式切換邏輯
   Requirements: 6.1, 6.2, 6.3

   涵蓋範圍:僅測試 UIController 中「純資料」的模式切換邏輯
   (UIController.startNewGame(mode) 與 handleSquareClick 對 vs-ai 模式下
   AI 操作方的邊界防護),不涉及任何 DOM 操作。實際的模式選擇按鈕綁定/
   顯示切換(index.html 中 #mode-local、#mode-ai 按鈕的 click 事件、
   #mode-select 與 #board-container 的顯示/隱藏)為薄的 DOM 寫入層,
   無法在 node:test 下自動化驗證,僅能以人工檢視程式碼確認正確性
   (詳見實作者狀態報告 CONCERNS)。
   ========================================================================== */

const test = require("node:test");
const assert = require("node:assert/strict");
const { GameState, UIController } = require("../checkers.js");

/**
 * 建立一個 8x8 全空棋盤的輔助函式,方便建構自訂測試棋局。
 * (沿用既有測試檔案慣例)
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
function createState({
  board,
  currentPlayer = "red",
  selected = null,
  forcedContinuation = null,
  mode = "local-two-player",
  status = "in-progress",
}) {
  return {
    board,
    currentPlayer,
    mode,
    selected,
    forcedContinuation,
    status,
  };
}

test("startNewGame('local-two-player'): 回傳一個全新的 local-two-player 模式初始 GameState", () => {
  const state = UIController.startNewGame("local-two-player");

  assert.equal(state.mode, "local-two-player");
  assert.equal(state.currentPlayer, "red");
  assert.equal(state.status, "in-progress");
  assert.equal(state.selected, null);
  assert.equal(state.forcedContinuation, null);
  assert.deepEqual(state.board, GameState.createInitialState("local-two-player").board);
});

test("startNewGame('vs-ai'): 回傳一個全新的 vs-ai 模式初始 GameState", () => {
  const state = UIController.startNewGame("vs-ai");

  assert.equal(state.mode, "vs-ai");
  assert.equal(state.currentPlayer, "red");
  assert.equal(state.status, "in-progress");
  assert.deepEqual(state.board, GameState.createInitialState("vs-ai").board);
});

test("startNewGame: 每次呼叫皆回傳新的 state/board 物件(重新開局應重置為初始佈局,不共用參照)", () => {
  const first = UIController.startNewGame("vs-ai");
  const second = UIController.startNewGame("vs-ai");

  assert.notEqual(first, second);
  assert.notEqual(first.board, second.board);
  assert.deepEqual(first.board, second.board);
});

test("新建立的 vs-ai 模式 GameState 之 currentPlayer 恆為 'red'(人類玩家),電腦(black)不得先手行動(對應 UIController._HUMAN_PLAYER 慣例)", () => {
  const state = GameState.createInitialState("vs-ai");

  assert.equal(state.currentPlayer, "red");
  assert.equal(state.currentPlayer, UIController._HUMAN_PLAYER);
  assert.notEqual(state.currentPlayer, UIController._AI_PLAYER);
});

test("handleSquareClick: vs-ai 模式下,即使 state.currentPlayer 人為地(非經由正常對局流程)等於 AI 操作方(black),點擊 AI 的棋子也不得被選取/移動(no-op,回傳原 state 參照)", () => {
  const board = createEmptyBoard();
  // black 棋子在 (1,0),四周空曠 -> 若無明確防護,依 currentPlayer 比對的
  // 通用邏輯會誤判為「可選取」;此測試驗證 vs-ai 模式下的角色鎖定防護。
  board[1][0] = { player: "black", isKing: false };
  const state = createState({ board, currentPlayer: "black", mode: "vs-ai" });

  const newState = UIController.handleSquareClick(state, { row: 1, col: 0 });

  assert.equal(newState, state, "應為 no-op,回傳原 state 參照");
  assert.equal(newState.selected, null, "AI 的棋子不得被選取");
});

test("handleSquareClick: local-two-player 模式下,currentPlayer 為 black 時點擊 black 棋子可正常選取(雙人模式不限制操作方,雙方輪流各自操作己方棋子)", () => {
  const board = createEmptyBoard();
  // black 棋子在 (1,0),前進方向(row 遞增)兩個斜向目標格皆空 -> 有合法一般移動
  board[1][0] = { player: "black", isKing: false };
  const state = createState({ board, currentPlayer: "black", mode: "local-two-player" });

  const newState = UIController.handleSquareClick(state, { row: 1, col: 0 });

  assert.notEqual(newState, state, "雙人模式下應可正常選取 black 棋子");
  assert.deepEqual(newState.selected, { row: 1, col: 0 });
});
