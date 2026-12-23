import type { Metadata } from 'next';
import { RecoveryScreen } from '@/components/ui/Recovery';

export const metadata: Metadata = {
  title: 'Page not found - HearMeOut',
  description: 'This page may have moved. Return to HearMeOut.',
  robots: { index: false, follow: false },
};

export default function NotFound() { return <RecoveryScreen reason="missing" home />; }