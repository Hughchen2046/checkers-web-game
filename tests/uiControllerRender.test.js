"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { GameState, RulesEngine, UIController } = require("../checkers.js");

/**
 * 這些測試僅涵蓋 UIController 中「純資料」渲染邏輯
 * (UIController.buildRenderModel),不涉及任何 DOM 操作。
 * 專案未安裝 jsdom/puppeteer 等瀏覽器模擬工具,因此實際寫入
 * document 的薄層(UIController.render / _renderBoardToDom 等)
 * 無法以 node:test 自動化驗證,僅能以人工檢視程式碼確認
 * (詳見實作者狀態報告 CONCERNS)。
 */

function findSquareModel(renderModel, row, col) {
  return renderModel.squares.find((sq) => sq.row === row && sq.col === col);
}

/**
 * 建立一個 8x8 全空棋盤(任務 8.1 測試專用),供需要手動擺放少量棋子、
 * 精準控制吃子情境的測試案例使用,避免標準初始佈局干擾。
 * @returns {(object|null)[][]}
 */
function buildEmptyBoard() {
  const board = [];
  for (let row = 0; row < 8; row++) {
    board.push(new Array(8).fill(null));
  }
  return board;
}

/**
 * 回傳 model.squares 中所有 isLegalTarget 為 true 的座標(供斷言用,
 * 排序後便於與期望值比較,不受 squares 陣列原本的列優先順序影響)。
 * @param {object} model buildRenderModel 回傳值
 * @returns {{row:number, col:number}[]}
 */
function legalTargetCoords(model) {
  return model.squares
    .filter((sq) => sq.isLegalTarget)
    .map((sq) => ({ row: sq.row, col: sq.col }))
    .sort((a, b) => a.row - b.row || a.col - b.col);
}

test("buildRenderModel: 64 個格子依 (row+col)%2 慣例正確分類深色/淺色格", () => {
  const state = GameState.createInitialState("local-two-player");
  const model = UIController.buildRenderModel(state);

  assert.equal(model.squares.length, 64);

  for (const sq of model.squares) {
    const expectedDark = (sq.row + sq.col) % 2 === 1;
    assert.equal(
      sq.isDark,
      expectedDark,
      `square (${sq.row},${sq.col}) isDark 應為 ${expectedDark}`
    );
  }
});

test("buildRenderModel: 有紅方棋子、黑方棋子、無棋子的格子在輸出資料中被正確區分", () => {
  const state = GameState.createInitialState("local-two-player");
  const model = UIController.buildRenderModel(state);

  // 標準初始佈局:row 5-7 深色格為 red 一般棋子
  const redSquare = findSquareModel(model, 5, 0);
  assert.ok(redSquare.piece);
  assert.equal(redSquare.piece.player, "red");
  assert.equal(redSquare.piece.isKing, false);

  // row 0-2 深色格為 black 一般棋子
  const blackSquare = findSquareModel(model, 0, 1);
  assert.ok(blackSquare.piece);
  assert.equal(blackSquare.piece.player, "black");
  assert.equal(blackSquare.piece.isKing, false);

  // row 3-4 一律無棋子
  const emptySquare = findSquareModel(model, 3, 0);
  assert.equal(emptySquare.piece, null);
});

test("buildRenderModel: 國王棋子與同色一般棋子在輸出資料中有明確區隔標示", () => {
  const state = GameState.createInitialState("local-two-player");
  // 手動將一顆 red 一般棋子升變為國王,模擬國王狀態
  state.board[5][0] = { player: "red", isKing: true };

  const model = UIController.buildRenderModel(state);

  const kingSquare = findSquareModel(model, 5, 0);
  const normalRedSquare = findSquareModel(model, 5, 2);

  assert.equal(kingSquare.piece.isKing, true);
  assert.equal(normalRedSquare.piece.isKing, false);
  assert.notEqual(kingSquare.piece.isKing, normalRedSquare.piece.isKing);
});

test("buildRenderModel: state.selected 對應的格子被標記為選取,其餘格子不是", () => {
  const state = GameState.createInitialState("local-two-player");
  state.selected = { row: 5, col: 0 };

  const model = UIController.buildRenderModel(state);

  const selectedSquare = findSquareModel(model, 5, 0);
  assert.equal(selectedSquare.isSelected, true);

  const otherSquares = model.squares.filter(
    (sq) => !(sq.row === 5 && sq.col === 0)
  );
  for (const sq of otherSquares) {
    assert.equal(sq.isSelected, false);
  }
});

test("buildRenderModel: state.selected 為 null 時,沒有任何格子被標記為選取", () => {
  const state = GameState.createInitialState("local-two-player");
  state.selected = null;

  const model = UIController.buildRenderModel(state);

  for (const sq of model.squares) {
    assert.equal(sq.isSelected, false);
  }
});

