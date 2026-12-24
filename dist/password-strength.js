/*#
# password strength

Just wrap a `<tosi-password-strength>` element around an `<input>`
and it will gauge its content strength as a password. It will also
let you **securely verify** that the password hasn't been breached.

```js
import { tosiLocalized, localize } from 'tosijs-ui'

const toggle = preview.querySelector('.toggle')
const icon = preview.querySelector('tosi-icon')
const input = preview.querySelector('input')
const breach = preview.querySelector('.breach')
const output = preview.querySelector('.output')
const passwordStrength = preview.querySelector('tosi-password-strength')

// Localization Example
passwordStrength.append(tosiLocalized({
  refString: 'Yes',
  localeChanged () {
    this.parentElement.strengthDescriptions = [
      'unacceptable',
      'very weak',
      'weak',
      'moderate',
      'strong',
      'very strong',
    ].map(localize)
    this.parentElement.queueRender()
  }
}))

toggle.addEventListener('click', () => {
  if (icon.icon === 'eye') {
    input.type = 'text'
    icon.icon = 'eyeOff'
  } else {
    input.type = 'password'
    icon.icon = 'eye'
  }
})

breach.addEventListener('click', async () => {
  preview.querySelector('tosi-password-strength').isBreached().then(isBreached => {
    output.textContent =
      isBreached
      ? 'This password has been breached, look at console for details'
      : 'Seems OK'
    output.classList.toggle('breached', isBreached)
  })
})
```
```html
<tosi-password-strength>
  <input class="password" type="password" aria-label="password">
  <button class="toggle" title="show password">
    <tosi-icon icon="eye"></tosi-icon>
  </button>
</tosi-password-strength>

<br><br>
<button class="breach">
  <tosi-localized>Check if breached</tosi-localized>
</button>
<div class="output"></div>
```
```css
input.password {
  box-shadow: inset 0 0 0 2px var(--indicator-color);
}

.breached {
  color: white;
  background: red;
}
```

## Algorithm

The password is assessed to have a strength based on:

- **length** one point for at least `goodLength` characters long.
- **[a-z]** one point for containing a lowercase letter
- **[A-Z]** one point for containing an uppercase letter
- **[0-9]** one point for containing a numeric character
- **^[a-zA-Z0-9]]** one point for containing some other kind of character

A password smaller than `minLength` is an automatic `0`.

## Attributes

- `minLength` defaults to `8`
- `goodLength` defaults to `12`
- `indicatorColors` six HTML colors, separated by commas, defaults to `'#f00,#f40,#f80,#ef0,#8f0,#0d4'`
- `descriptionColors` six HTML colors, sepeated by commans, defaults to `'#000,#000,#000,#000,#000,#fff'`

## Properties

- `value`, `strength` is a number from 0 to 5
- `issues` is a structure which you can use to generate feedback

```
<tosi-password-strength>.issues = {
  tooShort: boolean,
  short: boolean,
  noUpper: boolean,
  noLower: boolean,
  noNumber: boolean,
  noSpecial: boolean,
}
```

## Customizing / Localizing Strings

The following properties control the feedback generated.

```
issueDescriptions = {
  tooShort: 'too short',
  short: 'short',
  noUpper: 'no upper case',
  noLower: 'no lower case',
  noNumber: 'no digits',
  noSpecial: 'no unusual characters',
}
```

```
strengthDescriptions = [
  'unacceptable',
  'very weak',
  'weak',
  'moderate',
  'strong',
  'very strong',
]
```

## `isBreached()`

`<tosi-password-strength>` also provides an `isBreached(): Promise<boolean>` method
which uses [weakpass.com's API](https://weakpass.com/) to tell you if the password has been
breached.

> Note that `isBreached` does not send the plain-text password anywhere. It uses **SHA-1**
to hash the password and then sends that for lookup.

## Utility Functions

Two functions used internally for querying [Weakpass,com](https://weakpass.com/) are
provided in case they're useful on their own.

`isBreached(password: striing): Promise<boolean>` will return `true` if the password is
found in Weakpass's database (and spit out extra info to the console).

`digest(s: string, method="sha-1"): Promise<string>` is just a nice wrapper for `crypto.digest`.
*/
/*{ "parent": "Form Components", "description": "Wrap an <input> in <tosi-password-strength> to rate a password as it is typed and securely check whether it appears in known breaches." }*/
import { elements, vars, varDefault, withAttributes } from 'tosijs';
import { chainDuration, chainEasing } from './theme-chain.js';
export const digest = async (s, method = 'SHA-1') => {
    // Convert password to an ArrayBuffer
    const encoder = new TextEncoder();
    const data = encoder.encode(s);
    // Hash the password using SHA-1
    const hashBuffer = await crypto.subtle.digest(method, data);
    // Convert the hash to a hexadecimal string
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    const hashHex = hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
    return hashHex;
};
export const isBreached = async (password) => {
    const hashHex = await digest(password);
    const response = await fetch(`https://weakpass.com/api/v1/search/${hashHex}`);
    if (response.ok) {
        const result = await response.json();
        console.log('password found in weakpass database', result);
    }
    return response.status !== 404;
};
const { span, tosiSlot } = elements;
export class TosiPasswordStrength extends withAttributes({
    minLength: 8,
    goodLength: 12,
    indicatorColors: '#f00,#f40,#f80,#ef0,#8f0,#0a2',
}) {
    static preferredTagName = 'tosi-password-strength';
    static lightStyleSpec = {
        ':host': {
            display: 'inline-flex',
            flexDirection: 'column',
            gap: vars.spacing50,
            position: 'relative',
        },
        ':host tosi-slot': {
            display: 'flex',
        },
        ':host [part="meter"]': {
            display: 'block',
            position: 'relative',
            height: varDefault.meterHeight('24px'),
            background: varDefault.indicatorBg('white'),
            borderRadius: varDefault.meterRadius('4px'),
            boxShadow: varDefault.meterShadow(`inset 0 0 0 2px ${vars.indicatorColor}`),
        },
        ':host [part="level"]': {
            height: varDefault.levelHeight('20px'),
            content: '" "',
            display: 'inline-block',
            width: 0,
            transition: `${chainDuration(0.15)} ${chainEasing}`,
            background: vars.indicatorColor,
            margin: varDefault.levelMargin('2px'),
            borderRadius: varDefault.levelRadius('2px'),
        },
        ':host [part="description"]': {
            position: 'absolute',
            inset: '0',
            color: vars.descriptionColor,
            height: varDefault.meterHeight('24px'),
            lineHeight: varDefault.meterHeight('24px'),
            textAlign: 'center',
        },
    };
    descriptionColors = '#000,#000,#000,#000,#000,#fff';
    issues = {
        tooShort: true,
        short: true,
        noUpper: true,
        noLower: true,
        noNumber: true,
        noSpecial: true,
    };
    issueDescriptions = {
        tooShort: 'too short',
        short: 'short',
        noUpper: 'no upper case',
        noLower: 'no lower case',
        noNumber: 'no digits',
        noSpecial: 'no unusual characters',
    };
    value = 0;
    strengthDescriptions = [
        'unacceptable',
        'very weak',
        'weak',
        'moderate',
        'strong',
        'very strong',
    ];
    strength(password) {
        this.issues = {
            tooShort: password.length < this.minLength,
            short: password.length < this.goodLength,
            noUpper: !password.match(/[A-Z]/),
            noLower: !password.match(/[a-z]/),
            noNumber: !password.match(/[0-9]/),
            noSpecial: !password.match(/[^a-zA-Z0-9]/),
        };
        return this.issues.tooShort
            ? 0
            : Object.values(this.issues).filter((v) => !v).length - 1;
    }
    async isBreached() {
        const password = this.querySelector('input')?.value;
        if (!password || typeof password !== 'string') {
            return true;
        }
        return await isBreached(password);
    }
    updateIndicator = (password) => {
        const { level, description } = this.parts;
        const colors = this.indicatorColors.split(',');
        const descriptionColors = this.descriptionColors.split(',');
        const strength = this.strength(password);
        if (this.value !== strength) {
            this.value = strength;
            this.dispatchEvent(new Event('change'));
        }
        level.style.width = `${(strength + 1) * 16.67}%`;
        this.style.setProperty('--indicator-color', colors[strength]);
        this.style.setProperty('--description-color', descriptionColors[strength]);
        // Only when it changes, or a screen reader says it again at every letter typed.
        const said = this.strengthDescriptions[strength];
        if (description.textContent !== said)
            description.textContent = said;
    };
    update = (event) => {
        const input = event.target.closest('input');
        this.updateIndicator(input?.value || '');
    };
    content = () => [
        tosiSlot({ onInput: this.update }),
        span({ part: 'meter' }, span({ part: 'level' }), span({ part: 'description', role: 'status' })),
    ];
    render() {
        super.render();
        const input = this.querySelector('input');
        this.updateIndicator(input?.value);
        // The strength is read with the field it is about, unless its author described the field.
        if (input && !input.hasAttribute('aria-describedby')) {
            const { description } = this.parts;
            description.id ||= `${this.instanceId}-strength`;
            input.setAttribute('aria-describedby', description.id);
        }
    }
}
export const tosiPasswordStrength = TosiPasswordStrength.elementCreator();
