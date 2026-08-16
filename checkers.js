/* ==========================================================================
   西洋跳棋 Checkers - checkers.js(任務 7.1 由 script.js 更名而來,邏輯不變)
   命名空間骨架: GameState / RulesEngine / AIEngine / UIController / CheckersApp
   說明:本檔案以一般 <script>(非 type="module")載入,不使用 ES import/export。
   在瀏覽器 <script> 標籤中執行時 `module` 為 undefined,檔案末端的匯出區塊為
   no-op;在 Node.js(node --test / require)環境中則可讓測試檔案以
   require("./checkers.js") 取得各命名空間物件。
   任務 7.3 起,本檔案不再自行監聽 DOMContentLoaded——初始渲染改由
   `CheckersApp.start(container, { onExit })` 顯式呼叫觸發,由 app.js 的
   AppShell 於玩家選擇「西洋跳棋」時呼叫。
   ========================================================================== */

/**
 * GameState
 * 持有棋盤格局、目前回合方、對戰模式、選取狀態與對局結果的資料結構。
 * 不包含任何規則驗證邏輯,亦不直接操作 DOM。
 *
 * 型別對應(design.md「GameState」元件之 State model):
 *   type Player = "red" | "black";
 *   interface Piece { player: Player; isKing: boolean; }
 *   type Square = Piece | null;
 *   interface Position { row: number; col: number; } // 0-7
 *   type Mode = "local-two-player" | "vs-ai";
 *   interface GameState {
 *     board: Square[][];                 // 8x8
 *     currentPlayer: Player;
 *     mode: Mode;
 *     selected: Position | null;
 *     forcedContinuation: Position | null;
 *     status: "in-progress" | "red-wins" | "black-wins";
 *   }
 *
 * 棋盤座標與深色格慣例:row/col 皆為 0-7;深色格(唯一可放置棋子的格子)
 * 定義為 (row + col) % 2 === 1。此慣例由本模組建立,RulesEngine 與
 * UIController 之後續任務須沿用同一慣例來判斷棋子可行走的斜向格。
 *
 * 先手方慣例:標準西洋跳棋起始佈局中,black 棋子佔據 row 0-2(靠近
 * row 0 的一端),red 棋子佔據 row 5-7(靠近 row 7 的一端)。本實作指定
 * red 為先手方(createInitialState 回傳的 currentPlayer 恆為 "red")。
 */
const GameState = {
  /**
   * 建立標準西洋跳棋起始佈局的新對局狀態。
   * @param {"local-two-player"|"vs-ai"} mode 對戰模式
   * @returns {object} GameState(見上方型別對應)
   */
  createInitialState(mode) {
    const board = GameState._createInitialBoard();

    return {
      board,
      currentPlayer: "red",
      mode,
      selected: null,
      forcedContinuation: null,
      status: "in-progress",
    };
  },

  /**
   * 建立 8x8 棋盤,並在深色格上依標準佈局放置雙方各 12 顆一般棋子。
   * black 佔據 row 0-2,red 佔據 row 5-7,row 3-4 保持淨空。
   * @returns {(object|null)[][]} 8x8 二維陣列
   */
  _createInitialBoard() {
    const board = [];

    for (let row = 0; row < 8; row++) {
      const rowSquares = [];
      for (let col = 0; col < 8; col++) {
        rowSquares.push(GameState._createInitialSquare(row, col));
      }
      board.push(rowSquares);
    }

    return board;
  },

  /**
   * 決定單一格子在起始佈局中的內容。
   * @param {number} row
   * @param {number} col
   * @returns {{player: "red"|"black", isKing: boolean}|null}
   */
  _createInitialSquare(row, col) {
    const isDarkSquare = (row + col) % 2 === 1;
    if (!isDarkSquare) return null;

    if (row <= 2) {
      return { player: "black", isKing: false };
    }
    if (row >= 5) {
      return { player: "red", isKing: false };
    }
    return null;
  },
};

/**
 * RulesEngine
 * 提供純函式驗證與套用西洋跳棋規則,不依賴 DOM。
 *
 * 型別對應(design.md「RulesEngine」元件之 Move / RulesEngineService):
 *   interface Move {
 *     from: Position;
 *     to: Position;
 *     captures: Position[]; // 吃子走法為被跳過棋子座標清單;一般移動恆為空陣列
 *   }
 *   interface RulesEngineService {
 *     getLegalMoves(state: GameState, player: Player): Move[];
 *     applyMove(state: GameState, move: Move): GameState;
 *     isGameOver(state: GameState): boolean;
 *     getWinner(state: GameState): Player | null;
 *   }
 *
 * 涵蓋範圍(任務 2.1+2.2+2.3+2.4):一般棋子(非國王)沿己方前進方向的單步斜向
 * 移動、吃子/強制吃子/連續跳吃,國王棋子任一斜向(前進與後退)之單步
 * 移動與吃子、抵達對方底線時的升變(含連續吃子中途升變立即結束回合),
 * 以及勝負判定(任一方無棋子或輪到該方時無合法走法)。此元件不修改
 * `state.status`——是否將結果反映至 `status` 屬於 UIController(任務 5.2)職責。
 * 前進方向沿用 GameState 之慣例(black 起始於 row 0-2,red 起始於
 * row 5-7,red 先手):red 前進方向為 row 遞減,black 前進方向為 row 遞增。
 */
