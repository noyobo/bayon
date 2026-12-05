import {
  AI_PROVIDER_PRESETS,
  type AiConfig,
  type AiProviderKind,
  type AiReachability,
  type AiStyleConfig,
  aiConfigFingerprint,
  type CommitStyle,
  configureForgeHosts,
  DEFAULT_AI_STYLE,
  type ForgeKind,
  normalizeForgeHost,
  type PreviewKindId,
  type ReviewStyle,
  seedAiLastUsedAt,
} from '@bayon/core';
import { type FileAssociation, sanitizeFileAssociations } from '@bayon/core/fileAssociations';
import {
  type AccentId,
  findThemePair,
  normalizeAccent,
  normalizeCustomAccent,
  normalizeTheme,
  THEME_PAIRS,
  type Theme,
  themeBase,
} from '@bayon/design-system';
import { flushSync } from 'react-dom';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { runThemeTransition, themeAlreadyApplied } from '@/app/themeTransition';
import { ipc, isTauri } from '@/core/ipc';
import { type MermaidLook, normalizeMermaidLook } from '@/features/file-view/mermaidLook';
import { isMac, isWindows } from '@/shared/utils';

// One-shot rename: copy AngKorGit settings into the Bayon key if needed.
try {
  if (!localStorage.getItem('bayon-settings')) {
    const legacy = localStorage.getItem('angkorgit-settings');
    if (legacy) localStorage.setItem('bayon-settings', legacy);
  }
} catch {
  /* private mode */
}

export function applyReduceMotion(reduceMotion: boolean): void {
  const el = document.documentElement;
  el.classList.toggle('reduce-motion', reduceMotion);
}

export interface IdentityProfile {
  id: string;
  label: string;
  name: string;
  email: string;
  accounts?: Record<string, string>;
}

export const ZOOM_MIN = 0.5;
export const ZOOM_MAX = 2;
export const ZOOM_STEP = 0.1;

function applyZoom(zoom: number): void {
  if (isTauri()) {
    void import('@tauri-apps/api/webview').then(({ getCurrentWebview }) =>
      getCurrentWebview()
        .setZoom(zoom)
        .catch(() => {
          (document.documentElement.style as CSSStyleDeclaration & { zoom: string }).zoom =
            String(zoom);
        }),
    );
  } else {
    (document.documentElement.style as CSSStyleDeclaration & { zoom: string }).zoom = String(zoom);
  }
}

export type AiProfile = Omit<AiConfig, 'provider'>;

function splitProvider(config: AiConfig): { provider: AiProviderKind; profile: AiProfile } {
  const { provider, ...profile } = config;
  return { provider, profile };
}

function defaultProfile(provider: AiProviderKind): AiProfile {
  return { apiKey: '', model: AI_PROVIDER_PRESETS[provider].defaultModel, baseUrl: '' };
}

export type ExternalEditor =
  | 'cursor'
  | 'vscode'
  | 'vscode-insiders'
  | 'vscodium'
  | 'sublime'
  | 'atom'
  | 'zed'
  | 'fleet'
  | 'webstorm'
  | 'phpstorm'
  | 'idea'
  | 'windsurf'
  | 'pycharm'
  | 'rider'
  | 'nova'
  | 'xcode'
  | 'gnome-builder'
  | 'kate'
  | 'none';

export interface ExternalEditorInfo {
  id: ExternalEditor;
  label: string;
}

