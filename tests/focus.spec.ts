import { afterEach, describe, expect, it, vi } from 'vitest';
import { FOCUSED_TARGET_ATTRIBUTE, focusElement } from '../src/focus';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

afterEach(() => {
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('focusElement', () => {
  it('adds one focusout listener however often the same element is focused', () => {
    const heading = document.body.appendChild(document.createElement('h1'));
    const add = vi.spyOn(heading, 'addEventListener');

    focusElement(heading, false);
    focusElement(heading, false);
    focusElement(heading, false);

    expect(add.mock.calls.filter(([type]) => type === 'focusout')).toHaveLength(1);
  });

  it('returns whether focus landed', () => {
    const heading = document.body.appendChild(document.createElement('h1'));
    expect(focusElement(heading, false)).toBe(true);

    const stubborn = document.body.appendChild(document.createElement('h2'));
    vi.spyOn(stubborn, 'focus').mockImplementation(() => {});
    expect(focusElement(stubborn, false)).toBe(false);
    expect(stubborn.hasAttribute('tabindex')).toBe(false);
    expect(stubborn.hasAttribute(FOCUSED_TARGET_ATTRIBUTE)).toBe(false);
  });

  it('keeps its tabindex when focus leaves and comes back within the same tick', async () => {
    const heading = document.body.appendChild(document.createElement('h1'));
    const other = document.body.appendChild(document.createElement('button'));
    focusElement(heading, false);

    other.focus();
    focusElement(heading, false);
    await sleep(0);

    expect(document.activeElement).toBe(heading);
    expect(heading.getAttribute('tabindex')).toBe('-1');
  });

  it('leaves a tabindex the element already had', async () => {
    const region = document.body.appendChild(document.createElement('section'));
    region.setAttribute('tabindex', '0');
    const other = document.body.appendChild(document.createElement('button'));

    focusElement(region, false);
    other.focus();
    await sleep(0);

    expect(region.getAttribute('tabindex')).toBe('0');
    expect(region.hasAttribute(FOCUSED_TARGET_ATTRIBUTE)).toBe(false);
  });
});
