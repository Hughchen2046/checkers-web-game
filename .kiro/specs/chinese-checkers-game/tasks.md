# Implementation Plan

> 本功能以單一新檔案 `chineseCheckers.js` 承載 `ChineseCheckersGameState`/`ChineseCheckersRulesEngine`/`ChineseCheckersAIEngine`/`ChineseCheckersUIController`/`ChineseCheckersApp` 五個命名空間,延續 `checkers-game` spec 的無建置工具、純 `<script>` 慣例。核心邏輯集中於同一份檔案,任務間存在檔案層級的共享資源,本計畫不標記 `(P)` 平行任務,採循序執行以避免同檔案的合併衝突。

- [x] 1. Foundation:專案骨架與資料模型
- [x] 1.1 建立 chineseCheckers.js 骨架並掛載至頁面
  - 建立 `chineseCheckers.js`,包含 `ChineseCheckersGameState`/`ChineseCheckersRulesEngine`/`ChineseCheckersAIEngine`/`ChineseCheckersUIController`/`ChineseCheckersApp` 五個命名空間物件的空殼,檔尾比照 `checkers.js`/`app.js` 加入 Node 可用的 `module.exports`
  - 在 `index.html` 新增 `<script src="chineseCheckers.js">`,接在既有 `app.js` 之後載入
  - 觀察結果:開啟 `index.html` 瀏覽器主控台無載入錯誤;`node -e "const m = require('./chineseCheckers.js'); console.log(Object.keys(m))"` 印出五個命名空間
  - _Requirements: 2.1_

- [x] 1.2 GameState 資料型別定義
  - 依 design.md 定義 `CubeCoord`/`PlayerSeat`/`Piece`/`Cell`/`ChineseCheckersGameState` 的資料結構慣例(以純資料物件表示,不含棋盤產生邏輯)
  - 觀察結果:可於主控台手動建立符合上述結構的空狀態物件並檢視其欄位
  - _Requirements: 1.1_

- [x] 2. RulesEngine:棋盤產生與初始佈局
- [x] 2.1 星形棋盤格產生
  - 實作 `generateBoardCells()`:以立方座標系統(x+y+z=0)產生中央六邊形(半徑 4)聯集六個星角三角形(邊長 4)的棋盤格清單
  - 觀察結果:呼叫後回傳恰好 121 個座標,六個星角各 10 格、中央六邊形 61 格,無重複無缺漏
  - _Requirements: 1.1_

- [x] 2.2 依人數的初始佈局建立函式
  - 實作 `GameState.createInitialState(playerCount, humanSeats)`:依 2/4/6 人數對稱選用星角,為每個席位指定顏色、出發星角、目標星角(正對面),並在出發星角的 10 格放置初始棋子
  - 觀察結果:對 2、4、6 三種人數分別呼叫,回傳的棋子數量、顏色、出發/目標星角皆正確且各方棋子不重疊
  - _Requirements: 1.2, 1.3, 2.1, 2.2, 2.3_
  - _Depends: 2.1_

- [x] 3. RulesEngine:移動與跳吃規則
- [x] 3.1 單步移動驗證與套用
  - 實作 `getLegalMoves` 的單步移動部分:回傳棋子六個方向中所有棋盤內的空鄰格
  - 實作 `applyMove` 處理單步移動:更新棋子位置、切換回合
  - 觀察結果:對已知棋局呼叫 `getLegalMoves`,回傳的合法單步目標與手動推算結果一致
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5_
  - _Depends: 2.2_

- [x] 3.2 跳吃與連續跳吃(非強制、不移除棋子)
  - 擴充 `getLegalMoves`:偵測任意方向的跳吃(緊鄰格有棋子、跳過去的格在棋盤內且為空),不論被跳棋子屬於哪一方,且跳吃走法與單步移動並列回傳(非強制)
  - 擴充 `applyMove`:執行跳吃時不移除被跳過的棋子;若落點仍有合法連續跳吃,設定 `continuingPiece` 但不強制繼續
  - 實作 `endTurnWithoutFurtherJump`:主動結束連續跳吃時呼叫,清空 `continuingPiece` 並切換回合
  - 觀察結果:跳吃後被跳過的棋子仍在原位;`continuingPiece` 設定情境下呼叫 `endTurnWithoutFurtherJump` 可提前結束回合並正確切換至下一方
  - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5_
  - _Depends: 3.1_

