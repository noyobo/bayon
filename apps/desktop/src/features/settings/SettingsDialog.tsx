import {
  AI_PROVIDER_PRESETS,
  type AiProviderKind,
  type CliAgentInfo,
  COMMIT_STYLE_PRESETS,
  type CommitStylePreset,
  FORGE_KIND_LABELS,
  FORGE_KINDS,
  type ForgeKind,
  listAiModels,
  normalizeForgeHost,
  PROJECT_REVIEW_FILE,
  resolveCommitPrefix,
} from '@bayon/core';
import {
  ACCENTS,
  Badge,
  Button,
  cn,
  DEFAULT_CUSTOM_ACCENT,
  Dialog,
  DialogContent,
  DialogTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Hint,
  Input,
  Kbd,
  Logo,
  SearchInput,
  Separator,
  Spinner,
  Switch,
  Textarea,
  THEMES,
} from '@bayon/design-system';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@bayon/design-system/select';
import {
  AppWindow,
  Check,
  ChevronDown,
  CircleMinus,
  Copy,
  FileCode,
  FolderOpen,
  GitBranch,
  Keyboard,
  KeyRound,
  Minus,
  MoreHorizontal,
  Palette,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
  SquareTerminal,
  UserMinus,
  UserRound,
  UsersRound,
  Wifi,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Avatar } from '@/components/Avatar';
import { GithubIcon } from '@/components/BrandIcons';
import { confirmDialog } from '@/components/confirm';
import { EditorIcon } from '@/components/EditorIcon';
import { TerminalIcon } from '@/components/TerminalIcon';
import {
  type CliToolStatus,
  type GitInstall,
  type HostingAccount,
  ipc,
  pickDirectory,
  pickFile,
} from '@/core/ipc';
import { getAiProvider } from '@/features/ai/client';
import { useForge } from '@/features/forge/store';
import { useRepo } from '@/features/repository/store';
import { useUi } from '@/features/ui/store';
import { copyToClipboard } from '@/shared/opFeedback';
import { isMac, modKey } from '@/shared/utils';
import { AccountsTab, providerIcon } from './AccountsTab';
import { useAccounts } from './accounts';
import { installCliTool } from './cliTool';
import { isStaleEditor, useEditors } from './editors';
import { FilePreviewSettings } from './FilePreviewSettings';
import { FileTypesSettings } from './FileTypesSettings';
import { applyProfileToRepo } from './profiles';
import {
  Field,
  SettingCard,
  SettingEmpty,
  SettingRow,
  SettingsFilterProvider,
  SettingsHighlight,
} from './SettingCard';
import {
  filterSettings,
  SETTING_SEARCH_ITEMS,
  SETTINGS_SHORTCUTS,
  type SettingsSectionId,
  settingsEscapeClearsFilter,
  settingsMatchIds,
  stepSettingsMatch,
} from './settingsSearch';
import {
  type ExternalEditor,
  type ExternalTerminal,
  externalEditorLabel,
  externalTerminalLabel,
  type IdentityProfile,
  useSettings,
  ZOOM_MAX,
  ZOOM_MIN,
} from './store';
import { ThemeDots, ThemeModePicker } from './ThemeDots';
import { useTerminals } from './terminals';

const SECTIONS: Array<{
  id: SettingsSectionId;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'appearance',
    label: 'Appearance',
    description: 'Theme, chrome, accent color, graph authors, zoom, and motion',
    icon: Palette,
  },
  {
    id: 'general',
    label: 'General',
    description: 'Commit box, sound, the bayon command, and the diagnostic log',
    icon: SlidersHorizontal,
  },
  {
    id: 'file-types',
    label: 'File Types',
    description: 'Filename patterns and syntax highlighting',
    icon: FileCode,
  },
  {
    id: 'git',
    label: 'Git',
    description:
      'Identity, profiles, fetch, pull requests, clone folder, and the git used for hooks',
    icon: GitBranch,
  },
  {
    id: 'integrations',
    label: 'Integrations',
    description: 'External editor and shell',
    icon: AppWindow,
  },
  {
    id: 'accounts',
    label: 'Authentication',
    description:
      'https:// remotes use accounts · git@ remotes use SSH keys · map a self-hosted host without a token',
    icon: GithubIcon,
  },
  {
    id: 'ai',
    label: 'AI Assistant',
    description: 'Provider, connection and message style',
    icon: Sparkles,
  },
  { id: 'shortcuts', label: 'Shortcuts', description: 'Keyboard reference', icon: Keyboard },
];

