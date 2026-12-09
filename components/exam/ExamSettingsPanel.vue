<template>
  <div class="settings-panel">
    <details open class="settings-group">
      <summary class="settings-summary">考卷資訊</summary>
      <div class="settings-body">
        <div class="field">
          <label class="field-label">學校名稱</label>
          <input v-model="settings.info.schoolName" class="input" placeholder="例如：臺中市立某某國民中學" />
        </div>
        <div class="field">
          <label class="field-label">考試名稱</label>
          <input v-model="settings.info.examTitle" class="input" placeholder="例如：第一次段考數學科" />
        </div>
        <div class="grid-2">
          <div class="field">
            <label class="field-label">科目</label>
            <input v-model="settings.info.subject" class="input" />
          </div>
          <div class="field">
            <label class="field-label">年級</label>
            <input v-model="settings.info.grade" class="input" />
          </div>
          <div class="field">
            <label class="field-label">班級</label>
            <input v-model="settings.info.className" class="input" />
          </div>
          <div class="field">
            <label class="field-label">考試日期</label>
            <input v-model="settings.info.examDate" class="input" placeholder="例如：2026-12-10" />
          </div>
        </div>
        <div class="field">
          <label class="field-label">考試說明</label>
          <textarea v-model="settings.info.instructions" class="textarea" rows="2" placeholder="作答注意事項…"></textarea>
        </div>
        <div class="row checks">
          <label class="check"><input v-model="settings.info.showStudentName" type="checkbox" /> 姓名欄</label>
          <label class="check"><input v-model="settings.info.showSeatNumber" type="checkbox" /> 座號欄</label>
        </div>
      </div>
    </details>

    <details class="settings-group">
      <summary class="settings-summary">頁面</summary>
      <div class="settings-body">
        <div class="grid-2">
          <div class="field">
            <label class="field-label">紙張尺寸</label>
            <select v-model="settings.page.size" class="select">
              <option value="A4">A4</option>
              <option value="A5">A5</option>
              <option value="Letter">Letter</option>
            </select>
          </div>
          <div class="field">
            <label class="field-label">方向</label>
            <select v-model="settings.page.orientation" class="select">
              <option value="portrait">直向</option>
              <option value="landscape">橫向</option>
            </select>
          </div>
        </div>
        <div class="field">
          <label class="field-label">邊界（mm）</label>
          <div class="grid-4">
            <label class="mini-field">上<input v-model.number="settings.page.marginTop" class="input" type="number" min="0" max="80" /></label>
            <label class="mini-field">下<input v-model.number="settings.page.marginBottom" class="input" type="number" min="0" max="80" /></label>
            <label class="mini-field">左<input v-model.number="settings.page.marginLeft" class="input" type="number" min="0" max="80" /></label>
            <label class="mini-field">右<input v-model.number="settings.page.marginRight" class="input" type="number" min="0" max="80" /></label>
          </div>
        </div>
      </div>
    </details>

    <details class="settings-group">
      <summary class="settings-summary">文字樣式</summary>
      <div class="settings-body">
        <div class="field">
          <label class="field-label">字型</label>
          <select v-model="settings.typography.fontFamily" class="select">
            <option v-for="font in FONT_OPTIONS" :key="font" :value="font">{{ font }}</option>
          </select>
        </div>
        <div class="grid-3">
          <label class="mini-field">標題級數（pt）<input v-model.number="settings.typography.titleSize" class="input" type="number" min="8" max="48" step="0.5" /></label>
          <label class="mini-field">題目級數（pt）<input v-model.number="settings.typography.bodySize" class="input" type="number" min="6" max="36" step="0.5" /></label>
          <label class="mini-field">選項級數（pt）<input v-model.number="settings.typography.optionSize" class="input" type="number" min="6" max="36" step="0.5" /></label>
          <label class="mini-field">行距<input v-model.number="settings.typography.lineSpacing" class="input" type="number" min="1" max="3" step="0.05" /></label>
          <label class="mini-field">段落間距（pt）<input v-model.number="settings.typography.paragraphSpacing" class="input" type="number" min="0" max="40" step="0.5" /></label>
          <label class="mini-field">題目間距（pt）<input v-model.number="settings.typography.questionSpacing" class="input" type="number" min="0" max="60" step="0.5" /></label>
        </div>
      </div>
    </details>

    <details class="settings-group">
      <summary class="settings-summary">題目配置</summary>
      <div class="settings-body">
        <div class="grid-2">
          <div class="field">
            <label class="field-label">題號樣式</label>
            <select v-model="settings.layout.questionNumberStyle" class="select">
              <option value="arabic-dot">1. 2. 3.</option>
              <option value="arabic-paren">(1) (2) (3)</option>
              <option value="chinese-dot">一、二、三、</option>
            </select>
          </div>
          <div class="field">
            <label class="field-label">選項標示</label>
            <select v-model="settings.layout.optionLabelStyle" class="select">
              <option value="alpha">A. B. C.</option>
              <option value="numeric">1. 2. 3.</option>
            </select>
          </div>
          <div class="field">
            <label class="field-label">每行選項數</label>
            <select v-model.number="settings.layout.optionsPerRow" class="select">
              <option :value="1">1</option>
              <option :value="2">2</option>
              <option :value="3">3</option>
              <option :value="4">4</option>
            </select>
          </div>
          <div class="field">
            <label class="field-label">分段標題</label>
            <input v-model="settings.layout.sectionHeading" class="input" placeholder="例如：第一部分：選擇題" />
          </div>
        </div>
        <div class="row checks">
          <label class="check"><input v-model="settings.layout.showPoints" type="checkbox" /> 顯示配分</label>
          <label class="check"><input v-model="settings.layout.showAnswers" type="checkbox" /> 附答案頁</label>
          <label class="check"><input v-model="settings.layout.indentOptions" type="checkbox" /> 選項縮排</label>
        </div>
      </div>
    </details>

    <details class="settings-group">
      <summary class="settings-summary">頁首／頁尾</summary>
      <div class="settings-body">
        <div class="field">
          <label class="check"><input v-model="settings.headerFooter.headerEnabled" type="checkbox" /> 顯示頁首</label>
          <input v-model="settings.headerFooter.headerText" class="input" :disabled="!settings.headerFooter.headerEnabled" placeholder="頁首文字" />
        </div>
        <div class="field">
          <label class="check"><input v-model="settings.headerFooter.footerEnabled" type="checkbox" /> 顯示頁尾</label>
          <input v-model="settings.headerFooter.footerText" class="input" :disabled="!settings.headerFooter.footerEnabled" placeholder="頁尾文字" />
        </div>
        <label class="check"><input v-model="settings.headerFooter.showPageNumber" type="checkbox" /> 顯示頁碼</label>
      </div>
    </details>
  </div>
</template>

<script setup lang="ts">
import type { ExamSettings } from '~~/shared/exam'
import { FONT_OPTIONS } from '~~/shared/exam'

const settings = defineModel<ExamSettings>({ required: true })
</script>

<style scoped>
.settings-panel {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.settings-group {
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: var(--surface);
  overflow: hidden;
}

.settings-summary {
  padding: 9px 12px;
  font-size: 12.5px;
  font-weight: 650;
  color: var(--ink-2);
  cursor: pointer;
  user-select: none;
  background: var(--surface-2);
}

.settings-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
}

.grid-2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}

.grid-3 {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}

.grid-4 {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 6px;
}

.mini-field {
  display: flex;
  flex-direction: column;
  gap: 3px;
  font-size: 11.5px;
  color: var(--ink-3);
}

.mini-field .input {
  min-height: 28px;
  padding: 3px 7px;
}

.checks {
  gap: 14px;
  flex-wrap: wrap;
}

.check {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12.5px;
  cursor: pointer;
}
</style>
