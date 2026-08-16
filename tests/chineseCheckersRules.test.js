/* ==========================================================================
   tests/chineseCheckersRules.test.js
   任務 3.1 / 3.2 / 3.3 之 TDD 測試(RED -> GREEN)。
   涵蓋:
     - getLegalMoves 單步移動(任務 3.1)
     - getLegalMoves/applyMove 跳吃與連續跳吃、continuingPiece、
       endTurnWithoutFurtherJump(任務 3.2)
     - isGameOver/getWinner 勝負判定(任務 3.3)
   本檔案不觸碰 checkers.js/app.js 或其測試,不影響既有 108 個測試。
   ========================================================================== */

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  ChineseCheckersGameState,
  ChineseCheckersRulesEngine,
} = require("../chineseCheckers.js");

const cellKey = ChineseCheckersGameState.cellKey;

/**
 * 建立一個「空棋盤」的最小可用狀態(121 格皆為 null),供測試自行擺放棋子,
 * 避免依賴 createInitialState 的固定初始佈局來構造特定測試棋局。
 * players 結構沿用 createInitialState(2, [0]) 的兩人局(0 對 3),
 * 以簡化多數測試;個別測試如需 4/6 人局會另行建立。
 */
function emptyState(playerCount = 2, humanSeats = [0]) {
  const state = ChineseCheckersGameState.createInitialState(playerCount, humanSeats);
  const cells = new Map();
  for (const key of state.cells.keys()) {
    cells.set(key, null);
  }
  return { ...state, cells };
}

function place(state, coord, playerIndex) {
  state.cells.set(cellKey(coord), { playerIndex });
}

function findMove(moves, to) {
  const key = cellKey(to);
  return moves.find((m) => cellKey(m.to) === key);
}

// ---------------------------------------------------------------------------
// 3.1 單步移動
// ---------------------------------------------------------------------------

test("getLegalMoves: 棋子周圍多個空鄰格皆回傳為非跳吃的單步移動", () => {
  const state = emptyState();
  const from = { x: 0, y: 0, z: 0 };
  place(state, from, 0);

  const moves = ChineseCheckersRulesEngine.getLegalMoves(state, 0);

  assert.equal(moves.length, 6, "中心格 6 個方向皆為空,應有 6 個合法單步移動");
  for (const dir of ChineseCheckersRulesEngine.DIRECTIONS) {
    const to = { x: from.x + dir.x, y: from.y + dir.y, z: from.z + dir.z };
    const move = findMove(moves, to);
    assert.ok(move, `缺少往 ${JSON.stringify(dir)} 方向的單步移動`);
    assert.equal(move.isJump, false);
    assert.deepEqual(move.from, from);
  }
});

test("getLegalMoves: 只回傳屬於指定 playerIndex 的棋子之走法", () => {
  const state = emptyState();
  place(state, { x: 0, y: 0, z: 0 }, 0);
  place(state, { x: 2, y: -2, z: 0 }, 3);

  const movesForPlayer0 = ChineseCheckersRulesEngine.getLegalMoves(state, 0);
  for (const m of movesForPlayer0) {
    assert.deepEqual(m.from, { x: 0, y: 0, z: 0 });
  }
});

// ---------------------------------------------------------------------------
// 3.2 跳吃與連續跳吃
// ---------------------------------------------------------------------------

test("getLegalMoves: 相鄰格被己方或對方棋子佔據且落點為空 -> 產生跳吃走法", () => {
  const dir = ChineseCheckersRulesEngine.DIRECTIONS[0];
  const from = { x: 0, y: 0, z: 0 };
  const mid = { x: dir.x, y: dir.y, z: dir.z };
  const landing = { x: dir.x * 2, y: dir.y * 2, z: dir.z * 2 };

  // 被跳過棋子屬於己方(playerIndex 0)的情況
  const stateOwn = emptyState();
  place(stateOwn, from, 0);
  place(stateOwn, mid, 0);
  const movesOwn = ChineseCheckersRulesEngine.getLegalMoves(stateOwn, 0);
  const jumpOwn = movesOwn.find((m) => m.isJump && cellKey(m.to) === cellKey(landing));
  assert.ok(jumpOwn, "被跳過棋子為己方時仍應允許跳吃");

  // 被跳過棋子屬於對方(playerIndex 3)的情況
  const stateOpp = emptyState();
  place(stateOpp, from, 0);
  place(stateOpp, mid, 3);
  const movesOpp = ChineseCheckersRulesEngine.getLegalMoves(stateOpp, 0);
  const jumpOpp = movesOpp.find((m) => m.isJump && cellKey(m.to) === cellKey(landing));
  assert.ok(jumpOpp, "被跳過棋子為對方時仍應允許跳吃");
});

