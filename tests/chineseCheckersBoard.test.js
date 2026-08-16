/* ==========================================================================
   tests/chineseCheckersBoard.test.js
   任務 1.1 / 1.2 / 2.1 / 2.2 之 TDD 測試(RED -> GREEN)。
   涵蓋:
     - chineseCheckers.js 骨架與 module.exports(任務 1.1)
     - ChineseCheckersRulesEngine.generateBoardCells() 產生 121 格星形棋盤
       (中央六邊形 61 格 + 六個星角三角形各 10 格)之正確性與旋轉對稱性
       (任務 2.1)
     - ChineseCheckersGameState.createInitialState(playerCount, humanSeats)
       依人數建立正確的初始佈局(任務 2.2)
   本檔案不觸碰、不匯入 checkers.js/app.js 或其測試,不影響既有 94 個測試。
   ========================================================================== */

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  ChineseCheckersGameState,
  ChineseCheckersRulesEngine,
  ChineseCheckersAIEngine,
  ChineseCheckersUIController,
  ChineseCheckersApp,
} = require("../chineseCheckers.js");

function cellKey(coord) {
  return `${coord.x},${coord.y},${coord.z}`;
}

// 六角格旋轉 60 度(其中一個方向,依任務說明):(x,y,z) -> (-y,-z,-x)
function rotate60(coord) {
  return { x: -coord.y, y: -coord.z, z: -coord.x };
}

test("任務 1.1: chineseCheckers.js 匯出五個命名空間物件", () => {
  assert.equal(typeof ChineseCheckersGameState, "object");
  assert.equal(typeof ChineseCheckersRulesEngine, "object");
  assert.equal(typeof ChineseCheckersAIEngine, "object");
  assert.equal(typeof ChineseCheckersUIController, "object");
  assert.equal(typeof ChineseCheckersApp, "object");
});

test("generateBoardCells(): 回傳恰好 121 個座標", () => {
  const cells = ChineseCheckersRulesEngine.generateBoardCells();
  assert.equal(cells.length, 121);
});

test("generateBoardCells(): 每個座標皆滿足 x + y + z === 0", () => {
  const cells = ChineseCheckersRulesEngine.generateBoardCells();
  for (const c of cells) {
    assert.equal(c.x + c.y + c.z, 0, `座標 ${JSON.stringify(c)} 不滿足 x+y+z=0`);
  }
});

test("generateBoardCells(): 無重複座標(以序列化字串去重後仍為 121 個)", () => {
  const cells = ChineseCheckersRulesEngine.generateBoardCells();
  const keys = new Set(cells.map(cellKey));
  assert.equal(keys.size, 121);
});

test("generateBoardCells(): 恰有 61 個座標滿足 max(|x|,|y|,|z|) <= 4(中央六邊形)", () => {
  const cells = ChineseCheckersRulesEngine.generateBoardCells();
  const hexCells = cells.filter(
    (c) => Math.max(Math.abs(c.x), Math.abs(c.y), Math.abs(c.z)) <= 4
  );
  assert.equal(hexCells.length, 61);
});

test("generateBoardCells(): 剩餘 60 格形成恰好 6 組各 10 格的星角(以 DIRECTIONS 分類)", () => {
  assert.equal(ChineseCheckersRulesEngine.DIRECTIONS.length, 6);

  const cells = ChineseCheckersRulesEngine.generateBoardCells();
  const pointCells = cells.filter(
    (c) => Math.max(Math.abs(c.x), Math.abs(c.y), Math.abs(c.z)) > 4
  );
  assert.equal(pointCells.length, 60);

  const allPointKeysFromClassification = new Set();
  for (let i = 0; i < 6; i++) {
    const cornerCells = ChineseCheckersRulesEngine.getCornerPointCells(i);
    assert.equal(cornerCells.length, 10, `corner ${i} 應恰有 10 格`);
    for (const c of cornerCells) {
      assert.equal(c.x + c.y + c.z, 0);
      assert.ok(
        Math.max(Math.abs(c.x), Math.abs(c.y), Math.abs(c.z)) > 4,
        `corner ${i} 的格子應在中央六邊形之外`
      );
      allPointKeysFromClassification.add(cellKey(c));
    }
  }

  // 六組各 10 格,彼此不重疊(去重後仍為 60)
  assert.equal(allPointKeysFromClassification.size, 60);

  // 分類結果(六組 corner 格的聯集)應與 generateBoardCells() 之星角格完全一致
  const pointKeysFromGenerate = new Set(pointCells.map(cellKey));
  assert.deepEqual(
    [...allPointKeysFromClassification].sort(),
    [...pointKeysFromGenerate].sort()
  );
});

test("generateBoardCells(): 棋盤具有六角旋轉對稱性((x,y,z)->(-y,-z,-x) 六次映射回自身)", () => {
  const cells = ChineseCheckersRulesEngine.generateBoardCells();
  const originalKeys = new Set(cells.map(cellKey));

  // 旋轉一次應映射到同一個集合(bijection onto itself)
  const rotatedOnce = cells.map(rotate60);
  const rotatedOnceKeys = new Set(rotatedOnce.map(cellKey));
  assert.equal(rotatedOnceKeys.size, 121);
  assert.deepEqual([...rotatedOnceKeys].sort(), [...originalKeys].sort());

  // 旋轉六次應回到原始座標(每個座標皆然)
  for (const c of cells) {
    let rotated = c;
    for (let i = 0; i < 6; i++) {
      rotated = rotate60(rotated);
    }
    assert.equal(rotated.x, c.x);
    assert.equal(rotated.y, c.y);
    assert.equal(rotated.z, c.z);
  }
});

