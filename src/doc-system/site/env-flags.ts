/*
On/off settings from the environment, and "is this CI?": one reading of each (#4381). There were
seven of the first and three of the second, so `DEV_NO_TUNNEL=0` turned the tunnel off, and `CI=1`
was CI to one guard and not to another.
*/

const OFF = /^(0|false|no|off)$/i
const ON = /^(1|true|yes|on)$/i

/**
 * On, off, or undefined where it isn't set (or set to nothing). Anything but a word for off is on:
 * who sets `DEV_NO_WATCH=yes` means it.
 */
export function envFlag(value: string | undefined): boolean | undefined {
  const said = value?.trim()
  return said ? !OFF.test(said) : undefined
}

/**
 * The same for a setting that opens something to the network: on only for a word that says so.
 * `HALTIJA_DEV=none` was on, by the rule above (1.22.0 security review).
 */
export function envOpens(value: string | undefined): boolean | undefined {
  const said = value?.trim()
  return said ? ON.test(said) : undefined
}

/** Is this a CI runner? Most set `CI=true`, some `CI=1` or their own name. */
export const inCI = (
  env: Record<string, string | undefined> = process.env
): boolean => Boolean(envFlag(env.CI) || envFlag(env.GITHUB_ACTIONS))
