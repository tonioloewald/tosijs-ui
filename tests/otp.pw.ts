import { test, expect, type Page } from './fixtures'

/*
<tosi-otp> (#4831): typing, deleting at each position, pasting, filling and forms, through
real key presses. On a bare page that loads only the iife.
*/
const setUp = async (page: Page, baseURL?: string, props = '{}') => {
  await page.goto(`${baseURL}/robots.txt`)
  await page.setContent('<!doctype html><body></body>')
  await page.addScriptTag({ url: `${baseURL}/iife.js` })
  await page.evaluate(async (props) => {
    const { tosiOtp } = (window as any).xinjsui
    const w = window as any
    w.completed = []
    w.inputs = 0
    const form = document.createElement('form')
    const otp = tosiOtp({ name: 'code', ...JSON.parse(props) })
    otp.addEventListener('complete', (event: CustomEvent) =>
      w.completed.push(event.detail.value)
    )
    otp.addEventListener('input', () => w.inputs++)
    const other = document.createElement('button')
    other.id = 'other'
    other.type = 'button'
    other.textContent = 'elsewhere'
    form.append(otp, other)
    document.body.append(form)
    await otp.whenHydrated
  }, props)
}

const value = (page: Page) =>
  page.evaluate(() => (document.querySelector('tosi-otp') as any).value)
const completed = (page: Page) => page.evaluate(() => (window as any).completed)
const field = (page: Page) => page.locator('tosi-otp input')
const boxText = (page: Page) =>
  page.evaluate(() =>
    [
      ...document
        .querySelector('tosi-otp')!
        .shadowRoot!.querySelectorAll('.box'),
    ]
      .map((box) => box.textContent || '_')
      .join('')
  )
const clickBox = async (page: Page, index: number) => {
  const box = (await page.locator('tosi-otp .box').nth(index).boundingBox())!
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
}
// Put by the test, not by Home and the arrows: Home is not line start in Firefox or Safari on
// a Mac, and the platform's keys are the browser's, not the component's.
const caretAt = (page: Page, at: number) =>
  field(page).evaluate(
    (input: HTMLInputElement, at) => input.setSelectionRange(at, at),
    at
  )
const retype = async (page: Page, code: string) => {
  await field(page).focus()
  await page.keyboard.press('ControlOrMeta+A')
  await page.keyboard.type(code)
}
// What a paste, autofill or drop hands the field.
const insertFrom = (page: Page, inputType: string, data: string) =>
  field(page).evaluate(
    (input, [inputType, data]) =>
      input.dispatchEvent(
        new InputEvent('beforeinput', {
          inputType,
          data,
          bubbles: true,
          cancelable: true,
        })
      ),
    [inputType, data]
  )

test('typing fills the boxes and completes once', async ({ page, baseURL }) => {
  await setUp(page, baseURL)
  await field(page).click()
  await page.keyboard.type('12345')
  expect(await completed(page)).toEqual([])
  await page.keyboard.type('6')
  expect(await value(page)).toBe('123456')
  expect(await boxText(page)).toBe('123456')
  expect(await completed(page)).toEqual(['123456'])
  // A key past the end changes nothing and completes nothing again.
  await page.keyboard.type('7')
  expect(await value(page)).toBe('123456')
  expect(await completed(page)).toEqual(['123456'])
  // Letters are not digits.
  await page.keyboard.press('Backspace')
  await page.keyboard.type('x')
  expect(await value(page)).toBe('12345')
})

test('Backspace deletes before the caret and Delete after it, at every position', async ({
  page,
  baseURL,
}) => {
  await setUp(page, baseURL)
  const code = '123456'
  for (let caret = 0; caret <= code.length; caret++) {
    for (const key of ['Backspace', 'Delete']) {
      await retype(page, code)
      await caretAt(page, caret)
      await page.keyboard.press(key)
      const gone = key === 'Backspace' ? caret - 1 : caret
      const expected =
        gone < 0 || gone >= code.length
          ? code
          : code.slice(0, gone) + code.slice(gone + 1)
      expect(await value(page), `${key} at ${caret}`).toBe(expected)
    }
  }
  // In the empty box after the code, Backspace takes the last character.
  await retype(page, '12')
  await page.keyboard.press('Backspace')
  expect(await value(page)).toBe('1')
})

