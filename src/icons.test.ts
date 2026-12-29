import {
  test,
  expect,
  describe,
  beforeEach,
  afterEach,
  afterAll,
  spyOn,
} from 'bun:test'
import {
  icons,
  SvgIcon,
  svgIcon,
  defineIcons,
  resolveIcon,
  wrapIcon,
  iconRules,
} from './icons.js'
import { iconData } from './icon-store.js'

/*
The icon map is one object shared by every test file in the process. Tests here define
stand-in icons (some on purpose: composites, cycles), and later tests in this file use them,
so the map is restored once, after the file. Leaving them behind broke icon-svg.test.ts's
walk of every registered icon, but only in the file order CI happened to use.
*/
const data = iconData
const original = { ...data }
afterAll(() => {
  for (const name of Object.keys(data)) {
    if (!(name in original)) delete data[name]
  }
  Object.assign(data, original)
})

describe('icons', () => {
  describe('icons proxy', () => {
    test('returns functions for known icons', () => {
      expect(typeof icons.check).toBe('function')
      expect(typeof icons.x).toBe('function')
      expect(typeof icons.chevronDown).toBe('function')
    })

    test('returns SVG elements when called', () => {
      const checkIcon = icons.check()
      expect(checkIcon).toBeInstanceOf(SVGElement)
      expect(checkIcon.tagName.toLowerCase()).toBe('svg')
    })

    test('the fatArrow family resolves through shift, in all four directions', () => {
      /*
      These are redirects, not drawings: `fatArrowUp` is `shift`, and the other three are
      rotations of it. A redirect chain fails SILENTLY — an unknown name falls back to a
      square rather than throwing — so renaming `shift` would leave four icons quietly
      rendering a box. Asserting each one produces a real path is what makes that loud.
      */
      for (const name of [
        'shift',
        'fatArrowUp',
        'fatArrowRight',
        'fatArrowDown',
        'fatArrowLeft',
      ]) {
        const svg = (icons as unknown as Record<string, () => SVGElement>)[
          name
        ]()
        expect(svg).toBeInstanceOf(SVGElement)
        // The fallback square has no <path>; the shift glyph is a single path.
        expect(svg.querySelector('path')).not.toBeNull()
      }
    })

    test('falls back to square for unknown icons (no throw)', () => {
      // The proxy warns but doesn't throw - it falls back to square icon
      const unknownIcon = (
        icons as Record<string, () => SVGElement>
      ).nonExistentIcon()
      expect(unknownIcon).toBeInstanceOf(SVGElement)
    })

    test('includes common icons', () => {
      const commonIcons = [
        'check',
        'x',
        'chevronDown',
        'chevronUp',
        'chevronLeft',
        'chevronRight',
        'info',
        'search',
        'menu',
        'plus',
        'minus',
        'edit',
        'trash',
        'settings',
        'user',
        'heart',
        'star',
      ]
      for (const name of commonIcons) {
        const icon = icons[name]()
        expect(icon).toBeInstanceOf(SVGElement)
      }
    })

    test('created SVGs have tosi-icon class', () => {
      const icon = icons.check()
      expect(icon.classList.contains('tosi-icon')).toBe(true)
    })

    test('accepts style attributes', () => {
      const icon = icons.check({ style: { height: '32px' } })
      expect(icon).toBeInstanceOf(SVGElement)
    })

    test('uniquifies IDs across instances', () => {
      // Define an icon with internal IDs (clipPath, gradient, etc.)
      defineIcons({
        testClipIcon:
          '<svg viewBox="0 0 24 24"><defs><clipPath id="clip1"><rect width="24" height="24"/></clipPath></defs><g clip-path="url(#clip1)"><circle cx="12" cy="12" r="10"/></g></svg>',
      })
      const icon1 = icons.testClipIcon()
      const icon2 = icons.testClipIcon()
      const clip1 = icon1.querySelector('[id^="tosi_svg_id_"]')
      const clip2 = icon2.querySelector('[id^="tosi_svg_id_"]')
      expect(clip1).toBeTruthy()
      expect(clip2).toBeTruthy()
      // IDs should be different
      expect(clip1!.id).not.toBe(clip2!.id)
      // url references should be updated
      const g1 = icon1.querySelector('g[clip-path]')
      expect(g1?.getAttribute('clip-path')).toBe(`url(#${clip1!.id})`)
    })

    test('accepts class attribute', () => {
      const icon = icons.check({ class: 'my-custom-class' })
      expect(icon.classList.contains('my-custom-class')).toBe(true)
      // Added to the icon's own, which rules for icons are written with (#4365).
      expect(icon.classList.contains('tosi-icon')).toBe(true)
      expect(icon.classList.contains('stroked')).toBe(true)
    })

    test('a placeholder is drawn whatever `square` is, or if it is nothing', () => {
      // `square` was drawn for no name and for a cycle, and taken to be there (#4365).
      const data = iconData as Record<string, string>
      const { square } = data
      const warn = spyOn(console, 'warn').mockImplementation(() => {})
      defineIcons({ loopA: 'loopB', loopB: 'loopA' })
      try {
        for (const instead of [undefined, 'check', square]) {
          if (instead === undefined) delete data.square
          else data.square = instead
          for (const name of ['', 'loopA']) {
            const icon = icons[name]()
            expect(icon.querySelector('rect, path, polyline')).toBeTruthy()
          }
        }
      } finally {
        data.square = square
        delete data.loopA
        delete data.loopB
        warn.mockRestore()
      }
    })
  })

  describe('SvgIcon component', () => {
    let container: HTMLElement

    beforeEach(() => {
      container = document.createElement('div')
      document.body.appendChild(container)
    })

    afterEach(() => {
      container.remove()
    })

    test('creates a custom element', () => {
      const icon = svgIcon({ icon: 'check' })
      container.appendChild(icon)
      expect(icon).toBeInstanceOf(SvgIcon)
      expect(icon.tagName.toLowerCase()).toBe('tosi-icon')
    })

    test('accepts icon property', () => {
      const icon = svgIcon({ icon: 'star' })
      container.appendChild(icon)
      expect(icon.icon).toBe('star')
    })

    test('accepts size property', () => {
      const icon = svgIcon({ icon: 'check', size: 32 })
      container.appendChild(icon)
      expect(icon.size).toBe(32)
    })

    test('accepts fill property', () => {
      const icon = svgIcon({ icon: 'check', fill: 'red' })
      container.appendChild(icon)
      expect(icon.fill).toBe('red')
    })

    test('accepts stroke property', () => {
      const icon = svgIcon({ icon: 'check', stroke: 'blue' })
      container.appendChild(icon)
      expect(icon.stroke).toBe('blue')
    })

    test('accepts strokeWidth property', () => {
      const icon = svgIcon({ icon: 'check', strokeWidth: 3 })
      container.appendChild(icon)
      expect(icon.strokeWidth).toBe(3)
    })

    test('updates when icon property changes', () => {
      const icon = svgIcon({ icon: 'check' })
      container.appendChild(icon)
      icon.icon = 'x'
      expect(icon.icon).toBe('x')
    })

    // The attributes above were stored and never drawn: makeIcon set its defaults over them.
    test('fill, stroke and stroke-width reach the drawn svg (#4736)', () => {
      const icon = svgIcon({ icon: 'star', fill: 'red', stroke: 'blue' })
      container.appendChild(icon)
      icon.render()
      const svg = icon.querySelector('svg')!
      expect(svg.style.fill).toBe('red')
      expect(svg.style.stroke).toBe('blue')
      // stroke alone keeps the theme's width rather than a 1-unit hairline
      expect(svg.style.strokeWidth).toContain('--tosi-icon-stroke-width')
      icon.strokeWidth = 3
      icon.render()
      expect(icon.querySelector('svg')!.style.strokeWidth).toBe('3')
    })
  })

  describe('a style given to an icon wins over its defaults (#4736)', () => {
    test('fill, stroke, stroke-width and height', () => {
      const svg = icons.star({
        style: {
          fill: 'red',
          stroke: 'blue',
          strokeWidth: '3px',
          height: '40px',
        },
      }) as SVGElement
      expect(svg.style.fill).toBe('red')
      expect(svg.style.stroke).toBe('blue')
      expect(svg.style.strokeWidth).toBe('3px')
      expect(svg.style.height).toBe('40px')
      // what the caller did not set is still the icon's own
      expect(svg.style.strokeLinecap).toContain('--tosi-icon-stroke-linecap')
    })

    test('a filled icon keeps a stroke the caller gave', () => {
      defineIcons({
        filledProbe:
          '<svg class="filled" viewBox="0 0 24 24"><circle cx="12" cy="12" r="6"/></svg>',
      })
      const svg = icons.filledProbe({ style: { stroke: 'red' } }) as SVGElement
      expect(svg.style.stroke).toBe('red')
      expect(svg.style.fill.toLowerCase()).toBe('currentcolor')
    })

    test('no style: the defaults, as before', () => {
      const svg = icons.star() as SVGElement
      expect(svg.style.fill).toContain('--tosi-icon-fill')
      expect(svg.style.stroke).toContain('--tosi-icon-stroke')
      expect(svg.style.height).toContain('--tosi-icon-size')
    })

    test('a suffix still overrides the default', () => {
      const svg = icons.star_ff0000F() as SVGElement
      expect(svg.style.fill).toMatch(/ff0000|255, 0, 0/i)
    })
  })

  describe('style suffixes', () => {
    test('opacity suffix', () => {
      const icon = icons.lock50o()
      expect(icon).toBeDefined()
      expect(icon.style.opacity).toBe('0.5')
    })

    test('scale suffix', () => {
      const icon = icons.star75s()
      expect(icon).toBeDefined()
      expect(icon.style.transform).toContain('scale(0.75)')
    })

    test('rotation suffix', () => {
      const icon = icons.chevronRight90r()
      expect(icon).toBeDefined()
      const el = icon.querySelector('svg') || icon
      expect((el as SVGElement).style.transform).toContain('rotate(90deg)')
    })

    test('negative rotation suffix', () => {
      const icon = icons.chevronRight_90r()
      expect(icon).toBeDefined()
      const el = icon.querySelector('svg') || icon
      expect((el as SVGElement).style.transform).toContain('rotate(-90deg)')
    })

    test('flip horizontal suffix', () => {
      const icon = icons.sidebar0f()
      expect(icon).toBeDefined()
      const el = icon.querySelector('svg') || icon
      expect((el as SVGElement).style.transform).toContain('scaleX(-1)')
    })

    test('flip vertical suffix', () => {
      const icon = icons.sidebar1f()
      expect(icon).toBeDefined()
      const el = icon.querySelector('svg') || icon
      expect((el as SVGElement).style.transform).toContain('scaleY(-1)')
    })

    test('translate suffixes', () => {
      const icon = icons.plus20x_10y()
      expect(icon).toBeDefined()
      const style = icon.style.transform
      expect(style).toContain('translateX(20%)')
      expect(style).toContain('translateY(-10%)')
    })

    test('fill hex color suffix', () => {
      const icon = icons.star_FF0000F()
      expect(icon).toBeDefined()
      expect(icon.style.fill).toBe('#FF0000')
    })

    test('fill CSS variable suffix', () => {
      const icon = icons.star_brandColorF()
      expect(icon).toBeDefined()
      expect(icon.style.fill).toBe('var(--brand-color)')
    })

    test('stroke CSS variable suffix', () => {
      const icon = icons.lock_accentS()
      expect(icon).toBeDefined()
      expect(icon.style.stroke).toContain('var(--accent)')
    })

    test('CSS color math in fill suffix', () => {
      const icon = icons.star_brandColor40oF()
      expect(icon).toBeDefined()
      expect(icon.style.fill).toContain('brand-color')
    })

    test('stroke color suffix', () => {
      const icon = icons.lock_00fS()
      expect(icon).toBeDefined()
      // stroke is set via Object.assign after makeIcon sets the default
      expect(icon.style.cssText).toContain('#00f')
    })

    test('stroke width suffix', () => {
      const icon = icons.lock4W()
      expect(icon).toBeDefined()
      expect(icon.style.strokeWidth).toBe('4')
    })

    test('combined suffixes', () => {
      const icon = icons.plus50o75s20x20y()
      expect(icon).toBeDefined()
      const style = icon.style
      expect(style.opacity).toBe('0.5')
      expect(style.transform).toContain('scale(0.75)')
      expect(style.transform).toContain('translateX(20%)')
      expect(style.transform).toContain('translateY(20%)')
    })

    test('real icons with trailing digits are not treated as suffixes', () => {
      const edit2 = icons.edit2()
      expect(edit2).toBeInstanceOf(SVGElement)
      expect((edit2 as SVGElement).style.opacity).not.toBe('0.02')
    })

    test('digit-ending icon with _ separator suffix', () => {
      const icon = icons['edit2_50o']()
      expect(icon).toBeDefined()
      expect(icon.style.opacity).toBe('0.5')
    })

    test('digit-ending icon with _F suffix', () => {
      const icon = icons['volume2_FF0000F']()
      expect(icon).toBeDefined()
      expect(icon.style.fill).toBe('#FF0000')
    })

    test('digit-ending icon with _S CSS variable suffix', () => {
      const icon = icons['volume2_brandColorS']()
      expect(icon).toBeDefined()
      expect(icon.style.stroke).toContain('brand-color')
    })
  })

  describe('modifier overlays', () => {
    test('un prefix creates composite', () => {
      const icon = icons.unLock()
      expect(icon).toBeDefined()
      expect(icon.classList.contains('tosi-icon-composite')).toBe(true)
      const svgs = icon.querySelectorAll('svg')
      expect(svgs.length).toBe(2)
    })

    test('check prefix creates composite', () => {
      const icon = icons.checkFile()
      expect(icon).toBeDefined()
      expect(icon.classList.contains('tosi-icon-composite')).toBe(true)
    })

    test('cancel prefix creates composite', () => {
      const icon = icons.cancelUpload()
      expect(icon).toBeDefined()
      expect(icon.classList.contains('tosi-icon-composite')).toBe(true)
    })

    test('search prefix creates composite', () => {
      const icon = icons.searchUser()
      expect(icon).toBeDefined()
      expect(icon.classList.contains('tosi-icon-composite')).toBe(true)
    })

    test('prefix rule on digit-ending icon', () => {
      const icon = icons.unEdit2()
      expect(icon.classList.contains('tosi-icon-composite')).toBe(true)
      const svgs = icon.querySelectorAll('svg')
      expect(svgs.length).toBe(2)
    })

    test('check prefix on digit-ending icon', () => {
      const icon = icons.checkTrash2()
      expect(icon.classList.contains('tosi-icon-composite')).toBe(true)
    })

    test('prefix rule with suffix on digit-ending icon', () => {
      const icon = icons['checkVolume2_FF0000S']()
      expect(icon.classList.contains('tosi-icon-composite')).toBe(true)
    })

    test('a colon applies the rule explicitly, even over a registered name', () => {
      // `checkSquare` is a registered icon; `check:square` is the check rule over `square`.
      expect(
        icons.checkSquare().classList.contains('tosi-icon-composite')
      ).toBe(false)
      for (const name of ['check:square', 'check:Square']) {
        const icon = icons[name]()
        expect(icon.classList.contains('tosi-icon-composite')).toBe(true)
        expect(icon.querySelectorAll('svg').length).toBe(2)
      }
      expect(icons['un:lock']().querySelectorAll('svg').length).toBe(2)
      expect(icons['check:trash2']().querySelectorAll('svg').length).toBe(2)
    })

    test('explicit rule names stack and take suffixes', () => {
      expect(icons['un:lock$shield']().children.length).toBe(2)
      const spun = icons['spin90:loader40s']()
      expect(spun.classList.contains('tosi-icon-composite')).toBe(true)
      const scaled = spun.querySelector('tosi-icon-spin')!
        .parentElement as HTMLElement
      expect(scaled.style.transform).toContain('scale(0.4)')
    })

    test('rules chain: a rule may apply to another rule', () => {
      // The slash over (the check rule over square): three svgs, none a placeholder.
      for (const name of ['un:check:square', 'unCheckLock']) {
        const icon = icons[name]()
        expect(icon.classList.contains('tosi-icon-composite')).toBe(true)
        expect(icon.querySelectorAll('svg').length).toBe(3)
      }
    })

    test('chaining is bounded: a hostile name is cheap, and a prefix that matches nothing ends', () => {
      const warn = console.warn
      console.warn = () => {}
      try {
        const start = performance.now()
        icons['un'.repeat(2000) + 'Lock']()
        expect(performance.now() - start).toBeLessThan(250)
        iconRules.push({
          prefix: /^(?:testBig)?/,
          apply: (base) => `${base}50s`,
        })
        try {
          expect(() => icons.testNoSuchIcon()).not.toThrow()
          // The rule still applies where it shortens the name.
          expect(icons.testBigLock().style.transform).toContain('scale(0.5)')
        } finally {
          iconRules.pop()
        }
      } finally {
        console.warn = warn
      }
    })

    test('an explicit name must name a whole rule and a real icon', () => {
      const warn = console.warn
      const warnings: string[] = []
      console.warn = (msg: string) => warnings.push(msg)
      try {
        for (const name of ['ch:square', 'nope:lock', 'check:nope', 'check:']) {
          expect(icons[name]().classList.contains('tosi-icon-composite')).toBe(
            false
          )
        }
      } finally {
        console.warn = warn
      }
      expect(warnings.length).toBe(4)
    })

    test('composite has pointer-events none', () => {
      const icon = icons.unLock()
      expect(icon.style.pointerEvents).toBe('none')
    })

    test('composite has data-icon attribute', () => {
      const icon = icons.unLock()
      expect(icon.dataset.icon).toBeDefined()
    })
  })

  describe('icon stacking', () => {
    test('$ stacks overlay on base', () => {
      const icon = icons['lock$shield']()
      expect(icon.classList.contains('tosi-icon-composite')).toBe(true)
      const svgs = icon.querySelectorAll('svg')
      expect(svgs.length).toBe(2)
    })

    test('stacking with opacity suffix on overlay', () => {
      const icon = icons['lock50o$shield']()
      expect(icon.classList.contains('tosi-icon-composite')).toBe(true)
      const svgs = icon.querySelectorAll('svg')
      expect(svgs.length).toBe(2)
      // lock50o is the overlay (second child), shield is the base (first)
      expect(svgs[1].style.opacity).toBe('0.5')
    })

    test('triple stacking', () => {
      const icon = icons['star25o$lock50o$shield']()
      expect(icon.classList.contains('tosi-icon-composite')).toBe(true)
      // All three icons are flat siblings, not nested composites
      const svgs = icon.querySelectorAll('svg')
      expect(svgs.length).toBe(3)
    })

    test('triple stack z-order: first segment on top', () => {
      const icon = icons['star$lock$shield']()
      const children = Array.from(icon.children) as SVGElement[]
      // DOM order: shield (base, first), lock (middle), star (top, last)
      // Last child = highest z = the first segment in the name
      expect(children.length).toBe(3)
      // Base (shield) has no absolute positioning
      expect(children[0].style.position).not.toBe('absolute')
      // Middle and top have absolute positioning
      expect(children[1].style.position).toBe('absolute')
      expect(children[2].style.position).toBe('absolute')
    })

    test('stacking with digit-ending icon', () => {
      const icon = icons['lock$edit2_50o']()
      expect(icon.classList.contains('tosi-icon-composite')).toBe(true)
      const svgs = icon.querySelectorAll('svg')
      expect(svgs.length).toBe(2)
    })

    test('stacking with multiple suffixes', () => {
      const icon = icons['lock50s75o$shield']()
      expect(icon).toBeDefined()
      expect(icon.classList.contains('tosi-icon-composite')).toBe(true)
    })
  })

  describe('directional redirects', () => {
    const redirected = [
      'arrowDown',
      'arrowUp',
      'arrowLeft',
      'arrowDownCircle',
      'arrowUpCircle',
      'arrowLeftCircle',
      'chevronDown',
      'chevronUp',
      'chevronLeft',
      'chevronsDown',
      'chevronsUp',
      'chevronsLeft',
      'toggleLeft',
      'skipBack',
      'refreshCcw',
      'rotateCcw',
      'arrowDownRight',
      'arrowDownLeft',
      'arrowUpLeft',
      'cornerDownLeft',
      'cornerUpLeft',
      'cornerLeftDown',
      'cornerLeftUp',
    ]
    for (const name of redirected) {
      test(`${name} resolves to an icon (not square)`, () => {
        const el = icons[name]()
        // Should be a composite span with inner svg, not a bare square fallback
        const svg = el instanceof SVGElement ? el : el.querySelector('svg')
        expect(svg).toBeTruthy()
        // Verify it's not the square fallback
        expect(svg!.classList.contains('tosi-icon')).toBe(true)
      })
    }
  })

  describe('icon redirects', () => {
    test('redirect to existing icon', () => {
      defineIcons({ testRedirect: 'check' })
      const icon = icons.testRedirect()
      expect(icon).toBeInstanceOf(SVGElement)
    })

    test('redirect to composition', () => {
      defineIcons({ testRedirectCompose: 'unLock' })
      const icon = icons.testRedirectCompose()
      expect(icon.classList.contains('tosi-icon-composite')).toBe(true)
    })

    test('redirect to a stack resolves the stack (#224)', () => {
      // The docs' own "icon vocabulary" example, and virta's loading mark.
      defineIcons({
        testStackSvg: '<svg viewBox="0 0 48 48"><path d="M0 0h10v10z"/></svg>',
        testStackLogo: 'spin180Loader40s30x_30y$testStackSvg',
        testCloudSync: 'spin120Loader40s_30x$cloud',
      })
      for (const name of ['testStackLogo', 'testCloudSync']) {
        const icon = icons[name]()
        expect(icon.classList.contains('tosi-icon-composite')).toBe(true)
        expect(icon.querySelectorAll('svg').length).toBe(2)
      }
      expect(
        icons.testStackLogo().querySelector('svg')!.getAttribute('viewBox')
      ).toBe('0 0 48 48')
    })

    test('a named composite keeps its name in data-icon', () => {
      expect(icons.testCloudSync().dataset.icon).toBe('testCloudSync')
    })

    test('suffixes and rules apply to a named composite', () => {
      const faded = icons.testCloudSync50o()
      expect(faded.classList.contains('tosi-icon-composite')).toBe(true)
      expect(faded.style.opacity).toBe('0.5')
      for (const name of ['spin90TestCloudSync', 'unTestCloudSync']) {
        const ruled = icons[name]()
        expect(ruled.classList.contains('tosi-icon-composite')).toBe(true)
        expect(ruled.querySelectorAll('svg').length).toBeGreaterThan(1)
      }
    })

    test('a long chain that ends in a drawing is not a cycle', () => {
      const chain: Record<string, string> = { testHop0: 'check' }
      for (let i = 1; i <= 12; i++) chain[`testHop${i}`] = `testHop${i - 1}`
      defineIcons(chain)
      const icon = icons.testHop12()
      expect(icon.outerHTML).toBe(icons.check().outerHTML)
    })

    test('a redirect to a missing icon names both the target and the name asked for', () => {
      const warn = console.warn
      const warnings: string[] = []
      console.warn = (message: string) => warnings.push(message)
      try {
        defineIcons({
          testTypo: 'chevronDwon',
          testTypoStack: 'check$testTypo',
        })
        icons.testTypo()
        icons.testTypoStack()
        icons.notDefinedAnywhere()
      } finally {
        console.warn = warn
      }
      expect(warnings).toEqual([
        'icon chevronDwon does not exist (requested as testTypo)',
        'icon chevronDwon does not exist (requested as testTypoStack → testTypo)',
        'icon notDefinedAnywhere does not exist',
      ])
    })

    test('suffixes on a registered icon win over a rule (#3295)', () => {
      // `checkCircle` is registered; the check rule over `circle90r` is not what is meant.
      const turned = icons.checkCircle90r()
      expect(turned.classList.contains('tosi-icon-composite')).toBe(false)
      expect(turned.style.transform).toContain('rotate(90deg)')
      // A rule over an icon that is not registered under the whole name still applies.
      expect(
        icons.checkLock90r().classList.contains('tosi-icon-composite')
      ).toBe(true)
    })

    test('defining an icon a rule would also draw warns once; the definition wins', () => {
      const warn = console.warn
      const warnings: string[] = []
      console.warn = (message: string) => warnings.push(message)
      try {
        defineIcons({
          checkTestShadow: '<svg viewBox="0 0 24 24"><path d="M0 0h1"/></svg>',
          testShadow: '<svg viewBox="0 0 24 24"><path d="M0 0h2"/></svg>',
          testNoRule: 'check',
          // The explicit form reads as the rule whatever the case after the colon.
          'check:testShadow': 'lock',
        })
        icons.checkTestShadow()
        icons.checkTestShadow()
        icons.checkCircle()
        // Defining the same name again is not a new choice.
        defineIcons({
          checkTestShadow: '<svg viewBox="0 0 24 24"><path d="M0 0h1"/></svg>',
        })
        // Overriding built-ins a rule would also draw is deliberate.
        defineIcons({
          unlock: iconData.unlock,
          checkCircle: iconData.checkCircle,
        })
        // A lowercase run is a word, not a prefix plus an icon (icon packs).
        defineIcons({ unlink: 'link', checkbox: 'square', searchlight: 'sun' })
      } finally {
        console.warn = warn
      }
      expect(warnings).toEqual([
        "icon checkTestShadow is also a composition rule's name; your definition wins",
        "icon check:testShadow is also a composition rule's name; your definition wins",
      ])
      expect(icons.checkTestShadow().innerHTML).toContain('M0 0h1')
    })

    test('a redirect cycle ends, and says it is a cycle', () => {
      const warn = console.warn
      const warnings: string[] = []
      console.warn = (message: string) => warnings.push(message)
      try {
        defineIcons({ testPingA: 'testPingB', testPingB: 'testPingA' })
        expect(icons.testPingA()).toBeInstanceOf(SVGElement)
        // The cycling layer is the placeholder; the rest of the stack still draws.
        defineIcons({ testSelfLoop: 'testSelfLoop$check' })
        const loop = icons.testSelfLoop()
        expect(loop.classList.contains('tosi-icon-composite')).toBe(true)
      } finally {
        console.warn = warn
      }
      expect(warnings).toEqual([
        'icon testPingA redirects in a cycle',
        'icon testSelfLoop redirects in a cycle',
      ])
    })

    test('redirect with suffix', () => {
      defineIcons({ testRedirectSuffix: 'chevronRight90r' })
      const icon = icons.testRedirectSuffix()
      expect(icon).toBeDefined()
    })

    test('redirected icon with additional suffix', () => {
      // arrowUpLeft redirects to arrowUpRight270r
      const icon = icons.arrowUpLeft50o()
      expect(icon).toBeDefined()
      expect(icon.style.opacity).toBe('0.5')
    })

    test('multiple suffixes on digit-ending icon', () => {
      // Only first _ is separator, suffixes chain normally after
      const icon = icons['edit2_50o75s']()
      expect(icon).toBeDefined()
      expect(icon.style.opacity).toBe('0.5')
      expect(icon.style.transform).toContain('scale(0.75)')
    })

    test('rotation + opacity + fill on digit-ending icon', () => {
      const icon = icons['trash2_90r50o_FF0000F']()
      expect(icon).toBeDefined()
      expect(icon.style.opacity).toBe('0.5')
      expect(icon.style.transform).toContain('rotate(90deg)')
      expect(icon.style.fill).toBe('#FF0000')
    })

    test('prefix + multiple suffixes on digit-ending icon', () => {
      const icon = icons['unEdit2_50o_brandColorS']()
      expect(icon.classList.contains('tosi-icon-composite')).toBe(true)
    })

    test('prefix + flip + opacity', () => {
      const icon = icons.cancelLock0f50o()
      expect(icon.classList.contains('tosi-icon-composite')).toBe(true)
    })

    test('spin + scale + translate + stacking', () => {
      const icon = icons['spin360Star75s_20x$circle50o']()
      expect(icon.classList.contains('tosi-icon-composite')).toBe(true)
      const svgs = icon.querySelectorAll('svg')
      expect(svgs.length).toBe(2)
    })

    test('prefix + stacking + suffixes', () => {
      const icon = icons['unLock50o$shield_brandColorS']()
      expect(icon.classList.contains('tosi-icon-composite')).toBe(true)
    })

    test('redirected icon with multiple suffixes', () => {
      // chevronDown redirects to chevronRight90r
      const icon = icons.chevronDown50o_FF0000F()
      expect(icon).toBeDefined()
      expect(icon.style.opacity).toBe('0.5')
      expect(icon.style.fill).toBe('#FF0000')
    })

    test('redirected icon with negative suffix', () => {
      const icon = icons.arrowUpLeft_50o()
      expect(icon).toBeDefined()
      // _50o is negative opacity (-0.5)
      expect(icon.style.opacity).toBe('-0.5')
    })
  })

  describe('suffixes apply after composition', () => {
    test('suffixes on spin icon apply to inner icon', () => {
      const icon = icons.spin360Loader40s()
      expect(icon.classList.contains('tosi-icon-composite')).toBe(true)
      // The transform suffixes sit OUTSIDE the rotation, so the icon spins about its own
      // centre rather than orbiting its offset; the rest stay on the svg.
      const spin = icon.querySelector('tosi-icon-spin') as HTMLElement
      expect((spin.parentElement as HTMLElement).style.transform).toContain(
        'scale(0.4)'
      )
      expect(spin.style.transform).toBe('')
      expect((icon.querySelector('svg') as SVGElement).style.transform).toBe('')
    })

    test('suffixes on overlay in stacked icon', () => {
      const icon = icons['spin360Loader40s_20x$cloud']()
      expect(icon.classList.contains('tosi-icon-composite')).toBe(true)
      expect(icon.children.length).toBe(2)
    })
  })

  describe('spin rule', () => {
    test('spin prefix creates wrapped icon', () => {
      const icon = icons.spin360Loader()
      expect(icon.classList.contains('tosi-icon-composite')).toBe(true)
      expect(icon.querySelector('svg')).toBeTruthy()
    })

    test('negative spin creates wrapped icon', () => {
      const icon = icons.spin_180Star()
      expect(icon.classList.contains('tosi-icon-composite')).toBe(true)
      expect(icon.querySelector('svg')).toBeTruthy()
    })

    // Board #3508: WebKit animates an svg's transform on the main thread, so a loader froze
    // while the page worked; and el.animate() did not survive a clone.
    test('spins an HTML span with a CSS animation, never the svg', () => {
      const icon = icons.spin90Loader()
      const spin = icon.querySelector('tosi-icon-spin') as HTMLElement
      expect(spin.localName).toBe('tosi-icon-spin')
      const prop = (el: HTMLElement, name: string) =>
        el.style.getPropertyValue(`--tosi-icon-spin-${name}`)
      expect(prop(spin, 'duration')).toBe('4s')
      expect(prop(spin, 'direction')).toBe('normal')
      const svg = icon.querySelector('svg') as SVGElement
      expect(svg.parentElement).toBe(spin)
      expect(svg.getAnimations().length).toBe(0)
      expect(
        prop(
          icons.spin_180Star().querySelector<HTMLElement>('tosi-icon-spin')!,
          'direction'
        )
      ).toBe('reverse')
    })

    test('adds no text: a button holding a spinner reads as its caption', () => {
      const button = document.createElement('button')
      button.append(icons.spin90Loader(), 'Loading')
      expect(button.textContent).toBe('Loading')
    })

    test('styles the root it lands in, a shadow root included, once', () => {
      const host = document.createElement('div')
      document.body.append(host)
      const root = host.attachShadow({ mode: 'open' })
      root.append(icons.spin90Loader(), icons.spin_180Star())
      // Adopted where constructable sheets work (every engine the e2e lane runs); happy-dom
      // takes the fallback, a <style> in the root. Either way exactly once, and never in the icon.
      const css = [
        ...root.adoptedStyleSheets.map((sheet) =>
          [...sheet.cssRules].map((r) => r.cssText).join('\n')
        ),
        ...[...root.querySelectorAll('style')].map((el) => el.textContent),
      ]
      expect(css.length).toBe(1)
      expect(css[0]).toContain('tosi-icon-spin')
      expect(css[0]).toContain('prefers-reduced-motion')
      expect(root.querySelector('tosi-icon-spin style')).toBeNull()
      host.remove()
    })
  })

  describe('resolveIcon', () => {
    test('resolves a plain icon', () => {
      const icon = resolveIcon('check', [])
      expect(icon).toBeInstanceOf(SVGElement)
    })

    test('resolves a redirect', () => {
      const icon = resolveIcon('chevronDown', [])
      expect(icon).toBeDefined()
      expect(icon.querySelector('svg') || icon).toBeTruthy()
    })

    test('resolves a composition', () => {
      const icon = resolveIcon('unLock', [])
      expect(icon.classList.contains('tosi-icon-composite')).toBe(true)
    })

    test('resolves suffixes', () => {
      const icon = resolveIcon('lock50o', [])
      expect((icon as SVGElement).style.opacity).toBe('0.5')
    })

    test('resolves stacking', () => {
      const icon = resolveIcon('lock$shield', [])
      expect(icon.classList.contains('tosi-icon-composite')).toBe(true)
    })

    test('strips trailing underscore', () => {
      const icon = resolveIcon('check_', [])
      expect(icon).toBeInstanceOf(SVGElement)
    })
  })

  describe('wrapIcon', () => {
    test('creates a composite span', () => {
      const svg = resolveIcon('check', [])
      const wrapper = wrapIcon('test', [], svg)
      expect(wrapper.tagName).toBe('SPAN')
      expect(wrapper.classList.contains('tosi-icon-composite')).toBe(true)
    })

    test('sets data-icon attribute', () => {
      const svg = resolveIcon('check', [])
      const wrapper = wrapIcon('myIcon', [], svg)
      expect(wrapper.dataset.icon).toBe('myIcon')
    })

    test('sets pointer-events none', () => {
      const svg = resolveIcon('check', [])
      const wrapper = wrapIcon('test', [], svg)
      expect(wrapper.style.pointerEvents).toBe('none')
    })

    test('accepts multiple children', () => {
      const svg1 = resolveIcon('check', [])
      const svg2 = resolveIcon('x', [])
      const wrapper = wrapIcon('test', [], svg1, svg2)
      expect(wrapper.children.length).toBe(2)
    })

    test('merges style from parts', () => {
      const svg = resolveIcon('check', [])
      const wrapper = wrapIcon('test', [{ style: { opacity: '0.5' } }], svg)
      expect(wrapper.style.opacity).toBe('0.5')
      // Original styles preserved
      expect(wrapper.style.pointerEvents).toBe('none')
    })

    test('takes the attributes an icon of one drawing takes', () => {
      // It took the style, the class and the name, and dropped the rest (#4365).
      for (const name of ['check', 'check$square', 'spin90Loader']) {
        const icon = icons[name](
          { id: 'mine', part: 'mark', dataTip: 'hello' },
          { class: 'a b', style: { opacity: 0.5, _custom: 'x' } }
        ) as HTMLElement
        expect(icon.id).toBe('mine')
        expect(icon.getAttribute('part')).toBe('mark')
        expect(icon.getAttribute('data-tip')).toBe('hello')
        expect(icon.classList.contains('b')).toBe(true)
        expect(icon.style.opacity).toBe('0.5')
        expect(icon.style.getPropertyValue('--custom')).toBe('x')
      }
      const composite = icons.check$square({ class: 'a' }) as HTMLElement
      expect(composite.classList.contains('tosi-icon-composite')).toBe(true)
      expect(composite.style.position).toBe('relative')
      expect(composite.dataset.icon).toBe('check$square')
    })
  })

  describe('icon count', () => {
    test('has a large number of icons (300+)', () => {
      // The library has 300+ icons - test that the proxy has many keys
      // We can't easily enumerate a proxy, but we can test known icons exist
      const knownIcons = [
        'activity',
        'airplay',
        'alertCircle',
        'alertTriangle',
        'archive',
        'award',
        'bell',
        'bookmark',
        'calendar',
        'camera',
        'check',
        'chevronDown',
        'clipboard',
        'clock',
        'cloud',
        'code',
        'coffee',
        'copy',
        'creditCard',
        'database',
        'download',
        'edit',
        'eye',
        'file',
        'filter',
        'flag',
        'folder',
        'gift',
        'globe',
        'grid',
        'heart',
        'home',
        'image',
        'inbox',
        'info',
        'key',
        'layers',
        'layout',
        'link',
        'list',
        'lock',
        'mail',
        'map',
        'menu',
        'messageCircle',
        'minus',
        'monitor',
        'moon',
        'music',
        'package',
        'paperclip',
        'phone',
        'play',
        'plus',
        'power',
        'printer',
        'radio',
        'save',
        'search',
        'send',
        'settings',
        'share',
        'shield',
        'shoppingCart',
        'star',
        'sun',
        'tag',
        'target',
        'terminal',
        'thumbsUp',
        'trash',
        'upload',
        'user',
        'video',
        'volume',
        'wifi',
        'x',
        'zap',
      ]
      // The placeholder is an SVGElement too, so ask whether each NAME exists.
      expect(knownIcons.filter((name) => !(name in icons))).toEqual([])
      for (const name of knownIcons) {
        expect(icons[name]()).toBeInstanceOf(SVGElement)
      }
    })
  })

  // Feather draws play centred by its box, so its weight (the centroid, a third of the
  // way in from the flat side) sits 2.3/24 left and it reads off-centre in a round
  // button (#4676). Ours is moved right until the centroid is a third of a unit left of
  // centre, which is where Material's play_arrow puts it.
  test('play is centred by eye, not by its box', () => {
    const points = String(iconData.play)
      .match(/points="([^"]+)"/)![1]
      .split(/\s+/)
      .map(Number)
    const xs = points.filter((_, i) => i % 2 === 0).slice(0, 3)
    const centroid = (xs[0] + xs[1] + xs[2]) / 3
    const boxCentre = (Math.min(...xs) + Math.max(...xs)) / 2
    expect(centroid).toBeGreaterThan(11)
    expect(centroid).toBeLessThan(12)
    expect(boxCentre).toBeGreaterThan(12)
  })
})
