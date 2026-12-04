export const NOTICE_KIND = 'message-context'

export const LABEL_LIMIT = 80

export const SUMMARY_LIMIT = 120

export const EMPTY_BODY_LINE = '[Error: this message arrived with no text and no attachments; its content was lost before it reached you. Do not guess what it said: tell the sender it did not come through and ask them to send it again.]'

export const AGENT_KINDS = Object.freeze(['dsh-session', 'cron-job', 'external'])

const CHANNEL_NAMES = {
  telegram: 'Telegram',
  matrix: 'Matrix',
  web: 'Web',
  deltachat: 'Delta Chat',
  discord: 'Discord',
  slack: 'Slack',
  email: 'Email',
}

const ID_LABELS = {
  'telegram-user': 'user id',
  'oidc-user': 'oidc sub',
  'deltachat-user': 'key',
}

const SELF_DESCRIBING_IDS = new Set(['matrix-user'])

const CONTROL = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028\u2029\u202a-\u202e\u2066-\u2069\ufeff]/g

export function cleanLabel(value, limit = LABEL_LIMIT) {
  if (typeof value !== 'string' && typeof value !== 'number') return undefined
  const flat = String(value).replace(CONTROL, ' ').replace(/\[/g, '(').replace(/\]/g, ')').replace(/\s+/g, ' ').trim()
  if (flat.length === 0) return undefined
  const chars = [...flat]
  return chars.length <= limit ? flat : `${chars.slice(0, Math.max(1, limit - 1)).join('').trimEnd()}…`
}

export function quoteBlock(text, limit) {
  if (typeof text !== 'string') return undefined
  let shown = text.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, ' ').trim()
  if (shown.length === 0) return undefined
  let note = ''
  const chars = [...shown]
  if (chars.length > limit) {
    const head = chars.slice(0, limit).join('')
    let cut = Math.max(head.lastIndexOf('\n'), head.lastIndexOf(' '))
    if (cut < head.length * 0.8) cut = head.length
    note = `\n> […${chars.length - [...head.slice(0, cut)].length} more characters]`
    shown = head.slice(0, cut).trimEnd()
  }
  return shown.split('\n').map((line) => `> ${line}`).join('\n') + note
}

const formatters = new Map()

function formatterFor(timeZone) {
  let formatter = formatters.get(timeZone)
  if (formatter === undefined) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      weekday: 'short',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
      timeZoneName: 'longOffset',
    })
    formatters.set(timeZone, formatter)
  }
  return formatter
}

export function knownTimeZone(timeZone) {
  if (typeof timeZone !== 'string' || timeZone.trim().length === 0) return false
  try {
    formatterFor(timeZone.trim())
    return true
  } catch {
    return false
  }
}

export function formatMoment(epochMs, timeZone) {
  if (typeof epochMs !== 'number' || !Number.isFinite(epochMs)) return undefined
  const parts = Object.fromEntries(formatterFor(timeZone).formatToParts(epochMs).map((part) => [part.type, part.value]))
  const offset = parts.timeZoneName === 'GMT' ? '+00:00' : parts.timeZoneName.slice(3)
  return `${parts.weekday} ${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute} UTC${offset}`
}

function channelName(channel) {
  const id = cleanLabel(channel, 32)
  if (id === undefined) return undefined
  return CHANNEL_NAMES[id.toLowerCase()] ?? id.charAt(0).toUpperCase() + id.slice(1)
}

function quoted(value) {
  const label = cleanLabel(value)
  return label === undefined ? undefined : `"${label.replace(/"/g, "'")}"`
}

function handle(username) {
  const label = cleanLabel(username, 64)
  if (label === undefined) return undefined
  return label.startsWith('@') ? label : `@${label}`
}

function personIds(principal) {
  const parts = []
  const at = handle(principal.username)
  const id = cleanLabel(principal.id, 128)
  if (at !== undefined && at !== id) parts.push(at)
  if (id !== undefined) {
    if (SELF_DESCRIBING_IDS.has(principal.kind)) parts.push(id)
    else parts.push(`${ID_LABELS[principal.kind] ?? 'id'} ${id}`)
  }
  return parts
}

export function describeParty(party) {
  if (party === null || typeof party !== 'object') return undefined
  if (party.role === 'assistant') return 'you (the assistant)'
  if (party.role === 'sender') return 'the same sender (their own earlier message)'
  const name = cleanLabel(party.name)
  const id = cleanLabel(party.id, 128)
  if (party.kind === 'dsh-session') return `the agent in session ${id ?? 'unknown'}${name === undefined ? '' : ` (${name})`}`
  if (party.kind === 'cron-job') return `scheduled job ${quoted(party.name) ?? id ?? 'unknown'}`
  const at = handle(party.username)
  if (name !== undefined) return at === undefined ? name : `${name} (${at})`
  if (at !== undefined) return at
  return id
}

function timeText(epochMs, timeZone) {
  return formatMoment(epochMs, timeZone)
}

