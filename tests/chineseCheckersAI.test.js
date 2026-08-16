/* ==========================================================================
   tests/chineseCheckersAI.test.js
   任務 4.1「距離啟發式與 selectMove」之 TDD 測試(RED -> GREEN)。
   涵蓋(design.md「ChineseCheckersAIEngine」Service Interface 與
   Postconditions;Requirements 8.1, 8.2, 8.4):
     - selectMove 回傳值必為 getLegalMoves 集合成員(單步移動情境)
     - 啟發式實際運作:在「推進棋子」與「移動另一顆棋子後退」兩者間選擇推進
     - 無合法走法時回傳 null(理論上不應發生,但依 Postconditions 仍須測試)
     - 連續跳吃鏈中:仍有淨推進的跳吃時應繼續跳吃(回傳該 ChineseCheckersMove)
     - 連續跳吃鏈中:唯一可跳的走法為「反向跳回」(淨後退)時應回傳 "end-turn"
     - selectMove 不修改傳入的 state(Invariants)
   本檔案不觸碰 checkers.js/app.js 或其測試,不影響既有測試。
   ========================================================================== */

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  ChineseCheckersGameState,
  ChineseCheckersRulesEngine,
  ChineseCheckersAIEngine,
} = require("../chineseCheckers.js");

const cellKey = ChineseCheckersGameState.cellKey;

/**
 * 建立一個「空棋盤」的最小可用狀態(121 格皆為 null),供測試自行擺放棋子。
 * players 結構沿用 createInitialState(2, [1]) 的兩人局(星角 0 對 3,
 * 皆設為 AI,humanSeats 傳入不存在的星角 1 使兩席位皆為 isAI: true,
 * 雖然 selectMove 本身不檢查 isAI,僅為與 design.md Preconditions 語意一致)。
 */
