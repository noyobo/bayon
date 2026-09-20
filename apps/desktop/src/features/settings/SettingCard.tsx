import { cn } from '@bayon/design-system';
import { createContext, Fragment, useContext } from 'react';
import { highlightSettingsQuery, type SettingsFilter } from './settingsSearch';

const SettingsFilterContext = createContext<SettingsFilter | null>(null);

export function SettingsFilterProvider({
  value,
  children,
}: {
  value: SettingsFilter;
  children: React.ReactNode;
}) {
  return <SettingsFilterContext.Provider value={value}>{children}</SettingsFilterContext.Provider>;
}

export function SettingsHighlight({ text }: { text: string }) {
  const filter = useContext(SettingsFilterContext);
  const terms = filter?.terms ?? [];
  if (terms.length === 0) return text;
  return (
    <Fragment>
      {highlightSettingsQuery(text, terms).map((part, index) =>
        part.hit ? (
          <mark key={index} className="rounded-sm bg-primary/25 text-inherit">
            {part.text}
          </mark>
        ) : (
          <Fragment key={index}>{part.text}</Fragment>
        ),
      )}
    </Fragment>
  );
}

function highlighted(node: React.ReactNode): React.ReactNode {
  return typeof node === 'string' ? <SettingsHighlight text={node} /> : node;
}

export function Field({
  label,
  hint,
  children,
}: {
  label: React.ReactNode;
  hint?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5">
      <span className="flex items-center justify-between gap-2 text-xs font-medium text-muted">
        <span>{highlighted(label)}</span>
        {hint && <span className="font-normal text-faint">{hint}</span>}
      </span>
      {children}
    </label>
  );
}

export function SettingCard({
  settingId,
  title,
  description,
  action,
  className,
  children,
}: {
  settingId: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
  children?: React.ReactNode;
}) {
  const filter = useContext(SettingsFilterContext);
  if (filter && !filter.showCard(settingId)) return null;
  return (
    <section
      data-setting-id={settingId}
      className={cn('rounded-lg border border-border bg-surface p-4', className)}
    >
      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-medium">{highlighted(title)}</h3>
          {description && (
            <p className="mt-0.5 text-xs leading-relaxed text-faint">{highlighted(description)}</p>
          )}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      {children && <div className="mt-3">{children}</div>}
    </section>
  );
}

export function SettingRow({
  title,
  description,
  control,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  control: React.ReactNode;
}) {
  return (
    <label className="flex items-center justify-between gap-4 py-1">
      <span className="flex min-w-0 flex-col">
        <span className="text-xs font-medium text-foreground">{highlighted(title)}</span>
        {description && (
          <span className="text-xs leading-relaxed text-faint">{highlighted(description)}</span>
        )}
      </span>
      <span className="shrink-0">{control}</span>
    </label>
  );
}

export function SettingEmpty({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-lg border border-dashed border-border-subtle bg-surface-raised p-4 sm:flex-row sm:items-center">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary/15 text-primary">
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-foreground">{title}</p>
        <p className="text-xs leading-relaxed text-muted">{description}</p>
      </div>
      {action}
    </div>
  );
}
