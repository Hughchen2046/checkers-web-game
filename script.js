/* ==========================================================================
   西洋跳棋 Checkers - script.js
   命名空間骨架: GameState / RulesEngine / AIEngine / UIController
   說明:本檔案以一般 <script>(非 type="module")載入,不使用 ES import/export。
   在瀏覽器 <script> 標籤中執行時 `module` 為 undefined,檔案末端的匯出區塊為
   no-op;在 Node.js(node --test / require)環境中則可讓測試檔案以
   require("./script.js") 取得四個命名空間物件。
   ========================================================================== */

/**
 * GameState
 * 持有棋盤格局、目前回合方、對戰模式、選取狀態與對局結果的資料結構。
 * 不包含任何規則驗證邏輯,亦不直接操作 DOM。
 * (資料模型與 createInitialState 將於後續任務實作)
 */
const GameState = {};

/**
 * RulesEngine
 * 提供純函式驗證與套用西洋跳棋規則,不依賴 DOM。
 * (getLegalMoves / applyMove / isGameOver / getWinner 將於後續任務實作)
 */
const RulesEngine = {};

/**
 * AIEngine
 * 在電腦回合時,透過 Minimax 搜尋選擇一個合法走法。
 * (selectMove 將於後續任務實作)
 */
const AIEngine = {};

/**
 * UIController
 * 綁定 DOM 事件、渲染棋盤與狀態,串接 GameState / RulesEngine / AIEngine。
 * 是唯一操作 DOM 的元件。
 * (初始化與渲染邏輯將於後續任務實作)
 */
const UIController = {};

if (typeof module !== "undefined" && module.exports) {
  module.exports = { GameState, RulesEngine, AIEngine, UIController };
}