test("buildRenderModel: 回合指示文字依 currentPlayer 為 red / black 正確區分", () => {
  const redTurnState = GameState.createInitialState("local-two-player");
  redTurnState.currentPlayer = "red";
  const redModel = UIController.buildRenderModel(redTurnState);

  const blackTurnState = GameState.createInitialState("local-two-player");
  blackTurnState.currentPlayer = "black";
  const blackModel = UIController.buildRenderModel(blackTurnState);

  assert.notEqual(redModel.turnText, blackModel.turnText);
  assert.match(redModel.turnText, /紅/);
  assert.match(blackModel.turnText, /黑/);
});

/* --------------------------------------------------------------------------
   任務 8.1:合法移動目標提示(Requirement 10.1-10.4)
   -------------------------------------------------------------------------- */

test("buildRenderModel: 選取有兩個合法移動目標的棋子時,恰好標記該兩格為 legal-target,其餘皆非", () => {
  const state = GameState.createInitialState("local-two-player");
  // 標準初始佈局下,red 於 (5,2) 前方 (row 4) 完全淨空,兩個斜向皆合法。
  state.selected = { row: 5, col: 2 };

  const model = UIController.buildRenderModel(state);

  assert.deepEqual(legalTargetCoords(model), [
    { row: 4, col: 1 },
    { row: 4, col: 3 },
  ]);

  // 選取棋子本身所在格不得被標記為合法移動目標(棋子不能移動到自己的格子)。
  const selectedSquare = findSquareModel(model, 5, 2);
  assert.equal(selectedSquare.isLegalTarget, false);
  assert.equal(selectedSquare.isSelected, true);
});

test("buildRenderModel: 選取的棋子有強制吃子走法時,合法移動目標為吃子落點而非一般移動格", () => {
  const state = GameState.createInitialState("local-two-player");
  state.board = buildEmptyBoard();
  // red (4,4) 可吃掉 black (3,3) 落於 (2,2);(3,5) 為空格,若無強制吃子規則
  // 本應也是合法的一般移動目標,但因棋盤上存在吃子走法,getLegalMoves 應
  // 僅回傳吃子走法,一般移動的 (3,5) 不得出現在合法移動目標中。
  state.board[4][4] = { player: "red", isKing: false };
  state.board[3][3] = { player: "black", isKing: false };
  state.currentPlayer = "red";
  state.selected = { row: 4, col: 4 };

  const model = UIController.buildRenderModel(state);

  assert.deepEqual(legalTargetCoords(model), [{ row: 2, col: 2 }]);

  const selectedSquare = findSquareModel(model, 4, 4);
  assert.equal(selectedSquare.isLegalTarget, false);
});

test("buildRenderModel: state.selected 為 null 時,沒有任何格子被標記為 legal-target", () => {
  const state = GameState.createInitialState("local-two-player");
  state.selected = null;

  const model = UIController.buildRenderModel(state);

  assert.deepEqual(legalTargetCoords(model), []);
});

test("buildRenderModel: 連續吃子後 selected 移至 forcedContinuation 位置時,合法移動目標反映新狀態而非套用走法前的舊資料", () => {
  const state = GameState.createInitialState("local-two-player");
  state.board = buildEmptyBoard();
  // red (4,4) 吃掉 black (3,3) 落於 (2,2);落於 (2,2) 後仍可繼續吃掉
  // black (1,1) 落於 (0,0),形成連續吃子(forcedContinuation)情境。
  state.board[4][4] = { player: "red", isKing: false };
  state.board[3][3] = { player: "black", isKing: false };
  state.board[1][1] = { player: "black", isKing: false };
  state.currentPlayer = "red";

  const move = { from: { row: 4, col: 4 }, to: { row: 2, col: 2 }, captures: [{ row: 3, col: 3 }] };
  const movedState = RulesEngine.applyMove(state, move);

  // 驗證此測試情境確實觸發了 forcedContinuation(否則後續斷言無意義)。
  assert.deepEqual(movedState.forcedContinuation, { row: 2, col: 2 });
  assert.equal(movedState.currentPlayer, "red");

  // 比照 UIController._applyMoveAndUpdateStatus 維護 selected 的既有慣例:
  // 連續吃子中 selected 指向 forcedContinuation 鎖定棋子的新位置。
  const renderState = { ...movedState, selected: { ...movedState.forcedContinuation } };

  const model = UIController.buildRenderModel(renderState);

  assert.deepEqual(legalTargetCoords(model), [{ row: 0, col: 0 }]);

  // 套用走法前 (4,4) 的資料不應殘留:該格已無棋子,亦不應被標記。
  const staleFromSquare = findSquareModel(model, 4, 4);
  assert.equal(staleFromSquare.isLegalTarget, false);
  assert.equal(staleFromSquare.piece, null);

  const selectedSquare = findSquareModel(model, 2, 2);
  assert.equal(selectedSquare.isSelected, true);
  assert.equal(selectedSquare.isLegalTarget, false);
});
