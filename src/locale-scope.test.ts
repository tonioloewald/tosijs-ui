import {
  test,
  expect,
  describe,
  beforeEach,
  afterEach,
  afterAll,
} from 'bun:test'
import {
  i18n,
  initLocalization,
  localeOf,
  localize,
  localizeOptional,
  localizePhrase,
  setLocale,
  setMissingLocalizationHandler,
  tosiLocalized,
  warnMissingLocalization,
  TosiLocalized,
  type MissingLocalization,
} from './localize.js'
import { scopedLocale } from './locale-scope.js'
import { popFloat } from './pop-float.js'
import { popMenu, removeLastMenu } from './menu.js'
import { valueRenderer } from './value-renderer.js'
import { TosiDialog } from './dialog.js'
import { tosiSchemaForm } from './schema-form.js'
import {
  getSchemaValidator,
  setSchemaValidator,
} from './schema-form/validator.js'

/*
Two languages on one screen (#5299, #5323): a seller's UI in one, the payer's bill in another.
`localize(ref, values, { locale })` for code, and a `lang` attribute below <html> for a part of
the page.
*/

const table = [
  'en-US\tfr\tde',
  'English\tFrench\tGerman',
  'English\tFrançais\tDeutsch',
  '🇺🇸\t🇫🇷\t🇩🇪',
  'Cancel\tAnnuler\tAbbrechen',
  'OK\tValider\tOK',
  'Confirm\tConfirmer\tBestätigen',
  'Total\tTotal\tSumme',
  'Add {item}\tAjouter {item}\t{item} hinzufügen',
  'Sort Ascending\tTri croissant\tAufsteigend sortieren',
  'Empty\tVide\t',
].join('\n')

// The MutationObserver that hears `lang` changes reports after the current task.
const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

const div = (attrs: Record<string, string> = {}, ...children: Node[]) => {
  const el = document.createElement('div')
  for (const [name, value] of Object.entries(attrs))
    el.setAttribute(name, value)
  el.append(...children)
  return el
}

beforeEach(() => {
  setMissingLocalizationHandler(null)
  initLocalization(table)
  setLocale('en-US')
})

// The schema form test registers a stub validator; put back whatever was there, once the form
// has left the page and can't rebuild against the gap.
const previousValidator = getSchemaValidator()

afterEach(() => {
  removeLastMenu(0)
  document.body.replaceChildren()
  document.documentElement.removeAttribute('lang')
  setSchemaValidator(previousValidator)
})

// Other files share this process: give them back no table and the default warning.
afterAll(() => {
  initLocalization('en-US\nEnglish\nEnglish\n🇺🇸')
  setLocale('en-US')
  setMissingLocalizationHandler(warnMissingLocalization)
})

describe('localize into a named language (#5299)', () => {
  test('translates into the language asked for, and leaves the current one alone', () => {
    expect(localize('Cancel', null, { locale: 'fr' })).toBe('Annuler')
    expect(localize('Cancel')).toBe('Cancel')
    expect(i18n.locale.value).toBe('en-US')
  })

  test('best-matches as setLocale does; a language the table lacks gets the reference', () => {
    expect(localize('Cancel', null, { locale: 'fr-CA' })).toBe('Annuler')
    expect(localize('Cancel', null, { locale: 'DE' })).toBe('Abbrechen')
    expect(localize('Cancel', null, { locale: 'uk' })).toBe('Cancel')
  })

  test('values, a trailing …, phrases and optional strings take it too', () => {
    expect(localize('Add {item}', { item: 'Tag' }, { locale: 'de' })).toBe(
      'Tag hinzufügen'
    )
    expect(localize('Cancel…', null, { locale: 'fr' })).toBe('Annuler…')
    expect(
      localizePhrase('Sort Ascending', ['Sort', 'Ascending'], { locale: 'fr' })
    ).toBe('Tri croissant')
    expect(localizeOptional('Total', null, { locale: 'de' })).toBe('Summe')
  })

  test('a miss is reported in the language asked for', () => {
    const heard: MissingLocalization[] = []
    setMissingLocalizationHandler((missing) => heard.push(missing))
    expect(localize('Empty', null, { locale: 'de' })).toBe('Empty')
    expect(heard).toEqual([
      { ref: 'Empty', locale: 'de', reason: 'no-translation' },
    ])
  })
})

