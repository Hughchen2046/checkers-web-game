/* ==========================================================================
   中國跳棋 Chinese Checkers - chineseCheckers.js
   命名空間骨架: ChineseCheckersGameState / ChineseCheckersRulesEngine /
   ChineseCheckersAIEngine / ChineseCheckersUIController / ChineseCheckersApp
   說明:比照 checkers.js/app.js 之既有慣例,本檔案以一般 <script>(非
   type="module")載入,不使用 ES import/export。在瀏覽器 <script> 標籤中
   執行時 `module` 為 undefined,檔案末端的匯出區塊為 no-op;在 Node.js
   (node --test / require)環境中則可讓測試檔案以
   require("./chineseCheckers.js") 取得各命名空間物件。
   任務 1.1:目前僅建立五個命名空間物件的骨架與匯出區塊,尚未掛載
   `window.ChineseCheckersApp`(該掛載為任務 6.1 之職責)。
   ========================================================================== */

/**
 * ChineseCheckersGameState
 * 持有星形棋盤格局、各參戰方設定、回合、選取狀態與對局結果的資料結構。
 * 不包含任何規則驗證邏輯,亦不直接操作 DOM(design.md
 * 「ChineseCheckersGameState」元件)。
 *
 * 型別對應(design.md「ChineseCheckersGameState」元件之 State model,任務
 * 1.2 資料型別慣例;以下型別以純資料物件表示,JS 無編譯期型別檢查,故僅以
 * JSDoc 文件註記慣例,不建立執行期型別驗證層):
 *
 *   // 立方座標系統(x + y + z = 0),涵蓋中央六邊形(半徑 4)與六個三角形
 *   // 星角(邊長 4)。由 ChineseCheckersRulesEngine.generateBoardCells()
 *   // 唯一產生,GameState 不重複實作幾何邏輯。
 *   interface CubeCoord {
 *     x: number;
 *     y: number;
 *     z: number;
 *   }
 *
 *   type PlayerCount = 2 | 4 | 6;
 *
 *   interface PlayerSeat {
 *     index: number;          // 0-5,對應六個星角(即 startCorner)
 *     color: string;          // 六色其中之一,對局中不重複
 *     isAI: boolean;
 *     startCorner: number;    // 出發星角索引(0-5)
 *     targetCorner: number;   // 目標星角索引(出發星角正對面,(startCorner+3)%6)
 *   }
 *
 *   interface Piece {
 *     playerIndex: number;    // 對應 PlayerSeat.index
 *   }
 *
 *   type Cell = Piece | null;
 *
 *   interface ChineseCheckersGameState {
 *     cells: Map<string, Cell>;          // key 為 CubeCoord 序列化字串(見
 *                                         // cellKey),涵蓋棋盤全部 121 格
 *     players: PlayerSeat[];             // 依 playerCount 決定長度(2/4/6)
 *     currentPlayerIndex: number;        // 指向 players 陣列索引
 *     selected: CubeCoord | null;
 *     continuingPiece: CubeCoord | null; // 連續跳吃時鎖定的棋子座標(非強制)
 *     status: "in-progress" | { winner: number }; // winner 為 players 陣列索引
 *   }
 *
 * 星角編號慣例(0-5,順時針,對應 ChineseCheckersRulesEngine.DIRECTIONS 之
 * 方向索引 i 與 i+1 之間所夾的星角):此編號為 RulesEngine 與 GameState/
 * UIController 之間唯一的定義來源(見 ChineseCheckersRulesEngine 之
 * getCornerPointCells),避免兩處各自假設不同的星角編號。
 */