- [x] 3.3 勝負判定
  - 實作 `isGameOver`:任一方全部棋子皆位於其 `targetCorner` 十格內時判定對局結束
  - 實作 `getWinner`:回傳最先達成上述條件的一方索引
  - 觀察結果:構造「某方棋子全數抵達目標星角」的棋局,`isGameOver`/`getWinner` 回傳正確的結束狀態與勝方
  - _Requirements: 7.1, 7.4_
  - _Depends: 3.2_

- [x] 4. AIEngine:貪婪啟發式補位邏輯
- [x] 4.1 距離啟發式與 selectMove
  - 實作評分函式:以棋子與其 `targetCorner` 的立方座標距離計算推進程度
  - 實作 `selectMove(state, playerIndex)`:取得合法走法後選擇最大化推進的走法;連續跳吃情境下比較「繼續跳吃」與「結束回合」何者推進更多
  - 若理論上無任何合法走法,以等效 `endTurnWithoutFurtherJump` 略過該席位,不得中斷對局
  - 觀察結果:對固定測試棋局呼叫 `selectMove`,回傳值必為 `getLegalMoves` 集合中的一員或 `"end-turn"`,且不會選擇明顯遠離目標星角的走法
  - _Requirements: 8.1, 8.2, 8.4_
  - _Depends: 3.3_

- [x] 5. UIController:棋盤渲染與玩家互動
- [x] 5.1 星形棋盤與六色立體錐形棋子渲染
  - 實作立方座標轉像素座標公式,將棋盤 121 格渲染為絕對定位的棋盤格元素,呈現六角星形狀
  - 以 CSS 漸層/陰影渲染六色立體錐形棋子外觀(`style.css` 新增對應樣式,不修改西洋跳棋既有樣式規則)
  - 渲染目前回合指示文字
  - 觀察結果:呼叫渲染後棋盤呈現六角星形狀,各方棋子以不同顏色且具立體感的外觀顯示於正確格子位置
  - _Requirements: 1.1, 1.4, 3.1, 3.2, 3.3, 9.1_
  - _Depends: 4.1_

- [x] 5.2 人數與席位選擇 UI
  - 提供 2/4/6 人數選擇介面,並可為各席位指定真人或 AI 操作
  - 選定後以 `createInitialState` 開始新對局並渲染棋盤
  - 觀察結果:選擇任一人數並指定席位後,棋盤依設定正確初始化並顯示於畫面
  - _Requirements: 2.1, 2.2_
  - _Depends: 5.1_

- [x] 5.3 玩家點擊操作與合法移動目標提示
  - 點擊己方棋子時呼叫 `getLegalMoves` 決定可選取狀態,並以外框標示所有合法移動目標(含單步與跳吃)
  - 點擊合法目標格時呼叫 `applyMove` 更新狀態並重新渲染;點擊其他方棋子、非棋盤區域或不合法目標格時不改變狀態
  - 提供「結束回合」操作,連續跳吃情境下玩家可主動選擇不繼續跳吃
  - 觀察結果:選取棋子後合法移動目標格外框正確顯示且與選取棋子高亮視覺不同;完成移動或取消選取後外框清除;連續跳吃情境下可透過結束回合操作主動切換回合
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 5.3, 5.4, 5.5, 6.1, 6.2, 6.3, 6.4, 9.2_
  - _Depends: 5.2_

- [x] 5.4 AI 回合整合
  - 偵測到輪到 AI 席位時鎖定真人互動,呼叫 `AIEngine.selectMove` 並套用;連續跳吃情境下自動重複呼叫直到該席位回合結束
  - 觀察結果:對局中輪到 AI 席位時棋盤自動完成走法(含連續跳吃的多步),真人玩家在此期間點擊棋盤無效果
  - _Requirements: 8.1, 8.2, 8.3, 8.4_
  - _Depends: 5.3_

- [x] 5.5 勝負顯示與重新開局
  - 對局結束時顯示勝方訊息並阻擋後續任何棋子操作
  - 提供重新開局按鈕,點擊後呼叫 `ChineseCheckersApp.start` 傳入的 `onExit` 回呼,交還控制權給棋類選擇外殼
  - 觀察結果:對局分出勝負後顯示明確勝方訊息且棋盤操作被阻擋;點擊重新開局後 `onExit` 被正確呼叫恰好一次
  - _Requirements: 7.1, 7.2, 7.3_
  - _Depends: 5.4_

