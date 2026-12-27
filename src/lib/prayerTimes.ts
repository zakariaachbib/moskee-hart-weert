export function getNextPrayerIndex(prayers: { time: string }[], now = new Date()): number {
  const [hour, minute] = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Amsterdam", hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(now).split(":").map(Number);
  const valid = prayers.map((p, index) => ({ ...p, index })).filter((p) => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(p.time));
  const next = valid.find((p) => {
    const [h, m] = p.time.split(":").map(Number);
    return h * 60 + m > hour * 60 + minute;
  });
  return next?.index ?? valid[0]?.index ?? -1;
}

export function calcIqama(adhan: string, value: string): string {
  if (/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) return value;
  if (!/^[+-]?\d+$/.test(value)) return "";
  const [h, m] = adhan.split(":").map(Number);
  const total = ((h * 60 + m + Number(value)) % 1440 + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}