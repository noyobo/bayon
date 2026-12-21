import type { GitInstall } from '@/core/ipc';

export function gitSummary(git: GitInstall, identity: boolean, cli: string | null) {
  const warnings: string[] = [];
  if (git.message) warnings.push(git.message);
  if (!identity) warnings.push('Global Git name or email is missing.');
  if (cli && !git.cliPath) warnings.push('The Bayon CLI is outside your PATH.');
  if (git.cliPath && cli !== git.cliPath) warnings.push('Another bayon command is first on PATH.');
  return {
    title: git.version ?? 'Git unavailable',
    warning: warnings.length > 0,
    description:
      warnings.join(' ') || [git.path, cli && 'Bayon CLI ready'].filter(Boolean).join(' · '),
  };
}
