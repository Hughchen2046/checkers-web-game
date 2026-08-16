/* ==========================================================================
   中國跳棋 Chinese Checkers - chineseCheckers.js
   命名空間骨架: ChineseCheckersGameState / ChineseCheckersRulesEngine /
   ChineseCheckersAIEngine / ChineseCheckersUIController / ChineseCheckersApp
   說明:比照 checkers.js/app.js 之既有慣例,本檔案以一般 <script>(非
   type="module")載入,不使用 ES import/export。在瀏覽器 <script> 標籤中
   執行時 `module` 為 undefined,檔案末端的匯出區塊為 no-op;在 Node.js
   (node --test / require)環境中則可讓測試檔案以
   require("./chineseCheckers.js") 取得各命名空間物件。
   任務 6.1:`ChineseCheckersApp.start(container, { onExit })` 已實作並掛載為
   `window.ChineseCheckersApp`(guarded by `typeof window !== "undefined"`,
   Node.js 下安全略過)。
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

  /**
   * 將 `cellKey` 產生的序列化字串解析回立方座標物件。與
   * `ChineseCheckersGameState.cellKey` 互為反函式,供本命名空間內部由
   * `state.cells` 的鍵值反推座標時使用(例如遍歷全盤尋找指定玩家的棋子)。
   * @param {string} key
   * @returns {{x:number,y:number,z:number}}
   */
  _parseCellKey(key) {
    const [x, y, z] = key.split(",").map(Number);
    return { x, y, z };
  },

  /**
   * 計算 `players` 陣列中下一位(依索引順序,含環繞)玩家的陣列索引
   * (任務 3.1/3.2:單步移動與跳吃鏈結束後皆須切換回合)。
   * @param {object} state ChineseCheckersGameState
   * @returns {number}
   */
  _nextPlayerIndex(state) {
    return (state.currentPlayerIndex + 1) % state.players.length;
  },

  /**
   * 計算指定棋子(座標 `coord`)六個方向中所有合法的單步移動
   * (Requirement 4.1-4.5;design.md「計算指定棋子的所有合法移動」之單步
   * 部分):目標格須存在於棋盤(`state.cells` 有該鍵)且目前為空。
   * @param {object} state ChineseCheckersGameState
   * @param {{x:number,y:number,z:number}} coord 棋子目前座標
   * @returns {{from:object,to:object,isJump:boolean}[]}
   */
  _simpleMovesFrom(state, coord) {
    const moves = [];
    for (const dir of ChineseCheckersRulesEngine.DIRECTIONS) {
      const to = { x: coord.x + dir.x, y: coord.y + dir.y, z: coord.z + dir.z };
      const toKey = ChineseCheckersGameState.cellKey(to);
      if (state.cells.has(toKey) && state.cells.get(toKey) === null) {
        moves.push({ from: coord, to, isJump: false });
      }
    }
    return moves;
  },

  /**
   * 計算指定棋子(座標 `coord`)六個方向中所有合法的跳吃走法(Requirement
   * 5.1;design.md「任意方向的跳吃(緊鄰格有棋子、且該方向再前一格為棋盤內
   * 的空格,不論被跳過棋子屬於哪一方)」):緊鄰格須存在棋盤內且有棋子
   * (不論屬於哪一方),且再前一格須存在於棋盤且為空。
   * @param {object} state ChineseCheckersGameState
   * @param {{x:number,y:number,z:number}} coord 棋子目前座標
   * @returns {{from:object,to:object,isJump:boolean}[]}
   */
  _jumpMovesFrom(state, coord) {
    const moves = [];
    for (const dir of ChineseCheckersRulesEngine.DIRECTIONS) {
      const mid = { x: coord.x + dir.x, y: coord.y + dir.y, z: coord.z + dir.z };
      const landing = { x: coord.x + dir.x * 2, y: coord.y + dir.y * 2, z: coord.z + dir.z * 2 };
      const midKey = ChineseCheckersGameState.cellKey(mid);
      const landingKey = ChineseCheckersGameState.cellKey(landing);
      const midOccupied = state.cells.has(midKey) && state.cells.get(midKey) !== null;
      const landingEmpty = state.cells.has(landingKey) && state.cells.get(landingKey) === null;
      if (midOccupied && landingEmpty) {
        moves.push({ from: coord, to: landing, isJump: true });
      }
    }
    return moves;
  },

  /**
   * 取得指定玩家目前所有合法走法(Requirement 4.1-4.5, 5.1, 5.5;
   * design.md Preconditions):若 `state.continuingPiece` 非 `null`
   * (連續跳吃中),僅回傳該棋子出發的跳吃走法(不含任何棋子的單步移動,
   * 亦不含其他棋子的走法);否則回傳指定玩家所有棋子的單步移動與跳吃走法
   * 之聯集(兩者並列,跳吃非強制,不排除單步移動)。
   * @param {object} state ChineseCheckersGameState
   * @param {number} playerIndex `PlayerSeat.index`(即棋子的 `playerIndex`)
   * @returns {{from:object,to:object,isJump:boolean}[]}
   */
  getLegalMoves(state, playerIndex) {
    if (state.continuingPiece !== null) {
      return ChineseCheckersRulesEngine._jumpMovesFrom(state, state.continuingPiece);
    }

    const moves = [];
    for (const [key, cell] of state.cells.entries()) {
      if (cell !== null && cell.playerIndex === playerIndex) {
        const coord = ChineseCheckersRulesEngine._parseCellKey(key);
        moves.push(...ChineseCheckersRulesEngine._simpleMovesFrom(state, coord));
        moves.push(...ChineseCheckersRulesEngine._jumpMovesFrom(state, coord));
      }
    }
    return moves;
  },

  /**
   * 套用一筆走法並回傳新的 `ChineseCheckersGameState`(不可變更新,不修改
   * 傳入的 `state`;Requirement 4.3, 5.2, 5.3, 5.4;design.md
   * Postconditions)。
   * - 單步移動:棋子移至 `to`,原位清空,`continuingPiece` 恆為 `null`,
   *   回合切換至下一方。
   * - 跳吃:棋子移至 `to`,原位清空;被跳過的棋子(`from`/`to` 中間那格)
   *   維持原狀、不移除、不改變(design.md 明確要求,亦是與西洋跳棋最主要
   *   的規則差異)。落點若仍有合法連續跳吃(以該棋子新位置重新計算),則
   *   設定 `continuingPiece` 為新位置且不切換回合;否則清空
   *   `continuingPiece` 並切換回合。
   * @param {object} state ChineseCheckersGameState
   * @param {{from:object,to:object,isJump:boolean}} move
   * @returns {object} 新的 ChineseCheckersGameState
   */
  applyMove(state, move) {
    const fromKey = ChineseCheckersGameState.cellKey(move.from);
    const toKey = ChineseCheckersGameState.cellKey(move.to);

    const newCells = new Map(state.cells);
    const piece = newCells.get(fromKey);
    newCells.set(fromKey, null);
    newCells.set(toKey, piece);

    let continuingPiece = null;
    let currentPlayerIndex = state.currentPlayerIndex;

    if (move.isJump) {
      const stateAfterMove = { ...state, cells: newCells };
      const furtherJumps = ChineseCheckersRulesEngine._jumpMovesFrom(stateAfterMove, move.to);
      if (furtherJumps.length > 0) {
        continuingPiece = move.to;
        // 連續跳吃中,回合不切換(同一玩家可繼續此棋子的跳吃或主動結束)。
      } else {
        currentPlayerIndex = ChineseCheckersRulesEngine._nextPlayerIndex(state);
      }
    } else {
      currentPlayerIndex = ChineseCheckersRulesEngine._nextPlayerIndex(state);
    }

    return {
      ...state,
      cells: newCells,
      currentPlayerIndex,
      selected: null,
      continuingPiece,
    };
  },

  /**
   * 玩家主動選擇不繼續連續跳吃時呼叫(Requirement 5.4, 5.5;design.md
   * Service Interface):僅可在 `state.continuingPiece` 非 `null` 時呼叫
   * (由呼叫端保證);清空 `continuingPiece` 並切換回合至下一方。不可變
   * 更新,不修改傳入的 `state`。
   * @param {object} state ChineseCheckersGameState
   * @returns {object} 新的 ChineseCheckersGameState
   */
  endTurnWithoutFurtherJump(state) {
    return {
      ...state,
      selected: null,
      continuingPiece: null,
      currentPlayerIndex: ChineseCheckersRulesEngine._nextPlayerIndex(state),
    };
  },

  /**
   * 判斷指定玩家席位是否已將其全部棋子移動至自己的 `targetCorner` 十格內
   * (Requirement 7.1 之判定條件,供 `isGameOver`/`getWinner` 共用的唯一
   * 判斷邏輯來源,不重複實作)。棋子從不被移除(design.md),故「全部棋子」
   * 即目前盤面上 `playerIndex` 等於該玩家 `index` 的棋子總數。
   * @param {object} state ChineseCheckersGameState
   * @param {object} player PlayerSeat
   * @returns {boolean}
   */
  _isPlayerFullyHome(state, player) {
    const targetKeys = new Set(
      ChineseCheckersRulesEngine.getCornerPointCells(player.targetCorner).map(
        ChineseCheckersGameState.cellKey
      )
    );

    let totalPieces = 0;
    let piecesHome = 0;
    for (const [key, cell] of state.cells.entries()) {
      if (cell !== null && cell.playerIndex === player.index) {
        totalPieces++;
        if (targetKeys.has(key)) {
          piecesHome++;
        }
      }
    }

    return totalPieces > 0 && piecesHome === totalPieces;
  },

  /**
   * 判斷對局是否已結束(任一方全部棋子皆位於其 `targetCorner` 十格內;
   * Requirement 7.1)。
   * @param {object} state ChineseCheckersGameState
   * @returns {boolean}
   */
  isGameOver(state) {
    return state.players.some((player) =>
      ChineseCheckersRulesEngine._isPlayerFullyHome(state, player)
    );
  },

  /**
   * 回傳勝方在 `state.players` 陣列中的索引(design.md「number | null;
   * players 陣列索引」),若尚無任何一方達成勝利條件則回傳 `null`。若構造
   * 出多方同時達成條件的狀態(實際對局中不會發生,因每次僅一方移動一
   * 子),依 `state.players` 陣列順序回傳最先出現者,以此作為決定性的
   * tie-break 規則(Requirement 7.4「最早完成的一方」在單步逐一推進的
   * 實際對局中天然成立;此處為構造測試情境提供確定性的一致行為)。
   * @param {object} state ChineseCheckersGameState
   * @returns {number|null}
   */
  getWinner(state) {
    const winnerArrayIndex = state.players.findIndex((player) =>
      ChineseCheckersRulesEngine._isPlayerFullyHome(state, player)
    );
    return winnerArrayIndex === -1 ? null : winnerArrayIndex;
  },
};

