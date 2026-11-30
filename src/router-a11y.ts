import { isPlatformBrowser } from '@angular/common';
import {
  ApplicationRef,
  DOCUMENT,
  DestroyRef,
  type EnvironmentProviders,
  Injector,
  PLATFORM_ID,
  afterNextRender,
  inject,
  isDevMode,
  makeEnvironmentProviders,
  provideEnvironmentInitializer,
} from '@angular/core';
import {
  type ActivatedRouteSnapshot,
  NavigationCancel,
  NavigationEnd,
  NavigationError,
  NavigationSkipped,
  NavigationStart,
  Router,
} from '@angular/router';
import { createAnnouncer } from './announcer.js';
import {
  ROUTE_FOCUS_ATTRIBUTE,
  deepActiveElement,
  findFocusTarget,
  findMainRegion,
  focusElement,
  focusIsLost,
  pageName,
} from './focus.js';
import { type ResolvedRouterA11yOptions, type RouterA11yOptions, resolveOptions } from './options.js';

/**
 * Route data key. `data: { routeFocus: false }` on a route (or any of its
 * parents) leaves focus where it is when navigating to it, for example tabs
 * that change the URL.
 */
export const ROUTE_FOCUS_DATA_KEY = 'routeFocus';

/** How long a removed element's focus is given to come back on its own (a dialog returning focus) before the add-on steps in. */
const LOST_FOCUS_GRACE_MS = 150;

/**
 * A route change normally renders, and the page change is handled after that
 * render. When nothing re-renders (a reused component whose template doesn't
 * change), it's handled after this delay instead.
 */
const NO_RENDER_FALLBACK_MS = 100;

interface PendingNavigation {
  /** The Router's navigation id, to match a cancel to its start. */
  id: number;
  /** What had focus when the navigation started: the link that was clicked, usually. */
  focusedAtStart: Element | null;
  /** `'popstate'` for Back and Forward. */
  trigger: string | undefined;
  /** The navigation was started with `state: { routeFocus: false }`. */
  optOut: boolean;
}

/**
 * Moves focus to the new page after each route change, announces the page
 * title when focus stays put, and puts focus back on the page when the focused
 * element is removed. Add it next to `provideRouter()`:
 *
 * ```ts
 * bootstrapApplication(App, {
 *   providers: [provideRouter(routes), provideRouterA11y()],
 * });
 * ```
 *
 * It does nothing on the server, and nothing on the first navigation after the
 * app loads.
 */
export function provideRouterA11y(options: RouterA11yOptions = {}): EnvironmentProviders {
  const resolved = resolveOptions(options);
  return makeEnvironmentProviders([provideEnvironmentInitializer(() => startRouterA11y(resolved))]);
}

