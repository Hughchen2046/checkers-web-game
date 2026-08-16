/* ==========================================================================
   app.js - AppShell(任務 7.2/7.3/7.4)
   頁面唯一的 DOMContentLoaded 進入點:顯示棋類選擇畫面(#game-select),
   依玩家選擇啟動 CheckersApp(西洋跳棋)或 window.ChineseCheckersApp
   (中國跳棋,選用依賴,尚未實作時優雅降級,見 Requirement 9.3)。
   本檔案以一般 <script>(非 type="module")載入,置於 checkers.js 之後;
   同時支援 Node.js(node --test / require)環境以 module.exports 匯出
   `AppShell`,供 tests/appShell.test.js 測試其中的純邏輯函式。
   ========================================================================== */

/**
 * AppShell
 * 表現層(頁面外殼),design.md「AppShell」元件:頁面進入點,顯示棋類選擇
 * 畫面並啟動對應棋類的 App。只負責「顯示棋類選擇畫面」與「啟動/退出對應
 * 棋類的 App」,不涉及任何棋類規則。
 */
const AppShell = {
  /**
   * 對應 index.html 中的容器/按鈕元素 id(任務 7.2/7.4)。
   */
  _DOM_IDS: {
    gameSelect: "game-select",
    checkersContainer: "checkers-app",
    chineseContainer: "chinese-checkers-app",
    chineseUnavailable: "chinese-checkers-unavailable",
    checkersButton: "game-select-checkers",
    chineseButton: "game-select-chinese",
    chineseBackButton: "chinese-checkers-back",
  },

  /**
   * 純函式:依傳入的 globalObj(瀏覽器環境為 `window`,測試時可傳入任意
   * 物件)判斷選擇「中國跳棋」時應採取的行動,不觸碰 DOM(Requirement 9.3)。
   * 依 design.md Boundary Commitments 之存在性檢查方式:
   * `typeof globalObj.ChineseCheckersApp === "object" &&
   *  typeof globalObj.ChineseCheckersApp.start === "function"`。
   * @param {object} globalObj
   * @returns {{action: "start", start: Function} | {action: "show-unavailable"}}
   */
  _resolveChineseCheckersHandler(globalObj) {
    const hasChineseCheckersApp =
      Boolean(globalObj) &&
      typeof globalObj.ChineseCheckersApp === "object" &&
      globalObj.ChineseCheckersApp !== null &&
      typeof globalObj.ChineseCheckersApp.start === "function";

    if (hasChineseCheckersApp) {
      return { action: "start", start: globalObj.ChineseCheckersApp.start };
    }

    return { action: "show-unavailable" };
  },

  /**
   * 進入點:於 `DOMContentLoaded` 後顯示 #game-select,確保西洋跳棋子樹與
   * 中國跳棋相關區塊皆為隱藏狀態(Requirement 9.1, 9.4),並綁定按鈕事件。
   * 無法在 Node(node --test)下自動化測試,人工檢視程式碼作為驗證方式
   * (詳見狀態報告 CONCERNS)。
   */
  init() {
    AppShell.showGameSelect();

    const checkersBtn = document.getElementById(AppShell._DOM_IDS.checkersButton);
    const chineseBtn = document.getElementById(AppShell._DOM_IDS.chineseButton);
    const chineseBackBtn = document.getElementById(AppShell._DOM_IDS.chineseBackButton);

    if (checkersBtn) {
      checkersBtn.addEventListener("click", AppShell._onSelectCheckers);
    }

    if (chineseBtn) {
      chineseBtn.addEventListener("click", AppShell._onSelectChinese);
    }

    if (chineseBackBtn) {
      chineseBackBtn.addEventListener("click", AppShell.showGameSelect);
    }
  },

  /**
   * `onExit` 回呼的實作(Requirement 6.4, 9.4):隱藏目前啟動中的棋類子樹
   * (西洋跳棋容器、中國跳棋容器)與「中國跳棋尚未推出」訊息,重新顯示
   * #game-select。供 `CheckersApp.start`(未來亦包含 `ChineseCheckersApp.start`)
   * 於「重新開局」時呼叫,亦於頁面初始載入(`init`)時呼叫以建立初始畫面。
   * 無法在 Node(node --test)下自動化測試,人工檢視程式碼作為驗證方式
   * (詳見狀態報告 CONCERNS)。
   */
  showGameSelect() {
    const gameSelectEl = document.getElementById(AppShell._DOM_IDS.gameSelect);
    const checkersEl = document.getElementById(AppShell._DOM_IDS.checkersContainer);
    const chineseEl = document.getElementById(AppShell._DOM_IDS.chineseContainer);
    const chineseUnavailableEl = document.getElementById(AppShell._DOM_IDS.chineseUnavailable);

    if (checkersEl) checkersEl.classList.add("hidden");
    if (chineseEl) chineseEl.classList.add("hidden");
    if (chineseUnavailableEl) chineseUnavailableEl.classList.add("hidden");
    if (gameSelectEl) gameSelectEl.classList.remove("hidden");
  },

  /**
   * DOM 事件監聽層(薄層,任務 7.3):玩家點擊「西洋跳棋」時,隱藏
   * #game-select、顯示西洋跳棋子樹容器,並呼叫 `CheckersApp.start(...)`
   * (Requirement 9.2)。`CheckersApp` 為必要依賴(design.md 標示為 P0),
   * 呼叫前仍以型別檢查防護,避免 `checkers.js` 未正確載入時拋出例外。
   * 無法在 Node(node --test)下自動化測試,人工檢視程式碼作為驗證方式
   * (詳見狀態報告 CONCERNS)。
   */
  _onSelectCheckers() {
    const gameSelectEl = document.getElementById(AppShell._DOM_IDS.gameSelect);
    const checkersEl = document.getElementById(AppShell._DOM_IDS.checkersContainer);

    if (gameSelectEl) gameSelectEl.classList.add("hidden");
    if (checkersEl) checkersEl.classList.remove("hidden");

    if (
      typeof window !== "undefined" &&
      typeof window.CheckersApp === "object" &&
      window.CheckersApp !== null &&
      typeof window.CheckersApp.start === "function"
    ) {
      window.CheckersApp.start(checkersEl, { onExit: AppShell.showGameSelect });
    }
  },

  /**
   * DOM 事件監聽層(薄層,任務 7.4):玩家點擊「中國跳棋」時,隱藏
   * #game-select,以純函式 `_resolveChineseCheckersHandler` 判斷
   * `window.ChineseCheckersApp` 是否存在:存在則顯示中國跳棋容器並呼叫其
   * `start(container, { onExit })`;不存在則顯示「中國跳棋尚未推出」訊息,
   * 不拋出任何未捕捉例外(Requirement 9.3)。
   * 無法在 Node(node --test)下自動化測試,人工檢視程式碼作為驗證方式
   * (詳見狀態報告 CONCERNS)。
   */
  _onSelectChinese() {
    const gameSelectEl = document.getElementById(AppShell._DOM_IDS.gameSelect);
    if (gameSelectEl) gameSelectEl.classList.add("hidden");

    const globalObj = typeof window !== "undefined" ? window : {};
    const decision = AppShell._resolveChineseCheckersHandler(globalObj);

    if (decision.action === "start") {
      const chineseEl = document.getElementById(AppShell._DOM_IDS.chineseContainer);
      if (chineseEl) chineseEl.classList.remove("hidden");
      decision.start(chineseEl, { onExit: AppShell.showGameSelect });
      return;
    }

    const unavailableEl = document.getElementById(AppShell._DOM_IDS.chineseUnavailable);
    if (unavailableEl) unavailableEl.classList.remove("hidden");
  },
};

if (typeof document !== "undefined") {
  document.addEventListener("DOMContentLoaded", AppShell.init);
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { AppShell };
}