const RulesEngine = {
  /**
   * 各玩家一般棋子的前進方向(row 增量)。
   */
  _FORWARD_ROW_DELTA: {
    red: -1,
    black: 1,
  },

  /**
   * 各玩家的「對方底線」列(升變列)。red 前進方向為 row 遞減,終點為 row 0;
   * black 前進方向為 row 遞增,終點為 row 7。
   */
  _PROMOTION_ROW: {
    red: 0,
    black: 7,
  },

  /**
   * 四個斜向方向之 (rowDelta, colDelta) 組合,供國王棋子(任一斜向)使用。
   */
  _ALL_DIRECTIONS: [
    [-1, -1],
    [-1, 1],
    [1, -1],
    [1, 1],
  ],

  /**
   * 回傳指定玩家目前所有合法走法。
   * 規則優先順序(依 design.md Invariants 與 Requirement 3.1/3.5):
   *   1. 若 `state.forcedContinuation` 已鎖定某顆棋子(連續吃子中),僅回傳該棋子
   *      的吃子走法,忽略其他所有棋子(含其他也能吃子的棋子)。
   *   2. 否則,若該玩家任一棋子存在合法吃子走法,僅回傳所有吃子走法,排除任何
   *      非吃子的一般移動(強制吃子)。
   *   3. 否則(無任何吃子走法),回退為一般棋子沿前進方向的單步斜向移動。
   * 國王棋子(isKing: true)之一般移動與吃子涵蓋前進與後退共四個斜向。
   * @param {object} state GameState
   * @param {"red"|"black"} player
   * @returns {{from: {row:number,col:number}, to: {row:number,col:number}, captures: {row:number,col:number}[]}[]}
   */
  getLegalMoves(state, player) {
    const { board } = state;
    if (RulesEngine._FORWARD_ROW_DELTA[player] === undefined) return [];

    if (state.forcedContinuation) {
      const { row, col } = state.forcedContinuation;
      const piece = board[row][col];
      if (!piece || piece.player !== player) return [];
      return RulesEngine._getCaptureMovesForPiece(board, row, col, piece);
    }

    const captureMoves = RulesEngine._getAllCaptureMoves(board, player);
    if (captureMoves.length > 0) return captureMoves;

    return RulesEngine._getSimpleMoves(board, player);
  },

  /**
   * 回傳指定玩家所有一般棋子沿前進方向的單步斜向移動(不含吃子)。
   * 對應任務 2.1 之原始行為,供無強制吃子時的回退使用。
   * @param {(object|null)[][]} board
   * @param {"red"|"black"} player
   * @returns {{from: {row:number,col:number}, to: {row:number,col:number}, captures: []}[]}
   */
  _getSimpleMoves(board, player) {
    const moves = [];
    const rowDelta = RulesEngine._FORWARD_ROW_DELTA[player];

    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const piece = board[row][col];
        if (!piece || piece.player !== player) continue;

        // 一般棋子僅沿己方前進方向(單一 rowDelta)移動;國王(任一斜向)則檢查
        // 前進與後退共四個方向(Requirement 4.3),僅延伸方向,不延伸步數(單步)。
        const directions = piece.isKing
          ? RulesEngine._ALL_DIRECTIONS
          : [
              [rowDelta, -1],
              [rowDelta, 1],
            ];

        for (const [dRow, dCol] of directions) {
          const targetRow = row + dRow;
          const targetCol = col + dCol;
          if (!RulesEngine._isOnBoard(targetRow, targetCol)) continue;
          if (board[targetRow][targetCol] !== null) continue;

          moves.push({
            from: { row, col },
            to: { row: targetRow, col: targetCol },
            captures: [],
          });
        }
      }
    }

    return moves;
  },

  /**
   * 掃描整個棋盤,回傳指定玩家所有棋子的合法吃子走法。
   * @param {(object|null)[][]} board
   * @param {"red"|"black"} player
   * @returns {{from: {row:number,col:number}, to: {row:number,col:number}, captures: {row:number,col:number}[]}[]}
   */
  _getAllCaptureMoves(board, player) {
    const moves = [];

    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const piece = board[row][col];
        if (!piece || piece.player !== player) continue;

        moves.push(...RulesEngine._getCaptureMovesForPiece(board, row, col, piece));
      }
    }

    return moves;
  },

  /**
   * 計算單一棋子(位於 row,col)所有合法的吃子走法。
   * 一般棋子僅能沿己方前進方向跳過相鄰的對方棋子,落入其後方的空格。
   * @param {(object|null)[][]} board
   * @param {number} row
   * @param {number} col
   * @param {{player:"red"|"black", isKing:boolean}} piece 位於 (row,col) 的棋子
   * @returns {{from: {row:number,col:number}, to: {row:number,col:number}, captures: {row:number,col:number}[]}[]}
   */
  _getCaptureMovesForPiece(board, row, col, piece) {
    const moves = [];
    const rowDelta = RulesEngine._FORWARD_ROW_DELTA[piece.player];

    // 一般棋子僅沿己方前進方向吃子;國王(任一斜向)則檢查前進與後退共四個
    // 方向的吃子走法(Requirement 4.3)。
    const directions = piece.isKing
      ? RulesEngine._ALL_DIRECTIONS
      : [
          [rowDelta, -1],
          [rowDelta, 1],
        ];

    for (const [dRow, dCol] of directions) {
      const targetRow = row + dRow;
      const targetCol = col + dCol;
      const jumpRow = row + dRow * 2;
      const jumpCol = col + dCol * 2;

      if (!RulesEngine._isOnBoard(jumpRow, jumpCol)) continue;
      if (!RulesEngine._isOnBoard(targetRow, targetCol)) continue;

      const jumpedPiece = board[targetRow][targetCol];
      if (!jumpedPiece || jumpedPiece.player === piece.player) continue;
      if (board[jumpRow][jumpCol] !== null) continue;

      moves.push({
        from: { row, col },
        to: { row: jumpRow, col: jumpCol },
        captures: [{ row: targetRow, col: targetCol }],
      });
    }

    return moves;
  },

  /**
   * 判斷座標是否在 8x8 棋盤範圍內。
   * @param {number} row
   * @param {number} col
   * @returns {boolean}
   */
  _isOnBoard(row, col) {
    return row >= 0 && row <= 7 && col >= 0 && col <= 7;
  },

  /**
   * 套用一個走法(一般移動或吃子):將棋子從 move.from 移至 move.to。
   * 不可變更新——回傳新的 GameState,不修改傳入的 state 或其巢狀物件。
   *
   * 吃子規則(Requirement 3.2-3.5):
   * - 若 `move.captures` 非空,移除其列出的每一顆被跳過棋子。
   * - 移動/吃子完成後,若同一顆棋子(位於新位置)仍有合法連續吃子,
   *   設定 `forcedContinuation` 鎖定該棋子並保留 `currentPlayer`(不切換回合)。
   * - 否則清空 `forcedContinuation` 並切換 `currentPlayer`。
   *
   * 升變規則(Requirement 4.1, 4.4):
   * - 若一般棋子(移動前非國王)之落點(move.to)為對方底線,立即升變為國王。
   * - 若升變發生於本次吃子當步,跳過連續吃子檢查,直接清空 `forcedContinuation`
   *   並切換 `currentPlayer`,即使升變後的國王理論上仍有其他方向的合法吃子。
   * @param {object} state GameState
   * @param {{from: {row:number,col:number}, to: {row:number,col:number}, captures: {row:number,col:number}[]}} move
   * @returns {object} 新的 GameState
   */
  applyMove(state, move) {
    const newBoard = state.board.map((row) => row.slice());

    const piece = newBoard[move.from.row][move.from.col];
    const wasKingBeforeMove = piece.isKing;
    newBoard[move.from.row][move.from.col] = null;
    newBoard[move.to.row][move.to.col] = { ...piece };

    const captures = move.captures || [];
    for (const captured of captures) {
      newBoard[captured.row][captured.col] = null;
    }

    // 升變判定(Requirement 4.1):一般棋子(移動前非國王)之落點若為對方底線,
    // 立即標記為國王。已為國王的棋子落於底線維持 isKing: true(不變,非 toggle)。
    const promotedThisMove =
      !wasKingBeforeMove &&
      move.to.row === RulesEngine._PROMOTION_ROW[piece.player];
    if (promotedThisMove) {
      newBoard[move.to.row][move.to.col] = {
        ...newBoard[move.to.row][move.to.col],
        isKing: true,
      };
    }

    let forcedContinuation = null;
    let nextPlayer = state.currentPlayer === "red" ? "black" : "red";

    // Requirement 4.4:一般棋子在連續吃子過程中途升變時,升變當步完成後立即
    // 結束該棋子當回合的移動——略過連續吃子檢查,不得以國王身份繼續同回合
    // 連續吃子。僅當本步「未」造成升變時(含移動前已是國王的一般連續吃子情境),
    // 才依原邏輯檢查是否仍有合法連續吃子。
    if (captures.length > 0 && !promotedThisMove) {
      const furtherCaptures = RulesEngine._getCaptureMovesForPiece(
        newBoard,
        move.to.row,
        move.to.col,
        newBoard[move.to.row][move.to.col]
      );

      if (furtherCaptures.length > 0) {
        forcedContinuation = { row: move.to.row, col: move.to.col };
        nextPlayer = state.currentPlayer;
      }
    }

    return {
      ...state,
      board: newBoard,
      currentPlayer: nextPlayer,
      forcedContinuation,
    };
  },

  /**
   * 判斷對局是否已結束(Requirement 5.1, 5.2)。
   * 結束條件(符合任一即視為結束):
   *   1. 任一方(red 或 black)目前棋盤上棋子數為 0。
   *   2. 輪到該方(state.currentPlayer)行動時,`getLegalMoves` 回傳空集合
   *      (無任何合法一般移動或吃子走法;此判斷天然涵蓋 forcedContinuation
   *      鎖定單一棋子但該棋子已無合法連續吃子的情境,因 getLegalMoves 對此
   *      情境本就只回傳該棋子的吃子走法)。
   * 純函式,不修改傳入的 state。
   * @param {object} state GameState
   * @returns {boolean}
   */
  isGameOver(state) {
    const pieceCounts = RulesEngine._countPieces(state.board);
    if (pieceCounts.red === 0 || pieceCounts.black === 0) return true;

    const legalMoves = RulesEngine.getLegalMoves(state, state.currentPlayer);
    return legalMoves.length === 0;
  },

  /**
   * 回傳對局結束時的勝方;若對局尚未結束則回傳 null,以保持與
   * `isGameOver` 的判定一致(Requirement 5.1, 5.2)。
   * 純函式,不修改傳入的 state。
   * @param {object} state GameState
   * @returns {"red"|"black"|null}
   */
  getWinner(state) {
    if (!RulesEngine.isGameOver(state)) return null;

    const pieceCounts = RulesEngine._countPieces(state.board);
    if (pieceCounts.red === 0) return "black";
    if (pieceCounts.black === 0) return "red";

    // 未觸發「無棋子」條件,則必為「輪到該方時無合法走法」條件,對方獲勝。
    return state.currentPlayer === "red" ? "black" : "red";
  },

  /**
   * 統計棋盤上雙方棋子數量。
   * @param {(object|null)[][]} board
   * @returns {{red: number, black: number}}
   */
  _countPieces(board) {
    const counts = { red: 0, black: 0 };
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const piece = board[row][col];
        if (piece) counts[piece.player]++;
      }
    }
    return counts;
  },
};