/**
 * ChineseCheckersAIEngine
 * 為 AI 補位席位以貪婪啟發式選擇走法(design.md「ChineseCheckersAIEngine」
 * 元件,Requirement 8.1-8.4)。任務 4.1 範圍:距離啟發式評分函式與
 * `selectMove(state, playerIndex)`。不直接操作 DOM,不修改傳入的 `state`
 * (design.md Invariants)。
 */
const ChineseCheckersAIEngine = {
  /**
   * 各星角(0-5)之「中心代表點」快取(以立方座標之非整數平均值表示,計算
   * 距離時仍可套用標準六角格距離公式,不要求代表點本身為棋盤上的合法格)。
   * 代表點選擇:該星角 10 個格子的立方座標「質心」(centroid)——選擇質心
   * 而非「星角內任一最近格」的理由(CONCERNS 亦有說明):質心對星角內
   * 10 格的位置一視同仁,不偏向星角邊緣的特定格子,且計算方式單純、與
   * `getCornerPointCells` 的唯一產生來源保持一致,不需另行決定「哪一格
   * 最具代表性」。以 `cornerIndex` 為鍵延遲計算並快取,避免重複計算。
   */
  _targetCenterCache: {},

  /**
   * 計算並快取指定星角索引(0-5)的中心代表點(見 `_targetCenterCache`
   * 文件說明)。
   * @param {number} cornerIndex 星角索引(0-5)
   * @returns {{x:number,y:number,z:number}}
   */
  _targetCenter(cornerIndex) {
    if (ChineseCheckersAIEngine._targetCenterCache[cornerIndex]) {
      return ChineseCheckersAIEngine._targetCenterCache[cornerIndex];
    }

    const cells = ChineseCheckersRulesEngine.getCornerPointCells(cornerIndex);
    const sum = cells.reduce(
      (acc, c) => ({ x: acc.x + c.x, y: acc.y + c.y, z: acc.z + c.z }),
      { x: 0, y: 0, z: 0 }
    );
    const center = { x: sum.x / cells.length, y: sum.y / cells.length, z: sum.z / cells.length };
    ChineseCheckersAIEngine._targetCenterCache[cornerIndex] = center;
    return center;
  },

  /**
   * 標準六角格立方座標距離公式:`(|dx| + |dy| + |dz|) / 2`。`b` 不要求為
   * 棋盤上的合法格(用於與 `_targetCenter` 之非整數質心比較),公式對任意
   * 滿足 x+y+z=0 的座標皆成立,質心座標亦滿足此條件(各分量之和為 0 的
   * 座標平均值仍滿足和為 0)。
   * @param {{x:number,y:number,z:number}} a
   * @param {{x:number,y:number,z:number}} b
   * @returns {number}
   */
  _hexDistance(a, b) {
    return (Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.z - b.z)) / 2;
  },

  /**
   * 計算指定座標與其所屬玩家 `targetCorner` 中心代表點的距離,作為「該棋子
   * 距離到家還有多遠」的推進度量(距離越小代表越接近目標)。
   * @param {{x:number,y:number,z:number}} coord
   * @param {number} targetCorner 星角索引(0-5)
   * @returns {number}
   */
  _distanceToTarget(coord, targetCorner) {
    return ChineseCheckersAIEngine._hexDistance(coord, ChineseCheckersAIEngine._targetCenter(targetCorner));
  },

  /**
   * 為指定玩家在目前狀態下選擇一個走法(design.md Service Interface;
   * Requirement 8.1, 8.2, 8.4)。
   *
   * 演算法(貪婪啟發式,見 research.md「AI 補位採用貪婪啟發式」決策):
   * 1. 取得 `RulesEngine.getLegalMoves(state, playerIndex)`;若為空陣列,
   *    回傳 `null`(design.md Postconditions 之防禦性情境,理論上不應發生)。
   * 2. 對每個候選走法計算「推進量」= 移動前(`move.from`)與目標中心的距離
   *    減去移動後(`move.to`)與目標中心的距離(正值代表推進,負值代表
   *    後退)。選擇推進量最大的走法(同分時取先出現者,確保決定性行為)。
   * 3. 若 `state.continuingPiece` 非 `null`(連續跳吃鏈中,任務 3.2 已確認
   *    跳吃鏈不會自然耗盡,見 tasks.md「Implementation Notes」——棋子幾乎
   *    必然可「反向跳回」剛離開的空格),`getLegalMoves` 僅回傳該棋子的
   *    後續跳吃選項:僅當最佳跳吃走法的推進量嚴格大於 0(即真的讓棋子淨
   *    推進,而非反向跳回或原地打轉的中性/後退走法)才回傳該走法;否則
   *    回傳字面值 `"end-turn"`,交由呼叫端呼叫
   *    `RulesEngine.endTurnWithoutFurtherJump`。
   *
   * 不修改傳入的 `state`(design.md Invariants):僅讀取 `state`,未對其
   * 任何欄位或巢狀結構(包含 `state.cells`)進行寫入。
   * @param {object} state ChineseCheckersGameState
   * @param {number} playerIndex `PlayerSeat.index`
   * @returns {{from:object,to:object,isJump:boolean}|"end-turn"|null}
   */
  selectMove(state, playerIndex) {
    const legalMoves = ChineseCheckersRulesEngine.getLegalMoves(state, playerIndex);
    if (legalMoves.length === 0) {
      return null;
    }

    const player = state.players.find((p) => p.index === playerIndex);
    const targetCorner = player.targetCorner;

    let bestMove = null;
    let bestImprovement = -Infinity;
    for (const move of legalMoves) {
      const distanceBefore = ChineseCheckersAIEngine._distanceToTarget(move.from, targetCorner);
      const distanceAfter = ChineseCheckersAIEngine._distanceToTarget(move.to, targetCorner);
      const improvement = distanceBefore - distanceAfter;
      if (improvement > bestImprovement) {
        bestImprovement = improvement;
        bestMove = move;
      }
    }

    if (state.continuingPiece !== null && bestImprovement <= 0) {
      return "end-turn";
    }

    return bestMove;
  },
};

