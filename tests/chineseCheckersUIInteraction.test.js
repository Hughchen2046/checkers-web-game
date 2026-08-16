"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const {
  ChineseCheckersGameState,
  ChineseCheckersRulesEngine,
  ChineseCheckersAIEngine,
  ChineseCheckersUIController,
} = require("../chineseCheckers.js");

/**
 * 任務 5.3-5.5:涵蓋 `handleCellClick`(純函式,選子/移動/結束回合限制)與
 * `runAiTurns`(純函式,AI 單一/連續跳吃/連續多席位回合)之純邏輯測試。
 * 實際 DOM 寫入層(`.cc-cell` 點擊監聽、結束回合/重新開局按鈕、
 * `_aiThinking` 鎖定旗標)無法在 Node(node --test)下自動化測試(專案未
 * 安裝 jsdom/puppeteer,比照既有 `tests/chineseCheckersUIRender.test.js`
 * 開頭註解之既有教訓),僅能以人工檢視程式碼確認,詳見任務狀態報告
 * CONCERNS。
 */

function findOwnCellWithMoves(state, playerIndex) {
  const legalMoves = ChineseCheckersRulesEngine.getLegalMoves(state, playerIndex);
  const move = legalMoves.find((m) => !m.isJump) || legalMoves[0];
  return move;
}

test("handleCellClick: 點擊輪到自己回合且有合法走法的己方棋子,標示為已選取", () => {
  const state = ChineseCheckersGameState.createInitialState(2, [0, 3]);
  const move = findOwnCellWithMoves(state, 0);
  assert.ok(move, "初始局面應存在至少一個合法走法");

  const newState = ChineseCheckersUIController.handleCellClick(state, move.from);
  assert.notEqual(newState, state);
  assert.deepEqual(newState.selected, move.from);
});

test("handleCellClick: 選取棋子後點擊合法目標格,套用移動並切換回合", () => {
  const state = ChineseCheckersGameState.createInitialState(2, [0, 3]);
  const move = findOwnCellWithMoves(state, 0);
  const selectedState = ChineseCheckersUIController.handleCellClick(state, move.from);

  const movedState = ChineseCheckersUIController.handleCellClick(selectedState, move.to);
  assert.notEqual(movedState, selectedState);

  const fromKey = ChineseCheckersGameState.cellKey(move.from);
  const toKey = ChineseCheckersGameState.cellKey(move.to);
  assert.equal(movedState.cells.get(fromKey), null);
  assert.ok(movedState.cells.get(toKey));
  assert.equal(movedState.cells.get(toKey).playerIndex, 0);

  if (!move.isJump) {
    assert.equal(movedState.currentPlayerIndex, 1);
  }
});

test("handleCellClick: 點擊不合法的目標格為 no-op,狀態(參照)不變", () => {
  const state = ChineseCheckersGameState.createInitialState(2, [0, 3]);
  const move = findOwnCellWithMoves(state, 0);
  const selectedState = ChineseCheckersUIController.handleCellClick(state, move.from);

  // 棋盤中心 (0,0,0) 通常不是初始局面下任一棋子的合法移動目標
  const noopState = ChineseCheckersUIController.handleCellClick(selectedState, { x: 0, y: 0, z: 0 });
  assert.equal(noopState, selectedState);
});

test("handleCellClick: 點擊其他方棋子不改變目前選取狀態", () => {
  const state = ChineseCheckersGameState.createInitialState(2, [0, 3]);
  const opponentCells = ChineseCheckersRulesEngine.getCornerPointCells(3);
  const opponentCoord = opponentCells[0];

  const newState = ChineseCheckersUIController.handleCellClick(state, opponentCoord);
  assert.equal(newState, state);
  assert.equal(newState.selected, null);
});

