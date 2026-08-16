/* ==========================================================================
   UIController 測試(電腦回合整合)
   對應 tasks.md 任務 4.2:電腦回合整合
   Requirements: 7.1, 7.3, 7.4, 5.2

   涵蓋範圍:僅測試 `UIController.maybeRunAiTurn(state)` 這個 DOM 無關的純
   函式——在「對電腦 AI」模式下偵測到輪到電腦操作方時,自動呼叫
   AIEngine.selectMove + RulesEngine.applyMove 直到電腦整個回合結束(含連續
   吃子的多層自動延續),或電腦無合法走法時判定玩家獲勝。
   互動鎖定旗標與實際 DOM 重新渲染(`render` 內對此函式的呼叫、
   `_onSquareClick` 對鎖定旗標的檢查)無法在 Node(node --test)下自動化
   測試,人工檢視程式碼作為驗證方式(詳見狀態報告 CONCERNS)。

   AI 操作方慣例(本任務指定,供任務 5.1 沿用):
   「對電腦 AI」模式下,玩家固定操作 red(與 GameState 既有「red 先手」慣例
   一致,玩家永遠是率先行動的一方),電腦固定操作 black。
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
  mode = "vs-ai",
  selected = null,
  forcedContinuation = null,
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

test("maybeRunAiTurn: 對電腦 AI 模式下輪到電腦(black)時,自動套用一個合法走法,回合交回玩家(red)", () => {
  const board = createEmptyBoard();
  // black 棋子在 (1,0),四周空曠 -> 必有一般移動可走(前進方向 row 遞增)
  board[1][0] = { player: "black", isKing: false };
  // 任務 5.2:maybeRunAiTurn 現會在電腦每步之後檢查 RulesEngine.isGameOver,
  // 若 red 陣營棋子數為 0 則視為對局已結束。保留一顆 red 棋子存在(棋盤上
  // 與此步走法無關的位置),確保此測試驗證的是單純的「電腦走一般移動、
  // 回合交回玩家」流程,而非提前觸發「無棋子」勝負判定。
  board[7][0] = { player: "red", isKing: false };
  const state = createState({ board, currentPlayer: "black" });

  const newState = UIController.maybeRunAiTurn(state);

  assert.notEqual(newState, state, "應回傳新的 state 物件");
  // 棋盤應已改變(棋子已移動)
  assert.notDeepEqual(newState.board, state.board);
  // 電腦的整個回合結束後(無連續吃子情境),控制權應交回玩家(red)
  assert.equal(newState.currentPlayer, "red");
  assert.equal(newState.status, "in-progress");
});

test("maybeRunAiTurn: 電腦(black)一輪多次強制連續吃子時,函式應自動迴圈完成整條吃子鏈,一次呼叫內控制權即交回玩家", () => {
  const board = createEmptyBoard();
  // black 棋子在 (0,1),沿前進方向(row 遞增)可連續吃掉 (1,2) 與 (3,4) 兩顆 red 棋子:
  // (0,1) 吃 (1,2) 落於 (2,3);(2,3) 再吃 (3,4) 落於 (4,5)。
  board[0][1] = { player: "black", isKing: false };
  board[1][2] = { player: "red", isKing: false };
  board[3][4] = { player: "red", isKing: false };
  // 確保 red 陣營尚有其他棋子存在,避免「無棋子」的勝負判定提前介入,
  // 純粹驗證連續吃子的自動延續邏輯。
  board[7][0] = { player: "red", isKing: false };
  const state = createState({ board, currentPlayer: "black" });

  const newState = UIController.maybeRunAiTurn(state);

  // 兩顆被吃掉的 red 棋子應已從棋盤上移除
  assert.equal(newState.board[1][2], null);
  assert.equal(newState.board[3][4], null);
  // 黑方棋子應已完成整條連續吃子鏈,落於 (4,5)
  assert.ok(newState.board[4][5]);
  assert.equal(newState.board[4][5].player, "black");
  // (0,1)、(2,3) 皆應已淨空(棋子已移走,非中繼落點)
  assert.equal(newState.board[0][1], null);
  assert.equal(newState.board[2][3], null);
  // 連續吃子鏈結束後,forcedContinuation 應清空,控制權交回玩家(red)
  assert.equal(newState.forcedContinuation, null);
  assert.equal(newState.currentPlayer, "red");
});

test("maybeRunAiTurn: 輪到玩家(red)時為no-op,原封不動回傳原 state 參照,電腦不得在玩家回合行動", () => {
  const state = GameState.createInitialState("vs-ai");
  // 標準初始佈局下 currentPlayer 恆為 red(玩家)

  const newState = UIController.maybeRunAiTurn(state);

  assert.equal(newState, state, "非電腦回合時應回傳原 state 參照(no-op)");
});

test("maybeRunAiTurn: 本機雙人模式(mode !== 'vs-ai')下,即使 currentPlayer 為 black,也不得執行電腦走法", () => {
  const board = createEmptyBoard();
  board[1][0] = { player: "black", isKing: false };
  const state = createState({ board, currentPlayer: "black", mode: "local-two-player" });

  const newState = UIController.maybeRunAiTurn(state);

  assert.equal(newState, state, "本機雙人模式下應無條件 no-op");
});

test("maybeRunAiTurn: 電腦(black)無任何合法走法時,判定玩家(red)獲勝,設定 status 為 'red-wins',不拋出例外也不迴圈", () => {
  const board = createEmptyBoard();
  // black 一般棋子位於棋盤最遠列(row 7),其前進方向(row 遞增)之兩個斜向
  // 目標格 (8,-1)/(8,1) 皆超出棋盤範圍,故無任何一般移動;棋盤上無其他
  // black 棋子亦無可吃子目標,合法走法集合為空。
  board[7][0] = { player: "black", isKing: false };
  // 保留一顆 red 棋子存在,確保此處觸發的是「無合法走法」條件而非「無棋子」條件。
  board[0][1] = { player: "red", isKing: false };
  const state = createState({ board, currentPlayer: "black" });

  // 前提驗證:確認此棋局下 black 確實無任何合法走法(RulesEngine 視角亦如此)。
  assert.deepEqual(RulesEngine.getLegalMoves(state, "black"), []);

  const newState = UIController.maybeRunAiTurn(state);

  assert.equal(newState.status, "red-wins");
});

test("maybeRunAiTurn: 不修改傳入的 state 物件(immutability)", () => {
  const board = createEmptyBoard();
  board[1][0] = { player: "black", isKing: false };
  const state = createState({ board, currentPlayer: "black" });
  const originalBoardSnapshot = state.board.map((row) => row.slice());
  const originalStateSnapshot = { ...state };

  UIController.maybeRunAiTurn(state);

  assert.deepEqual(state.board, originalBoardSnapshot, "原始 board 不應被修改");
  assert.deepEqual({ ...state }, originalStateSnapshot, "原始 state 淺層欄位不應被修改");
});
