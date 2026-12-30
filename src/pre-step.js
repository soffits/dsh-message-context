import { randomUUID } from 'node:crypto'
import { phraseFor } from './phrases.js'
import { EMPTY_BODY_LINE, NOTICE_KIND, renderContext } from './render.js'

function freeze(value) {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) freeze(child)
    Object.freeze(value)
  }
  return value
}

export function hasNoBody(message) {
  const source = message?.source
  const fromPerson = source?.kind === 'user' || (source?.principal !== null && typeof source?.principal === 'object')
  if (!fromPerson || source.kind === NOTICE_KIND) return false
  const parts = Array.isArray(message?.content) ? message.content : []
  return parts.every((part) => part?.type === 'text' && (typeof part.text !== 'string' || part.text.trim().length === 0))
}

export function noticeFor(message, options, phrase) {
  if (message?.role !== 'user') return undefined
  const context = renderContext(message.source, options)
  const empty = hasNoBody(message)
  if (context === undefined && !empty && phrase === undefined) return undefined
  const text = [context?.text, empty ? EMPTY_BODY_LINE : undefined, phrase === undefined ? undefined : `[${phrase.line}]`].filter((line) => line !== undefined).join('\n')
  return freeze({
    id: randomUUID(),
    role: 'user',
    content: [{ type: 'text', text }],
    source: { kind: NOTICE_KIND, form: 'notice', summary: context?.summary ?? (empty ? EMPTY_BODY_LINE : phrase.line), messageId: message.id },
  })
}

export function createPreStep(options, { phrases = [], record = async () => {} } = {}) {
  return async function messageContextPreStep(payload, next) {
    const decision = await next()
    if (decision?.kind !== 'enter' || !Array.isArray(decision.messages)) return decision
    const described = new Set(decision.messages
      .filter((message) => message?.source?.kind === NOTICE_KIND)
      .map((message) => message.source.messageId))
    const messages = []
    let changed = false
    for (const message of decision.messages) {
      const phrase = described.has(message?.id) ? undefined : phraseFor(message, phrases)
      const notice = described.has(message?.id) ? undefined : noticeFor(message, options, phrase)
      if (phrase !== undefined) await record(phrase, message, payload?.agent?.session)
      if (notice !== undefined) {
        messages.push(notice)
        changed = true
      }
      messages.push(message)
    }
    return changed ? { ...decision, messages } : decision
  }
}