export const EXTERNAL_EDITORS: ExternalEditorInfo[] = [
  { id: 'cursor', label: 'Cursor' },
  { id: 'vscode', label: 'Visual Studio Code' },
  { id: 'vscode-insiders', label: 'VS Code Insiders' },
  { id: 'vscodium', label: 'VSCodium' },
  { id: 'sublime', label: 'Sublime Text' },
  { id: 'atom', label: 'Atom' },
  { id: 'zed', label: 'Zed' },
  { id: 'fleet', label: 'Fleet' },
  { id: 'webstorm', label: 'WebStorm' },
  { id: 'phpstorm', label: 'PhpStorm' },
  { id: 'idea', label: 'IntelliJ IDEA' },
  { id: 'windsurf', label: 'Windsurf' },
  { id: 'pycharm', label: 'PyCharm' },
  { id: 'rider', label: 'Rider' },
  { id: 'nova', label: 'Nova' },
  { id: 'xcode', label: 'Xcode' },
  { id: 'gnome-builder', label: 'GNOME Builder' },
  { id: 'kate', label: 'Kate' },
  { id: 'none', label: 'None' },
];

export function externalEditorLabel(id: ExternalEditor): string {
  return EXTERNAL_EDITORS.find((e) => e.id === id)?.label ?? 'External Editor';
}

export type ExternalTerminal =
  | 'terminal'
  | 'iterm2'
  | 'warp'
  | 'ghostty'
  | 'alacritty'
  | 'kitty'
  | 'wezterm'
  | 'windows-terminal'
  | 'powershell'
  | 'cmd'
  | 'git-bash'
  | 'gnome-terminal'
  | 'konsole'
  | 'xfce4-terminal'
  | 'none';

export interface ExternalTerminalInfo {
  id: ExternalTerminal;
  label: string;
}

export const EXTERNAL_TERMINALS: ExternalTerminalInfo[] = [
  { id: 'terminal', label: 'Terminal' },
  { id: 'iterm2', label: 'iTerm2' },
  { id: 'warp', label: 'Warp' },
  { id: 'ghostty', label: 'Ghostty' },
  { id: 'alacritty', label: 'Alacritty' },
  { id: 'kitty', label: 'Kitty' },
  { id: 'wezterm', label: 'WezTerm' },
  { id: 'windows-terminal', label: 'Windows Terminal' },
  { id: 'powershell', label: 'PowerShell' },
  { id: 'cmd', label: 'Command Prompt' },
  { id: 'git-bash', label: 'Git Bash' },
  { id: 'gnome-terminal', label: 'GNOME Terminal' },
  { id: 'konsole', label: 'Konsole' },
  { id: 'xfce4-terminal', label: 'Xfce Terminal' },
  { id: 'none', label: 'None' },
];

export function defaultExternalTerminal(): ExternalTerminal {
  if (isWindows) return 'cmd';
  if (isMac) return 'terminal';
  return 'none';
}

export type ChromeStyle = 'island' | 'line';

export function externalTerminalLabel(id: ExternalTerminal): string {
  return EXTERNAL_TERMINALS.find((t) => t.id === id)?.label ?? 'External Terminal';
}