test('typing over a filled box replaces it; select all and type starts again', async ({
  page,
  baseURL,
}) => {
  await setUp(page, baseURL)
  await retype(page, '123456')
  await caretAt(page, 2)
  await page.keyboard.type('9')
  expect(await value(page)).toBe('129456')
  await page.keyboard.press('ControlOrMeta+A')
  await page.keyboard.type('7')
  expect(await value(page)).toBe('7')
})

test('a tap puts the caret in that box, and the tap that focuses a full code selects it', async ({
  page,
  baseURL,
}) => {
  await setUp(page, baseURL)
  await retype(page, '123')
  await clickBox(page, 0)
  await page.keyboard.type('9')
  expect(await value(page)).toBe('923')
  // An empty box past the code puts the caret at its end.
  await clickBox(page, 5)
  await page.keyboard.type('4')
  expect(await value(page)).toBe('9234')
  await page.keyboard.type('56')
  await page.locator('#other').click()
  await clickBox(page, 2)
  await page.keyboard.type('1')
  expect(await value(page)).toBe('1')
  // Focus from the keyboard selects a full code too.
  await page.keyboard.type('23456')
  await page.locator('#other').focus()
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.type('8')
  expect(await value(page)).toBe('8')
})

const pastes: Array<[string, string, string]> = [
  ['123456', '', '123456'],
  ['123 456', '12', '123456'],
  ['123-456', '999', '123456'],
  ['Your code is 123456.', '', '123456'],
  ['1234567', '', '123456'], // too long: no code in it, so the digits fill from the caret
  ['12a456', '', '12456'], // a letter is dropped
  ['abc', '12', '12'], // nothing a code holds
]
for (const [pasted, before, after] of pastes) {
  test(`pasting "${pasted}" over "${before}" makes "${after}"`, async ({
    page,
    baseURL,
  }) => {
    await setUp(page, baseURL)
    if (before) await retype(page, before)
    await field(page).focus()
    await insertFrom(page, 'insertFromPaste', pasted)
    expect(await value(page)).toBe(after)
  })
}

test('a real paste fills every box from any box', async ({
  page,
  baseURL,
  browserName,
  context,
}) => {
  test.skip(browserName !== 'chromium', 'clipboard permissions are Chromium')
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await setUp(page, baseURL)
  await retype(page, '12')
  await caretAt(page, 0)
  await page.evaluate(() => navigator.clipboard.writeText('Code: 654 321'))
  await page.keyboard.press('ControlOrMeta+V')
  expect(await value(page)).toBe('654321')
  expect(await completed(page)).toEqual(['654321'])
})

test('autofill completes once, even filled twice over or followed by a key', async ({
  page,
  baseURL,
}) => {
  await setUp(page, baseURL)
  await field(page).focus()
  await insertFrom(page, 'insertReplacementText', '123456')
  await insertFrom(page, 'insertReplacementText', '123456')
  await page.keyboard.type('7')
  expect(await value(page)).toBe('123456')
  expect(await completed(page)).toEqual(['123456'])

  // A browser that sets the field outright, the code twice over.
  await retype(page, '')
  await page.keyboard.press('Backspace')
  await field(page).evaluate((input: HTMLInputElement) => {
    input.value = '654321654321'
    input.dispatchEvent(new Event('input', { bubbles: true, composed: true }))
  })
  expect(await value(page)).toBe('654321')
  expect(await completed(page)).toEqual(['123456', '654321'])
})

