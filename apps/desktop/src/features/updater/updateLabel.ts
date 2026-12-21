/** Only show a release label that describes the advertised numeric version. */
export function updateLabel(version: string, displayVersion: unknown): string {
  if (typeof displayVersion !== 'string') return version;
  const parts = /^(\d{2})\.(\d{4})\.(\d{4})\([a-f0-9]{8}\)$/.exec(displayVersion);
  return parts && parts.slice(1).map(Number).join('.') === version ? displayVersion : version;
}
