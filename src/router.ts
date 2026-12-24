/*#
# router

A lightweight client-side router for single-page applications. Supports
pattern matching with named parameters, hash-based routing, and multiple
named route views (slots).

## Basic Usage

```js
import { defineRoutes, navigate, router, tosiRouteView } from 'tosijs-ui'
import { elements } from 'tosijs'

const home = () => {
  const el = document.createElement('div')
  el.textContent = 'Home page'
  return el
}

const about = () => {
  const el = document.createElement('div')
  el.textContent = 'About page'
  return el
}

const greeting = (params) => {
  const el = document.createElement('div')
  el.textContent = `Hello, ${params.name}!`
  return el
}

const routes = [
  { pattern: '', targets: [{ component: home }] },
  { pattern: 'about', targets: [{ component: about }] },
  { pattern: 'greet/:name', targets: [{ component: greeting }] },
]

// An app calls defineRoutes once. This page has several router examples sharing the
// one router, so each link here defines its routes again before it navigates.
const go = (path) => () => {
  defineRoutes(routes, { hashRouting: true })
  navigate(path)
}

const { button, nav } = elements
preview.append(
  nav(
    button({ onClick: go('') }, 'Home'),
    button({ onClick: go('about') }, 'About'),
    button({ onClick: go('greet/World') }, 'Greet World')
  ),
  tosiRouteView(),
)

// Navigate programmatically
go('greet/World')()
```
```test
test('the first example holds the router when the page loads', async () => {
  for (let i = 0; i < 50 && !preview.textContent.includes('Hello, World!'); i++) {
    await waitMs(20)
  }
  expect(preview.textContent).toContain('Hello, World!')
})
```

## Named Views

Routes can target multiple named views simultaneously. This is useful
for layouts where a route change should update several areas of the page.

```js
import { defineRoutes, navigate, tosiRouteView } from 'tosijs-ui'

const mainContent = (params) => {
  const el = document.createElement('div')
  el.textContent = `Editing photo ${params.id}`
  el.style.padding = '12px'
  el.style.background = '#f0f0f0'
  return el
}

const sidebar = () => {
  const el = document.createElement('div')
  el.textContent = 'Color palette tools'
  el.style.padding = '12px'
  el.style.background = '#e0e0ff'
  return el
}

const show = () => {
  defineRoutes(
    [
      {
        pattern: 'photos/:id/edit',
        targets: [
          { view: 'main', component: mainContent },
          { view: 'tools', component: sidebar },
        ],
      },
    ],
    { hashRouting: true }
  )
  navigate('photos/42/edit')
}

const container = document.createElement('div')
container.style.display = 'flex'
container.style.gap = '8px'
container.append(
  tosiRouteView({ name: 'main', style: { flex: '1' } }),
  tosiRouteView({ name: 'tools', style: { width: '200px' } }),
)
// An app has one router, and so does this page: the example above holds it, so this one
// routes when you ask it to.
const note = document.createElement('p')
note.textContent = 'One router serves the page; the example above holds it until you press:'
const showButton = document.createElement('button')
showButton.textContent = 'Edit photo 42'
showButton.addEventListener('click', show)
preview.append(note, showButton, container)
```

## Hash Routing

Set `hashRouting: true` when defining routes to use hash-based URLs
(`#/path`) instead of History API paths. This is useful when your app
is served from a static file server that doesn't support URL rewriting.
The examples above all use it.

```js:static
import { defineRoutes, navigate, tosiRouteView } from 'tosijs-ui'

defineRoutes(
  [
    {
      pattern: 'page/:id',
      targets: [{
        component: (p) => {
          const el = document.createElement('div')
          el.textContent = `Page ${p.id}`
          return el
        },
      }],
    },
  ],
  { hashRouting: true }
)

preview.append(tosiRouteView())
navigate('page/1')
```
*/

/*{ "headTitle": "Client-side router for single-page apps — tosijs-ui", "parent": "Helper Libraries", "description": "A lightweight client-side router for single-page apps, with named parameters, hash routing, and several named views per route." }*/

import { ElementCreator, tosi, withAttributes } from 'tosijs'

// ============================================================================
// Types
// ============================================================================

export interface RouteParams {
  [key: string]: string
}

export interface RouteTarget {
  view?: string
  component: (params: RouteParams) => HTMLElement
}

export interface RouteDefinition {
  pattern: string
  targets: RouteTarget[]
  fallback?: boolean
}

export interface RouterOptions {
  hashRouting?: boolean
}

interface CompiledRoute {
  regex: RegExp
  paramNames: string[]
  targets: RouteTarget[]
  fallback: boolean
}

// ============================================================================
// Router State
// ============================================================================

export const { router } = tosi({
  router: {
    path: '',
    hash: '',
    pattern: '',
  },
})

let routerParams: RouteParams = {}

export function getRouterParams(): RouteParams {
  return { ...routerParams }
}

// ============================================================================
// Route Registry
// ============================================================================

let compiledRoutes: CompiledRoute[] = []
let useHashRouting = false
const viewRegistry = new Set<TosiRouteView>()

// ============================================================================
// Pattern Compilation
// ============================================================================

function compilePattern(pattern: string): {
  regex: RegExp
  paramNames: string[]
} {
  const paramNames: string[] = []

  if (pattern === '') {
    return { regex: /^\/?$/, paramNames }
  }

  const regexParts = pattern.split('/').map((segment) => {
    if (segment.startsWith(':')) {
      paramNames.push(segment.slice(1))
      return '([^/]+)'
    }
    return segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  })

  const regex = new RegExp('^/?' + regexParts.join('/') + '/?$')
  return { regex, paramNames }
}

