/**
 * shared/hook-event.mjs — what the Node translator adds to the event shapes
 * tests/hook-script.test.ts already pins: Windows paths, questions, plans and
 * permission details that are never cut without saying so.
 */

import { describe, expect, it } from 'vitest'
import { DETAIL_MAX, HOOK_EVENTS, PLAN_MAX, toOfficeEvent } from '../shared/hook-event.mjs'

const ctx = { answerable: true, hasQueuedPrompt: () => false, randomHex: () => 'a'.repeat(32), gitBranch: () => null }
const session = { session_id: 's1', cwd: '/home/me/proj', transcript_path: '/t/s1.jsonl', permission_mode: 'default' }
const permission = (tool_name: string, tool_input: unknown) => ({ ...session, hook_event_name: 'PermissionRequest', tool_name, tool_input })
const QUESTIONS = [
  { question: '¿Qué base de datos?', header: 'BD', multiSelect: false, options: [{ label: 'Postgres', description: 'a' }, { label: 'SQLite', description: 'b' }] },
]

describe('hook-event: Windows', () => {
  const cwd = 'C:\\Users\\José\\Mi app'
  it('names the file and the project, never the whole path', () => {
    const r = toOfficeEvent({ hook_event_name: 'PreToolUse', session_id: 's1', cwd, tool_name: 'Edit', tool_input: { file_path: `${cwd}\\src\\login.tsx` } }, ctx)
    expect(r?.event).toMatchObject({ status: 'editing login.tsx', project: 'Mi app', cwd })
  })
  it('the permission summary is the file name and the detail the whole path', () => {
    const r = toOfficeEvent(permission('Write', { file_path: `${cwd}\\src\\login.tsx` }), ctx)
    expect(r?.event).toMatchObject({ summary: 'login.tsx', detail: `${cwd}\\src\\login.tsx` })
  })
  it('a trailing separator and CwdChanged are handled the same way', () => {
    expect(toOfficeEvent({ hook_event_name: 'SessionStart', session_id: 's1', cwd: `${cwd}\\` }, ctx)?.event.project).toBe('Mi app')
    expect(toOfficeEvent({ hook_event_name: 'CwdChanged', session_id: 's1', cwd, new_cwd: 'D:\\otro\\api' }, ctx)?.event).toMatchObject({ cwd: 'D:\\otro\\api', project: 'api' })
  })
  it('a deploy in a subfolder is named after it', () => {
    const r = toOfficeEvent({ hook_event_name: 'PreToolUse', session_id: 's1', cwd, tool_name: 'Bash', tool_input: { command: 'cd packages/web && npm run build' } }, ctx)
    expect(r?.event.signals).toEqual([{ kind: 'build_start', target: 'web', command: 'cd packages/web && npm run build' }])
  })
  it('PowerShell commands read like Bash ones', () => {
    expect(toOfficeEvent({ hook_event_name: 'PreToolUse', session_id: 's1', cwd, tool_name: 'PowerShell', tool_input: { command: 'npm test' } }, ctx)?.event)
      .toMatchObject({ status: 'running: npm test', signals: [{ kind: 'test_start' }] })
    expect(toOfficeEvent(permission('PowerShell', { command: 'Remove-Item x' }), ctx)?.event).toMatchObject({ summary: 'Remove-Item x', detail: 'Remove-Item x' })
  })
})

describe('hook-event: questions and plans', () => {
  it('a question travels as a question', () => {
    expect(toOfficeEvent(permission('AskUserQuestion', { questions: QUESTIONS }), ctx))
      .toMatchObject({ mode: 'wait', event: { type: 'session_needs_you', kind: 'question', toolName: 'AskUserQuestion', questions: QUESTIONS } })
  })
  it('a plan travels as a plan', () => {
    expect(toOfficeEvent(permission('ExitPlanMode', { plan: '# Plan', planFilePath: '/p.md' }), ctx)?.event).toMatchObject({ kind: 'plan', plan: '# Plan' })
    const long = toOfficeEvent(permission('ExitPlanMode', { plan: 'x'.repeat(PLAN_MAX + 1) }), ctx)?.event
    expect(long?.plan).toHaveLength(PLAN_MAX)
    expect(long?.detailTruncated).toBe(true)
  })
  it('when the office may not answer, only the kind travels, never the text', () => {
    const quiet = { ...ctx, answerable: false }
    const q = toOfficeEvent(permission('AskUserQuestion', { questions: QUESTIONS }), quiet)
    expect(q).toMatchObject({ mode: 'post', event: { kind: 'question' } })
    expect(JSON.stringify(q)).not.toContain('base de datos')
    expect(JSON.stringify(toOfficeEvent(permission('ExitPlanMode', { plan: 'secreto' }), quiet))).not.toContain('secreto')
  })
  it('a malformed question is an ordinary permission', () => {
    expect(toOfficeEvent(permission('AskUserQuestion', { questions: 'x' }), ctx)?.event.kind).toBe('permission')
    expect(toOfficeEvent(permission('ExitPlanMode', {}), ctx)?.event.kind).toBe('plan')
  })
})

