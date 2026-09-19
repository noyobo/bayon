/**
 * Menu flash: briefly light the toolbar/menu control that owns a shortcut.
 * Spec: angkorgit-frontend § Visual — not locate (`animate-locate` / Diff flashLines).
 */
export function flashMenu(id: string): void {
  if (typeof document === 'undefined') return;
  if (document.documentElement.classList.contains('reduce-motion')) return;
  const el = document.querySelector<HTMLElement>(`[data-menu-flash="${CSS.escape(id)}"]`);
  if (!el) return;
  el.classList.remove('animate-menu-flash');
  void el.offsetWidth;
  el.classList.add('animate-menu-flash');
  el.addEventListener('animationend', () => el.classList.remove('animate-menu-flash'), {
    once: true,
  });
}
