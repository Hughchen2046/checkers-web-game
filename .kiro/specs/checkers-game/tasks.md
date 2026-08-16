# Implementation Plan

> 本專案為單一 `script.js`(以命名空間物件劃分 `GameState`／`RulesEngine`／`AIEngine`／`UIController`)搭配 `index.html`、`style.css`,無建置工具。由於核心邏輯集中於同一份 `script.js`,任務間存在檔案層級的共享資源,本計畫不標記 `(P)` 平行任務,採循序執行以避免同檔案的合併衝突。

- [ ] 1. Foundation:專案骨架與資料模型
- [x] 1.1 建立頁面骨架、樣式基礎與命名空間骨架
  - 建立 `index.html`,包含棋盤容器、模式選擇區、回合/勝負訊息區,並載入 `style.css` 與 `script.js`
  - 建立 `style.css`,定義 8x8 棋盤格(深淺交錯)、棋子外觀的基礎樣式骨架
  - 在 `script.js` 中建立 `GameState`、`RulesEngine`、`AIEngine`、`UIController` 四個命名空間物件的空殼,並以一般 `<script>`(非 `type="module"`)方式載入
  - 觀察結果:雙擊開啟 `index.html` 可在瀏覽器中看到空白棋盤格線,瀏覽器主控台無載入錯誤
  - _Requirements: 1.1_

- [x] 1.2 GameState 資料模型與初始佈局建立函式
  - 定義棋盤、棋子、回合、模式、選取狀態、對局狀態的資料結構(依 design.md 之 `GameState`/`Piece`/`Position` 定義)
  - 實作 `createInitialState(mode)`,產生標準西洋跳棋起始佈局(雙方各 12 顆一般棋子)並指定先手方
  - 觀察結果:呼叫 `createInitialState` 後回傳的物件包含正確棋子數量、位置與先手方,可於主控台以資料形式檢視驗證
  - _Requirements: 1.1, 1.2, 1.3_

- [ ] 2. RulesEngine:核心規則引擎
- [x] 2.1 一般移動驗證與套用
  - 實作 `getLegalMoves`,在無強制吃子情況下回傳指定玩家所有一般棋子沿己方前進方向的合法移動目標
  - 實作 `applyMove` 處理一般移動:更新棋子位置並切換 `currentPlayer`
  - 非法目標格(不鄰接、方向錯誤、目標非空)不得出現在合法走法清單中
  - 觀察結果:對已知棋局輸入呼叫 `getLegalMoves`,回傳的合法目標格與手動推算結果一致
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5_

- [x] 2.2 吃子與強制吃子、連續跳吃
  - 擴充 `getLegalMoves`:偵測吃子走法(跳過對方棋子落入空格),若存在任何吃子走法則僅回傳吃子走法,排除一般移動
  - 擴充 `applyMove`:執行吃子時移除被跳過的棋子;若剛完成吃子的棋子仍有合法連續吃子,設定 `forcedContinuation` 鎖定同一顆棋子並保留回合
  - 連續吃子結束(該棋子無更多合法吃子)時清空 `forcedContinuation` 並切換回合
  - 觀察結果:對存在強制吃子的棋局,`getLegalMoves` 不回傳任何一般移動;連續吃子情境下 `applyMove` 回傳的新狀態 `forcedContinuation` 指向正確棋子且 `currentPlayer` 未切換
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5_

- [x] 2.3 國王升變
  - `applyMove` 中,當一般棋子移動或吃子後落點為對方底線時,將該棋子標記為 `isKing: true`
  - `getLegalMoves` 對國王棋子提供任一斜向(前進與後退)之移動與吃子走法
  - 連續吃子過程中途升變時,升變當步完成後立即清空 `forcedContinuation`,結束該棋子當回合的移動(不得以國王身份繼續同回合連續吃子)
  - 觀察結果:一般棋子移動至對方底線後,回傳狀態中該棋子 `isKing` 為 `true`;中途升變情境下同一回合不再產生強制連續吃子
  - _Requirements: 4.1, 4.3, 4.4_

