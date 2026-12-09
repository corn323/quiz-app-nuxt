const fs = require('node:fs')
const path = require('node:path')
const { app, BrowserWindow } = require('electron')

const log = (message) => fs.appendFileSync(path.join(__dirname, '..', 'smoke-probe.log'), `${new Date().toISOString()} ${message}\n`)

fs.writeFileSync(path.join(__dirname, '..', 'smoke-probe.log'), 'probe start\n')

setTimeout(() => {
  log('timeout fired, calling app.quit()')
  app.quit()
  log('app.quit() returned')
}, 3000)

app.on('before-quit', (event) => {
  log('before-quit fired')
  event.preventDefault()
  log('prevented default, disposing...')
  setTimeout(() => {
    log('dispose done, calling app.quit() again')
    app.quit()
    log('second app.quit() returned')
  }, 500)
})

app.on('will-quit', () => log('will-quit'))
app.on('window-all-closed', () => log('window-all-closed'))

app.whenReady().then(() => {
  log('ready, creating window')
  const win = new BrowserWindow({ width: 600, height: 400, show: true })
  win.loadURL('data:text/html,<h1>probe</h1>')
  log('window created')
})