test("handleCellClick: continuingPiece 設定時,僅該棋子的跳吃目標格可點擊,其他點擊為 no-op", () => {
  // 建構一個 continuingPiece 情境:找一個真正的跳吃走法並套用,取得連續跳吃狀態
  let state = ChineseCheckersGameState.createInitialState(2, [0, 3]);
  let continuingState = null;
  let jumpMove = null;

  // 從初始局面找不到合法跳吃(棋子間有間隔),故手動建構一個簡單的跳吃場景:
  // 直接操作 cells,將 playerIndex 0 的一顆棋子放在可跳吃的位置。
  const p0Coord = { x: 1, y: 0, z: -1 };
  const midCoord = { x: 2, y: -1, z: -1 };
  const landingCoord = { x: 3, y: -2, z: -1 };
  const furtherMid = { x: 4, y: -3, z: -1 };
  const furtherLanding = { x: 5, y: -4, z: -1 };

  const cells = new Map(state.cells);
  // 清空所有格子,只放置測試所需的棋子,避免其他棋子干擾合法走法計算
  for (const key of cells.keys()) {
    cells.set(key, null);
  }
  cells.set(ChineseCheckersGameState.cellKey(p0Coord), { playerIndex: 0 });
  cells.set(ChineseCheckersGameState.cellKey(midCoord), { playerIndex: 3 });
  cells.set(ChineseCheckersGameState.cellKey(furtherMid), { playerIndex: 3 });

  state = { ...state, cells };

  const firstJump = { from: p0Coord, to: landingCoord, isJump: true };
  continuingState = ChineseCheckersRulesEngine.applyMove(state, firstJump);
  assert.equal(continuingState.continuingPiece.x, landingCoord.x);
  assert.equal(continuingState.continuingPiece.y, landingCoord.y);
  assert.equal(continuingState.continuingPiece.z, landingCoord.z);

  // 點擊棋盤上其他不相關的格子(非 continuingPiece 的跳吃目標)應為 no-op
  const unrelatedCoord = { x: 0, y: 0, z: 0 };
  const noopState = ChineseCheckersUIController.handleCellClick(continuingState, unrelatedCoord);
  assert.equal(noopState, continuingState);

  // 點擊 continuingPiece 的合法跳吃落點應套用移動
  const appliedState = ChineseCheckersUIController.handleCellClick(continuingState, furtherLanding);
  assert.notEqual(appliedState, continuingState);
  assert.equal(appliedState.cells.get(ChineseCheckersGameState.cellKey(landingCoord)), null);
  assert.ok(appliedState.cells.get(ChineseCheckersGameState.cellKey(furtherLanding)));
});

test("handleCellClick: 不修改傳入的 state(不可變)", () => {
  const state = ChineseCheckersGameState.createInitialState(2, [0, 3]);
  const move = findOwnCellWithMoves(state, 0);
  const cellsSnapshotSize = state.cells.size;
  const originalSelected = state.selected;

  ChineseCheckersUIController.handleCellClick(state, move.from);

  assert.equal(state.cells.size, cellsSnapshotSize);
  assert.equal(state.selected, originalSelected);
});

test("legal-target 計算:選取棋子後,渲染模型中標示為合法目標的格子與 getLegalMoves 過濾結果一致", () => {
  const state = ChineseCheckersGameState.createInitialState(2, [0, 3]);
  const move = findOwnCellWithMoves(state, 0);
  const selectedState = { ...state, selected: move.from };

  const model = ChineseCheckersUIController.buildRenderModel(selectedState);
  const expectedTargets = new Set(
    ChineseCheckersRulesEngine.getLegalMoves(selectedState, 0)
      .filter((m) => m.from.x === move.from.x && m.from.y === move.from.y && m.from.z === move.from.z)
      .map((m) => ChineseCheckersGameState.cellKey(m.to))
  );

  const actualTargets = new Set(
    model.cells.filter((c) => c.isLegalTarget).map((c) => c.key)
  );

  assert.deepEqual(actualTargets, expectedTargets);
});

test("legal-target 計算:未選取任何棋子時,沒有任何格子被標示為合法目標", () => {
  const state = ChineseCheckersGameState.createInitialState(2, [0, 3]);
  const model = ChineseCheckersUIController.buildRenderModel(state);
  const targets = model.cells.filter((c) => c.isLegalTarget);
  assert.equal(targets.length, 0);
});

test("runAiTurns: 單一 AI 席位有簡單走法時,恰好推進一個回合,回合交給下一方", () => {
  const state = ChineseCheckersGameState.createInitialState(2, [3]); // 席位 0 為 AI, 席位 3 為真人
  assert.equal(state.players[0].isAI, true);
  assert.equal(state.currentPlayerIndex, 0);

  const newState = ChineseCheckersUIController.runAiTurns(state);
  assert.notEqual(newState, state);
  assert.equal(newState.currentPlayerIndex, 1);
  assert.equal(newState.players[1].isAI, false);
});

test("runAiTurns: AI 席位自身的連續跳吃鏈,內部迴圈直到該 AI 自行決定結束回合,不需外部重新呼叫", () => {
  // 建構一個 AI 棋子已完成一次「真正推進」的跳吃(aiCoord -> landingCoord,
  // 沿 targetCorner 方向前進)之後,唯一剩餘的連續跳吃選項是「跳回」原本
  // 離開的格子(regression,推進量為負)。AIEngine.selectMove 應因此回傳
  // "end-turn" 而非選擇倒退的跳吃。
  let state = ChineseCheckersGameState.createInitialState(2, [3]); // 0 為 AI
  const cells = new Map(state.cells);
  for (const key of cells.keys()) {
    cells.set(key, null);
  }

  // player 0 的 targetCorner = 3,方向大致朝負 x(見 DIRECTIONS[3]/[4])。
  const aiCoord = { x: 1, y: -1, z: 0 };
  const midCoord = { x: 0, y: 0, z: 0 };
  const landingCoord = { x: -1, y: 1, z: 0 };
  cells.set(ChineseCheckersGameState.cellKey(aiCoord), { playerIndex: 0 });
  cells.set(ChineseCheckersGameState.cellKey(midCoord), { playerIndex: 3 });

  state = { ...state, cells, currentPlayerIndex: 0 };

  const firstJump = { from: aiCoord, to: landingCoord, isJump: true };
  const continuingState = ChineseCheckersRulesEngine.applyMove(state, firstJump);
  assert.ok(continuingState.continuingPiece);
  assert.equal(continuingState.currentPlayerIndex, 0);

  const finalState = ChineseCheckersUIController.runAiTurns(continuingState);
  assert.equal(finalState.continuingPiece, null);
  assert.equal(finalState.currentPlayerIndex, 1);
});