const ChineseCheckersGameState = {
  /**
   * 六個星角(0-5)依序對應的顏色,對局中不重複使用同一顏色於兩個不同方
   * (Requirement 3.1)。索引即為星角索引(startCorner/PlayerSeat.index)。
   */
  _COLORS: ["red", "blue", "yellow", "green", "purple", "orange"],

  /**
   * 依對戰人數決定啟用的星角索引清單(design.md/tasks.md 2.2 所述之對稱
   * 選用規則):
   *   2 人 -> 一組對角星角(0 與 3)
   *   4 人 -> 三組對角星角中的兩組(0&3、1&4),第三組(2&5)不使用
   *   6 人 -> 全部六個星角
   */
  _CORNERS_BY_PLAYER_COUNT: {
    2: [0, 3],
    4: [0, 3, 1, 4],
    6: [0, 1, 2, 3, 4, 5],
  },

  /**
   * 將 CubeCoord 序列化為字串,作為 `cells` Map 的鍵值。
   * 唯一的序列化慣例來源,供 GameState 自身與 RulesEngine 共用(不重複實作)。
   * @param {{x:number,y:number,z:number}} coord
   * @returns {string}
   */
  cellKey(coord) {
    return `${coord.x},${coord.y},${coord.z}`;
  },

  /**
   * 建立指定人數與真人席位設定的新對局狀態(Requirement 1.2, 1.3, 2.1, 2.2,
   * 2.3;design.md「ChineseCheckersGameState」State Management)。
   * @param {2|4|6} playerCount 對戰人數
   * @param {number[]} humanSeats 應為真人操作的星角索引清單(0-5;對應
   *   `PlayerSeat.index`/`startCorner`,而非 `players` 陣列位置)——其餘啟用
   *   中的星角一律設為 AI 操作(`isAI: true`)。
   * @returns {object} ChineseCheckersGameState(見上方型別對應)
   */
  createInitialState(playerCount, humanSeats) {
    const activeCorners = ChineseCheckersGameState._CORNERS_BY_PLAYER_COUNT[playerCount];
    const humanSet = new Set(humanSeats || []);

    const players = activeCorners.map((cornerIndex) => ({
      index: cornerIndex,
      color: ChineseCheckersGameState._COLORS[cornerIndex],
      isAI: !humanSet.has(cornerIndex),
      startCorner: cornerIndex,
      targetCorner: (cornerIndex + 3) % 6,
    }));

    const cells = new Map();
    const boardCells = ChineseCheckersRulesEngine.generateBoardCells();
    for (const coord of boardCells) {
      cells.set(ChineseCheckersGameState.cellKey(coord), null);
    }

    for (const player of players) {
      const cornerCells = ChineseCheckersRulesEngine.getCornerPointCells(player.startCorner);
      for (const coord of cornerCells) {
        cells.set(ChineseCheckersGameState.cellKey(coord), { playerIndex: player.index });
      }
    }

    return {
      cells,
      players,
      currentPlayerIndex: 0,
      selected: null,
      continuingPiece: null,
      status: "in-progress",
    };
  },
};

/**
 * ChineseCheckersRulesEngine
 * 提供純函式產生棋盤、驗證與套用中國跳棋規則,不依賴 DOM(design.md
 * 「ChineseCheckersRulesEngine」元件)。
 *
 * 任務 2.1 範圍:僅實作 `generateBoardCells()`(星形棋盤格產生)、六個相鄰
 * 方向的單位向量(`DIRECTIONS`),以及供棋盤產生與初始佈局共用的星角格
 * 分類函式(`getCornerPointCells`)。移動/跳吃/勝負判定為後續任務(3.1+)
 * 之職責。
 *
 * 座標系統與幾何推導(供審查者驗證,詳見任務狀態報告 EVIDENCE):
 * 立方座標系統(x+y+z=0)。中央六邊形為 `max(|x|,|y|,|z|) <= 4` 的所有座標
 * (半徑 4,61 格)。`DIRECTIONS` 為六個相鄰方向的單位向量,依序為
 * 60 度為一單位的六個方向,`DIRECTIONS[i]` 旋轉 60 度(以下方定義的旋轉
 * 公式)等於 `DIRECTIONS[(i+1)%6]`。六邊形六個角座標為
 * `4 * DIRECTIONS[i]`(i=0-5)。
 *
 * 六個三角形星角(星角索引 i,對應「星角 i」而非六邊形本身的角)附著於
 * 六邊形的第 i 條邊與第 (i+1)%6 條邊之間夾的區域,由下列參數化公式產生:
 *   pointCells(i) = { a*DIRECTIONS[i] + b*DIRECTIONS[(i+1)%6]
 *                      : a,b ∈ [1,4], a+b > 4 }
 * 此公式恰產生 10 個座標(16 組 (a,b) 組合中扣除 a+b<=4 的 6 組),且每個
 * 座標的 max(|x|,|y|,|z|) = a+b > 4,恆落於中央六邊形之外——推導與驗證見
 * research.md「棋盤以立方座標系統程式化產生」與本任務狀態報告 EVIDENCE。
 */