// ============================================================================
// Route Matching
// ============================================================================

function matchRoute(path: string): {
  route: CompiledRoute
  params: RouteParams
} | null {
  const cleanPath = path.split('?')[0].split('#')[0]

  for (const route of compiledRoutes) {
    if (route.fallback) continue
    const match = cleanPath.match(route.regex)
    if (match) {
      const params: RouteParams = {}
      route.paramNames.forEach((name, i) => {
        // A malformed escape (`#/greet/100%`) is the reader's URL, not an error to throw (#5412).
        try {
          params[name] = decodeURIComponent(match[i + 1])
        } catch {
          params[name] = match[i + 1]
        }
      })
      return { route, params }
    }
  }

  // Try fallback route
  const fallback = compiledRoutes.find((r) => r.fallback)
  if (fallback) {
    return { route: fallback, params: {} }
  }

  return null
}

// ============================================================================
// Rendering
// ============================================================================

function renderRoute(): void {
  /*
  A `?…` in the hash is a QUERY, not part of the path.

  Without this, `#/invoices/42?q=widget` matches no route at all — and key-value state in the
  hash (see [hash-state](/hash-state/)) is exactly what a filtered list wants next to a hash
  router. Splitting here is what lets the two share one URL without either knowing about the
  other. `window.location.search` is unaffected; this is only the hash's own query.
  */
  const path = useHashRouting ? hashPath() : window.location.pathname

  router.path.value = path
  router.hash.value = window.location.hash
  shown = routeUrl()

  const match = matchRoute(path)

  if (match) {
    routerParams = match.params
    router.pattern.value = match.route.regex.source

    const targetsByView = new Map<string, RouteTarget>()
    for (const target of match.route.targets) {
      targetsByView.set(target.view ?? 'default', target)
    }

    currentTargets = targetsByView
  } else {
    routerParams = {}
    router.pattern.value = ''
    currentTargets = new Map()
  }
  /*
  The views connected now. A view a route's component contains connects during this loop, and
  fills itself (connectedCallback): it isn't in the snapshot, so it isn't filled twice, and it
  doesn't render every view again, which recursed without end (#5412). A view the loop has
  already removed is skipped.
  */
  for (const view of [...viewRegistry]) {
    if (view.isConnected) fillView(view)
  }
}

// What each view shows for the current route; empty when no route matches.
let currentTargets = new Map<string, RouteTarget>()

function fillView(view: TosiRouteView): void {
  const target = currentTargets.get(view.name || 'default')
  if (target) view.replaceChildren(target.component(routerParams))
  else view.replaceChildren()
}

// ============================================================================
// Public API
// ============================================================================

let initialized = false

function ensureListeners(): void {
  if (initialized) return
  initialized = true

  window.addEventListener('popstate', onLocationChange)
  window.addEventListener('hashchange', onLocationChange)
}

/*
The part of the URL the routes are matched against, and the one the views last showed.

navigate() renders at once, and in hash mode its `location.hash` assignment then fires popstate
and hashchange, which rendered every route again: each component built twice, its state and
focus thrown away (#5457). A location event renders only when the route URL differs from what
the views show; Back and Forward always do. In path mode a hash change (an in-page link) no
longer rebuilds the views either.

In hash mode the route URL leaves out the hash's own query, as matching does. It compared the
whole hash, so Back from one `#/people?id=2` to `#/people?id=1` rebuilt the view: a <tosi-crud>
in it was replaced, and its unsaved edits went without a question (1.21.0 review).
*/
const hashPath = (): string =>
  window.location.hash.replace(/^#\/?/, '').split('?')[0]
const routeUrl = (): string =>
  useHashRouting
    ? hashPath()
    : window.location.pathname + window.location.search
let shown: string | null = null

function onLocationChange(): void {
  router.hash.value = window.location.hash
  if (routeUrl() !== shown) renderRoute()
}

export function defineRoutes(
  routes: RouteDefinition[],
  options: RouterOptions = {}
): void {
  useHashRouting = options.hashRouting ?? false

  compiledRoutes = routes.map((def) => {
    const { regex, paramNames } = compilePattern(def.pattern)
    return {
      regex,
      paramNames,
      targets: def.targets,
      fallback: def.fallback ?? false,
    }
  })

  ensureListeners()
  renderRoute()
}

export function navigate(path: string): void {
  ensureListeners()

  if (useHashRouting) {
    window.location.hash = '#/' + path.replace(/^\//, '')
  } else {
    const href = '/' + path.replace(/^\//, '')
    // The current URL again (no hash in play) REPLACES rather than pushes, as a native
    // same-URL navigation does — a duplicate entry makes the next Back look dead (#174).
    const same =
      window.location.hash === '' &&
      href === window.location.pathname + window.location.search
    window.history[same ? 'replaceState' : 'pushState']({}, '', href)
  }

  renderRoute()
}

// ============================================================================
// Route View Component
// ============================================================================

export class TosiRouteView extends withAttributes({
  name: 'default',
}) {
  static preferredTagName = 'tosi-route-view'

  content = null

  connectedCallback(): void {
    super.connectedCallback()
    viewRegistry.add(this)
    // With routes defined, show this view's part of the current route: this view only (#5412).
    if (compiledRoutes.length > 0) {
      if (shown === null) renderRoute()
      else fillView(this)
    }
  }

  disconnectedCallback(): void {
    super.disconnectedCallback()
    viewRegistry.delete(this)
  }
}

export const tosiRouteView =
  TosiRouteView.elementCreator() as ElementCreator<TosiRouteView>
