/**
 * Finding and focusing the element a new page should start on. Plain DOM, no
 * Angular, so it can be tested and reused on its own.
 */
import type { ResolvedRouterA11yOptions } from './options.js';

/**
 * Put this attribute on the element focus should land on after a route change,
 * such as a page header: `<h1 ngbrRouteFocus>Orders</h1>`. It's a plain
 * attribute, so there's nothing to import. HTML attribute names are
 * case-insensitive, so `ngbrroutefocus` matches too.
 */
export const ROUTE_FOCUS_ATTRIBUTE = 'ngbrRouteFocus';

/**
 * Set on the element the add-on focused, until it loses focus. Use it to style
 * that element, for example `[data-ngbr-route-focused]:focus-visible`.
 */
export const FOCUSED_TARGET_ATTRIBUTE = 'data-ngbr-route-focused';

const NATIVELY_FOCUSABLE =
  'a[href], area[href], button, input, select, textarea, iframe, summary, [contenteditable=""], [contenteditable="true"]';

/** The focused element, looking inside open shadow roots. */
export function deepActiveElement(doc: Document): Element | null {
  let active: Element | null = doc.activeElement;
  while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
  return active;
}

/** True when nothing has focus, so the browser reports `<body>` (or nothing). */
export function focusIsLost(doc: Document): boolean {
  const active = deepActiveElement(doc);
  return !active || active === doc.body || active === doc.documentElement;
}

function usable(el: Element | null): el is HTMLElement {
  return (
    el instanceof HTMLElement &&
    el.isConnected &&
    !el.closest('[hidden], [inert], [aria-hidden="true"]')
  );
}

function first(root: ParentNode, selector: string): HTMLElement | null {
  for (const el of Array.from(root.querySelectorAll(selector))) {
    if (usable(el)) return el;
  }
  return null;
}

/** The first usable main region, ignoring any `ngbrRouteFocus` mark. */
export function findMainRegion(doc: Document, mainSelector: string): HTMLElement | null {
  return first(doc, mainSelector);
}

/**
 * The element focus should go to, or null if the page has none yet.
 * `preferHeading: false` skips the heading step (used for the `'main'` mode and
 * when waiting for a heading has timed out).
 */
export function findFocusTarget(
  doc: Document,
  options: Pick<ResolvedRouterA11yOptions, 'mainSelector' | 'headingSelector'>,
  preferHeading: boolean,
): HTMLElement | null {
  const marked = first(doc, `[${ROUTE_FOCUS_ATTRIBUTE}]`);
  if (marked) return marked;
  const main = first(doc, options.mainSelector);
  if (preferHeading) {
    const heading = first(main ?? doc, options.headingSelector);
    if (heading) return heading;
  }
  return main;
}

/** The name a screen reader user would know the page by. */
export function pageName(doc: Document, headingSelector: string): string {
  const title = doc.title.trim();
  if (title) return title;
  const heading = first(doc, headingSelector)?.textContent?.replace(/\s+/g, ' ').trim();
  if (heading) return heading;
  return doc.location?.pathname ?? '';
}

/** Clean-up for each element the add-on has marked, so a second focus doesn't stack listeners. */
const marked = new WeakMap<HTMLElement, () => void>();

/**
 * Focus `el` and return whether focus landed on it. An element that can't take
 * focus gets `tabindex="-1"` first, and loses it again once focus has moved
 * somewhere else, so a later click inside it doesn't focus it.
 */
export function focusElement(el: HTMLElement, preventScroll: boolean): boolean {
  const doc = el.ownerDocument;
  if (!marked.has(el)) {
    const added = !el.hasAttribute('tabindex') && !el.matches(NATIVELY_FOCUSABLE);
    if (added) el.setAttribute('tabindex', '-1');
    el.setAttribute(FOCUSED_TARGET_ATTRIBUTE, '');
    const cleanup = () => {
      // A cleanup queued before the element was marked again mustn't undo the new mark.
      if (marked.get(el) !== cleanup) return;
      el.removeEventListener('focusout', onFocusOut);
      el.removeAttribute(FOCUSED_TARGET_ATTRIBUTE);
      if (added) el.removeAttribute('tabindex');
      marked.delete(el);
    };
    // Switching windows or tabs also fires focusout, but the element is still
    // the active element afterwards. Clean up only once focus has really moved,
    // or the heading would lose its tabindex and focus with it.
    const onFocusOut = () => {
      setTimeout(() => {
        if (deepActiveElement(doc) !== el) cleanup();
      });
    };
    el.addEventListener('focusout', onFocusOut);
    marked.set(el, cleanup);
  }
  el.focus({ preventScroll });
  if (deepActiveElement(doc) === el) return true;
  // The browser wouldn't focus it (hidden with CSS, for example).
  marked.get(el)?.();
  return false;
}