test("getLegalMoves: 跳吃落點超出棋盤或落點已被佔據時應排除該跳吃", () => {
  const dir = ChineseCheckersRulesEngine.DIRECTIONS[0];

  // 情況一:落點已被佔據
  const stateBlocked = emptyState();
  const from = { x: 0, y: 0, z: 0 };
  const mid = { x: dir.x, y: dir.y, z: dir.z };
  const landing = { x: dir.x * 2, y: dir.y * 2, z: dir.z * 2 };
  place(stateBlocked, from, 0);
  place(stateBlocked, mid, 3);
  place(stateBlocked, landing, 3);
  const movesBlocked = ChineseCheckersRulesEngine.getLegalMoves(stateBlocked, 0);
  assert.ok(
    !movesBlocked.some((m) => m.isJump && cellKey(m.to) === cellKey(landing)),
    "落點已被佔據時不應允許跳吃"
  );

  // 情況二:落點超出棋盤邊緣(從六邊形角外星角頂端往外跳)
  const stateOffBoard = emptyState();
  const tip = { x: dir.x * 4, y: dir.y * 4, z: dir.z * 4 }; // 六邊形角頂點(棋盤內)
  const beyondTip = { x: dir.x * 5, y: dir.y * 5, z: dir.z * 5 }; // 棋盤外
  const startFrom = { x: dir.x * 3, y: dir.y * 3, z: dir.z * 3 };
  place(stateOffBoard, startFrom, 0);
  place(stateOffBoard, tip, 3);
  const movesOffBoard = ChineseCheckersRulesEngine.getLegalMoves(stateOffBoard, 0);
  assert.ok(
    !movesOffBoard.some((m) => m.isJump && cellKey(m.to) === cellKey(beyondTip)),
    "落點超出棋盤時不應允許跳吃"
  );
});

test("applyMove: 跳吃走法完成後,被跳過的棋子仍在原位、未被移除或改變", () => {
  const dir = ChineseCheckersRulesEngine.DIRECTIONS[0];
  const from = { x: 0, y: 0, z: 0 };
  const mid = { x: dir.x, y: dir.y, z: dir.z };
  const landing = { x: dir.x * 2, y: dir.y * 2, z: dir.z * 2 };

  const state = emptyState();
  place(state, from, 0);
  place(state, mid, 3);

  const move = { from, to: landing, isJump: true };
  const newState = ChineseCheckersRulesEngine.applyMove(state, move);

  // 被跳過的棋子仍在原位、玩家不變
  const midCell = newState.cells.get(cellKey(mid));
  assert.ok(midCell, "被跳過的棋子不應被移除");
  assert.equal(midCell.playerIndex, 3, "被跳過的棋子所屬玩家不應改變");

  // 跳吃的棋子已移至落點,原位變空
  assert.equal(newState.cells.get(cellKey(from)), null);
  const landedCell = newState.cells.get(cellKey(landing));
  assert.ok(landedCell);
  assert.equal(landedCell.playerIndex, 0);
});

test("applyMove: 單步移動後棋子就位、原位清空、回合切換至下一方", () => {
  const state = emptyState();
  const from = { x: 0, y: 0, z: 0 };
  const dir = ChineseCheckersRulesEngine.DIRECTIONS[0];
  const to = { x: dir.x, y: dir.y, z: dir.z };
  place(state, from, 0);
  assert.equal(state.currentPlayerIndex, 0);

  const newState = ChineseCheckersRulesEngine.applyMove(state, { from, to, isJump: false });

  assert.equal(newState.cells.get(cellKey(from)), null);
  assert.equal(newState.cells.get(cellKey(to)).playerIndex, 0);
  assert.equal(newState.continuingPiece, null);
  assert.equal(newState.currentPlayerIndex, 1 % state.players.length);
});

