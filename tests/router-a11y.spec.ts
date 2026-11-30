/**
 * provideRouterA11y() against the real Angular Router in a zoneless TestBed.
 * Components are JIT-compiled and written without decorators, so the suite
 * needs no Angular build step.
 */
import '@angular/compiler';
import { Location } from '@angular/common';
import { provideLocationMocks } from '@angular/common/testing';
import {
  Component,
  ElementRef,
  ViewEncapsulation,
  PLATFORM_ID,
  PendingTasks,
  afterNextRender,
  inject,
  signal,
} from '@angular/core';
import { TestBed, getTestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { Router, type Routes, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  ANNOUNCER_ATTRIBUTE,
  FOCUSED_TARGET_ATTRIBUTE,
  type RouterA11yOptions,
  provideRouterA11y,
} from '../src';

beforeAll(() => {
  getTestBed().initTestEnvironment(BrowserTestingModule, platformBrowserTesting(), {
    teardown: { destroyAfterEach: true },
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  document.title = '';
});

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const Home = Component({
  template: `<main><h1>Home</h1><a href="/orders" id="orders-link">Orders</a><input id="search" aria-label="Search"></main>`,
})(class {});

const Orders = Component({
  template: `<main><h1>Orders</h1><p>3 orders</p></main>`,
})(class {});

const NoHeading = Component({
  template: `<main><p>Nothing here</p></main>`,
})(class {});

const NoMain = Component({
  template: `<div><h1>Bare page</h1></div>`,
})(class {});

const Marked = Component({
  template: `<main><header><h2 ngbrRouteFocus>Account header</h2></header><h1>Account</h1></main>`,
})(class {});

const FocusesItself = Component({
  template: `<main><h1>Edit</h1><input id="name" aria-label="Name"></main>`,
})(
  class {
    constructor() {
      const host = inject(ElementRef<HTMLElement>);
      afterNextRender(() => host.nativeElement.querySelector('input')?.focus());
    }
  },
);

const LateHeading = Component({
  template: `<main>@if (loaded()) {<h1>Report</h1>} @else {<p>Loading</p>}</main>`,
})(
  class {
    loaded = signal(false);
    constructor() {
      void inject(PendingTasks).run(async () => {
        await sleep(40);
        this.loaded.set(true);
      });
    }
  },
);

const Removable = Component({
  template: `<main><h1>Basket</h1>@if (show()) {<button id="remove" type="button" (click)="show.set(false)">Remove</button>}</main>`,
})(
  class {
    show = signal(true);
  },
);

const SlowHeading = Component({
  template: `<main>@if (loaded()) {<h1>Slow report</h1>} @else {<p>Loading</p>}</main>`,
})(
  class {
    loaded = signal(false);
    constructor() {
      void inject(PendingTasks).run(async () => {
        await sleep(80);
        this.loaded.set(true);
      });
    }
  },
);

const NeverLoads = Component({
  template: `<main><p>Loading</p></main>`,
})(
  class {
    constructor() {
      void inject(PendingTasks).run(() => sleep(2000));
    }
  },
);

const Item = Component({
  template: `<main><h1>Item</h1></main>`,
})(class {});

const WithHeader = Component({
  template: `<header><button id="menu-trigger" type="button">Menu</button></header><main><h1>Help</h1></main>`,
})(
  class {
    constructor() {
      // Stands in for a menu that returns focus to its trigger on close.
      const host = inject(ElementRef<HTMLElement>);
      afterNextRender({ write: () => host.nativeElement.querySelector('#menu-trigger')?.focus() });
    }
  },
);

const ShadowField = Component({
  selector: 'test-shadow-field',
  encapsulation: ViewEncapsulation.ShadowDom,
  template: `<input id="shadow-input" aria-label="Name">`,
})(
  class {
    constructor() {
      const host = inject(ElementRef<HTMLElement>);
      afterNextRender(() =>
        (host.nativeElement.shadowRoot?.querySelector('input') as HTMLInputElement | null)?.focus(),
      );
    }
  },
);

const ShadowPage = Component({
  imports: [ShadowField],
  template: `<main><h1>Shadow form</h1><test-shadow-field /></main>`,
})(class {});

const Untitled = Component({
  template: `<main><h1>Untitled</h1></main>`,
})(class {});

const routes: Routes = [
  { path: '', component: Home, title: 'Home' },
  { path: 'orders', component: Orders, title: 'Orders' },
  { path: 'empty', component: NoHeading, title: 'Empty' },
  { path: 'bare', component: NoMain, title: 'Bare page' },
  { path: 'account', component: Marked, title: 'Account' },
  { path: 'edit', component: FocusesItself, title: 'Edit' },
  { path: 'report', component: LateHeading, title: 'Report' },
  { path: 'basket', component: Removable, title: 'Basket' },
  { path: 'same-title', component: Untitled, title: 'Home' },
  { path: 'slow', component: SlowHeading, title: 'Slow report' },
  { path: 'never', component: NeverLoads, title: 'Never' },
  { path: 'item/:id', component: Item, title: 'Item' },
  { path: 'help', component: WithHeader, title: 'Help' },
  { path: 'shadow', component: ShadowPage, title: 'Shadow form' },
  {
    path: 'settings',
    data: { routeFocus: false },
    children: [
      { path: 'profile', component: Orders, title: 'Profile settings' },
      { path: 'billing', component: Orders, title: 'Profile settings' },
    ],
  },
];

async function setup(options: RouterA11yOptions = {}, extraProviders: unknown[] = []) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter(routes),
      provideLocationMocks(),
      provideRouterA11y({ waitForTargetMs: 200, ...options }),
      ...(extraProviders as never[]),
    ],
  });
  const harness = await RouterTestingHarness.create('/');
  // Bootstrap normally does this; it makes Back and Forward navigate.
  TestBed.inject(Router).setUpLocationChangeListener();
  await settle(harness);
  return harness;
}