/**
 * AIEngine
 * 在電腦回合時,透過 Minimax 搜尋(深度 3~4 層,搭配 Alpha-Beta 剪枝)選擇一個
 * 合法走法(任務 4.1)。
 *
 * 型別對應(design.md「AIEngine」元件之 AIEngineService):
 *   interface AIEngineService {
 *     selectMove(state: GameState, player: Player): Move | null;
 *   }
 *
 * 涵蓋範圍:僅使用 `RulesEngine.getLegalMoves` / `RulesEngine.applyMove` /
 * `RulesEngine.isGameOver` / `RulesEngine.getWinner` 四個公開函式產生與評估
 * 搜尋樹,不引用 RulesEngine 內部(`_` 前綴)實作或改動 RulesEngine。搜尋樹每一
 * 層皆依「套用走法後所得新狀態」之 `currentPlayer` 決定下一層行動方,天然涵蓋
 * 連續吃子(`forcedContinuation`)情境下同一玩家連續行動多層的情形,不假設
 * 每層必然輪流(Requirement 7.2)。
 */
const AIEngine = {
  /**
   * Minimax 搜尋深度(層數)。依 research.md「Minimax 搜尋深度與效能」與
   * 「AI 使用同步 Minimax,不做非同步分片」之決策,深度 3~4 層在跳棋(分支因子
   * 通常個位數,強制吃子時更少)下同步計算可於數百毫秒內完成,不需要 Web
   * Worker。此處選用 4:於本任務實測(見 tests/aiEngine.test.js「在可接受時間內
   * 回傳」)標準初始棋局下 selectMove 仍遠低於可接受門檻,深度 4 較深度 3
   * 更具挑戰性,故採用效能允許範圍內較深的選擇。
   */
  _DEPTH: 4,

  /** 一般棋子之評估權重。 */
  _REGULAR_WEIGHT: 1,

  /** 國王棋子之評估權重(高於一般棋子,反映其雙向移動與吃子能力價值)。 */
  _KING_WEIGHT: 1.75,

  /**
   * 一般棋子「每前進一列」的位置價值加成係數(鼓勵朝升變底線推進)。刻意設定
   * 為遠小於棋子權重的小額加分項,避免位置價值蓋過棋子數量/國王等更關鍵的
   * 評估因子。
   */
  _ADVANCEMENT_WEIGHT: 0.05,

  /**
   * 各玩家的「對方底線」列(升變列)。與 GameState/RulesEngine 建立的慣例一致:
   * red 前進方向為 row 遞減(終點 row 0),black 前進方向為 row 遞增(終點 row 7)。
   * AIEngine 於此獨立宣告常數(而非讀取 RulesEngine 內部 `_PROMOTION_ROW`),
   * 以維持任務邊界(僅呼叫 RulesEngine 公開函式)。
   */
  _PROMOTION_ROW: {
    red: 0,
    black: 7,
  },

  /** 對局已分出勝負時,壓倒性大於任何啟發式評分的分數量級。 */
  _WIN_SCORE: 1000000,

  /**
   * 為指定玩家在目前 GameState 下選擇一個走法(Requirement 7.1, 7.2)。
   *
   * 以 `RulesEngine.getLegalMoves` 產生的走法作為搜尋樹分支,對每個候選走法
   * 執行深度 `_DEPTH - 1`(候選走法本身即為第 1 層)的 Minimax 搜尋(搭配
   * Alpha-Beta 剪枝),選出對 `player` 而言評分最高者。若目前無合法走法,
   * 回傳 `null`,不進行任何搜尋。
   *
   * 不修改傳入的 `state`:僅讀取,`RulesEngine.applyMove` 回傳全新的狀態物件
   * 供搜尋內部使用。
   * @param {object} state GameState
   * @param {"red"|"black"} player
   * @returns {{from:{row:number,col:number}, to:{row:number,col:number}, captures:{row:number,col:number}[]}|null}
   */
  selectMove(state, player) {
    const legalMoves = RulesEngine.getLegalMoves(state, player);
    if (legalMoves.length === 0) return null;

    let bestMove = legalMoves[0];
    let bestScore = -Infinity;
    let alpha = -Infinity;
    const beta = Infinity;

    for (const move of legalMoves) {
      const resultingState = RulesEngine.applyMove(state, move);
      const score = AIEngine._minimax(
        resultingState,
        player,
        AIEngine._DEPTH - 1,
        alpha,
        beta
      );

      if (score > bestScore) {
        bestScore = score;
        bestMove = move;
      }
      if (bestScore > alpha) {
        alpha = bestScore;
      }
    }

    return bestMove;
  },

  /**
   * Minimax 搜尋核心(搭配 Alpha-Beta 剪枝),對 `state` 之後續發展遞迴評分。
   * 評分永遠站在 `perspectivePlayer`(即呼叫 `selectMove` 時的原始玩家)角度:
   * 正值對其有利,負值對其不利。
   *
   * 行動方判斷:每一層皆讀取「本層 `state.currentPlayer`」決定由誰產生合法
   * 走法,而非在遞迴呼叫間維護獨立的、假設逐層輪流的區域變數——因連續吃子
   * (`forcedContinuation`)會使同一玩家連續行動多層,`RulesEngine.applyMove`
   * 回傳的新狀態已正確反映這點,搜尋只需信任該狀態。
   * @param {object} state 套用走法後的 GameState(內部中間狀態)
   * @param {"red"|"black"} perspectivePlayer selectMove 的原始呼叫玩家
   * @param {number} depth 剩餘搜尋深度(層數)
   * @param {number} alpha Alpha-Beta 剪枝下界
   * @param {number} beta Alpha-Beta 剪枝上界
   * @returns {number}
   */
  _minimax(state, perspectivePlayer, depth, alpha, beta) {
    if (RulesEngine.isGameOver(state)) {
      return AIEngine._terminalScore(state, perspectivePlayer);
    }

    if (depth <= 0) {
      return AIEngine._evaluate(state, perspectivePlayer);
    }

    const currentPlayer = state.currentPlayer;
    const legalMoves = RulesEngine.getLegalMoves(state, currentPlayer);

    // isGameOver 已涵蓋「輪到該方時無合法走法」情境,理論上不會進入此分支;
    // 保留作為防禦性防護,避免因未預期的狀態組合造成搜尋崩潰。
    if (legalMoves.length === 0) {
      return AIEngine._terminalScore(state, perspectivePlayer);
    }

    const isMaximizing = currentPlayer === perspectivePlayer;
    let value = isMaximizing ? -Infinity : Infinity;

    for (const move of legalMoves) {
      const resultingState = RulesEngine.applyMove(state, move);
      const score = AIEngine._minimax(
        resultingState,
        perspectivePlayer,
        depth - 1,
        alpha,
        beta
      );

      if (isMaximizing) {
        if (score > value) value = score;
        if (value > alpha) alpha = value;
      } else {
        if (score < value) value = score;
        if (value < beta) beta = value;
      }

      if (beta <= alpha) break;
    }

    return value;
  },

  /**
   * 對局已結束狀態之終局分數,站在 `perspectivePlayer` 角度:獲勝為極大正值,
   * 落敗為極大負值,壓倒性大於任何啟發式評分(design.md AIEngine Responsibilities
   * & Constraints「評估函數…」與本任務「觀察結果」之勝負優先要求)。
   * @param {object} state GameState(`RulesEngine.isGameOver(state)` 為 true)
   * @param {"red"|"black"} perspectivePlayer
   * @returns {number}
   */
  _terminalScore(state, perspectivePlayer) {
    const winner = RulesEngine.getWinner(state);
    if (winner === perspectivePlayer) return AIEngine._WIN_SCORE;
    if (winner === null) return 0;
    return -AIEngine._WIN_SCORE;
  },

  /**
   * 對非終局狀態計分,站在 `perspectivePlayer` 角度(正值對其有利)。
   * 依棋子數量、國王加權、位置價值(一般棋子越接近升變底線分數越高)加總:
   * `perspectivePlayer` 的棋子貢獻正分,對方棋子貢獻等額負分。
   * @param {object} state GameState
   * @param {"red"|"black"} perspectivePlayer
   * @returns {number}
   */
  _evaluate(state, perspectivePlayer) {
    let score = 0;

    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const piece = state.board[row][col];
        if (!piece) continue;

        const pieceValue = AIEngine._pieceScore(piece, row);
        score += piece.player === perspectivePlayer ? pieceValue : -pieceValue;
      }
    }

    return score;
  },

  /**
   * 計算單一棋子的評估分數(國王加權 + 一般棋子位置價值)。
   * @param {{player:"red"|"black", isKing:boolean}} piece
   * @param {number} row 棋子目前所在列
   * @returns {number}
   */
  _pieceScore(piece, row) {
    if (piece.isKing) return AIEngine._KING_WEIGHT;

    const promotionRow = AIEngine._PROMOTION_ROW[piece.player];
    const distanceToPromotion = Math.abs(promotionRow - row);
    const advancement = 7 - distanceToPromotion; // 0(起始列)~7(已達底線,實務上升變後即為國王)

    return AIEngine._REGULAR_WEIGHT + advancement * AIEngine._ADVANCEMENT_WEIGHT;
  },
};