test("連續跳吃鏈:第一次跳吃後 continuingPiece 鎖定新位置且 getLegalMoves 僅回傳該棋子的跳吃;第二次跳吃後兩個被跳過的棋子皆仍在原位、回合仍未切換(因跳吃非強制且不移除棋子,落點永遠存在合法的『原路跳回』選項,故 continuingPiece 於連續跳吃鏈中恆為非 null,詳見下一測試與本檔案最下方之附註)", () => {
  // 建構一條可連續變換方向跳兩次的路徑:
  // start --dir0--> mid1(己方) --跳吃--> land1 --dir2--> mid2(對方) --跳吃--> land2
  const dir0 = ChineseCheckersRulesEngine.DIRECTIONS[0];
  const start = { x: -2, y: 1, z: 1 };
  const mid1 = { x: start.x + dir0.x, y: start.y + dir0.y, z: start.z + dir0.z };
  const land1 = { x: start.x + dir0.x * 2, y: start.y + dir0.y * 2, z: start.z + dir0.z * 2 };

  const dir2 = ChineseCheckersRulesEngine.DIRECTIONS[2];
  const mid2 = { x: land1.x + dir2.x, y: land1.y + dir2.y, z: land1.z + dir2.z };
  const land2 = { x: land1.x + dir2.x * 2, y: land1.y + dir2.y * 2, z: land1.z + dir2.z * 2 };

  const state = emptyState();
  place(state, start, 0);
  place(state, mid1, 0);
  place(state, mid2, 3);

  const firstMove = { from: start, to: land1, isJump: true };
  const afterFirst = ChineseCheckersRulesEngine.applyMove(state, firstMove);

  assert.deepEqual(afterFirst.continuingPiece, land1, "第一次跳吃後應鎖定 continuingPiece 於落點");
  assert.equal(afterFirst.currentPlayerIndex, state.currentPlayerIndex, "連續跳吃中不應切換回合");

  const legalAfterFirst = ChineseCheckersRulesEngine.getLegalMoves(afterFirst, 0);
  assert.ok(legalAfterFirst.length > 0);
  for (const m of legalAfterFirst) {
    assert.equal(m.isJump, true, "continuingPiece 鎖定時只能是跳吃走法");
    assert.deepEqual(m.from, land1, "continuingPiece 鎖定時只能是該棋子出發的走法");
  }
  const secondJump = legalAfterFirst.find((m) => cellKey(m.to) === cellKey(land2));
  assert.ok(secondJump, "應能找到第二次跳吃至 land2 的走法");

  const afterSecond = ChineseCheckersRulesEngine.applyMove(afterFirst, secondJump);

  // 兩個被跳過的棋子(mid1、mid2)皆應仍在原位、未被移除或改變玩家歸屬,
  // 這是本 spec 與西洋跳棋最主要的規則差異,也是本測試最重要的斷言。
  assert.equal(afterSecond.cells.get(cellKey(mid1)).playerIndex, 0);
  assert.equal(afterSecond.cells.get(cellKey(mid2)).playerIndex, 3);
  assert.equal(afterSecond.cells.get(cellKey(land2)).playerIndex, 0);
  assert.equal(afterSecond.cells.get(cellKey(land1)), null, "棋子已離開 land1");
});

