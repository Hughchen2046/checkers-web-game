"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const {
  ChineseCheckersGameState,
  ChineseCheckersUIController,
} = require("../chineseCheckers.js");

/**
 * 這些測試僅涵蓋 ChineseCheckersUIController 中「純資料」邏輯
 * (座標轉換、buildRenderModel、_buildHumanSeatsList),不涉及任何 DOM
 * 操作。專案未安裝 jsdom/puppeteer 等瀏覽器模擬工具(比照 checkers-game
 * 既有教訓,詳見 tests/uiControllerRender.test.js 開頭註解),因此
 * `render` 實際寫入 document 的薄層無法以 node:test 自動化驗證,僅能以
 * 人工檢視程式碼確認正確性(詳見任務狀態報告 CONCERNS)。
 */

function findCell(renderModel, coord) {
  return renderModel.cells.find(
    (c) => c.coord.x === coord.x && c.coord.y === coord.y && c.coord.z === coord.z
  );
}

test("cubeToPixel: 相鄰格產生不同且距離合理接近的像素座標(幾何未坍縮)", () => {
  const origin = ChineseCheckersUIController.cubeToPixel({ x: 0, y: 0, z: 0 });
  const neighbor = ChineseCheckersUIController.cubeToPixel({ x: 1, y: -1, z: 0 });

  assert.notEqual(origin.x, neighbor.x);
  const dist = Math.hypot(neighbor.x - origin.x, neighbor.y - origin.y);
  assert.ok(dist > 0, "相鄰格像素距離應大於 0");
  assert.ok(dist < 1000, "相鄰格像素距離應在合理範圍內(未坍縮成極端值)");
});

test("cubeToPixel: 遠處格(六邊形角)與原點的像素距離明顯大於相鄰格", () => {
  const origin = ChineseCheckersUIController.cubeToPixel({ x: 0, y: 0, z: 0 });
  const neighbor = ChineseCheckersUIController.cubeToPixel({ x: 1, y: -1, z: 0 });
  const far = ChineseCheckersUIController.cubeToPixel({ x: 4, y: -4, z: 0 });

  const neighborDist = Math.hypot(neighbor.x - origin.x, neighbor.y - origin.y);
  const farDist = Math.hypot(far.x - origin.x, far.y - origin.y);

  assert.ok(farDist > neighborDist * 2, "遠處格距離應明顯大於相鄰格距離");
});

test("cubeToPixel: 121 格棋盤全部座標轉換後彼此不重疊(不同座標得到不同像素位置)", () => {
  const { ChineseCheckersRulesEngine } = require("../chineseCheckers.js");
  const cells = ChineseCheckersRulesEngine.generateBoardCells();
  assert.equal(cells.length, 121);

  const seen = new Set();
  for (const coord of cells) {
    const px = ChineseCheckersUIController.cubeToPixel(coord);
    const key = `${px.x.toFixed(3)},${px.y.toFixed(3)}`;
    assert.ok(!seen.has(key), `座標 ${JSON.stringify(coord)} 的像素位置與其他格重疊: ${key}`);
    seen.add(key);
  }
});

test("buildRenderModel: 2 人初始局面下恰有 121 格,棋子格與空格正確標記,顏色正確", () => {
  const state = ChineseCheckersGameState.createInitialState(2, [0]);
  const model = ChineseCheckersUIController.buildRenderModel(state);

  assert.equal(model.cells.length, 121);

  // 出發星角 0 的其中一格應有棋子,顏色為玩家 0 的顏色(red)
  const cornerCells = require("../chineseCheckers.js").ChineseCheckersRulesEngine.getCornerPointCells(0);
  const occupiedCell = findCell(model, cornerCells[0]);
  assert.ok(occupiedCell, "出發星角格應存在於渲染模型中");
  assert.ok(occupiedCell.piece, "出發星角格應有棋子");
  assert.equal(occupiedCell.piece.color, "red");
  assert.equal(occupiedCell.piece.playerIndex, 0);

  // 棋盤中心 (0,0,0) 應為空格
  const centerCell = findCell(model, { x: 0, y: 0, z: 0 });
  assert.ok(centerCell);
  assert.equal(centerCell.piece, null);
});

test("buildRenderModel: 六人局面下六個星角各自的棋子顏色與 players 設定一致", () => {
  const state = ChineseCheckersGameState.createInitialState(6, [0, 1, 2, 3, 4, 5]);
  const model = ChineseCheckersUIController.buildRenderModel(state);
  const { ChineseCheckersRulesEngine } = require("../chineseCheckers.js");

  for (const player of state.players) {
    const cornerCells = ChineseCheckersRulesEngine.getCornerPointCells(player.startCorner);
    for (const coord of cornerCells) {
      const cell = findCell(model, coord);
      assert.ok(cell.piece, `星角 ${player.startCorner} 格應有棋子`);
      assert.equal(cell.piece.color, player.color);
      assert.equal(cell.piece.playerIndex, player.index);
    }
  }
});

test("buildRenderModel: state.selected 設定時,對應格被標記為 isSelected,其餘皆非", () => {
  const state = ChineseCheckersGameState.createInitialState(2, [0]);
  const { ChineseCheckersRulesEngine } = require("../chineseCheckers.js");
  const cornerCells = ChineseCheckersRulesEngine.getCornerPointCells(0);
  const selectedCoord = cornerCells[0];

  const selectedState = { ...state, selected: selectedCoord };
  const model = ChineseCheckersUIController.buildRenderModel(selectedState);

  const selectedCells = model.cells.filter((c) => c.isSelected);
  assert.equal(selectedCells.length, 1);
  assert.equal(selectedCells[0].coord.x, selectedCoord.x);
  assert.equal(selectedCells[0].coord.y, selectedCoord.y);
  assert.equal(selectedCells[0].coord.z, selectedCoord.z);
});

test("buildRenderModel: state.selected 為 null 時,沒有任何格被標記為 isSelected", () => {
  const state = ChineseCheckersGameState.createInitialState(2, [0]);
  assert.equal(state.selected, null);

  const model = ChineseCheckersUIController.buildRenderModel(state);
  const selectedCells = model.cells.filter((c) => c.isSelected);
  assert.equal(selectedCells.length, 0);
});

test("buildRenderModel: 回合指示反映 currentPlayerIndex 對應的玩家顏色", () => {
  const state = ChineseCheckersGameState.createInitialState(2, [0]);
  const model = ChineseCheckersUIController.buildRenderModel(state);

  assert.equal(typeof model.turnText, "string");
  assert.ok(model.turnText.length > 0);
  assert.equal(model.currentPlayerColor, state.players[state.currentPlayerIndex].color);
});

test("_buildHumanSeatsList: 將 UI 席位切換(以星角索引為鍵的布林值)轉換為真人星角索引陣列", () => {
  const result = ChineseCheckersUIController._buildHumanSeatsList(4, {
    0: true,
    3: false,
    1: true,
    4: false,
  });

  assert.deepEqual(result.sort(), [0, 1]);
});

test("_buildHumanSeatsList: 全部標記為 AI 時回傳空陣列", () => {
  const result = ChineseCheckersUIController._buildHumanSeatsList(2, {
    0: false,
    3: false,
  });

  assert.deepEqual(result, []);
});

test("_buildHumanSeatsList: 6 人局面下正確涵蓋六個星角", () => {
  const result = ChineseCheckersUIController._buildHumanSeatsList(6, {
    0: true,
    1: false,
    2: true,
    3: true,
    4: false,
    5: false,
  });

  assert.deepEqual(result.sort(), [0, 2, 3]);
});
