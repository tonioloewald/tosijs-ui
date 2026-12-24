import { describe, test, expect, afterEach } from 'bun:test'
import { readFileSync } from 'node:fs'
import {
  editableSourcePaths,
  isExecutedByBuild,
} from './doc-system/site/editable-sources.js'
import {
  createAuthState,
  haltijaBridgeAdmission,
} from './doc-system/site/dev-auth.js'
import { upgraderSettingCookie } from './doc-system/site/dev-server.js'
import { classifyRisk } from './doc-system/site/audit-guard.js'
import {
  formatChecklistResults,
  safeItemUrl,
} from './doc-system/site/checklist-store.js'
import { coerceToSchema } from './schema-form/fields.js'
import { isSafeCssValue } from './theme-data.js'
import { tosiDialog } from './dialog.js'
import { tosiTabs } from './tab-selector.js'
import { tosiTable, type TosiTable } from './data-table.js'
import { codeEditor } from './code-editor.js'
import { tosiSplitter } from './splitter.js'
import { openEditorWindow } from './live-example/remote-sync.js'
import { parseArgv } from '../bin/resolve-site-config.js'
import { elements } from 'tosijs'

afterEach(() => {
  document.body.replaceChildren()
})

describe('review regressions (tosijs-ui)', () => {
  test('#5396: editableSources refuses build-executed site and CSS/theme/icon modules', () => {
    const corpus = [
      { path: 'src/doc-system/site/docs.ts' },
      { path: 'src/theme-data.ts' },
      { path: 'src/theme.ts' },
      { path: 'src/icons.ts' },
      { path: 'src/doc-system/highlight-styles.ts' },
      { path: 'src/rating.ts' },
    ]
    const allowed = editableSourcePaths(corpus, '/repo')
    expect(isExecutedByBuild('src/doc-system/site/docs.ts')).toBe(true)
    expect(isExecutedByBuild('src/theme-data.ts')).toBe(true)
    expect(allowed.has('/repo/src/doc-system/site/docs.ts')).toBe(false)
    expect(allowed.has('/repo/src/theme-data.ts')).toBe(false)
    expect(allowed.has('/repo/src/theme.ts')).toBe(false)
    expect(allowed.has('/repo/src/icons.ts')).toBe(false)
    expect(allowed.has('/repo/src/doc-system/highlight-styles.ts')).toBe(false)
    expect(allowed.has('/repo/src/rating.ts')).toBe(true)
  })

  test('#5397: haltijaBridgeAdmission enforces same-origin on loopback listener too', () => {
    const auth = createAuthState()
    const evilReq = new Request('https://localhost:8787/__haltija/ws', {
      headers: {
        origin: 'https://evil.example',
        'sec-fetch-site': 'cross-site',
      },
    })
    expect(
      haltijaBridgeAdmission(evilReq, {
        viaTunnel: false,
        peer: '127.0.0.1',
        auth,
        now: Date.now(),
        sameOriginRequired: true,
      })
    ).toBe(false)

    const sameOriginReq = new Request('https://localhost:8787/__haltija/ws', {
      headers: {
        origin: 'https://localhost:8787',
        'sec-fetch-site': 'same-origin',
      },
    })
    expect(
      haltijaBridgeAdmission(sameOriginReq, {
        viaTunnel: false,
        peer: '127.0.0.1',
        auth,
        now: Date.now(),
        sameOriginRequired: true,
      })
    ).toBe(true)
  })

  test('#5398: upgraderSettingCookie forwards original Request to srv.upgrade and srv.requestIP', () => {
    const orig = new Request('https://example.test/__haltija/ws')
    const cloned = new Request(orig, { headers: { cookie: 'a=b' } })
    let seenUpgrade: Request | undefined
    let seenIP: Request | undefined
    const wrapped = upgraderSettingCookie(
      {
        requestIP: (r) => {
          seenIP = r
          return { address: '127.0.0.1' }
        },
        upgrade: (r) => {
          seenUpgrade = r
          return true
        },
      },
      'tosi_session=xyz',
      orig
    )
    wrapped.requestIP?.(cloned)
    expect(wrapped.upgrade?.(cloned)).toBe(true)
    expect(seenIP).toBe(orig)
    expect(seenUpgrade).toBe(orig)
  })

  test('#5400: parseArgv treats -h as help and rejects unknown single-dash flags', () => {
    const realExit = process.exit
    const realLog = console.log
    const realErr = console.error
    const runArgv = (args: string[]) => {
      let code: number | undefined
      process.exit = ((c?: number) => {
        code = c
        throw new Error('__exit__')
      }) as any
      console.log = () => {}
      console.error = () => {}
      try {
        parseArgv(args, {
          bin: 'tosijs-test',
          summary: 'test',
          flags: ['go'],
          usage: 'tosijs-test --go',
        })
        return { exited: false, code }
      } catch (e) {
        if ((e as Error).message !== '__exit__') throw e
        return { exited: true, code }
      } finally {
        process.exit = realExit
        console.log = realLog
        console.error = realErr
      }
    }
    expect(runArgv(['-h'])).toEqual({ exited: true, code: 0 })
    expect(runArgv(['-f'])).toEqual({ exited: true, code: 1 })
  })

  test('#5404: coerceToSchema clears optional enum to undefined when selecting blank option', () => {
    const field = {
      key: 'role',
      path: 'role',
      label: 'Role',
      kind: 'enum' as const,
      required: false,
      schema: { type: 'string', enum: ['admin', 'editor'] },
      options: [
        { value: 'admin', label: 'admin' },
        { value: 'editor', label: 'editor' },
      ],
    }
    expect(coerceToSchema(field, '', false)).toBeUndefined()
    expect(coerceToSchema(field, 'admin', false)).toBe('admin')
  })

  test('#5405: isSafeCssValue rejects trailing backslash and mismatched brackets', () => {
    expect(isSafeCssValue('red\\')).toBe(false)
    expect(isSafeCssValue('x(; --evil: 1]')).toBe(false)
    expect(isSafeCssValue('x[; --evil: 1)')).toBe(false)
    expect(isSafeCssValue('url("data:image/svg+xml;base64,abc")')).toBe(true)
  })

  test('1.21.0: isSafeCssValue reads an unquoted url() as the browser does', () => {
    for (const escape of [
      `url(a"b);display:none;x:url(c"d)`,
      `url( a'b);display:none;x:url(c'd)`,
      `URL(a"b);display:none;x:url(c"d)`,
      `\\75 rl(a"b);display:none;x:url(c"d)`,
      `#url([)`,
      `"\f;display:none;x:"`,
    ])
      expect(isSafeCssValue(escape), escape).toBe(false)
    for (const plain of [
      'url(data:image/png;base64,iVBORw0KGgo=)',
      'url( /a/b.png ) no-repeat',
      'url("a(b).png"), linear-gradient(to right, #fff 0%, rgb(0 0 0 / 50%))',
      "'Inter', system-ui",
      'calc((1px + 2px) * 3)',
      '[full-start] 1fr [full-end]',
      'Font\\ Awesome, sans-serif',
    ])
      expect(isSafeCssValue(plain), plain).toBe(true)
    // linear, whatever a stranger's theme holds
    const start = performance.now()
    isSafeCssValue('\\aaaaaa'.repeat(50_000) + '!(')
    expect(performance.now() - start).toBeLessThan(500)
  })

  test('#5406: classifyRisk handles CVSS 4.0 SC/SI and CVSS 2.0 C/P compromises', () => {
    const v4 = classifyRisk({
      cvss: {
        vectorString:
          'CVSS:4.0/AV:N/AC:L/AT:N/PR:N/UI:N/VC:N/VI:N/VA:N/SC:H/SI:H/SA:N',
      },
      cwe: [],
    })
    expect(v4.nature).toBe('compromise')

    const v2 = classifyRisk({
      cvss: { vectorString: 'AV:N/AC:L/Au:N/C:C/I:C/A:C' },
      cwe: [],
    })
    expect(v2.nature).toBe('compromise')
  })

  test('#5407: openEditorWindow puts ?lx=... before #hash', () => {
    const opened: string[] = []
    const origOpen = window.open
    window.open = ((u?: string | URL) => {
      opened.push(String(u))
      return null
    }) as any
    const origHref = window.location.href
    ;(window as any).happyDOM?.setURL?.(
      'https://ui.tosijs.net/button/#example-1'
    )
    try {
      openEditorWindow('lx', 'uuid-1', 'k', 'rk', {
        html: '',
        js: '',
        css: '',
        test: '',
      })
      expect(opened.length).toBe(1)
      const parsed = new URL(opened[0])
      expect(parsed.searchParams.get('lx')).toBe('uuid-1')
      expect(parsed.hash).toBe('')
    } finally {
      window.open = origOpen
      ;(window as any).happyDOM?.setURL?.(origHref)
    }
  })

  test('#5408: safeItemUrl rejects backslash protocol-relative URLs and formatChecklistResults sanitizes section.title', () => {
    expect(safeItemUrl('/\\evil.com')).toBe(false)
    expect(safeItemUrl('/ok/path')).toBe(true)
    const out = formatChecklistResults(
      {
        list: {
          id: 'c1',
          title: 'List',
          postedAt: '2026-12-15T00:00:00Z',
          sections: [
            {
              title: 'Sec\x1b[31mEvil',
              items: [{ id: 'i1', text: 'Check' }],
            },
          ],
        },
        answers: {},
        pass: 0,
        fail: 0,
        open: 1,
        total: 1,
      },
      '/tmp'
    )
    expect(out).not.toContain('\x1b')
  })

  test('#4362: <tosi-dialog close-on-background-click> does not close when clicking inside', () => {
    const innerBtn = elements.button('Inside')
    const dlg = tosiDialog({ closeOnBackgroundClick: true }, innerBtn)
    document.body.append(dlg)
    let closed = 0
    dlg.close = (() => {
      closed++
    }) as any
    innerBtn.click()
    expect(closed).toBe(0)
  })

  test('#4370: <tosi-tabs> ignores slotted after-tabs controls with name attribute', () => {
    const tabs = tosiTabs(
      elements.div({ name: 'One' }, 'Body 1'),
      elements.button({ slot: 'after-tabs', name: 'add' }, '+')
    )
    document.body.append(tabs)
    expect((tabs as any).bodies.length).toBe(1)
    expect(() => (tabs as any).render()).not.toThrow()
  })

  test("#4370: <tosi-tabs> keeps a body's own id, and gives one to a body without", () => {
    const tabs = tosiTabs(
      elements.div({ name: 'One', id: 'settings-panel' }, 'Body 1'),
      elements.div({ name: 'Two' }, 'Body 2')
    ) as any
    document.body.append(tabs)
    tabs.setupTabs()
    const [one, two] = tabs.bodies as HTMLElement[]
    expect(one.id).toBe('settings-panel')
    expect(two.id).not.toBe('')
    tabs.remove()
  })

  test('#5403 & #4353: <tosi-table> memo invalidates on pinnedTop change, hits cache on sorted re-render, and emits correct aria-sort', () => {
    const rows = [
      { id: 1, name: 'Charlie' },
      { id: 2, name: 'Alice' },
      { id: 3, name: 'Bob' },
    ]
    const table = tosiTable({
      value: {
        array: rows,
        columns: [{ prop: 'name', name: 'Name', sort: 'ascending' }],
      },
    }) as TosiTable
    document.body.append(table)
    table.render()
    const headerCell = table.querySelector('[role="columnheader"]')
    expect(headerCell?.getAttribute('aria-sort')).toBe('ascending')

    // sorted table hits _visibleMemo on unrelated re-render
    const firstVisible = (table as any)._visibleMemo?.result
    table.render()
    expect((table as any)._visibleMemo?.result).toBe(firstVisible)

    // changing pinnedTop invalidates _visibleMemo so row 0 is not duplicated
    table.pinnedTop = 1
    table.render()
    expect((table as any)._visibleMemo?.result).not.toBe(firstVisible)
    expect((table as any)._visibleMemo?.result.length).toBe(2)
  })

  test('#5413 & #2857: codeEditor tjsAutocomplete is property-assigned and has no invalid role; splitter coerces string value', () => {
    const hook = { getLiveBindings: () => ({}) }
    const ed = codeEditor({ tjsAutocomplete: hook })
    expect(ed.tjsAutocomplete).toBe(hook)
    expect(ed.getAttribute('tjs-autocomplete')).toBeNull()
    expect(ed.getAttribute('role')).toBeNull()

    const s = tosiSplitter()
    expect(typeof s.value).toBe('number')
    expect(() => {
      ;(s as any).value = '0.5'
    }).not.toThrow()
  })

  test('#5399: tunnel --link --global checks devServerProblem before calling globalLinks', () => {
    const src = readFileSync('bin/tunnel.ts', 'utf8')
    const problemIdx = src.indexOf('const problem = devServerProblem(')
    const globalIdx = src.indexOf("if (has('global'))")
    expect(problemIdx).toBeGreaterThan(-1)
    expect(globalIdx).toBeGreaterThan(-1)
    expect(problemIdx).toBeLessThan(globalIdx)
  })
})