/**
 * ChineseCheckersUIController
 * 渲染星形棋盤、六色立體錐形棋子,處理使用者互動,串接其他元件
 * (design.md「ChineseCheckersUIController」元件)。
 *
 * 任務 5.1/5.2 範圍:立方座標轉像素座標、`buildRenderModel`(純函式)、
 * `render`(DOM 寫入薄層)、人數/席位選擇 UI 與其純函式輔助
 * (`_buildHumanSeatsList`)。比照 `checkers.js` 之
 * `UIController.buildRenderModel`/`render` 拆分慣例:渲染邏輯拆為
 * 「純資料轉換」與「薄 DOM 寫入層」兩層,前者可在 Node(node --test)下
 * 完整測試,後者無法自動化測試(專案未安裝 jsdom/puppeteer,詳見
 * tests/chineseCheckersUIRender.test.js 開頭註解),僅能以人工檢視程式碼
 * 與實際瀏覽器開啟確認(任務 7.2 之職責)。
 *
 * 點擊互動(選子、移動、AI 回合、勝負顯示與重新開局)為任務 5.3-5.5 之
 * 職責,本任務刻意不實作,僅確保 `buildRenderModel` 正確反映已存在的
 * `state.selected` 欄位(design.md 型別已定義該欄位,設定它的點擊處理器
 * 屬於後續任務)。
 */