function postedTo(chat) {
  if (chat === null || typeof chat !== 'object') return ''
  const place = quoted(chat.name)
    ?? (cleanLabel(String(chat.thread ?? ''), 32) === undefined ? undefined : `thread ${cleanLabel(String(chat.thread), 32)}`)
    ?? (cleanLabel(String(chat.id ?? ''), 64) === undefined ? undefined : `chat ${cleanLabel(String(chat.id), 64)}`)
  if (place === undefined) return ''
  const channel = channelName(chat.channel)
  return `, posted to ${channel === undefined ? '' : `${channel} `}${place}`
}

export function senderLine(principal, sentAt, options) {
  const { include } = options
  const time = include.time ? timeText(sentAt, options.timeZone) : undefined
  const sent = time === undefined ? '' : `, sent ${time}`
  const known = principal !== null && typeof principal === 'object' && principal.kind !== 'owner' && include.sender
  if (!known) return time === undefined ? undefined : `[Message sent ${time}]`
  const name = cleanLabel(principal.name)
  const id = cleanLabel(principal.id, 128)
  const posted = include.chat ? postedTo(principal.chat) : ''
  if (principal.kind === 'dsh-session') {
    return `[Message from the agent in session ${id ?? 'unknown'}${name === undefined ? '' : ` (${name})`}, not typed by a person${posted}${sent}]`
  }
  if (principal.kind === 'cron-job') {
    return `[Message from scheduled job ${quoted(principal.name) ?? id ?? 'unknown'}${include.ids && name !== undefined && id !== undefined ? ` (${id})` : ''}${posted}${sent}]`
  }
  if (principal.kind === 'external') return `[Message from ${name ?? id ?? 'an outside caller'}, an outside caller${posted}${sent}]`
  const channel = channelName(principal.channel)
  const head = channel === undefined ? 'Message' : `${channel} message`
  const ids = include.ids ? personIds(principal) : []
  const who = name !== undefined
    ? (ids.length === 0 ? name : `${name} (${ids.join(', ')})`)
    : (ids.length === 0 ? 'an unnamed sender' : ids.join(', '))
  const chat = include.chat ? quoted(principal.chat?.name) : undefined
  return `[${head} from ${who}${chat === undefined ? '' : ` in ${chat}`}${sent}]`
}

function detailList(details) {
  if (!Array.isArray(details)) return []
  return details.map((detail) => cleanLabel(detail, 200)).filter((detail) => detail !== undefined).slice(0, 8)
}

export function replyBlock(replyTo, options) {
  if (replyTo === null || typeof replyTo !== 'object') return undefined
  const who = describeParty(replyTo.from)
  const details = []
  const time = timeText(replyTo.sentAt, options.timeZone)
  if (time !== undefined) details.push(`sent ${time}`)
  details.push(...detailList(replyTo.details))
  const quote = quoteBlock(replyTo.text, options.maxQuote)
  const part = quote !== undefined && replyTo.quoted === true ? '; the sender quoted only this part' : ''
  const head = `[Replying to ${who === undefined ? 'a message' : `a message from ${who}`}${details.length === 0 ? '' : ` (${details.join('; ')})`}${part}]`
  return quote === undefined ? head : `${head}\n${quote}`
}

export function forwardLine(forwardedFrom, options) {
  if (forwardedFrom === null || typeof forwardedFrom !== 'object') return undefined
  const who = describeParty(forwardedFrom.from)
  const details = []
  const time = timeText(forwardedFrom.sentAt, options.timeZone)
  if (time !== undefined) details.push(`originally sent ${time}`)
  details.push(...detailList(forwardedFrom.details))
  return `[Forwarded from ${who ?? 'an unknown source'}${details.length === 0 ? '' : ` (${details.join('; ')})`}]`
}

export function renderContext(source, options) {
  if (source === null || typeof source !== 'object' || source.kind === NOTICE_KIND) return undefined
  const principal = source.principal !== null && typeof source.principal === 'object' ? source.principal : undefined
  const envelope = source.envelope !== null && typeof source.envelope === 'object' ? source.envelope : {}
  if (options.channels.length > 0 && !options.channels.includes(principal?.channel)) return undefined
  const timeZone = options.timeZone ?? (knownTimeZone(source.clientTimeZone) ? source.clientTimeZone : options.fallbackTimeZone)
  const resolved = { ...options, timeZone }
  const lines = [
    senderLine(principal, envelope.sentAt, resolved),
    options.include.reply ? replyBlock(envelope.replyTo, resolved) : undefined,
    options.include.forward ? forwardLine(envelope.forwardedFrom, resolved) : undefined,
  ].filter((line) => line !== undefined)
  if (lines.length === 0) return undefined
  const text = lines.join('\n')
  const first = lines[0].split('\n')[0]
  const summary = [...first].length <= SUMMARY_LIMIT ? first : `${[...first].slice(0, SUMMARY_LIMIT - 1).join('')}…`
  return { text, summary }
}
