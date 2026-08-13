import { describe, it, expect } from 'vitest'
import { parseInline, parseChatMarkdown } from '../lib/markdown.ts'

describe('parseInline', () => {
  it('returns one text segment for plain prose', () => {
    expect(parseInline('juste du texte')).toEqual([{ type: 'text', text: 'juste du texte' }])
  })

  it('extracts inline code spans', () => {
    expect(parseInline('appelle `slugify()` ici')).toEqual([
      { type: 'text', text: 'appelle ' },
      { type: 'code', text: 'slugify()' },
      { type: 'text', text: ' ici' },
    ])
  })

  it('extracts bold runs', () => {
    expect(parseInline('un **seul** tiret')).toEqual([
      { type: 'text', text: 'un ' },
      { type: 'strong', text: 'seul' },
      { type: 'text', text: ' tiret' },
    ])
  })

  it('handles code and bold in the same sentence', () => {
    expect(parseInline('**Le motif `[^a-z]`** cible')).toEqual([
      { type: 'strong', text: 'Le motif `[^a-z]`' },
      { type: 'text', text: ' cible' },
    ])
  })

  it('leaves unmatched markers alone', () => {
    expect(parseInline('2 * 3 * 4 et un ` seul')).toEqual([
      { type: 'text', text: '2 * 3 * 4 et un ` seul' },
    ])
  })

  it('handles an empty string', () => {
    expect(parseInline('')).toEqual([])
  })
})

describe('parseChatMarkdown', () => {
  it('keeps a fenced code block verbatim, with its language', () => {
    const blocks = parseChatMarkdown('Voici :\n```javascript\nconst a = 1;\nconst b = 2;\n```\nvoilà.')
    expect(blocks).toHaveLength(3)
    expect(blocks[0]).toMatchObject({ type: 'paragraph' })
    expect(blocks[1]).toEqual({ type: 'code', lang: 'javascript', text: 'const a = 1;\nconst b = 2;' })
    expect(blocks[2]).toMatchObject({ type: 'paragraph' })
  })

  it('does not touch markdown syntax inside a code block', () => {
    const [block] = parseChatMarkdown('```\n**pas du gras** et `pas du code`\n```')
    expect(block).toEqual({ type: 'code', lang: '', text: '**pas du gras** et `pas du code`' })
  })

  it('recognises headings', () => {
    const [block] = parseChatMarkdown('### Comment cela fonctionne')
    expect(block).toMatchObject({ type: 'heading', level: 3 })
    expect((block as { inline: unknown[] }).inline).toEqual([
      { type: 'text', text: 'Comment cela fonctionne' },
    ])
  })

  it('groups consecutive bullets into one list', () => {
    const [block] = parseChatMarkdown('- premier\n- second')
    expect(block).toMatchObject({ type: 'list', ordered: false })
    expect((block as { items: unknown[] }).items).toHaveLength(2)
  })

  it('recognises ordered lists', () => {
    const [block] = parseChatMarkdown('1. premier\n2. second')
    expect(block).toMatchObject({ type: 'list', ordered: true })
    expect((block as { items: unknown[] }).items).toHaveLength(2)
  })

  it('joins wrapped lines into a single paragraph', () => {
    const blocks = parseChatMarkdown('une phrase\nqui continue\n\nune autre')
    expect(blocks).toHaveLength(2)
    expect(blocks[0]).toMatchObject({
      type: 'paragraph',
      inline: [{ type: 'text', text: 'une phrase qui continue' }],
    })
  })

  it('survives an unterminated code fence', () => {
    const blocks = parseChatMarkdown('texte\n```js\nconst a = 1;')
    expect(blocks[1]).toEqual({ type: 'code', lang: 'js', text: 'const a = 1;' })
  })

  it('returns nothing for empty input', () => {
    expect(parseChatMarkdown('')).toEqual([])
    expect(parseChatMarkdown('   \n  ')).toEqual([])
  })
})
