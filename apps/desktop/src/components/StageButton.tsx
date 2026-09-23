import { Button, Hint, Icon, stageIconName } from '@bayon/design-system';

export function StageIcon({
  staged,
  scope = 'file',
  className,
}: {
  staged: boolean;
  scope?: 'file' | 'all';
  className?: string;
}) {
  return <Icon name={stageIconName({ staged, all: scope === 'all' })} className={className} />;
}

export function StageButton({
  staged,
  scope = 'file',
  onClick,
}: {
  staged: boolean;
  scope?: 'file' | 'all';
  onClick: () => void;
}) {
  const label = `${staged ? 'Unstage' : 'Stage'} ${scope}`;
  return (
    <Hint label={label} side="left">
      <Button variant="ghost" size="icon-sm" aria-label={label} onClick={onClick}>
        <StageIcon staged={staged} scope={scope} className="size-3.5" />
      </Button>
    </Hint>
  );
}