/** Wait for rendering, the add-on's after-render work and its follow-up timer. */
async function settle(harness: RouterTestingHarness) {
  await harness.fixture.whenStable();
  await sleep(10);
}

async function go(harness: RouterTestingHarness, url: string, state?: Record<string, unknown>) {
  await TestBed.inject(Router).navigateByUrl(url, state ? { state } : {});
  await settle(harness);
}

/** What the live region says once its write delay has passed. */
async function announced(): Promise<string | null> {
  await sleep(130);
  return document.querySelector(`[${ANNOUNCER_ATTRIBUTE}]`)?.textContent ?? null;
}

function focused(): Element | null {
  return document.activeElement;
}

/** The focused element as "TAG text", so focus left on <body> can't pass for a heading. */
function focusedLabel(): string {
  const el = document.activeElement;
  return el ? `${el.tagName} ${el.textContent?.trim() ?? ''}` : 'none';
}

describe('provideRouterA11y: where focus goes', () => {
  it('leaves focus alone on the first navigation', async () => {
    await setup();
    expect(focused()).toBe(document.body);
    expect(await announced()).toBeNull();
  });

  it('moves focus to the new page heading after a route change', async () => {
    const harness = await setup();
    (document.querySelector('#orders-link') as HTMLElement).focus();

    await go(harness, '/orders');

    const heading = document.querySelector('h1')!;
    expect(heading.textContent).toBe('Orders');
    expect(focused()).toBe(heading);
    expect(heading.getAttribute('tabindex')).toBe('-1');
    expect(heading.hasAttribute(FOCUSED_TARGET_ATTRIBUTE)).toBe(true);
  });

  it('does not announce when focus moved to the heading', async () => {
    const harness = await setup();
    await go(harness, '/orders');
    expect(await announced()).not.toBe('Orders');
  });

  it('removes the tabindex it added once the heading loses focus', async () => {
    const harness = await setup();
    await go(harness, '/orders');
    const heading = document.querySelector('h1')!;

    heading.blur();
    await sleep(0);

    expect(heading.hasAttribute('tabindex')).toBe(false);
    expect(heading.hasAttribute(FOCUSED_TARGET_ATTRIBUTE)).toBe(false);
  });

  it('prefers an element marked ngbrRouteFocus', async () => {
    const harness = await setup();
    await go(harness, '/account');
    expect(focusedLabel()).toBe('H2 Account header');
  });

  it("focuses the main region in 'main' mode", async () => {
    const harness = await setup({ focus: 'main' });
    await go(harness, '/orders');
    expect(focused()?.tagName).toBe('MAIN');
  });

  it('falls back to the main region when the page has no h1', async () => {
    const harness = await setup();
    await go(harness, '/empty');
    expect(focused()?.tagName).toBe('MAIN');
  });

  it('uses the first h1 when the page has no main region', async () => {
    const harness = await setup();
    await go(harness, '/bare');
    expect(focusedLabel()).toBe('H1 Bare page');
  });

  it('waits for a heading that renders after the app settles', async () => {
    const harness = await setup();
    await go(harness, '/report');
    await sleep(60);
    expect(focusedLabel()).toBe('H1 Report');
  });

  it('leaves focus where the new page put it', async () => {
    const harness = await setup();
    await go(harness, '/edit');
    expect(focused()?.id).toBe('name');
    expect(await announced()).toBeNull();
  });

  it('leaves focus alone when only the query string changes', async () => {
    const harness = await setup();
    const search = document.querySelector('#search') as HTMLInputElement;
    search.focus();

    await go(harness, '/?q=boots');

    expect(focused()).toBe(search);
    expect(await announced()).toBeNull();
  });

  it('leaves focus alone when only the fragment changes', async () => {
    const harness = await setup();
    const search = document.querySelector('#search') as HTMLInputElement;
    search.focus();

    await go(harness, '/#results');

    expect(focused()).toBe(search);
  });

  it('scrolls to the target on a link navigation and keeps the scroll position on Back', async () => {
    const harness = await setup();
    const focusSpy = vi.spyOn(HTMLElement.prototype, 'focus');

    await go(harness, '/orders');
    expect(focusSpy).toHaveBeenLastCalledWith({ preventScroll: false });

    await go(harness, '/empty');
    TestBed.inject(Location).back();
    await settle(harness);

    expect(focusedLabel()).toBe('H1 Orders');
    expect(focusSpy).toHaveBeenLastCalledWith({ preventScroll: true });
  });
});

