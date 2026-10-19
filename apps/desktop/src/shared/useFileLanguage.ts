import { useSettings } from '@/features/settings/store';
import { languageOf } from './highlight';

export function useFileLanguage(path: string): string | null {
  const associations = useSettings((state) => state.fileAssociations);
  return languageOf(path, associations);
}
