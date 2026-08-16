/* ==========================================================================
   UIController 測試(勝負顯示與重新開局流程)
   對應 tasks.md 任務 5.2:勝負顯示與重新開局流程
   Requirements: 5.3, 5.4, 6.4, 8.3

   涵蓋範圍:僅測試 UIController 中「純資料」邏輯——
   `UIController.handleSquareClick`(本機雙人與 vs-ai 兩種模式下,套用會
   導致對局結束的走法後 `status` 是否正確設定;對局結束後是否阻擋後續任何
   點擊)、`UIController.maybeRunAiTurn`(電腦自己的走法若已導致對局結束,
   是否正確設定 status;對局已結束時是否不再嘗試行動)、以及
   `UIController.buildRenderModel` 的 `resultText` 欄位。
   實際勝負訊息寫入 #result-message DOM 與 #restart-button 點擊後切換顯示
   區塊的薄層(_onRestartButtonClick、render 內對 resultEl 的寫入)無法在
   Node(node --test)下自動化測試,人工檢視程式碼作為驗證方式(詳見狀態報告
   CONCERNS)。
   ========================================================================== */

const test = require("node:test");
const assert = require("node:assert/strict");
const { GameState, RulesEngine, UIController } = require("../checkers.js");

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

test("handleSquareClick(本機雙人模式): 吃掉對方最後一顆棋子的走法,套用後應設定 status 為 '<winner>-wins'(Requirement 5.1 反映至 UIController)", () => {
  const board = createEmptyBoard();
  // red (4,3) 吃掉 black (3,2)(black 唯一僅存棋子),落於 (2,1)
  board[4][3] = { player: "red", isKing: false };
  board[3][2] = { player: "black", isKing: false };
  const state = createState({ board, currentPlayer: "red", mode: "local-two-player" });

  const selectedState = UIController.handleSquareClick(state, { row: 4, col: 3 });
  assert.deepEqual(selectedState.selected, { row: 4, col: 3 }, "前提:棋子應可被選取");

  const movedState = UIController.handleSquareClick(selectedState, { row: 2, col: 1 });

  assert.equal(movedState.board[3][2], null, "被吃掉的 black 棋子應已移除");
  assert.equal(movedState.status, "red-wins");
});

test("handleSquareClick(本機雙人模式): 移動後使對方無任何合法走法(而非無棋子)的走法,套用後應設定 status", () => {
  const board = createEmptyBoard();
  // black 唯一一顆棋子位於 (3,7):前進方向(row 遞增)之兩個斜向目標僅
  // (4,6) 在棋盤內(另一 (4,8) 越界),以 red 棋子佔據 (4,6) 封死其唯一
  // 一般移動;其吃子跳躍後的落點 (5,5) 亦以另一顆 red 棋子佔據,封死其
  // 唯一吃子走法——black 因而無論如何皆無任何合法走法。
  board[3][7] = { player: "black", isKing: false };
  board[4][6] = { player: "red", isKing: false };
  board[5][5] = { player: "red", isKing: false };
  // red 另一顆棋子(即將移動的棋子),移動後不影響上述封鎖。
  board[6][1] = { player: "red", isKing: false };
  const state = createState({ board, currentPlayer: "red", mode: "local-two-player" });

  // 前提驗證:black 在此棋局下確實無任何合法走法。
  assert.deepEqual(RulesEngine.getLegalMoves(state, "black"), []);

  const selectedState = UIController.handleSquareClick(state, { row: 6, col: 1 });
  assert.deepEqual(selectedState.selected, { row: 6, col: 1 });

  const movedState = UIController.handleSquareClick(selectedState, { row: 5, col: 2 });

  assert.equal(movedState.status, "red-wins");
});

test("handleSquareClick: 對局結束(status !== 'in-progress')後,點擊己方棋子(原本可選取)為 no-op,狀態不變", () => {
  const board = createEmptyBoard();
  board[5][0] = { player: "red", isKing: false };
  const state = createState({ board, currentPlayer: "red", status: "red-wins" });

  const newState = UIController.handleSquareClick(state, { row: 5, col: 0 });

  assert.equal(newState, state, "對局結束後點擊應回傳原 state 參照(no-op)");
});

test("handleSquareClick: 對局結束(status !== 'in-progress')後,點擊原本合法的移動目標格為 no-op,狀態不變", () => {
  const board = createEmptyBoard();
  board[4][3] = { player: "red", isKing: false };
  const state = createState({
    board,
    currentPlayer: "red",
    selected: { row: 4, col: 3 },
    status: "black-wins",
  });

  const newState = UIController.handleSquareClick(state, { row: 3, col: 2 });

  assert.equal(newState, state, "對局結束後點擊應回傳原 state 參照(no-op)");
  assert.equal(newState.board[4][3].player, "red", "棋盤不應改變");
});

test("maybeRunAiTurn: 電腦(black)自己的走法吃掉玩家最後一顆棋子,應在該步之後立即設定 status(Requirement 5.1 於 vs-ai 模式下之對稱涵蓋)", () => {
  const board = createEmptyBoard();
  // black (3,2) 吃掉 red (4,3)(red 唯一僅存棋子),落於 (5,4);
  // 落點後無further capture,回合正常結束。
  board[3][2] = { player: "black", isKing: false };
  board[4][3] = { player: "red", isKing: false };
  const state = createState({ board, currentPlayer: "black", mode: "vs-ai" });

  const newState = UIController.maybeRunAiTurn(state);

  assert.equal(newState.board[4][3], null, "被吃掉的 red 棋子應已移除");
  assert.equal(newState.status, "black-wins");
  assert.equal(newState.currentPlayer, "red", "回合仍應交回玩家,即使對局已結束");
});

test("maybeRunAiTurn: status !== 'in-progress' 時為 no-op,即使 currentPlayer 為電腦方,也不再嘗試行動", () => {
  const board = createEmptyBoard();
  board[1][0] = { player: "black", isKing: false };
  const state = createState({
    board,
    currentPlayer: "black",
    mode: "vs-ai",
    status: "red-wins",
  });

  const newState = UIController.maybeRunAiTurn(state);

  assert.equal(newState, state, "對局已結束時應為 no-op(回傳原 state 參照)");
});

test("buildRenderModel: status 為 'red-wins'/'black-wins' 時 resultText 產生對應的明確勝方訊息", () => {
  const state = GameState.createInitialState("local-two-player");

  const redWinsModel = UIController.buildRenderModel({ ...state, status: "red-wins" });
  assert.equal(redWinsModel.resultText, "紅方獲勝!");

  const blackWinsModel = UIController.buildRenderModel({ ...state, status: "black-wins" });
  assert.equal(blackWinsModel.resultText, "黑方獲勝!");
});

test("buildRenderModel: status 為 'in-progress' 時 resultText 為空字串(避免重新開局後殘留舊訊息)", () => {
  const state = GameState.createInitialState("local-two-player");
  const model = UIController.buildRenderModel(state);

  assert.equal(model.resultText, "");
});

test("startNewGame: 重新開局後回傳的全新 GameState status 恆為 'in-progress'(供 _onRestartButtonClick 重新選擇模式後接續使用)", () => {
  const state = UIController.startNewGame("local-two-player");

  assert.equal(state.status, "in-progress");
  assert.equal(state.mode, "local-two-player");
});
