const TEXT_TYPES = new Set(['', 'text', 'search', 'email', 'url', 'password', 'tel', 'number']);

/** Focused text field with a value. Textareas keep their own Escape. */
export function escapeClearTarget(el: EventTarget | null): HTMLInputElement | null {
  if (!(el instanceof HTMLInputElement)) return null;
  if (!TEXT_TYPES.has(el.type) || el.disabled || el.readOnly) return null;
  if (el.dataset.escapeClear === 'off' || !el.value) return null;
  return el;
}

function clearNativeInput(el: HTMLInputElement) {
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  set?.call(el, '');
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

/** Window capture: runs before a dialog's dismiss listener. Empty field does nothing. */
export function onEscapeClearsField(event: KeyboardEvent) {
  if (event.key !== 'Escape' || event.defaultPrevented) return;
  const el = escapeClearTarget(document.activeElement);
  if (!el) return;
  event.preventDefault();
  clearNativeInput(el);
}

let installed = false;

export function installEscapeClearsField() {
  if (installed) return;
  installed = true;
  window.addEventListener('keydown', onEscapeClearsField, true);
}
