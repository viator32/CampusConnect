export interface CampusMetadata {
  platformName: string;
  universityName: string;
  campusLabel: string;
  emailDomains: string[];
  primaryColor: string;
}

export function acceptsCampusEmail(rawEmail: string, domains: readonly string[]): boolean {
  const email = rawEmail.trim();
  const at = email.indexOf('@');
  if (email.length > 254 || at < 1 || at !== email.lastIndexOf('@')) return false;
  const local = email.slice(0, at);
  return /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}$/.test(local)
    && !local.startsWith('.') && !local.endsWith('.') && !local.includes('..')
    && domains.includes(email.slice(at + 1).toLowerCase());
}

export function parseCampusMetadata(value: unknown): CampusMetadata {
  if (
    !value || typeof value !== 'object'
    || !('platformName' in value) || typeof value.platformName !== 'string'
    || !('universityName' in value) || typeof value.universityName !== 'string'
    || !('campusLabel' in value) || typeof value.campusLabel !== 'string'
    || !('primaryColor' in value) || typeof value.primaryColor !== 'string'
    || !/^#[0-9a-f]{6}$/i.test(value.primaryColor)
    || !('emailDomains' in value) || !Array.isArray(value.emailDomains)
    || !value.emailDomains.length || !value.emailDomains.every(domain => typeof domain === 'string')
  ) {
    throw new Error('Invalid campus settings');
  }
  return {
    platformName: value.platformName,
    universityName: value.universityName,
    campusLabel: value.campusLabel,
    emailDomains: value.emailDomains,
    primaryColor: value.primaryColor,
  };
}
