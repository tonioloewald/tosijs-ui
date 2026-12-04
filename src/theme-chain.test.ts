import { describe, expect, spyOn, test } from 'bun:test'
import {
  chainPressable,
  chainPressed,
  chainSafeArea,
  enablePressFeedback,
} from './theme-chain'
import { baseVariables } from './theme'
import { glassTheme, materialTheme } from './theme-presets'

describe('the press (#4739)', () => {
  test('every theme says what a press looks like', () => {
    // createTheme: a neutral layer, no dim, a quarter-second release
    expect(baseVariables._tosiPressBg).toContain('currentColor 12%')
    expect(baseVariables._tosiPressOpacity).toBe('1')
    expect(baseVariables._tosiPressRelease).toBe('0.25s')
    // Glass dims, as iOS does, and does not tint
    expect(glassTheme.modes!.light['tosi-press-opacity']).toBe('0.55')
    expect(glassTheme.modes!.light['tosi-press-bg']).toBe('transparent')
    // Material lays the content colour over the control: its state layer
    expect(materialTheme.modes!.light['tosi-press-bg']).toContain(
      'currentColor 12%'
    )
  })

  test('the helper: at once on press, a fade on release, the control’s own look kept', () => {
    expect(chainPressed.transitionDuration).toBe('0s')
    expect(chainPressed._tosiPressAmount).toBe('100%')
    expect(chainPressed.opacity).toContain('--tosi-press-opacity')
    expect(chainPressable.transition).toContain('--tosi-press-amount')
    expect(chainPressable.transition).toContain('--tosi-press-release')
    // a layer over the background, so background colour and shadows stay the control's
    expect(chainPressable.backgroundImage).toContain('--tosi-press-bg')
    expect(Object.keys(chainPressable)).not.toContain('boxShadow')
    expect(Object.keys(chainPressable)).not.toContain('background')
  })

  test('enablePressFeedback adds one passive touch listener, however often it is called', () => {
    const add = spyOn(document, 'addEventListener')
    try {
      enablePressFeedback()
      enablePressFeedback()
      const touch = add.mock.calls.filter(([type]) => type === 'touchstart')
      expect(touch.length).toBeLessThanOrEqual(1)
      for (const [, , options] of touch)
        expect(options).toEqual({ passive: true })
    } finally {
      add.mockRestore()
    }
  })
})

test('chainSafeArea: the device’s inset, or the host’s where it is larger (#4718)', () => {
  expect(chainSafeArea('bottom')).toBe(
    'max(env(safe-area-inset-bottom, 0px), var(--tosi-safe-bottom, 0px))'
  )
})
