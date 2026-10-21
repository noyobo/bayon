/** Recognize interpreter names without running a shell or scanning beyond the first line. */
export function shebangLanguage(firstLine?: string | null): string | null {
  if (!firstLine?.startsWith('#!')) return null;
  const header = firstLine.split(/[\r\n]/, 1)[0];
  if (header.length > 1024) return null;
  const words =
    header
      .slice(2)
      .match(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g)
      ?.map((word) =>
        word.replace(/"([^"]*)"|'([^']*)'/g, (_, double, single) => double ?? single),
      ) ?? [];
  let command = words.shift()?.split('/').at(-1);
  if (command === 'env') {
    while (words.length) {
      const word = words.shift()!;
      if (
        word === '-S' ||
        word === '--split-string' ||
        word === '-i' ||
        word === '--ignore-environment'
      )
        continue;
      if (word === '-u' || word === '--unset') {
        if (!words.shift()) return null;
        continue;
      }
      if (word.startsWith('--split-string=')) {
        words.unshift(...word.slice('--split-string='.length).split(/\s+/));
        continue;
      }
      if (/^--unset=.+/.test(word) || /^[A-Za-z_][A-Za-z0-9_]*=/.test(word)) continue;
      if (word === '--') {
        command = words.shift()?.split('/').at(-1);
        break;
      }
      if (word.startsWith('-')) return null;
      // A quoted env -S payload can contain both the command and its arguments.
      command = word.split(/\s+/, 1)[0].split('/').at(-1);
      break;
    }
  }
  if (!command) return null;
  if (/^(?:python|pypy)(?:\d+(?:\.\d+)*)?$/.test(command)) return 'python';
  if (/^(?:sh|bash|dash|zsh|ksh)$/.test(command)) return 'bash';
  if (command === 'node' || command === 'nodejs') return 'javascript';
  if (/^ruby(?:\d+(?:\.\d+)*)?$/.test(command)) return 'ruby';
  if (/^php(?:\d+(?:\.\d+)*)?$/.test(command)) return 'php';
  return null;
}
