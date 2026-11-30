/**
 * Where focus goes after a route change.
 *
 * - `'heading'`: an element marked `ngbrRouteFocus`, else the first `h1` in the
 *   main region, else the main region itself.
 * - `'main'`: an element marked `ngbrRouteFocus`, else the main region.
 * - `false`: focus is never moved. The page title is announced instead
 *   (unless `announce` is also `false`).
 */
export type RouteFocusMode = 'heading' | 'main' | false;

/**
 * When the page title is announced through a polite live region.
 *
 * - `'fallback'`: only when focus wasn't moved to the new page, for example on
 *   a route that opts out or a page with no focus target. When focus moves to
 *   the new page's heading, the screen reader already reads it, and a second
 *   message at the same moment would compete with it.
 * - `'always'`: after every route change, as well as moving focus.
 * - `false`: never.
 */
export type RouteAnnounceMode = 'fallback' | 'always' | false;

export interface RouterA11yOptions {
  /** Where focus goes after a route change. Default `'heading'`. */
  focus?: RouteFocusMode;
  /** When the page title is announced. Default `'fallback'`. */
  announce?: RouteAnnounceMode;
  /**
   * The text announced for a new page. Receives the page name: the document
   * title, else the text of the first `h1`, else the URL path.
   * Default: the page name as it is.
   */
  announcement?: (pageName: string) => string;
  /**
   * Move focus to the page's focus target when the focused element is removed
   * without a route change (an `@if` or `@for` re-render), so focus doesn't
   * drop to `<body>`. Default `true`.
   */
  restoreLostFocus?: boolean;
  /** Selector for the main region. Default `'main, [role="main"]'`. */
  mainSelector?: string;
  /** Selector for the page heading inside the main region. Default `'h1'`. */
  headingSelector?: string;
  /**
   * How long to wait for the focus target to appear when the new page renders
   * it late (lazy or `@defer` content), in milliseconds. After that, focus goes
   * to the main region. Default `1000`.
   */
  waitForTargetMs?: number;
}

/** The options with every default filled in. */
export interface ResolvedRouterA11yOptions {
  focus: RouteFocusMode;
  announce: RouteAnnounceMode;
  announcement: (pageName: string) => string;
  restoreLostFocus: boolean;
  mainSelector: string;
  headingSelector: string;
  waitForTargetMs: number;
}

export const DEFAULT_MAIN_SELECTOR = 'main, [role="main"]';

export function resolveOptions(options: RouterA11yOptions = {}): ResolvedRouterA11yOptions {
  return {
    focus: options.focus ?? 'heading',
    announce: options.announce ?? 'fallback',
    announcement: options.announcement ?? ((pageName) => pageName),
    restoreLostFocus: options.restoreLostFocus ?? true,
    mainSelector: options.mainSelector ?? DEFAULT_MAIN_SELECTOR,
    headingSelector: options.headingSelector ?? 'h1',
    waitForTargetMs: options.waitForTargetMs ?? 1000,
  };
}
