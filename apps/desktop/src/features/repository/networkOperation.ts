const active = new Map<string, string>();

export function networkOperationLabel(path: string): string | null {
  return active.get(path) ?? null;
}

export async function serializeNetworkOperation<T>(
  path: string,
  label: string,
  operation: () => Promise<T>,
  onBusy?: (activeLabel: string) => void,
): Promise<T | undefined> {
  const running = active.get(path);
  if (running) {
    onBusy?.(running);
    return undefined;
  }
  active.set(path, label);
  try {
    return await operation();
  } finally {
    if (active.get(path) === label) active.delete(path);
  }
}
