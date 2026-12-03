import { ar } from '../i18n/ar';
// Convert wall-clock time in the selected IANA zone to UTC without depending on the computer zone.
export function zonedToUtc(value: string, timezone: string): string {
  const desired = new Date(`${value}:00Z`).getTime();
  let instant = desired;
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  for (let i = 0; i < 3; i++) {
    const parts = Object.fromEntries(
      formatter.formatToParts(instant).map((v) => [v.type, v.value]),
    );
    const represented = Date.UTC(
      Number(parts.year),
      Number(parts.month) - 1,
      Number(parts.day),
      Number(parts.hour),
      Number(parts.minute),
      Number(parts.second),
    );
    instant += desired - represented;
  }
  if (localTime(new Date(instant).toISOString(), timezone) !== value)
    throw new Error(ar.thisTimeIsNotAvailableInThe);
  return new Date(instant).toISOString();
}
export function localTime(value: string, timezone: string) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(new Date(value))
      .map((v) => [v.type, v.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}
