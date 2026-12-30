import { buttonsFor } from './phrases.js'

export const BUTTONS_PATH = '/api/message-context/buttons'

export function buttonsRoute({ phrases, identity }) {
  return {
    path: BUTTONS_PATH,
    methods: ['GET'],
    requestBody: 'buffered',
    fetch: async () => {
      const id = identity()?.current?.()?.id
      const buttons = typeof id === 'string' ? buttonsFor(phrases, `web:${id}`) : []
      return Response.json({ buttons }, { headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } })
    },
  }
}
