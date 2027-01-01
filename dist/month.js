/*#
# month

This is a component for displaying a month and selecting days within that month.

If the user changes the `month` or `year` the component's `monthChanged(year, month)`
method will be called.

The current date has the class `today` and can easily be targeted for styling.

## Keyboard and screen readers

The days are a grid, and one Tab stop. The arrow keys go by day and by week, Home and End to the
ends of the week, Page Up and Page Down by month (with Shift, by year), and Space or Enter picks
the day. Going past the end of the month turns the page. Each day is read as its full date, in
the page's language, with whether it is chosen. `title` or a `<label>` names the calendar.

```js
import { tosiMonth, postNotification } from 'tosijs-ui'

preview.append(tosiMonth({
  monthChanged(year, month) {
    postNotification({
      icon: 'calendar',
      message: `Month changed to ${year}-${month}`,
      color: 'hotpink',
      duration: 2,
    })
  }
}))
```
```css
.preview tosi-month {
  margin: 10px;
  border-radius: 5px;
  box-shadow: 0 0 0 2px hotpink;
}
```

## `selectable`

Setting `selectable` allows the user to pick individual dates. It's just a friendlier date picker.

The value of the component is an ISO date string, as per `<input type="date">`.

`week-start` defaults to `0` (Sunday). You can set it to `1` (Monday) or some other value
if you want.

> There is a proposed API to obtain the first day of the week for the user's locale from
> [Intl.Locale](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/Locale/getWeekInfo)
> but it is not yet widely supported.

```html
<tosi-month week-start=1 selectable></tosi-month>
```
```js
const month = preview.querySelector('tosi-month')
month.addEventListener('change', event => console.log('date picked', event.target.value))
```

## `range`

Setting `range` allows the user to select date ranges.

```html
<tosi-month range></tosi-month>
```
```js
const month = preview.querySelector('tosi-month')
month.addEventListener('change', event => console.log('date range', event.target.value))
```

## `multiple`

This allows the user to pick multiple individual dates

```html
<tosi-month multiple></tosi-month>
```
```js
const month = preview.querySelector('tosi-month')
month.addEventListener('change', event => console.log('multple dates', event.target.value))
```

## `readonly` and `disabled`

These prevent the user from changing the displayed month. This example is `readonly`.

```html
<tosi-month readonly value="1976-04-01"></tosi-month>
```

## Form Integration

`<tosi-month>` is form-associated, so it works directly in native forms:

```html
<form id="date-form" class="date-form">
  <label>
    <span>Select a date (required):</span>
    <tosi-month name="date" selectable required></tosi-month>
  </label>
  <div class="buttons">
    <button type="submit">Submit</button>
    <button type="reset">Reset</button>
  </div>
</form>
```
```css
.preview .date-form {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 16px;
}

.preview .date-form label {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.preview .date-form .buttons {
  display: flex;
  gap: 8px;
}

.preview tosi-month:invalid {
  outline: 2px solid #f008;
  outline-offset: 2px;
}

.preview tosi-month:valid {
  outline: 2px solid #0a08;
  outline-offset: 2px;
}
```
```js
import { TosiDialog } from 'tosijs-ui'
const form = preview.querySelector('#date-form')

form.addEventListener('submit', (e) => {
  e.preventDefault()
  const formData = new FormData(form)
  const data = Object.fromEntries(formData.entries())
  TosiDialog.alert(JSON.stringify(data, null, 2), 'Date Selected')
})

form.addEventListener('reset', () => {
  TosiDialog.alert('Form has been reset', 'Reset')
})
```

*/
/*{ "headTitle": "<tosi-month> calendar and date picker — tosijs-ui", "parent": "Form Components", "description": "<tosi-month> shows a calendar month and, when selectable, lets readers pick a date or a date range: a friendlier date picker." }*/
import { elements, varDefault, withAttributes } from 'tosijs';
import { tosiSelect } from './select.js';
import { chevronLeft as chevronLeftIcon } from './icons/chevronLeft.js';
import { calendar as calendarIcon } from './icons/calendar.js';
import { chevronRight as chevronRightIcon } from './icons/chevronRight.js';
import { popMenu } from './menu.js';
import { accessibleName, keepNamed, passFocusIn, setAttr } from './a11y.js';
import { isDisabled, markupValue } from './form-control.js';
import { scopedLocale } from './locale-scope.js';
import { currentLocale, intlLocale } from './localize-core.js';
import { textWash } from './theme-chain.js';
const { div, span, button } = elements;
const WEEK = [0, 1, 2, 3, 4, 5, 6];
const MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
// Note this is because Safari is super strict about leading zeros
const padLeft = (value, length = 2, padding = '0') => String(value).padStart(length, padding);
/*
Every date here is LOCAL. This built `new Date('YYYY-MM-DD')`, which is UTC midnight, then read
it with the local getters and wrote it back with `toISOString()` (UTC), so anywhere west of UTC
every cell's number disagreed with its date and clicking "1" selected the 2nd (#4352). Day
arithmetic is done in calendar days (`new Date(y, m, d + n)`), not in 24-hour steps, which a
daylight-saving change would knock off midnight.
*/
const dateFromYMD = (year, month, date) => new Date(year, month - 1, date);
/** A local date as `YYYY-MM-DD`, the format of `value`. */
const ymd = (date) => `${padLeft(date.getFullYear(), 4)}-${padLeft(date.getMonth() + 1)}-${padLeft(date.getDate())}`;
/** `YYYY-MM-DD` (anything after a `T` is ignored) as local midnight. */
const parseYMD = (dateString) => {
    const [year, month, date] = dateString.split('T')[0].split('-').map(Number);
    return dateFromYMD(year, month || 1, date || 1);
};
export class TosiMonth extends withAttributes({
    month: NaN,
    year: NaN,
    weekStart: 0, // Sunday, 1 = Monday
    minDate: ymd(dateFromYMD(new Date().getFullYear() - 100, 1, 1)),
    maxDate: ymd(dateFromYMD(new Date().getFullYear() + 10, 12, 31)),
    selectable: false,
    multiple: false,
    range: false,
    disabled: false,
    readonly: false,
    required: false,
    name: '',
}) {
    static preferredTagName = 'tosi-month';
    static lightStyleSpec = {
        ':host': {
            touchAction: 'manipulation',
            display: 'block',
        },
        ':host [part=header]': {
            display: 'flex',
            alignItems: 'stretch',
            justifyContent: 'stretch',
        },
        ':host:disabled': {
            pointerEvents: 'none',
            opacity: varDefault.disabledOpacity(0.6),
        },
        ':host [part="month"], :host [part="year"]': {
            _tosiSelectFieldWidth: '4em',
            // That wide, the spacers around the pair taking the rest; narrower only when there is no
            // room, as in a phone's width, where the header ran out of the calendar.
            flex: '0 1 auto',
            minWidth: '0',
        },
        ':host [part=week], :host [part=days]': {
            display: 'grid',
            gridTemplateColumns: 'auto auto auto auto auto auto auto',
            justifyItems: 'stretch',
        },
        // The weeks are rows to a screen reader (a grid's cells must be in rows) and nothing to the
        // layout: every day is still an item of the one grid, so its columns line up.
        ':host [part=days] > [role=row]': {
            display: 'contents',
        },
        ':host [part=days] :focus-visible': {
            outline: `2px solid ${varDefault.monthFocusColor('currentColor')}`,
            outlineOffset: '-2px',
        },
        ':host [part=spoken]': {
            position: 'absolute',
            width: '1px',
            height: '1px',
            overflow: 'hidden',
            clipPath: 'inset(50%)',
            whiteSpace: 'nowrap',
        },
        ':host .today': {
            background: varDefault.monthTodayBackground('transparent'),
            boxShadow: varDefault.monthTodayShadow(`none`),
            backdropFilter: varDefault.monthTodayBackdropFilter('brightness(0.9)'),
            fontWeight: varDefault.monthTodayFontWeight('800'),
        },
        ':host .day, :host .date': {
            padding: 5,
            display: 'flex',
            justifyContent: 'center',
            userSelect: 'none',
        },
        ':host .day': {
            // Not hotpink, which is 2.6:1 on white; this is 5:1 (WCAG AA, #3572).
            color: varDefault.monthDayColor('mediumvioletred'),
            background: varDefault.monthDayBackground('white'),
            fontWeight: varDefault.monthDayFontWeight('800'),
        },
        ':host .date': {
            cursor: 'default',
        },
        ':host .weekend': {
            // A wash, so the day's number, which is in the page's colour, reads on it in the dark too.
            background: varDefault.monthWeekendBackground(textWash(7)),
        },
        ':host .date:not(.in-month)': {
            // Days from the months either side, still clickable, so AA applies: 0.5 was 3.13:1 on
            // white and 2.97:1 on a weekend; 0.7 is 5.9:1 and 5.3:1 with the default colours.
            opacity: varDefault.monthOtherMonthOpacity(0.7),
        },
        ':host .date.checked': {
            color: varDefault.monthDateCheckedColor('white'),
            background: varDefault.monthDateCheckedBackground('mediumvioletred'),
        },
        ':host:not([range]) .date.checked': {
            borderRadius: varDefault.monthDateCheckedBorderRadius('10px'),
        },
        ':host .range-start': {
            borderTopLeftRadius: varDefault.monthDateCheckedBorderRadius('10px'),
            borderBottomLeftRadius: varDefault.monthDateCheckedBorderRadius('10px'),
        },
        ':host .range-end': {
            borderTopRightRadius: varDefault.monthDateCheckedBorderRadius('10px'),
            borderBottomRightRadius: varDefault.monthDateCheckedBorderRadius('10px'),
        },
    };
    static formAssociated = true;
    selectedDays = [];
    value = '';
    formDisabledCallback() {
        this.queueRender();
    }
    formResetCallback() {
        this.value = markupValue(this);
        this.selectedDays = [];
    }
    get endDay() {
        return 1 - this.weekStart;
    }
    get months() {
        return MONTHS.map((value) => ({
            caption: dateFromYMD(2025, value, 1).toString().split(' ')[1],
            value: String(value),
        }));
    }
    get years() {
        const startYear = Number(this.minDate.split('-')[0]);
        const endYear = Number(this.maxDate.split('-')[0]);
        const years = [];
        for (let year = startYear; year <= endYear; year++) {
            years.push(String(year));
        }
        return years;
    }
    monthChanged = (_year, _month) => {
        /* noop */
    };
    gotoMonth(year, month) {
        if (this.month !== month || this.year !== year) {
            this.month = month;
            this.year = year;
            this.monthChanged(year, month);
        }
    }
    setMonth = () => {
        this.gotoMonth(Number(this.parts.year.value), Number(this.parts.month.value));
    };
    get to() {
        return this.selectedDays[1] || '';
    }
    set to(dateString) {
        this.selectedDays[1] = dateString;
        this.selectedDays.splice(2);
    }
    get from() {
        return this.selectedDays[0] || '';
    }
    set from(dateString) {
        this.selectedDays[0] = dateString;
        this.selectedDays.splice(2);
    }
    clickDate = (event) => {
        if (isDisabled(this) || this.readonly)
            return;
        const dateString = event.target.dataset.date;
        if (!dateString)
            return;
        this.selectDate(dateString);
    };
    /*
    The keys of a calendar grid (the ARIA date picker pattern): the arrows go by day and week,
    Home and End to the ends of the week, Page Up and Page Down by month.
    */
    keyDate = (event) => {
        const dateString = event.target.dataset.date;
        if (!dateString)
            return;
        const date = parseYMD(dateString);
        const [y, m, d] = [date.getFullYear(), date.getMonth(), date.getDate()];
        const weekday = (7 + date.getDay() - this.weekStart) % 7;
        const byDays = (days) => new Date(y, m, d + days);
        // The same day of another month, or its last: Page Down from 31 January is 28 February.
        const byMonths = (months) => new Date(y, m + months, Math.min(d, new Date(y, m + months + 1, 0).getDate()));
        let to;
        switch (event.code) {
            case 'Space':
            case 'Enter':
            case 'NumpadEnter':
                if (isDisabled(this) || this.readonly)
                    return;
                this.selectDate(dateString);
                break;
            case 'ArrowLeft':
                to = byDays(-1);
                break;
            case 'ArrowRight':
                to = byDays(1);
                break;
            case 'ArrowUp':
                to = byDays(-7);
                break;
            case 'ArrowDown':
                to = byDays(7);
                break;
            case 'Home':
                to = byDays(-weekday);
                break;
            case 'End':
                to = byDays(6 - weekday);
                break;
            case 'PageUp':
                to = byMonths(event.shiftKey ? -12 : -1);
                break;
            case 'PageDown':
                to = byMonths(event.shiftKey ? 12 : 1);
                break;
            default:
                return;
        }
        event.preventDefault();
        event.stopPropagation();
        if (to)
            this.focusDay(ymd(to));
    };
    /** The day the arrow keys are on, or the last one picked: the grid's Tab stop. */
    #focusDate = '';
    focusDay(dateString) {
        const day = this.parts.days.querySelector(`.in-month[data-date="${dateString}"]`);
        // The buttons that turn the page are off then too.
        if (!day && (isDisabled(this) || this.readonly))
            return;
        this.#focusDate = dateString;
        if (day) {
            this.placeTabStop();
            day.focus();
        }
        else {
            // Another month's day: turn the page to it, and render() puts the focus back.
            this.#takeFocus = true;
            this.gotoDate(dateString);
        }
    }
    #takeFocus = false;
    // One Tab stop in the grid, not one per day: the day the keys were last on, else a chosen
    // one, today, or the first of the month.
    placeTabStop() {
        const cells = Array.from(this.parts.days.querySelectorAll('.date'));
        const stop = cells.find((cell) => cell.dataset.date === this.#focusDate) ??
            cells.find((cell) => cell.matches('.in-month.checked')) ??
            cells.find((cell) => cell.matches('.in-month.today')) ??
            cells.find((cell) => cell.matches('.in-month'));
        for (const cell of cells)
            cell.tabIndex = cell === stop ? 0 : -1;
    }
    selectDate = (dateString) => {
        this.#focusDate = dateString;
        if (this.range) {
            if (!this.to) {
                this.selectedDays = [dateString, dateString];
            }
            else if (this.from === dateString && this.to === dateString) {
                this.selectedDays = [];
            }
            else if (this.from === dateString) {
                this.from = this.to;
            }
            else if (this.to === dateString) {
                this.to = this.from;
            }
            else if (dateString < this.from) {
                this.from = dateString;
            }
            else if (dateString > this.to) {
                this.to = dateString;
            }
            else {
                this.to = dateString;
            }
            this.value = `${this.from},${this.to}`;
        }
        else if (this.multiple) {
            if (this.selectedDays.includes(dateString)) {
                this.selectedDays.splice(this.selectedDays.indexOf(dateString), 1);
            }
            else {
                this.selectedDays.push(dateString);
                this.selectedDays.sort();
            }
            this.value = this.selectedDays.join(',');
        }
        else if (this.selectable) {
            if (this.selectedDays.includes(dateString)) {
                this.value = '';
                this.selectedDays = [];
            }
            else {
                this.value = dateString;
                this.selectedDays = [dateString];
            }
        }
    };
    nextMonth = () => {
        if (this.month < 12) {
            this.gotoMonth(this.year, this.month + 1);
        }
        else {
            this.gotoMonth(this.year + 1, 1);
        }
    };
    previousMonth = () => {
        if (this.month > 1) {
            this.gotoMonth(this.year, this.month - 1);
        }
        else {
            this.gotoMonth(this.year - 1, 12);
        }
    };
    checkDay = (dateString) => {
        if (!this.range) {
            return this.selectedDays.includes(dateString);
        }
        else if (this.range) {
            return this.from && dateString >= this.from && dateString <= this.to;
        }
        return false;
    };
    dateMenuItem = (dateString, caption = '') => {
        dateString = dateString.split('T')[0];
        return {
            caption: caption || dateString,
            enabled: () => !dateString.startsWith(`${this.year}-${padLeft(this.month)}-`),
            action: () => {
                this.gotoDate(dateString);
            },
        };
    };
    jumpMenu = () => {
        popMenu({
            target: this.parts.jump,
            menuItems: [
                this.dateMenuItem(ymd(new Date()), 'This Month'),
                ...(this.selectedDays.length === 0 ? [] : [null]),
                ...this.selectedDays.map((date) => this.dateMenuItem(date)),
            ],
        });
    };
    content = () => [
        div({ part: 'header' }, button({
            part: 'previous',
            title: 'previous month',
            onClick: this.previousMonth,
        }, chevronLeftIcon()), span({ style: { flex: '1' } }), button({
            part: 'jump',
            title: 'go to date',
            onClick: this.jumpMenu,
        }, calendarIcon()), tosiSelect({
            part: 'month',
            title: 'month',
            options: this.months,
            onChange: this.setMonth,
        }), tosiSelect({
            part: 'year',
            title: 'year',
            options: [this.year],
            onChange: this.setMonth,
        }), span({ style: { flex: '1' } }), button({
            part: 'next',
            title: 'next month',
            onClick: this.nextMonth,
        }, chevronRightIcon())),
        div({ part: 'calendar', role: 'grid' }, div({ part: 'week', role: 'row' }), div({ part: 'days', role: 'rowgroup' })),
        // Says which month it is when it changes: the grid's name isn't read out when it does.
        div({ part: 'spoken', ariaLive: 'polite' }),
    ];
    #shownMonth = '';
    #nameGrid = () => {
        const name = accessibleName(this);
        this.parts.calendar.setAttribute('aria-label', name ? `${name}, ${this.#shownMonth}` : this.#shownMonth);
    };
    gotoDate(dateString) {
        const date = parseYMD(dateString);
        this.gotoMonth(date.getFullYear(), date.getMonth() + 1);
    }
    connectedCallback() {
        passFocusIn(this, () => this.parts.days.querySelector('.date[tabindex="0"]'));
        super.connectedCallback();
        keepNamed(this, this.#nameGrid, () => this.queueRender());
        const last = this.value.split(',').pop();
        let date = last ? parseYMD(last) : new Date();
        // A value that isn't a date opens on today, as none does.
        if (isNaN(date.getTime()))
            date = new Date();
        if (isNaN(this.month)) {
            this.month = date.getMonth() + 1;
        }
        if (isNaN(this.year)) {
            this.year = date.getFullYear();
        }
    }
    days = [];
    render() {
        super.render();
        const { calendar, week, days, spoken, jump, month, year, previous, next } = this.parts;
        // In words, in the language of this part of the page.
        const locale = intlLocale(scopedLocale(this), currentLocale());
        const say = (options) => {
            const format = new Intl.DateTimeFormat(locale, options);
            return (date) => format.format(date);
        };
        this.selectedDays = this.value ? this.value.split(',') : [];
        const firstOfMonth = dateFromYMD(this.year, this.month, 1);
        // Days shown before the 1st, to fill the first week.
        const lead = (7 + firstOfMonth.getDay() - this.weekStart) % 7;
        // Day 0 of next month is the last of this one (and month 13 is next January).
        const lastOfMonth = dateFromYMD(this.year, this.month + 1, 0);
        // Days shown after the last, to fill the last week.
        const trail = (this.weekStart * 2 + 5 + this.endDay - lastOfMonth.getDay()) % 7;
        const shown = (n) => dateFromYMD(this.year, this.month, 1 - lead + n);
        const weekDays = WEEK.map((day) => shown(day).toString().split(' ')[0]);
        this.days = [];
        const today = ymd(new Date());
        for (let n = 0; n < lead + lastOfMonth.getDate() + trail; n++) {
            const date = shown(n);
            const dateString = ymd(date);
            this.days.push({
                date,
                selected: false,
                inMonth: date.getMonth() + 1 === this.month,
                isToday: dateString === today,
                isWeekend: date.getDay() % 6 === 0,
                inRange: !!(this.from &&
                    dateString >= this.from &&
                    dateString <= this.to),
            });
        }
        month.value = String(this.month);
        year.value = String(this.year);
        month.disabled =
            year.disabled =
                jump.disabled =
                    previous.disabled =
                        next.disabled =
                            isDisabled(this) || this.readonly;
        year.options = this.years;
        week.textContent = '';
        const sayWeekday = say({ weekday: 'long' });
        week.append(...weekDays.map((day, index) => span({
            class: 'day',
            role: 'columnheader',
            'aria-label': sayWeekday(shown(index)),
        }, day)));
        const shownMonth = say({ month: 'long', year: 'numeric' })(firstOfMonth);
        this.#shownMonth = shownMonth;
        this.#nameGrid();
        if (spoken.textContent !== shownMonth)
            spoken.textContent = shownMonth;
        const picks = this.selectable || this.multiple || this.range;
        const flag = (on) => (on ? 'true' : null);
        setAttr(calendar, 'aria-multiselectable', flag(this.multiple || this.range));
        setAttr(calendar, 'aria-readonly', flag(picks && this.readonly));
        setAttr(calendar, 'aria-disabled', flag(isDisabled(this)));
        /*
        The days are new elements each time, so the focus is put back, but only if it was on one of
        them: a value set from elsewhere pulled the focus out of whatever field you were in.
        */
        const hadFocus = this.#takeFocus || days.contains(document.activeElement);
        this.#takeFocus = false;
        const sayDate = say({ dateStyle: 'full' });
        days.textContent = '';
        const { to, from } = this;
        const cells = this.days.map((day) => {
            const classes = ['date'];
            if (day.inMonth) {
                classes.push('in-month');
            }
            if (day.isToday) {
                classes.push('today');
            }
            const dateString = ymd(day.date);
            const checked = Boolean(this.checkDay(dateString));
            if (checked) {
                classes.push('checked');
            }
            classes.push(day.isWeekend ? 'weekend' : 'weekday');
            if (this.range) {
                if (to === dateString) {
                    classes.push('range-end');
                }
                if (from === dateString) {
                    classes.push('range-start');
                }
            }
            return span({
                class: classes.join(' '),
                // `title` is a tooltip, which initTooltips() takes over and removes.
                title: dateString,
                dataDate: dateString,
                role: 'gridcell',
                'aria-label': sayDate(day.date),
                ...(picks ? { 'aria-selected': String(checked) } : {}),
                ...(day.isToday ? { 'aria-current': 'date' } : {}),
                onClick: this.clickDate,
                onKeydown: this.keyDate,
            }, day.date.getDate());
        });
        for (let n = 0; n < cells.length; n += 7) {
            days.append(div({ role: 'row' }, ...cells.slice(n, n + 7)));
        }
        this.placeTabStop();
        if (hadFocus) {
            days.querySelector('.date[tabindex="0"]')?.focus();
        }
    }
}
export const tosiMonth = TosiMonth.elementCreator();
