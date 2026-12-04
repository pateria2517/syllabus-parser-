import { Temporal as PolyfillTemporal } from 'temporal-polyfill';

function getTemporal() {
  return typeof globalThis.Temporal !== 'undefined' ? globalThis.Temporal : PolyfillTemporal;
}

export function getLocalTimeZone() {
  try {
    return getTemporal().Now.timeZoneId();
  } catch {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  }
}

export function buildZonedDateTime(dateStr, timeStr = '09:00', timeZone = getLocalTimeZone()) {
  const T = getTemporal();
  const normalizedTime = timeStr && timeStr.length >= 5 ? timeStr.slice(0, 5) : '09:00';
  return T.PlainDate.from(dateStr).toPlainDateTime(normalizedTime).toZonedDateTime(timeZone);
}

/**
 * Computes a live DST-safe countdown differential for an exam using Temporal.ZonedDateTime.
 */
export function computeExamCountdown(dateStr, timeStr = '09:00', nowEpochMs = Date.now()) {
  const T = getTemporal();
  const tz = getLocalTimeZone();

  let target;
  let now;
  try {
    now = T.Instant.fromEpochMilliseconds(Math.trunc(nowEpochMs)).toZonedDateTimeISO(tz);
    target = buildZonedDateTime(dateStr, timeStr, tz);
  } catch {
    return {
      valid: false,
      isPast: false,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      urgency: 'unknown',
      humanLabel: 'Invalid date',
      isoDuration: ''
    };
  }

  const diff = now.until(target, { largestUnit: 'day', smallestUnit: 'second' });
  const isPast = diff.sign < 0;
  const abs = diff.abs();

  const days = abs.days || 0;
  const hours = abs.hours || 0;
  const minutes = abs.minutes || 0;
  const seconds = abs.seconds || 0;

  let urgency = 'scheduled';
  if (isPast) {
    urgency = 'concluded';
  } else if (days === 0 && hours < 24) {
    urgency = 'imminent';
  } else if (days <= 3) {
    urgency = 'soon';
  }

  let humanLabel = '';
  try {
    const summaryDuration = T.Duration.from({
      days,
      hours,
      minutes
    });
    if (typeof Intl !== 'undefined' && typeof Intl.DurationFormat === 'function') {
      const formatted = new Intl.DurationFormat('en-US', { style: 'long' }).format(summaryDuration);
      humanLabel = formatted ? (isPast ? `Concluded ${formatted} ago` : `${formatted} remaining`) : 'Less than a minute';
    } else if (typeof summaryDuration.toLocaleString === 'function') {
      const formatted = summaryDuration.toLocaleString('en-US', { style: 'long' });
      humanLabel = formatted ? (isPast ? `Concluded ${formatted} ago` : `${formatted} remaining`) : 'Less than a minute';
    }
  } catch {
    humanLabel = isPast
      ? `Concluded ${days}d ${hours}h ago`
      : `${days}d ${hours}h ${minutes}m remaining`;
  }

  if (!humanLabel) {
    humanLabel = isPast ? 'Concluded just now' : 'Starting momentarily';
  }

  return {
    valid: true,
    isPast,
    days,
    hours,
    minutes,
    seconds,
    urgency,
    humanLabel,
    isoDuration: diff.toString(),
    epochMs: target.epochMilliseconds
  };
}

export function formatMastheadDate(now = new Date()) {
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric'
  })
    .format(now)
    .toUpperCase();
}

export function addDaysIso(daysFromNow) {
  const T = getTemporal();
  return T.Now.plainDateISO().add({ days: daysFromNow }).toString();
}
