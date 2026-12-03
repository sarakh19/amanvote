export type ElectionStatus = 'UPCOMING' | 'ACTIVE' | 'CLOSED';

/** Derived from server time and never stored: [startAt, endAt) is ACTIVE. */
export function computeElectionStatus(
  election: { startAt: Date; endAt: Date },
  now: Date = new Date(),
): ElectionStatus {
  if (now < election.startAt) return 'UPCOMING';
  if (now < election.endAt) return 'ACTIVE';
  return 'CLOSED';
}