describe('provideRouterA11y: timing', () => {
  it('still focuses the heading when the page changes its query string while loading', async () => {
    const harness = await setup();
    const router = TestBed.inject(Router);
    void router.navigateByUrl('/slow');
    // The page has rendered and is waiting for its heading.
    await sleep(20);
    await router.navigateByUrl('/slow?page=1');
    await settle(harness);
    await sleep(120);

    expect(focusedLabel()).toBe('H1 Slow report');
  });

  it('leaves focus alone if the user moves it while the heading is loading', async () => {
    const harness = await setup({ waitForTargetMs: 500 });
    void TestBed.inject(Router).navigateByUrl('/slow');
    await sleep(20);
    const outside = document.createElement('button');
    document.body.appendChild(outside);
    outside.focus();
    await sleep(150);

    expect(focused()).toBe(outside);
    outside.remove();
    await settle(harness);
  });

  it('focuses main when the heading never arrives within waitForTargetMs', async () => {
    const harness = await setup({ waitForTargetMs: 100 });
    await TestBed.inject(Router).navigateByUrl('/never');
    await sleep(200);

    expect(focused()?.tagName).toBe('MAIN');
    await settle(harness);
  });

  it('handles a route change that renders nothing new', async () => {
    const harness = await setup();
    await go(harness, '/item/1');
    const outside = document.createElement('button');
    document.body.appendChild(outside);
    outside.focus();

    await go(harness, '/item/2');
    await sleep(150);

    expect(focusedLabel()).toBe('H1 Item');
    outside.remove();
  });

  it('the latest of two quick page changes wins', async () => {
    const harness = await setup();
    const router = TestBed.inject(Router);
    void router.navigateByUrl('/slow');
    await sleep(5);
    await router.navigateByUrl('/orders');
    await settle(harness);
    await sleep(150);

    expect(focusedLabel()).toBe('H1 Orders');
  });

  it('moves focus past a menu trigger that took focus back outside main', async () => {
    const harness = await setup();
    await go(harness, '/help');
    expect(focusedLabel()).toBe('H1 Help');
  });

  it('falls back to main, and announces nothing extra, when the heading will not take focus', async () => {
    const harness = await setup();
    const original = HTMLElement.prototype.focus;
    vi.spyOn(HTMLElement.prototype, 'focus').mockImplementation(function (this: HTMLElement, opts) {
      if (this.tagName !== 'H1') original.call(this, opts);
    });

    await go(harness, '/orders');

    expect(focused()?.tagName).toBe('MAIN');
    expect(document.querySelector('h1')!.hasAttribute('tabindex')).toBe(false);
  });

  it('announces the title when nothing will take focus', async () => {
    const harness = await setup();
    vi.spyOn(HTMLElement.prototype, 'focus').mockImplementation(() => {});

    await go(harness, '/orders');

    expect(await announced()).toBe('Orders');
  });

  it('keeps the tabindex while focus is only away from the window', async () => {
    const harness = await setup();
    await go(harness, '/orders');
    const heading = document.querySelector('h1')!;

    // Switching windows fires focusout, but the heading stays the active element.
    heading.dispatchEvent(new FocusEvent('focusout'));
    await sleep(0);

    expect(focused()).toBe(heading);
    expect(heading.getAttribute('tabindex')).toBe('-1');
  });

  it('falls back to main when a marked element will not take focus', async () => {
    const harness = await setup();
    const original = HTMLElement.prototype.focus;
    vi.spyOn(HTMLElement.prototype, 'focus').mockImplementation(function (this: HTMLElement, opts) {
      if (!this.hasAttribute('ngbrroutefocus')) original.call(this, opts);
    });

    await go(harness, '/account');

    expect(focused()?.tagName).toBe('MAIN');
  });

  it('leaves focus on a field the page focused inside a shadow root', async () => {
    const harness = await setup();
    await go(harness, '/shadow');

    expect(focused()?.tagName).toBe('TEST-SHADOW-FIELD');
    expect(focused()?.shadowRoot?.activeElement?.id).toBe('shadow-input');
  });
});

