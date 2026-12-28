/** src/components/ConversationPanel.tsx: what a conversation looks like, and what it never lets in. */

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ConversationPanel, type ConversationPanelProps } from '../src/components/ConversationPanel'
import type { ConversationItem, OfficeSession } from '../src/officeSessions'

const SESSION: OfficeSession = { sessionId: 's', cwd: '/home/me/tienda', title: 'Arregla el pago', mode: 'ask', state: 'idle' }
const nothing = () => {}
const done = async () => null

function draw(props: Partial<ConversationPanelProps> = {}): string {
  return renderToStaticMarkup(createElement(ConversationPanel, {
    session: SESSION, items: [], expanded: false,
    onExpand: nothing, onClose: nothing, onSend: done, onInterrupt: done, onMode: done, onDismiss: done, onResume: done,
    ...props,
  }))
}
const says = (text: string): ConversationItem => ({ kind: 'assistant', id: 'm', text, at: 1, done: true })
const tool = (extra: object = {}): ConversationItem => ({ kind: 'tool', id: 't', name: 'Bash', summary: 'Bash', detail: 'npm test', status: 'ok', output: 'bien <b>todo</b>', at: 1, ...extra } as ConversationItem)

describe('a reply', () => {
  it('is Markdown: headings, tables, lists and code as they were written', () => {
    const html = draw({ items: [says('## Pasos\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n```ts\nconst x = a < b && c\n```')] })
    for (const part of ['<h2>Pasos</h2>', '<table>', '<td>1</td>', '<pre><code class="language-ts">const x = a &lt; b &amp;&amp; c\n</code></pre>']) expect(html).toContain(part)
  })

  it('never brings in HTML of its own', () => {
    const html = draw({ items: [says('hola <script>alert(1)</script>\n\n<iframe src="https://x.test"></iframe>\n\n<img src=x onerror=alert(1)>')] })
    expect(html).not.toMatch(/<(script|iframe|img)/)
    expect(html).toContain('&lt;script&gt;')
  })

  it('never fetches an image: it is a link, for whoever wants it', () => {
    const html = draw({ items: [says('![un gato](https://x.test/gato.png) ![](https://x.test/b.png)')] })
    expect(html).not.toContain('<img')
    expect(html).toMatch(/<a [^>]*href="https:\/\/x\.test\/gato\.png"[^>]*>un gato<\/a>/)
    expect(html).toMatch(/>https:\/\/x\.test\/b\.png<\/a>/)
  })

  it('opens links apart, and only web and mail ones', () => {
    const html = draw({ items: [says('[web](https://x.test) [js](javascript:alert(1)) [fichero](src/App.tsx)')] })
    expect(html).toMatch(/<a href="https:\/\/x\.test" target="_blank" rel="noreferrer noopener">web<\/a>/)
    expect(html.match(/<a /g)).toHaveLength(1)
    expect(html).toContain('fichero')
  })
})

describe('the rest of what is said', () => {
  it('what the user wrote is shown as written, not as Markdown', () => {
    expect(draw({ items: [{ kind: 'user', id: 'u', text: '# no <b>es</b>\n*un título*', at: 1 }] })).toContain('# no &lt;b&gt;es&lt;/b&gt;\n*un título*')
  })

  it('tools are folded, with what they were asked and what they gave inside', () => {
    const html = draw({ items: [tool()] })
    expect(html).toMatch(/<details class="talk-tool ok">/)
    expect(html).toContain('npm test')
    expect(html).toContain('bien &lt;b&gt;todo&lt;/b&gt;')
    expect(draw({ items: [tool({ status: 'denied' })] })).toContain('denied')
    expect(draw({ items: [tool({ outputTruncated: true })] })).toContain('cut short')
    expect(draw({ items: [tool({ detailTruncated: true })] })).toContain('cut short')
  })

  it('a queued message says it is waiting', () => {
    expect(draw({ items: [{ kind: 'user', id: 'u', text: 'luego', at: 1, queued: true }] })).toContain('in line')
  })

  it.each([['login', 'does not accept the key'], ['limit', 'has not let more requests'], ['queue', 'waits its turn'], ['network', 'cannot be reached'], ['model', 'no longer offers this model'], ['silent', 'not answering right now'], ['stuck', 'round in circles'], ['interrupted', 'stopped'], ['error', 'went wrong']] as const)('a %s notice says so', (code, words) => {
    expect(draw({ items: [{ kind: 'notice', id: 'n', level: 'error', code, text: 'detalle 429', at: 1 }] })).toContain(words)
  })

  it('a long conversation opens by its end', () => {
    const items = Array.from({ length: 500 }, (_, i): ConversationItem => ({ kind: 'user', id: `u${i}`, text: `mensaje-${i}.`, at: 1 }))
    const html = draw({ items })
    expect(html).toContain('mensaje-499.')
    expect(html).not.toContain('mensaje-0.')
    expect(html).toContain('talk-earlier')
  })
})

describe('what can be done', () => {
  it('writing, changing the mode, dismissing; stopping only while it works', () => {
    const idle = draw()
    for (const part of ['<textarea', '<select', 'talk-dismiss']) expect(idle).toContain(part)
    expect(idle).not.toContain('talk-stop')
    expect(draw({ session: { ...SESSION, state: 'running' } })).toContain('talk-stop')
    // Skipping every permission is not on offer
    expect(idle).not.toMatch(/bypass/i)
  })

  it('a session that broke says why and offers to go on', () => {
    const html = draw({ session: { ...SESSION, state: 'failed', error: 'exited with code 1' } })
    expect(html).toContain('talk-resume')
    expect(html).toContain('exited with code 1')
    expect(html).not.toContain('<textarea')
  })

  it('a page that only watches has nothing to press or write in', () => {
    for (const state of ['running', 'failed'] as const) {
      const html = draw({ readOnly: true, session: { ...SESSION, state }, items: [says('hola')] })
      for (const gone of ['<textarea', '<select', 'talk-stop', 'talk-dismiss', 'talk-resume']) expect(html).not.toContain(gone)
    }
  })

  it('warns when another session works in the same folder, without getting in the way', () => {
    const html = draw({ shared: true })
    expect(html).toContain('talk-shared')
    expect(html).toContain('<textarea')
    expect(draw()).not.toContain('talk-shared')
  })

  it('shows the requests it is given', () => {
    const html = draw({ session: { ...SESSION, state: 'running' }, requests: createElement('i', null, 'una pregunta') })
    expect(html).toContain('<i>una pregunta</i>')
    // It is not working: it waits for the user
    expect(html).not.toContain('Working')
  })
})