describe('hook-event: what a permission lets through', () => {
  const detail = (tool: string, input: object) => toOfficeEvent(permission(tool, input), ctx)!.event.detail
  it('a change shows what goes and what comes, not only the file', () => {
    expect(detail('Edit', { file_path: '/p/a.ts', old_string: 'const a = 1\nconst b = 2', new_string: 'const a = 3' }))
      .toBe('/p/a.ts\n\n- const a = 1\n- const b = 2\n+ const a = 3')
    expect(detail('Edit', { file_path: '/p/a.ts', old_string: 'x', new_string: '', replace_all: true })).toBe('/p/a.ts (replace_all)\n\n- x')
    expect(detail('MultiEdit', { file_path: '/p/a.ts', edits: [{ old_string: 'a', new_string: 'b' }, { old_string: 'c', new_string: 'd' }] }))
      .toBe('/p/a.ts\n\n- a\n+ b\n\n- c\n+ d')
  })
  it('a new file and a notebook cell show their content', () => {
    expect(detail('Write', { file_path: '/p/a.txt', content: 'uno\ndos' })).toBe('/p/a.txt\n\nuno\ndos')
    expect(detail('NotebookEdit', { notebook_path: '/p/a.ipynb', cell_id: 'c1', new_source: 'print(1)' })).toBe('/p/a.ipynb\n\nprint(1)')
    expect(detail('NotebookEdit', { notebook_path: '/p/a.ipynb', cell_id: 'c1', edit_mode: 'delete', new_source: '' })).toBe('/p/a.ipynb (delete c1)')
    expect(detail('Read', { file_path: '/p/a.ts' })).toBe('/p/a.ts')
  })
  it('a command that leaves the sandbox says so', () => {
    expect(detail('Bash', { command: 'npm i', dangerouslyDisableSandbox: true })).toBe('npm i\n\ndangerouslyDisableSandbox: true')
  })
  it('a list of rules too long to show whole is not offered to be remembered', () => {
    const offered = (rules: number) => toOfficeEvent({ ...permission('Bash', { command: 'x' }), permission_suggestions: [{ type: 'addRules', rules: Array(rules).fill({ toolName: 'Bash', ruleContent: 'npm i' }) }] }, ctx)!.event.suggestions
    expect(offered(8)[0].rules).toHaveLength(8)
    expect(offered(9)).toEqual([])
  })
})

describe('hook-event: nothing is cut in silence', () => {
  it('a long command is whole up to the limit, and flagged beyond it', () => {
    const ok = toOfficeEvent(permission('Bash', { command: 'x'.repeat(5000) }), ctx)!.event
    expect(ok.detail).toHaveLength(5000)
    expect(ok.detailTruncated).toBeUndefined()
    const cut = toOfficeEvent(permission('Bash', { command: 'x'.repeat(DETAIL_MAX + 1) }), ctx)!.event
    expect(cut.detail).toHaveLength(DETAIL_MAX)
    expect(cut.detailTruncated).toBe(true)
  })
})

describe('hook-event: what it ignores', () => {
  it.each([null, 'texto', [], {}, { hook_event_name: 'Desconocido' }, 7])('ignores %j', p => {
    expect(toOfficeEvent(p, ctx)).toBeNull()
  })
  it('knows the 23 events the office listens to', () => {
    expect(HOOK_EVENTS).toHaveLength(23)
    expect(new Set(HOOK_EVENTS).size).toBe(23)
  })
})
