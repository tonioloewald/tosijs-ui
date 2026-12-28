// Finds the inline tests and one-line examples in src/, and runs them. See src/docs/inline-tests.md.
import { collectInlineTests } from './inline-tests/index.js'

await collectInlineTests('src')
