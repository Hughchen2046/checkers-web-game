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
 * (isGameOver / getWinner 將於後續任務實作;吃子/強制吃子/國王規則將於
 * 任務 2.2、2.3 擴充 getLegalMoves / applyMove)
 *
 * 型別對應(design.md「RulesEngine」元件之 Move / RulesEngineService):
 *   interface Move {
 *     from: Position;
 *     to: Position;
 *     captures: Position[]; // 本任務(2.1)恆為空陣列,無吃子邏輯
 *   }
 *   interface RulesEngineService {
 *     getLegalMoves(state: GameState, player: Player): Move[];
 *     applyMove(state: GameState, move: Move): GameState;
 *   }
 *
 * 本任務(2.1)範圍:僅處理一般棋子(非國王)沿己方前進方向的單步斜向移動。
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
   * 回傳指定玩家目前所有合法走法。
   * 本任務範圍:僅一般棋子沿前進方向的單步斜向移動,目標格須在棋盤內且為空。
   * (不含吃子/強制吃子——任務 2.2;不含國王雙向移動——任務 2.3)
   * @param {object} state GameState
   * @param {"red"|"black"} player
   * @returns {{from: {row:number,col:number}, to: {row:number,col:number}, captures: []}[]}
   */
  getLegalMoves(state, player) {
    const moves = [];
    const { board } = state;
    const rowDelta = RulesEngine._FORWARD_ROW_DELTA[player];
    if (rowDelta === undefined) return moves;

    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const piece = board[row][col];
        if (!piece || piece.player !== player) continue;
        // 本任務(2.1)僅處理一般棋子;國王移動於任務 2.3 擴充。
        if (piece.isKing) continue;

        const targetRow = row + rowDelta;
        for (const colDelta of [-1, 1]) {
          const targetCol = col + colDelta;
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
   * 判斷座標是否在 8x8 棋盤範圍內。
   * @param {number} row
   * @param {number} col
   * @returns {boolean}
   */
  _isOnBoard(row, col) {
    return row >= 0 && row <= 7 && col >= 0 && col <= 7;
  },

  /**
   * 套用一個一般移動:將棋子從 move.from 移至 move.to,並切換 currentPlayer。
   * 不可變更新——回傳新的 GameState,不修改傳入的 state 或其巢狀物件。
   * 本任務(2.1)範圍:不處理吃子移除(move.captures 恆為空)、不處理升變。
   * @param {object} state GameState
   * @param {{from: {row:number,col:number}, to: {row:number,col:number}, captures: []}} move
   * @returns {object} 新的 GameState
   */
  applyMove(state, move) {
    const newBoard = state.board.map((row) => row.slice());

    const piece = newBoard[move.from.row][move.from.col];
    newBoard[move.from.row][move.from.col] = null;
    newBoard[move.to.row][move.to.col] = { ...piece };

    const nextPlayer = state.currentPlayer === "red" ? "black" : "red";

    return {
      ...state,
      board: newBoard,
      currentPlayer: nextPlayer,
    };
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
 * (初始化與渲染邏輯將於後續任務實作)
 */
const UIController = {};

if (typeof module !== "undefined" && module.exports) {
  module.exports = { GameState, RulesEngine, AIEngine, UIController };
}