interface SettingsState {
  fileAssociations: FileAssociation[];
  setFileAssociations: (rules: FileAssociation[]) => void;
  /**
   * File kinds that open in the rendered preview instead of the diff. Off by
   * default: an unlisted kind is a diff, as before.
   */
  previewKinds: Partial<Record<PreviewKindId, boolean>>;
  setPreviewKind: (kind: PreviewKindId, value: boolean) => void;
  mermaidLook: MermaidLook;
  setMermaidLook: (look: MermaidLook) => void;
  theme: Theme;
  followSystem: boolean;
  themePairId: string | null;
  accent: AccentId;
  customAccent: string | null;
  /** Island plates, or the flush line chrome. Independent of palette and accent. */
  chrome: ChromeStyle;
  zoom: number;
  sshKeyPath: string;
  sshUseAgent: boolean;
  useCredentialHelper: boolean;
  reduceMotion: boolean;
  /** Play OS system sounds for toasts, copy, and delete. Default on. */
  soundFeedback: boolean;
  autoFetchMinutes: number;
  /** Host (no port) → forge kind, for instances the hostname does not give away. */
  forgeHosts: Record<string, ForgeKind>;
  unknownForgeKind: ForgeKind;
  showPullRequests: boolean;
  showCommitBox: boolean;
  cherryPickRecordOrigin: boolean;
  worktreeRoot: string | null;
  cloneRoot: string | null;
  externalEditor: ExternalEditor;
  externalTerminal: ExternalTerminal;
  /** Daily diagnostic file under config/logs. Default on. */
  auditLogging: boolean;
  profiles: IdentityProfile[];
  ai: AiConfig;
  aiProfiles: Partial<Record<AiProviderKind, AiProfile>>;
  aiKeysMigrated: boolean;
  aiStyle: AiStyleConfig;
  aiReachable: AiReachability;
  aiLastUsedAt: number | null;
  setTheme: (theme: Theme) => void;
  setThemePair: (pairId: string) => void;
  setFollowSystem: (value: boolean) => void;
  setAccent: (accent: AccentId) => void;
  setCustomAccent: (hex: string) => void;
  setChrome: (chrome: ChromeStyle) => void;
  setZoom: (zoom: number) => void;
  zoomIn: () => void;
  zoomOut: () => void;
  zoomReset: () => void;
  setSshKeyPath: (path: string) => void;
  setSshUseAgent: (value: boolean) => void;
  setUseCredentialHelper: (value: boolean) => void;
  setReduceMotion: (value: boolean) => void;
  setSoundFeedback: (value: boolean) => void;
  setAutoFetchMinutes: (minutes: number) => void;
  setForgeHost: (host: string, kind: ForgeKind) => void;
  removeForgeHost: (host: string) => void;
  setUnknownForgeKind: (kind: ForgeKind) => void;
  setShowPullRequests: (value: boolean) => void;
  setShowCommitBox: (value: boolean) => void;
  setCherryPickRecordOrigin: (value: boolean) => void;
  setWorktreeRoot: (value: string | null) => void;
  setCloneRoot: (value: string | null) => void;
  setExternalEditor: (editor: ExternalEditor) => void;
  setExternalTerminal: (terminal: ExternalTerminal) => void;
  setAuditLogging: (value: boolean) => void;
  addProfile: (profile: Omit<IdentityProfile, 'id'>) => void;
  updateProfile: (id: string, patch: Partial<Omit<IdentityProfile, 'id'>>) => void;
  removeProfile: (id: string) => void;
  setAi: (config: Partial<AiConfig>) => void;
  setAiProvider: (provider: AiProviderKind) => void;
  setAiReachable: (reachable: AiReachability) => void;
  markAiUsed: () => void;
  setCommitStyle: (style: Partial<CommitStyle>) => void;
  setReviewStyle: (style: Partial<ReviewStyle>) => void;
}

/** Hand the map to core — `parseForgeRemote` reads it — and return the slice to store. */
function applyForgeHosts(
  forgeHosts: Record<string, ForgeKind>,
  unknownForgeKind: ForgeKind,
): Pick<SettingsState, 'forgeHosts' | 'unknownForgeKind'> {
  configureForgeHosts(forgeHosts, unknownForgeKind);
  return { forgeHosts, unknownForgeKind };
}

const clampZoom = (zoom: number): number =>
  Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(zoom * 100) / 100));

async function loadAiKey(provider: AiProviderKind): Promise<void> {
  const key = await ipc.aiKeyGet(provider);
  if (!key) return;
  const s = useSettings.getState();
  const profile = s.aiProfiles[provider];
  if (profile?.apiKey) return;
  const aiProfiles = {
    ...s.aiProfiles,
    [provider]: { ...(profile ?? defaultProfile(provider)), apiKey: key },
  };
  if (s.ai.provider === provider && !s.ai.apiKey) {
    useSettings.setState({ ai: { ...s.ai, apiKey: key }, aiProfiles });
  } else {
    useSettings.setState({ aiProfiles });
  }
}

function stripApiKeys(
  profiles: Partial<Record<AiProviderKind, AiProfile>>,
): Partial<Record<AiProviderKind, AiProfile>> {
  return Object.fromEntries(
    Object.entries(profiles).map(([provider, profile]) => [provider, { ...profile, apiKey: '' }]),
  ) as Partial<Record<AiProviderKind, AiProfile>>;
}

