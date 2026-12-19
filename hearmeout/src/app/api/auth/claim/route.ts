// Legacy cookie ownership is insufficient proof of control of a mailbox.
// Keep the endpoint closed until a verified recovery flow is available.
export function POST() {
  return Response.json({error:'verified_recovery_required'},{status:403});
}
