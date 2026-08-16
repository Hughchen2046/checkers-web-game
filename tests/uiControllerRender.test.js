"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { GameState, UIController } = require("../checkers.js");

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
