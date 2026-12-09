const fs = require('node:fs')
const path = require('node:path')
const { app, BrowserWindow, nativeImage } = require('electron')
const temml = require('temml')

const OUT_DIR = path.join(__dirname, '..', 'ocr-samples')

const SAMPLES = [
  { id: 'frac-superscript', latex: String.raw`\frac{x^{2}}{a^{2}}-\frac{y^{2}}{b^{2}}=1`, quality: 'clear' },
  { id: 'sqrt', latex: String.raw`\sqrt{x^{2}+y^{2}}`, quality: 'clear' },
  { id: 'integral', latex: String.raw`\int_{0}^{1} x^{2}\,dx = \frac{1}{3}`, quality: 'clear' },
  { id: 'sum-series', latex: String.raw`\sum_{n=1}^{\infty} \frac{1}{n^{2}} = \frac{\pi^{2}}{6}`, quality: 'clear' },
  { id: 'matrix', latex: String.raw`\begin{pmatrix} a & b \\ c & d \end{pmatrix}`, quality: 'clear' },
  { id: 'greek', latex: String.raw`\alpha + \beta = \gamma`, quality: 'clear' },
  { id: 'subscripts', latex: String.raw`x_{1}^{2} + x_{2}^{2} = r^{2}`, quality: 'clear' },
  { id: 'nested-frac', latex: String.raw`\frac{1}{1+\frac{1}{1+\frac{1}{x}}}`, quality: 'clear' },
  { id: 'quadratic', latex: String.raw`x = \frac{-b \pm \sqrt{b^{2}-4ac}}{2a}`, quality: 'clear' },
  {
    id: 'chinese-mixed',
    html: String.raw`已知 <span class="math">\frac{a}{b} = 2</span>，求 <span class="math">a + b</span> 的值。`,
    latex: String.raw`已知 \frac{a}{b} = 2，求 a+b 的值`,
    quality: 'clear',
  },
  {
    id: 'chinese-stem',
    html: String.raw`設二次函數 <span class="math">f(x) = ax^{2} + bx + c</span>，若 <span class="math">f(1) = 0</span>，則下列何者正確？`,
    latex: String.raw`設二次函數 f(x) = ax^{2} + bx + c，若 f(1) = 0`,
    quality: 'clear',
  },
  { id: 'multiline', latex: String.raw`\frac{a}{b} = \frac{c}{d} \\ \Rightarrow ad = bc`, quality: 'clear' },
  { id: 'frac-lowres', latex: String.raw`\frac{x^{2}}{a^{2}}-\frac{y^{2}}{b^{2}}=1`, quality: 'lowres' },
  { id: 'integral-lowres', latex: String.raw`\int_{0}^{1} x^{2}\,dx = \frac{1}{3}`, quality: 'lowres' },
]

function escapeHtml(text) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function buildHtml(sample) {
  const fontSize = sample.quality === 'lowres' ? 22 : 28
  let body
  if (sample.html) {
    body = sample.html.replace(/<span class="math">([^<]*)<\/span>/g, (_match, latex) => {
      const decoded = latex.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
      return `<span class="math">${temml.renderToString(decoded, { displayMode: false })}</span>`
    })
    body = body.replace(/<span class="math">/g, '<span class="math">')
  } else {
    body = `<div class="math display">${temml.renderToString(sample.latex, { displayMode: true })}</div>`
  }
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    html, body { margin: 0; padding: 0; background: #fff; }
    #content { display: inline-block; padding: 18px 24px; background: #fff; color: #111;
      font-family: 'Microsoft JhengHei', 'PMingLiU', serif; font-size: ${fontSize}px; line-height: 1.6; }
    .math { font-family: 'Cambria Math', 'STIX Two Math', 'Times New Roman', serif; }
    math { font-size: ${fontSize}px; }
  </style></head><body><div id="content">${body}</div></body></html>`
}

async function captureSample(window, sample) {
  const html = buildHtml(sample)
  await window.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`)
  await window.webContents.executeJavaScript(
    'new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 120))))',
  )
  const rect = await window.webContents.executeJavaScript(
    `document.fonts.ready.then(() => { const r = document.getElementById('content').getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; })`,
  )
  const padding = 6
  const captureRect = {
    x: Math.max(0, Math.floor(rect.x - padding)),
    y: Math.max(0, Math.floor(rect.y - padding)),
    width: Math.ceil(rect.width + padding * 2),
    height: Math.ceil(rect.height + padding * 2),
  }
  let image = await window.webContents.capturePage(captureRect)
  if (sample.quality === 'lowres') {
    const size = image.getSize()
    image = image.resize({ width: Math.max(40, Math.round(size.width * 0.5)), quality: 'good' })
  }
  const fileName = `${sample.id}.png`
  fs.writeFileSync(path.join(OUT_DIR, fileName), image.toPNG())
  const size = image.getSize()
  return {
    id: sample.id,
    file: fileName,
    latex: sample.latex,
    quality: sample.quality,
    width: size.width,
    height: size.height,
  }
}

app.whenReady().then(async () => {
  fs.mkdirSync(OUT_DIR, { recursive: true })
  const window = new BrowserWindow({
    width: 1100,
    height: 320,
    show: true,
    webPreferences: { nodeIntegration: false, contextIsolation: true },
  })
  const results = []
  try {
    for (const sample of SAMPLES) {
      const result = await captureSample(window, sample)
      results.push(result)
      console.log(`captured ${result.id} (${result.width}x${result.height})`)
    }
    fs.writeFileSync(path.join(OUT_DIR, 'ground-truth.json'), JSON.stringify(results, null, 2))
    console.log(`\nSaved ${results.length} samples to ${OUT_DIR}`)
  } catch (error) {
    console.error(error)
    process.exitCode = 1
  } finally {
    window.destroy()
    app.quit()
  }
})

app.on('window-all-closed', () => app.quit())