describe('provideRouterA11y: opting out', () => {
  it('leaves focus alone on a route with data { routeFocus: false }', async () => {
    const harness = await setup();
    const search = document.querySelector('#search') as HTMLInputElement;
    search.focus();

    await go(harness, '/settings/profile');

    expect(focused()).not.toBe(document.querySelector('h1'));
  });

  it('announces the title on an opted-out route when the title changed', async () => {
    const harness = await setup();
    await go(harness, '/settings/profile');
    expect(await announced()).toBe('Profile settings');
  });

  it('stays quiet on an opted-out route when the title did not change', async () => {
    const harness = await setup();
    await go(harness, '/settings/profile');
    await announced();
    document.querySelector(`[${ANNOUNCER_ATTRIBUTE}]`)!.textContent = '';

    await go(harness, '/settings/billing');

    expect(await announced()).toBe('');
  });

  it('leaves focus alone for a navigation started with state { routeFocus: false }', async () => {
    const harness = await setup();
    await go(harness, '/orders', { routeFocus: false });
    expect(focused()).toBe(document.body);
    expect(await announced()).toBe('Orders');
  });
});

describe('provideRouterA11y: announcing', () => {
  it('announces the title instead when focus is off', async () => {
    const harness = await setup({ focus: false });
    await go(harness, '/orders');
    expect(focused()).toBe(document.body);
    expect(await announced()).toBe('Orders');
  });

  it("announces every page change with announce: 'always'", async () => {
    const harness = await setup({ announce: 'always' });
    await go(harness, '/orders');
    expect(focusedLabel()).toBe('H1 Orders');
    expect(await announced()).toBe('Orders');
  });

  it('never announces with announce: false', async () => {
    const harness = await setup({ focus: false, announce: false });
    await go(harness, '/orders');
    expect(await announced()).toBeNull();
  });

  it('uses the announcement option for the text', async () => {
    const harness = await setup({ focus: false, announcement: (page) => `Navigated to ${page}` });
    await go(harness, '/orders');
    expect(await announced()).toBe('Navigated to Orders');
  });

  it('puts the live region on body as a polite, atomic region', async () => {
    const harness = await setup({ focus: false });
    await go(harness, '/orders');
    const region = document.querySelector(`[${ANNOUNCER_ATTRIBUTE}]`)!;
    expect(region.parentElement).toBe(document.body);
    expect(region.getAttribute('aria-live')).toBe('polite');
    expect(region.getAttribute('aria-atomic')).toBe('true');
  });

  it('stops listening when the app is destroyed', async () => {
    const disconnect = vi.spyOn(MutationObserver.prototype, 'disconnect');
    const remove = vi.spyOn(document, 'removeEventListener');
    await setup();

    TestBed.resetTestingModule();

    expect(disconnect).toHaveBeenCalled();
    expect(remove.mock.calls.some(([type]) => type === 'focusin')).toBe(true);
  });

  it('removes the live region when the app is destroyed', async () => {
    const harness = await setup({ focus: false });
    await go(harness, '/orders');
    await announced();

    TestBed.resetTestingModule();

    expect(document.querySelector(`[${ANNOUNCER_ATTRIBUTE}]`)).toBeNull();
  });
});

