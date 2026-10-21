import { useSettings } from '@/features/settings/store';
import { languageOf } from './highlight';

export function useFileLanguage(path: string, firstLine?: string | null): string | null {
  const associations = useSettings((state) => state.fileAssociations);
  return languageOf(path, associations, firstLine);
}
