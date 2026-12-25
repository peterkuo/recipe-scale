# recipe-scale 專案規則

此為獨立的 GitHub Pages 靜態 Web App「倍數食譜卡」（Recipe Scale）。先讀相鄰的 `../webapp-kit/AGENTS.md` 及其共用章節（`design.md`、`languages.md`、`legal.md`、`publishing.md`、`docs/TASTE.md`）；無法存取時讀 [完整規則快照](docs/WEBAPP-RULES.md)。以繁體中文（台灣）溝通。

- 開工順序：`README.md` → `docs/HANDOFF.md` → `docs/KNOWLEDGE.md`（必先讀完第一、二層且絕不擅改真人原話與憲法）→ `docs/RIGHTS.md` → Git 狀態。
- 本專案嚴守無外部 CDN、CSS 禁用 `url()`／`@import`、100% 離線可用（`offline.html`）、18 語系完整翻譯、零死按鈕、所有 `localStorage` 與剪貼簿／分享呼叫包 `try/catch`。
- 視覺採厚磅棉紙索引卡擬物風格（純 CSS 漸層與投影，無圖片／無廉價 emoji 圖示），所有數字採用等寬排版 `tabular-nums`，頂部保留 `v001 · Beta` 與純文字 `by TaiOne`（`version.js` 維持嚴格 `const RELEASE = 'v001';`）。
- 分享動機二分（R053）：純個人／家庭廚房即時工具，公開網址分享鈕置於「？」說明頁頂端（不帶出任何自訂食譜），主卡僅提供實用的「複製配方」純文字按鈕。
- 防熄屏只用標準 Screen Wake Lock API，嚴禁使用無聲音訊防休眠。
- 公開目錄同步採投遞箱（`node tools/publish-app.mjs recipe-scale --publish --queue` 或 `directory-queue.mjs enqueue`）。
- 轉正（移除 `Beta` 標記）前須通過 `webapp-kit/docs/PERSONA-QA.md` 5 角色黑盒假人驗貨。
