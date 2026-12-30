import { expect, test } from 'bun:test'
import { readFileSync } from 'fs'
import * as path from 'path'

const read = (file: string) =>
  readFileSync(path.join(import.meta.dir, '..', file), 'utf8')

/** The `## …` sections of a page, by heading. */
const sections = (page: string) =>
  page
    .split(/^## /m)
    .slice(1)
    .map((text) => ({ heading: text.split('\n', 1)[0], text }))

/*
A release whose notes send people to Migrating for the steps has to have some there. 1.22.0's said
"Nothing has to change", and its notes listed four things that can break an upgrade (1.22.0 review, M3).
*/
test('Migrating has the steps that a release’s notes say it has', () => {
  const steps = sections(read('src/docs/migrating.md'))
  const releases = sections(read('CHANGELOG.md')).filter(({ text }) =>
    text.includes('https://ui.tosijs.net/migrating/')
  )
  expect(releases.length).toBeGreaterThan(2)
  for (const { heading } of releases) {
    const version = heading.match(/\d+\.\d+\.\d+/)![0]
    const section = steps.find((step) => step.heading.includes(version))
    expect(section, `${version} in migrating.md`).toBeDefined()
    expect(section!.text).not.toMatch(/nothing (has to|needs to|must) change/i)
    // Something to do, and not only a word about it.
    expect(section!.text, version).toMatch(/^(- |\d+\. )/m)
  }
})
