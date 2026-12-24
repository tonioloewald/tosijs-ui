import {
  test,
  expect,
  describe,
  beforeEach,
  afterEach,
  afterAll,
} from 'bun:test'
import { TosiDialog, tosiDialog } from './dialog.js'
import {
  initLocalization,
  setLocale,
  setMissingLocalizationHandler,
  warnMissingLocalization,
} from './localize-core.js'

describe('TosiDialog', () => {
  let container: HTMLElement

  beforeEach(() => {
    container = document.createElement('div')
    document.body.appendChild(container)
  })

  afterEach(() => {
    container.remove()
    // Clean up any dialogs
    document.querySelectorAll('tosi-dialog').forEach((el) => el.remove())
  })

  describe('initialization', () => {
    test('creates a custom element', () => {
      const dialog = tosiDialog()
      container.appendChild(dialog)
      expect(dialog).toBeInstanceOf(TosiDialog)
      expect(dialog.tagName.toLowerCase()).toBe('tosi-dialog')
    })

    test('contains a native dialog element', () => {
      const dialog = tosiDialog()
      container.appendChild(dialog)
      const nativeDialog = dialog.querySelector('dialog')
      expect(nativeDialog).not.toBeNull()
    })

    test('has header, content, and footer slots', () => {
      const dialog = tosiDialog()
      container.appendChild(dialog)
      const headerSlot = dialog.querySelector('tosi-slot[name="header"]')
      const footerSlot = dialog.querySelector('tosi-slot[name="footer"]')
      const contentSlot = dialog.querySelector('tosi-slot:not([name])')
      expect(headerSlot).not.toBeNull()
      expect(footerSlot).not.toBeNull()
      expect(contentSlot).not.toBeNull()
    })

    test('has OK button', () => {
      const dialog = tosiDialog()
      container.appendChild(dialog)
      const okButton = dialog.querySelector('button[part="ok"]')
      expect(okButton).not.toBeNull()
      expect(okButton?.textContent).toBe('OK')
    })

    test('removeOnClose defaults to false', () => {
      const dialog = tosiDialog()
      container.appendChild(dialog)
      expect(dialog.removeOnClose).toBe(false)
    })

    test('closeOnBackgroundClick defaults to false', () => {
      const dialog = tosiDialog()
      container.appendChild(dialog)
      expect(dialog.closeOnBackgroundClick).toBe(false)
    })
  })

  describe('properties', () => {
    test('accepts removeOnClose property', () => {
      const dialog = tosiDialog({ removeOnClose: true })
      container.appendChild(dialog)
      expect(dialog.removeOnClose).toBe(true)
    })

    test('accepts closeOnBackgroundClick property', () => {
      const dialog = tosiDialog({ closeOnBackgroundClick: true })
      container.appendChild(dialog)
      expect(dialog.closeOnBackgroundClick).toBe(true)
    })
  })

  describe('slotted content', () => {
    test('accepts header slot content', () => {
      const header = document.createElement('h3')
      header.slot = 'header'
      header.textContent = 'Test Header'
      const dialog = tosiDialog({}, header)
      container.appendChild(dialog)
      const slottedHeader = dialog.querySelector('h3[slot="header"]')
      expect(slottedHeader?.textContent).toBe('Test Header')
    })

    test('accepts footer slot content', () => {
      const footer = document.createElement('button')
      footer.slot = 'footer'
      footer.textContent = 'Cancel'
      const dialog = tosiDialog({}, footer)
      container.appendChild(dialog)
      const slottedFooter = dialog.querySelector('button[slot="footer"]')
      expect(slottedFooter?.textContent).toBe('Cancel')
    })

    test('accepts main content', () => {
      const content = document.createElement('p')
      content.textContent = 'Dialog body content'
      const dialog = tosiDialog({}, content)
      container.appendChild(dialog)
      const slottedContent = dialog.querySelector('p')
      expect(slottedContent?.textContent).toBe('Dialog body content')
    })
  })

  describe('close method', () => {
    test('calls dialogWillClose callback', () => {
      let closedWith: string | undefined
      const dialog = tosiDialog({
        dialogWillClose(reason?: string) {
          closedWith = reason
        },
      })
      container.appendChild(dialog)
      dialog.close('test-reason')
      expect(closedWith).toBe('test-reason')
    })

    test('uses "cancel" as default reason', () => {
      let closedWith: string | undefined
      const dialog = tosiDialog({
        dialogWillClose(reason?: string) {
          closedWith = reason
        },
      })
      container.appendChild(dialog)
      dialog.close()
      expect(closedWith).toBe('cancel')
    })
  })

  describe('every route to closed settles exactly once (#183)', () => {
    test('a native close event (form method=dialog, forced Escape) settles and removes', () => {
      const reasons: string[] = []
      const dialog = tosiDialog({
        removeOnClose: true,
        dialogWillClose(reason?: string) {
          reasons.push(reason!)
        },
      })
      container.appendChild(dialog)
      const native = dialog.querySelector('dialog')!
      native.returnValue = 'confirm'
      native.dispatchEvent(new Event('close'))
      expect(reasons).toEqual(['confirm'])
      expect(dialog.isConnected).toBe(false)
    })

    test('close() then the native close event it causes: side effects run once', () => {
      const reasons: string[] = []
      const dialog = tosiDialog({
        dialogWillClose(reason?: string) {
          reasons.push(reason!)
        },
      })
      container.appendChild(dialog)
      dialog.close('confirm')
      dialog.querySelector('dialog')!.dispatchEvent(new Event('close'))
      dialog.close('cancel')
      expect(reasons).toEqual(['confirm'])
    })

    test('dialogWillClose returning false vetoes close()', () => {
      const dialog = tosiDialog({
        removeOnClose: true,
        dialogWillClose: () => false,
      })
      container.appendChild(dialog)
      expect(dialog.close()).toBe(false)
      expect(dialog.isConnected).toBe(true)
    })

    test('an async veto is honoured, and an async yes closes', async () => {
      let allow = false
      const dialog = tosiDialog({
        removeOnClose: true,
        dialogWillClose: async () => allow,
      })
      container.appendChild(dialog)
      expect(await dialog.close()).toBe(false)
      expect(dialog.isConnected).toBe(true)
      allow = true
      expect(await dialog.close()).toBe(true)
      expect(dialog.isConnected).toBe(false)
    })

    test('the default dialogWillClose does not log', () => {
      const original = console.log
      const logged: unknown[] = []
      console.log = (...args: unknown[]) => logged.push(args)
      try {
        const dialog = tosiDialog()
        container.appendChild(dialog)
        dialog.close()
      } finally {
        console.log = original
      }
      expect(logged).toEqual([])
    })
  })

  describe('ok method', () => {
    test('closes with "confirm" reason', () => {
      let closedWith: string | undefined
      const dialog = tosiDialog({
        dialogWillClose(reason?: string) {
          closedWith = reason
        },
      })
      container.appendChild(dialog)
      dialog.ok()
      expect(closedWith).toBe('confirm')
    })
  })

  describe('static methods', () => {
    // Note: These tests are limited because happy-dom doesn't fully support
    // dialog.showModal(). We test that the methods exist and create dialogs.

    test('alert method exists', () => {
      expect(typeof TosiDialog.alert).toBe('function')
    })

    test('confirm method exists', () => {
      expect(typeof TosiDialog.confirm).toBe('function')
    })

    test('prompt method exists', () => {
      expect(typeof TosiDialog.prompt).toBe('function')
    })
  })

  // #5328: name the buttons, and say the defaults in the app's language.
  describe('helper options', () => {
    const open = () => document.querySelector('tosi-dialog') as TosiDialog
    const cancelOf = (dialog: TosiDialog) =>
      dialog.querySelector('button[slot="footer"]') as HTMLButtonElement
    const words = (dialog: TosiDialog) => ({
      title: dialog.querySelector('h3')!.textContent,
      ok: dialog.parts.ok.textContent,
      cancel: cancelOf(dialog)?.textContent,
    })

    beforeEach(() => {
      setMissingLocalizationHandler(null)
      initLocalization(
        'en-US\tfr\nEnglish\tFrench\nEnglish\tFrançais\n🇺🇸\t🇫🇷\n' +
          'OK\tValider\nCancel\tAnnuler\nConfirm\tConfirmer\nAlert\tAlerte\n' +
          'Prompt\tSaisie\nDelete request\tSupprimer la demande\nGone?\tParti ?'
      )
      setLocale('en-US')
    })

    afterAll(() => {
      initLocalization('en-US\nEnglish\nEnglish\n🇺🇸')
      setLocale('en-US')
      setMissingLocalizationHandler(warnMissingLocalization)
    })

    test('confirm names its buttons, and danger makes Cancel the first focus', async () => {
      const pending = TosiDialog.confirm('Gone?', {
        title: 'Delete this request?',
        ok: 'Delete request',
        cancel: 'Keep it',
        danger: true,
      })
      const dialog = open()
      expect(words(dialog)).toEqual({
        title: 'Delete this request?',
        ok: 'Delete request',
        cancel: 'Keep it',
      })
      expect(dialog.parts.ok.classList.contains('danger')).toBe(true)
      dialog.initialFocus()
      expect(document.activeElement).toBe(cancelOf(dialog))
      dialog.ok()
      expect(await pending).toBe(true)
    })

    test('without danger the OK button looks ordinary and takes the focus', async () => {
      const pending = TosiDialog.confirm('Sure?')
      const dialog = open()
      expect(dialog.parts.ok.classList.contains('danger')).toBe(false)
      dialog.initialFocus()
      expect(document.activeElement).toBe(dialog.parts.ok)
      dialog.close()
      expect(await pending).toBe(false)
    })

    test('a string is still the title', async () => {
      const pending = TosiDialog.confirm('Sure?', 'Old style')
      expect(words(open()).title).toBe('Old style')
      open().close()
      await pending
    })

    test('the defaults are in the app language; what you pass is shown as given', async () => {
      setLocale('fr')
      const pending = TosiDialog.confirm('Gone?', { ok: 'Delete request' })
      const dialog = open()
      expect(words(dialog)).toEqual({
        title: 'Confirmer',
        ok: 'Delete request',
        cancel: 'Annuler',
      })
      expect(dialog.querySelector('p')!.textContent).toBe('Gone?')
      dialog.close()
      await pending

      const alerted = TosiDialog.alert('Hi')
      expect(words(open())).toMatchObject({ title: 'Alerte', ok: 'Valider' })
      open().close()
      await alerted
    })

    test('localized: true translates the message, title and captions', async () => {
      setLocale('fr')
      const pending = TosiDialog.confirm('Gone?', {
        ok: 'Delete request',
        localized: true,
      })
      const dialog = open()
      expect(words(dialog).ok).toBe('Supprimer la demande')
      expect(dialog.querySelector('p')!.textContent).toBe('Parti ?')
      dialog.close()
      await pending
    })

    test('prompt takes its value from options, or the older third argument', async () => {
      const fromOptions = TosiDialog.prompt('Name?', { value: 'Ada' })
      expect(open().querySelector('input')!.value).toBe('Ada')
      expect(words(open()).title).toBe('Prompt')
      open().ok()
      expect(await fromOptions).toBe('Ada')

      const older = TosiDialog.prompt('Name?', 'Who', 'Grace')
      expect(words(open()).title).toBe('Who')
      expect(open().querySelector('input')!.value).toBe('Grace')
      open().ok()
      expect(await older).toBe('Grace')
    })

    test("a dialog's own OK follows the language each time it opens, unless relabelled", () => {
      const plain = tosiDialog()
      const relabelled = tosiDialog()
      container.append(plain, relabelled)
      relabelled.parts.ok.textContent = 'Save'
      setLocale('fr')
      plain.showModal()
      relabelled.showModal()
      expect(plain.parts.ok.textContent).toBe('Valider')
      expect(relabelled.parts.ok.textContent).toBe('Save')
      plain.close()
      setLocale('en-US')
      plain.showModal()
      expect(plain.parts.ok.textContent).toBe('OK')
      plain.close()
      relabelled.close()
    })
  })

  // A router that sweeps the page took an open dialog with it, and its caller waited for ever.
  describe('taken out of the page while open (#260)', () => {
    const swept = async (pending: Promise<unknown>) => {
      const dialog = [...document.querySelectorAll('tosi-dialog')].pop()!
      dialog.remove()
      return Promise.race([
        pending,
        new Promise((resolve) =>
          setTimeout(() => resolve('still waiting'), 50)
        ),
      ])
    }

    test('confirm, prompt and alert settle as if cancelled', async () => {
      expect(await swept(TosiDialog.confirm('Leave?'))).toBe(false)
      expect(await swept(TosiDialog.prompt('Name?'))).toBe(null)
      expect(await swept(TosiDialog.alert('Done'))).toBe(undefined)
    })

    test('showModal resolves cancel and tells dialogWillClose once', async () => {
      const reasons: string[] = []
      const dialog = tosiDialog({
        dialogWillClose: (reason: string) => void reasons.push(reason),
      })
      container.append(dialog)
      expect(await swept(dialog.showModal())).toBe('cancel')
      expect(reasons).toEqual(['cancel'])
    })

    test('an answer still wins, and a dialog that is only moved stays open', async () => {
      const answered = TosiDialog.confirm('Leave?')
      ;([...document.querySelectorAll('tosi-dialog')].pop() as any).ok()
      expect(await answered).toBe(true)

      const reasons: string[] = []
      const dialog = tosiDialog({
        dialogWillClose: (reason: string) => void reasons.push(reason),
      })
      container.append(dialog)
      const pending = dialog.showModal()
      document.body.append(dialog)
      await new Promise((resolve) => setTimeout(resolve, 20))
      expect(reasons).toEqual([])
      dialog.close()
      expect(await pending).toBe('cancel')
      dialog.remove()
    })
  })
})