function SshCard() {
  const sshKeyPath = useSettings((s) => s.sshKeyPath);
  const setSshKeyPath = useSettings((s) => s.setSshKeyPath);
  const sshUseAgent = useSettings((s) => s.sshUseAgent);
  const setSshUseAgent = useSettings((s) => s.setSshUseAgent);
  const [publicKey, setPublicKey] = useState('');
  const [busy, setBusy] = useState(false);

  const keyPath = sshKeyPath.trim() || '~/.ssh/id_ed25519';

  const showPublicKey = async () => {
    setBusy(true);
    try {
      setPublicKey(await ipc.sshPublicKey(keyPath));
    } catch (error) {
      setPublicKey('');
      toast.error(`${(error as { message?: string }).message ?? error}`);
    } finally {
      setBusy(false);
    }
  };

  const generate = async () => {
    setBusy(true);
    try {
      const created = await ipc.sshKeyGenerate('~/.ssh/bayon_ed25519', 'Bayon');
      setSshKeyPath(created.path);
      setPublicKey(created.publicKey);
      toast.success(`Created ${created.path} — add the public key to your host`, {
        description:
          'Other tools keep using ~/.ssh/id_* unless you add this path to ~/.ssh/config.',
      });
    } catch (error) {
      toast.error(`${(error as { message?: string }).message ?? error}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <SettingCard
      settingId="ssh"
      title="SSH"
      description="Used for git@… remotes; https:// remotes use the accounts above instead."
    >
      <div className="flex flex-col gap-3">
        <SettingRow
          title="Use the SSH agent"
          description="Tried before any key file, and the only way a passphrase-protected key can work."
          control={<Switch checked={sshUseAgent} onCheckedChange={setSshUseAgent} />}
        />

        <Field label="Private key">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <KeyRound className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-faint" />
              <Input
                className="pl-8"
                value={sshKeyPath}
                onChange={(e) => setSshKeyPath(e.target.value)}
                placeholder="~/.ssh/id_ed25519"
              />
            </div>
            <Hint label="Browse for a key">
              <Button
                variant="secondary"
                size="icon"
                aria-label="Browse for a private key"
                onClick={async () => {
                  const picked = await pickFile('Choose an SSH private key');
                  if (picked) setSshKeyPath(picked);
                }}
              >
                <FolderOpen />
              </Button>
            </Hint>
          </div>
        </Field>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            disabled={busy}
            onClick={() => void showPublicKey()}
          >
            Show public key
          </Button>
          <Button variant="secondary" size="sm" disabled={busy} onClick={() => void generate()}>
            {busy ? <Spinner /> : null}
            Generate a key
          </Button>
        </div>

        {publicKey && (
          <div className="flex flex-col gap-2 rounded-shape border border-border-subtle bg-surface-raised p-2.5">
            <p className="select-text break-all font-mono text-xs text-muted">{publicKey}</p>
            <Button
              variant="ghost"
              size="sm"
              className="self-start"
              onClick={() => {
                void copyToClipboard(publicKey, 'Public key copied — paste it into your host');
              }}
            >
              <Copy /> Copy public key
            </Button>
          </div>
        )}
      </div>
    </SettingCard>
  );
}

function CredentialHelperCard() {
  const useCredentialHelper = useSettings((s) => s.useCredentialHelper);
  const setUseCredentialHelper = useSettings((s) => s.setUseCredentialHelper);
  return (
    <SettingCard
      settingId="credential-helper"
      title="System credential helper"
      description="After your accounts, fall back to credentials saved by git or another client. Turn off to test the accounts on their own."
      action={<Switch checked={useCredentialHelper} onCheckedChange={setUseCredentialHelper} />}
    />
  );
}

function ModelField() {
  const ai = useSettings((s) => s.ai);
  const setAi = useSettings((s) => s.setAi);
  const [models, setModels] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const preset = AI_PROVIDER_PRESETS[ai.provider];

  useEffect(() => {
    setModels([]);
    setOpen(false);
  }, [ai.provider]);

  const load = async () => {
    if (open) {
      setOpen(false);
      return;
    }
    if (models.length > 0) {
      setOpen(true);
      return;
    }
    const { ai: current } = useSettings.getState();
    if (preset.needsApiKey && !current.apiKey) {
      toast.info('Enter your API key first — the model list is specific to your account');
      return;
    }
    setLoading(true);
    try {
      const found = await listAiModels(
        { ...current, baseUrl: current.baseUrl || undefined },
        (request) => ipc.httpRequest(request),
      );
      setModels(found);
      setOpen(found.length > 0);
      if (found.length === 0) toast.info('The provider returned no models');
    } catch (error) {
      toast.error(`Could not load models: ${(error as { message?: string }).message ?? error}`);
    } finally {
      setLoading(false);
    }
  };

  const refresh = async () => {
    setModels([]);
    setOpen(false);
    await load();
  };

  return (
    <div className="flex flex-col gap-field">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-muted">
          Model{' '}
          <span className="font-normal text-faint">
            · type any name or load the list your key can access
          </span>
        </span>
        <div className="flex items-center gap-1">
          {models.length > 0 && !open && (
            <Hint label="Fetch the list again">
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Refresh model list"
                onClick={() => void refresh()}
                disabled={loading}
              >
                <RefreshCw className="size-3.5" />
              </Button>
            </Hint>
          )}
          <Button variant="ghost" size="sm" onClick={() => void load()} disabled={loading}>
            {loading ? (
              <Spinner />
            ) : (
              <ChevronDown className={cn('size-3.5 transition-transform', open && 'rotate-180')} />
            )}
            {open ? 'Hide models' : models.length > 0 ? 'Show models' : 'Load models'}
          </Button>
        </div>
      </div>
      <Input
        value={ai.model}
        onChange={(e) => setAi({ model: e.target.value })}
        placeholder={preset.defaultModel}
      />
      {open && (
        <div className="max-h-44 overflow-y-auto rounded-shape border border-border-subtle">
          {models.map((model) => {
            const isActive = ai.model === model;
            return (
              <button
                key={model}
                onClick={() => {
                  setAi({ model });
                  setOpen(false);
                }}
                className={cn(
                  'flex w-full items-center gap-2 px-2.5 py-1.5 text-left transition-colors',
                  isActive ? 'bg-list-selected text-foreground' : 'hover:bg-list-hover',
                )}
              >
                <span className="min-w-0 flex-1 truncate font-mono text-xs">{model}</span>
                {isActive && <Check className="size-3.5 shrink-0 text-primary" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function CliAgentPicker() {
  const ai = useSettings((s) => s.ai);
  const [agents, setAgents] = useState<CliAgentInfo[]>([]);
  const [scanning, setScanning] = useState(true);

  const scan = async () => {
    setScanning(true);
    try {
      const found = await ipc.aiCliDetect();
      setAgents(found);
      const { ai: current, setAi } = useSettings.getState();
      if (found.length > 0 && !found.some((a) => a.id === current.cliAgent)) {
        setAi({ cliAgent: found[0].id, cliPath: found[0].path });
      } else {
        const selected = found.find((a) => a.id === current.cliAgent);
        if (selected && selected.path !== current.cliPath) setAi({ cliPath: selected.path });
      }
    } catch {
      setAgents([]);
    } finally {
      setScanning(false);
    }
  };

  useEffect(() => {
    void scan();
  }, []);

  return (
    <div className="flex flex-col gap-field">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-muted">Detected on this machine</span>
        <Button variant="ghost" size="sm" onClick={() => void scan()} disabled={scanning}>
          {scanning ? <Spinner /> : <RefreshCw className="size-3.5" />}
          Scan again
        </Button>
      </div>
      {agents.map((agent) => {
        const isActive = ai.cliAgent === agent.id;
        return (
          <button
            key={agent.id}
            onClick={() =>
              useSettings.getState().setAi({ cliAgent: agent.id, cliPath: agent.path })
            }
            className={cn(
              'flex items-center gap-3 rounded-shape-lg border p-3 text-left transition-colors',
              isActive
                ? 'border-accent-40 bg-accent-5'
                : 'border-border-subtle bg-surface-raised hover:border-border',
            )}
          >
            <span
              className={cn(
                'flex size-8 shrink-0 items-center justify-center rounded-shape',
                isActive ? 'bg-plate text-primary' : 'bg-surface text-muted',
              )}
            >
              <SquareTerminal className="size-4" />
            </span>
            <div className="min-w-0 flex-1 leading-tight">
              <p className="flex items-center gap-2 text-sm font-medium text-foreground">
                <span className="truncate">{agent.label}</span>
                {isActive && (
                  <Badge tone="primary">
                    <Check className="size-3" /> In use
                  </Badge>
                )}
                {agent.version && (
                  <span className="font-mono text-[11px] font-normal text-faint">
                    {agent.version}
                  </span>
                )}
              </p>
              <p className="truncate font-mono text-[11px] text-faint">{agent.path}</p>
            </div>
          </button>
        );
      })}
      {scanning && agents.length === 0 && (
        <div className="flex items-center gap-2.5 rounded-shape border border-border-subtle p-2.5">
          <div className="size-8 animate-pulse rounded-shape bg-surface-raised" />
          <div className="flex flex-1 flex-col gap-1.5">
            <div className="h-3.5 w-32 animate-pulse rounded-shape-sm bg-surface-raised" />
            <div className="h-3 w-56 animate-pulse rounded-shape-sm bg-surface-raised" />
          </div>
        </div>
      )}
      {!scanning && agents.length === 0 && (
        <SettingEmpty
          icon={<SquareTerminal className="size-4" />}
          title="No AI CLI found"
          description="Install Claude Code, Codex CLI, Cursor CLI, Gemini CLI, OpenCode or Antigravity CLI, then scan again."
          action={
            <Button variant="secondary" size="sm" onClick={() => void scan()}>
              <RefreshCw className="size-3.5" /> Scan again
            </Button>
          }
        />
      )}
      <p className="mt-1 text-[11px] leading-relaxed text-faint">
        Requests run through the CLI on this machine with its own login and quota. Bayon stores no
        key and sends nothing anywhere itself.
      </p>
    </div>
  );
}

function CommitStyleCard() {
  const commit = useSettings((s) => s.aiStyle.commit);
  const setCommitStyle = useSettings((s) => s.setCommitStyle);
  const branch = useRepo((s) => s.status?.branch ?? null);

  const updateRule = (index: number, patch: Partial<{ pattern: string; prefix: string }>) => {
    setCommitStyle({
      prefixRules: commit.prefixRules.map((rule, i) =>
        i === index ? { ...rule, ...patch } : rule,
      ),
    });
  };
  const removeRule = (index: number) => {
    setCommitStyle({ prefixRules: commit.prefixRules.filter((_, i) => i !== index) });
  };

  const preview = branch ? resolveCommitPrefix(commit.prefixRules, branch) : null;

  return (
    <SettingCard
      settingId="commit-style"
      title="Commit message style"
      description={COMMIT_STYLE_PRESETS[commit.preset].description}
      action={
        <Select
          value={commit.preset}
          onValueChange={(value) => setCommitStyle({ preset: value as CommitStylePreset })}
        >
          <SelectTrigger className="h-8 w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(Object.keys(COMMIT_STYLE_PRESETS) as CommitStylePreset[]).map((preset) => (
              <SelectItem key={preset} value={preset}>
                {COMMIT_STYLE_PRESETS[preset].label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      }
    >
      <div className="flex flex-col gap-3">
        {commit.preset === 'custom' && (
          <Field label="Your convention, in plain words">
            <Textarea
              value={commit.instructions}
              onChange={(e) => setCommitStyle({ instructions: e.target.value })}
              placeholder={
                'e.g. Start with the affected module in brackets, write in past tense, and never use conventional-commit types.'
              }
              rows={3}
            />
          </Field>
        )}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">
              Branch prefix rules{' '}
              <span className="font-normal text-faint">
                · first match wins, applied by Bayon itself
              </span>
            </span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() =>
                setCommitStyle({
                  prefixRules: [...commit.prefixRules, { pattern: '', prefix: '' }],
                })
              }
            >
              <Plus className="size-3.5" />
              Add rule
            </Button>
          </div>
          {commit.prefixRules.length > 0 ? (
            <div className="flex flex-col divide-y divide-border-subtle rounded-shape-lg border border-border-subtle bg-surface-raised">
              <div className="grid grid-cols-[1fr_auto_1fr_28px] items-center gap-2 px-2.5 pt-2 text-[10px] font-semibold uppercase tracking-wide text-faint">
                <span>Branch matches</span>
                <span />
                <span>Message starts with</span>
                <span />
              </div>
              {commit.prefixRules.map((rule, index) => (
                <div
                  key={index}
                  className="grid grid-cols-[1fr_auto_1fr_28px] items-center gap-2 px-2.5 py-2"
                >
                  <Input
                    value={rule.pattern}
                    onChange={(e) => updateRule(index, { pattern: e.target.value })}
                    placeholder="feature/*"
                    className="h-8 font-mono text-xs"
                  />
                  <span className="text-xs text-faint">→</span>
                  <Input
                    value={rule.prefix}
                    onChange={(e) => updateRule(index, { prefix: e.target.value })}
                    placeholder="[{suffix}]"
                    className="h-8 font-mono text-xs"
                  />
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Remove rule"
                    onClick={() => removeRule(index)}
                  >
                    <CircleMinus className="size-3.5 text-danger" />
                  </Button>
                </div>
              ))}
            </div>
          ) : (
            <p className="rounded-shape-lg border border-dashed border-border-subtle px-3 py-2.5 text-xs text-faint">
              No rules. Add one to prefix messages by branch, for example{' '}
              <span className="font-mono">feature/*</span> →{' '}
              <span className="font-mono">[{'{suffix}'}]</span>.
            </p>
          )}
          <p className="text-[11px] leading-relaxed text-faint">
            <span className="font-mono">*</span> matches any part of the branch name. Prefix tokens:{' '}
            <span className="font-mono">{'{branch}'}</span>,{' '}
            <span className="font-mono">{'{suffix}'}</span>,{' '}
            <span className="font-mono">{'{ticket}'}</span>.
          </p>
          {branch && commit.prefixRules.length > 0 && (
            <p className="flex flex-wrap items-center gap-1.5 rounded-shape border border-accent-30 bg-accent-5 px-2.5 py-1.5 text-xs text-muted">
              On <span className="font-mono text-foreground">{branch}</span>
              {preview ? (
                <>
                  messages start with <span className="font-mono text-foreground">{preview}</span>
                </>
              ) : (
                <>messages get no prefix, no rule matches</>
              )}
            </p>
          )}
        </div>
      </div>
    </SettingCard>
  );
}

function CloneFolderCard() {
  const cloneRoot = useSettings((s) => s.cloneRoot);
  const setCloneRoot = useSettings((s) => s.setCloneRoot);
  const browse = async () => {
    const dir = await pickDirectory('Choose the default clone folder');
    if (dir) setCloneRoot(dir);
  };
  const shorten = (path: string) =>
    path.replace(/^(\/Users\/[^/]+|\/home\/[^/]+|[A-Z]:\\Users\\[^\\]+)(?=[/\\]|$)/, '~');
  return (
    <SettingCard
      settingId="clone-destination"
      title="Clone destination"
      description="The folder the clone dialog starts from. The last folder you cloned into is remembered here automatically."
      action={
        <span className="flex items-center gap-1.5">
          {cloneRoot && (
            <Button variant="ghost" size="sm" onClick={() => setCloneRoot(null)}>
              Clear
            </Button>
          )}
          <Button variant="secondary" size="sm" onClick={() => void browse()}>
            <FolderOpen className="size-3.5" /> Choose folder
          </Button>
        </span>
      }
    >
      <p
        className={cn('truncate font-mono text-[11px]', cloneRoot ? 'text-muted' : 'text-faint')}
        title={cloneRoot ?? undefined}
      >
        {cloneRoot ? shorten(cloneRoot) : 'Not set — the dialog asks for a folder each time'}
      </p>
    </SettingCard>
  );
}

function GitInstallCard() {
  const [install, setInstall] = useState<GitInstall | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (ready) return;
    let active = true;
    void ipc
      .gitInstall()
      .then((result) => {
        if (active) setInstall(result);
      })
      .catch(() => {
        if (active) setInstall(null);
      })
      .finally(() => {
        if (active) setReady(true);
      });
    return () => {
      active = false;
    };
  }, [ready]);

  return (
    <SettingCard
      settingId="git-install"
      title="Git"
      description="Repository hooks require Git 2.36 or newer. Git LFS and SSH are optional."
      action={
        <Button variant="secondary" size="sm" disabled={!ready} onClick={() => setReady(false)}>
          Check again
        </Button>
      }
    >
      {install ? (
        <div className="select-text font-mono text-[11px] leading-relaxed">
          {install.path && <p className="text-muted">{install.path}</p>}
          {install.version && <p className="text-muted">{install.version}</p>}
          {install.message && <p className="text-foreground">{install.message}</p>}
          {isMac && (
            <>
              <p className="text-muted">Git LFS · {install.lfsPath ?? 'Not found'}</p>
              <p className="text-muted">SSH · {install.sshPath ?? 'Not found'}</p>
              <p className="text-muted">bayon · {install.cliPath ?? 'Not on PATH'}</p>
            </>
          )}
        </div>
      ) : ready ? (
        <p className="text-muted">Could not check Git.</p>
      ) : (
        <p className="text-[11px] text-faint">Checking…</p>
      )}
    </SettingCard>
  );
}

function CliToolCard() {
  const [status, setStatus] = useState<CliToolStatus | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void ipc
      .cliStatus()
      .then(setStatus)
      .catch(() => setStatus(null));
  }, []);

  const install = async () => {
    setBusy(true);
    try {
      setStatus(await installCliTool());
    } catch (error) {
      toast.error(`Could not install: ${(error as { message?: string }).message ?? error}`);
    } finally {
      setBusy(false);
    }
  };

  const uninstall = async () => {
    setBusy(true);
    try {
      await ipc.cliUninstall();
      setStatus(null);
      toast.success('Command line tool removed');
    } catch (error) {
      toast.error(`Could not uninstall: ${(error as { message?: string }).message ?? error}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <SettingCard
      settingId="cli-tool"
      title="Command line tool"
      description="Open or clone a repository from the terminal. Run bayon --help for the full usage."
      action={
        status ? (
          <Button variant="secondary" size="sm" disabled={busy} onClick={() => void uninstall()}>
            Uninstall
          </Button>
        ) : (
          <Button size="sm" disabled={busy} onClick={() => void install()}>
            Install
          </Button>
        )
      }
    >
      <pre className="whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-muted">
        {`bayon
bayon open [path]
bayon clone [-b branch] <url>`}
      </pre>
      {status && (
        <p className="mt-1 select-text text-[11px] leading-relaxed text-faint">{status.path}</p>
      )}
    </SettingCard>
  );
}

function forgeKindFromProvider(provider: string): ForgeKind | null {
  if (provider === 'github') return 'github';
  if (provider === 'gitlab' || provider === 'gitlab-self') return 'gitlab';
  if (provider === 'bitbucket') return 'bitbucket';
  return null;
}

function ForgeKindSelect({
  value,
  label,
  onChange,
  triggerClassName,
}: {
  value: ForgeKind;
  label: string;
  onChange: (kind: ForgeKind) => void;
  triggerClassName?: string;
}) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as ForgeKind)}>
      <SelectTrigger className={cn('h-8 w-40 shrink-0', triggerClassName)} aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {FORGE_KINDS.map((kind) => (
          <SelectItem key={kind} value={kind}>
            {FORGE_KIND_LABELS[kind]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function ForgeHostsCard() {
  const forgeHosts = useSettings((s) => s.forgeHosts);
  const unknownForgeKind = useSettings((s) => s.unknownForgeKind);
  const setForgeHost = useSettings((s) => s.setForgeHost);
  const removeForgeHost = useSettings((s) => s.removeForgeHost);
  const setUnknownForgeKind = useSettings((s) => s.setUnknownForgeKind);
  const accounts = useAccounts((s) => s.accounts);
  const [host, setHost] = useState('');
  const [kind, setKind] = useState<ForgeKind>('gitlab');

  useEffect(() => {
    void useAccounts
      .getState()
      .load()
      .catch(() => undefined);
  }, []);

  const accountKinds = new Map<string, ForgeKind>();
  for (const account of accounts) {
    const accountKind = forgeKindFromProvider(account.provider);
    const accountHost = normalizeForgeHost(account.host);
    if (accountKind && accountHost && !accountKinds.has(accountHost)) {
      accountKinds.set(accountHost, accountKind);
    }
  }

  const extraEntries = Object.entries(forgeHosts)
    .filter(([mapped, mappedKind]) => accountKinds.get(mapped) !== mappedKind)
    .sort(([a], [b]) => a.localeCompare(b));
  const cleanHost = normalizeForgeHost(host);

  // Links and the create action are parsed on render, so re-read the remote after a change.
  const reparse = () => void useForge.getState().load(true);

  const add = () => {
    if (!cleanHost) return;
    setForgeHost(cleanHost, kind);
    setHost('');
    reparse();
  };

  return (
    <SettingCard
      settingId="forge-hosts"
      title="Forge hosts"
      description="Map a self-hosted host when you use SSH and have no account. A connected account already declares the forge — do not map that host again. Unrecognized hosts default to GitLab."
    >
      <div className="flex flex-col gap-3">
        {extraEntries.map(([mapped, mappedKind]) => (
          <div key={mapped} className="flex items-center gap-2">
            <span className="min-w-0 flex-1 truncate font-mono text-xs">{mapped}</span>
            <ForgeKindSelect
              value={mappedKind}
              label={`Forge for ${mapped}`}
              onChange={(next) => {
                setForgeHost(mapped, next);
                reparse();
              }}
            />
            <Hint label={`Remove ${mapped}`}>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Remove ${mapped}`}
                onClick={() => {
                  removeForgeHost(mapped);
                  reparse();
                }}
              >
                <CircleMinus className="size-3.5" />
              </Button>
            </Hint>
          </div>
        ))}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_10rem_auto] sm:items-end">
          <Field label="Host">
            <Input
              value={host}
              onChange={(e) => setHost(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  add();
                }
              }}
              placeholder="code.example.com"
              aria-label="Host to map"
              className="h-8 font-mono text-xs"
            />
          </Field>
          <Field label="Forge">
            <ForgeKindSelect
              value={kind}
              label="Forge for the host being added"
              onChange={setKind}
              triggerClassName="w-full"
            />
          </Field>
          <Hint label={cleanHost ? `Map ${cleanHost}` : 'Enter a host first'}>
            <Button disabled={!cleanHost} onClick={add} aria-label="Add host">
              Add host
            </Button>
          </Hint>
        </div>
        <SettingRow
          title="Unrecognized hosts"
          description="When the hostname does not say which forge it is, and there is no mapping or account."
          control={
            <ForgeKindSelect
              value={unknownForgeKind}
              label="Forge for unrecognized hosts"
              onChange={(next) => {
                setUnknownForgeKind(next);
                reparse();
              }}
            />
          }
        />
      </div>
    </SettingCard>
  );
}

function ReviewStyleCard() {
  const review = useSettings((s) => s.aiStyle.review);
  const setReviewStyle = useSettings((s) => s.setReviewStyle);

  return (
    <SettingCard
      settingId="review"
      title="AI review conventions"
      description="What the AI reviewer pays attention to when it reviews staged changes. Applies to every repository."
    >
      <div className="flex flex-col gap-2">
        <Textarea
          value={review.instructions}
          onChange={(e) => setReviewStyle({ instructions: e.target.value })}
          placeholder={
            'e.g. Flag any raw SQL outside the repository layer. We use React hooks only, no class components. Be strict about missing error handling and missing tests.'
          }
          rows={4}
        />
        <p className="text-[11px] leading-relaxed text-faint">
          Per-project rules: commit{' '}
          <span className="rounded-shape-sm bg-surface-raised px-1 py-0.5 font-mono">
            {PROJECT_REVIEW_FILE}
          </span>{' '}
          to a repository and its content joins these conventions for that repository, so the whole
          team reviews by the same rules. Project rules win on conflict.
        </p>
      </div>
    </SettingCard>
  );
}

function flashLocate(el: HTMLElement): void {
  el.classList.remove('animate-locate-settle');
  void el.offsetWidth;
  el.classList.add('animate-locate-settle');
  el.addEventListener('animationend', () => el.classList.remove('animate-locate-settle'), {
    once: true,
  });
}

function targetFullyVisible(root: HTMLElement, target: HTMLElement): boolean {
  const r = root.getBoundingClientRect();
  const t = target.getBoundingClientRect();
  return t.top >= r.top - 1 && t.bottom <= r.bottom + 1;
}

/** Top of the card meets the pane, or the pane is scrolled as far as it goes. */
function targetLanded(root: HTMLElement, target: HTMLElement): boolean {
  if (targetFullyVisible(root, target)) return true;
  const r = root.getBoundingClientRect();
  const t = target.getBoundingClientRect();
  const topAligned = Math.abs(t.top - r.top) <= 2;
  const pinnedToEnd =
    root.scrollTop + root.clientHeight >= root.scrollHeight - 2 && t.top < r.bottom;
  return topAligned || pinnedToEnd;
}

function scrollAndFlash(
  root: HTMLElement,
  target: HTMLElement,
  cleanup: { current: (() => void) | null },
  onFlash: () => void,
): void {
  cleanup.current?.();
  let raf = 0;
  let dead = false;
  const stop = () => {
    dead = true;
    cancelAnimationFrame(raf);
    cleanup.current = null;
  };
  cleanup.current = stop;
  const flash = () => {
    if (dead) return;
    stop();
    onFlash();
    flashLocate(target);
  };
  // Already on screen: flash now. Measure the rect. A scroll that cannot move
  // never settles, and WKWebView often never reports the scroll ending.
  if (targetFullyVisible(root, target)) {
    flash();
    return;
  }
  const top =
    target.getBoundingClientRect().top - root.getBoundingClientRect().top + root.scrollTop;
  root.scrollTo({ top, behavior: 'smooth' });
  const started = performance.now();
  const tick = () => {
    if (dead) return;
    if (targetLanded(root, target) || performance.now() - started >= 400) {
      flash();
      return;
    }
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
}

/**
 * ponytail: cmdk Dialog does not forward onCloseAutoFocus, so the palette's
 * 150ms dialog-out restore lands after open and steals this field. Refocus
 * once past that. Upgrade: drop the delay if cmdk spreads the prop onto Content.
 */
const PALETTE_EXIT_FOCUS_MS = 180;

export function SettingsDialog() {
  const repo = useRepo((s) => s.repo);
  const dialog = useUi((s) => s.dialog);
  const dialogContext = useUi((s) => s.dialogContext);
  const closeDialog = useUi((s) => s.closeDialog);
  const graphAuthorMode = useUi((s) => s.graphAuthorMode);
  const setGraphAuthorMode = useUi((s) => s.setGraphAuthorMode);
  const open = dialog === 'settings';
  const settings = useSettings();
  const { editors: installedEditors } = useEditors();
  const { terminals: installedTerminals } = useTerminals();
  const hostAccounts = useAccounts((s) => s.accounts);

  const [section, setSection] = useState<SettingsSectionId>('appearance');
  const [query, setQuery] = useState('');
  const [matchIndex, setMatchIndex] = useState(-1);
  const [locate, setLocate] = useState<{ id: string; seq: number } | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const locateCleanup = useRef<(() => void) | null>(null);
  const consumedLocateSeq = useRef(0);
  const [gitName, setGitName] = useState('');
  const [gitEmail, setGitEmail] = useState('');
  const [testing, setTesting] = useState(false);
  const [profileLabel, setProfileLabel] = useState('');
  const [profileName, setProfileName] = useState('');
  const [profileEmail, setProfileEmail] = useState('');
  const [addingProfile, setAddingProfile] = useState(false);

  useEffect(() => {
    if (!open) return;
    void ipc
      .configGet(repo?.path ?? null, 'user.name')
      .then((v) => setGitName(v ?? ''))
      .catch(() => undefined);
    void ipc
      .configGet(repo?.path ?? null, 'user.email')
      .then((v) => setGitEmail(v ?? ''))
      .catch(() => undefined);
  }, [open, repo]);

  useEffect(() => {
    if (!open) return;
    void useAccounts.getState().load();
  }, [open, section]);

  const saveIdentity = async () => {
    try {
      await ipc.configSet(repo?.path ?? null, 'user.name', gitName, !repo);
      await ipc.configSet(repo?.path ?? null, 'user.email', gitEmail, !repo);
      toast.success('Git identity saved');
    } catch (error) {
      toast.error(`Save failed: ${(error as { message?: string }).message ?? error}`);
    }
  };

  const applyProfile = async (profile: IdentityProfile) => {
    try {
      if (repo) {
        await applyProfileToRepo(repo.path, profile);
      } else {
        await ipc.configSet(null, 'user.name', profile.name, true);
        await ipc.configSet(null, 'user.email', profile.email, true);
      }
      setGitName(profile.name);
      setGitEmail(profile.email);
      toast.success(
        repo
          ? `${repo.name} now uses the "${profile.label}" profile`
          : `Global identity set to "${profile.label}"`,
      );
    } catch (error) {
      toast.error(`Apply failed: ${(error as { message?: string }).message ?? error}`);
    }
  };

  const setAccountLinked = (profile: IdentityProfile, account: HostingAccount, linked: boolean) => {
    const accounts = { ...(profile.accounts ?? {}) };
    if (linked) accounts[account.host] = account.username;
    else if (accounts[account.host] === account.username) delete accounts[account.host];
    settings.updateProfile(profile.id, { accounts });
  };
  const sortedAccounts = [...hostAccounts].sort(
    (a, b) => a.host.localeCompare(b.host) || a.username.localeCompare(b.username),
  );

  const addProfile = () => {
    if (!profileLabel.trim() || !profileName.trim() || !profileEmail.trim()) return;
    settings.addProfile({
      label: profileLabel.trim(),
      name: profileName.trim(),
      email: profileEmail.trim(),
    });
    setProfileLabel('');
    setProfileName('');
    setProfileEmail('');
    setAddingProfile(false);
  };
  const removeProfile = async (profile: IdentityProfile) => {
    const ok = await confirmDialog({
      title: `Remove profile "${profile.label}"?`,
      description:
        'Repositories already assigned to it keep the identity written in their config; they just lose the profile link.',
      confirmLabel: 'Remove profile',
      destructive: true,
    });
    if (ok) settings.removeProfile(profile.id);
  };

  const testAi = async () => {
    setTesting(true);
    try {
      const ok = await getAiProvider().ping();
      settings.setAiReachable(ok ? 'ok' : 'fail');
    } catch {
      settings.setAiReachable('fail');
    } finally {
      setTesting(false);
    }
  };
  useEffect(() => {
    if (open && (dialogContext === 'ai' || dialogContext === 'git')) setSection(dialogContext);
  }, [open, dialogContext]);

  useEffect(() => {
    if (!open) setQuery('');
  }, [open]);

  useEffect(() => {
    setMatchIndex(-1);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const focus = () => searchRef.current?.focus();
    focus();
    const timer = window.setTimeout(focus, PALETTE_EXIT_FOCUS_MS);
    return () => window.clearTimeout(timer);
  }, [open]);

  const preset = AI_PROVIDER_PRESETS[settings.ai.provider];
  const filter = filterSettings(query, SECTIONS);
  const matchIds = settingsMatchIds(filter, SECTIONS);
  const landed = matchIndex >= 0 && matchIndex < matchIds.length ? matchIndex : -1;
  const landMatch = (delta: -1 | 1) => {
    const current = landed < 0 ? null : matchIds[landed];
    const id = stepSettingsMatch(matchIds, current, delta);
    if (!id) return;
    const index = matchIds.indexOf(id);
    setMatchIndex(index < 0 ? 0 : index);
    const item = SETTING_SEARCH_ITEMS.find((entry) => entry.id === id);
    if (item) setSection(item.section);
    setLocate((prev) => ({ id, seq: (prev?.seq ?? 0) + 1 }));
  };
  const visibleSection = filter.showSection(section)
    ? section
    : (SECTIONS.find((s) => filter.showSection(s.id))?.id ?? section);
  const noMatches = filter.terms.length > 0 && !SECTIONS.some((s) => filter.showSection(s.id));
  const active = SECTIONS.find((s) => s.id === visibleSection) ?? SECTIONS[0];
  const HeaderIcon = noMatches ? Search : active.icon;
  const activeProfile =
    settings.profiles.find((p) => p.email === gitEmail && p.name === gitName) ?? null;
  const shortcutRows = SETTINGS_SHORTCUTS.filter(([label]) => filter.showShortcut(label));

  useEffect(() => {
    if (visibleSection !== section) setSection(visibleSection);
  }, [visibleSection, section]);

  useEffect(() => {
    if (!locate || consumedLocateSeq.current === locate.seq) return;
    const item = SETTING_SEARCH_ITEMS.find((entry) => entry.id === locate.id);
    if (item && visibleSection !== item.section) return;
    const root = scrollRef.current;
    const target = root?.querySelector<HTMLElement>(`[data-setting-id="${locate.id}"]`);
    if (!root || !target) return;
    const seq = locate.seq;
    scrollAndFlash(root, target, locateCleanup, () => {
      consumedLocateSeq.current = seq;
    });
    return () => locateCleanup.current?.();
  }, [locate, visibleSection]);

  return (
    <Dialog open={open} onOpenChange={(o) => !o && closeDialog()}>
      <DialogContent
        chrome="custom"
        className="max-w-dialog-3xl overflow-hidden"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          searchRef.current?.focus();
        }}
        onEscapeKeyDown={(event) => {
          // Dismiss runs in the capture phase. Stop the event there: the search
          // field's own Escape calls onClose once the value has been cleared.
          if (!settingsEscapeClearsFilter(query)) return;
          event.preventDefault();
          event.stopPropagation();
          setQuery('');
        }}
      >
        <DialogTitle className="sr-only">Settings</DialogTitle>
        <SettingsFilterProvider value={filter}>
          <div className="flex h-[560px] max-h-[80vh]">
            <nav className="flex w-52 shrink-0 flex-col gap-2 border-r border-border-subtle bg-surface p-2 pt-3">
              <div role="search" className="shrink-0">
                <SearchInput
                  ref={searchRef}
                  value={query}
                  onChange={setQuery}
                  placeholder="Search settings"
                  aria-label="Search settings"
                  onClose={closeDialog}
                  onKeyDown={(e) => {
                    if (matchIds.length === 0) return;
                    const next =
                      e.key === 'ArrowDown' ||
                      (e.key === 'n' && e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey);
                    const prev =
                      e.key === 'ArrowUp' ||
                      (e.key === 'p' && e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey);
                    if (e.key === 'Enter' || next) {
                      e.preventDefault();
                      landMatch(1);
                      return;
                    }
                    if (!prev) return;
                    e.preventDefault();
                    landMatch(-1);
                  }}
                />
              </div>
              <div className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto">
                {SECTIONS.map(({ id, label, icon: Icon }) =>
                  filter.showSection(id) ? (
                    <button
                      key={id}
                      onClick={() => setSection(id)}
                      className={cn(
                        'flex w-full items-center gap-2.5 rounded-shape px-2.5 py-2 text-left text-sm transition-colors',
                        visibleSection === id
                          ? 'bg-list-selected font-medium text-primary'
                          : 'text-muted hover:bg-list-hover hover:text-foreground',
                      )}
                    >
                      <Icon className="size-4 shrink-0" />
                      <SettingsHighlight text={label} />
                    </button>
                  ) : null,
                )}
              </div>
              <div className="flex shrink-0 items-center gap-2 border-t border-border-subtle px-2.5 pt-2">
                <Logo size={18} className="text-foreground" />
                <span className="text-xs text-faint">Bayon</span>
              </div>
            </nav>

            <div className="flex min-w-0 flex-1 flex-col bg-background">
              <header className="shrink-0 border-b border-border-subtle px-6 pb-4 pt-5">
                <h2 className="flex items-center gap-2 text-base font-semibold">
                  <HeaderIcon className="size-4 shrink-0 text-muted" />
                  {noMatches ? 'No matching settings' : active.label}
                </h2>
                <p className="mt-0.5 text-xs text-muted">
                  {noMatches
                    ? 'Try a different word — names, and a few synonyms like zoom or ssh.'
                    : active.description}
                </p>
              </header>
              <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto p-6">
                {noMatches ? (
                  <SettingEmpty
                    icon={<Search className="size-4" />}
                    title="No matching settings"
                    description="Try a different word. Search looks at names and a few synonyms."
                  />
                ) : null}
                {!noMatches && visibleSection === 'appearance' && (
                  <div className="flex flex-col gap-3">
                    <SettingCard
                      settingId="theme"
                      title="Color Theme"
                      description={THEMES.find((theme) => theme.id === settings.theme)?.label}
                      className="p-3"
                      action={<ThemeModePicker />}
                    >
                      <ThemeDots />
                    </SettingCard>

                    <SettingCard
                      settingId="chrome"
                      title="Chrome"
                      description="Island floats rounded plates. Line sits flush, with square corners and a hairline seam. Accent stays put."
                      className="p-3"
                    >
                      <div
                        role="group"
                        aria-label="Chrome style"
                        className="inline-flex rounded-shape border border-border bg-surface-raised p-0.5"
                      >
                        <button
                          type="button"
                          aria-pressed={settings.chrome === 'island'}
                          aria-label="Island chrome"
                          onClick={() => settings.setChrome('island')}
                          className={cn(
                            'rounded-shape-sm px-2.5 py-1 text-[11px] transition-colors',
                            settings.chrome === 'island'
                              ? 'bg-surface text-foreground shadow-raised'
                              : 'text-muted hover:text-foreground',
                          )}
                        >
                          Island
                        </button>
                        <button
                          type="button"
                          aria-pressed={settings.chrome === 'line'}
                          aria-label="Line chrome"
                          onClick={() => settings.setChrome('line')}
                          className={cn(
                            'rounded-shape-sm px-2.5 py-1 text-[11px] transition-colors',
                            settings.chrome === 'line'
                              ? 'bg-surface text-foreground shadow-raised'
                              : 'text-muted hover:text-foreground',
                          )}
                        >
                          Line
                        </button>
                      </div>
                    </SettingCard>

                    <SettingCard
                      settingId="accent"
                      title="Accent color"
                      description="Buttons, highlights and focus follow your accent. Graph and diff colors keep their meaning."
                      className="p-3"
                    >
                      <div className="flex flex-wrap items-center gap-3">
                        {ACCENTS.map((accent) => (
                          <Hint key={accent.id} label={accent.label}>
                            <button
                              type="button"
                              aria-label={`Accent: ${accent.label}`}
                              onClick={() => settings.setAccent(accent.id)}
                              className={cn(
                                'flex size-8 items-center justify-center rounded-pill transition-transform hover:scale-110',
                                settings.accent === accent.id &&
                                  'ring-2 ring-chrome-foreground-70 ring-offset-2 ring-offset-background',
                              )}
                              style={{ background: accent.color }}
                            >
                              {settings.accent === accent.id && (
                                <Check className="size-4 text-white drop-shadow" />
                              )}
                            </button>
                          </Hint>
                        ))}
                        {settings.customAccent ? (
                          <Hint label="Custom">
                            <span className="relative size-8 shrink-0">
                              <button
                                type="button"
                                aria-label="Accent: Custom"
                                aria-pressed={settings.accent === 'custom'}
                                onClick={() => settings.setAccent('custom')}
                                className={cn(
                                  'size-8 rounded-pill transition-transform hover:scale-110',
                                  'flex items-center justify-center',
                                  settings.accent === 'custom' &&
                                    'ring-2 ring-chrome-foreground-70 ring-offset-2 ring-offset-background',
                                )}
                                style={{ background: settings.customAccent }}
                              >
                                {settings.accent === 'custom' && (
                                  <Check className="size-4 text-white drop-shadow" />
                                )}
                              </button>
                              <label
                                className={cn(
                                  'absolute -bottom-0.5 -right-0.5 z-10 flex size-3 cursor-pointer',
                                  'items-center justify-center rounded-pill',
                                  'bg-foreground text-background ring-2 ring-background',
                                )}
                              >
                                <input
                                  type="color"
                                  aria-label="Edit custom accent"
                                  value={settings.customAccent}
                                  onChange={(e) => settings.setCustomAccent(e.target.value)}
                                  onInput={(e) => settings.setCustomAccent(e.currentTarget.value)}
                                  className="absolute inset-0 size-full cursor-pointer opacity-0"
                                />
                                <Pencil
                                  className="pointer-events-none size-1.5"
                                  strokeWidth={2.5}
                                />
                              </label>
                            </span>
                          </Hint>
                        ) : (
                          <Hint label="Custom — pick a color">
                            <label
                              className={cn(
                                'relative flex size-8 cursor-pointer items-center justify-center rounded-pill',
                                'border-2 border-dashed border-chrome-muted-55 bg-surface-raised',
                                'transition-transform hover:scale-110',
                              )}
                            >
                              <input
                                type="color"
                                aria-label="Pick custom accent"
                                value={DEFAULT_CUSTOM_ACCENT}
                                onChange={(e) => settings.setCustomAccent(e.target.value)}
                                onInput={(e) => settings.setCustomAccent(e.currentTarget.value)}
                                className="absolute inset-0 size-full cursor-pointer opacity-0"
                              />
                              <Plus className="pointer-events-none size-4 text-muted" />
                            </label>
                          </Hint>
                        )}
                      </div>
                    </SettingCard>

                    <SettingCard
                      settingId="authors"
                      title="Graph authors"
                      description="Avatar on the left of each commit message, or muted name after the message."
                    >
                      <SettingRow
                        title="Show author avatars"
                        description="Gravatar when available, otherwise initials. Turn off for the compact name-only row."
                        control={
                          <Switch
                            checked={graphAuthorMode === 'avatar'}
                            onCheckedChange={(on) => setGraphAuthorMode(on ? 'avatar' : 'text')}
                          />
                        }
                      />
                    </SettingCard>

                    <SettingCard
                      settingId="zoom"
                      title="Zoom"
                      description={
                        <>
                          Also <Kbd>{modKey()}</Kbd> <Kbd>+</Kbd> / <Kbd>{modKey()}</Kbd>{' '}
                          <Kbd>−</Kbd> anywhere
                        </>
                      }
                      action={
                        <div className="flex items-center gap-1">
                          <Hint
                            label={
                              settings.zoom <= ZOOM_MIN ? 'Already at minimum zoom' : 'Zoom out'
                            }
                          >
                            <Button
                              variant="secondary"
                              size="icon-sm"
                              aria-label="Zoom out"
                              disabled={settings.zoom <= ZOOM_MIN}
                              onClick={settings.zoomOut}
                            >
                              <Minus className="size-3.5" />
                            </Button>
                          </Hint>
                          <button
                            type="button"
                            className="w-14 rounded-shape-sm px-1 py-0.5 text-center font-mono text-xs text-muted hover:text-foreground"
                            title="Reset zoom"
                            onClick={settings.zoomReset}
                          >
                            {Math.round(settings.zoom * 100)}%
                          </button>
                          <Hint
                            label={
                              settings.zoom >= ZOOM_MAX ? 'Already at maximum zoom' : 'Zoom in'
                            }
                          >
                            <Button
                              variant="secondary"
                              size="icon-sm"
                              aria-label="Zoom in"
                              disabled={settings.zoom >= ZOOM_MAX}
                              onClick={settings.zoomIn}
                            >
                              <Plus className="size-3.5" />
                            </Button>
                          </Hint>
                        </div>
                      }
                    />

                    <SettingCard
                      settingId="motion"
                      title="Reduce motion"
                      description="Minimize animations across the app"
                      action={
                        <Switch
                          checked={settings.reduceMotion}
                          onCheckedChange={settings.setReduceMotion}
                        />
                      }
                    />
                  </div>
                )}

                {!noMatches && visibleSection === 'general' && (
                  <div className="flex flex-col gap-4">
                    <SettingCard
                      settingId="commit-box"
                      title="Commit box"
                      description="Show the summary, description, and commit actions at the bottom of Working Copy. When off, use ⌘K → Commit box… or the WIP message button."
                      action={
                        <Switch
                          checked={settings.showCommitBox}
                          onCheckedChange={(v) => settings.setShowCommitBox(v === true)}
                        />
                      }
                    />

                    <SettingCard
                      settingId="sound-feedback"
                      title="Sound feedback"
                      description="Play the system sound for copy, delete, discard, and finished operations"
                      action={
                        <Switch
                          checked={settings.soundFeedback}
                          onCheckedChange={settings.setSoundFeedback}
                        />
                      }
                    />

                    <CliToolCard />

                    <SettingCard
                      settingId="audit-log"
                      title="Audit log"
                      description="On by default. Commands, errors, and timings go to a daily file so a failure can be diagnosed without reproducing it. Passwords, tokens, API keys, and file contents are redacted; a repository is recorded by folder name, not the full path. Help → Open Today's Log."
                      action={
                        <Switch
                          checked={settings.auditLogging}
                          onCheckedChange={(v) => settings.setAuditLogging(v === true)}
                        />
                      }
                    />
                  </div>
                )}

                {!noMatches && visibleSection === 'file-types' && (
                  <div className="flex flex-col gap-4">
                    <FilePreviewSettings />
                    <FileTypesSettings />
                  </div>
                )}

                {!noMatches && visibleSection === 'git' && (
                  <div className="flex flex-col gap-4">
                    <SettingCard
                      settingId="identity"
                      title={repo ? 'Identity for this repository' : 'Global identity'}
                      description={
                        repo
                          ? 'The name and email written on commits made here. Saved to this repository, so it wins over your global git config.'
                          : 'The name and email written on commits when a repository has no identity of its own.'
                      }
                      action={
                        activeProfile ? (
                          <Badge tone="primary" className="mt-0.5">
                            <UserRound className="size-3" /> {activeProfile.label}
                          </Badge>
                        ) : undefined
                      }
                    >
                      <div className="grid grid-cols-2 gap-3">
                        <Field label="Name">
                          <Input
                            value={gitName}
                            onChange={(e) => setGitName(e.target.value)}
                            placeholder="Your Name"
                          />
                        </Field>
                        <Field label="Email">
                          <Input
                            value={gitEmail}
                            onChange={(e) => setGitEmail(e.target.value)}
                            placeholder="you@example.com"
                          />
                        </Field>
                      </div>
                      <div className="mt-3 flex items-center justify-between gap-3">
                        <span className="text-[11px] text-faint">
                          {repo
                            ? `Writes user.name and user.email to ${repo.name}/.git/config`
                            : 'Writes user.name and user.email to ~/.gitconfig'}
                        </span>
                        <Button size="sm" onClick={() => void saveIdentity()}>
                          Save identity
                        </Button>
                      </div>
                    </SettingCard>

                    <SettingCard
                      settingId="profiles"
                      title="Profiles"
                      description="Work and personal identities, each with the hosting accounts linked to it. A repository is assigned to one profile the first time you commit or push, and that choice stays with the repository."
                      action={
                        !addingProfile && settings.profiles.length > 0 ? (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setAddingProfile(true)}
                          >
                            <Plus className="size-3.5" /> New profile
                          </Button>
                        ) : undefined
                      }
                    >
                      <div className="flex flex-col gap-2">
                        {settings.profiles.map((profile) => {
                          const isActive = activeProfile?.id === profile.id;
                          return (
                            <div
                              key={profile.id}
                              className={cn(
                                'rounded-shape-lg border p-3 transition-colors',
                                isActive
                                  ? 'border-accent-40 bg-accent-5'
                                  : 'border-border-subtle bg-surface-raised',
                              )}
                            >
                              <div className="flex items-center gap-3">
                                <Avatar name={profile.name} email={profile.email} size={32} />
                                <div className="min-w-0 flex-1 leading-tight">
                                  <p className="flex items-center gap-2 text-sm font-medium text-foreground">
                                    <span className="truncate">{profile.label}</span>
                                    {isActive && (
                                      <Badge tone="primary">
                                        <Check className="size-3" />{' '}
                                        {repo ? 'In use here' : 'In use'}
                                      </Badge>
                                    )}
                                  </p>
                                  <p className="truncate text-xs text-faint">
                                    {profile.name} · {profile.email}
                                  </p>
                                </div>
                                {!isActive && (
                                  <Button
                                    variant="secondary"
                                    size="sm"
                                    onClick={() => void applyProfile(profile)}
                                  >
                                    {repo ? 'Use for this repo' : 'Use'}
                                  </Button>
                                )}
                                <DropdownMenu>
                                  <DropdownMenuTrigger asChild>
                                    <Button
                                      variant="ghost"
                                      size="icon-sm"
                                      aria-label={`${profile.label} profile actions`}
                                    >
                                      <MoreHorizontal className="size-3.5" />
                                    </Button>
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent align="end">
                                    <DropdownMenuItem
                                      disabled={isActive}
                                      onClick={() => void applyProfile(profile)}
                                    >
                                      <Check />{' '}
                                      {repo ? 'Use for this repo' : 'Use as global identity'}
                                    </DropdownMenuItem>
                                    <DropdownMenuItem
                                      destructive
                                      onClick={() => void removeProfile(profile)}
                                    >
                                      <UserMinus /> Remove profile…
                                    </DropdownMenuItem>
                                  </DropdownMenuContent>
                                </DropdownMenu>
                              </div>
                              {sortedAccounts.length > 0 && (
                                <div className="mt-3 flex flex-col gap-field border-t border-border-subtle pt-2.5">
                                  <div className="flex items-baseline justify-between gap-2">
                                    <span className="text-[11px] font-medium text-faint">
                                      Linked accounts
                                      <span className="font-normal">
                                        {' '}
                                        ·{' '}
                                        {
                                          sortedAccounts.filter(
                                            (a) => profile.accounts?.[a.host] === a.username,
                                          ).length
                                        }{' '}
                                        of {sortedAccounts.length}
                                      </span>
                                    </span>
                                    <span className="text-[11px] text-faint">
                                      Tried first for their host
                                    </span>
                                  </div>
                                  <div className="flex flex-col divide-y divide-border-subtle rounded-shape border border-border-subtle bg-surface">
                                    {sortedAccounts.map((account) => {
                                      const linked =
                                        profile.accounts?.[account.host] === account.username;
                                      return (
                                        <label
                                          key={`${account.host}:${account.username}`}
                                          className="flex cursor-pointer items-center gap-2.5 px-2.5 py-1.5"
                                        >
                                          <span
                                            className={cn(
                                              'flex size-6 shrink-0 items-center justify-center rounded-shape-sm [&_svg]:size-3.5',
                                              linked
                                                ? 'bg-plate text-primary'
                                                : 'bg-surface-raised text-muted',
                                            )}
                                          >
                                            {providerIcon(account.provider)}
                                          </span>
                                          <span className="flex min-w-0 flex-1 items-baseline gap-1.5 text-xs">
                                            <span
                                              className={cn(
                                                'truncate font-medium',
                                                linked ? 'text-foreground' : 'text-muted',
                                              )}
                                            >
                                              {account.username}
                                            </span>
                                            <span className="min-w-0 truncate text-faint">
                                              @ {account.host}
                                            </span>
                                          </span>
                                          <Switch
                                            checked={linked}
                                            aria-label={`Link ${account.username} on ${account.host} to ${profile.label}`}
                                            onCheckedChange={(on) =>
                                              setAccountLinked(profile, account, on === true)
                                            }
                                          />
                                        </label>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}

                        {settings.profiles.length === 0 && !addingProfile && (
                          <SettingEmpty
                            icon={<UsersRound className="size-4" />}
                            title="No profiles yet"
                            description="Add Work and Personal once, then every repository picks the right name, email and account."
                            action={
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => setAddingProfile(true)}
                              >
                                <Plus className="size-3.5" /> New profile
                              </Button>
                            }
                          />
                        )}

                        {addingProfile && (
                          <div className="rounded-shape-lg border border-accent-30 bg-accent-5 p-3">
                            <p className="mb-3 text-xs font-medium text-foreground">New profile</p>
                            <div className="grid grid-cols-3 gap-3">
                              <Field label="Label">
                                <Input
                                  autoFocus
                                  placeholder="Work"
                                  value={profileLabel}
                                  onChange={(e) => setProfileLabel(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') addProfile();
                                    if (e.key === 'Escape') setAddingProfile(false);
                                  }}
                                />
                              </Field>
                              <Field label="Name">
                                <Input
                                  placeholder="Your Name"
                                  value={profileName}
                                  onChange={(e) => setProfileName(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') addProfile();
                                    if (e.key === 'Escape') setAddingProfile(false);
                                  }}
                                />
                              </Field>
                              <Field label="Email">
                                <Input
                                  placeholder="you@company.com"
                                  value={profileEmail}
                                  onChange={(e) => setProfileEmail(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') addProfile();
                                    if (e.key === 'Escape') setAddingProfile(false);
                                  }}
                                />
                              </Field>
                            </div>
                            <div className="mt-3 flex items-center justify-between gap-3">
                              <span className="text-[11px] text-faint">
                                Link hosting accounts to the profile after adding it.
                              </span>
                              <span className="flex gap-2">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => setAddingProfile(false)}
                                >
                                  Cancel
                                </Button>
                                <Button
                                  size="sm"
                                  disabled={
                                    !profileLabel.trim() ||
                                    !profileName.trim() ||
                                    !profileEmail.trim()
                                  }
                                  onClick={addProfile}
                                >
                                  Add profile
                                </Button>
                              </span>
                            </div>
                          </div>
                        )}
                      </div>
                    </SettingCard>

                    <SettingCard
                      settingId="auto-fetch"
                      title="Auto fetch"
                      description="Fetch every remote in the background so teammates' commits show up by themselves. A dead remote shows as Fetch incomplete in the status bar."
                      action={
                        <Select
                          value={String(settings.autoFetchMinutes)}
                          onValueChange={(v) => settings.setAutoFetchMinutes(Number(v))}
                        >
                          <SelectTrigger className="h-8 w-36">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="0">Off</SelectItem>
                            <SelectItem value="1">Every minute</SelectItem>
                            <SelectItem value="5">Every 5 minutes</SelectItem>
                            <SelectItem value="15">Every 15 minutes</SelectItem>
                          </SelectContent>
                        </Select>
                      }
                    />

                    <SettingCard
                      settingId="pull-requests"
                      title="Pull requests"
                      description="Show pull requests in Switch branch, loaded through your connected account."
                      action={
                        <Switch
                          checked={settings.showPullRequests}
                          onCheckedChange={settings.setShowPullRequests}
                        />
                      }
                    />

                    <CloneFolderCard />

                    <GitInstallCard />
                  </div>
                )}

                {!noMatches && visibleSection === 'integrations' && (
                  <div className="flex flex-col gap-4">
                    <SettingCard
                      settingId="editor"
                      title="External Editor"
                      description="Opens the repository from the title bar, and files from the file menu. Only editors found on this machine are listed."
                    >
                      <Field label="Editor">
                        <Select
                          value={settings.externalEditor}
                          onValueChange={(value) =>
                            settings.setExternalEditor(value as ExternalEditor)
                          }
                        >
                          <SelectTrigger className="h-9 w-full [&>span]:flex [&>span]:items-center [&>span]:gap-2 [&>span]:truncate">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none" indicator={false}>
                              <EditorIcon id="none" />
                              None
                            </SelectItem>
                            {isStaleEditor(installedEditors, settings.externalEditor) && (
                              <SelectItem value={settings.externalEditor} indicator={false}>
                                <EditorIcon id={settings.externalEditor} />
                                {externalEditorLabel(settings.externalEditor)} — not installed
                              </SelectItem>
                            )}
                            {installedEditors.map((editor) => (
                              <SelectItem key={editor.id} value={editor.id} indicator={false}>
                                <EditorIcon id={editor.id} />
                                {editor.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </Field>
                    </SettingCard>
                    <SettingCard
                      settingId="shell"
                      title="External Shell"
                      description="Opens the repository from the title bar and Repository → Open in Terminal. Only terminals found on this machine are listed."
                    >
                      <Field label="Terminal">
                        <Select
                          value={settings.externalTerminal}
                          onValueChange={(value) =>
                            settings.setExternalTerminal(value as ExternalTerminal)
                          }
                        >
                          <SelectTrigger className="h-9 w-full [&>span]:flex [&>span]:items-center [&>span]:gap-2 [&>span]:truncate">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none" indicator={false}>
                              <TerminalIcon id="none" />
                              None
                            </SelectItem>
                            {isStaleEditor(installedTerminals, settings.externalTerminal) && (
                              <SelectItem value={settings.externalTerminal} indicator={false}>
                                <TerminalIcon id={settings.externalTerminal} />
                                {externalTerminalLabel(settings.externalTerminal)} — not installed
                              </SelectItem>
                            )}
                            {installedTerminals.map((terminal) => (
                              <SelectItem key={terminal.id} value={terminal.id} indicator={false}>
                                <TerminalIcon id={terminal.id} />
                                {terminal.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </Field>
                    </SettingCard>
                  </div>
                )}

                {!noMatches && visibleSection === 'accounts' && (
                  <div className="flex flex-col gap-4">
                    <AccountsTab />
                    <ForgeHostsCard />
                    <CredentialHelperCard />
                    <SshCard />
                  </div>
                )}

                {!noMatches && visibleSection === 'ai' && (
                  <div className="flex flex-col gap-4">
                    <SettingCard
                      settingId="provider"
                      title="Provider"
                      description={
                        settings.ai.provider === 'cli'
                          ? 'Uses an AI CLI already installed on this machine — Claude Code, Codex, Cursor CLI, Gemini CLI, OpenCode or Antigravity — with its own login and quota. No API key needed.'
                          : 'Used for commit messages, diff explanations, conflict help and reviews. Local models via Ollama or LM Studio need no API key.'
                      }
                      action={
                        <Select
                          value={settings.ai.provider}
                          onValueChange={(value) => settings.setAiProvider(value as AiProviderKind)}
                        >
                          <SelectTrigger className="h-8 w-48">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {(Object.keys(AI_PROVIDER_PRESETS) as AiProviderKind[]).map((kind) => (
                              <SelectItem key={kind} value={kind}>
                                {AI_PROVIDER_PRESETS[kind].label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      }
                    >
                      <div className="flex flex-col gap-3">
                        {settings.ai.provider === 'cli' ? (
                          <>
                            <CliAgentPicker />
                            <Field
                              label="Model override"
                              hint="optional, the CLI's default when empty"
                            >
                              <Input
                                value={settings.ai.model}
                                onChange={(e) => settings.setAi({ model: e.target.value })}
                                placeholder="CLI default"
                              />
                            </Field>
                          </>
                        ) : (
                          <>
                            {preset.needsApiKey && (
                              <Field label="API key">
                                <Input
                                  type="password"
                                  value={settings.ai.apiKey}
                                  onChange={(e) => settings.setAi({ apiKey: e.target.value })}
                                  placeholder="sk-…"
                                />
                              </Field>
                            )}
                            <Field
                              label="Base URL"
                              hint={`optional, defaults to ${preset.defaultBaseUrl}`}
                            >
                              <Input
                                value={settings.ai.baseUrl ?? ''}
                                onChange={(e) => settings.setAi({ baseUrl: e.target.value })}
                                placeholder={preset.defaultBaseUrl}
                              />
                            </Field>
                            <ModelField />
                          </>
                        )}
                        <div className="flex items-center justify-between gap-3 border-t border-border-subtle pt-3">
                          <span className="flex items-center gap-1.5 text-xs">
                            {settings.aiReachable === 'ok' && (
                              <>
                                <span className="size-1.5 rounded-pill bg-success" />
                                <span className="text-success">Reachable</span>
                              </>
                            )}
                            {settings.aiReachable === 'fail' && (
                              <>
                                <span className="size-1.5 rounded-pill bg-danger" />
                                <span className="text-danger">
                                  Not reachable. Check the key, URL or that the local server is
                                  running.
                                </span>
                              </>
                            )}
                            {settings.aiReachable === 'unknown' && (
                              <span className="text-faint">Connection not tested yet</span>
                            )}
                          </span>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => void testAi()}
                            disabled={testing}
                          >
                            {testing ? <Spinner /> : <Wifi className="size-3.5" />}
                            Test connection
                          </Button>
                        </div>
                      </div>
                    </SettingCard>
                    <CommitStyleCard />
                    <ReviewStyleCard />
                  </div>
                )}

                {!noMatches && visibleSection === 'shortcuts' && (
                  <SettingCard settingId="shortcuts" title="Keyboard shortcuts">
                    <div className="flex flex-col">
                      {shortcutRows.map(([label, keys], index) => (
                        <div key={label}>
                          {index > 0 && <Separator />}
                          <div className="flex items-center justify-between py-2.5">
                            <span className="text-sm">
                              <SettingsHighlight text={label} />
                            </span>
                            <span className="flex items-center gap-1">
                              {keys.map((key) => (
                                <Kbd key={key}>{key === 'mod' ? modKey() : key}</Kbd>
                              ))}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </SettingCard>
                )}
              </div>
            </div>
          </div>
        </SettingsFilterProvider>
      </DialogContent>
    </Dialog>
  );
}
