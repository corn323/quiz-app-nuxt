import { ipcMain } from 'electron'
import type { IpcMainInvokeEvent } from 'electron'
import { ipcInputSchemas } from '../../shared/schemas'
import type { IpcChannel } from '../../shared/ipc'
import { fail, ok } from '../../shared/result'
import type { Result } from '../../shared/result'
import { handlers } from './handlers'
import type { AppContext } from '../services/context'

function isIpcChannel(value: string): value is IpcChannel {
  return Object.hasOwn(handlers, value)
}

type UntypedHandler = (input: unknown, ctx: AppContext, event: IpcMainInvokeEvent) => Promise<unknown> | unknown

export const API_INVOKE_CHANNEL = 'api:invoke'
export const API_EVENT_CHANNEL = 'api:event'

export function registerIpcHandlers(ctx: AppContext): void {
  ipcMain.handle(
    API_INVOKE_CHANNEL,
    async (event, channel: unknown, payload: unknown): Promise<Result<unknown>> => {
      if (typeof channel !== 'string' || !isIpcChannel(channel)) {
        return fail('UNKNOWN_CHANNEL', `未知的 API 頻道：${String(channel)}`)
      }
      const schema = ipcInputSchemas[channel]
      let input: unknown = payload
      if (schema) {
        const parsed = schema.safeParse(payload)
        if (!parsed.success) {
          const details = parsed.error.issues.map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`).join('; ')
          return fail('INVALID_INPUT', '輸入資料格式不正確', details)
        }
        input = parsed.data
      }
      try {
        const dispatch = handlers as Record<IpcChannel, UntypedHandler>
        const data = await dispatch[channel](input, ctx, event)
        return ok(data)
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        console.error(`[ipc] ${channel} failed:`, error)
        return fail('HANDLER_ERROR', message)
      }
    },
  )
}