- [x] 2.4 勝負判定
  - 實作 `isGameOver`:任一方棋子數為 0,或輪到該方時 `getLegalMoves` 回傳空集合,判定對局結束
  - 實作 `getWinner`:回傳對局結束時的勝方
  - 觀察結果:對「一方無棋子」與「一方無合法走法」兩種構造棋局分別呼叫 `isGameOver`/`getWinner`,回傳正確的結束狀態與勝方
  - _Requirements: 5.1, 5.2_

- [ ] 3. UIController:棋盤渲染與玩家互動
- [x] 3.1 棋盤與棋子渲染、選取與國王視覺回饋
  - 依 `GameState` 將棋盤、棋子渲染至 DOM,深色格與淺色格交錯排列
  - 渲染目前選取棋子的高亮標示,以及國王棋子與一般棋子不同的視覺標示(於 `style.css` 定義對應樣式)
  - 渲染目前回合指示文字
  - 觀察結果:載入頁面後棋盤與 24 顆初始棋子正確顯示於畫面上,點擊己方棋子後該棋子出現選取高亮
  - _Requirements: 1.1, 1.2, 1.4, 4.2, 8.1_

- [x] 3.2 玩家點擊操作串接 RulesEngine
  - 點擊己方棋子時呼叫 `RulesEngine.getLegalMoves` 決定可選取狀態;點擊合法目標格時呼叫 `RulesEngine.applyMove` 更新 `GameState` 並重新渲染
  - 點擊對方棋子、非棋盤區域或不合法目標格時不改變 `GameState` 與目前選取狀態
  - 尚未輪到玩家回合時,忽略該玩家的棋子點擊
  - 觀察結果:在本機雙人模式下,完成一次一般移動後棋盤畫面與回合指示正確更新;嘗試非法點擊後棋盤與選取狀態不變
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 3.1, 3.2, 3.3, 3.4, 3.5, 8.2_

- [ ] 4. AIEngine:電腦 AI 對手
- [x] 4.1 Minimax 搜尋與評估函數
  - 實作 `selectMove(state, player)`:以 `RulesEngine.getLegalMoves` 產生的走法為分支,執行深度 3~4 層的 Minimax 搜尋(可搭配 Alpha-Beta 剪枝)
  - 實作評估函數:依棋子數量、國王加權、位置價值計分
  - 若目前無合法走法回傳 `null`
  - 觀察結果:對固定測試棋局呼叫 `selectMove`,回傳值必為 `RulesEngine.getLegalMoves` 結果集合中的一員,且函式在可接受時間內(約數百毫秒內)回傳
  - _Requirements: 7.1, 7.2_
  - _Depends: 2.4_

- [x] 4.2 電腦回合整合
  - 於「對電腦 AI」模式下,偵測到輪到電腦操作方時鎖定玩家棋盤互動,呼叫 `AIEngine.selectMove` 取得走法並透過 `RulesEngine.applyMove` 套用後重新渲染,解除互動鎖定
  - 若 `selectMove` 回傳 `null`(電腦無合法走法),依 Requirement 5 判定玩家獲勝並顯示對局結束訊息
  - 觀察結果:選擇「對電腦 AI」模式後,輪到電腦時棋盤自動完成一步走法且玩家在該期間點擊棋盤無效果
  - _Requirements: 7.1, 7.3, 7.4, 5.2_
  - _Depends: 3.2, 4.1_

- [ ] 5. 對戰模式與對局生命週期整合
- [x] 5.1 對戰模式選擇 UI 與模式切換邏輯
  - 提供「本機雙人」與「對電腦 AI」模式選擇介面,選擇後以 `createInitialState(mode)` 開始新對局
  - 「本機雙人」模式下雙方棋手輪流操作己方棋子;「對電腦 AI」模式下玩家固定操作其中一方
  - 觀察結果:切換模式並開始新對局後,棋盤重置為初始佈局且後續操作行為符合所選模式(雙人輪流或玩家對電腦)
  - _Requirements: 6.1, 6.2, 6.3_
  - _Depends: 3.2, 4.2_