const ChineseCheckersRulesEngine = {
  /**
   * 六角格六個相鄰方向的立方座標單位向量,依序每個為前一個旋轉 60 度
   * (以 `(x,y,z) -> (-y,-z,-x)` 之六角格旋轉公式)。後續任務(移動、跳吃)
   * 須沿用此單一定義來源,不得重新定義不一致的複本(design.md
   * 「ChineseCheckersRulesEngine」Responsibilities 明確要求)。
   */
  DIRECTIONS: [
    { x: 1, y: -1, z: 0 },
    { x: 1, y: 0, z: -1 },
    { x: 0, y: 1, z: -1 },
    { x: -1, y: 1, z: 0 },
    { x: -1, y: 0, z: 1 },
    { x: 0, y: -1, z: 1 },
  ],

  /** 中央六邊形半徑(六角格步數)。 */
  _HEX_RADIUS: 4,

  /** 每個三角形星角的邊長(格數)。 */
  _POINT_SIZE: 4,

  /**
   * 產生標準 121 格星形棋盤:中央六邊形(61 格)聯集六個三角形星角
   * (各 10 格)。純函式,每次呼叫回傳新陣列(Requirement 1.1)。
   * @returns {{x:number,y:number,z:number}[]} 恰 121 個座標
   */
  generateBoardCells() {
    const cells = ChineseCheckersRulesEngine._generateHexagonCells();

    for (let cornerIndex = 0; cornerIndex < 6; cornerIndex++) {
      cells.push(...ChineseCheckersRulesEngine.getCornerPointCells(cornerIndex));
    }

    return cells;
  },

  /**
   * 產生中央六邊形(半徑 4)的全部座標:`max(|x|,|y|,|z|) <= 4` 之所有
   * 滿足 x+y+z=0 的座標,恰 61 格(3n^2+3n+1,n=4 時為 61)。
   * @returns {{x:number,y:number,z:number}[]}
   */
  _generateHexagonCells() {
    const cells = [];
    const n = ChineseCheckersRulesEngine._HEX_RADIUS;

    for (let x = -n; x <= n; x++) {
      for (let y = -n; y <= n; y++) {
        const z = -x - y;
        if (Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) <= n) {
          cells.push({ x, y, z });
        }
      }
    }

    return cells;
  },

  /**
   * 產生指定星角索引(0-5)所附著的三角形星角之全部 10 個座標
   * (Requirement 1.1, 1.3;供 `generateBoardCells` 與
   * `ChineseCheckersGameState.createInitialState` 共用的唯一分類來源,
   * 避免各自實作不一致的星角格判斷)。
   *
   * 星角 i 附著於六邊形角 `DIRECTIONS[i]*4` 與角 `DIRECTIONS[(i+1)%6]*4`
   * 之間所夾的邊,以 `a*DIRECTIONS[i] + b*DIRECTIONS[(i+1)%6]`
   * (a,b ∈ [1,_POINT_SIZE],a+b > _POINT_SIZE)參數化——見上方
   * ChineseCheckersRulesEngine 文件註解之推導。
   * @param {number} cornerIndex 星角索引(0-5)
   * @returns {{x:number,y:number,z:number}[]} 恰 10 個座標
   */
  getCornerPointCells(cornerIndex) {
    const n = ChineseCheckersRulesEngine._POINT_SIZE;
    const dirA = ChineseCheckersRulesEngine.DIRECTIONS[cornerIndex % 6];
    const dirB = ChineseCheckersRulesEngine.DIRECTIONS[(cornerIndex + 1) % 6];

    const cells = [];
    for (let a = 1; a <= n; a++) {
      for (let b = 1; b <= n; b++) {
        if (a + b <= n) continue;
        cells.push({
          x: a * dirA.x + b * dirB.x,
          y: a * dirA.y + b * dirB.y,
          z: a * dirA.z + b * dirB.z,
        });
      }
    }

    return cells;
  },
};

/**
 * ChineseCheckersAIEngine
 * 為 AI 補位席位以貪婪啟發式選擇走法(design.md「ChineseCheckersAIEngine」
 * 元件)。任務 1.1 範圍:僅建立空殼命名空間,實作為後續任務(4.1+)之職責。
 */
const ChineseCheckersAIEngine = {};

/**
 * ChineseCheckersUIController
 * 渲染星形棋盤、六色立體錐形棋子,處理使用者互動,串接其他元件
 * (design.md「ChineseCheckersUIController」元件)。任務 1.1 範圍:僅建立
 * 空殼命名空間,實作為後續任務(5.1+)之職責。
 */
const ChineseCheckersUIController = {};

/**
 * ChineseCheckersApp
 * 中國跳棋的對外整合入口,封裝其餘四個命名空間,提供
 * `window.ChineseCheckersApp.start(container, { onExit })` 供 `app.js`
 * `AppShell` 呼叫(design.md「ChineseCheckersApp」元件)。任務 1.1 範圍:
 * 僅建立空殼命名空間,尚未實作 `start` 亦未掛載至 `window`——依任務邊界,
 * `window.ChineseCheckersApp` 之全域掛載為任務 6.1 之職責,此處刻意不
 * 提前掛載,避免 `AppShell` 之存在性檢查在功能尚未完成時誤判「中國跳棋
 * 已可用」。
 */
const ChineseCheckersApp = {};

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    ChineseCheckersGameState,
    ChineseCheckersRulesEngine,
    ChineseCheckersAIEngine,
    ChineseCheckersUIController,
    ChineseCheckersApp,
  };
}
