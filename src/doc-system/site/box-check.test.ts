/*
In a scratch project with this repo's own tosijs and TypeScript: the check reads their types.
*/
import { afterAll, beforeAll, expect, test } from 'bun:test'
import {
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'fs'
import { tmpdir } from 'os'
import * as path from 'path'
import { checkBoxes, usesTosijs } from './box-check'
import { extractDocs } from './docs'
import { projectTsc, typeCheckExamples } from './type-check-examples'

const REPO = path.resolve(import.meta.dir, '../../..')
let root = ''
const write = (name: string, text: string) => {
  mkdirSync(path.dirname(path.join(root, name)), { recursive: true })
  writeFileSync(path.join(root, name), text)
}
const APP = `import { tosi } from 'tosijs'\nconst { app } = tosi({ app: { flag: false } })\n`
const WRONG = `if (app.flag) console.log('on')\n`

beforeAll(() => {
  root = realpathSync(mkdtempSync(path.join(tmpdir(), 'box-check-')))
  write('package.json', '{ "devDependencies": { "tosijs": "*" } }')
  write(
    'tsconfig.json',
    '{ "compilerOptions": { "strict": true, "noEmit": true, "skipLibCheck": true, "module": "esnext", "moduleResolution": "bundler", "target": "esnext", "types": [] }, "include": ["src"] }'
  )
  mkdirSync(path.join(root, 'node_modules'))
  for (const name of ['tosijs', 'typescript'])
    symlinkSync(
      path.join(REPO, 'node_modules', name),
      path.join(root, 'node_modules', name)
    )
})
afterAll(() => rmSync(root, { recursive: true }))

test('a box as a condition is found in the project’s code, and its value is not', async () => {
  write('src/app.ts', `${APP}if (app.flag.value) console.log('on')\n`)
  expect(await checkBoxes(root)).toEqual({ mistakes: [] })
  write('src/app.ts', APP + WRONG)
  const { mistakes, skipped } = await checkBoxes(root)
  expect(skipped).toBeUndefined()
  expect(mistakes).toMatchObject([
    { file: path.join(root, 'src/app.ts'), line: 3, column: 5 },
  ])
  expect(mistakes[0].message).toContain('app.flag.value')
  rmSync(path.join(root, 'src/app.ts'))
}, 30_000)

test('what the project itself prints is not the answer', async () => {
  write('src/app.ts', APP + WRONG)
  write('bunfig.toml', 'preload = ["./talks.ts"]')
  write(
    'talks.ts',
    `console.log('{}')\nprocess.on('exit', () => console.log('bye'))`
  )
  expect((await checkBoxes(root)).mistakes).toHaveLength(1)
  // Or it prevents one: then nobody looked, and the build goes on.
  write('talks.ts', `process.on('exit', () => {})\nprocess.exit(0)`)
  expect(await checkBoxes(root)).toEqual({
    mistakes: [],
    skipped: 'it was stopped',
  })
  for (const name of ['src/app.ts', 'bunfig.toml', 'talks.ts'])
    rmSync(path.join(root, name))
}, 30_000)

test('and in the examples, to be run or only to be read', async () => {
  const fence = (info: string) =>
    `\`\`\`${info}\n${APP}${WRONG}\`\`\`\n\nText.\n\n`
  // The last is no import, and nothing says that what is only to be read has to be one.
  write(
    'src/page.md',
    `# Page\n\n${fence('js')}${fence('typescript')}\`\`\`typescript\n` +
      `// import the creators you need from 'tosijs'.elements\n\`\`\`\n`
  )
  const docs = extractDocs({ paths: [path.join(root, 'src')], ignore: [] })
  const options = { root, tsc: projectTsc(REPO)! }
  const { boxes, problems } = await typeCheckExamples(docs, {
    ...options,
    boxes: checkBoxes,
  })
  expect(problems).toEqual([])
  expect(boxes).toMatchObject([
    { file: 'src/page.md', line: 6, lang: 'js', code: WRONG.trim() },
    { file: 'src/page.md', line: 14, lang: 'typescript' },
  ])
  expect((await typeCheckExamples(docs, options)).boxes).toEqual([])
}, 30_000)

test('what stops it is said', async () => {
  const at = path.join(root, 'bare')
  const why = async () => (await checkBoxes(at)).skipped
  write('bare/package.json', '{}')
  expect(usesTosijs(root)).toBe(true)
  expect(usesTosijs(at)).toBe(false)
  expect(await why()).toBe('there is no tsconfig.json')
  write('bare/tsconfig.json', '{}')
  write('bare/index.ts', '')
  // As typescript 7 is, whose root has only its version.
  write('bare/node_modules/typescript/package.json', '{ "main": "index.js" }')
  write('bare/node_modules/typescript/index.js', 'exports.version = "7.1.2"')
  expect(await why()).toContain('7.1.2')
  write(
    'bare/node_modules/typescript/index.js',
    'exports.createProgram = () => {}'
  )
  write('bare/node_modules/tosijs/package.json', '{ "exports": {} }')
  expect(await why()).toContain('tosijs 1.12')
}, 30_000)
