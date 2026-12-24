'use client';
import { useEffect } from 'react';
import { pickLanguage, translate, type TranslationKey } from '@/lib/i18n';
import { useLoadedLanguage } from '@/lib/useLoadedLanguage';
import { reportClientError } from '@/lib/reportClientError';
import { useOnlineStatus } from '@/lib/useOnlineStatus';
import { RecoveryScreen } from '@/components/ui/Recovery';
export default function AppError({ error, retry, reset }: { error: Error & { digest?: string }; retry?: () => void; reset: () => void }) {
  const language = typeof document === 'undefined' ? 'en' : pickLanguage([document.documentElement.lang || navigator.language]);
  useEffect(() => { reportClientError(error.message || 'render error', error.stack || error.digest || null); }, [error]);
  const textLanguage = useLoadedLanguage(language);
  const t = (key: TranslationKey) => translate(textLanguage, key);
  const online = useOnlineStatus();
  return <RecoveryScreen reason={online ? 'error' : 'offline'} retry={retry ?? reset} home action={t('crash.retry')} homeLabel={t('crash.home')}/>;
}