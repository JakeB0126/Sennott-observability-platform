import { vi } from 'vitest';

// jsdom does not implement dialog methods. Native focus and modal behavior are checked in Chrome.
export function enableDesktopDialog() {
  vi.stubGlobal('matchMedia', () => ({matches:false,addEventListener(){},removeEventListener(){}}));
  const dialog = HTMLDialogElement.prototype;
  dialog.show = function () { this.open = true; };
  dialog.close = function () { this.open = false; };
}