- [x] 5.2 勝負顯示與重新開局流程
  - 對局結束(`RulesEngine.isGameOver` 為真)時顯示勝負訊息,並阻擋後續任何棋子操作
  - 提供重新開局按鈕,點擊後允許重新選擇對戰模式並以 `createInitialState` 開始新對局
  - 觀察結果:對局分出勝負後畫面顯示明確的勝方訊息且棋盤操作被阻擋;點擊重新開局後棋盤回到初始佈局並可重新選擇模式
  - _Requirements: 5.3, 5.4, 6.4, 8.3_
  - _Depends: 2.4, 5.1_

- [ ] 6. Validation:測試
- [x]* 6.1 RulesEngine 單元測試
  - 覆蓋一般移動合法性、強制吃子排除一般移動、連續跳吃鎖定同一棋子、國王升變(含連續吃子中途升變邊界情境)、勝負判定(無棋子/無合法走法)
  - 觀察結果:測試套件執行後,對應 Requirement 2-5 的驗證案例全數通過
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 3.1, 3.2, 3.3, 3.4, 3.5, 4.1, 4.3, 4.4, 5.1, 5.2_
  - _Boundary: RulesEngine_

- [x]* 6.2 端對端情境驗證
  - 驗證本機雙人模式下完成一般移動與吃子後畫面正確更新的完整流程
  - 驗證對電腦 AI 模式下完整對局至分出勝負,以及重新開局後可重新選擇模式的完整流程
  - 驗證棋子升變為國王時的視覺標示與雙向移動能力
  - 觀察結果:三項情境手動或自動化操作後,畫面狀態與規則行為皆符合 Requirement 1、4、5、6、7、8 之預期
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 4.1, 4.2, 4.3, 6.1, 6.2, 6.3, 6.4, 7.1, 7.2, 7.3, 7.4, 8.1, 8.2, 8.3_
  - _Boundary: UIController, AIEngine_
  - _Depends: 5.2_

- [x] 7. 棋類選擇外殼與檔案拆分
- [x] 7.1 檔案搬移:script.js 更名為 checkers.js
  - 將 `script.js` 內容原樣搬移至新檔案 `checkers.js`,不變更任何函式邏輯或命名空間結構
  - 更新 `index.html` 的 `<script>` 標籤,改載入 `checkers.js`
  - 更新 `tests/*.test.js` 內所有 `require('../script.js')` 為 `require('../checkers.js')`
  - 移除已不再被參照的舊 `script.js`
  - 觀察結果:`node --test` 執行後,既有 83 項測試全數維持通過,證明本次搬移未變更任何行為
  - _Requirements: 9.2_

- [x] 7.2 新增棋類選擇外殼(index.html + app.js AppShell)
  - 在 `index.html` 新增 `#game-select` 區塊(「西洋跳棋」「中國跳棋」兩個按鈕),置於既有西洋跳棋子樹(`#mode-select`/`#status-panel`/`#board-container`)之前;新增 `<script src="app.js">`,接在 `checkers.js` 之後載入
  - 新增 `app.js`,建立 `AppShell` 命名空間:`AppShell.init()` 監聽 `DOMContentLoaded`、顯示 `#game-select`、確保西洋跳棋子樹初始為隱藏狀態
  - 觀察結果:雙擊開啟 `index.html`,畫面僅顯示棋類選擇(西洋跳棋/中國跳棋),既有的對戰模式選擇與棋盤皆未顯示
  - _Requirements: 9.1, 9.4_
  - _Depends: 7.1_