const ChineseCheckersUIController = {
  /**
   * 六色棋子顏色 → CSS class 名稱後綴的對應(供 `render` 套用
   * `piece.<color>` class,樣式定義於 style.css)。與
   * `ChineseCheckersGameState._COLORS` 使用相同的字串值,不重新定義一份
   * 不一致的顏色清單。
   */
  _PIECE_COLOR_LABELS: {
    red: "紅方",
    blue: "藍方",
    yellow: "黃方",
    green: "綠方",
    purple: "紫方",
    orange: "橙方",
  },

  /**
   * 立方座標轉像素座標(pointy-top 六角格版面配置),直接採用 design.md
   * 之公式:`pixelX = size * (3/2 * x)`、
   * `pixelY = size * (sqrt(3)/2 * x + sqrt(3) * z)`。
   *
   * 驗證(供審查者核對):以 `ChineseCheckersRulesEngine.DIRECTIONS` 之
   * 六個相鄰方向向量與 121 格棋盤全集代入本公式,任兩相異立方座標皆得到
   * 相異的像素位置,且相鄰格之間的像素距離明顯小於六邊形角與中心之間的
   * 距離(見 tests/chineseCheckersUIRender.test.js 的
   * `cubeToPixel` 相關測試),確認此為合法且不坍縮的標準六角格投影
   * (與 Red Blob Games 之 cube-to-pixel pointy-top 慣例一致)。未偏離
   * design.md,故不另外調整公式。
   * @param {{x:number,y:number,z:number}} coord
   * @param {number} [size=32] 六角格「半徑」像素值,決定格子間距
   * @returns {{x:number,y:number}}
   */
  cubeToPixel(coord, size = 32) {
    const pixelX = size * (1.5 * coord.x);
    const pixelY = size * ((Math.sqrt(3) / 2) * coord.x + Math.sqrt(3) * coord.z);
    return { x: pixelX, y: pixelY };
  },

  /**
   * 依 `playerIndex` 找出對應的 `PlayerSeat`(供 `buildRenderModel` 查詢
   * 棋子顏色)。
   * @param {object} state ChineseCheckersGameState
   * @param {number} playerIndex
   * @returns {object|undefined} PlayerSeat
   */
  _findPlayer(state, playerIndex) {
    return state.players.find((p) => p.index === playerIndex);
  },

  /**
   * 將 `ChineseCheckersGameState` 轉換為純資料的渲染描述,不觸碰 DOM
   * (design.md「Integration Notes」、比照 checkers.js 慣例)。
   * @param {object} state ChineseCheckersGameState
   * @returns {{
   *   cells: {coord:{x:number,y:number,z:number}, key:string, pixel:{x:number,y:number}, piece:({playerIndex:number,color:string}|null), isSelected:boolean}[],
   *   turnText: string,
   *   currentPlayerColor: string,
   *   resultText: string
   * }}
   */
  buildRenderModel(state) {
    const cells = [];
    const effectiveSelected = ChineseCheckersUIController._effectiveSelected(state);
    const legalTargetKeys = ChineseCheckersUIController._legalTargetKeySet(state);

    for (const [key, cell] of state.cells.entries()) {
      const coord = ChineseCheckersRulesEngine._parseCellKey(key);
      const pixel = ChineseCheckersUIController.cubeToPixel(coord);
      const isSelected = Boolean(
        effectiveSelected &&
          effectiveSelected.x === coord.x &&
          effectiveSelected.y === coord.y &&
          effectiveSelected.z === coord.z
      );
      const isLegalTarget = legalTargetKeys.has(key);

      let piece = null;
      if (cell !== null) {
        const player = ChineseCheckersUIController._findPlayer(state, cell.playerIndex);
        piece = { playerIndex: cell.playerIndex, color: player ? player.color : null };
      }

      cells.push({ coord, key, pixel, piece, isSelected, isLegalTarget });
    }

    const currentPlayer = state.players[state.currentPlayerIndex];
    const currentPlayerColor = currentPlayer ? currentPlayer.color : null;
    const isGameOver = state.status !== "in-progress";
    const canEndTurn = Boolean(
      state.continuingPiece !== null &&
        currentPlayer &&
        !currentPlayer.isAI &&
        !isGameOver
    );

    return {
      cells,
      turnText: ChineseCheckersUIController._turnText(currentPlayerColor),
      currentPlayerColor,
      resultText: ChineseCheckersUIController._resultText(state.status, state.players),
      canEndTurn,
      isGameOver,
    };
  },

  /**
   * 計算目前「有效選取」座標(任務 5.3):`RulesEngine.applyMove` 執行跳吃
   * 後會清空 `state.selected`(見其實作),改以 `state.continuingPiece`
   * 標示連續跳吃中鎖定的棋子——對渲染與點擊判斷而言,`continuingPiece`
   * 非 `null` 時應等同於「目前選取的棋子」。此為 `buildRenderModel`(高亮/
   * 合法目標)與 `handleCellClick`(判斷可點擊目標)共用的唯一來源,避免
   * 兩處各自實作不一致的判斷。
   * @param {object} state ChineseCheckersGameState
   * @returns {{x:number,y:number,z:number}|null}
   */
  _effectiveSelected(state) {
    return state.continuingPiece !== null ? state.continuingPiece : state.selected;
  },

  /**
   * 計算目前有效選取棋子的所有合法移動目標格鍵值集合(Requirement 6.1-6.4;
   * 任務 5.3,比照 `checkers.js` `_legalTargetKeySet` 之既有模式,唯讀取
   * 本功能自己的 `RulesEngine.getLegalMoves`,不重新實作規則判斷)。
   * `state.continuingPiece` 非 `null` 時,`RulesEngine.getLegalMoves` 已
   * 僅回傳該棋子的跳吃走法(見其實作),此處的 `from` 過濾在該情境下為
   * 保護性冗餘,不影響結果。
   * @param {object} state ChineseCheckersGameState
   * @returns {Set<string>}
   */
  _legalTargetKeySet(state) {
    const keys = new Set();
    const effectiveSelected = ChineseCheckersUIController._effectiveSelected(state);
    if (!effectiveSelected) return keys;

    const currentPlayer = state.players[state.currentPlayerIndex];
    if (!currentPlayer) return keys;

    const legalMoves = ChineseCheckersRulesEngine.getLegalMoves(state, currentPlayer.index);
    const movesFromSelected = legalMoves.filter((m) =>
      ChineseCheckersUIController._coordsEqual(m.from, effectiveSelected)
    );

    for (const move of movesFromSelected) {
      keys.add(ChineseCheckersGameState.cellKey(move.to));
    }

    return keys;
  },

  /**
   * 比較兩個立方座標是否相同(任一為 `null`/`undefined` 時視為不相等)。
   * 供 `handleCellClick`/`_legalTargetKeySet`/`buildRenderModel` 共用,避免
   * 各自重複撰寫逐欄位比較邏輯。
   * @param {{x:number,y:number,z:number}|null} a
   * @param {{x:number,y:number,z:number}|null} b
   * @returns {boolean}
   */
  _coordsEqual(a, b) {
    return Boolean(a && b && a.x === b.x && a.y === b.y && a.z === b.z);
  },

  /**
   * 依目前回合方顏色產生回合指示文字(Requirement 1.4, 9.1)。
   * @param {string|null} color
   * @returns {string}
   */
  _turnText(color) {
    if (!color) return "";
    const label = ChineseCheckersUIController._PIECE_COLOR_LABELS[color] || color;
    return `${label}回合`;
  },

  /**
   * 依 `state.status` 產生對局結束訊息文字(Requirement 7.1, 7.2, 7.3)。
   * 對局進行中(`"in-progress"`)回傳空字串。
   * @param {"in-progress"|{winner:number}} status
   * @param {object[]} players
   * @returns {string}
   */
  _resultText(status, players) {
    if (status === "in-progress" || !status) return "";
    const winner = players[status.winner];
    const label = winner ? ChineseCheckersUIController._PIECE_COLOR_LABELS[winner.color] || winner.color : "";
    return `${label}獲勝!`;
  },

  /**
   * 將人數/席位選擇 UI 的席位切換表示(以星角索引為鍵、布林值代表是否為
   * 真人的物件,例如 `{0: true, 3: false}`)轉換為
   * `ChineseCheckersGameState.createInitialState` 所需的
   * `humanSeats`(真人星角索引陣列)。純函式,不觸碰 DOM,供
   * `_onConfirmSeatSelection`(DOM 薄層)與測試共用。
   * @param {2|4|6} playerCount
   * @param {Object<number,boolean>} seatToggles 以星角索引(字串或數字鍵
   *   皆可,物件鍵一律為字串)對應是否為真人的布林值
   * @returns {number[]} 真人星角索引陣列
   */
  _buildHumanSeatsList(playerCount, seatToggles) {
    const activeCorners = ChineseCheckersGameState._CORNERS_BY_PLAYER_COUNT[playerCount];
    return activeCorners.filter((cornerIndex) => Boolean(seatToggles[cornerIndex]));
  },

  /** 對應 index.html 中中國跳棋子樹的容器/顯示元素 id。 */
  _DOM_IDS: {
    app: "chinese-checkers-app",
  },

  /**
   * 目前渲染所依據的 GameState(供任務 5.3+ 的點擊事件處理器讀取)。
   */
  _state: null,

  /**
   * 目前重新開局(退出)回呼(design.md「重新開局時呼叫 `options.onExit`」;
   * 任務 5.5)。由 `setExitHandler` 設置;`ChineseCheckersApp.start`(任務
   * 6.1)之職責是在啟動時提供真正的 `onExit`。此任務範圍內預設為 `null`,
   * `_onRestartClick` 於未設置時安全地 no-op,不丟出例外。
   */
  _onExit: null,

  /**
   * 設置重新開局時應呼叫的退出回呼(Requirement 2.4;任務 5.5)。非函式
   * (含 `undefined`/`null`)時視為清空,回復預設安全 no-op 行為。
   * @param {Function|null|undefined} onExit
   */
  setExitHandler(onExit) {
    ChineseCheckersUIController._onExit = typeof onExit === "function" ? onExit : null;
  },

  /**
   * 互動鎖定旗標(比照 `checkers.js` 之 `_aiThinking` 慣例;任務 5.4):
   * 電腦連續回合計算期間為 `true`,`_onCellClick`/`_onEndTurnClick` 應忽略
   * 此期間的所有點擊(Requirement 8.3:電腦計算走法期間玩家操作棋盤無
   * 效果)。
   */
  _aiThinking: false,

  /**
   * 套用一筆走法並在套用後檢查對局是否結束(Requirement 7.1;任務 5.5)。
   * `RulesEngine.applyMove` 本身不修改 `status`(規則引擎不負責「反映至
   * status」,此為 `UIController` 職責,design.md「ChineseCheckersGameState」
   * 之 `status` 型別與 `RulesEngine.applyMove` 文件皆未提及其會設置
   * `status`)。若套用後任一方已全數抵達目標星角,設定
   * `status: {winner: <players 陣列索引>}`;否則維持套用後的狀態不變
   * (含正確的 `continuingPiece`/`selected`/`currentPlayerIndex`)。
   * 供 `handleCellClick`(真人走法)與 `runAiTurns`(電腦走法)共用,確保
   * 兩種行動來源皆一致地反映對局結束(比照 `checkers.js`
   * `_applyMoveAndUpdateStatus` 之既有模式)。
   * @param {object} state ChineseCheckersGameState(呼叫前 `state.status`
   *   恆為 `"in-progress"`)
   * @param {{from:object,to:object,isJump:boolean}} move
   * @returns {object} 新的 ChineseCheckersGameState
   */
  _applyMoveAndUpdateStatus(state, move) {
    const movedState = ChineseCheckersRulesEngine.applyMove(state, move);
    if (ChineseCheckersRulesEngine.isGameOver(movedState)) {
      return { ...movedState, status: { winner: ChineseCheckersRulesEngine.getWinner(movedState) } };
    }
    return movedState;
  },

  /**
   * 純函式:依目前 GameState 與玩家點擊的座標,串接 RulesEngine 判斷應如何
   * 更新狀態,不觸碰 DOM(任務 5.3,比照 `checkers.js` `handleSquareClick`
   * 之既有拆分模式:純資料轉換與薄 DOM 寫入層分離)。
   *
   * 規則(依 design.md UIController 職責與 Requirement 4.1-4.5, 5.3-5.5,
   * 6.1-6.4, 9.2):
   *   1. `position` 不是棋盤內的合法座標(`state.cells` 無該鍵)-> 不改變
   *      狀態,回傳原 `state`。
   *   2. 對局已分出勝負(`state.status !== "in-progress"`)-> 不改變狀態
   *      (Requirement 7.2)。
   *   3. 尚未輪到真人玩家(目前席位為 AI)-> 不改變狀態(架構上的雙重保障,
   *      比照 `checkers.js` 對 AI 操作方棋子之防護;正常流程下
   *      `_aiThinking` 鎖定已於 DOM 薄層阻擋此情境)。
   *   4. 若有「有效選取」棋子(`_effectiveSelected`,涵蓋 `continuingPiece`
   *      連續跳吃鎖定的情況)且點擊座標為該棋子的合法移動目標之一(以
   *      `RulesEngine.getLegalMoves` 過濾 `from` 等於有效選取座標判斷)->
   *      呼叫 `_applyMoveAndUpdateStatus` 套用走法並回傳新狀態。
   *   5. 若 `state.continuingPiece` 非 `null`(連續跳吃中)且上一步未命中
   *      合法目標 -> 不改變狀態(僅該棋子的跳吃目標格可點擊,不可另選其他
   *      棋子;Requirement 5.3 之限制)。
   *   6. 點擊的格子含有屬於目前玩家的棋子,且該棋子至少有一個合法走法
   *      -> 選取該棋子(`selected` 設為點擊座標)。
   *   7. 其餘情況(對方棋子、空格且無有效選取、或己方棋子但無合法走法)
   *      -> 不改變狀態。
   * 未改變狀態時一律回傳傳入的同一個 `state` 物件參照,方便呼叫端判斷是否
   * 需要重新渲染。
   * @param {object} state ChineseCheckersGameState
   * @param {{x:number,y:number,z:number}|null} position 玩家點擊的立方座標
   * @returns {object} 新的 ChineseCheckersGameState,或未改變時回傳原 `state`
   */
  handleCellClick(state, position) {
    if (!position) return state;
    const key = ChineseCheckersGameState.cellKey(position);
    if (!state.cells.has(key)) return state;

    if (state.status !== "in-progress") return state;

    const currentPlayer = state.players[state.currentPlayerIndex];
    if (!currentPlayer || currentPlayer.isAI) return state;

    const effectiveSelected = ChineseCheckersUIController._effectiveSelected(state);
    const legalMoves = ChineseCheckersRulesEngine.getLegalMoves(state, currentPlayer.index);

    if (effectiveSelected) {
      const movesFromSelected = legalMoves.filter((m) =>
        ChineseCheckersUIController._coordsEqual(m.from, effectiveSelected)
      );
      const matchingMove = movesFromSelected.find((m) =>
        ChineseCheckersUIController._coordsEqual(m.to, position)
      );

      if (matchingMove) {
        return ChineseCheckersUIController._applyMoveAndUpdateStatus(state, matchingMove);
      }
    }

    if (state.continuingPiece !== null) {
      // 連續跳吃中,僅 continuingPiece 的跳吃目標格可點擊(上方已檢查並
      // 未命中),不可另選其他棋子。
      return state;
    }

    const clickedCell = state.cells.get(key);
    if (clickedCell && clickedCell.playerIndex === currentPlayer.index) {
      const movesForClicked = legalMoves.filter((m) =>
        ChineseCheckersUIController._coordsEqual(m.from, position)
      );
      if (movesForClicked.length === 0) return state;
      return { ...state, selected: position };
    }

    return state;
  },

  /**
   * 純函式:自目前 AI 席位起,重複呼叫 `AIEngine.selectMove` 並套用,直到
   * 控制權回到真人席位或對局結束為止(任務 5.4)。此迴圈天然同時涵蓋兩種
   * 情境:(a) 單一 AI 席位自己的連續跳吃鏈(`AIEngine.selectMove` 在
   * `continuingPiece` 情境下持續回傳跳吃走法,直到其判斷該回自行結束並
   * 回傳 `"end-turn"`);(b) 連續多個 AI 席位相鄰行動(某 AI 席位結束回合
   * 後,`currentPlayerIndex` 切換至下一席位,若該席位仍為 AI,迴圈直接
   * 繼續驅動,不需外部重新呼叫)。
   *
   * 依 tasks.md「Implementation Notes」之既有教訓:跳吃鏈不會因為「已無
   * 更多合法跳吃」而自然耗盡(被跳過的棋子永不移除,幾乎必然可跳回),故
   * `RulesEngine.endTurnWithoutFurtherJump` 是結束連續跳吃的唯一權威方式。
   * 本函式因此不依賴/假設 `AIEngine.selectMove` 會回傳空合法走法集合來
   * 結束跳吃鏈,而是明確處理其 `"end-turn"` 回傳值。
   *
   * 規則(Requirement 8.1, 8.2, 8.4):
   *   1. 若目前席位非 AI,或 `state.status !== "in-progress"` -> no-op,
   *      回傳原 `state` 物件參照。
   *   2. 否則重複:呼叫 `AIEngine.selectMove(currentState, 目前席位.index)`。
   *      - 回傳一筆 Move -> 透過 `_applyMoveAndUpdateStatus` 套用(與
   *        `handleCellClick` 共用同一邏輯,確保電腦此步走法本身若已導致
   *        對局結束也會正確設定 `status`)。
   *      - 回傳字面值 `"end-turn"` -> 呼叫
   *        `RulesEngine.endTurnWithoutFurtherJump` 結束該席位的連續跳吃並
   *        切換回合。
   *      - 回傳 `null`(理論上不應發生的防禦性分支,design.md「AI Edge
   *        Cases」)-> 視同 `"end-turn"` 處理,避免無限等待/掛起
   *        (Requirement 8.4:略過該席位、交還回合,不得中斷對局)。
   *   3. 迴圈結束條件:套用後,若目前席位仍為 AI 且 `status` 仍為
   *      `"in-progress"`,回到步驟 2 繼續;否則(輪到真人席位,或對局已
   *      結束)迴圈結束。
   * 全程不修改傳入的 `state`(不可變更新,`RulesEngine.applyMove`/
   * `endTurnWithoutFurtherJump` 皆已回傳全新狀態物件,此函式僅在其上疊加
   * 不可變的物件展開)。
   * @param {object} state ChineseCheckersGameState
   * @returns {object} 新的 ChineseCheckersGameState,或未改變時回傳原 `state`
   */
  runAiTurns(state) {
    const isAiTurn = (s) => {
      const player = s.players[s.currentPlayerIndex];
      return Boolean(player && player.isAI);
    };

    if (state.status !== "in-progress" || !isAiTurn(state)) {
      return state;
    }

    let currentState = state;

    while (currentState.status === "in-progress" && isAiTurn(currentState)) {
      const currentPlayer = currentState.players[currentState.currentPlayerIndex];
      const move = ChineseCheckersAIEngine.selectMove(currentState, currentPlayer.index);

      if (move === "end-turn" || move === null) {
        currentState = ChineseCheckersRulesEngine.endTurnWithoutFurtherJump(currentState);
      } else {
        currentState = ChineseCheckersUIController._applyMoveAndUpdateStatus(currentState, move);
      }
    }

    return currentState;
  },

  /**
   * DOM 寫入層(薄層,不含渲染邏輯本身):依 `buildRenderModel` 產生的純
   * 資料建立/更新棋盤格、棋子與回合指示文字的實際 DOM 元素。無法在 Node
   * (node --test)下自動化測試,人工檢視程式碼與瀏覽器人工驗證作為驗證
   * 方式(詳見狀態報告 CONCERNS,任務 7.2 之職責)。
   * @param {object} state ChineseCheckersGameState
   * @param {HTMLElement} container 渲染目標容器(`#chinese-checkers-app`
   *   或其子元素)
   */
  render(state, container) {
    ChineseCheckersUIController._state = state;
    const model = ChineseCheckersUIController.buildRenderModel(state);

    let boardWrapper = container.querySelector(".chinese-checkers-board-wrapper");
    if (!boardWrapper) {
      boardWrapper = document.createElement("div");
      boardWrapper.className = "chinese-checkers-board-wrapper";

      const turnEl = document.createElement("p");
      turnEl.className = "chinese-checkers-turn-indicator";
      boardWrapper.appendChild(turnEl);

      const resultEl = document.createElement("p");
      resultEl.className = "chinese-checkers-result-message";
      boardWrapper.appendChild(resultEl);

      const controlsEl = document.createElement("div");
      controlsEl.className = "cc-controls";

      const endTurnBtn = document.createElement("button");
      endTurnBtn.type = "button";
      endTurnBtn.className = "cc-end-turn-button";
      endTurnBtn.textContent = "結束回合";
      endTurnBtn.addEventListener("click", () => {
        ChineseCheckersUIController._onEndTurnClick(container);
      });
      controlsEl.appendChild(endTurnBtn);

      const restartBtn = document.createElement("button");
      restartBtn.type = "button";
      restartBtn.className = "cc-restart-button";
      restartBtn.textContent = "重新開局";
      restartBtn.addEventListener("click", () => {
        ChineseCheckersUIController._onRestartClick();
      });
      controlsEl.appendChild(restartBtn);

      boardWrapper.appendChild(controlsEl);

      const viewportControlsEl = document.createElement("div");
      viewportControlsEl.className = "cc-viewport-controls";

      const zoomOutBtn = document.createElement("button");
      zoomOutBtn.type = "button";
      zoomOutBtn.className = "cc-zoom-out";
      zoomOutBtn.textContent = "−";
      zoomOutBtn.title = "縮小棋盤";
      if (typeof zoomOutBtn.setAttribute === "function") {
        zoomOutBtn.setAttribute("aria-label", "縮小棋盤");
      }
      viewportControlsEl.appendChild(zoomOutBtn);

      const zoomStatusEl = document.createElement("span");
      zoomStatusEl.className = "cc-zoom-status";
      if (typeof zoomStatusEl.setAttribute === "function") {
        zoomStatusEl.setAttribute("aria-live", "polite");
      }
      viewportControlsEl.appendChild(zoomStatusEl);

      const zoomInBtn = document.createElement("button");
      zoomInBtn.type = "button";
      zoomInBtn.className = "cc-zoom-in";
      zoomInBtn.textContent = "+";
      zoomInBtn.title = "放大棋盤";
      if (typeof zoomInBtn.setAttribute === "function") {
        zoomInBtn.setAttribute("aria-label", "放大棋盤");
      }
      viewportControlsEl.appendChild(zoomInBtn);

      const fitBtn = document.createElement("button");
      fitBtn.type = "button";
      fitBtn.className = "cc-zoom-fit";
      fitBtn.textContent = "顯示全盤";
      viewportControlsEl.appendChild(fitBtn);

      const panHintEl = document.createElement("span");
      panHintEl.className = "cc-pan-hint";
      panHintEl.textContent = "放大後可拖曳查看棋盤";
      viewportControlsEl.appendChild(panHintEl);
      boardWrapper.appendChild(viewportControlsEl);

      // 棋盤保留 900px 座標系統，縮放只套用在視覺層。stage 的實際尺寸會
      // 跟著比例變化，讓外層 viewport 能正確地水平及垂直捲動。
      const boardScrollEl = document.createElement("div");
      boardScrollEl.className = "cc-board-scroll";

      const boardStageEl = document.createElement("div");
      boardStageEl.className = "cc-board-stage";

      const boardEl = document.createElement("div");
      boardEl.className = "chinese-checkers-board";
      boardStageEl.appendChild(boardEl);
      boardScrollEl.appendChild(boardStageEl);
      boardWrapper.appendChild(boardScrollEl);

      container.appendChild(boardWrapper);

      const applyScale = (nextScale, keepCenter = true) => {
        const oldScale = Number(boardScrollEl.dataset.scale) || 1;
        const clientWidth = Number(boardScrollEl.clientWidth) || 0;
        const clientHeight = Number(boardScrollEl.clientHeight) || 0;
        const centerX = (Number(boardScrollEl.scrollLeft) + clientWidth / 2) / oldScale;
        const centerY = (Number(boardScrollEl.scrollTop) + clientHeight / 2) / oldScale;
        const scale = Math.min(1.4, Math.max(0.3, nextScale));

        boardScrollEl.dataset.scale = String(scale);
        boardStageEl.style.width = `${900 * scale}px`;
        boardStageEl.style.height = `${900 * scale}px`;
        boardEl.style.transform = `scale(${scale})`;
        zoomStatusEl.textContent = `${Math.round(scale * 100)}%`;

        if (keepCenter && clientWidth > 0) {
          boardScrollEl.scrollLeft = Math.max(0, centerX * scale - clientWidth / 2);
          boardScrollEl.scrollTop = Math.max(0, centerY * scale - clientHeight / 2);
        }
      };

      const fitBoard = () => {
        const availableWidth = Number(boardScrollEl.clientWidth) || 900;
        const availableHeight = Number(boardScrollEl.clientHeight) || 900;
        boardScrollEl.dataset.autoFit = "true";
        applyScale(Math.min(1, availableWidth / 900, availableHeight / 900), false);
        boardScrollEl.scrollLeft = 0;
        boardScrollEl.scrollTop = 0;
      };

      zoomOutBtn.addEventListener("click", () => {
        boardScrollEl.dataset.autoFit = "false";
        applyScale((Number(boardScrollEl.dataset.scale) || 1) - 0.1);
      });
      zoomInBtn.addEventListener("click", () => {
        boardScrollEl.dataset.autoFit = "false";
        applyScale((Number(boardScrollEl.dataset.scale) || 1) + 0.1);
      });
      fitBtn.addEventListener("click", fitBoard);

      applyScale(1, false);
      if (typeof ResizeObserver !== "undefined") {
        const resizeObserver = new ResizeObserver(() => {
          if (boardScrollEl.dataset.autoFit !== "false") fitBoard();
        });
        resizeObserver.observe(boardScrollEl);
        boardScrollEl._ccResizeObserver = resizeObserver;
      } else if (typeof requestAnimationFrame === "function") {
        requestAnimationFrame(fitBoard);
      }
    }

    const turnEl = boardWrapper.querySelector(".chinese-checkers-turn-indicator");
    const resultEl = boardWrapper.querySelector(".chinese-checkers-result-message");
    const endTurnBtn = boardWrapper.querySelector(".cc-end-turn-button");
    const boardEl = boardWrapper.querySelector(".chinese-checkers-board");

    if (turnEl) {
      turnEl.textContent = model.turnText;
    }
    if (resultEl) {
      resultEl.textContent = model.resultText;
    }
    if (endTurnBtn) {
      // Requirement 5.4, 5.5, 9.2:僅連續跳吃情境下輪到真人玩家時可點擊
      // 「結束回合」;非連續跳吃中、輪到 AI、或對局已結束時停用,避免玩家
      // 在不適用的情境下誤觸(design.md Risks:連續跳吃需提供明確的結束
      // 回合操作)。
      endTurnBtn.disabled = !model.canEndTurn;
    }

    if (!boardEl) {
      ChineseCheckersUIController._maybeTriggerAiTurn(state, container);
      return;
    }

    boardEl.innerHTML = "";

    for (const cellModel of model.cells) {
      const cellEl = document.createElement("div");
      cellEl.className = "cc-cell";
      cellEl.dataset.x = String(cellModel.coord.x);
      cellEl.dataset.y = String(cellModel.coord.y);
      cellEl.dataset.z = String(cellModel.coord.z);
      cellEl.style.left = `calc(50% + ${cellModel.pixel.x}px)`;
      cellEl.style.top = `calc(50% + ${cellModel.pixel.y}px)`;

      if (cellModel.isSelected) {
        cellEl.classList.add("selected");
      }

      if (cellModel.isLegalTarget) {
        // Requirement 6.1, 6.2:合法移動目標外框標示,與 `.selected` 之高亮
        // 視覺明確區分(見 style.css `.cc-cell.legal-target`)。
        cellEl.classList.add("legal-target");
      }

      if (cellModel.piece) {
        const pieceEl = document.createElement("div");
        pieceEl.className = "cc-piece cc-piece-" + cellModel.piece.color;
        cellEl.appendChild(pieceEl);
      }

      cellEl.addEventListener("click", () => {
        ChineseCheckersUIController._onCellClick(cellModel.coord, container);
      });

      boardEl.appendChild(cellEl);
    }

    ChineseCheckersUIController._maybeTriggerAiTurn(state, container);
  },

  /**
   * DOM 事件監聽層(薄層,任務 5.3):取得目前狀態,呼叫純函式
   * `handleCellClick` 計算應有的新狀態,若狀態確實改變則重新渲染。電腦
   * 連續回合計算期間(`_aiThinking` 為 `true`)一律忽略點擊,不呼叫
   * `handleCellClick`(Requirement 8.3)。無法在 Node(node --test)下自動化
   * 測試,人工檢視程式碼作為驗證方式(詳見任務狀態報告 CONCERNS)。
   * @param {{x:number,y:number,z:number}} coord
   * @param {HTMLElement} container
   */
  _onCellClick(coord, container) {
    if (ChineseCheckersUIController._aiThinking) return;

    const state = ChineseCheckersUIController._state;
    if (!state) return;

    const newState = ChineseCheckersUIController.handleCellClick(state, coord);
    if (newState !== state) {
      ChineseCheckersUIController.render(newState, container);
    }
  },

  /**
   * DOM 事件監聽層(薄層,任務 5.3):玩家點擊「結束回合」按鈕時,若目前
   * 確實處於連續跳吃且輪到真人玩家、對局尚未結束,呼叫
   * `RulesEngine.endTurnWithoutFurtherJump` 並重新渲染;否則 no-op(按鈕
   * 平時亦已透過 `disabled` 阻擋,此處為架構上的雙重保障)。無法在 Node
   * 下自動化測試,人工檢視程式碼作為驗證方式(詳見任務狀態報告
   * CONCERNS)。
   * @param {HTMLElement} container
   */
  _onEndTurnClick(container) {
    if (ChineseCheckersUIController._aiThinking) return;

    const state = ChineseCheckersUIController._state;
    if (!state) return;
    if (state.status !== "in-progress") return;
    if (state.continuingPiece === null) return;

    const currentPlayer = state.players[state.currentPlayerIndex];
    if (!currentPlayer || currentPlayer.isAI) return;

    const newState = ChineseCheckersRulesEngine.endTurnWithoutFurtherJump(state);
    ChineseCheckersUIController.render(newState, container);
  },

  /**
   * DOM 事件監聽層的薄層延伸(任務 5.4):渲染完成後,若目前輪到 AI 席位
   * (可能為單一 AI 席位的連續跳吃鏈,或連續多個相鄰 AI 席位),鎖定真人
   * 互動、驅動 `runAiTurns` 完成電腦的整段連續回合,再解除鎖定並以最終
   * 狀態重新渲染。
   *
   * 鎖定/解鎖圍繞 `runAiTurns` 呼叫(而非只圍繞單一 `selectMove`)——因
   * `runAiTurns` 內部可能連續驅動多個 AI 席位的多步走法,整段期間皆須鎖定
   * 真人互動(Requirement 8.3)。`runAiTurns` 為純函式,若非 AI 回合則原樣
   * 回傳同一個 `state` 參照,此時視為 no-op,不觸發額外渲染,避免無限
   * 遞迴(`render` 結尾亦會呼叫本函式作為安全網,但此時通常已是 no-op,
   * 見任務指示)。無法在 Node 下自動化測試,人工檢視程式碼作為驗證方式
   * (詳見任務狀態報告 CONCERNS)。
   * @param {object} state 剛完成渲染所依據的 ChineseCheckersGameState
   * @param {HTMLElement} container
   */
  _maybeTriggerAiTurn(state, container) {
    ChineseCheckersUIController._aiThinking = true;
    const newState = ChineseCheckersUIController.runAiTurns(state);
    ChineseCheckersUIController._aiThinking = false;

    if (newState !== state) {
      ChineseCheckersUIController.render(newState, container);
    }
  },

  /**
   * DOM 事件監聽層(薄層,任務 5.5):玩家點擊「重新開局」按鈕時,呼叫
   * 目前已設置的退出回呼(`setExitHandler` 所設置,來自
   * `ChineseCheckersApp.start` 傳入的 `options.onExit`),交還控制權給
   * 既有棋類選擇外殼(Requirement 2.4, 7.3)。尚未設置退出回呼時(例如任務
   * 6.1 尚未接線,或直接呼叫 `render` 而未經 `ChineseCheckersApp.start`)
   * 安全地 no-op,不丟出例外。無法在 Node 下自動化測試,人工檢視程式碼作為
   * 驗證方式(詳見任務狀態報告 CONCERNS)。
   */
  _onRestartClick() {
    if (typeof ChineseCheckersUIController._onExit === "function") {
      ChineseCheckersUIController._onExit();
    }
  },

  /**
   * 席位選擇畫面目前的暫存狀態(供 DOM 事件處理器於選定人數/切換席位/
   * 確認開局之間保留使用者尚未提交的選擇)。任務 5.3+ 的點擊互動不依賴
   * 此欄位。
   */
  _seatSelectionState: null,

  /**
   * 於指定容器內渲染「人數與席位選擇」畫面(Requirement 2.1, 2.2)。
   * 選定人數後顯示對應數量的星角切換按鈕(真人/AI),確認後呼叫
   * `ChineseCheckersGameState.createInitialState` 並呼叫 `render` 顯示
   * 已初始化的棋盤。
   * @param {HTMLElement} container `#chinese-checkers-app`
   */
  renderSeatSelection(container) {
    container.innerHTML = "";

    const wrapper = document.createElement("div");
    wrapper.className = "cc-seat-selection";

    const heading = document.createElement("h2");
    heading.textContent = "選擇中國跳棋對戰人數";
    wrapper.appendChild(heading);

    const countRow = document.createElement("div");
    countRow.className = "cc-seat-selection-counts";
    [2, 4, 6].forEach((count) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = `${count} 人`;
      btn.dataset.playerCount = String(count);
      btn.addEventListener("click", () => {
        ChineseCheckersUIController._onPlayerCountSelected(container, count);
      });
      countRow.appendChild(btn);
    });
    wrapper.appendChild(countRow);

    const seatsRow = document.createElement("div");
    seatsRow.className = "cc-seat-toggles";
    wrapper.appendChild(seatsRow);

    const confirmBtn = document.createElement("button");
    confirmBtn.type = "button";
    confirmBtn.className = "cc-seat-confirm hidden";
    confirmBtn.textContent = "開始對局";
    confirmBtn.addEventListener("click", () => {
      ChineseCheckersUIController._onConfirmSeatSelection(container);
    });
    wrapper.appendChild(confirmBtn);

    container.appendChild(wrapper);
  },

  /**
   * 玩家點擊人數選項後的 DOM 薄層處理:初始化 `_seatSelectionState`(預設
   * 全部星角為真人),渲染對應數量的席位真人/AI 切換按鈕。
   * @param {HTMLElement} container
   * @param {2|4|6} playerCount
   */
  _onPlayerCountSelected(container, playerCount) {
    const activeCorners = ChineseCheckersGameState._CORNERS_BY_PLAYER_COUNT[playerCount];
    const seatToggles = {};
    activeCorners.forEach((cornerIndex) => {
      seatToggles[cornerIndex] = true;
    });
    ChineseCheckersUIController._seatSelectionState = { playerCount, seatToggles };

    const seatsRow = container.querySelector(".cc-seat-toggles");
    const confirmBtn = container.querySelector(".cc-seat-confirm");
    if (!seatsRow) return;

    seatsRow.innerHTML = "";
    activeCorners.forEach((cornerIndex) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.dataset.corner = String(cornerIndex);
      btn.textContent = `星角 ${cornerIndex}: 真人`;
      btn.addEventListener("click", () => {
        const state = ChineseCheckersUIController._seatSelectionState;
        state.seatToggles[cornerIndex] = !state.seatToggles[cornerIndex];
        btn.textContent = `星角 ${cornerIndex}: ${state.seatToggles[cornerIndex] ? "真人" : "AI"}`;
      });
      seatsRow.appendChild(btn);
    });

    if (confirmBtn) {
      confirmBtn.classList.remove("hidden");
    }
  },

  /**
   * 玩家點擊「開始對局」後的 DOM 薄層處理:以 `_buildHumanSeatsList` 轉換
   * 目前的席位切換狀態,呼叫 `ChineseCheckersGameState.createInitialState`
   * 建立新對局狀態,並呼叫 `render` 顯示已初始化的棋盤(Requirement 2.1,
   * 2.2)。
   * @param {HTMLElement} container
   */
  _onConfirmSeatSelection(container) {
    const selection = ChineseCheckersUIController._seatSelectionState;
    if (!selection) return;

    const humanSeats = ChineseCheckersUIController._buildHumanSeatsList(
      selection.playerCount,
      selection.seatToggles
    );
    const state = ChineseCheckersGameState.createInitialState(selection.playerCount, humanSeats);

    container.innerHTML = "";
    ChineseCheckersUIController.render(state, container);
  },
};