function startRouterA11y(options: ResolvedRouterA11yOptions): void {
  if (!isPlatformBrowser(inject(PLATFORM_ID))) return;

  const doc = inject(DOCUMENT);
  const router = inject(Router);
  const injector = inject(Injector);
  const appRef = inject(ApplicationRef);
  const announcer = createAnnouncer(doc);
  const warnedPaths = new Set<string>();

  let pending: PendingNavigation | null = null;
  let lastPath: string | null = null;
  let lastTitle = doc.title;
  /** Bumped on each page change, so one that's been overtaken by the next gives up. */
  let generation = 0;
  /** A page change has been scheduled and hasn't finished yet. */
  let pageChangePending = false;
  /** True from NavigationStart until the navigation's after-render work is done. */
  let busy = false;
  let destroyed = false;

  const subscription = router.events.subscribe((event) => {
    if (event instanceof NavigationStart) {
      busy = true;
      pending = {
        id: event.id,
        focusedAtStart: deepActiveElement(doc),
        trigger: event.navigationTrigger,
        optOut: router.currentNavigation()?.extras.state?.[ROUTE_FOCUS_DATA_KEY] === false,
      };
    } else if (event instanceof NavigationEnd) {
      const navigation = pending?.id === event.id ? pending : null;
      pending = null;
      const path = pathOf(event.urlAfterRedirects);
      const previousPath = lastPath;
      lastPath = path;

      // The first navigation is the page load: the browser already starts at the
      // top. A change to the query string or fragment only is the same page, and
      // mustn't cancel a page change that is still waiting for its heading.
      if (previousPath === null || previousPath === path) {
        afterRenderOrTimeout(() => {
          if (pageChangePending) return;
          lastTitle = doc.title;
          busy = false;
        });
        return;
      }
      const run = ++generation;
      pageChangePending = true;
      const titleBefore = lastTitle;
      afterRenderOrTimeout(
        (rendered) => void handlePageChange(run, navigation, path, titleBefore, rendered),
      );
    } else if (
      event instanceof NavigationCancel ||
      event instanceof NavigationError ||
      event instanceof NavigationSkipped
    ) {
      if (pending?.id === event.id) pending = null;
      if (!pending && !pageChangePending) busy = false;
    }
  });

  /**
   * Run once after the next render, or after a short delay if nothing renders.
   * The callback is told which, so the delayed path can wait for a slow render.
   */
  function afterRenderOrTimeout(callback: (rendered: boolean) => void): void {
    let done = false;
    const once = (rendered: boolean) => {
      if (done || destroyed) return;
      done = true;
      clearTimeout(timer);
      ref.destroy();
      callback(rendered);
    };
    const ref = afterNextRender({ read: () => once(true) }, { injector });
    const timer = setTimeout(() => once(false), NO_RENDER_FALLBACK_MS);
  }

  /**
   * Something other than the add-on has put focus in the new page since the
   * navigation started: an autofocused field, a "Saved" message, or the user.
   * Focus inside the main region counts; focus that went back to a menu
   * trigger in the header doesn't.
   */
  function focusTakenInPage(navigation: PendingNavigation | null): boolean {
    if (focusIsLost(doc)) return false;
    const focused = deepActiveElement(doc);
    if (!focused?.isConnected || focused === navigation?.focusedAtStart) return false;
    const main = doc.querySelector(options.mainSelector);
    // contains() doesn't cross shadow roots, so test the outermost host.
    return main ? main.contains(doc.activeElement) : true;
  }

  async function handlePageChange(
    run: number,
    navigation: PendingNavigation | null,
    path: string,
    titleBefore: string,
    rendered: boolean,
  ): Promise<void> {
    // Nothing had rendered yet when the timer fired. If a render is merely slow,
    // the old page may still be in the DOM, so wait for the app to settle first.
    if (!rendered) {
      await settled();
      if (run !== generation || destroyed) return;
    }
    const optOut = navigation?.optOut === true || routeOptsOut(router.routerState.snapshot.root);
    let pageTookFocus = focusTakenInPage(navigation);

    let moved = false;
    if (!optOut && !pageTookFocus && options.focus !== false) {
      const focusedBeforeWait = deepActiveElement(doc);
      const target = await waitForTarget(run);
      if (run !== generation || destroyed) return;
      // The user, or the page, may have moved focus while we waited. Leave it.
      pageTookFocus = !focusIsLost(doc) && deepActiveElement(doc) !== focusedBeforeWait;
      if (!pageTookFocus && target) {
        moved = focusFirstThatTakes(target, navigation?.trigger === 'popstate');
        if (moved) refocusAfterBrowserReset(run);
      }
    }

    pageChangePending = false;
    const title = doc.title;
    lastTitle = title;
    busy = false;

    if (isDevMode() && !optOut && title === titleBefore && !warnedPaths.has(path)) {
      warnedPaths.add(path);
      console.warn(
        `[@ngbracket/router-a11y] ${path} has the same page title as the page before it ("${title}"). ` +
          'Give each route its own title so people can tell pages apart, for example ' +
          "{ path: 'orders', title: 'Orders' }, and see providePageTitle().",
      );
    }

    const announce =
      options.announce === 'always' ||
      (options.announce === 'fallback' &&
        !moved &&
        !pageTookFocus &&
        !(optOut && title === titleBefore));
    if (announce) announcer.announce(options.announcement(pageName(doc, options.headingSelector)));
  }

  /**
   * Focus the target. If the browser won't focus it (hidden with CSS, for
   * example), try the main region. Returns whether focus landed.
   */
  function focusFirstThatTakes(target: HTMLElement, preventScroll: boolean): boolean {
    if (focusElement(target, preventScroll)) return true;
    const main = findMainRegion(doc, options.mainSelector);
    return main !== null && main !== target && focusElement(main, preventScroll);
  }

  /**
   * The focus target, waiting for the app to settle when the heading isn't
   * there yet (lazy routes, data still loading), up to `waitForTargetMs`.
   */
  async function waitForTarget(run: number): Promise<HTMLElement | null> {
    const preferHeading = options.focus === 'heading';
    const found = findFocusTarget(doc, options, preferHeading);
    if (found && (!preferHeading || isHeadingOrMarked(found))) return found;

    await settled();
    if (run !== generation) return null;
    return findFocusTarget(doc, options, preferHeading);
  }

  /** The app is stable, or `waitForTargetMs` has passed. */
  async function settled(): Promise<void> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([
      appRef.whenStable(),
      new Promise((resolve) => {
        timer = setTimeout(resolve, options.waitForTargetMs);
      }),
    ]);
    clearTimeout(timer);
  }

  function isHeadingOrMarked(el: HTMLElement): boolean {
    return el.hasAttribute(ROUTE_FOCUS_ATTRIBUTE) || el.matches(options.headingSelector);
  }

  /**
   * With the browser Navigation API (`withExperimentalPlatformNavigation()`),
   * the browser can reset focus to `<body>` once the navigation finishes. Put it
   * back once if that happens.
   */
  function refocusAfterBrowserReset(run: number): void {
    const target = deepActiveElement(doc);
    setTimeout(() => {
      if (
        run === generation &&
        !destroyed &&
        focusIsLost(doc) &&
        target instanceof HTMLElement &&
        target.isConnected
      ) {
        focusElement(target, true);
      }
    });
  }

  // Lost focus without a route change: the focused element was removed by a
  // re-render, and nothing put focus anywhere else.
  let lastFocused: Element | null = null;
  let restoreTimer: ReturnType<typeof setTimeout> | undefined;
  const onFocusIn = (event: FocusEvent) => {
    lastFocused = (event.composedPath()[0] as Element | undefined) ?? (event.target as Element);
  };
  const focusWasRemoved = () =>
    !busy && lastFocused !== null && !lastFocused.isConnected && focusIsLost(doc);
  const observer = options.restoreLostFocus
    ? new MutationObserver(() => {
        if (!focusWasRemoved()) return;
        clearTimeout(restoreTimer);
        restoreTimer = setTimeout(() => {
          if (!focusWasRemoved()) return;
          const target = findFocusTarget(doc, options, options.focus !== 'main');
          if (target) focusFirstThatTakes(target, true);
        }, LOST_FOCUS_GRACE_MS);
      })
    : null;
  if (observer) {
    doc.addEventListener('focusin', onFocusIn, true);
    observer.observe(doc.body, { childList: true, subtree: true });
  }

  inject(DestroyRef).onDestroy(() => {
    destroyed = true;
    subscription.unsubscribe();
    observer?.disconnect();
    doc.removeEventListener('focusin', onFocusIn, true);
    clearTimeout(restoreTimer);
    announcer.destroy();
    generation++;
  });
}

/** The URL without its query string and fragment. */
function pathOf(url: string): string {
  return url.split('#')[0].split('?')[0];
}

function routeOptsOut(root: ActivatedRouteSnapshot): boolean {
  for (let route: ActivatedRouteSnapshot | null = root; route; route = route.firstChild) {
    if (route.data[ROUTE_FOCUS_DATA_KEY] === false) return true;
  }
  return false;
}
