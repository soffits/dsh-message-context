import { knownTimeZone } from './render.js'

export function processTimeZone() {
  return new Intl.DateTimeFormat().resolvedOptions().timeZone
}

export const INCLUDE_KEYS = Object.freeze(['sender', 'ids', 'chat', 'time', 'reply', 'forward'])

export function resolveOptions(config = {}) {
  const include = Object.fromEntries(INCLUDE_KEYS.map((key) => [key, config.include?.[key] !== false]))
  const wanted = typeof config.timeZone === 'string' ? config.timeZone.trim() : ''
  const valid = wanted.length > 0 && knownTimeZone(wanted)
  const maxQuote = Number.isSafeInteger(config.maxQuote) && config.maxQuote > 0 ? config.maxQuote : 2000
  const channels = Array.isArray(config.channels)
    ? config.channels.filter((channel) => typeof channel === 'string' && channel.trim().length > 0).map((channel) => channel.trim())
    : []
  return {
    options: Object.freeze({
      include: Object.freeze(include),
      timeZone: valid ? wanted : undefined,
      fallbackTimeZone: processTimeZone(),
      maxQuote,
      channels: Object.freeze(channels),
    }),
    warning: wanted.length > 0 && !valid ? `timeZone ${JSON.stringify(wanted)} is not a known time zone; using each message's own zone` : undefined,
  }
}