/**
 * ChineseCheckersApp
 * 中國跳棋的對外整合入口,封裝其餘四個命名空間,提供
 * `window.ChineseCheckersApp.start(container, { onExit })` 供 `app.js`
 * `AppShell` 呼叫(design.md「ChineseCheckersApp」元件,Requirement 2.4;
 * 任務 6.1)。`start` 內部沿用既有 `ChineseCheckersUIController` 的
 * `setExitHandler`/`renderSeatSelection`,不修改 `container` 以外的
 * DOM(比照 `checkers.js` `CheckersApp.start` 之既有模式)。
 */
const ChineseCheckersApp = {
  /**
   * 啟動中國跳棋(Requirement 2.4;任務 6.1)。保存 `options.onExit` 供
   * 玩家點擊「重新開局」時交還控制權給 `AppShell`,並於指定容器內顯示
   * 人數/席位選擇畫面作為起點。
   * @param {HTMLElement} container 中國跳棋子樹的容器元素(`#chinese-checkers-app`)
   * @param {{onExit: () => void}} options
   */
  start(container, options) {
    ChineseCheckersUIController.setExitHandler(options && options.onExit);
    ChineseCheckersUIController.renderSeatSelection(container);
  },
};

/**
 * 全域掛載(任務 6.1 之職責):確保 `checkers-game` 既有的 `AppShell` 於
 * 存在性檢查(`typeof window.ChineseCheckersApp === "object" &&
 * typeof window.ChineseCheckersApp.start === "function"`)時可正確偵測到
 * 中國跳棋已可用。以 `typeof window !== "undefined"` 防護,確保本檔案在
 * Node.js(`node --test` / `require`)環境下可安全載入,不拋出例外
 * (比照 `checkers.js` 之 `window.CheckersApp = CheckersApp` 既有模式)。
 */
if (typeof window !== "undefined") {
  window.ChineseCheckersApp = ChineseCheckersApp;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    ChineseCheckersGameState,
    ChineseCheckersRulesEngine,
    ChineseCheckersAIEngine,
    ChineseCheckersUIController,
    ChineseCheckersApp,
  };
}
