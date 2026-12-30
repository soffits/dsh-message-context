import { appendFile, mkdir } from 'node:fs/promises'
import { dirname } from 'node:path'

const LOG_QUOTE = 2000
const REMEMBERED = 500

function textOf(content) {
  if (!Array.isArray(content)) return ''
  return content
    .filter((part) => part?.type === 'text' && typeof part.text === 'string')
    .map((part) => part.text)
    .join('\n')
    .trim()
}

function fold(text) {
  return text.trim().toLowerCase()
}

function clip(text) {
  const chars = [...text]
  return chars.length <= LOG_QUOTE ? text : `${chars.slice(0, LOG_QUOTE).join('')}…`
}

export function personKey(principal) {
  if (principal === null || typeof principal !== 'object') return undefined
  const { channel, id } = principal
  return typeof channel === 'string' && (typeof id === 'string' || typeof id === 'number') ? `${channel}:${id}` : undefined
}

export function phraseFor(message, phrases) {
  const person = personKey(message?.source?.principal)
  if (message?.role !== 'user' || person === undefined) return undefined
  const parts = Array.isArray(message.content) ? message.content : []
  if (parts.some((part) => part?.type !== 'text')) return undefined
  const said = fold(textOf(parts))
  return phrases.find((phrase) => fold(phrase.text) === said && phrase.people.includes(person))
}

export function answeredBy(message, events) {
  const reply = message.source.envelope?.replyTo
  if (typeof reply?.text === 'string' && reply.text.trim().length > 0) return { text: clip(reply.text.trim()), replied: true }
  if (!Array.isArray(events)) return undefined
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index]
    if (event?.type !== 'assistant/message') continue
    const answer = event.data?.message ?? event.data
    const text = textOf(answer?.content)
    if (text.length > 0) return { id: answer.id, text: clip(text) }
  }
  return undefined
}

export function createPhraseLog({ warn = () => {}, now = () => new Date() } = {}) {
  const seen = new Set()
  return async function record(phrase, message, session) {
    if (phrase.log.length === 0 || seen.has(message.id)) return
    seen.add(message.id)
    if (seen.size > REMEMBERED) seen.delete(seen.values().next().value)
    const entry = {
      time: now().toISOString(),
      phrase: phrase.text,
      person: personKey(message.source.principal),
      session: session?.id,
      message: message.id,
      answered: answeredBy(message, session?.snapshotEvents?.()),
    }
    try {
      await mkdir(dirname(phrase.log), { recursive: true, mode: 0o700 })
      await appendFile(phrase.log, `${JSON.stringify(entry)}\n`, { mode: 0o600 })
    } catch (error) {
      warn(`phrase log ${phrase.log}: ${error.message}`)
    }
  }
}

export function buttonsFor(phrases, person) {
  return phrases.filter((phrase) => phrase.button && phrase.people.includes(person)).map((phrase) => phrase.text)
}
