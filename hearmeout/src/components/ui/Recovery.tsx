import { RecoveryFrame, type RecoveryReason } from './RecoveryFrame';

export function RecoveryScreen({reason, retry, home = false, action = 'try again', homeLabel}: {
  reason: RecoveryReason; retry?: () => void; home?: boolean; action?: string; homeLabel?: string;
}) {
  return <RecoveryFrame reason={reason} retry={retry} home={home} action={action} homeLabel={homeLabel}/>;
}