test("跳吃落點永遠存在『原路跳回』的合法連續跳吃(因跳吃不移除棋子、任意方向皆可、且剛離開的原位必為棋盤內的空格):第二次跳吃後 continuingPiece 仍非 null,且回合仍未切換,唯有主動呼叫 endTurnWithoutFurtherJump 才會結束連續跳吃鏈", () => {
  // 此測試明確驗證上一測試遺留的行為:第二次跳吃完成後,continuingPiece
  // 是否清空取決於落點是否『真的』無任何合法連續跳吃——而根據
  // design.md「跳吃走法的合法性與方向無關(六個方向皆可,可連續變換方向)」
  // 且跳吃從不移除棋子,任一次跳吃完成後,被跳過的棋子仍原地不動、剛離開
  // 的原位格必然是棋盤內的空格,因此『原路跳回』(反向再跳過同一顆棋子回
  // 到剛離開的位置)必然合法。這代表連續跳吃鏈在此規則下無法單靠『已無
  // 合法跳吃』自然結束,只能由玩家主動呼叫 endTurnWithoutFurtherJump 結束
  // (Requirement 5.4「玩家選擇不繼續連續跳吃」之情境;5.5「不強制玩家執行
  // 跳吃走法」)。此行為經以下具體座標驗證,亦為 STATUS REPORT 之
  // CONCERNS 所記錄的發現。
  const dir0 = ChineseCheckersRulesEngine.DIRECTIONS[0];
  const start = { x: -2, y: 1, z: 1 };
  const mid1 = { x: start.x + dir0.x, y: start.y + dir0.y, z: start.z + dir0.z };
  const land1 = { x: start.x + dir0.x * 2, y: start.y + dir0.y * 2, z: start.z + dir0.z * 2 };

  const dir2 = ChineseCheckersRulesEngine.DIRECTIONS[2];
  const mid2 = { x: land1.x + dir2.x, y: land1.y + dir2.y, z: land1.z + dir2.z };
  const land2 = { x: land1.x + dir2.x * 2, y: land1.y + dir2.y * 2, z: land1.z + dir2.z * 2 };

  const state = emptyState();
  place(state, start, 0);
  place(state, mid1, 0);
  place(state, mid2, 3);

  const afterFirst = ChineseCheckersRulesEngine.applyMove(state, { from: start, to: land1, isJump: true });
  const secondJump = ChineseCheckersRulesEngine.getLegalMoves(afterFirst, 0).find(
    (m) => cellKey(m.to) === cellKey(land2)
  );
  const afterSecond = ChineseCheckersRulesEngine.applyMove(afterFirst, secondJump);

  assert.notEqual(afterSecond.continuingPiece, null, "落點永遠存在原路跳回的合法連續跳吃,continuingPiece 不會自然清空");
  assert.deepEqual(afterSecond.continuingPiece, land2);
  assert.equal(afterSecond.currentPlayerIndex, state.currentPlayerIndex, "連續跳吃鏈未結束前不應切換回合");

  // 驗證此時 getLegalMoves 僅回傳 land2 出發的跳吃走法,且其中確實包含
  // 『原路跳回 land1』這一個合法選項。
  const legalAfterSecond = ChineseCheckersRulesEngine.getLegalMoves(afterSecond, 0);
  for (const m of legalAfterSecond) {
    assert.equal(m.isJump, true);
    assert.deepEqual(m.from, land2);
  }
  const jumpBack = legalAfterSecond.find((m) => cellKey(m.to) === cellKey(land1));
  assert.ok(jumpBack, "應存在原路跳回 land1 的合法跳吃");

  // 玩家可主動呼叫 endTurnWithoutFurtherJump 結束連續跳吃鏈(即使跳吃走法仍合法可用)。
  const stopped = ChineseCheckersRulesEngine.endTurnWithoutFurtherJump(afterSecond);
  assert.equal(stopped.continuingPiece, null);
  assert.equal(stopped.currentPlayerIndex, (state.currentPlayerIndex + 1) % state.players.length);
});

test("endTurnWithoutFurtherJump: continuingPiece 存在且仍有合法跳吃時,呼叫後仍清空 continuingPiece 並切換回合(跳吃非強制)", () => {
  const dir0 = ChineseCheckersRulesEngine.DIRECTIONS[0];
  const start = { x: -2, y: 1, z: 1 };
  const mid1 = { x: start.x + dir0.x, y: start.y + dir0.y, z: start.z + dir0.z };
  const land1 = { x: start.x + dir0.x * 2, y: start.y + dir0.y * 2, z: start.z + dir0.z * 2 };

  const dir2 = ChineseCheckersRulesEngine.DIRECTIONS[2];
  const mid2 = { x: land1.x + dir2.x, y: land1.y + dir2.y, z: land1.z + dir2.z };

  const state = emptyState();
  place(state, start, 0);
  place(state, mid1, 0);
  place(state, mid2, 3);

  const afterFirst = ChineseCheckersRulesEngine.applyMove(state, { from: start, to: land1, isJump: true });
  assert.deepEqual(afterFirst.continuingPiece, land1);

  const legal = ChineseCheckersRulesEngine.getLegalMoves(afterFirst, 0);
  assert.ok(legal.length > 0, "此測試前提為仍有合法連續跳吃可用");

  const stopped = ChineseCheckersRulesEngine.endTurnWithoutFurtherJump(afterFirst);

  assert.equal(stopped.continuingPiece, null);
  assert.equal(
    stopped.currentPlayerIndex,
    (state.currentPlayerIndex + 1) % state.players.length,
    "主動結束連續跳吃仍應切換回合,即使跳吃走法仍合法可用"
  );
});