test("runAiTurns: 連續多個 AI 席位(4 人局面,席位 1、2 皆為 AI)依序完成回合,直到輪到真人席位才停止", () => {
  // 4 人局面, corners [0,3,1,4] => players 陣列索引 0..3 對應星角 0,3,1,4
  const state = ChineseCheckersGameState.createInitialState(4, [0, 4]); // 星角 0、4 為真人, 3、1 為 AI
  // players 陣列順序依 _CORNERS_BY_PLAYER_COUNT[4] = [0, 3, 1, 4]
  assert.equal(state.players[0].index, 0);
  assert.equal(state.players[0].isAI, false);
  assert.equal(state.players[1].index, 3);
  assert.equal(state.players[1].isAI, true);
  assert.equal(state.players[2].index, 1);
  assert.equal(state.players[2].isAI, true);
  assert.equal(state.players[3].index, 4);
  assert.equal(state.players[3].isAI, false);

  const stateAtAiTurn = { ...state, currentPlayerIndex: 1 };
  const finalState = ChineseCheckersUIController.runAiTurns(stateAtAiTurn);

  assert.notEqual(finalState, stateAtAiTurn);
  assert.equal(finalState.currentPlayerIndex, 3);
  assert.equal(finalState.players[3].isAI, false);
});

test("runAiTurns: 目前席位不是 AI 時為 no-op(回傳同一個 state 參照)", () => {
  const state = ChineseCheckersGameState.createInitialState(2, [0, 3]);
  const newState = ChineseCheckersUIController.runAiTurns(state);
  assert.equal(newState, state);
});

test("runAiTurns: state.status 已是對局結束時為 no-op(即使目前席位為 AI)", () => {
  const state = ChineseCheckersGameState.createInitialState(2, [3]);
  const gameOverState = { ...state, status: { winner: 1 } };
  const newState = ChineseCheckersUIController.runAiTurns(gameOverState);
  assert.equal(newState, gameOverState);
});

test("runAiTurns: 不修改傳入的 state(不可變)", () => {
  const state = ChineseCheckersGameState.createInitialState(2, [3]);
  const cellsSnapshotSize = state.cells.size;
  const originalCurrentPlayerIndex = state.currentPlayerIndex;

  ChineseCheckersUIController.runAiTurns(state);

  assert.equal(state.cells.size, cellsSnapshotSize);
  assert.equal(state.currentPlayerIndex, originalCurrentPlayerIndex);
});

test("勝負判定:AI 或玩家移動後達成勝利條件,status 反映為顯示就緒的勝負狀態", () => {
  // 構造一個「僅差最後一步即可全數抵達目標星角」的局面
  const state = ChineseCheckersGameState.createInitialState(2, [0, 3]);
  const player0 = state.players[0];
  const targetCells = ChineseCheckersRulesEngine.getCornerPointCells(player0.targetCorner);

  const cells = new Map(state.cells);
  for (const key of cells.keys()) {
    cells.set(key, null);
  }
  // 除了一格外,其餘都已在 target 內
  for (let i = 0; i < targetCells.length - 1; i++) {
    cells.set(ChineseCheckersGameState.cellKey(targetCells[i]), { playerIndex: 0 });
  }
  const lastPieceCoord = { x: targetCells[targetCells.length - 1].x - 1, y: targetCells[targetCells.length - 1].y + 1, z: targetCells[targetCells.length - 1].z };
  cells.set(ChineseCheckersGameState.cellKey(lastPieceCoord), { playerIndex: 0 });

  const almostWinState = { ...state, cells, currentPlayerIndex: 0 };
  assert.equal(ChineseCheckersRulesEngine.isGameOver(almostWinState), false);

  const winningMove = { from: lastPieceCoord, to: targetCells[targetCells.length - 1], isJump: false };
  const newState = ChineseCheckersUIController.handleCellClick(
    ChineseCheckersUIController.handleCellClick(almostWinState, winningMove.from),
    winningMove.to
  );

  assert.notEqual(typeof newState.status, "string");
  assert.equal(newState.status.winner, 0);

  // 對局結束後點擊任何格子皆為 no-op
  const clickAfterGameOver = ChineseCheckersUIController.handleCellClick(newState, targetCells[0]);
  assert.equal(clickAfterGameOver, newState);
});