test("DIRECTIONS: 六個單位方向向量皆滿足 x+y+z===0 且彼此相異", () => {
  const dirs = ChineseCheckersRulesEngine.DIRECTIONS;
  assert.equal(dirs.length, 6);
  const keys = new Set(dirs.map(cellKey));
  assert.equal(keys.size, 6);
  for (const d of dirs) {
    assert.equal(d.x + d.y + d.z, 0);
    assert.equal(Math.max(Math.abs(d.x), Math.abs(d.y), Math.abs(d.z)), 1);
  }
});

// ---------------------------------------------------------------------------
// createInitialState(playerCount, humanSeats) — 任務 2.2
// ---------------------------------------------------------------------------

function countPieces(state) {
  let count = 0;
  for (const cell of state.cells.values()) {
    if (cell !== null) count++;
  }
  return count;
}

test("createInitialState(2, [0]): 恰好 2 名active玩家,各 10 顆棋子,對角星角配置", () => {
  const state = ChineseCheckersGameState.createInitialState(2, [0]);

  assert.equal(state.players.length, 2);
  assert.equal(state.currentPlayerIndex, 0);
  assert.equal(state.selected, null);
  assert.equal(state.continuingPiece, null);
  assert.equal(state.status, "in-progress");
  assert.equal(state.cells.size, 121);

  const startCorners = state.players.map((p) => p.startCorner).sort();
  assert.deepEqual(startCorners, [0, 3]);

  for (const p of state.players) {
    assert.equal(p.targetCorner, (p.startCorner + 3) % 6);
  }

  assert.equal(countPieces(state), 20);

  // 各方棋子僅落於自己出發星角的 10 格內
  for (const p of state.players) {
    const cornerCells = ChineseCheckersRulesEngine.getCornerPointCells(p.startCorner);
    const cornerKeys = new Set(cornerCells.map(cellKey));
    let piecesForPlayer = 0;
    for (const [key, cell] of state.cells.entries()) {
      if (cell !== null && cell.playerIndex === p.index) {
        assert.ok(cornerKeys.has(key), `玩家 ${p.index} 的棋子 ${key} 不在其出發星角內`);
        piecesForPlayer++;
      }
    }
    assert.equal(piecesForPlayer, 10);
  }

  // 其餘 101 格應為空
  let emptyCount = 0;
  for (const cell of state.cells.values()) {
    if (cell === null) emptyCount++;
  }
  assert.equal(emptyCount, 101);
});

test("createInitialState(4, [0, 1]): 恰好 4 名active玩家,共 40 顆棋子,使用兩組對角星角", () => {
  const state = ChineseCheckersGameState.createInitialState(4, [0, 1]);

  assert.equal(state.players.length, 4);
  assert.equal(countPieces(state), 40);

  const startCorners = state.players.map((p) => p.startCorner).sort((a, b) => a - b);
  assert.deepEqual(startCorners, [0, 1, 3, 4]);

  for (const p of state.players) {
    assert.equal(p.targetCorner, (p.startCorner + 3) % 6);
  }
});

test("createInitialState(6, [0,1,2]): 恰好 6 名active玩家,共 60 顆棋子,六個星角全數使用", () => {
  const state = ChineseCheckersGameState.createInitialState(6, [0, 1, 2]);

  assert.equal(state.players.length, 6);
  assert.equal(countPieces(state), 60);

  const startCorners = state.players.map((p) => p.startCorner).sort((a, b) => a - b);
  assert.deepEqual(startCorners, [0, 1, 2, 3, 4, 5]);
});

test("createInitialState: humanSeats 指定的席位 isAI 為 false,其餘為 true", () => {
  const state2 = ChineseCheckersGameState.createInitialState(2, [0]);
  for (const p of state2.players) {
    assert.equal(p.isAI, !(p.startCorner === 0));
  }

  const state4 = ChineseCheckersGameState.createInitialState(4, [0, 1]);
  for (const p of state4.players) {
    const expectedHuman = p.startCorner === 0 || p.startCorner === 1;
    assert.equal(p.isAI, !expectedHuman);
  }

  const state6 = ChineseCheckersGameState.createInitialState(6, [0, 1, 2]);
  for (const p of state6.players) {
    const expectedHuman = [0, 1, 2].includes(p.startCorner);
    assert.equal(p.isAI, !expectedHuman);
  }
});

test("createInitialState: 每個設定下 active 玩家的顏色皆互不相同", () => {
  for (const [playerCount, humanSeats] of [
    [2, [0]],
    [4, [0, 1]],
    [6, [0, 1, 2]],
  ]) {
    const state = ChineseCheckersGameState.createInitialState(playerCount, humanSeats);
    const colors = state.players.map((p) => p.color);
    const uniqueColors = new Set(colors);
    assert.equal(uniqueColors.size, colors.length, `playerCount=${playerCount} 顏色應皆不重複`);
  }
});

test("createInitialState: targetCorner 恆為 startCorner 正對面((startCorner+3)%6)", () => {
  for (const [playerCount, humanSeats] of [
    [2, [0]],
    [4, [0, 1]],
    [6, [0, 1, 2]],
  ]) {
    const state = ChineseCheckersGameState.createInitialState(playerCount, humanSeats);
    for (const p of state.players) {
      assert.equal(p.targetCorner, (p.startCorner + 3) % 6);
      assert.notEqual(p.targetCorner, p.startCorner);
    }
  }
});