/**
 * UIController
 * 綁定 DOM 事件、渲染棋盤與狀態,串接 GameState / RulesEngine / AIEngine。
 * 是唯一操作 DOM 的元件。
 *
 * 任務 3.1 範圍:僅實作棋盤/棋子/選取/國王視覺標示與回合指示文字的渲染,
 * 以及最基本的點擊選取(供視覺驗證用,尚未串接 RulesEngine 合法性判斷,
 * 該部分為任務 3.2 的職責)。
 *
 * 為了讓渲染邏輯可在 Node(node --test)下不依賴 DOM 進行測試,渲染流程
 * 拆分為兩層:
 *   1. `buildRenderModel(state)` — 純函式,將 GameState 轉換為純資料的
 *      渲染描述(不觸碰 document),可完整單元測試。
 *   2. `render(state)` — 薄的 DOM 寫入層,呼叫 `buildRenderModel` 取得資料
 *      後建立/更新實際 DOM 元素;此層無法在 Node 環境下自動化測試,
 *      僅能以人工檢視程式碼確認正確性。
 */
const UIController = {
  /**
   * 依標準西洋跳棋慣例將格子座標分類為深色格/淺色格。
   * 沿用 GameState/RulesEngine 建立的慣例:(row + col) % 2 === 1 為深色格,
   * 唯有深色格會放置棋子。
   * @param {number} row
   * @param {number} col
   * @returns {boolean}
   */
  _isDarkSquare(row, col) {
    return (row + col) % 2 === 1;
  },

  /**
   * 依 currentPlayer 產生回合指示文字(Requirement 1.4, 8.1)。
   * @param {"red"|"black"} currentPlayer
   * @returns {string}
   */
  _turnText(currentPlayer) {
    return currentPlayer === "red" ? "紅方回合" : "黑方回合";
  },

  /**
   * 將 GameState 轉換為純資料的渲染描述,不觸碰 DOM。
   * 供 `render` 使用,亦可單獨於 Node 環境下單元測試
   * (見 tests/uiControllerRender.test.js)。
   * @param {object} state GameState
   * @returns {{
   *   squares: {row:number, col:number, isDark:boolean, isSelected:boolean, isLegalTarget:boolean, piece:({player:"red"|"black", isKing:boolean}|null)}[],
   *   turnText: string,
   *   currentPlayer: "red"|"black"
   * }}
   */
  buildRenderModel(state) {
    const squares = [];
    const legalTargetKeys = UIController._legalTargetKeySet(state);

    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const piece = state.board[row][col];
        const isSelected = Boolean(
          state.selected &&
            state.selected.row === row &&
            state.selected.col === col
        );

        squares.push({
          row,
          col,
          isDark: UIController._isDarkSquare(row, col),
          isSelected,
          isLegalTarget: legalTargetKeys.has(`${row},${col}`),
          piece: piece ? { player: piece.player, isKing: piece.isKing } : null,
        });
      }
    }

    return {
      squares,
      turnText: UIController._turnText(state.currentPlayer),
      currentPlayer: state.currentPlayer,
      resultText: UIController._resultText(state.status),
    };
  },

  /**
   * 計算目前合法移動目標格的座標集合(Requirement 10.1, 10.4;任務 8.1)。
   * 若 `state.selected` 非 `null`,呼叫既有 `RulesEngine.getLegalMoves(state,
   * state.currentPlayer)`(不新增任何 RulesEngine 邏輯,亦不重複/偏離其強制
   * 吃子判斷——與 `handleSquareClick` 判斷合法移動時使用的資料來源完全相同,
   * 見 design.md RulesEngine Implementation Notes),過濾出 `from` 等於
   * `state.selected` 的走法,取其 `to` 座標;`state.selected` 為 `null` 時
   * 回傳空集合(Requirement 10.4)。
   * 以 `"row,col"` 字串作為 Set 鍵值,供 `buildRenderModel` 逐格查詢。
   * @param {object} state GameState
   * @returns {Set<string>}
   */
  _legalTargetKeySet(state) {
    const keys = new Set();
    if (!state.selected) return keys;

    const legalMoves = RulesEngine.getLegalMoves(state, state.currentPlayer);
    const movesFromSelected = legalMoves.filter(
      (m) => m.from.row === state.selected.row && m.from.col === state.selected.col
    );

    for (const move of movesFromSelected) {
      keys.add(`${move.to.row},${move.to.col}`);
    }

    return keys;
  },

  /**
   * 依 `state.status` 產生對局結束訊息文字(Requirement 5.1, 5.2, 8.3 相關;
   * 任務 5.2)。對局進行中(`"in-progress"`)回傳空字串,供 `render` 清空
   * `#result-message`,避免重新開局後殘留上一局的勝負訊息。
   * @param {"in-progress"|"red-wins"|"black-wins"} status
   * @returns {string}
   */
  _resultText(status) {
    if (status === "red-wins") return "紅方獲勝!";
    if (status === "black-wins") return "黑方獲勝!";
    return "";
  },

  /**
   * 「對電腦 AI」模式下電腦所操作的一方,以及對應的玩家操作方。
   * 慣例(任務 4.2 指定,供任務 5.1 沿用):玩家固定操作 red——與
   * GameState 既有「red 先手」慣例一致(玩家永遠是率先行動的一方);
   * 電腦固定操作 black。
   */
  _AI_PLAYER: "black",
  _HUMAN_PLAYER: "red",

  /**
   * 目前渲染所依據的 GameState(供點擊事件處理器讀取/更新目前對局狀態)。
   */
  _state: null,

  /**
   * 互動鎖定旗標:電腦回合計算期間為 `true`,`_onSquareClick` 應忽略此期間
   * 的所有點擊(Requirement 7.3)。雖然 `AIEngine.selectMove` 為同步且快速
   * (~5ms),此旗標仍須存在並正確設置/清除,作為架構上的鎖定機制,而非僅
   * 依賴計算速度「感覺上」不需要鎖定。
   */
  _aiThinking: false,

  /**
   * 對應 index.html 中的容器/顯示元素 id。
   * `modeSelect`/`board-container` 對應之區塊(#status-panel、
   * #board-container)於模式選擇前隱藏、選定模式後顯示(任務 5.1);
   * #mode-select 則於選定模式後隱藏,回到 index.html 之初始標記狀態。
   */
  _DOM_IDS: {
    board: "board",
    turnIndicator: "turn-indicator",
    modeSelect: "mode-select",
    statusPanel: "status-panel",
    boardContainer: "board-container",
    modeLocalButton: "mode-local",
    modeAiButton: "mode-ai",
    resultMessage: "result-message",
    restartButton: "restart-button",
  },

  /**
   * 純函式:依指定模式建立一個全新的初始 GameState(Requirement 6.1, 6.2,
   * 6.3)。不觸碰 DOM——僅委派給 `GameState.createInitialState`,供
   * `_onModeButtonClick`(DOM 薄層)與測試共用,確保「選擇模式後開始新
   * 對局」與「點擊重新開局後以同一模式重新開局」(任務 5.2)皆可重用同一
   * 邏輯入口。
   * @param {"local-two-player"|"vs-ai"} mode
   * @returns {object} 全新的 GameState
   */
  startNewGame(mode) {
    return GameState.createInitialState(mode);
  },

  /**
   * DOM 寫入層(薄層,不含渲染邏輯本身):依 `buildRenderModel` 產生的純資料
   * 建立/更新棋盤格、棋子與回合指示文字的實際 DOM 元素。
   * 無法在 Node(node --test)下自動化測試,人工檢視程式碼作為驗證方式
   * (詳見狀態報告 CONCERNS)。
   * @param {object} state GameState
   */
  render(state) {
    UIController._state = state;
    const model = UIController.buildRenderModel(state);

    const boardEl = document.getElementById(UIController._DOM_IDS.board);
    const turnEl = document.getElementById(UIController._DOM_IDS.turnIndicator);
    const resultEl = document.getElementById(UIController._DOM_IDS.resultMessage);

    if (turnEl) {
      turnEl.textContent = model.turnText;
    }

    if (resultEl) {
      // 任務 5.2(Requirement 5.1, 5.2, 8.3):對局結束時顯示明確勝方訊息;
      // 對局進行中(含重新開局後的全新對局)`resultText` 為空字串,清空
      // 上一局可能殘留的訊息文字。
      resultEl.textContent = model.resultText;
    }

    if (!boardEl) {
      UIController._maybeTriggerAiTurn(state);
      return;
    }

    boardEl.innerHTML = "";

    for (const sq of model.squares) {
      const squareEl = document.createElement("div");
      squareEl.className = "square " + (sq.isDark ? "dark" : "light");
      squareEl.dataset.row = String(sq.row);
      squareEl.dataset.col = String(sq.col);

      if (sq.isSelected) {
        squareEl.classList.add("selected");
      }

      if (sq.isLegalTarget) {
        squareEl.classList.add("legal-target");
      }

      if (sq.piece) {
        const pieceEl = document.createElement("div");
        pieceEl.className = "piece " + sq.piece.player;
        if (sq.piece.isKing) {
          pieceEl.classList.add("king");
        }
        squareEl.appendChild(pieceEl);
      }

      squareEl.addEventListener("click", () => UIController._onSquareClick(sq.row, sq.col));

      boardEl.appendChild(squareEl);
    }

    UIController._maybeTriggerAiTurn(state);
  },

  /**
   * 判斷座標是否為棋盤範圍內的合法位置(0-7)。用於點擊處理時排除非棋盤
   * 區域或格式不正確的座標(Requirement 2.2)。此為 UIController 自有的
   * 邊界檢查,不借用 RulesEngine 的內部(`_`前綴)實作,以維持任務邊界。
   * @param {number} row
   * @param {number} col
   * @returns {boolean}
   */
  _isValidPosition(row, col) {
    return (
      Number.isInteger(row) &&
      Number.isInteger(col) &&
      row >= 0 &&
      row <= 7 &&
      col >= 0 &&
      col <= 7
    );
  },

  /**
   * 純函式:依目前 GameState 與玩家點擊的座標,串接 RulesEngine 判斷應如何
   * 更新狀態,不觸碰 DOM(任務 3.2)。
   *
   * 規則(依 design.md UIController 職責與 Requirement 2.1-2.5, 3.1-3.5, 8.2):
   *   1. 點擊的座標非棋盤範圍內的合法位置 -> 不改變狀態,回傳原 `state`。
   *   2. 點擊的格子含有屬於 `state.currentPlayer` 的棋子 -> 以
   *      `RulesEngine.getLegalMoves(state, state.currentPlayer)` 過濾出該棋子
   *      (`from` 等於點擊座標)的合法走法;若至少一個,選取該棋子
   *      (`selected` 設為該座標);若該棋子目前無任何合法走法(例如強制吃子
   *      鎖定其他棋子),則不選取,狀態不變。
   *   3. 點擊的格子屬於對方棋子,或為空格,且目前有 `state.selected`
   *      -> 檢查 `{from: state.selected, to: 點擊座標}` 是否存在於同一份
   *      `getLegalMoves` 結果(過濾 `from` 等於 `state.selected`)之中;
   *      若是,呼叫 `RulesEngine.applyMove` 套用該走法並回傳新狀態;
   *      若否,狀態不變。
   *   4. 其餘情況(對方棋子或空格,且尚未選取任何棋子)-> 狀態不變。
   * 未改變狀態時一律回傳傳入的同一個 `state` 物件參照,方便呼叫端判斷是否
   * 需要重新渲染。
   * @param {object} state GameState
   * @param {{row:number, col:number}|null} position 玩家點擊的棋盤座標
   * @returns {object} 新的 GameState,或未改變時回傳原 `state`
   */
  handleSquareClick(state, position) {
    if (!position || !UIController._isValidPosition(position.row, position.col)) {
      return state;
    }

    // Requirement 5.3(任務 5.2):對局已分出勝負後,不再允許任何一方繼續操作
    // 棋盤——選取棋子與套用走法皆應被阻擋。此檢查置於座標合法性檢查之後、
    // 其餘所有分支之前,確保無論點擊的是己方棋子、對方棋子或空格,對局結束
    // 後一律為 no-op(回傳原 state 參照)。
    if (state.status !== "in-progress") {
      return state;
    }

    const { row, col } = position;
    const clickedPiece = state.board[row][col];
    const legalMoves = RulesEngine.getLegalMoves(state, state.currentPlayer);

    if (
      clickedPiece &&
      state.mode === "vs-ai" &&
      clickedPiece.player === UIController._AI_PLAYER
    ) {
      // Requirement 6.3:「對電腦 AI」模式下玩家固定操作 _HUMAN_PLAYER 一方,
      // 電腦操作方(_AI_PLAYER)之棋子永遠不得由玩家點擊選取/移動——即使
      // `state.currentPlayer` 因某種非經由正常對局流程建構的狀態而等於
      // `_AI_PLAYER`(正常流程下 `maybeRunAiTurn`/`_maybeTriggerAiTurn` 已於
      // 同一個同步呼叫堆疊內鎖定 `_aiThinking` 並完成電腦整個回合,玩家點擊
      // 事件不可能在此期間插入;此防護作為架構上的雙重保障,防止未來變更
      // 破壞此隱含順序假設)。此檢查獨立於下方「點擊己方棋子」分支之前,
      // 確保無論 `clickedPiece.player === state.currentPlayer` 是否成立皆生效。
      return state;
    }

    if (clickedPiece && clickedPiece.player === state.currentPlayer) {
      const movesForClickedPiece = legalMoves.filter(
        (m) => m.from.row === row && m.from.col === col
      );

      if (movesForClickedPiece.length === 0) {
        return state;
      }

      return { ...state, selected: { row, col } };
    }

    if (state.selected) {
      const movesFromSelected = legalMoves.filter(
        (m) => m.from.row === state.selected.row && m.from.col === state.selected.col
      );
      const matchingMove = movesFromSelected.find(
        (m) => m.to.row === row && m.to.col === col
      );

      if (matchingMove) {
        return UIController._applyMoveAndUpdateStatus(state, matchingMove);
      }
    }

    return state;
  },

  /**
   * 共用邏輯(任務 5.2):套用一個走法並在套用後檢查對局是否結束
   * (`RulesEngine.isGameOver`),若是則將 `status` 設為對應的
   * `"<winner>-wins"`(Requirement 5.1, 5.2)。同時比照既有慣例維護
   * `selected`——連續吃子中(`forcedContinuation` 非空)指向鎖定棋子的新
   * 位置,否則清空。供 `handleSquareClick`(玩家走法)與 `maybeRunAiTurn`
   * (電腦走法)共用,確保「移動導致對局結束」在兩種行動來源下皆一致地
   * 反映至 `status`,不因走法來自玩家或電腦而遺漏(對稱於
   * design.md「RulesEngine 不修改 status——反映至 status 屬於 UIController
   * 職責」之分工)。
   * @param {object} state GameState(呼叫前 `state.status` 恆為 "in-progress")
   * @param {{from:{row:number,col:number}, to:{row:number,col:number}, captures:{row:number,col:number}[]}} move
   * @returns {object} 新的 GameState
   */
  _applyMoveAndUpdateStatus(state, move) {
    const movedState = RulesEngine.applyMove(state, move);
    const status = RulesEngine.isGameOver(movedState)
      ? `${RulesEngine.getWinner(movedState)}-wins`
      : movedState.status;

    return {
      ...movedState,
      status,
      selected: movedState.forcedContinuation
        ? { ...movedState.forcedContinuation }
        : null,
    };
  },

  /**
   * 純函式:若目前輪到「對電腦 AI」模式下電腦操作方(`_AI_PLAYER`)行動,
   * 自動驅動電腦完成其整個回合並回傳新的 GameState;否則(非 vs-ai 模式、
   * 或目前輪到玩家、或對局已結束)原封不動回傳傳入的同一個 `state` 物件
   * 參照(no-op),方便呼叫端判斷是否需要重新渲染(任務 4.2)。
   *
   * 規則(依 design.md UIController 職責與 Requirement 7.1, 7.2, 7.4, 5.2):
   *   1. `state.mode !== "vs-ai"` -> no-op(本機雙人模式下電腦永不行動)。
   *   2. `state.currentPlayer !== _AI_PLAYER` -> no-op(尚未輪到電腦)。
   *   3. `state.status !== "in-progress"` -> no-op(對局已分出勝負,依
   *      Requirement 5.3 不再允許任何一方繼續移動)。
   *   4. 否則,重複執行下列步驟,直到迴圈結束條件成立:
   *      a. 呼叫 `AIEngine.selectMove(state, _AI_PLAYER)`。
   *      b. 若回傳 `null`(電腦無合法走法):依 Requirement 5.2/7.4,判定
   *         `RulesEngine.getWinner(state)`(此時必為玩家)獲勝,設定
   *         `status` 為對應的 `"<winner>-wins"`,結束迴圈。
   *      c. 若回傳一個 Move:透過共用的 `_applyMoveAndUpdateStatus` 套用
   *         (與 `handleSquareClick` 共用同一邏輯),除維護 `selected`(連續
   *         吃子中指向鎖定棋子的新位置,否則清空)外,亦檢查
   *         `RulesEngine.isGameOver`——若電腦此步走法本身已導致對局結束
   *         (例如吃掉玩家最後一顆棋子),設定對應的 `status`(任務 5.2 修正
   *         此前僅涵蓋「電腦無合法走法」單一終局路徑的缺漏,Requirement
   *         5.1)。
   *      d. 迴圈結束條件:套用走法後,若 `currentPlayer` 仍為 `_AI_PLAYER`
   *         (連續吃子的 `forcedContinuation` 使電腦回合尚未結束),不等待
   *         (不存在的)玩家點擊,直接回到步驟 a 繼續電腦的下一步吃子;
   *         若 `currentPlayer` 已切換為玩家,或 `status` 已非
   *         `"in-progress"`,迴圈結束。
   * 全程不修改傳入的 `state`(不可變更新,`RulesEngine.applyMove` 已回傳
   * 全新狀態物件,此函式僅在其上疊加不可變的物件展開)。
   * @param {object} state GameState
   * @returns {object} 新的 GameState,或未改變時回傳原 `state`
   */
  maybeRunAiTurn(state) {
    if (state.mode !== "vs-ai") return state;
    if (state.currentPlayer !== UIController._AI_PLAYER) return state;
    if (state.status !== "in-progress") return state;

    let currentState = state;

    while (
      currentState.mode === "vs-ai" &&
      currentState.currentPlayer === UIController._AI_PLAYER &&
      currentState.status === "in-progress"
    ) {
      const move = AIEngine.selectMove(currentState, UIController._AI_PLAYER);

      if (!move) {
        const winner = RulesEngine.getWinner(currentState);
        currentState = {
          ...currentState,
          status: winner ? `${winner}-wins` : currentState.status,
        };
        break;
      }

      // 任務 5.2:比照 handleSquareClick 使用共用的
      // `_applyMoveAndUpdateStatus`,確保電腦此步走法本身若已導致對局結束
      // (例如吃掉玩家最後一顆棋子)也會正確設定 status——而不僅是「電腦
      // 下一步無合法走法」這一種終局路徑(任務 4.2 僅涵蓋後者,前者原本
      // 遺漏,已一併修正)。
      currentState = UIController._applyMoveAndUpdateStatus(currentState, move);
    }

    return currentState;
  },

  /**
   * DOM 事件監聽層(薄層):取得目前狀態,呼叫純函式 `handleSquareClick`
   * 計算應有的新狀態,若狀態確實改變則重新渲染(任務 3.2)。
   * 電腦回合計算期間(`_aiThinking` 為 `true`)一律忽略點擊,不呼叫
   * `handleSquareClick`(Requirement 7.3:電腦計算走法期間玩家操作棋盤無
   * 效果)。
   * 無法在 Node(node --test)下自動化測試,人工檢視程式碼作為驗證方式
   * (詳見狀態報告 CONCERNS)。
   * @param {number} row
   * @param {number} col
   */
  _onSquareClick(row, col) {
    if (UIController._aiThinking) return;

    const state = UIController._state;
    if (!state) return;

    const newState = UIController.handleSquareClick(state, { row, col });
    if (newState !== state) {
      UIController.render(newState);
    }
  },

  /**
   * DOM 寫入層的薄層延伸(任務 4.2):渲染完成後,若目前輪到「對電腦 AI」
   * 模式下電腦操作方行動,則鎖定玩家互動、驅動 `maybeRunAiTurn` 完成電腦
   * 的整個回合,再解除鎖定並以最終狀態重新渲染。
   *
   * 鎖定/解鎖圍繞 `maybeRunAiTurn` 呼叫(而非只圍繞單一 `selectMove`)—
   * 因連續吃子情境下電腦可能連續行動多步,整段期間皆須鎖定玩家互動
   * (Requirement 7.3)。`maybeRunAiTurn` 為純函式,若非電腦回合(non-vs-ai
   * 模式、輪到玩家、或對局已結束)則原樣回傳同一個 `state` 參照,此時視為
   * no-op,不觸發額外渲染,避免無限遞迴。
   * 無法在 Node(node --test)下自動化測試,人工檢視程式碼作為驗證方式
   * (詳見狀態報告 CONCERNS)。
   * @param {object} state 剛完成渲染所依據的 GameState
   */
  _maybeTriggerAiTurn(state) {
    UIController._aiThinking = true;
    const newState = UIController.maybeRunAiTurn(state);
    UIController._aiThinking = false;

    if (newState !== state) {
      UIController.render(newState);
    }
  },

  /**
   * DOM 事件監聽層(薄層,任務 5.1):玩家點擊「本機雙人」或「對電腦 AI」
   * 按鈕時,以 `startNewGame(mode)` 建立新對局狀態,切換顯示區塊(隱藏
   * #mode-select、顯示 #status-panel 與 #board-container),並呼叫
   * `render` 顯示初始棋盤。
   * 無法在 Node(node --test)下自動化測試,人工檢視程式碼作為驗證方式
   * (詳見狀態報告 CONCERNS)。
   * @param {"local-two-player"|"vs-ai"} mode
   */
  _onModeButtonClick(mode) {
    const state = UIController.startNewGame(mode);

    const modeSelectEl = document.getElementById(UIController._DOM_IDS.modeSelect);
    const statusPanelEl = document.getElementById(UIController._DOM_IDS.statusPanel);
    const boardContainerEl = document.getElementById(UIController._DOM_IDS.boardContainer);

    if (modeSelectEl) modeSelectEl.classList.add("hidden");
    if (statusPanelEl) statusPanelEl.classList.remove("hidden");
    if (boardContainerEl) boardContainerEl.classList.remove("hidden");

    UIController.render(state);
  },

  /**
   * DOM 事件監聽層(薄層,任務 5.2):玩家點擊「重新開局」按鈕時,回到
   * 模式選擇畫面,讓玩家可重新選擇對戰模式(Requirement 5.4, 6.4, 8.3)——
   * 而非直接以同一模式靜默開新局。刻意重用 `_onModeButtonClick` 所建立的
   * 顯示切換邏輯(隱藏 #status-panel、#board-container,顯示 #mode-select),
   * 但反向操作;並清空 `UIController._state`,避免玩家重新選擇模式前,若有
   * 任何殘留邏輯讀取到上一局的舊狀態而顯示過期棋盤。實際開新局仍延遲到玩家
   * 於 #mode-select 再次點擊「本機雙人」或「對電腦 AI」按鈕、由既有的
   * `_onModeButtonClick`(呼叫 `startNewGame` -> `GameState.createInitialState`)
   * 處理,與頁面初始載入的流程完全一致,不重複實作開局邏輯。
   *
   * 任務 7.3 擴充(Requirement 6.4, 8.3, 9.2):除了既有的顯示切換之外,額外
   * 呼叫 `CheckersApp._onExit`(即 `CheckersApp.start` 呼叫時傳入的 `onExit`
   * 回呼)——交還控制權給 `AppShell`,讓畫面實際回到棋類選擇畫面
   * (`AppShell.showGameSelect` 會隱藏整個西洋跳棋子樹容器,涵蓋此處重新
   * 顯示的 `#mode-select`),而非僅停留在西洋跳棋自身的模式選擇畫面。若
   * `CheckersApp.start` 從未被呼叫過(`_onExit` 仍為初始值 `null`,理論上
   * 不會發生於正常流程),則不呼叫,避免拋出例外。
   * 無法在 Node(node --test)下自動化測試,人工檢視程式碼作為驗證方式
   * (詳見狀態報告 CONCERNS)。
   */
  _onRestartButtonClick() {
    const modeSelectEl = document.getElementById(UIController._DOM_IDS.modeSelect);
    const statusPanelEl = document.getElementById(UIController._DOM_IDS.statusPanel);
    const boardContainerEl = document.getElementById(UIController._DOM_IDS.boardContainer);
    const resultEl = document.getElementById(UIController._DOM_IDS.resultMessage);

    if (statusPanelEl) statusPanelEl.classList.add("hidden");
    if (boardContainerEl) boardContainerEl.classList.add("hidden");
    if (modeSelectEl) modeSelectEl.classList.remove("hidden");
    if (resultEl) resultEl.textContent = "";

    UIController._state = null;

    if (typeof CheckersApp._onExit === "function") {
      CheckersApp._onExit();
    }
  },

  /**
   * 進入點:綁定模式選擇按鈕的點擊事件(Requirement 6.1)。任務 7.3 起,
   * 不再自行監聽 `DOMContentLoaded`——改由 `CheckersApp.start` 顯式呼叫
   * 本函式觸發(見下方 `CheckersApp` 定義),等玩家點擊「本機雙人」或
   * 「對電腦 AI」按鈕後,才由 `_onModeButtonClick` 建立對局並顯示棋盤。
   */
  init() {
    const modeLocalEl = document.getElementById(UIController._DOM_IDS.modeLocalButton);
    const modeAiEl = document.getElementById(UIController._DOM_IDS.modeAiButton);
    const restartEl = document.getElementById(UIController._DOM_IDS.restartButton);

    if (modeLocalEl) {
      modeLocalEl.addEventListener("click", () =>
        UIController._onModeButtonClick("local-two-player")
      );
    }

    if (modeAiEl) {
      modeAiEl.addEventListener("click", () => UIController._onModeButtonClick("vs-ai"));
    }

    if (restartEl) {
      restartEl.addEventListener("click", () => UIController._onRestartButtonClick());
    }
  },
};

