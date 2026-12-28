/** Launching, taking up and bringing in sessions: the dialog, the launcher behind it, and the mark of the external ones. */

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { LaunchNotice, RecentList, KeyForm, SessionForm, type KeyFormProps, type SessionFormProps, nextForm } from '../src/components/NewSessionDialog'
import { createLauncher, type LaunchState } from '../src/launcher'
import AgentCard from '../src/components/AgentCard'
import SessionStrip from '../src/components/SessionStrip'
import type { NewSession, RecentSession } from '../src/officeSessions'
import type { Agent, SessionInfo } from '../src/types'

const nothing = () => {}
const form = (props: Partial<SessionFormProps> = {}) => renderToStaticMarkup(createElement(SessionForm, {
  form: { cwd: '', prompt: '', mode: 'ask', model: '' }, onChange: nothing, onSubmit: nothing, busy: false, recentFolders: [], models: [], ...props,
}))

describe('a new session', () => {
  it('offers the three modes, asking by default, and never skipping the permissions', () => {
    const html = form()
    for (const mode of ['ask', 'edits', 'plan']) expect(html).toContain(`value="${mode}"`)
    expect(html).toMatch(/<option value="ask" selected="">/)
    expect(html).not.toMatch(/bypass/i)
  })

  it('takes a typed folder, with the last ones used at hand', () => {
    const html = form({ recentFolders: ['C:\\proyectos\\tienda', '/home/me/blog'] })
    expect(html).toMatch(/<input[^>]*type="text"/)
    expect(html.indexOf('>tienda<')).toBeGreaterThan(0)
    expect(html.indexOf('>tienda<')).toBeLessThan(html.indexOf('>blog<'))
    expect(html).toContain('title="C:\\proyectos\\tienda"')
  })

  it('after launching, keeps the folder and the model; the next one asks for permission again', () => {
    expect(nextForm({ cwd: '/work/tienda', prompt: 'arregla el pago', mode: 'edits', model: 'sonnet' }))
      .toEqual({ cwd: '/work/tienda', prompt: '', mode: 'ask', model: 'sonnet' })
  })

  it('says which model did not answer', () => {
    expect(form({ models: [{ value: 'a/b', displayName: 'B', about: 'coding', context: 1, quiet: true }] })).toContain('B · not answering now')
  })

  it('offers the models once they are known, each with what it is good at', () => {
    expect(form({ models: [{ value: 'z-ai/glm-5.3', displayName: 'GLM 5.3', about: 'coding', context: 1000 }] })).toMatch(/<option value="z-ai\/glm-5.3">GLM 5.3 · coding<\/option>/)
  })
})

describe('the key', () => {
  const key = (props: Partial<KeyFormProps> = {}) => renderToStaticMarkup(createElement(KeyForm, { hasKey: false, busy: false, error: null, onSave: nothing, onForget: nothing, onBack: nothing, ...props }))

  it('is typed hidden, says where it is kept and where it goes, and cannot be left empty', () => {
    const html = key()
    expect(html).toMatch(/<input type="password"[^>]*autoComplete="off"/i)
    expect(html).toContain('only on this computer')
    expect(html).toContain('href="https://build.nvidia.com/settings/api-keys"')
    expect(html).toMatch(/<button type="submit"[^>]*disabled=""/)
    expect(html).not.toContain('Forget')
  })

  it('can be changed and forgotten once there is one, and says what went wrong', () => {
    expect(key({ hasKey: true })).toContain('Forget the key')
    expect(key({ error: 'key-refused' })).toContain('does not accept that key')
    expect(key({ error: 'no-network' })).toContain('cannot be reached')
  })
})

