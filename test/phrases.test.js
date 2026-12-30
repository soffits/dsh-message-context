import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { Config, apply } from '../index.js'
import { answeredBy, phraseFor } from '../src/phrases.js'
import { BUTTONS_PATH } from '../src/routes.js'

const LINE = 'skip: settle it yourself and carry on.'
const bo = { kind: 'telegram-user', channel: 'telegram', id: '5', name: 'Bo' }
const boOnWeb = { kind: 'oidc-user', channel: 'web', id: 'sub-bo', name: 'Bo' }
const ana = { kind: 'telegram-user', channel: 'telegram', id: '6', name: 'Ana' }
const phrase = { text: 'skip', people: ['telegram:5', 'web:sub-bo'], line: LINE, button: true, log: '' }

function user(text, principal, envelope) {
  return { id: `m-${text}`, role: 'user', content: [{ type: 'text', text }], source: { kind: 'user', principal, ...(envelope === undefined ? {} : { envelope }) } }
}

function answer(id, text) {
  return { type: 'assistant/message', data: { turn: 1, message: { id, role: 'assistant', content: [{ type: 'text', text }] } } }
}

function mounted(config, identity) {
  const routes = []
  const services = { requestIdentity: identity === undefined ? undefined : { current: () => identity } }
  let preStep
  const ctx = {
    on: (_event, listener) => { preStep = listener },
    get: (name) => services[name],
    inject: (_names, run) => run({ connection: { fetch: { register: (route) => { routes.push(route); return () => {} } } }, effect: (start) => start() }),
  }
  apply(ctx, Config(config))
  return { routes, enter: (message, events = []) => preStep({ agent: { session: { id: 'session-1', snapshotEvents: () => events } } }, async () => ({ kind: 'enter', messages: [message] })) }
}

test('only the whole word from one of its people counts', () => {
  for (const said of ['skip', 'Skip', ' SKIP\n']) assert.equal(phraseFor(user(said, bo), [phrase]), phrase)
  assert.equal(phraseFor(user('skip', boOnWeb), [phrase]), phrase)
  assert.equal(phraseFor(user('skip that one', bo), [phrase]), undefined)
  assert.equal(phraseFor(user('/skip', bo), [phrase]), undefined)
  assert.equal(phraseFor(user('skip', ana), [phrase]), undefined)
  assert.equal(phraseFor(user('skip', undefined), [phrase]), undefined)
  const withPhoto = { ...user('skip', bo), content: [{ type: 'text', text: 'skip' }, { type: 'image' }] }
  assert.equal(phraseFor(withPhoto, [phrase]), undefined)
})

test('the line goes in the notice and the word stays as sent', async () => {
  const { enter } = mounted({ timeZone: 'UTC', phrases: [phrase] })
  const said = user('Skip', bo)
  const { messages } = await enter(said)
  assert.equal(messages.length, 2)
  assert.equal(messages[0].content[0].text, `[Telegram message from Bo (user id 5)]\n[${LINE}]`)
  assert.equal(messages[1], said)
  const other = await enter(user('Skip', ana))
  assert.equal(other.messages[0].content[0].text, '[Telegram message from Ana (user id 6)]')
})

test('each use is logged once, with the answer it was sent to', async (t) => {
  const folder = await mkdtemp(join(tmpdir(), 'phrases-'))
  t.after(() => rm(folder, { recursive: true }))
  const log = join(folder, 'new', 'skip.jsonl')
  const { enter } = mounted({ phrases: [{ ...phrase, log }] })
  const events = [answer('a1', 'Red or blue?'), answer('a2', ''), { type: 'turn/end', data: {} }]
  await enter(user('skip', bo), events)
  await enter(user('skip', bo), events)
  const lines = (await readFile(log, 'utf8')).trim().split('\n').map(JSON.parse)
  assert.equal(lines.length, 1)
  const { time, ...entry } = lines[0]
  assert.ok(Date.parse(time) > 0)
  assert.deepEqual(entry, { phrase: 'skip', person: 'telegram:5', session: 'session-1', message: 'm-skip', answered: { id: 'a1', text: 'Red or blue?' } })
  assert.equal((await stat(log)).mode & 0o777, 0o600)
})

test('a replied-to message is the one that was answered', () => {
  const said = user('skip', bo, { replyTo: { from: { role: 'assistant' }, text: 'Which day?' } })
  assert.deepEqual(answeredBy(said, [answer('a1', 'Red or blue?')]), { text: 'Which day?', replied: true })
  assert.equal(answeredBy(user('skip', bo), undefined), undefined)
})

test('a log that cannot be written does not stop the message', async () => {
  const { enter } = mounted({ phrases: [{ ...phrase, log: '/dev/null/skip.jsonl' }] })
  assert.equal((await enter(user('skip', bo))).messages.length, 2)
})

test('the Web UI is told only the buttons of whoever is signed in', async () => {
  const asked = async (identity) => {
    const { routes } = mounted({ phrases: [phrase, { ...phrase, text: 'quiet', button: false }] }, identity)
    assert.equal(routes[0].path, BUTTONS_PATH)
    return (await routes[0].fetch()).json()
  }
  assert.deepEqual(await asked({ id: 'sub-bo' }), { buttons: ['skip'] })
  assert.deepEqual(await asked({ id: 'sub-ana' }), { buttons: [] })
  assert.deepEqual(await asked(null), { buttons: [] })
  assert.deepEqual(await asked(undefined), { buttons: [] })
  assert.equal(mounted({ phrases: [{ ...phrase, button: false }] }).routes.length, 0)
})
