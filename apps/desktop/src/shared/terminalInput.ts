/** The xterm input owns terminal chords; panel header buttons remain ordinary controls. */
export function isTerminalInput(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('.xterm') !== null;
}

export function terminalOwnsEditKey(event: { ctrlKey: boolean; metaKey: boolean }): boolean {
  return event.ctrlKey && !event.metaKey;
}
