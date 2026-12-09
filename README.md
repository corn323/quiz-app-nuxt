# quiz-app-nuxt

給老師使用的出題工具：題庫管理、數學公式輸入、**本機離線 OCR**，以及可自訂版面的考卷產生器（DOCX，含 Word 原生 Office Math 公式）。

目前版本：**3.0.0**（下載安裝檔請見 [GitHub Releases](https://github.com/corn323/quiz-app-nuxt/releases)）。

> 3.0 版將原本的 Nuxt 3.8 + Vuetify + Prisma + tRPC 架構重構為 Nuxt 4 + 自訂設計系統 + `node:sqlite` + 型別化 IPC，並保留舊版資料的完整移轉能力。

## 主要功能

- **題庫管理**：關鍵字搜尋、標籤／題型／科目／章節篩選、批次刪除、批次加入考卷。
- **題目編輯器**：文字與 LaTeX 公式混合的區塊式內容（Text / Inline Math / Display Math / Image），選項、答案、解析、標籤、難度、來源。
- **本機 OCR**：從圖片、剪貼簿或 PDF 辨識數學公式為 LaTeX；可裁切辨識區域、編輯結果、預覽、插入題目。純 CPU 推論、完全離線、不會阻塞 UI。
- **考卷編輯器**：從題庫挑題、調整順序、打亂選項、逐題編輯、即時多頁 A4 預覽。
- **範本系統**：頁面尺寸／方向／邊界、字型字級、行距、題號與選項樣式、配分與答案頁、頁首頁尾等完整排版設定，可儲存、複製、設為預設。
- **DOCX 匯出**：以 temml（LaTeX → MathML）＋ mathml2omml 產生真正的 OMML，公式在 Word 中可編輯；MathLive 專用指令會先正規化，單一公式轉換失敗時會保留原文並繼續匯出整份考卷。預覽計算的分頁位置會同步套用到輸出。
- **資料安全**：資料庫位於 Electron `userData`、備份／還原、題庫 JSON 匯入匯出、舊版 Prisma `questions.db` 自動移轉（原始檔先備份）。

## 技術架構

| 層 | 技術 |
|---|---|
| 桌面外殼 | Electron 45（contextIsolation 開啟、nodeIntegration 關閉、sandbox 開啟） |
| 前端 | Nuxt 4 / Vue 3.5 / TypeScript strict、自訂 CSS 設計系統、KaTeX、MathLive |
| 資料庫 | `node:sqlite`（Electron 內建，零原生依賴），版本化 Migration |
| IPC | `contextBridge` 暴露單一 `invoke(channel, payload)`，以 zod 在 main process 驗證所有輸入 |
| OCR | ONNX Runtime（onnxruntime-node）＋ RapidLaTeXOCR 模型，於獨立子程序（Electron as Node）執行 |
| 文件 | docx（OMML 注入）、temml、mathml2omml |

## 數學公式

公式從輸入到輸出都經過同一份 LaTeX 正規化（`shared/math/latex.ts`）：

- **輸入**：MathLive（編輯器與虛擬數學鍵盤）。
- **畫面顯示**：KaTeX（題庫、題目編輯器、考卷預覽、OCR 預覽）。
- **DOCX 匯出**：Temml → MathML → OMML；若 Temml 不支援，改用 KaTeX 的 MathML 輸出再轉換，仍失敗時才在文件中以原文標示，不會中斷整份考卷的匯出。

MathLive 專用指令（`\exponentialE`、`\imaginaryI`、`\differentialD`、`\placeholder` 等）會先轉成標準 LaTeX，再交給顯示與匯出引擎。支援範圍以 KaTeX 與 Temml 共同支援的語法為準，涵蓋基本運算、分數根號、希臘字母、三角與反三角函數、極限微分積分、求和連乘、矩陣行列式、分段函數、集合邏輯、機率統計、數學字體與裝飾符號；`tests/math.test.ts` 逐一驗證這些公式的畫面渲染、資料庫來回與 DOCX 轉換。遇到不支援的指令時，畫面會顯示明確的錯誤提示與原始 LaTeX，不會讓整個題目消失。

### 目錄結構

```
app.vue              Nuxt 入口
pages/              頁面路由
components/         Vue 元件
composables/        前端 composables
assets/             樣式與靜態資源
shared/             前端與 Electron 共用的型別、zod schema、內容模型、DOCX 產生器
electron/
  main.ts            主程序入口（視窗、生命週期、IPC 註冊）
  preload.ts         contextBridge API
  window.ts          app:// 協定與視窗建立
  ipc/               IPC dispatcher 與各領域 handler
  db/                SQLite 開啟、Migration、Repository、舊版資料移轉
  ocr/               OCR 引擎（前處理、ONNX 推論、worker、manager、模型管理）
  services/          路徑解析與應用程式 context
scripts/             建置、開發、OCR 樣本產生與 benchmark
tests/               Vitest 單元／整合測試
resources/ocr/       OCR 模型與 manifest（模型檔不進版控）
```

## 安裝

從 [GitHub Releases](https://github.com/corn323/quiz-app-nuxt/releases) 下載對應平台的安裝檔：

| 平台 | 檔案 | 說明 |
|---|---|---|
| Windows x64 | `quiz-app-nuxt Setup 3.0.0.exe` | NSIS 安裝程式，可選擇安裝目錄 |
| macOS Intel x64 | `quiz-app-nuxt-3.0.0-x64.dmg` | Intel 處理器 |
| macOS Apple Silicon arm64 | `quiz-app-nuxt-3.0.0-arm64.dmg` | M 系列晶片 |
| Linux x64 | `quiz-app-nuxt-3.0.0.AppImage` | 需先 `chmod +x` |

安裝檔目前**未簽章**：Windows 可能顯示 SmartScreen 警告，macOS 可能被 Gatekeeper 阻擋（右鍵「打開」或在系統設定中允許）。安裝或升級前建議先備份題庫資料。

## 資料位置與版本升級

- 題庫、考卷、範本、備份與 OCR 模型都保存在 Electron 的 `userData` 目錄，不會上傳到伺服器。
- 先前的版本曾使用不同的應用程式名稱；新版啟動時會自動沿用既有資料目錄，不會建立空白題庫，也不會刪除原有資料。
- 舊版 Prisma `questions.db` 會在啟動時自動匯入（原始檔先備份）。也可以在設定的進階區域手動匯入。

## 開發

需求：Node.js 22+、pnpm 10。

```bash
pnpm install
pnpm dev            # 啟動 Nuxt dev server 與 Electron
```

常用指令：

```bash
pnpm typecheck      # vue-tsc（前端）＋ tsc（Electron/共用程式碼）
pnpm lint           # ESLint
pnpm test           # Vitest
pnpm build:renderer # nuxt generate → .output/public
pnpm build:electron # esbuild → dist-electron/
pnpm build          # 上述兩者＋electron-builder（依目前平台產生安裝檔）
pnpm pack           # 只產生 dist/win-unpacked 等未封裝目錄（不建立安裝檔）
```

CI：`.github/workflows/ci.yml` 在 push 與 PR 至 `main` 時執行 typecheck、lint、test；`.github/workflows/release.yml` 在推送 `v*` Tag 時於 Windows、macOS、Linux 打包並建立 GitHub Release。

## OCR 模型

模型不進版控。將下列檔案放入 `resources/ocr/models/rapid-latex-ocr/`（可由 RapidLaTeXOCR 的 ONNX release 或
`https://huggingface.co/inYourOwnBrowser/rapid-latex-ocr-onnx` 取得）：

```
image_resizer.onnx
encoder.onnx
decoder.onnx
tokenizer.json
```

`resources/ocr/models/manifest.json` 記錄版本、授權與每個檔案的 SHA-256；設定頁面可驗證完整性，亦可匯入外部模型包資料夾。
應用程式在模型缺失時會顯示明確錯誤，不會在背景下載模型。

重建 OCR 測試樣本與效能報告：

```bash
pnpm ocr:samples     # 以 Electron 渲染 LaTeX 樣本圖片（ocr-samples/）
pnpm ocr:benchmark   # 執行辨識並輸出準確率、速度與記憶體報告
python scripts/reference-ocr.py   # （選用）以 pip 版 rapid_latex_ocr 產生對照輸出
```

## 授權

本專案程式碼見 [LICENSE](LICENSE)。OCR 模型：LaTeX-OCR 為 MIT、RapidLaTeXOCR 為 Apache-2.0。

## 聯絡方式

- Email: contact@corn323.com
- 網站: https://web.corn323.com