- [x] 7.3 CheckersApp.start/onExit 整合
  - `checkers.js` 新增 `CheckersApp.start(container, { onExit })` 對外入口,取代原本自行綁定的 `DOMContentLoaded`(既有 `UIController.init` 初始渲染邏輯改為由 `start` 呼叫)
  - `AppShell`:選擇「西洋跳棋」時隱藏 `#game-select`,呼叫 `CheckersApp.start(container, { onExit: AppShell.showGameSelect })`
  - `AppShell.showGameSelect()`:隱藏西洋跳棋子樹、清空對應容器、重新顯示 `#game-select`
  - `UIController` 既有的重新開局處理(任務 5.2)改為額外呼叫 `start` 傳入的 `onExit` 回呼,交還控制權給 `AppShell`
  - 觀察結果:選擇「西洋跳棋」後可正常進行對局(既有行為不變);對局中點擊重新開局後畫面返回棋類選擇畫面,而非僅停在對戰模式選擇
  - _Requirements: 1.1, 6.1, 6.4, 8.3, 9.2_
  - _Depends: 7.1, 7.2_

- [x] 7.4 中國跳棋整合點優雅降級
  - `AppShell`:選擇「中國跳棋」時,以 `typeof window.ChineseCheckersApp === "object" && typeof window.ChineseCheckersApp.start === "function"` 檢查其是否存在
  - 不存在時:顯示「中國跳棋尚未推出」訊息,並提供返回棋類選擇的操作,不得拋出未捕捉例外
  - 存在時:呼叫 `window.ChineseCheckersApp.start(container, { onExit: AppShell.showGameSelect })`
  - 觀察結果:目前專案尚未實作 `chinese-checkers-game`,點擊「中國跳棋」後顯示尚未推出訊息且可返回棋類選擇,瀏覽器主控台無例外
  - _Requirements: 9.3_
  - _Depends: 7.2_

- [x] 8. 合法移動目標提示
- [x] 8.1 UIController 合法移動目標提示渲染
  - `buildRenderModel(state)` 新增計算:若 `state.selected` 非 `null`,取得 `RulesEngine.getLegalMoves(state, state.currentPlayer)` 中 `from` 等於 `state.selected` 的走法之 `to` 座標集合,作為合法移動目標回傳;`state.selected` 為 `null` 時回傳空集合
  - `render(state)` 依上述資料,為對應格子加上新的 CSS class(如 `legal-target`);`style.css` 新增其樣式,與 `.selected`(已選取棋子)明確視覺區分
  - 觀察結果:選取己方棋子後,所有合法移動目標格出現外框標示且與選取棋子本身的高亮視覺不同;完成移動或取消選取後外框標示消失
  - _Requirements: 10.1, 10.2, 10.3, 10.4_
  - _Boundary: UIController_
  - _Depends: 7.1_

- [x] 9. Validation:棋類選擇外殼與提示功能驗證
- [x]* 9.1 AppShell 單元測試與既有測試回歸確認
  - 撰寫測試驗證:選擇西洋跳棋時正確呼叫 `CheckersApp.start` 並隱藏 `#game-select`;選擇中國跳棋且 `window.ChineseCheckersApp` 不存在時顯示尚未推出訊息且不拋例外;`showGameSelect` 正確還原棋類選擇畫面
  - 確認既有 83 項測試於 `require` 路徑改為 `../checkers.js` 後全數通過,無回歸
  - 觀察結果:`node --test` 執行後,新增與既有測試合計全數通過
  - _Requirements: 9.2, 9.3, 9.4_
  - _Boundary: AppShell_
  - _Depends: 7.1, 7.2, 7.3, 7.4_

- [x]* 9.2 合法移動提示測試
  - 撰寫測試驗證 `buildRenderModel` 在選取/未選取棋子時,合法移動目標集合與 `RulesEngine.getLegalMoves` 過濾結果一致
  - 觀察結果:對應測試全數通過
  - _Requirements: 10.1, 10.4_
  - _Boundary: UIController_
  - _Depends: 8.1_