describe('provideRouterA11y: lost focus', () => {
  it('moves focus to the page heading when the focused element is removed', async () => {
    const harness = await setup();
    await go(harness, '/basket');
    const button = document.querySelector('#remove') as HTMLButtonElement;
    button.focus();

    button.click();
    await settle(harness);
    await sleep(200);

    expect(document.querySelector('#remove')).toBeNull();
    expect(focusedLabel()).toBe('H1 Basket');
  });

  it('leaves focus on body with restoreLostFocus: false', async () => {
    const harness = await setup({ restoreLostFocus: false });
    await go(harness, '/basket');
    const button = document.querySelector('#remove') as HTMLButtonElement;
    button.focus();

    button.click();
    await settle(harness);
    await sleep(200);

    expect(focused()).toBe(document.body);
  });

  it('does not step in when something else takes focus within the grace period', async () => {
    const harness = await setup();
    await go(harness, '/basket');
    const button = document.querySelector('#remove') as HTMLButtonElement;
    button.focus();

    button.click();
    await settle(harness);
    const heading = document.querySelector('h1') as HTMLElement;
    const other = document.createElement('button');
    document.body.appendChild(other);
    other.focus();
    await sleep(200);

    expect(focused()).toBe(other);
    expect(heading.hasAttribute(FOCUSED_TARGET_ATTRIBUTE)).toBe(false);
    other.remove();
  });
});

describe('provideRouterA11y: page titles in development', () => {
  it('warns once when a new page has the same title as the one before', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const harness = await setup();

    await go(harness, '/same-title');
    await go(harness, '/');
    await go(harness, '/same-title');

    const ours = warn.mock.calls.filter(([message]) => String(message).includes('router-a11y'));
    expect(ours).toHaveLength(2);
    expect(String(ours[0][0])).toContain('/same-title has the same page title');
  });
});

describe('provideRouterA11y: on the server', () => {
  it('does nothing', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideRouterA11y(),
        { provide: PLATFORM_ID, useValue: 'server' },
      ],
    });
    const harness = await RouterTestingHarness.create('/');
    await go(harness, '/orders');

    expect(focused()).toBe(document.body);
    expect(document.querySelector(`[${ANNOUNCER_ATTRIBUTE}]`)).toBeNull();
  });
});
