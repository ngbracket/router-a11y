# @ngbracket/router-a11y

After each route change in an Angular app, `@ngbracket/router-a11y` moves keyboard focus to the new page's heading, so a screen reader reads where you are and the next Tab starts in the new content. When focus stays put, it announces the page title instead.

```ts
import { provideRouterA11y } from '@ngbracket/router-a11y';

bootstrapApplication(App, {
  providers: [provideRouter(routes), provideRouterA11y()],
});
```

Full documentation: [ngbracket.com/tools/router-a11y](https://ngbracket.com/tools/router-a11y).

## Why

A full page load puts focus at the top of the new page, and the screen reader reads its title. An Angular route change does neither. Focus stays on the link you used, or drops to `<body>` when that link goes away with the old view. A screen reader user hears nothing about the new page, and the next Tab starts from wherever focus was left. The Angular Router leaves this to each app.

Next.js, Nuxt and SvelteKit handle it in the framework. This package does it for Angular.

## Install

```bash
npm i @ngbracket/router-a11y
```

It needs Angular 22 (`@angular/core`, `@angular/common`, `@angular/router` and `@angular/platform-browser`) and has no other dependencies.

## What happens on a route change

| Situation | What it does |
|---|---|
| The app has just loaded | Nothing. The browser already starts at the top. |
| A new page | Focus moves to an element marked `ngbrRouteFocus`, else the first `h1` in `main`, else `main` itself. |
| The new page put focus somewhere in its main region, such as a form field | Leaves it there. |
| Only the query string or `#fragment` changed | Nothing. A search box that writes `?q=` keeps focus. |
| The route has `data: { routeFocus: false }` | Leaves focus where it is and announces the title if it changed. |
| The page has no heading and no `main` | Announces the page title. |
| Back or Forward | Moves focus the same way, without scrolling, so the Router can restore the scroll position. |

An element that can't take focus, such as a heading, gets `tabindex="-1"` while it has focus, and loses it again on blur.

The page name it announces is the document title, else the text of the first `h1`, else the URL path.

## Options

```ts
provideRouterA11y({
  focus: 'heading',       // 'heading' | 'main' | false
  announce: 'fallback',   // 'fallback' | 'always' | false
  announcement: (page) => page,
  restoreLostFocus: true,
  mainSelector: 'main, [role="main"]',
  headingSelector: 'h1',
  waitForTargetMs: 1000,
});
```

| Option | Default | What it does |
|---|---|---|
| `focus` | `'heading'` | Where focus goes. `'main'` skips the heading. `false` never moves focus and announces the title instead. |
| `announce` | `'fallback'` | `'fallback'` announces only when focus wasn't moved to the new page. `'always'` announces after every route change as well. `false` never announces. |
| `announcement` | the page name | A function that turns the page name into the text to announce. |
| `restoreLostFocus` | `true` | When a re-render removes the focused element and nothing else takes focus within 150 ms, move focus to the page's heading or `main`. |
| `mainSelector` | `'main, [role="main"]'` | How to find the main region. |
| `headingSelector` | `'h1'` | How to find the page heading inside the main region. |
| `waitForTargetMs` | `1000` | How long to wait for a heading that renders late (a lazy route, data still loading) before using `main`. |

Announcing on every route change is off by default. When focus moves to the new heading, the screen reader reads it, and a live-region message at the same moment competes with it. In our automated NVDA checks, NVDA spoke only one of them when focus moved and a live region changed together.

## Choosing the focus target

Mark the element focus should land on with the `ngbrRouteFocus` attribute. It's a plain attribute, so there's nothing to import:

```html
<header class="page-header">
  <h1 ngbrRouteFocus>{{ order().reference }}</h1>
  <app-order-actions />
</header>
```

## Opting out

Leave focus alone on a route, for example tabs that change the URL:

```ts
{ path: 'settings/:tab', component: Settings, data: { routeFocus: false } }
```

Or for one navigation:

```ts
router.navigate(['/orders'], { queryParams: { page: 2 }, state: { routeFocus: false } });
```

On Back and Forward, the Router restores the navigation's `state`, so an entry opted out with `state` stays opted out.

## Page titles

Each page needs its own title, so people can tell pages and browser tabs apart. Give every route a `title`, and use `providePageTitle()` to add your app's name:

```ts
providers: [
  provideRouter(routes),
  provideRouterA11y(),
  providePageTitle('%s | Shop', { untitled: 'Shop' }),
];

// { path: 'orders', title: 'Orders' } → "Orders | Shop"
```

In development, `provideRouterA11y()` logs a warning when a new page has the same title as the one before it.

## Styling the focused heading

Browsers show a focus ring on a programmatically focused heading only when the last input was the keyboard, if your styles use `:focus-visible`. The focused element carries `data-ngbr-route-focused` until it loses focus:

```css
[data-ngbr-route-focused]:focus-visible {
  outline: 2px solid currentColor;
  outline-offset: 4px;
}
```

## With other Router features

- `withInMemoryScrolling({ scrollPositionRestoration: 'enabled' })` works with it. Focus moves without scrolling on Back and Forward, so the Router's restored position stands.
- `withViewTransitions()` works with it. Focus moves after the new view has rendered.
- `withExperimentalPlatformNavigation()`: the browser can reset focus to `<body>` when the navigation finishes. The add-on puts focus back on the target once if that happens.
- On the server it does nothing.

## Checking it

[a11y-devtools](https://ngbracket.com/tools/a11y-devtools) reports focus lost to `<body>` after a route change (`ngbr/focus-lost-on-navigation`) and routes that share a page title (`ngbr/duplicate-page-title`). Run it with `--navigation` before and after adding this package.

The package moves focus and writes to a live region. What a screen reader says depends on the screen reader, the browser and their settings, so try your app with one.

## Licence

MIT
