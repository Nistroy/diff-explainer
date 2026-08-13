import { mkdirSync, watch } from 'node:fs'
import { join } from 'node:path'
import { dataRoot } from '../../lib/store.ts'

/**
 * Server-sent events, so an open page picks up new turns as Claude keeps
 * working. The store is plain files, so watching the directory is enough;
 * events are debounced because one finished turn touches several files.
 */
export default defineEventHandler(async (event) => {
  setHeader(event, 'content-type', 'text/event-stream')
  setHeader(event, 'cache-control', 'no-cache, no-transform')
  setHeader(event, 'connection', 'keep-alive')
  setResponseStatus(event, 200)

  const res = event.node.res
  const send = (name: string, data: unknown) =>
    res.write(`event: ${name}\ndata: ${JSON.stringify(data)}\n\n`)

  const root = join(dataRoot(), 'sessions')
  mkdirSync(root, { recursive: true })

  send('ready', { at: Date.now() })

  let timer: NodeJS.Timeout | undefined
  const watcher = watch(root, { recursive: true }, () => {
    clearTimeout(timer)
    timer = setTimeout(() => send('changed', { at: Date.now() }), 300)
  })

  // Keeps browsers and proxies from dropping an idle connection.
  const beat = setInterval(() => res.write(': ping\n\n'), 25_000)

  await new Promise<void>((resolve) => {
    event.node.req.on('close', () => {
      clearTimeout(timer)
      clearInterval(beat)
      watcher.close()
      resolve()
    })
  })
})