test('it submits as a form field, and a part code is too short', async ({
  page,
  baseURL,
}) => {
  await setUp(page, baseURL, '{"required": true}')
  const form = () =>
    page.evaluate(() => {
      const form = document.querySelector('form')!
      return {
        code: new FormData(form).get('code'),
        valid: form.checkValidity(),
        flags: (() => {
          const v = (document.querySelector('tosi-otp') as any).internals
            .validity as ValidityState
          return { valueMissing: v.valueMissing, tooShort: v.tooShort }
        })(),
      }
    })
  await page.waitForTimeout(50)
  expect((await form()).flags.valueMissing).toBe(true)
  await field(page).click()
  await page.keyboard.type('123')
  expect(await form()).toMatchObject({
    code: '123',
    valid: false,
    flags: { tooShort: true },
  })
  // A form that submits on `complete` sends the whole code.
  await page.evaluate(() => {
    const otp = document.querySelector('tosi-otp')!
    otp.addEventListener('complete', () => {
      ;(window as any).submitted = new FormData(
        document.querySelector('form')!
      ).get('code')
    })
  })
  await page.keyboard.type('456')
  expect(await page.evaluate(() => (window as any).submitted)).toBe('123456')
  expect(await form()).toMatchObject({ code: '123456', valid: true })
})

test('it is one labelled field, and an error is read out and selects the code', async ({
  page,
  baseURL,
}) => {
  await setUp(page, baseURL)
  await expect(field(page)).toHaveAttribute(
    'aria-label',
    'Verification code, 6 digits'
  )
  await expect(field(page)).toHaveAttribute('autocomplete', 'one-time-code')
  await expect(field(page)).toHaveAttribute('inputmode', 'numeric')
  await expect(page.locator('tosi-otp [part="boxes"]')).toHaveAttribute(
    'aria-hidden',
    'true'
  )
  await field(page).click()
  await page.keyboard.type('111111')
  await page.evaluate(() => {
    ;(document.querySelector('tosi-otp') as any).error =
      'That code is not right'
  })
  await expect(field(page)).toHaveAttribute('aria-invalid', 'true')
  await expect(field(page)).toHaveAttribute('aria-describedby', 'error')
  await expect(page.locator('tosi-otp [part="error"]')).toHaveText(
    'That code is not right'
  )
  // Selected for retyping: the next digit starts again.
  await page.keyboard.type('2')
  expect(await value(page)).toBe('2')
})

test('is disabled with its fieldset, and only as long', async ({
  page,
  baseURL,
}) => {
  await setUp(page, baseURL)
  await page.evaluate(() => {
    const fieldset = document.createElement('fieldset')
    fieldset.append(document.querySelector('tosi-otp')!)
    document.querySelector('form')!.append(fieldset)
  })
  const setFieldset = (disabled: boolean) =>
    page.evaluate((disabled) => {
      document.querySelector('fieldset')!.disabled = disabled
    }, disabled)
  const opacity = () =>
    page
      .locator('tosi-otp [part="field"]')
      .evaluate((element) => getComputedStyle(element).opacity)

  await setFieldset(true)
  await expect(field(page)).toBeDisabled()
  expect(await opacity()).toBe('0.5')
  // Its own `disabled` is its author's: written here, enabling the fieldset wouldn't undo it.
  await expect(page.locator('tosi-otp')).not.toHaveAttribute('disabled')

  await setFieldset(false)
  await expect(field(page)).toBeEnabled()
  expect(await opacity()).toBe('1')
  await field(page).focus()
  await page.keyboard.type('123456')
  await expect.poll(() => value(page)).toBe('123456')

  await page.evaluate(() => {
    ;(document.querySelector('tosi-otp') as any).disabled = true
  })
  await expect(field(page)).toBeDisabled()
  await setFieldset(true)
  await setFieldset(false)
  await expect(page.locator('tosi-otp')).toHaveAttribute('disabled')
  await expect(field(page)).toBeDisabled()
})
