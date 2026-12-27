// Mawaqit's public screen payload uses the same decoding as its web viewer.
export function extractMawaqitData(html: string): Record<string, any> {
  const payload = html.match(/<script\b[^>]*\bid=["']screen-payload["'][^>]*>([^<]+)<\/script>/);
  if (payload) {
    const bytes = atob(payload[1].trim());
    const key = "k3Yq9vT2mW8xR4pL7nB1cZ6hJ0sD5fGa";
    let decoded = "";
    for (let i = 16; i < bytes.length; i++) {
      const offset = i - 16;
      decoded += String.fromCharCode(bytes.charCodeAt(i) ^ bytes.charCodeAt(offset % 16) ^ key.charCodeAt(offset % 32));
    }
    return JSON.parse(decoded);
  }

  const assignment = /(?:let|var|const)\s+confData\s*=\s*/.exec(html);
  if (assignment) {
    const start = assignment.index + assignment[0].length;
    let depth = 0;
    let quoted = false;
    let escaped = false;
    for (let i = start; i < html.length; i++) {
      const char = html[i];
      if (quoted) {
        if (escaped) escaped = false;
        else if (char === "\\") escaped = true;
        else if (char === '"') quoted = false;
      } else if (char === '"') quoted = true;
      else if (char === "{") depth++;
      else if (char === "}" && --depth === 0) return JSON.parse(html.slice(start, i + 1));
    }
  }
  throw new Error("Mawaqit prayer data unavailable");
}

export function mawaqitTimesForDate(data: Record<string, any>, now = new Date()) {
  const timezone = data.timezone || "Europe/Amsterdam";
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: timezone, month: "numeric", day: "numeric", year: "numeric" }).formatToParts(now);
  const part = (name: string) => parts.find((p) => p.type === name)!.value;
  const month = String(Number(part("month")) - 1);
  const day = String(Number(part("day")));
  const times = data.calendar?.[month]?.[day];
  const validTime = (value: unknown) => typeof value === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
  if (!Array.isArray(times) || times.length < 6 || !times.slice(0, 6).every(validTime)) {
    throw new Error("Mawaqit has no valid prayer times for today");
  }
  const names = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"];
  const iqama = data.iqamaCalendar?.[month]?.[day];
  return {
    prayers: Object.fromEntries(names.map((name, i) => [name, times[i === 0 ? 0 : i + 1]])),
    sunrise: times[1],
    iqamaTimes: Array.isArray(iqama) && iqama.length >= 5 ? Object.fromEntries(names.map((name, i) => [name, iqama[i]])) : null,
    jumuah: validTime(data.jumua) ? data.jumua : null,
    timezone,
    date: `${part("year")}-${part("month").padStart(2, "0")}-${part("day").padStart(2, "0")}`,
    hijriDate: null,
    source: "Mawaqit - Stichting Islamitische Moskee Weert",
  };
}