describe('lang scopes a language to part of the page (#5323)', () => {
  test('the nearest lang below <html> decides; <html lang> does not, and lang="" hands back', () => {
    document.documentElement.setAttribute('lang', 'de')
    const inside = document.createElement('span')
    const handedBack = document.createElement('span')
    const outside = document.createElement('span')
    document.body.append(
      div({ lang: 'fr' }, inside, div({ lang: '' }, handedBack)),
      outside
    )
    expect(scopedLocale(inside)).toBe('fr')
    expect(localeOf(inside)).toBe('fr')
    expect(scopedLocale(handedBack)).toBeUndefined()
    expect(scopedLocale(outside)).toBeUndefined()
    expect(localeOf(outside)).toBe('en-US')
    expect(scopedLocale(inside.appendChild(document.createTextNode('x')))).toBe(
      'fr'
    )
  })

  test('it looks through shadow roots to their hosts', () => {
    const host = document.createElement('div')
    const shadow = host.attachShadow({ mode: 'open' })
    const inner = document.createElement('span')
    shadow.append(inner)
    document.body.append(div({ lang: 'de' }, host))
    expect(scopedLocale(inner)).toBe('de')
  })

  test('<tosi-localized> and data-tosi-localized inside it follow it', async () => {
    const inside = tosiLocalized('Cancel')
    const button = document.createElement('button')
    button.setAttribute('data-tosi-localized', '{"title":"Cancel"}')
    const outside = tosiLocalized('Cancel')
    document.body.append(div({ lang: 'fr' }, inside, button), outside)
    await settle()
    expect(inside.textContent).toBe('Annuler')
    expect(button.getAttribute('title')).toBe('Annuler')
    expect(outside.textContent).toBe('Cancel')
  })

  test('changing lang re-localizes that part of the page and nothing else', async () => {
    const inside = tosiLocalized('Cancel')
    const button = document.createElement('button')
    button.setAttribute('data-tosi-localized', '{"title":"Cancel"}')
    const outside = tosiLocalized('Cancel') as TosiLocalized
    const payer = div({ lang: 'fr' }, inside, button)
    document.body.append(payer, outside)
    await settle()
    let outsideRedrawn = 0
    const redraw = outside.localeChanged.bind(outside)
    outside.localeChanged = () => {
      outsideRedrawn++
      redraw()
    }

    payer.setAttribute('lang', 'de')
    await settle()
    expect(inside.textContent).toBe('Abbrechen')
    expect(button.getAttribute('title')).toBe('Abbrechen')
    expect(outsideRedrawn).toBe(0)

    // ...and the app's language moves the rest, not the payer's part.
    setLocale('fr')
    await settle()
    expect(outside.textContent).toBe('Annuler')
    expect(inside.textContent).toBe('Abbrechen')
  })

  test('a <tosi-localized> moved into it follows it', async () => {
    const moved = tosiLocalized('Cancel')
    document.body.append(moved)
    await settle() // rendered once, in the app's language
    expect(moved.textContent).toBe('Cancel')
    const payer = div({ lang: 'fr' })
    document.body.append(payer)
    payer.append(moved)
    await settle()
    expect(moved.textContent).toBe('Annuler')
  })

  test('a float popped from inside it keeps its language', async () => {
    const target = document.createElement('button')
    document.body.append(div({ lang: 'de' }, target))
    const float = popFloat({ content: [tosiLocalized('Cancel')], target })
    expect(float.lang).toBe('de')
    await settle()
    expect(float.textContent).toBe('Abbrechen')
    const plain = document.createElement('button')
    document.body.append(plain)
    expect(popFloat({ content: [], target: plain }).hasAttribute('lang')).toBe(
      false
    )
  })

  test('a localized menu popped from inside it is in its language', () => {
    const target = document.createElement('button')
    document.body.append(div({ lang: 'fr' }, target))
    popMenu({
      target,
      localized: true,
      menuItems: [{ caption: 'Cancel', action() {} }],
    })
    const menu = document.querySelector('tosi-float:last-of-type')!
    expect(menu.textContent).toContain('Annuler')
  })

  test('numbers inside it are in its format', () => {
    const number = valueRenderer('number')
    const inside = document.createElement('span')
    const outside = document.createElement('span')
    document.body.append(div({ lang: 'de' }, inside), outside)
    number.toDOM(inside, 1234.5)
    number.toDOM(outside, 1234.5)
    expect(inside.textContent).toBe(new Intl.NumberFormat('de').format(1234.5))
    expect(outside.textContent).toBe(
      new Intl.NumberFormat('en-US').format(1234.5)
    )
    expect(number.format(1234.5, 'fr')).toBe(
      new Intl.NumberFormat('fr').format(1234.5)
    )
  })

  test('a dialog can be shown in another language', async () => {
    const pending = TosiDialog.confirm('?', { lang: 'fr' })
    const dialog = document.querySelector('tosi-dialog') as TosiDialog
    expect(dialog.lang).toBe('fr')
    expect(dialog.querySelector('h3')!.textContent).toBe('Confirmer')
    expect(dialog.parts.ok.textContent).toBe('Valider')
    expect(dialog.querySelector('button[slot="footer"]')!.textContent).toBe(
      'Annuler'
    )
    dialog.close()
    expect(await pending).toBe(false)
  })

  test('a schema form inside it rebuilds in a new language', async () => {
    setSchemaValidator({
      validate: () => ({ valid: true, errors: [] }),
    } as any)
    const form = tosiSchemaForm({
      schema: {
        type: 'object',
        properties: {
          tags: { type: 'array', title: 'Tag', items: { type: 'string' } },
        },
      },
      value: { tags: [] },
    } as any) as any
    const payer = div({ lang: 'fr' }, form)
    document.body.append(payer)
    form.render()
    expect(form.textContent).toContain('Ajouter')
    payer.setAttribute('lang', 'de')
    await settle()
    expect(form.textContent).toContain('hinzufügen')
  })
})
