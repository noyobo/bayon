import {
  applyAccent,
  applyTheme,
  Button,
  ContextMenu,
  cn,
  DropdownMenuItem,
  Hint,
  Kbd,
  Spinner,
  TabStrip,
} from '@bayon/design-system';
import { FocusProvider, useAppUncontrolledFocus } from '@bayon/design-system/focus';
import { FitAddon } from '@xterm/addon-fit';
import { Terminal } from '@xterm/xterm';
import { ClipboardPaste, Copy, Eraser, Plus, TextSelect, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import '@xterm/xterm/css/xterm.css';
import { demoCloseTabsScenario } from '@/core/demo';
import { ipc, isTauri, listen } from '@/core/ipc';
import { logger } from '@/core/logger';
import { useRepo } from '@/features/repository/store';
import { useSettings } from '@/features/settings/store';
import { CLOSE_TERMINAL_TAB_EVENT } from '@/features/ui/closeCommand';
import { useUi } from '@/features/ui/store';
import { copyToClipboard } from '@/shared/opFeedback';
import { useShortcuts } from '@/shared/useShortcuts';
import { isMac, modKey } from '@/shared/utils';
import { altArrowSequence } from './keys';
import {
  addTab,
  applyThemeToAllSessions,
  createTabId,
  getRepoTabs,
  getTab,
  needsTerminalOpen,
  removeTab,
  type TerminalSession,
  type TerminalTab,
} from './sessions';
import { isDocumentDark, TERMINAL_MINIMUM_CONTRAST_RATIO, terminalThemeFromTokens } from './theme';

function newSession(): TerminalSession {
  const container = document.createElement('div');
  container.style.width = '100%';
  container.style.height = '100%';
  const terminal = new Terminal({
    fontFamily: "'JetBrains Mono', monospace",
    fontSize: 12,
    cursorBlink: true,
    scrollback: 5000,
    minimumContrastRatio: TERMINAL_MINIMUM_CONTRAST_RATIO,
    theme: terminalThemeFromTokens(),
  });
  const fit = new FitAddon();
  terminal.loadAddon(fit);
  return {
    terminal,
    fit,
    container,
    termId: null,
    unlisteners: [],
    killed: false,
    exited: false,
    ready: false,
  };
}

function markReady(session: TerminalSession, onReady?: () => void): void {
  if (session.ready) return;
  session.ready = true;
  onReady?.();
}

/** Demo-only: hold the starting veil long enough to review (#112). */
const DEMO_SHELL_WARMUP_MS = 1800;

function altArrowHandler(send: (data: string) => void): (event: KeyboardEvent) => boolean {
  return (event) => {
    const sequence = altArrowSequence(event);
    if (sequence === null) return true;
    send(sequence);
    return false;
  };
}

function spawnShell(session: TerminalSession, repoPath: string, onReady?: () => void): void {
  const { terminal } = session;
  if (!isTauri()) {
    const echo = (data: string) => {
      if (!session.ready) return;
      if (data === '\r') terminal.write('\r\n$ ');
      else if (data === '\x7f') terminal.write('\b \b');
      else terminal.write(data);
    };
    terminal.onData(echo);
    terminal.attachCustomKeyEventHandler(altArrowHandler(echo));
    window.setTimeout(() => {
      if (session.killed) return;
      terminal.writeln('Bayon demo terminal — PTY available in the desktop app.');
      terminal.write('$ ');
      markReady(session, onReady);
    }, DEMO_SHELL_WARMUP_MS);
    return;
  }
  void (async () => {
    const t0 = performance.now();
    let firstData = true;
    try {
      const id = await ipc.termCreate(repoPath, terminal.cols, terminal.rows, isDocumentDark());
      const createMs = Math.round(performance.now() - t0);
      if (session.killed) {
        void ipc.termKill(id);
        return;
      }
      session.termId = id;
      const listenStart = performance.now();
      const dataUnlisten = await listen(`term-data-${id}`, (payload) => {
        if (firstData) {
          firstData = false;
          void logger.perf('term.ui.first_data', {
            id,
            ms: Math.round(performance.now() - t0),
            createMs,
          });
          markReady(session, onReady);
        }
        terminal.write((payload as { data: string }).data);
      });
      if (session.killed) {
        dataUnlisten();
        return;
      }
      session.unlisteners.push(dataUnlisten);
      const exitUnlisten = await listen(`term-exit-${id}`, () => {
        session.exited = true;
        markReady(session, onReady);
        terminal.writeln('\r\n[process exited]');
      });
      if (session.killed) {
        exitUnlisten();
        return;
      }
      session.unlisteners.push(exitUnlisten);
      const listenMs = Math.round(performance.now() - listenStart);
      void logger.perf('term.ui.spawn', {
        id,
        createMs,
        listenMs,
        totalMs: Math.round(performance.now() - t0),
        cols: terminal.cols,
        rows: terminal.rows,
      });
      const send = (data: string) => void ipc.termWrite(id, data);
      terminal.onData(send);
      terminal.attachCustomKeyEventHandler(altArrowHandler(send));
      terminal.onResize(({ cols, rows }) => void ipc.termResize(id, cols, rows));
    } catch (error) {
      if (session.killed) return;
      session.exited = true;
      markReady(session, onReady);
      void logger.perf('term.ui.spawn_error', {
        ms: Math.round(performance.now() - t0),
        error: String((error as { message?: string }).message ?? error),
      });
      terminal.writeln(
        `\r\n[could not start shell: ${(error as { message?: string }).message ?? error}]`,
      );
    }
  })();
}

function StartingVeil({ visible }: { visible: boolean }) {
  if (!visible) return null;
  return (
    <div
      className={cn(
        'pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-3',
        'bg-chrome-surface-80 backdrop-blur-veil animate-fade-in',
      )}
      role="status"
      aria-live="polite"
      aria-label="Starting shell"
    >
      <Spinner className="size-5 text-primary" />
      <p className="text-xs text-muted">Starting shell…</p>
      <div className="relative h-0.5 w-36 overflow-hidden rounded-pill bg-border" aria-hidden>
        <div className="terminal-indeterminate absolute inset-y-0 w-1/3 rounded-pill bg-primary" />
      </div>
    </div>
  );
}

export function TerminalPanel() {
  return (
    <FocusProvider targetDocument={document}>
      <TerminalPanelBody />
    </FocusProvider>
  );
}

function TerminalPanelBody() {
  const uncontrolledFocus = useAppUncontrolledFocus();
  const repoPath = useRepo((s) => s.repo?.path ?? null);
  const toggleTerminal = useUi((s) => s.toggleTerminal);
  const theme = useSettings((s) => s.theme);
  const accent = useSettings((s) => s.accent);
  const customAccent = useSettings((s) => s.customAccent);
  const hostRef = useRef<HTMLDivElement>(null!);
  const panelRef = useRef<HTMLDivElement>(null!);
  const tabRowRef = useRef<HTMLDivElement>(null);
  const [availableWidth, setAvailableWidth] = useState(0);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const [tabs, setTabs] = useState<TerminalTab[]>([]);
  const [showHints, setShowHints] = useState(false);
  const [menu, setMenu] = useState<{ x: number; y: number; hasSelection: boolean } | null>(null);
  const [readyEpoch, setReadyEpoch] = useState(0);
  const [showStarting, setShowStarting] = useState(false);

  const bumpReady = () => setReadyEpoch((n) => n + 1);

  // `readyEpoch` forces a re-read of session.ready after the first PTY bytes.
  const activeReady =
    !repoPath || !activeTabId
      ? true
      : readyEpoch >= 0 && (getTab(repoPath, activeTabId)?.session.ready ?? true);

  useEffect(() => {
    if (activeReady) {
      setShowStarting(false);
      return;
    }
    // Avoid a flash when the shell is already warm.
    const timer = window.setTimeout(() => setShowStarting(true), 100);
    return () => clearTimeout(timer);
  }, [activeReady, activeTabId]);

  // Layout, so a theme flushSync paints xterm into the same view-transition snapshot.
  // Child layout effects run before App's, which applies the same class again.
  useLayoutEffect(() => {
    applyTheme(document.documentElement, theme);
    applyAccent(document.documentElement, accent, customAccent);
    applyThemeToAllSessions(terminalThemeFromTokens());
  }, [theme, accent, customAccent]);

  const createNewTab = () => {
    if (!repoPath) return;
    const tabId = createTabId();
    const session = newSession();
    const tab: TerminalTab = {
      id: tabId,
      session,
      title: `Terminal ${getRepoTabs(repoPath).length + 1}`,
    };
    addTab(repoPath, tab);
    setActiveTabId(tabId);
    setTabs(getRepoTabs(repoPath));
  };

  const closeTab = (tabId: string) => {
    if (!repoPath) return;
    const currentTabs = getRepoTabs(repoPath);
    const tabIndex = currentTabs.findIndex((t) => t.id === tabId);
    removeTab(repoPath, tabId);
    const remaining = getRepoTabs(repoPath);
    setTabs(remaining);

    if (remaining.length === 0) {
      setActiveTabId(null);
      if (useUi.getState().terminalOpen) toggleTerminal();
      useUi.getState().focusGraph();
      return;
    }

    if (activeTabId === tabId) {
      const nextIndex = Math.min(tabIndex, remaining.length - 1);
      setActiveTabId(remaining[nextIndex].id);
    }
  };

  const activeSession = () =>
    repoPath && activeTabId ? getTab(repoPath, activeTabId)?.session : undefined;

  const closeActiveRef = useRef(() => {});
  closeActiveRef.current = () => {
    if (activeTabId) closeTab(activeTabId);
  };

  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const onClose = () => closeActiveRef.current();
    panel.addEventListener(CLOSE_TERMINAL_TAB_EVENT, onClose);
    return () => panel.removeEventListener(CLOSE_TERMINAL_TAB_EVENT, onClose);
  }, []);
  const copySelection = () => {
    const text = activeSession()?.terminal.getSelection() ?? '';
    if (text) void copyToClipboard(text);
  };
  const paste = async () => {
    const session = activeSession();
    if (!session) return;
    try {
      const text = await navigator.clipboard.readText();
      if (text) session.terminal.paste(text);
    } finally {
      session.terminal.focus();
    }
  };
  const selectAll = () => {
    const session = activeSession();
    if (!session) return;
    session.terminal.selectAll();
    session.terminal.focus();
  };
  const copyAll = () => {
    const session = activeSession();
    if (!session) return;
    const { terminal } = session;
    terminal.selectAll();
    const text = terminal.getSelection();
    terminal.clearSelection();
    if (text) void copyToClipboard(text);
    terminal.focus();
  };
  const clearTerminal = () => {
    const session = activeSession();
    if (!session) return;
    session.terminal.clear();
    session.terminal.focus();
  };

  useEffect(() => {
    if (!repoPath) {
      setTabs([]);
      setActiveTabId(null);
      return;
    }

    let currentTabs = getRepoTabs(repoPath);
    if (currentTabs.length === 0) {
      const count = isTauri() ? 1 : demoCloseTabsScenario.terminalTabCount;
      for (let index = 0; index < count; index++) createNewTab();
      currentTabs = getRepoTabs(repoPath);
    }

    setTabs(currentTabs);
    if (!activeTabId || !currentTabs.find((t) => t.id === activeTabId)) {
      setActiveTabId(currentTabs[0]?.id ?? null);
    }
  }, [repoPath]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || !repoPath || !activeTabId) return;

    const tab = getTab(repoPath, activeTabId);
    if (!tab) return;

    const { session } = tab;
    if (session.exited) {
      closeTab(activeTabId);
      return;
    }

    const fresh = needsTerminalOpen(session);
    host.appendChild(session.container);

    if (fresh) {
      session.terminal.open(session.container);
      session.fit.fit();
      spawnShell(session, repoPath, bumpReady);
    } else {
      session.terminal.options.theme = terminalThemeFromTokens();
      session.fit.fit();
      session.terminal.refresh(0, Math.max(0, session.terminal.rows - 1));
    }
    session.terminal.focus();

    const attached = session;
    const observer = new ResizeObserver(() => attached.fit.fit());
    observer.observe(host);

    return () => {
      observer.disconnect();
      attached.container.remove();
    };
  }, [repoPath, activeTabId]);

  const isFocused = () => {
    const panel = panelRef.current;
    if (!panel) return false;
    const active = document.activeElement;
    return panel.contains(active);
  };

  const clearRef = useRef(clearTerminal);
  clearRef.current = clearTerminal;

  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;

    const updateFocusState = () => {
      if (isFocused()) {
        panel.setAttribute('data-terminal-focused', 'true');
      } else {
        panel.removeAttribute('data-terminal-focused');
      }
    };

    const onFocus = () => updateFocusState();
    const onBlur = () => updateFocusState();

    panel.addEventListener('focusin', onFocus);
    panel.addEventListener('focusout', onBlur);
    updateFocusState();

    const onKeyDown = (event: KeyboardEvent) => {
      const clearCombo =
        event.key.toLowerCase() === 'k' &&
        !event.shiftKey &&
        !event.altKey &&
        (isMac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey);
      if (clearCombo && isFocused()) {
        event.preventDefault();
        event.stopPropagation();
        clearRef.current();
        return;
      }
      if (
        event.key !== 'Escape' ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.shiftKey
      ) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      toggleTerminal();
    };
    panel.addEventListener('keydown', onKeyDown, true);

    return () => {
      panel.removeEventListener('focusin', onFocus);
      panel.removeEventListener('focusout', onBlur);
      panel.removeEventListener('keydown', onKeyDown, true);
    };
  }, [toggleTerminal]);

  const tabShortcuts = Array.from({ length: 9 }, (_, i) => ({
    combo: `mod+${i + 1}`,
    handler: () => {
      if (!isFocused()) return;
      const tab = tabs[i];
      if (tab) setActiveTabId(tab.id);
    },
    label: `terminal-tab-${i + 1}`,
  }));

  useShortcuts(tabShortcuts);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const hide = () => {
      if (timer !== undefined) {
        clearTimeout(timer);
        timer = undefined;
      }
      setShowHints(false);
    };
    const onDown = (event: KeyboardEvent) => {
      if (!isFocused()) {
        hide();
        return;
      }
      const isMod = event.key === 'Meta' || event.key === 'Control';
      if (isMod && !event.altKey && !event.shiftKey) {
        if (timer !== undefined) return;
        timer = setTimeout(() => {
          timer = undefined;
          if (isFocused()) setShowHints(true);
        }, 200);
        return;
      }
      hide();
    };
    const onUp = (event: KeyboardEvent) => {
      if (event.key === 'Meta' || event.key === 'Control') hide();
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    window.addEventListener('blur', hide);
    return () => {
      hide();
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', hide);
    };
  }, [tabs, activeTabId]);

  useEffect(() => {
    const row = tabRowRef.current;
    if (!row) return;
    const measure = () => {
      const plus = row.querySelector<HTMLElement>('[data-new-terminal-tab]');
      const gap = 4;
      setAvailableWidth(Math.max(0, row.clientWidth - (plus?.offsetWidth ?? 0) - gap));
    };
    const ro = new ResizeObserver(measure);
    ro.observe(row);
    measure();
    return () => ro.disconnect();
  }, []);

  const tabItems = tabs.map((tab) => ({
    id: tab.id,
    label: tab.title,
  }));

  return (
    <div
      ref={panelRef}
      className="flex h-full flex-col bg-transparent focus-visible:outline-none"
      tabIndex={-1}
    >
      {/* Gutter tone is --tab-gutter-a; h-9 is the 24px control row plus the 6px header inset. */}
      <div className="flex h-9 shrink-0 items-stretch overflow-hidden bg-tab-gutter">
        <div ref={tabRowRef} className="flex h-full min-w-0 flex-1 items-stretch gap-1">
          <TabStrip
            items={tabItems}
            activeId={activeTabId}
            onSelect={setActiveTabId}
            onClose={closeTab}
            showHints={showHints}
            hintContent={(index) => `⌘ ${index + 1}`}
            size="sm"
            variant="connected"
            flushStart
            availableWidth={availableWidth}
            className="min-w-0"
          />
          <Hint label="New terminal tab">
            <Button
              variant="ghost"
              size="icon-xs"
              data-new-terminal-tab
              className="self-center"
              aria-label="New terminal tab"
              onClick={createNewTab}
            >
              <Plus className="size-3" />
            </Button>
          </Hint>
        </div>
        <div className="ml-auto flex h-full min-w-0 items-center gap-1 pr-1">
          <span className="ml-2 min-w-0 truncate font-mono text-[10px] text-faint">{repoPath}</span>
          <Hint label="Select all">
            <Button variant="ghost" size="icon-xs" aria-label="Select all" onClick={selectAll}>
              <TextSelect className="size-3" />
            </Button>
          </Hint>
          <Hint label="Copy all">
            <Button variant="ghost" size="icon-xs" aria-label="Copy all" onClick={copyAll}>
              <Copy className="size-3" />
            </Button>
          </Hint>
          <Hint
            label={
              <span className="flex items-center gap-1">
                Clear terminal <Kbd>{modKey()}</Kbd>
                <Kbd>K</Kbd>
              </span>
            }
          >
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label="Clear terminal"
              onClick={clearTerminal}
            >
              <Eraser className="size-3" />
            </Button>
          </Hint>
          <Hint
            label={
              <span className="flex items-center gap-1">
                Close terminal <Kbd>Esc</Kbd>
              </span>
            }
          >
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label="Close terminal"
              onClick={toggleTerminal}
            >
              <X className="size-3" />
            </Button>
          </Hint>
        </div>
      </div>
      <div className="relative min-h-0 flex-1">
        <StartingVeil visible={showStarting} />
        <div
          {...uncontrolledFocus}
          ref={hostRef}
          tabIndex={0}
          aria-label="Terminal session"
          aria-busy={showStarting || undefined}
          className="terminal-host h-full min-h-0 p-1.5 outline-none"
          onContextMenu={(event) => {
            event.preventDefault();
            setMenu({
              x: event.clientX,
              y: event.clientY,
              hasSelection: activeSession()?.terminal.hasSelection() ?? false,
            });
          }}
        />
        {menu && (
          <ContextMenu
            x={menu.x}
            y={menu.y}
            onClose={() => setMenu(null)}
            onCloseAutoFocus={(event) => event.preventDefault()}
          >
            <DropdownMenuItem disabled={!menu.hasSelection} onSelect={copySelection}>
              <Copy /> Copy
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => void paste()}>
              <ClipboardPaste /> Paste
            </DropdownMenuItem>
          </ContextMenu>
        )}
      </div>
    </div>
  );
}