/** Match bootTheme so the first paint is not island and then line. */
function readPersistedChrome(): ChromeStyle {
  if (typeof localStorage === 'undefined') return 'island';
  try {
    const raw =
      localStorage.getItem('bayon-settings') ?? localStorage.getItem('angkorgit-settings');
    if (!raw) return 'island';
    const parsed = JSON.parse(raw) as { state?: { chrome?: string }; chrome?: string };
    const chrome = parsed.state?.chrome ?? parsed.chrome;
    return chrome === 'line' ? 'line' : 'island';
  } catch {
    return 'island';
  }
}

/** Crossfade when the painted theme id changes. A class already on the document (palette preview) just commits. */
function commitTheme(
  set: (partial: { theme: Theme; themePairId: string | null; followSystem: false }) => void,
  get: () => { theme: Theme },
  theme: Theme,
  themePairId: string | null,
): void {
  const update = () => set({ theme, themePairId, followSystem: false });
  const root = typeof document === 'undefined' ? null : document.documentElement;
  const visualChange = get().theme !== theme && !(root && themeAlreadyApplied(root, theme));
  if (!visualChange) {
    update();
    return;
  }
  runThemeTransition(() => {
    flushSync(update);
  });
}

export const useSettings = create<SettingsState>()(
  persist(
    (set, get) => ({
      fileAssociations: [],
      setFileAssociations: (rules) => set({ fileAssociations: sanitizeFileAssociations(rules) }),
      previewKinds: {},
      setPreviewKind: (kind, value) =>
        set((s) => ({ previewKinds: { ...s.previewKinds, [kind]: value } })),
      mermaidLook: 'auto',
      setMermaidLook: (mermaidLook) => set({ mermaidLook }),
      theme: 'angkor-dusk',
      followSystem: true,
      themePairId: 'angkor-era',
      accent: 'gold',
      customAccent: null,
      chrome: readPersistedChrome(),
      zoom: 1,
      sshKeyPath: '',
      sshUseAgent: true,
      useCredentialHelper: true,
      autoFetchMinutes: 1,
      forgeHosts: {},
      unknownForgeKind: 'gitlab',
      showPullRequests: true,
      showCommitBox: true,
      cherryPickRecordOrigin: true,
      worktreeRoot: null,
      cloneRoot: null,
      externalEditor: 'cursor',
      externalTerminal: defaultExternalTerminal(),
      auditLogging: true,
      soundFeedback: true,
      reduceMotion:
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      profiles: [],
      ai: { provider: 'ollama', apiKey: '', model: 'llama3.1', baseUrl: '' },
      aiProfiles: {},
      aiKeysMigrated: false,
      aiStyle: DEFAULT_AI_STYLE,
      aiReachable: 'unknown',
      aiLastUsedAt: null,
      setTheme: (theme) => {
        const pair = findThemePair(theme);
        commitTheme(set, get, theme, pair?.id ?? null);
      },
      setThemePair: (pairId) => {
        const pair = THEME_PAIRS.find((p) => p.id === pairId);
        if (!pair) return;
        const { theme, followSystem } = get();
        // Live side is applied once the window pin is cleared.
        if (followSystem) {
          set({ themePairId: pairId });
          return;
        }
        const next = themeBase(theme) === 'light' ? pair.light : pair.dark;
        commitTheme(set, get, next, pairId);
      },
      setFollowSystem: (followSystem) => set({ followSystem }),
      setAccent: (accent) => {
        const id = normalizeAccent(accent);
        if (id === 'custom' && !get().customAccent) return;
        set({ accent: id });
      },
      setCustomAccent: (hex) => {
        const customAccent = normalizeCustomAccent(hex);
        if (!customAccent) return;
        set({ accent: 'custom', customAccent });
      },
      setChrome: (chrome) => set({ chrome: chrome === 'line' ? 'line' : 'island' }),
      setZoom: (zoom) => {
        const clamped = clampZoom(zoom);
        applyZoom(clamped);
        set({ zoom: clamped });
      },
      zoomIn: () => get().setZoom(get().zoom + ZOOM_STEP),
      zoomOut: () => get().setZoom(get().zoom - ZOOM_STEP),
      zoomReset: () => get().setZoom(1),
      setSshKeyPath: (sshKeyPath) => set({ sshKeyPath }),
      setSshUseAgent: (sshUseAgent) => set({ sshUseAgent }),
      setUseCredentialHelper: (useCredentialHelper) => set({ useCredentialHelper }),
      setAutoFetchMinutes: (autoFetchMinutes) => set({ autoFetchMinutes }),
      setForgeHost: (host, kind) => {
        const key = normalizeForgeHost(host);
        if (!key) return;
        set(applyForgeHosts({ ...get().forgeHosts, [key]: kind }, get().unknownForgeKind));
      },
      removeForgeHost: (host) => {
        const forgeHosts = { ...get().forgeHosts };
        delete forgeHosts[normalizeForgeHost(host)];
        set(applyForgeHosts(forgeHosts, get().unknownForgeKind));
      },
      setUnknownForgeKind: (kind) => set(applyForgeHosts(get().forgeHosts, kind)),
      setShowPullRequests: (showPullRequests) => set({ showPullRequests }),
      setShowCommitBox: (showCommitBox) => set({ showCommitBox }),
      setCherryPickRecordOrigin: (cherryPickRecordOrigin) => set({ cherryPickRecordOrigin }),
      setWorktreeRoot: (worktreeRoot) => set({ worktreeRoot }),
      setCloneRoot: (cloneRoot) => set({ cloneRoot }),
      setExternalEditor: (externalEditor) => set({ externalEditor }),
      setExternalTerminal: (externalTerminal) => set({ externalTerminal }),
      setAuditLogging: (auditLogging) => {
        set({ auditLogging });
        void ipc.logSetEnabled(auditLogging);
      },
      setReduceMotion: (reduceMotion) => {
        applyReduceMotion(reduceMotion);
        set({ reduceMotion });
      },
      setSoundFeedback: (soundFeedback) => set({ soundFeedback }),
      addProfile: (profile) =>
        set((s) => ({
          profiles: [...s.profiles, { ...profile, id: crypto.randomUUID() }],
        })),
      updateProfile: (id, patch) =>
        set((s) => ({
          profiles: s.profiles.map((p) => (p.id === id ? { ...p, ...patch } : p)),
        })),
      removeProfile: (id) => set((s) => ({ profiles: s.profiles.filter((p) => p.id !== id) })),
      setAi: (config) => {
        const s = get();
        const ai = { ...s.ai, ...config };
        const { provider, profile } = splitProvider(ai);
        if (config.apiKey !== undefined && config.apiKey !== s.ai.apiKey) {
          void ipc.aiKeySet(provider, config.apiKey);
        }
        const reset = aiConfigFingerprint(s.ai) !== aiConfigFingerprint(ai);
        set({
          ai,
          aiProfiles: { ...s.aiProfiles, [provider]: profile },
          ...(reset ? { aiReachable: 'unknown' as const, aiLastUsedAt: null } : {}),
        });
      },
      setAiProvider: (provider) => {
        const s = get();
        if (provider === s.ai.provider) return;
        const current = splitProvider(s.ai);
        const next = s.aiProfiles[provider] ?? defaultProfile(provider);
        set({
          ai: { provider, ...next },
          aiProfiles: {
            ...s.aiProfiles,
            [current.provider]: current.profile,
            [provider]: next,
          },
          aiReachable: 'unknown',
          aiLastUsedAt: null,
        });
        if (!next.apiKey) void loadAiKey(provider);
      },
      setAiReachable: (aiReachable) => {
        const now = Math.floor(Date.now() / 1000);
        set((s) => ({
          aiReachable,
          aiLastUsedAt: seedAiLastUsedAt(aiReachable, s.aiLastUsedAt, now),
        }));
      },
      markAiUsed: () => set({ aiLastUsedAt: Math.floor(Date.now() / 1000) }),
      setCommitStyle: (style) =>
        set((s) => ({ aiStyle: { ...s.aiStyle, commit: { ...s.aiStyle.commit, ...style } } })),
      setReviewStyle: (style) =>
        set((s) => ({ aiStyle: { ...s.aiStyle, review: { ...s.aiStyle.review, ...style } } })),
    }),
    {
      name: 'bayon-settings',
      partialize: (state) => ({
        ...state,
        ai: { ...state.ai, apiKey: '' },
        aiProfiles: stripApiKeys(state.aiProfiles),
      }),
      merge: (persisted, current) => {
        const stored = (persisted ?? {}) as Partial<SettingsState>;
        const theme = normalizeTheme(stored.theme);
        const pair = findThemePair(theme);
        const themePairId =
          stored.themePairId && THEME_PAIRS.some((p) => p.id === stored.themePairId)
            ? stored.themePairId
            : (pair?.id ?? current.themePairId);
        return {
          ...current,
          ...stored,
          fileAssociations: sanitizeFileAssociations(stored.fileAssociations),
          mermaidLook: normalizeMermaidLook(stored.mermaidLook),
          theme,
          themePairId,
          accent:
            normalizeAccent(stored.accent) === 'custom' &&
            !normalizeCustomAccent(stored.customAccent)
              ? 'gold'
              : normalizeAccent(stored.accent),
          customAccent: normalizeCustomAccent(stored.customAccent),
          chrome: stored.chrome === 'line' ? 'line' : 'island',
          auditLogging: stored.auditLogging ?? current.auditLogging,
          soundFeedback: stored.soundFeedback ?? current.soundFeedback,
          ai: { ...current.ai, ...(stored.ai ?? {}) },
          aiReachable: stored.aiReachable ?? current.aiReachable,
          aiLastUsedAt: stored.aiLastUsedAt ?? current.aiLastUsedAt,
          aiStyle: {
            ...current.aiStyle,
            ...(stored.aiStyle ?? {}),
            commit: { ...current.aiStyle.commit, ...(stored.aiStyle?.commit ?? {}) },
            review: { ...current.aiStyle.review, ...(stored.aiStyle?.review ?? {}) },
          },
        };
      },
      onRehydrateStorage: () => (state) => {
        const zoom = state?.zoom ?? 1;
        if (zoom !== 1) applyZoom(zoom);
        applyReduceMotion(state?.reduceMotion ?? false);
        applyForgeHosts(state?.forgeHosts ?? {}, state?.unknownForgeKind ?? 'gitlab');
        if (state) void ipc.logSetEnabled(state.auditLogging !== false);
        if (state && Object.keys(state.aiProfiles ?? {}).length === 0) {
          const { provider, profile } = splitProvider(state.ai);
          state.aiProfiles = { [provider]: profile };
        }
        if (!state) return;
        const migrate = !state.aiKeysMigrated;
        if (migrate) {
          const plaintext: Array<[AiProviderKind, string]> = [];
          for (const [provider, profile] of Object.entries(state.aiProfiles ?? {})) {
            if (profile?.apiKey) plaintext.push([provider as AiProviderKind, profile.apiKey]);
          }
          if (state.ai.apiKey && !plaintext.some(([provider]) => provider === state.ai.provider)) {
            plaintext.push([state.ai.provider, state.ai.apiKey]);
          }
          for (const [provider, key] of plaintext) void ipc.aiKeySet(provider, key);
        }
        const active = state.ai.provider;
        queueMicrotask(() => {
          if (migrate) useSettings.setState({ aiKeysMigrated: true });
          if (!useSettings.getState().ai.apiKey) void loadAiKey(active);
        });
      },
    },
  ),
);
