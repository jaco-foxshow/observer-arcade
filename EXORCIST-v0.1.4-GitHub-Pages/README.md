# 驅魔人－帝獄：封印之門
## EXORCIST — V0.1.4（GitHub Pages 靜態網站版）

陸千萬人 60million.monster 原創街機遊戲。

本包從已公開的 V0.1.4 匯出，包含全部遊戲邏輯、電腦與手機操作、雙指觸控修正、敵人、三屬性、玉璽、魔王 BUFF、積分和本機紀錄。僅將圖片及音效拆成獨立資源；未調整遊戲機制或難度。

### 直接遊玩

1. 將 ZIP 完整解壓縮。
2. 開啟 `index.html`。圖片皆採相對路徑。
3. 若本機瀏覽器限制音效或檔案載入，建議在解壓縮資料夾開啟終端機，執行 `python -m http.server 8000`，再於瀏覽器開啟 `http://localhost:8000/`。本機執行無需安裝任何專案依賴。

### GitHub Pages 部署

1. 建立或使用自己的 GitHub 儲存庫。
2. 將本 ZIP 解壓縮後的**所有檔案及 assets 資料夾**上傳至欲部署的目錄（例如儲存庫根目錄）。
3. 確認該目錄直接包含 `index.html`，並保留 `assets/` 內原有資料夾結構與大小寫。
4. 在 GitHub 儲存庫 Settings → Pages 中，將來源設定為 Deploy from a branch，選擇上傳所在的分支（例如 main）及根目錄 /(root)，或自行指定相符的部署目錄。
5. 等待部署完成後，開啟 GitHub Pages 網址。所有資源均使用相對路徑，支援 `https://<帳號>.github.io/<儲存庫>/` 子路徑。

這是一個純靜態網站，不需要 Node.js 打包、Firebase、API 金鑰、GitHub Actions、ChatGPT 帳號或登入功能。

### 檔案結構

- `index.html`：遊戲與介面
- `style.css`：電腦、手機及橫向畫面樣式
- `game.js`：完整遊戲邏輯（含畫面繪製、操控、積分及本機紀錄）
- `sprites.js`：獨立 PNG 圖片路徑與預載入
- `sounds.js`：獨立 WAV 路徑對照
- `assets/images/hero/`：4 張帝獄造型
- `assets/images/monsters/`：18 張小怪、中怪、魔王
- `assets/images/seals/`：18 張玉璽
- `assets/images/projectiles/`：12 張彈體動畫幀
- `assets/images/background/`：1 張封印之門靜態背景
- `assets/audio/`：16 個 WAV 音效
- `.nojekyll`：GitHub Pages 靜態資源處理
- `原始版本.txt`：匯出的正式版本資訊

全部 PNG 由 V0.1.4 遊戲的原始 RGBA 素材逐張無損拆出；背景由正式版的固定繪製程式產生。素材是實際遊戲解析度，不包含之前的大尺寸美術概念圖。火光、粒子、護盾、UI 等動態效果保留程式繪製。音效依正式版 Web Audio 振盪器原設定的波形、音高變化、音量與時間重新輸出成 WAV，實際音色可能與各瀏覽器即時產生略有差異。

圖片可以直接用像素繪圖軟體修改；保留檔名即可讓遊戲讀到新版本。音效可以替換同名 WAV。若更改檔名，請同步修改 sprites.js 或 sounds.js。請避免放大 PNG 原始尺寸，維持檔案小巧。

### 注意

- 本機排行使用 localStorage；更換部署網址、瀏覽器或裝置時，不會移轉舊網址的個人分數。
- 部分瀏覽器需要先點擊開始或音效按鍵，才允許播放聲音。
- 本 ZIP 是供自行部署的匯出副本，未改動原公開網站。
