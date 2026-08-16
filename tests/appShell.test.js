/* ==========================================================================
   AppShell 測試(棋類選擇外殼)
   對應 tasks.md 任務 7.2/7.3/7.4:棋類選擇外殼與檔案拆分
   Requirements: 9.1, 9.2, 9.3, 9.4

   涵蓋範圍:僅測試 AppShell 中「純資料/純邏輯」的中國跳棋存在性判斷
   (`_resolveChineseCheckersHandler`),不涉及任何 DOM 操作。實際的按鈕
   click 事件綁定與 #game-select / 棋類子樹的顯示切換(`init`、
   `showGameSelect`、`_onSelectCheckers`、`_onSelectChinese` 內部呼叫
   `document.getElementById`/`classList` 的部分)為薄的 DOM 寫入層,無法在
   node:test 下自動化驗證,僅能以人工檢視程式碼確認正確性(詳見實作者狀態
   報告 CONCERNS)。
   ========================================================================== */

const test = require("node:test");
const assert = require("node:assert/strict");
const { AppShell } = require("../app.js");

test("AppShell 匯出 init/showGameSelect/_resolveChineseCheckersHandler 等函式", () => {
  assert.equal(typeof AppShell.init, "function");
  assert.equal(typeof AppShell.showGameSelect, "function");
  assert.equal(typeof AppShell._onSelectCheckers, "function");
  assert.equal(typeof AppShell._onSelectChinese, "function");
  assert.equal(typeof AppShell._resolveChineseCheckersHandler, "function");
});

test("_resolveChineseCheckersHandler: globalObj 未定義 ChineseCheckersApp 時,回傳 show-unavailable(Requirement 9.3)", () => {
  const decision = AppShell._resolveChineseCheckersHandler({});

  assert.equal(decision.action, "show-unavailable");
});

test("_resolveChineseCheckersHandler: globalObj 為 null/undefined 時,回傳 show-unavailable(防禦性)", () => {
  assert.equal(AppShell._resolveChineseCheckersHandler(null).action, "show-unavailable");
  assert.equal(AppShell._resolveChineseCheckersHandler(undefined).action, "show-unavailable");
});

test("_resolveChineseCheckersHandler: ChineseCheckersApp 存在但非 object(例如字串)時,回傳 show-unavailable", () => {
  const decision = AppShell._resolveChineseCheckersHandler({ ChineseCheckersApp: "not-an-object" });

  assert.equal(decision.action, "show-unavailable");
});

test("_resolveChineseCheckersHandler: ChineseCheckersApp 為 object 但缺少 start 函式時,回傳 show-unavailable", () => {
  const decision = AppShell._resolveChineseCheckersHandler({ ChineseCheckersApp: {} });

  assert.equal(decision.action, "show-unavailable");
});

test("_resolveChineseCheckersHandler: ChineseCheckersApp 為 object 且具備 start 函式時,回傳 start 與該函式參照(Requirement 9.3)", () => {
  const startFn = () => {};
  const decision = AppShell._resolveChineseCheckersHandler({
    ChineseCheckersApp: { start: startFn },
  });

  assert.equal(decision.action, "start");
  assert.equal(decision.start, startFn);
});

test("_resolveChineseCheckersHandler: 不因呼叫而拋出未捕捉例外,即使傳入奇怪的形狀", () => {
  assert.doesNotThrow(() => AppShell._resolveChineseCheckersHandler({ ChineseCheckersApp: null }));
  assert.doesNotThrow(() => AppShell._resolveChineseCheckersHandler({ ChineseCheckersApp: 42 }));
  assert.doesNotThrow(() => AppShell._resolveChineseCheckersHandler({ ChineseCheckersApp: { start: "not-a-fn" } }));
});
