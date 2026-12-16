/** Every provider the extension knows about. Add new ids here first (see docs/ADDING_A_PROVIDER.md). */
export const PROVIDER_IDS = [
  'abuseipdb',
  'virustotal',
  'abusech',
  'hashlookup',
  'echotrail',
  'library',
  'urlscan',
] as const;
export type ProviderId = (typeof PROVIDER_IDS)[number];

export function isProviderId(value: unknown): value is ProviderId {
  return typeof value === 'string' && (PROVIDER_IDS as readonly string[]).includes(value);
}

/**
 * Sources the user turns on one by one in the settings (VirusTotal and AbuseIPDB
 * are always on; Windows processes have their own switch). Off by default.
 */
export const SWITCHABLE_IDS = ['abusech', 'hashlookup', 'urlscan'] as const;
export type SwitchableId = (typeof SWITCHABLE_IDS)[number];

export function isSwitchable(id: ProviderId): id is SwitchableId {
  return (SWITCHABLE_IDS as readonly string[]).includes(id);
}
