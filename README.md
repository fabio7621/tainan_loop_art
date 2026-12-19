# 臺南藝術雙年展｜迴圈／打開的環

往下捲動，走一趟湯德章紀念公園圓環的互動 3D 網頁。以 Vite、three.js 與 GSAP 製作。

捲動順序：開場 → 木環 → 迎風 → 文學館 → 消防廳 → 收尾。每換一站都會先拉回全島遠景；收尾在電腦上是全島遠景，在手機上是木環特寫。

## 執行

需要 Node.js 20.19 以上或 22.12 以上。

```bash
npm install
npm run dev
```

`npm run build` 會輸出到 `dist/`，可以放上任何靜態網站空間，`npm run preview` 可先預覽建置結果。直接雙擊 `index.html` 打不開，瀏覽器不允許本機檔案載入模型。

## 部署

推送到 `main` 後，`.github/workflows/deploy.yml` 會自動建置並發布到 GitHub Pages。第一次使用時，先到 repo 的 Settings → Pages，把 Source 設為 **GitHub Actions**。

## 資料夾

| 位置 | 內容 |
|---|---|
| `src/main.js` | 進入點，串起場景、故事與頁面 |
| `src/landmarks.js` | 各站的文字、照片與鏡頭設定 |
| `src/scene/` | 3D 場景：模型、燈光、鏡頭、底片效果、畫質調節 |
| `src/story/` | 捲動位置與鏡頭的對應、點選時的運鏡 |
| `src/page/` | 頁面元素：開場、文案欄、標示、索引、載入畫面、滑鼠操作 |
| `src/styles/` | 樣式與標題字型 |
| `public/` | 模型、照片、Draco 解碼器，原樣複製到網站 |
| `scripts/` | 產生模型與標題字型的工具 |

## 想改什麼，改哪裡

| 想調整 | 位置 |
|---|---|
| 各站文字、照片、授權標示、取景角度與順序 | `src/landmarks.js` 的 `STATIONS` |
| 開場大標與小字、收尾文字、GitHub 帳號 | `index.html` |
| 載入畫面至少停留幾秒 | `src/page/loader.js` 的 `MINIMUM_SECONDS` |
| 每一段要捲多長 | `src/story/story.js` 最上方的常數 |
| 島的轉速、鏡頭跟隨捲動的快慢、雜訊強度 | `src/main.js` 最上方的常數 |
| 大標大小、底色、白霧顏色 | `src/styles/style.css` 的 `:root` |
| 四角雲霧與文案側白霧的範圍 | `src/scene/film.js` 的 `measureCornerGlow`、`measureColumnHaze` |
| 雲霧飄動的快慢 | `src/scene/film.js` 的 `MIST_SPEED` |
| 手機版四角雲霧的濃淡 | `src/scene/film.js` 的 `PORTRAIT_GLOW_STRENGTH` |
| 手機版收尾特寫的遠近、俯角與位置 | `src/scene/camera-rig.js` 的 `FINALE_` 常數 |
| 游標木環的根數、自轉速度、展開程度與收回的快慢 | `src/page/cursor-ring.js` 最上方的常數 |
| 游標木環的大小與顏色 | `src/styles/style.css` 的 `.cursor-ring` |
| 島緣的 TAINAN 小字 | `src/scene/rim-text.js` 最上方的常數 |

改了大標或站名的用字後，執行 `npm run font` 重新產生標題字型。

## 更新模型

建模原始檔不在這個 repo。從 Blender 匯出 GLB 後，把路徑交給 `npm run model`：

```bash
npm run model -- ~/Desktop/tainan-blender/the_loop_tainan_v5_web.glb
```

會產生網頁用的精簡版 `public/models/island.glb`，不會改動原檔。物件名稱（例如 `Museum_Taiwan_Literature`）要維持不變，hover 與點擊是用名稱對應的。

## 照片授權

照片都經過裁切，網頁上也調整了色調。公開網站時請保留各站下方的標示。

| 檔案 | 作者 | 授權 |
|---|---|---|
| `loop-main`、`loop-detail` | 臺南市政府 | 政府網站資料開放宣告，需註明出處 |
| `wind-main`、`museum-detail` | Mrmarkertw | CC BY-SA 4.0 |
| `wind-detail` | Laxthree | CC BY-SA 4.0 |
| `museum-main` | 大三可 | CC BY-SA 4.0 |
| `fire-main` | SHCat | CC BY-SA 4.0 |
| `fire-detail` | Deepblue5042 | CC BY-SA 4.0 |

標題字型為 Chiron Hei HK，內文為 LINE Seed TW，皆為 SIL Open Font License 1.1。