- [x]* 9.3 人工瀏覽器驗證新流程
  - 開啟 `index.html`,確認先顯示棋類選擇畫面;選擇西洋跳棋後行為與先前一致;選取棋子後合法目標外框正確顯示;重新開局後返回棋類選擇畫面;點擊中國跳棋顯示尚未推出訊息
  - 觀察結果:五項情境人工確認皆符合預期,且瀏覽器主控台無錯誤(參考任務 6.2 教訓:純程式碼閱讀無法發現 CSS 排版類問題,務必實際開啟瀏覽器確認)
  - _Requirements: 1.1, 6.1, 6.4, 8.3, 9.1, 9.2, 9.3, 9.4, 10.1, 10.2, 10.3, 10.4_
  - _Boundary: AppShell, UIController_
  - _Depends: 9.1, 9.2_

## Implementation Notes
- 測試套件使用 Node 內建 `node:test`,無 `package.json`。於本專案 Node v24.8.0 / Windows 環境下,`node --test tests/`(帶目錄路徑)會拋出 `MODULE_NOT_FOUND`;請一律使用不帶路徑的 `node --test`(預設探索 `tests/` 底下 `*.test.js`)作為標準驗證指令。
- 任務 3.2 第一輪審查發現真實 bug:`handleSquareClick` 套用移動後未更新 `selected`,導致選取狀態停留在已離開的原格,且破壞連續跳吃的自然點擊流程(需重選才能繼續)。修正方式:套用移動後,若新狀態有 `forcedContinuation` 則將 `selected` 設為該位置,否則設為 `null`。後續若有類似「套用完 RulesEngine 回傳值後,UI 端衍生欄位未同步更新」的模式,應優先檢查。
- 任務 4.2 確立慣例:本機玩家固定為 `red`(先手),電腦 AI 固定為 `black`,對應常數為 `UIController._HUMAN_PLAYER`/`UIController._AI_PLAYER`。任務 5.1(模式選擇 UI)應沿用此慣例,不應另行定義。
- 任務 5.2 發現並修正真實 bug:`maybeRunAiTurn` 先前只在「AI 無合法走法」時設定 `status`,未檢查「AI 自己的走法直接獲勝」(例如吃掉玩家最後一顆棋子)的情境。已抽出共用函式 `_applyMoveAndUpdateStatus`,供 `handleSquareClick` 與 `maybeRunAiTurn` 共用,套用移動後一併呼叫 `RulesEngine.isGameOver`/`getWinner` 設定 `status`。
- 任務 6.1 已由任務 2.1-2.4 過程中建立的 `tests/rulesEngine*.test.js`(41 項測試)完整覆蓋,不再重複派工。
- 任務 6.2(端對端情境驗證)所需的邏輯層行為已由 `tests/uiController*.test.js` 涵蓋(pure function 層級)。真人於瀏覽器手動開啟 `index.html` 確認時,發現真實排版 bug:`.board` 未覆寫全域 `box-sizing: border-box`,導致 `border` 讓內容區寬度被吃掉 4px,480px 寬度容不下 8 顆 60px 棋格,第 8 格被迫換行,造成鋸齒狀排版(純 CSS 佈局問題,先前所有 UIController 審查僅靠程式碼閱讀未能發現,因環境無 headless browser)。修正方式:`.board` 明確設定 `box-sizing: content-box`,使 `calc()` 計算的寬高僅代表內容區,`border` 於外側額外佔用空間。修正後經人工瀏覽器確認棋盤顯示正常。
- 任務 7-9(棋類選擇外殼、合法移動提示)完成後,經真人瀏覽器確認 5 項情境(先顯示棋類選擇畫面、西洋跳棋既有行為不變、合法移動目標藍點提示與選取棋子黃框明確區分、重新開局返回棋類選擇畫面、中國跳棋顯示尚未推出且無主控台錯誤)全數通過。`chinese-checkers-game` spec 實作時應沿用同一套 `.hidden` 顯示/隱藏慣例與 `AppShell.showGameSelect`/`window.ChineseCheckersApp.start(container, { onExit })` 整合契約(見 design.md),不另行發明。