/**
 * CheckersApp
 * 西洋跳棋的對外整合入口(任務 7.3),封裝既有 `GameState`/`RulesEngine`/
 * `AIEngine`/`UIController` 四個命名空間,提供給 `app.js` `AppShell` 的
 * `start`/`onExit` 生命週期入口(design.md「CheckersApp」元件)。
 *
 * `checkers.js` 不再自行監聽 `DOMContentLoaded`(此行為改由 `AppShell` 於
 * 玩家選擇「西洋跳棋」時,透過呼叫 `CheckersApp.start` 觸發)。`start`
 * 內部沿用既有 `UIController.init()` 的初始渲染(綁定按鈕事件)邏輯,不
 * 修改 `container` 以外的 DOM——`#mode-select`/`#status-panel`/
 * `#board-container` 的顯示/隱藏切換之責任邊界維持不變(分別由
 * `UIController._onModeButtonClick`/`_onRestartButtonClick` 與
 * `AppShell`(容器層級的顯示/隱藏)各自負責)。
 */
const CheckersApp = {
  /**
   * 目前啟動中的 `start` 呼叫所提供的 `onExit` 回呼;供
   * `UIController._onRestartButtonClick` 於玩家點擊「重新開局」時呼叫,
   * 交還控制權給 `AppShell`。初始值為 `null`(尚未呼叫過 `start`)。
   */
  _onExit: null,

  /**
   * 啟動西洋跳棋(Requirement 1.1, 6.1, 6.4, 8.3, 9.2)。
   * @param {HTMLElement} container 西洋跳棋子樹的容器元素(供未來擴充使用;
   *   目前 `UIController` 仍以 `document.getElementById` 搭配固定 id 存取元素,
   *   `container` 本身不被讀取或修改,僅記錄呼叫慣例與 design.md 簽章一致)
   * @param {{onExit: () => void}} options
   */
  start(container, options) {
    CheckersApp._onExit =
      options && typeof options.onExit === "function" ? options.onExit : null;
    UIController.init();
  },
};

if (typeof window !== "undefined") {
  window.CheckersApp = CheckersApp;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { GameState, RulesEngine, AIEngine, UIController, CheckersApp };
}
