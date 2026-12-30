import z from '@deepseek-ai/schemastery'
import { createPhraseLog } from './src/phrases.js'
import { createPreStep } from './src/pre-step.js'
import { resolveOptions } from './src/options.js'
import { buttonsRoute } from './src/routes.js'

export const name = 'message-context'
export const inject = ['agents']

const flag = (description) => z.boolean().default(true).description(description)

export const Config = z.object({
  include: z.object({
    sender: flag('Who sent the message: name, channel and the chat or topic.'),
    ids: flag('The sender\'s account ids next to their name (user id, oidc sub, Matrix id).'),
    chat: flag('The chat, room or topic the message was sent in.'),
    time: flag('When the message was sent.'),
    reply: flag('The message it replies to, with its text.'),
    forward: flag('Where a forwarded message comes from.'),
  }).default({}).description('What the context line shows.'),
  timeZone: z.string().default('')
    .description('Time zone for message times. Empty: the zone the message came with (clientTimeZone), else this machine\'s.'),
  maxQuote: z.natural().min(100).max(20000).default(2000).description('Longest replied-to text shown, in characters.'),
  channels: z.array(z.string()).default([])
    .description('Only these channels (telegram, web, matrix, dsh, ...). Empty: every channel.'),
  phrases: z.array(z.object({
    text: z.string().required().description('The whole message, in any case. The same word inside a longer message does not count.'),
    people: z.array(z.string()).default([]).description('Who it counts for, as `channel:id` of the sender (`telegram:123`, `web:<oidc sub>`).'),
    line: z.string().required().description('What the model is told next to that message.'),
    button: z.boolean().default(false).description('Show it as a button in the Web UI composer, for the `web:` people only.'),
    log: z.string().default('').description('JSON Lines file that gets one line per use, with the answer it was sent to. Empty: no log.'),
  })).default([]).description('Short messages that stand for a fixed line, for the people named.'),
})

export function apply(ctx, config) {
  const { options, warning } = resolveOptions(config)
  if (warning !== undefined) ctx.logger?.warn?.(`[message-context] ${warning}`)
  const { phrases } = config
  const preStep = createPreStep(options, { phrases, record: createPhraseLog({ warn: (text) => ctx.logger?.warn?.(`[message-context] ${text}`) }) })
  ctx.on('agent/pre-step', (payload, next) => preStep(payload, next), { global: true, prepend: true })
  if (phrases.some((phrase) => phrase.button)) {
    ctx.inject(['connection'], (scope) => {
      scope.effect(() => scope.connection.fetch.register(buttonsRoute({ phrases, identity: () => ctx.get('requestIdentity') })), 'message-context: buttons')
    })
  }
}
