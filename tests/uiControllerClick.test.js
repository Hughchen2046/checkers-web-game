/* ==========================================================================
   UIController 測試(玩家點擊操作串接 RulesEngine)
   對應 tasks.md 任務 3.2:玩家點擊操作串接 RulesEngine
   Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 3.1, 3.2, 3.3, 3.4, 3.5, 8.2

   本檔案僅涵蓋 UIController 中「純資料」點擊處理邏輯
   (UIController.handleSquareClick),不涉及任何 DOM 操作。
   薄的 DOM 事件監聽層(_onSquareClick)無法在 node:test 下自動化驗證,
   僅能以人工檢視程式碼確認(詳見實作者狀態報告 CONCERNS)。
   ========================================================================== */

const test = require("node:test");
const assert = require("node:assert/strict");
const { GameState, RulesEngine, UIController } = require("../checkers.js");

/**
 * 建立一個 8x8 全空棋盤的輔助函式,方便建構自訂測試棋局。
 * (沿用 tests/rulesEngineCapture.test.js 的既有慣例)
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

test("handleSquareClick: 點擊輪到自己行動且擁有合法走法的己方棋子,將該棋子標示為已選取,棋盤不變(Requirement 2.1)", () => {
  const state = GameState.createInitialState("local-two-player");
  // (5,0) 為 red 一般棋子,前方 (4,1) 為空格,存在合法一般移動
  const newState = UIController.handleSquareClick(state, { row: 5, col: 0 });

  assert.deepEqual(newState.selected, { row: 5, col: 0 });
  assert.equal(newState.board, state.board, "選取棋子不應改變棋盤");
  assert.equal(newState.currentPlayer, "red");
});

test("handleSquareClick: 點擊己方棋子但該棋子目前無合法走法(強制吃子鎖定其他棋子)時,不選取該棋子,selected 維持不變", () => {
  const board = createEmptyBoard();
  // (4,3) 可吃子 -> 強制吃子生效,(4,7) 沒有吃子走法,不應出現在合法走法清單
  board[4][3] = { player: "red", isKing: false };
  board[3][2] = { player: "black", isKing: false };
  board[4][7] = { player: "red", isKing: false };
  const state = createState({ board, currentPlayer: "red", selected: null });

  const newState = UIController.handleSquareClick(state, { row: 4, col: 7 });

  assert.equal(newState.selected, null, "無合法走法的己方棋子不應被選取");
  assert.equal(newState, state, "狀態不應改變(回傳原物件)");
});

test("handleSquareClick: 點擊屬於對方的棋子,不改變 selected 與棋盤(Requirement 2.2)", () => {
  const state = GameState.createInitialState("local-two-player");
  // currentPlayer 為 red,(0,1) 為 black 棋子
  const newState = UIController.handleSquareClick(state, { row: 0, col: 1 });

  assert.equal(newState, state, "點擊對方棋子不應改變狀態");
  assert.equal(newState.selected, null);
});

test("handleSquareClick: 選取己方棋子後點擊合法目標格,透過 RulesEngine.applyMove 更新棋盤並切換回合(Requirement 2.3, 2.5)", () => {
  const state = GameState.createInitialState("local-two-player");
  const selected = UIController.handleSquareClick(state, { row: 5, col: 0 });
  assert.deepEqual(selected.selected, { row: 5, col: 0 });

  const newState = UIController.handleSquareClick(selected, { row: 4, col: 1 });

  const expectedMove = {
    from: { row: 5, col: 0 },
    to: { row: 4, col: 1 },
    captures: [],
  };
  const expectedState = RulesEngine.applyMove(selected, expectedMove);

  assert.deepEqual(newState.board, expectedState.board);
  assert.equal(newState.currentPlayer, expectedState.currentPlayer);
  assert.equal(newState.currentPlayer, "black", "一般移動後回合應交給對方");
  assert.equal(newState.board[5][0], null);
  assert.deepEqual(newState.board[4][1], { player: "red", isKing: false });
});

test("handleSquareClick: 選取己方棋子後點擊不合法的目標格,棋盤與 selected 皆不變(Requirement 2.4, 8.2)", () => {
  const state = GameState.createInitialState("local-two-player");
  const selected = UIController.handleSquareClick(state, { row: 5, col: 0 });

  // (2,1) 對 (5,0) 而言並非鄰接的合法移動目標
  const newState = UIController.handleSquareClick(selected, { row: 2, col: 1 });

  assert.equal(newState, selected, "不合法目標格點擊不應改變狀態");
  assert.deepEqual(newState.selected, { row: 5, col: 0 });
});

test("handleSquareClick: 連續吃子(forcedContinuation)情境下,不需重新點擊被鎖定的棋子,可直接點擊下一個合法吃子目標完成連續吃子,回合全程不切換(Requirement 3.3, 3.5)", () => {
  const board = createEmptyBoard();
  // 紅方棋子在 (6,5),吃掉 (5,4) 落到 (4,3);(4,3) 再吃掉 (3,2) 落到 (2,1)
  board[6][5] = { player: "red", isKing: false };
  board[5][4] = { player: "black", isKing: false };
  board[3][2] = { player: "black", isKing: false };
  const state = createState({ board, currentPlayer: "red" });

  // 第一步:選取 (6,5)
  const step1 = UIController.handleSquareClick(state, { row: 6, col: 5 });
  assert.deepEqual(step1.selected, { row: 6, col: 5 });

  // 第二步:點擊 (4,3) 完成第一次吃子,產生 forcedContinuation。
  // 此時 selected 必須自動指向被鎖定的棋子新位置 (4,3),讓玩家不需
  // 再次點擊該棋子即可直接進行下一次吃子(Requirement 3.3 自然連續吃子流程)。
  const step2 = UIController.handleSquareClick(step1, { row: 4, col: 3 });
  assert.deepEqual(step2.forcedContinuation, { row: 4, col: 3 });
  assert.deepEqual(
    step2.selected,
    { row: 4, col: 3 },
    "連續吃子鎖定中,selected 應自動指向被鎖定的棋子新位置,不需玩家重新點擊該棋子"
  );
  assert.equal(step2.currentPlayer, "red", "連續吃子情境下回合不應切換");
  assert.equal(step2.board[5][4], null);

  // 第三步:直接點擊下一個合法吃子目標 (2,1)(不重新點擊被鎖定的棋子),
  // 完成連續吃子。
  const step3 = UIController.handleSquareClick(step2, { row: 2, col: 1 });
  assert.equal(step3.forcedContinuation, null, "連續吃子結束後應清空 forcedContinuation");
  assert.equal(step3.selected, null, "連續吃子全部結束(回合切換)後 selected 應清空");
  assert.equal(step3.currentPlayer, "black", "連續吃子全部結束後才切換回合");
  assert.equal(step3.board[3][2], null, "第二次吃子的被跳過棋子應被移除");
  assert.deepEqual(step3.board[2][1], { player: "red", isKing: false });
});

test("handleSquareClick: 一般走法(非吃子,回合結束)套用後,selected 應清空為 null,避免殘留在已離開的舊格子上(Requirement 8.2)", () => {
  const state = GameState.createInitialState("local-two-player");
  const selected = UIController.handleSquareClick(state, { row: 5, col: 0 });
  assert.deepEqual(selected.selected, { row: 5, col: 0 });

  const newState = UIController.handleSquareClick(selected, { row: 4, col: 1 });

  assert.equal(newState.currentPlayer, "black", "一般移動後回合應交給對方");
  assert.equal(
    newState.selected,
    null,
    "移動完成且回合已切換,selected 不應殘留在原本(現已離開)的棋子位置"
  );
});

test("handleSquareClick: 點擊非棋盤範圍內的座標不會拋出例外,也不改變狀態", () => {
  const state = GameState.createInitialState("local-two-player");

  assert.doesNotThrow(() => {
    const newState = UIController.handleSquareClick(state, { row: -1, col: 0 });
    assert.equal(newState, state);
  });

  assert.doesNotThrow(() => {
    const newState = UIController.handleSquareClick(state, { row: 8, col: 8 });
    assert.equal(newState, state);
  });

  assert.doesNotThrow(() => {
    const newState = UIController.handleSquareClick(state, null);
    assert.equal(newState, state);
  });
});

test("handleSquareClick: 點擊空格且尚未選取任何棋子時,不改變狀態", () => {
  const state = GameState.createInitialState("local-two-player");
  // (3,0) 為深色格但無棋子(row 3-4 保持淨空)
  const newState = UIController.handleSquareClick(state, { row: 3, col: 0 });

  assert.equal(newState, state);
  assert.equal(newState.selected, null);
});
