import type { z } from 'zod'

export function parseJson<T>(raw: unknown, schema: z.ZodType<T>, fallback: T): T {
  if (typeof raw !== 'string' || raw.length === 0) return fallback
  try {
    const parsed = schema.safeParse(JSON.parse(raw))
    return parsed.success ? parsed.data : fallback
  } catch {
    return fallback
  }
}

export function parseJsonAny(raw: unknown): unknown {
  if (typeof raw !== 'string' || raw.length === 0) return null
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

export function toJson(value: unknown): string {
  return JSON.stringify(value)
}

export function normalizeSearchText(input: string): string {
  return input.toLocaleLowerCase().replace(/\s+/g, ' ').trim()
}
