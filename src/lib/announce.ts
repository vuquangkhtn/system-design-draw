// App-wide screen-reader announcements (ticket #12). One polite live region
// appended to <body> on first use; `announce()` is the single entry point
// (autosave status, undo/redo and clipboard reports land here later).

export const LIVE_REGION_ID = 'app-live-region'

export function liveRegion(doc: Document = document): HTMLElement {
  let region = doc.getElementById(LIVE_REGION_ID)
  if (!region) {
    region = doc.createElement('div')
    region.id = LIVE_REGION_ID
    region.setAttribute('aria-live', 'polite')
    region.setAttribute('aria-atomic', 'true')
    // Tailwind's sr-only: present to assistive technology, invisible on screen.
    region.className = 'sr-only'
    doc.body.appendChild(region)
  }
  return region
}

export function announce(message: string, doc: Document = document): void {
  const region = liveRegion(doc)
  // Screen readers announce *changes*; a repeated message is cleared first so
  // it re-announces instead of being swallowed.
  if (region.textContent === message) region.textContent = ''
  region.textContent = message
}

/** Clear whatever the live region last announced (e.g. a stale validation
 *  error after the form succeeds). */
export function clearAnnouncement(doc: Document = document): void {
  announce('', doc)
}
