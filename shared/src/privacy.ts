// The privacy notice of the platform, which the page shows to anybody, signed in or not
// (docs/GDPR_ANALYSIS.md section 6, G1).

/** The ending of the page's address that shows the privacy notice. */
export const PRIVACY_HASH = '#/privacy';

/** The address of the privacy notice, from the page's address: what a mail's link holds. */
export function privacyAddress(page: string): string {
  return `${page}${PRIVACY_HASH}`;
}