- [x] 6. ChineseCheckersApp:整合入口
- [x] 6.1 實作 window.ChineseCheckersApp.start/onExit 契約
  - 實作 `ChineseCheckersApp.start(container, { onExit })`:於指定容器內顯示人數/席位選擇 UI 作為起點,保存 `onExit` 供重新開局使用
  - 將 `ChineseCheckersApp` 掛載為 `window.ChineseCheckersApp`,確保 `checkers-game` 既有的 `AppShell` 於存在性檢查(`typeof window.ChineseCheckersApp === "object" && typeof window.ChineseCheckersApp.start === "function"`)時可正確偵測到
  - 觀察結果:於瀏覽器開啟頁面,棋類選擇畫面點擊「中國跳棋」後不再顯示「尚未推出」訊息,而是正確進入人數/席位選擇畫面;`start` 不修改 `container` 以外的 DOM
  - _Requirements: 2.4_
  - _Depends: 5.5_

- [x] 7. Validation:測試
- [x]* 7.1 RulesEngine 單元測試
  - 覆蓋棋盤產生(恰 121 格、六星角各 10 格)、單步移動、跳吃(不移除被跳棋子)、連續跳吃(非強制)、勝負判定
  - 觀察結果:`node --test` 執行後,對應 Requirement 1、4、5、7 的驗證案例全數通過
  - _Requirements: 1.1, 1.2, 1.3, 4.1, 4.2, 4.3, 4.4, 4.5, 5.1, 5.2, 5.3, 5.4, 5.5, 7.1, 7.4_
  - _Boundary: ChineseCheckersRulesEngine_
  - _Depends: 3.3_

- [x]* 7.2 端對端與人工瀏覽器驗證
  - 驗證完整流程:於棋類選擇畫面選擇中國跳棋 → 選人數/席位 → 完成單步移動、跳吃、連續跳吃(含主動結束)→ AI 補位自動行動 → 對局結束顯示勝方 → 重新開局返回棋類選擇畫面
  - 驗證六色立體錐形棋子視覺與合法移動目標外框提示於瀏覽器中正確顯示
  - 觀察結果:人工於瀏覽器開啟確認上述情境皆符合預期,瀏覽器主控台無錯誤(比照 `checkers-game` 既有教訓:純程式碼閱讀無法發現排版類問題,務必實際開啟瀏覽器確認)
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 2.1, 2.2, 2.3, 2.4, 3.1, 3.2, 3.3, 6.1, 6.2, 6.3, 6.4, 7.1, 7.2, 7.3, 8.1, 8.2, 8.3, 8.4, 9.1, 9.2_
  - _Boundary: ChineseCheckersUIController, ChineseCheckersApp_
  - _Depends: 6.1, 7.1_

## Implementation Notes
- 任務 3.2 發現一項結構性規則性質(非 bug):由於跳吃**不移除**被跳過的棋子,且任一方向皆合法,棋子在完成一次跳吃後,幾乎必然可以「跳回去」(反向跳過同一顆棋子回到剛離開的空格)。因此 `continuingPiece` 不會單純因為「已無更多跳吃可走」而自動清空,只會透過該棋子改走單步移動,或呼叫 `endTurnWithoutFurtherJump` 主動結束。任務 4.1(AI 啟發式)與 5.3/5.4(UI 連續跳吃互動)實作時務必依賴 `endTurnWithoutFurtherJump` 作為結束連續跳吃的唯一/權威方式,不可假設跳吃鏈會自然耗盡。已於 `tests/chineseCheckersRules.test.js` 以專門測試驗證此性質。
- 任務 7.2 人工瀏覽器驗證:7 項情境(棋類選擇正確進入中國跳棋、六角星棋盤與六色立體錐形棋子顯示、合法移動目標外框提示、跳吃後被跳過棋子留在原位、結束回合按鈕、AI 補位自動行動、重新開局返回棋類選擇)全數確認通過。唯一觀察:中國跳棋棋盤高度較大(800×700px),「結束回合」/「重新開局」等控制項位於棋盤上方,若視窗較小可能需要向上捲動才看得到,屬於畫面可視性細節而非邏輯錯誤,未來若有餘力可考慮將控制項改為固定定位(sticky)以改善體驗。