test("跳吃非強制:一般回合(非連續跳吃中)即使某棋子有跳吃可用,同一 playerIndex 的另一顆棋子之單步移動仍應一併出現在 getLegalMoves 中", () => {
  const dir = ChineseCheckersRulesEngine.DIRECTIONS[0];
  const jumperFrom = { x: 0, y: 0, z: 0 };
  const mid = { x: dir.x, y: dir.y, z: dir.z };

  const state = emptyState();
  place(state, jumperFrom, 0);
  place(state, mid, 3);

  const otherFrom = { x: -3, y: 2, z: 1 };
  place(state, otherFrom, 0);

  const moves = ChineseCheckersRulesEngine.getLegalMoves(state, 0);

  const hasJump = moves.some((m) => m.isJump && cellKey(m.from) === cellKey(jumperFrom));
  assert.ok(hasJump, "應存在跳吃走法");

  const hasOtherSimpleMove = moves.some((m) => !m.isJump && cellKey(m.from) === cellKey(otherFrom));
  assert.ok(hasOtherSimpleMove, "跳吃非強制:另一顆棋子的單步移動仍應並列出現");
});

// ---------------------------------------------------------------------------
// 3.3 勝負判定
// ---------------------------------------------------------------------------

test("isGameOver/getWinner: 某方全部棋子皆位於自己 targetCorner 十格內時判定為結束並回傳該方", () => {
  const state = emptyState();
  const player0 = state.players.find((p) => p.index === 0);
  const targetCells = ChineseCheckersRulesEngine.getCornerPointCells(player0.targetCorner);

  assert.equal(targetCells.length, 10);
  for (const coord of targetCells) {
    place(state, coord, 0);
  }

  assert.equal(ChineseCheckersRulesEngine.isGameOver(state), true);
  const winnerIndex = ChineseCheckersRulesEngine.getWinner(state);
  const winnerArrayIndex = state.players.findIndex((p) => p.index === 0);
  assert.equal(winnerIndex, winnerArrayIndex);
});

test("isGameOver/getWinner: 一般對局進行中(無任何一方全數抵達目標星角)回傳 false / null", () => {
  const state = emptyState();
  place(state, { x: 0, y: 0, z: 0 }, 0);
  place(state, { x: 2, y: -2, z: 0 }, 3);

  assert.equal(ChineseCheckersRulesEngine.isGameOver(state), false);
  assert.equal(ChineseCheckersRulesEngine.getWinner(state), null);
});

test("isGameOver/getWinner: 使用 createInitialState 的真實初始佈局(尚未開局)必為進行中、無勝方", () => {
  const state = ChineseCheckersGameState.createInitialState(2, [0]);
  assert.equal(ChineseCheckersRulesEngine.isGameOver(state), false);
  assert.equal(ChineseCheckersRulesEngine.getWinner(state), null);
});

// ---------------------------------------------------------------------------
// 不可變性(immutability)
// ---------------------------------------------------------------------------

test("applyMove: 不修改傳入的原始狀態(不可變更新)", () => {
  const state = emptyState();
  const from = { x: 0, y: 0, z: 0 };
  const dir = ChineseCheckersRulesEngine.DIRECTIONS[0];
  const to = { x: dir.x, y: dir.y, z: dir.z };
  place(state, from, 0);

  const originalCurrentPlayerIndex = state.currentPlayerIndex;
  const originalFromCell = state.cells.get(cellKey(from));

  ChineseCheckersRulesEngine.applyMove(state, { from, to, isJump: false });

  assert.equal(state.currentPlayerIndex, originalCurrentPlayerIndex, "原始 state 不應被修改");
  assert.deepEqual(state.cells.get(cellKey(from)), originalFromCell, "原始 state 的 cells 不應被修改");
  assert.equal(state.cells.get(cellKey(to)), null, "原始 state 的目標格不應被修改");
});

test("endTurnWithoutFurtherJump: 不修改傳入的原始狀態(不可變更新)", () => {
  const dir0 = ChineseCheckersRulesEngine.DIRECTIONS[0];
  const start = { x: -2, y: 1, z: 1 };
  const mid1 = { x: start.x + dir0.x, y: start.y + dir0.y, z: start.z + dir0.z };
  const land1 = { x: start.x + dir0.x * 2, y: start.y + dir0.y * 2, z: start.z + dir0.z * 2 };

  const state = emptyState();
  place(state, start, 0);
  place(state, mid1, 0);

  const afterFirst = ChineseCheckersRulesEngine.applyMove(state, { from: start, to: land1, isJump: true });
  const continuingPieceBefore = afterFirst.continuingPiece;
  const currentPlayerIndexBefore = afterFirst.currentPlayerIndex;

  ChineseCheckersRulesEngine.endTurnWithoutFurtherJump(afterFirst);

  assert.deepEqual(afterFirst.continuingPiece, continuingPieceBefore, "原始 state 不應被修改");
  assert.equal(afterFirst.currentPlayerIndex, currentPlayerIndexBefore, "原始 state 不應被修改");
});
