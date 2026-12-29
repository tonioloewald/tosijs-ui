/*
Two things a form control has from its form, which are not its own (#4361).

A fieldset that is disabled disables what is in it, and is often enabled again: while a form is
sent, say. The browser tells a control with `formDisabledCallback(disabled)`, and it is tempting to
put that in the control's own `disabled`. But then it is disabled by its own attribute, enabling
the fieldset changes nothing about it, no second call comes, and it stays disabled for good. So a
control keeps its `disabled` for its author, as native ones do, and asks here whether it is.
*/

/** Disabled, by its own attribute or by a fieldset it is in. */
export const isDisabled = (
  control: HTMLElement & { disabled?: boolean }
): boolean => Boolean(control.disabled) || control.matches(':disabled')

/** What a reset goes back to: the value in the markup, as for a native control. */
export const markupValue = (control: HTMLElement): string =>
  control.getAttribute('value') ?? ''