describe('the launcher', () => {
  const run = (...answers: object[]) => {
    const start = vi.fn(async (_options: NewSession) => answers.shift() as any)
    const states: LaunchState[] = []
    const launched = vi.fn()
    const launcher = createLauncher({ start, onState: s => states.push(s), onLaunched: launched })
    return { launcher, start, launched, last: () => states.at(-1)! }
  }
  const ok = { data: { sessionId: 's', sharedFolder: false }, error: null }
  const task = { cwd: '/home/me/nueva', prompt: 'arregla el pago' }

  it('asks about a new folder, by its whole path, and sends nothing more until it is accepted', async () => {
    const { launcher, start, launched, last } = run({ data: null, error: 'untrusted-folder', cwd: '/home/me/nueva' }, ok)
    await launcher.launch(task)
    expect(last()).toEqual({ busy: false, error: null, trust: '/home/me/nueva' })
    expect(renderToStaticMarkup(createElement(LaunchNotice, { state: last(), onTrust: nothing, onRefuse: nothing }))).toContain('/home/me/nueva')
    await new Promise(resolve => setTimeout(resolve, 5))
    // An Enter too many, from sending the task, must not accept it unread
    expect(renderToStaticMarkup(createElement(LaunchNotice, { state: last(), onTrust: nothing, onRefuse: nothing }))).toMatch(/autofocus=""[^>]*>No</)
    expect(start).toHaveBeenCalledTimes(1)
    expect(start.mock.calls[0][0]).toEqual(task)
    await launcher.trust()
    expect(start.mock.calls[1][0]).toEqual({ ...task, trust: true })
    expect(launched).toHaveBeenCalledWith({ sessionId: 's', sharedFolder: false })
  })

  it('a refusal launches nothing, not even later', async () => {
    const { launcher, start, last } = run({ data: null, error: 'untrusted-folder', cwd: '/x' })
    await launcher.launch(task)
    launcher.refuse()
    await launcher.trust()
    expect(start).toHaveBeenCalledTimes(1)
    expect(last()).toEqual({ busy: false, error: null, trust: null })
  })

  it('a folder that does not exist is said, and nothing else changes', async () => {
    const { launcher, launched, last } = run({ data: null, error: 'folder-missing' })
    await launcher.launch(task)
    expect(last()).toEqual({ busy: false, error: 'folder-missing', trust: null })
    expect(launched).not.toHaveBeenCalled()
    expect(renderToStaticMarkup(createElement(LaunchNotice, { state: last(), onTrust: nothing, onRefuse: nothing }))).toContain('does not exist')
    // The form is not the launcher's: what was typed is drawn from the same props as before
    expect(form({ form: { cwd: '/no', prompt: 'arregla el pago', mode: 'ask', model: '' } })).toContain('arregla el pago')
  })

  it('two clicks launch one', async () => {
    const { launcher, start } = run(ok, ok)
    await Promise.all([launcher.launch(task), launcher.launch(task)])
    expect(start).toHaveBeenCalledTimes(1)
  })
})

describe('recent conversations', () => {
  const recent = (extra: Partial<RecentSession> = {}): RecentSession => ({ sessionId: 'r', title: 'El pago', cwd: '/home/me/tienda', lastModified: Date.now(), folderExists: true, ...extra })
  const list = (sessions: RecentSession[]) => renderToStaticMarkup(createElement(RecentList, { sessions, busy: false, onResume: nothing }))

  it('can be taken up, unless the folder is gone, and then says so', () => {
    const html = list([recent(), recent({ sessionId: 'g', title: 'Perdida', folderExists: false })])
    const [first, second] = html.split('<li').slice(1)
    expect(first).not.toContain('disabled')
    expect(second).toContain('disabled=""')
    expect(second).toContain('no longer exists')
  })

  it('marks the ones that were open when the office stopped, and says when there is none', () => {
    expect(list([recent({ wasOpen: true })])).toContain('was open')
    expect(list([])).toContain('No conversations')
  })
})

describe('a session outside the office', () => {
  const session = (extra: Partial<SessionInfo> = {}): SessionInfo => ({ id: 'e', project: 'blog', state: 'active', origin: 'external', hooked: true, ...extra })
  const agent = { id: 'main-e', name: 'Claude', role: 'claude', sessionId: 'e', state: 'idle', color: '#fff', position: { x: 50, y: 50 }, deskPosition: { x: 50, y: 50 } } as unknown as Agent
  const inspect = (s: SessionInfo, props: object = {}) => renderToStaticMarkup(createElement(AgentCard, { agentId: 'main-e', agent, sessions: [s], onClose: nothing, onBring: nothing, ...props }))

  it('carries its mark, and one of the office does not', () => {
    const strip = (s: SessionInfo) => renderToStaticMarkup(createElement(SessionStrip, { sessions: [s], agents: [] }))
    expect(strip(session())).toContain('external')
    expect(strip(session({ origin: 'office' }))).not.toContain('external')
  })

  it('open, it can only be copied; closed, it goes on here', () => {
    expect(inspect(session())).toContain('Bring a copy')
    expect(inspect(session({ state: 'ended' }))).toContain('Go on here')
  })

  it('offers nothing where nothing can be launched, nor for other tools', () => {
    expect(inspect(session(), { onBring: undefined })).not.toContain('Bring a copy')
    expect(inspect(session({ client: 'codex' }))).not.toContain('Bring a copy')
    expect(inspect(session({ origin: 'office' }))).not.toContain('Bring a copy')
  })
})
