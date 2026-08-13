/**
 * Minimal Markdown reader for the chat answers.
 *
 * Gemini replies with fenced code, headings, lists and bold runs. Rather than
 * pulling in a full Markdown library and injecting HTML, this returns a small
 * structured tree the components render with plain Vue templates — so nothing
 * the model writes can ever become markup.
 *
 * Deliberately partial: it covers what the model actually produces, nothing more.
 */

export type InlineSegment =
  | { type: 'text'; text: string }
  | { type: 'code'; text: string }
  | { type: 'strong'; text: string }

export type ChatBlock =
  | { type: 'code'; lang: string; text: string }
  | { type: 'paragraph'; inline: InlineSegment[] }
  | { type: 'heading'; level: number; inline: InlineSegment[] }
  | { type: 'list'; ordered: boolean; items: InlineSegment[][] }

const INLINE = /(\*\*([^*]+)\*\*|`([^`]+)`)/

/** Splits a line into plain text, inline code and bold runs. */
export function parseInline(text: string): InlineSegment[] {
  const segments: InlineSegment[] = []
  let rest = text

  while (rest) {
    const match = INLINE.exec(rest)
    if (!match || match.index === undefined) break

    if (match.index > 0) segments.push({ type: 'text', text: rest.slice(0, match.index) })

    if (match[2] !== undefined) segments.push({ type: 'strong', text: match[2] })
    else if (match[3] !== undefined) segments.push({ type: 'code', text: match[3] })

    rest = rest.slice(match.index + match[0]!.length)
  }

  if (rest) segments.push({ type: 'text', text: rest })
  return segments
}

const FENCE = /^```(\w*)\s*$/
const HEADING = /^(#{1,6})\s+(.*)$/
const BULLET = /^[-*]\s+(.*)$/
const ORDERED = /^\d+[.)]\s+(.*)$/

/** Parses an answer into the block sequence the chat renders. */
export function parseChatMarkdown(source: string): ChatBlock[] {
  if (!source || !source.trim()) return []

  const lines = source.split('\n')
  const blocks: ChatBlock[] = []

  let paragraph: string[] = []
  let list: { ordered: boolean; items: string[] } | null = null

  const flushParagraph = () => {
    if (!paragraph.length) return
    blocks.push({ type: 'paragraph', inline: parseInline(paragraph.join(' ').trim()) })
    paragraph = []
  }

  const flushList = () => {
    if (!list) return
    blocks.push({
      type: 'list',
      ordered: list.ordered,
      items: list.items.map((item) => parseInline(item)),
    })
    list = null
  }

  const flushAll = () => {
    flushParagraph()
    flushList()
  }

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]!

    const fence = FENCE.exec(line.trim())
    if (fence) {
      flushAll()
      const lang = fence[1] || ''
      const body: string[] = []
      i += 1
      while (i < lines.length && !FENCE.test(lines[i]!.trim())) {
        body.push(lines[i]!)
        i += 1
      }
      blocks.push({ type: 'code', lang, text: body.join('\n').replace(/\s+$/, '') })
      continue
    }

    if (!line.trim()) {
      flushAll()
      continue
    }

    const heading = HEADING.exec(line)
    if (heading) {
      flushAll()
      blocks.push({
        type: 'heading',
        level: heading[1]!.length,
        inline: parseInline(heading[2]!.trim()),
      })
      continue
    }

    const bullet = BULLET.exec(line.trim())
    const ordered = ORDERED.exec(line.trim())
    if (bullet || ordered) {
      flushParagraph()
      const isOrdered = Boolean(ordered)
      const content = (bullet?.[1] ?? ordered?.[1] ?? '').trim()
      if (list && list.ordered !== isOrdered) flushList()
      list ||= { ordered: isOrdered, items: [] }
      list.items.push(content)
      continue
    }

    flushList()
    paragraph.push(line.trim())
  }

  flushAll()
  return blocks
}
