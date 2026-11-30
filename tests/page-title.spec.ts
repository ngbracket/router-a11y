import '@angular/compiler';
import { Component } from '@angular/core';
import { TestBed, getTestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { providePageTitle } from '../src';

beforeAll(() => {
  getTestBed().initTestEnvironment(BrowserTestingModule, platformBrowserTesting(), {
    teardown: { destroyAfterEach: true },
  });
});

afterEach(() => {
  document.title = '';
});

const Page = Component({ template: `<main><h1>Page</h1></main>` })(class {});

const routes = [
  { path: '', component: Page, title: 'Home' },
  { path: 'orders', component: Page, title: 'Orders' },
  { path: 'untitled', component: Page },
];

async function titleAfter(url: string, providers: unknown[]): Promise<string> {
  TestBed.configureTestingModule({ providers: [provideRouter(routes), ...(providers as never[])] });
  const harness = await RouterTestingHarness.create('/');
  await TestBed.inject(Router).navigateByUrl(url);
  await harness.fixture.whenStable();
  return document.title;
}

describe('providePageTitle', () => {
  it('puts the route title into the template', async () => {
    expect(await titleAfter('/orders', [providePageTitle('%s | Shop')])).toBe('Orders | Shop');
  });

  it('replaces every %s', async () => {
    expect(await titleAfter('/orders', [providePageTitle('%s (%s)')])).toBe('Orders (Orders)');
  });

  it('takes a function', async () => {
    expect(
      await titleAfter('/orders', [providePageTitle((page) => `Shop: ${page.toUpperCase()}`)]),
    ).toBe('Shop: ORDERS');
  });

  it('uses the untitled option for a route with no title', async () => {
    expect(await titleAfter('/untitled', [providePageTitle('%s | Shop', { untitled: 'Shop' })])).toBe(
      'Shop',
    );
  });

  it('keeps the previous title for a route with no title and no untitled option', async () => {
    expect(await titleAfter('/untitled', [providePageTitle('%s | Shop')])).toBe('Home | Shop');
  });
});
