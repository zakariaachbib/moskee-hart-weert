import { describe, expect, it } from "vitest";
import { calcIqama, getNextPrayerIndex } from "./prayerTimes";
import { extractMawaqitData, mawaqitTimesForDate } from "../../supabase/functions/mawaqit-prayer-times/parser";

describe("Mawaqit connection", () => {
  const data = { calendar: { "11": { "27": ["06:38", "08:39", "12:38", "14:19", "16:34", "18:27"] } }, jumua: "12:37" };
  it("reads Mawaqit's current public screen payload", () => {
    const header = "0123456789abcdef";
    const key = "k3Yq9vT2mW8xR4pL7nB1cZ6hJ0sD5fGa";
    const encoded = btoa(header + [...JSON.stringify(data)].map((c, i) => String.fromCharCode(c.charCodeAt(0) ^ header.charCodeAt(i % 16) ^ key.charCodeAt(i % 32))).join(""));
    expect(extractMawaqitData(`<script id="screen-payload">${encoded}</script>`)).toEqual(data);
  });
  it("still reads the former calendar format", () => {
    expect(extractMawaqitData(`var confData = ${JSON.stringify(data)};`)).toEqual(data);
  });
  it("uses the mosque's local calendar day and six prayer slots", () => {
    const result = mawaqitTimesForDate(data, new Date("2026-12-26T23:30:00Z"));
    expect(result.date).toBe("2026-12-27");
    expect(result.prayers).toEqual({ Fajr: "06:38", Dhuhr: "12:38", Asr: "14:19", Maghrib: "16:34", Isha: "18:27" });
    expect(result.sunrise).toBe("08:39");
  });
  it("rejects missing times instead of returning an empty success", () => {
    expect(() => mawaqitTimesForDate({ calendar: [] })).toThrow();
  });
  it("does not mark Fajr as next when all times are missing", () => {
    expect(getNextPrayerIndex([{ time: "--:--" }])).toBe(-1);
  });
  it("keeps fixed iqama times and resolves minute offsets", () => {
    expect(calcIqama("12:38", "13:00")).toBe("13:00");
    expect(calcIqama("12:38", "+10")).toBe("12:48");
    expect(calcIqama("23:50", "+20")).toBe("00:10");
  });
});