import { revokeSession } from '@/lib/identity';
export async function POST() {
  await revokeSession();
  return Response.json({ok:true});
}
