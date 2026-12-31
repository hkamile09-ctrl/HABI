/**
 * Security test suite specification for Crescendo Firestore rules.
 * Covers the "Dirty Dozen" adversarial payloads defined in security_spec.md.
 * Run in an environment with @firebase/rules-unit-testing + Firestore Emulator.
 */

export const DIRTY_DOZEN_CASES = [
  { id: 1, name: 'Unauthenticated get on channelKits', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Cross-user get on profile/info (PII leak)', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Unverified email write on channelKits', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Owner spoofing on create (ownerId != uid)', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Ghost shadow field (isAdmin: true) on profile', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'ID poisoning (>128 chars or invalid chars)', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Client-spoofed createdAt timestamp', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Oversized string DoW (>max length)', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Array flooding (>max items)', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Value poisoning on update (wrong type)', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Immutable ownerId/createdAt mutation on update', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Cross-user list query on scripts', expected: 'PERMISSION_DENIED' },
] as const;
