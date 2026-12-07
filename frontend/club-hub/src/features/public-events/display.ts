export const CAMPUS_TIME_ZONE = 'Europe/Berlin';

const berlinClock = new Intl.DateTimeFormat('en-GB', {
  timeZone: CAMPUS_TIME_ZONE,
  year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});
const weekday = new Intl.DateTimeFormat('en-GB', { weekday: 'short', timeZone: 'UTC' });
const shortDate = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const fullDate = new Intl.DateTimeFormat('en-GB', {
  weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
});

function parseLocalDate(date: string): Date | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return undefined;
  const parsed = new Date(date + 'T00:00:00Z');
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date
    ? parsed : undefined;
}

export function campusNow(now = new Date()) {
  const values = Object.fromEntries(berlinClock.formatToParts(now).map(x => [x.type, x.value]));
  return {
    date: [values.year, values.month, values.day].join('-'),
    time: [values.hour, values.minute, values.second].join(':'),
  };
}

export function campusWeek(now = new Date()) {
  const { date } = campusNow(now);
  const from = parseLocalDate(date)!;
  from.setUTCDate(from.getUTCDate() - ((from.getUTCDay() + 6) % 7));
  const through = new Date(from);
  through.setUTCDate(through.getUTCDate() + 6);
  return {
    date,
    through: through.toISOString().slice(0, 10),
    label: shortDate.formatRange(from, through),
  };
}

export function dateLabel(date: string, style: 'weekday' | 'short' | 'full' = 'full') {
  const parsed = parseLocalDate(date);
  return parsed ? { weekday, short: shortDate, full: fullDate }[style].format(parsed) : 'Date to be confirmed';
}

export function clockLabel(time: string) {
  return /^\d{2}:\d{2}/.test(time) ? time.slice(0, 5) : 'Time to be confirmed';
}

export function hasStarted(event: { date: string; time: string }, now = new Date()) {
  const current = campusNow(now);
  const time = event.time.length === 5 ? event.time + ':00' : event.time;
  return event.date < current.date || (event.date === current.date && time <= current.time);
}
