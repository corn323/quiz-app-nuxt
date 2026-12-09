<template>
  <div class="page">
    <header class="page-header">
      <div>
        <h1 class="page-title">關於 quiz-app-nuxt</h1>
        <div class="page-subtitle">給老師的出題與題庫工具</div>
      </div>
    </header>
    <div class="page-scroll">
      <div class="about-content">
        <section class="card about-card">
          <h2>起源</h2>
          <p>
            這是一款輔助考卷製作的軟體，靈感來自與多位老師的討論。許多老師在製作考卷時，
            花費大量時間輸入題目與整理歷屆試題，因此有了這個專案：把題庫管理、數學公式輸入、
            本機 OCR 辨識與考卷排版整合在一個桌面工具裡。
          </p>
        </section>

        <section class="card about-card">
          <h2>主要功能</h2>
          <ul>
            <li>題庫管理：關鍵字搜尋、標籤／題型／科目／章節篩選、批次操作。</li>
            <li>題目編輯器：文字與 LaTeX 公式混合輸入，選項與答案管理。</li>
            <li>本機 OCR：從圖片、剪貼簿或 PDF 辨識數學公式，不需網路與獨立顯卡。</li>
            <li>考卷編輯器：從題庫挑題、調整順序、自訂排版，多頁預覽。</li>
            <li>範本系統：完整的頁面、字型、題目配置設定可儲存重用。</li>
            <li>DOCX 匯出：以 Word 原生 Office Math（OMML）輸出可編輯的數學公式。</li>
            <li>資料安全：本機 SQLite 儲存，備份還原、JSON 匯入匯出、舊版資料庫移轉。</li>
          </ul>
        </section>

        <section class="card about-card">
          <h2>隱私</h2>
          <p>所有資料（題庫、考卷、範本、OCR 圖片與辨識結果）都保存在您電腦上的應用程式資料目錄，不會上傳到任何伺服器。</p>
        </section>

        <section class="card about-card">
          <h2>作者</h2>
          <p>我是玉米，自學的全端工程師。若有任何問題或建議，歡迎聯絡：</p>
          <p>Email：<a href="mailto:contact@corn323.com">contact@corn323.com</a></p>
          <p>網站：<a href="https://web.corn323.com" target="_blank" rel="noreferrer">web.corn323.com</a></p>
        </section>
      </div>
    </div>
  </div>
</template>

<style scoped>
.about-content {
  max-width: 760px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.about-card {
  padding: 16px 18px;
}

.about-card h2 {
  font-size: 14px;
  margin-bottom: 8px;
}

.about-card p {
  color: var(--ink-2);
  font-size: 13px;
  line-height: 1.7;
  margin-bottom: 4px;
}

.about-card ul {
  margin: 0;
  padding-left: 18px;
  font-size: 13px;
  color: var(--ink-2);
  line-height: 1.8;
}
</style>
