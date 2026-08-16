"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const {
  ChineseCheckersUIController,
  ChineseCheckersApp,
} = require("../chineseCheckers.js");
const { AppShell } = require("../app.js");

/**
 * 任務 6.1:涵蓋 `ChineseCheckersApp.start(container, { onExit })` 契約
 * (Requirement 2.4)——啟動時於指定容器內顯示人數/席位選擇畫面、保存
 * `onExit` 供重新開局使用,以及 `window.ChineseCheckersApp` 掛載本身。
 *
 * 專案未安裝 jsdom/puppeteer(比照既有教訓,見
 * tests/chineseCheckersUIRender.test.js 開頭註解),因此以下測試以一個
 * 最小可用的假 DOM(FakeElement/FakeDocument,僅支援 `render`/
 * `renderSeatSelection` 實際用到的 API 子集:createElement、appendChild、
 * className/classList、dataset、textContent、addEventListener/click、
 * 以 `.class` 選擇器運作的 querySelector、以及會清空子節點的
 * `innerHTML = ""` 賦值)驗證 `start` 的真實端對端行為(渲染席位選擇畫面
 * → 選人數 → 確認開局 → 點擊重新開局 → `onExit` 被呼叫),而非僅檢查
 * 型別/存在性。`window.ChineseCheckersApp` 全域掛載本身(而非其內容)
 * 於 Node 下以「重新載入模組前先設置假 `global.window`」的方式驗證,
 * 詳見狀態報告 CONCERNS(仍建議搭配任務 7.2 的人工瀏覽器驗證)。
 */

class FakeClassList {
  constructor() {
    this._set = new Set();
  }
  add(c) {
    this._set.add(c);
  }
  remove(c) {
    this._set.delete(c);
  }
  contains(c) {
    return this._set.has(c);
  }
}

class FakeElement {
  constructor(tagName) {
    this.tagName = tagName;
    this._className = "";
    this.textContent = "";
    this.dataset = {};
    this.children = [];
    this.parentNode = null;
    this.classList = new FakeClassList();
    this._listeners = {};
    this._innerHTML = "";
    this.style = {};
  }
  set className(v) {
    this._className = v;
    this.classList = new FakeClassList();
    String(v)
      .split(/\s+/)
      .filter(Boolean)
      .forEach((c) => this.classList.add(c));
  }
  get className() {
    return this._className;
  }
  set innerHTML(v) {
    this._innerHTML = v;
    if (v === "") {
      this.children = [];
    }
  }
  get innerHTML() {
    return this._innerHTML;
  }
  appendChild(child) {
    child.parentNode = this;
    this.children.push(child);
    return child;
  }
  addEventListener(evt, fn) {
    (this._listeners[evt] = this._listeners[evt] || []).push(fn);
  }
  click() {
    (this._listeners.click || []).forEach((fn) => fn());
  }
  querySelector(selector) {
    return findDescendant(this, selector);
  }
}

function elementMatches(el, selector) {
  if (selector.startsWith(".")) {
    return el.classList && el.classList.contains(selector.slice(1));
  }
  return false;
}

function findDescendant(el, selector) {
  for (const child of el.children) {
    if (elementMatches(child, selector)) return child;
    const found = findDescendant(child, selector);
    if (found) return found;
  }
  return null;
}

const fakeDocument = {
  createElement(tag) {
    return new FakeElement(tag);
  },
};

function findByClass(root, className) {
  if (root.classList && root.classList.contains(className)) return root;
  return findDescendant(root, `.${className}`);
}

test("ChineseCheckersApp.start 是可呼叫的函式,簽章為 (container, options)", () => {
  assert.equal(typeof ChineseCheckersApp.start, "function");
  assert.equal(ChineseCheckersApp.start.length, 2);
});

test("ChineseCheckersApp.start: 於容器內渲染人數/席位選擇畫面作為起點,且不拋出例外", () => {
  global.document = fakeDocument;
  try {
    const container = new FakeElement("div");
    assert.doesNotThrow(() => {
      ChineseCheckersApp.start(container, { onExit: () => {} });
    });

    const wrapper = findByClass(container, "cc-seat-selection");
    assert.ok(wrapper, "應渲染出人數/席位選擇畫面 (.cc-seat-selection)");

    const heading = wrapper.children.find((c) => c.tagName === "h2");
    assert.equal(heading.textContent, "選擇中國跳棋對戰人數");
  } finally {
    delete global.document;
  }
});

