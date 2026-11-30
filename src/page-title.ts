import { type EnvironmentProviders, inject, makeEnvironmentProviders } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { type RouterStateSnapshot, TitleStrategy } from '@angular/router';

export interface PageTitleOptions {
  /**
   * The title for a route with no `title` of its own. Without it, such a route
   * keeps the previous page's title, which is the Router's default behaviour.
   */
  untitled?: string;
}

/**
 * Builds each page's document title from the route's `title` and a template,
 * so every page starts with its own name and ends with the app's:
 *
 * ```ts
 * providePageTitle('%s | Shop', { untitled: 'Shop' })
 * // { path: 'orders', title: 'Orders' } → "Orders | Shop"
 * ```
 *
 * `%s` is replaced with the route's title. Pass a function for anything else.
 * It replaces the Router's `TitleStrategy`, so don't provide another one.
 */
export function providePageTitle(
  template: string | ((pageTitle: string) => string),
  options: PageTitleOptions = {},
): EnvironmentProviders {
  const format =
    typeof template === 'string' ? (page: string) => template.split('%s').join(page) : template;
  return makeEnvironmentProviders([
    {
      provide: TitleStrategy,
      useFactory: () => new TemplatePageTitleStrategy(inject(Title), format, options.untitled),
    },
  ]);
}

class TemplatePageTitleStrategy extends TitleStrategy {
  private readonly title: Title;
  private readonly format: (pageTitle: string) => string;
  private readonly untitled: string | undefined;

  constructor(title: Title, format: (pageTitle: string) => string, untitled: string | undefined) {
    super();
    this.title = title;
    this.format = format;
    this.untitled = untitled;
  }

  override updateTitle(snapshot: RouterStateSnapshot): void {
    const page = this.buildTitle(snapshot);
    if (page !== undefined) this.title.setTitle(this.format(page));
    else if (this.untitled !== undefined) this.title.setTitle(this.untitled);
  }
}
