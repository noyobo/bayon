import { Button, Icon, stageIconName } from '@angkorgit/design-system';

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
  return (
    <Button variant="ghost" size="sm" onClick={onClick}>
      <StageIcon staged={staged} scope={scope} /> {staged ? 'Unstage' : 'Stage'} {scope}
    </Button>
  );
}