function emptyState(playerCount = 2, humanSeats = [1]) {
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

function findMove(moves, from, to) {
  const fromKey = cellKey(from);
  const toKey = cellKey(to);
  return moves.find((m) => cellKey(m.from) === fromKey && cellKey(m.to) === toKey);
}

function cloneCellsSnapshot(state) {
  return Array.from(state.cells.entries()).map(([key, value]) => [
    key,
    value ? { ...value } : null,
  ]);
}

// ---------------------------------------------------------------------------
// 單步移動情境:回傳值必為 getLegalMoves 集合成員
// ---------------------------------------------------------------------------

test("selectMove: 僅有單步移動選項時,回傳值為 getLegalMoves 集合中的一員", () => {
  const state = emptyState();
  place(state, { x: 0, y: 0, z: 0 }, 0);

  const result = ChineseCheckersAIEngine.selectMove(state, 0);
  const legalMoves = ChineseCheckersRulesEngine.getLegalMoves(state, 0);

  assert.ok(result, "應回傳一個走法,而非 null 或 end-turn");
  assert.notEqual(result, "end-turn");
  const match = findMove(legalMoves, result.from, result.to);
  assert.ok(
    match,
    `selectMove 回傳的走法 ${JSON.stringify(result)} 必須是 getLegalMoves 集合中的一員`
  );
  assert.equal(result.isJump, match.isJump);
});

// ---------------------------------------------------------------------------
// 啟發式實際運作:推進棋子 vs 移動另一顆棋子後退
// ---------------------------------------------------------------------------

test("selectMove: 在推進棋子與移動另一顆棋子後退兩者間,選擇推進的走法", () => {
  const state = emptyState();
  // player 0 之 targetCorner 為 3(createInitialState: (0+3)%6=3)。
  // 星角 3 之 10 格中心(centroid)為 (-6,3,3)(見狀態報告 EVIDENCE 推導)。

  // 棋子 A 位於原點,朝 (-1,1,0) 方向單步移動可讓與目標中心的距離由 6 降為 5
  // (淨推進 1)。
  const pieceA = { x: 0, y: 0, z: 0 };
  place(state, pieceA, 0);

  // 棋子 B 已位於星角 3 的中心格 (-6,3,3)(距離 0,已「到家」),其任何單步
  // 移動皆會使距離變為 1(淨後退 1)。
  const pieceB = { x: -6, y: 3, z: 3 };
  place(state, pieceB, 0);

  const result = ChineseCheckersAIEngine.selectMove(state, 0);

  assert.ok(result, "應回傳一個走法");
  assert.notEqual(result, "end-turn");
  assert.deepEqual(
    result.from,
    pieceA,
    "應選擇推進棋子 A 的走法,而非移動已到家的棋子 B(該走法必然後退)"
  );
});

// ---------------------------------------------------------------------------
// 無合法走法時回傳 null(防禦性情境,理論上不應發生)
// ---------------------------------------------------------------------------

test("selectMove: getLegalMoves 為空陣列時回傳 null", () => {
  const state = emptyState();
  // 不放置任何屬於 player 0 的棋子 -> getLegalMoves(state, 0) 為空陣列。

  const legalMoves = ChineseCheckersRulesEngine.getLegalMoves(state, 0);
  assert.equal(legalMoves.length, 0, "前提:此測試情境下 player 0 應無任何合法走法");

  const result = ChineseCheckersAIEngine.selectMove(state, 0);
  assert.equal(result, null);
});

// ---------------------------------------------------------------------------
// 連續跳吃鏈:仍有淨推進的跳吃時應繼續跳吃
// ---------------------------------------------------------------------------

test("selectMove: 連續跳吃中,存在能讓棋子淨推進的跳吃時回傳該走法", () => {
  const state = emptyState();
  const piece = { x: 0, y: 0, z: 0 };
  place(state, piece, 0);
  state.continuingPiece = piece;

  // 唯一的跳吃方向:越過 (-1,1,0) 落於 (-2,2,0)。
  // 距離目標中心 (-6,3,3):piece(0,0,0) 距離 6,落點 (-2,2,0) 距離 4 -> 淨推進 2。
  place(state, { x: -1, y: 1, z: 0 }, 3);

  const result = ChineseCheckersAIEngine.selectMove(state, 0);

  assert.ok(result, "應回傳一個走法");
  assert.notEqual(result, "end-turn");
  assert.deepEqual(result.from, piece);
  assert.deepEqual(result.to, { x: -2, y: 2, z: 0 });
  assert.equal(result.isJump, true);

  const legalMoves = ChineseCheckersRulesEngine.getLegalMoves(state, 0);
  assert.ok(findMove(legalMoves, result.from, result.to), "回傳的跳吃走法必須是合法走法");
});

// ---------------------------------------------------------------------------
// 連續跳吃鏈:唯一走法為「反向跳回」(淨後退)時應回傳 "end-turn"
// ---------------------------------------------------------------------------

test('selectMove: 連續跳吃中,唯一可跳的走法為反向跳回(淨後退)時回傳 "end-turn"', () => {
  const state = emptyState();
  // 棋子目前(連續跳吃鏈中)位於 (-2,2,0):距離目標中心 (-6,3,3) 為 4。
  const piece = { x: -2, y: 2, z: 0 };
  place(state, piece, 0);
  state.continuingPiece = piece;

  // 被跳過的棋子仍留在 (-1,1,0)(跳吃不移除棋子,任務 3.2 之既有性質),
  // 唯一合法跳吃為反向跳回 (0,0,0):距離目標中心為 6,較目前的 4 更差
  // (淨後退 2)。
  place(state, { x: -1, y: 1, z: 0 }, 3);
  // (0,0,0) 保持為空,供反向跳落點使用。

  const legalMoves = ChineseCheckersRulesEngine.getLegalMoves(state, 0);
  assert.equal(legalMoves.length, 1, "前提:此情境下唯一合法走法應為反向跳回");
  assert.deepEqual(legalMoves[0].to, { x: 0, y: 0, z: 0 });

  const result = ChineseCheckersAIEngine.selectMove(state, 0);

  assert.equal(result, "end-turn");
});

// ---------------------------------------------------------------------------
// 不可變性:selectMove 不修改傳入的 state
// ---------------------------------------------------------------------------

test("selectMove: 不修改傳入的 state(不可變性)", () => {
  const state = emptyState();
  place(state, { x: 0, y: 0, z: 0 }, 0);
  place(state, { x: -6, y: 3, z: 3 }, 0);

  const cellsBefore = cloneCellsSnapshot(state);
  const continuingPieceBefore = state.continuingPiece;
  const currentPlayerIndexBefore = state.currentPlayerIndex;
  const playersBefore = JSON.stringify(state.players);

  ChineseCheckersAIEngine.selectMove(state, 0);

  const cellsAfter = cloneCellsSnapshot(state);
  assert.deepEqual(cellsAfter, cellsBefore, "state.cells 內容不應被修改");
  assert.equal(state.continuingPiece, continuingPieceBefore);
  assert.equal(state.currentPlayerIndex, currentPlayerIndexBefore);
  assert.equal(JSON.stringify(state.players), playersBefore);
});
