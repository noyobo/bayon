import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { demoCloseTabsScenario, demoRecents } from '../../apps/desktop/src/core/demo';
import { runCloseCommand } from '../../apps/desktop/src/features/ui/closeCommand';

describe('context-aware close command', () => {
  it('closes terminals before repositories, then hides only on the following Welcome command', () => {
    let terminalTabs = demoCloseTabsScenario.terminalTabCount;
    let terminalFocused = true;
    let panelOpen = true;
    const repositories = [...demoCloseTabsScenario.repoPaths];
    let hidden = false;
    const close = () =>
      runCloseCommand({
        closeTerminal: () => {
          if (!terminalFocused) return false;
          terminalTabs--;
          if (terminalTabs === 0) {
            panelOpen = false;
            terminalFocused = false;
          }
          return true;
        },
        closeRepository: () => {
          if (repositories.length === 0) return false;
          repositories.pop();
          return true;
        },
        hideWindow: () => {
          hidden = true;
        },
      });

    close();
    expect(terminalTabs).toBe(1);
    expect(panelOpen).toBe(true);
    expect(repositories).toHaveLength(2);
    close();
    expect(panelOpen).toBe(false);
    expect(repositories).toHaveLength(2);
    close();
    expect(repositories).toHaveLength(1);
    close();
    expect(repositories).toHaveLength(0);
    expect(hidden).toBe(false);
    close();
    expect(hidden).toBe(true);
  });

  it('does not close an unfocused terminal when closing a repository', () => {
    const calls: string[] = [];
    runCloseCommand({
      closeTerminal: () => false,
      closeRepository: () => {
        calls.push('repository');
        return true;
      },
      hideWindow: () => {
        calls.push('hide');
      },
    });
    expect(calls).toEqual(['repository']);
  });

  it('keeps the demo crossed fixture reachable through two openable recent repositories', () => {
    expect(new Set(demoCloseTabsScenario.repoPaths).size).toBe(2);
    expect(demoCloseTabsScenario.terminalTabCount).toBe(2);
    for (const path of demoCloseTabsScenario.repoPaths) {
      expect(demoRecents.some((repo) => repo.path === path)).toBe(true);
    }
  });

  it('captures close before xterm and gives native menus the same command without a second accelerator', () => {
    const read = (path: string) => readFileSync(join(import.meta.dir, '../..', path), 'utf8');
    const app = read('apps/desktop/src/app/App.tsx');
    const panel = read('apps/desktop/src/features/terminal/TerminalPanel.tsx');
    const native = read('apps/desktop/src-tauri/src/menu.rs');
    expect(app).toContain("window.addEventListener('keydown', onClose, true)");
    expect(app).toContain('if (!event.repeat) closeActiveTab()');
    expect(panel).toContain('panel.addEventListener(CLOSE_TERMINAL_TAB_EVENT, onClose)');
    expect(panel).toContain('if (useUi.getState().terminalOpen) toggleTerminal()');
    expect(panel).toContain('useUi.getState().focusGraph()');
    expect(panel).toContain('isTauri() ? 1 : demoCloseTabsScenario.terminalTabCount');
    expect(native).toMatch(/"close-tab",\s*"Close Tab",\s*true,\s*None::<&str>/);
    expect(native).not.toContain('PredefinedMenuItem::close_window');
    expect(read('apps/desktop/src/features/menu/menuHandler.ts')).toContain("case 'close-tab':");
  });
});
