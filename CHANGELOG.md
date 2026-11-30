# Changelog

All notable changes to `@ngbracket/router-a11y` are documented here.
This project adheres to [Semantic Versioning](https://semver.org/).

## 1.0.1

First release published from CI with npm trusted publishing. No code changes.

### Changed

- `repository.url` in `package.json` is now
  `git+https://github.com/ngbracket/router-a11y.git`, the form npm expects.

## 1.0.0

First release.

### Added

- `provideRouterA11y()`: after each route change, moves focus to an element
  marked `ngbrRouteFocus`, else the first `h1` in `main`, else `main`. Leaves
  focus alone on the first navigation, on query-string and fragment changes,
  when the new page has focused something in its main region, when the user
  moves focus while a late heading is loading, and on routes with
  `data: { routeFocus: false }` or navigations with `state: { routeFocus: false }`.
- Falls back to `main`, then to announcing the title, when the browser won't
  focus the target (hidden with CSS, for example).
- Announces the page title through a polite live region when focus wasn't
  moved (`announce: 'fallback'`, the default), on every route change
  (`'always'`), or never (`false`).
- Moves focus back to the page when a re-render removes the focused element and
  nothing else takes focus within 150 ms (`restoreLostFocus`, on by default).
- On Back and Forward, focuses without scrolling, so the Router's scroll
  restoration stands.
- With `withExperimentalPlatformNavigation()`, focuses the target again if the
  browser resets focus to `<body>`.
- In development, warns when a new page has the same title as the one before.
- `providePageTitle()`: builds each document title from the route's `title`
  and a template such as `'%s | Shop'`.
