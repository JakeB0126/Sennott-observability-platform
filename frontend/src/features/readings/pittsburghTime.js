const zone = 'America/New_York';
const clock = new Intl.DateTimeFormat('en-CA', {
  timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
const display = new Intl.DateTimeFormat('en-US', {
  timeZone: zone, dateStyle: 'medium', timeStyle: 'long',
});

export function wallTime(value) {
  const parts = Object.fromEntries(clock.formatToParts(new Date(value)).map(p => [p.type, p.value]));
  return parts.year + '-' + parts.month + '-' + parts.day + 'T' + parts.hour + ':' + parts.minute;
}

export const localDate = value => wallTime(value).slice(0, 10);
export const stamp = value => value == null ? 'Missing' : display.format(new Date(value));

// Preserve the source precision for collector evidence, including sub-second responses.
export function preciseStamp(iso) {
  const fraction = iso?.match(/T\d{2}:\d{2}:\d{2}(\.\d+)/)?.[1];
  if (!fraction) return stamp(iso);
  return display.formatToParts(new Date(iso)).map(part =>
    part.type === 'second' ? part.value + fraction : part.value).join('');
}

// Validate both modern Pittsburgh offsets against the IANA zone. A spring
// gap has no matching instant, and a repeated autumn minute has two.
export function instants(value) {
  if (!value) return [];
  return ['-04:00', '-05:00'].map(offset => Date.parse(value + offset))
    .filter(ms => Number.isFinite(ms) && wallTime(ms) === value)
    .map(ms => new Date(ms).toISOString());
}
