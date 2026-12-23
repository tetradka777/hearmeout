// Increment revision only when a new decision is needed. Archive editions before editing.
export const edition = '0.8-draft.3';
export const revision = 'draft-3';
export const required = ['terms','community','privacy','age'] as const;
export type Confirmations = Record<typeof required[number], boolean>;
export function confirmed(value: unknown): value is Confirmations {
  return !!value && typeof value === 'object' && !Array.isArray(value) &&
    required.every(k => Object.hasOwn(value,k) && (value as Confirmations)[k] === true);
}
export const release = {
  approved: false, operator: '', contact: '/contact', effective: '', eligibility: '',
};
export function approved() {
  return release.approved && !edition.includes('draft') && !!release.operator && !!release.contact &&
    !!release.eligibility && Date.parse(release.effective) <= Date.now();
}
