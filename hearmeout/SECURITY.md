# HearMeOut release and privacy rules

This branch is for isolated review. Do not deploy the draft release or apply its migrations to the live database. There is no verified public security contact yet. Never post credentials or personal data in an issue.

1. For each new route declare actor, object, audience, allowed fields, cost, failure behaviour and cache scope. Default to denial. Test anonymous, pending, two independent users, revoked access, direct calls and concurrent changes. Never trust a client-supplied owner or invert a missing privacy flag into permission.
2. Keep the service role on the server. Review grants as well as RLS, RPC search paths, views, storage and realtime. Use versioned SQL, isolated fixtures, a restore drill and a reviewed roll-forward or rollback plan. No production test writes or generated user cookies.
3. Before changing data use, a provider, a purpose, audience, retention period, permission or device key, review the data map, lawful basis, contracts, international transfers, children's access, moderation and deletion. Update legal text and tests together. Never enable optional storage or a third-party SDK before the necessary decision. A new purpose requires a fresh decision.
4. Keep each published legal edition immutable and archive it at a stable URL. Record its digest and effective date. Rotate the decision revision for substantive changes only. Require operator and qualified counsel approval. Do not treat privacy acknowledgement as general consent. Provide rights even if revised terms are declined.
5. Never ship a provider without signed-off use cases and a tested disconnect and erasure path. HMO_PROVIDER_CLEARANCE must stay unset until all active uses have passed review. The flag is not a licence.
6. Review redacted diagnostics, backup access, dependency audit, secret scans, keyboard and screen-reader access, mobile layouts and a negative access matrix before each release. Block promotion on unresolved high risks. Assign owners and test contact channels before publishing them.

7. Use neutral surfaces for authentication, settings, access, legal, moderation and other functional UI. Use the cream canvas and neutral surface tokens in light mode and pure black in dark mode. Never derive system colours from position, IDs, decorative gradients or artwork. Reserve lime for active controls and semantic colours for meaningful states. Preserve keyboard focus, appearance previews, avatars and music artwork. Check both themes before release.

Project-specific evidence and checklists are maintained locally in docs/audit/HMO-08.
