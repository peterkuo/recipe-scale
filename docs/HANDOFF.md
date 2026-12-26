# 專案交接（recipe-scale）

## 目標與使用情境
- 產品名稱：**倍數食譜卡**（Recipe Scale），純靜態離線優先 Web App（W2-B #34）。
- 解決情境：廚房備料時手邊雞蛋只有 2 顆或麵粉只剩 180g，點一下食譜卡上任一食材改成現有量，整張食譜所有調料與克數立刻以穩定等寬數字等比連動換算。
- 裝置優先順序：一般全裝置工具（行動裝置單手直握優先，桌機滑鼠與鍵盤完整可用）。
- 目前版本標記：**`v002 · Beta`**（`version.js` 嚴格保持 `const RELEASE = 'v002';`）。

## 使用者已確認的偏好、專案例外及原因
- 2026-12-25 一次性授權：設計拍板、實作、自動化驗收、產生單檔 `offline.html`、獨立 `git` 提交、`gh` 建立公開倉 `peterkuo/recipe-scale`、啟用 GitHub Pages、公開目錄走 `directory-queue` 投遞箱、完成標準收尾與登記狀態板。
- 視覺美學對齊 `TASTE.md`：手寫厚磅棉紙索引卡擬物風格（純 CSS 材質光影、赤陶紅標題雙橫線、線條感 inline SVG，無廉價 emoji 圖示與 `url()`）。
- R053 分享歸類：主卡留低調「複製配方」（純文字，方便廚房貼給家人），公開工具網址分享按鈕放「？」說明頁頂端（絕不夾帶私人食譜）。
- 廚房防熄屏：僅使用標準 Screen Wake Lock API，絕不使用無聲音訊。
- 無特例減配：完整支援 18 語系（含 `ar` RTL 與 3 張內建經典範例卡）。

## 檔案分工、資料保存、版本與快取機制
- `index.html` / `style.css`：厚磅索引卡版面、R042 純文字 `v001 · Beta by TaiOne`、安全區留白、`prefers-reduced-motion`、無 `url()`。
- `recipes.js`：純邏輯模組（3 張內建範例卡、`formatQty` / `formatFactor` / `computeFactor` / `parseIngredientLines` / `normalizeState`），瀏覽器與 Node 單元測試共用。
- `app.js`：狀態管理、卡片切換、等比連動彈窗、劃記與清除 Undo Toast、自建／編輯／文字匯入／另存／二次確認刪除、Wake Lock、18 語系切換與 `window.onerror` 逃生橫幅。
- `locales.js`：完整 18 語系字典（含 3 張內建卡與全部 UI 文案，key 結構與佔位符完全一致）。
- `site.js` / `download.js` / `versions.js` / `sw.js` / `manifest.webmanifest`：瀏覽器自動更新、主畫面版手動更新、快取隔離、歷史版本折疊與單次 GoatCounter 瀏覽統計（僅正式站）。
- `localStorage` 鍵名：`recipe-scale.data.v1`（含 `schemaVersion: 1`）與 `recipe-scale.language`，全數包在 `try/catch` 並支援損毀 JSON 安全復原。

## 單檔離線版產生與驗收、授權和素材來源
- `node tools/icons.mjs` 以 Node `zlib` 純程式繪製厚磅食譜卡圖示（180 / 192 / 512 PNG）。
- `node tools/offline.mjs` 產生完全自給自足的 `offline.html`（含內嵌 CSS/JS/MIT 全文，移除 `sw`/更新/歷史區塊，保留 `#feedback` 與 `#moreApps` 精確白名單連結）。
- 授權：MIT License（`© 2026 TaiOne`），零外部素材／零第三方函式庫。

## 本次更新的通用偏好與範本同步狀態
- 2026-12-25：新建自 `webapp-kit` 範本基準並依最新規範（`TASTE.md`、`design.md`、`languages.md`、`legal.md`、`publishing.md`）對齊 `.webapp-kit` 與 `docs/WEBAPP-RULES.md`。

## 共用 webApps.html 與 GitHub 公開 webApps 目錄各自的登記及驗收狀態
- 待實作驗證與 GitHub Pages 上線後更新。

## 本機預覽、測試、建置及發布指令
```powershell
node tools/icons.mjs
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```
- `webapp-kit` 檢查：`node tools/stability-lint.mjs recipe-scale`、`node tools/stability-smoke.mjs recipe-scale`
- 公開目錄投遞箱：`node tools/publish-app.mjs recipe-scale --sync --queue`

## GitHub 儲存庫、分支、Pages 來源、正式網址
- 預計儲存庫：`https://github.com/peterkuo/recipe-scale`（公開，`main` 根目錄部署 Pages）
- 預計正式網址：`https://peterkuo.github.io/recipe-scale/`

## 如何查核線上版本與本機待發布內容
- 線上核對：`https://peterkuo.github.io/recipe-scale/version.js` 與首頁 `#version`。

## 統計、搜尋驗證及索引狀態
- GoatCounter：正式站 `/recipe-scale/` 單次瀏覽統計（`site.js`）；未申請額外 Google Search Console 驗證標籤。

## 已測項目與結果、實機待測項目
- 2026-12-26（`v002` 依 `docs/REVIEW.md` 完成 Top 3 與關鍵 Bug 修繕）：
  - 編輯器保留既有食材 ID，存檔時同步清理已刪食材的劃記孤兒 ID、不無故清空縮放狀態，內建卡轉自訂卡時轉移有效劃記並清理舊 ID；補齊編輯器底部「取消」鈕與刪除卡片 6 秒 Undo Toast。
  - 縮放狀態下 `#cardYield` 明確標註原產量，複製配方同步帶入產量且 `1×` 免印 `(×1.00)`；點右上角 `#factorReadout` 可直接輸入任意倍率（`0.01–100`）；修正極端倍率夾值時 `#anchorCaption` 同步與 `scaleInput` 對稱步進（下限 `0.01`）。
  - 強化 `parseIngredientLines` 支援 `1. ` / `2) ` 編號前綴與無空白中文寫法（如 `200g高筋麵粉`、`高筋麵粉200g`、`2顆雞蛋`、`1.5大匙醬油`）。
  - 主卡 80/20 減法：移除重複的 `#resetScale` 與常駐 `.scale-hint`（`#prepProgress` 移至 `.ratio-strip` 右側），空狀態隱藏 `.tabs-bar`，並在「？」彈窗於有隱藏內建卡時提供恢復入口；`#toast` 升級 `popover="manual"`（R098 Top Layer）。
  - 全 18 語系補齊新增鍵值，重建 `offline.html`。
  - 自動化驗證：`node --test tools/verify.mjs` 19/19 全過、`stability-lint` 0 error / 0 warn、`stability-smoke` 5/5 gates 全過。
- 實機待測項目：iPhone / Android Wake Lock、長按選字與加入主畫面獨立安裝。

## 已知限制與下一步
- 實機 iPhone / Android Wake Lock、長按選字與加入主畫面獨立安裝仍待實機抽測。
- 未來拍板轉正（移除 `Beta`）前，須通過 `webapp-kit/docs/PERSONA-QA.md` 5 角色黑盒假人驗貨。
