/** A polite live region on `<body>` for page announcements. */

export const ANNOUNCER_ATTRIBUTE = 'data-ngbr-route-announcer';

/** Screen readers miss a region's first change if it's written as the region is created. */
const WRITE_DELAY_MS = 100;

export interface Announcer {
  announce(message: string): void;
  destroy(): void;
}

export function createAnnouncer(doc: Document): Announcer {
  let region: HTMLElement | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function ensureRegion(): HTMLElement {
    if (region?.isConnected) return region;
    region = doc.createElement('div');
    region.setAttribute(ANNOUNCER_ATTRIBUTE, '');
    region.setAttribute('aria-live', 'polite');
    region.setAttribute('aria-atomic', 'true');
    // Visually hidden, still read by screen readers.
    Object.assign(region.style, {
      position: 'absolute',
      width: '1px',
      height: '1px',
      margin: '-1px',
      padding: '0',
      overflow: 'hidden',
      clip: 'rect(0 0 0 0)',
      clipPath: 'inset(50%)',
      whiteSpace: 'nowrap',
      border: '0',
    });
    doc.body.appendChild(region);
    return region;
  }

  return {
    announce(message) {
      const el = ensureRegion();
      clearTimeout(timer);
      // Clear first, so the same title twice in a row is still announced.
      el.textContent = '';
      timer = setTimeout(() => {
        el.textContent = message;
      }, WRITE_DELAY_MS);
    },
    destroy() {
      clearTimeout(timer);
      region?.remove();
      region = null;
    },
  };
}
