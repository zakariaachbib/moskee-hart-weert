export const MAWAQIT_PRAYER_URL = "https://mawaqit.net/nl/m/stichting-islamitische-moskee-weert-weert-6001-xt-netherlands";

export function prayerMinutes(time: string): number | null {
  if (!/^\d{2}:\d{2}$/.test(time)) return null;
  const [hour, minute] = time.split(":").map(Number);
  return hour < 24 && minute < 60 ? hour * 60 + minute : null;
}

export function getNextPrayerIndex(prayers: { time: string }[], now = new Date()): number {
  // Never label an unknown time as the next prayer.
  if (!prayers.length || prayers.some((p) => prayerMinutes(p.time) === null)) return -1;
  const clock = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Amsterdam", hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(now);
  const current = prayerMinutes(clock)!;
  const next = prayers.findIndex((p) => prayerMinutes(p.time)! > current);
  return next === -1 ? 0 : next;
}