test("ChineseCheckersApp.start: 不修改傳入 container 以外的 DOM(僅在該容器內建立子節點)", () => {
  global.document = fakeDocument;
  try {
    const container = new FakeElement("div");
    const sibling = new FakeElement("div");
    sibling.className = "sibling-untouched";

    ChineseCheckersApp.start(container, { onExit: () => {} });

    assert.equal(sibling.children.length, 0);
    assert.equal(sibling.classList.contains("cc-seat-selection"), false);
  } finally {
    delete global.document;
  }
});

test("ChineseCheckersApp.start: 端對端 -- 選人數/確認開局後點擊重新開局,options.onExit 被呼叫恰好一次 (Requirement 2.4)", () => {
  global.document = fakeDocument;
  try {
    const container = new FakeElement("div");
    let exitCallCount = 0;

    ChineseCheckersApp.start(container, {
      onExit: () => {
        exitCallCount += 1;
      },
    });

    const wrapper = findByClass(container, "cc-seat-selection");
    const countRow = findByClass(wrapper, "cc-seat-selection-counts");
    const btn2 = countRow.children.find((c) => c.dataset.playerCount === "2");
    assert.ok(btn2, "應存在「2 人」按鈕");
    btn2.click();

    const confirmBtn = findByClass(container, "cc-seat-confirm");
    assert.ok(confirmBtn);
    confirmBtn.click();

    const boardWrapper = findByClass(container, "chinese-checkers-board-wrapper");
    assert.ok(boardWrapper, "確認開局後應顯示棋盤畫面");

    const restartBtn = findByClass(boardWrapper, "cc-restart-button");
    assert.ok(restartBtn, "棋盤畫面應含重新開局按鈕");

    assert.equal(exitCallCount, 0);
    restartBtn.click();
    assert.equal(exitCallCount, 1, "點擊重新開局後,ChineseCheckersApp.start 傳入的 onExit 應被呼叫恰好一次");
  } finally {
    delete global.document;
    ChineseCheckersUIController.setExitHandler(null);
  }
});

test("ChineseCheckersApp.start 保存的 onExit 由 ChineseCheckersUIController.setExitHandler 接手(重新啟動時可覆寫前一次的 onExit)", () => {
  global.document = fakeDocument;
  try {
    const containerA = new FakeElement("div");
    const containerB = new FakeElement("div");
    let aCalls = 0;
    let bCalls = 0;

    ChineseCheckersApp.start(containerA, { onExit: () => (aCalls += 1) });
    ChineseCheckersApp.start(containerB, { onExit: () => (bCalls += 1) });

    ChineseCheckersUIController._onExit();
    assert.equal(aCalls, 0);
    assert.equal(bCalls, 1);
  } finally {
    delete global.document;
    ChineseCheckersUIController.setExitHandler(null);
  }
});

test("window.ChineseCheckersApp 全域掛載: 模組載入時若存在 global.window,則掛載 start 為函式(guarded, Node 下不掛載/不拋例外)", () => {
  const modulePath = require.resolve("../chineseCheckers.js");
  delete require.cache[modulePath];
  const fakeWindow = {};
  global.window = fakeWindow;
  try {
    assert.doesNotThrow(() => {
      require("../chineseCheckers.js");
    });
    assert.equal(typeof fakeWindow.ChineseCheckersApp, "object");
    assert.equal(typeof fakeWindow.ChineseCheckersApp.start, "function");
  } finally {
    delete global.window;
    delete require.cache[modulePath];
    // 還原一般(無 global.window)狀態下的快取模組,避免影響同檔案後續測試
    require("../chineseCheckers.js");
  }
});

test("app.js 的 AppShell._resolveChineseCheckersHandler 在模擬的 globalObj 上能正確偵測到 ChineseCheckersApp.start(不需真實瀏覽器)", () => {
  const globalObj = { ChineseCheckersApp };
  const decision = AppShell._resolveChineseCheckersHandler(globalObj);
  assert.equal(decision.action, "start");
  assert.equal(decision.start, ChineseCheckersApp.start);
});

test("app.js 的 AppShell._resolveChineseCheckersHandler 在缺少 ChineseCheckersApp 時降級為 show-unavailable(回歸驗證,確認本任務未破壞既有優雅降級行為)", () => {
  const decision = AppShell._resolveChineseCheckersHandler({});
  assert.equal(decision.action, "show-unavailable");
});
