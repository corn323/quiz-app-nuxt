import { contextBridge, ipcRenderer } from 'electron'
import type { IpcApi, IpcChannel, IpcEventChannel, IpcEvents, IpcInput, IpcOutput } from '../shared/ipc'
import type { Result } from '../shared/result'

const INVOKE_CHANNEL = 'api:invoke'
const EVENT_CHANNEL = 'api:event'
const ALLOWED_EVENTS: IpcEventChannel[] = ['ocr:progress', 'window:maximized']

const api: IpcApi = {
  platform: process.platform,
  invoke<K extends IpcChannel>(channel: K, input: IpcInput<K>): Promise<Result<IpcOutput<K>>> {
    return ipcRenderer.invoke(INVOKE_CHANNEL, channel, input) as Promise<Result<IpcOutput<K>>>
  },
  on<E extends IpcEventChannel>(event: E, listener: (payload: IpcEvents[E]) => void): () => void {
    if (!ALLOWED_EVENTS.includes(event)) {
      throw new Error(`不允許訂閱事件：${String(event)}`)
    }
    const wrapped = (_event: Electron.IpcRendererEvent, message: { event: string; payload: unknown }) => {
      if (message.event === event) listener(message.payload as IpcEvents[E])
    }
    ipcRenderer.on(EVENT_CHANNEL, wrapped)
    return () => {
      ipcRenderer.removeListener(EVENT_CHANNEL, wrapped)
    }
  },
}

contextBridge.exposeInMainWorld('api', api)
