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
 * 在電腦回合時,透過 Minimax 搜尋選擇一個合法走法。
 * (selectMove 將於後續任務實作)
 */
const AIEngine = {};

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
   *   squares: {row:number, col:number, isDark:boolean, isSelected:boolean, piece:({player:"red"|"black", isKing:boolean}|null)}[],
   *   turnText: string,
   *   currentPlayer: "red"|"black"
   * }}
   */
  buildRenderModel(state) {
    const squares = [];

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
          piece: piece ? { player: piece.player, isKing: piece.isKing } : null,
        });
      }
    }

    return {
      squares,
      turnText: UIController._turnText(state.currentPlayer),
      currentPlayer: state.currentPlayer,
    };
  },

  /**
   * 目前渲染所依據的 GameState(供點擊選取的視覺驗證用途暫存)。
   * 任務 3.2 將以 RulesEngine 驗證後的狀態取代此處的簡易選取邏輯。
   */
  _state: null,

  /**
   * 對應 index.html 中的容器/顯示元素 id。
   */
  _DOM_IDS: {
    board: "board",
    turnIndicator: "turn-indicator",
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

    if (turnEl) {
      turnEl.textContent = model.turnText;
    }

    if (!boardEl) return;

    boardEl.innerHTML = "";

    for (const sq of model.squares) {
      const squareEl = document.createElement("div");
      squareEl.className = "square " + (sq.isDark ? "dark" : "light");
      squareEl.dataset.row = String(sq.row);
      squareEl.dataset.col = String(sq.col);

      if (sq.isSelected) {
        squareEl.classList.add("selected");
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
  },

  /**
   * 任務 3.1 範圍的簡易點擊選取:僅用於視覺驗證「點擊己方棋子後出現選取
   * 高亮」(觀察結果要求),尚未呼叫 RulesEngine 驗證合法性、尚未區分
   * 是否輪到該玩家 — 這些行為串接屬於任務 3.2 範圍。
   * @param {number} row
   * @param {number} col
   */
  _onSquareClick(row, col) {
    const state = UIController._state;
    if (!state) return;

    const piece = state.board[row][col];
    if (!piece) return;

    const alreadySelected =
      state.selected && state.selected.row === row && state.selected.col === col;

    state.selected = alreadySelected ? null : { row, col };
    UIController.render(state);
  },

  /**
   * 進入點:於 `DOMContentLoaded` 後建立初始 GameState 並渲染。
   * 模式選擇 UI(任務 5.1)之前,先以 "local-two-player" 作為預設模式,
   * 確保頁面載入後即顯示可視的初始棋盤(Requirement 1.1, 1.2, 1.4)。
   */
  init() {
    const state = GameState.createInitialState("local-two-player");
    UIController.render(state);
  },
};

if (typeof document !== "undefined") {
  document.addEventListener("DOMContentLoaded", UIController.init);
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { GameState, RulesEngine, AIEngine, UIController };
}
