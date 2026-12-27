import { describe, expect, it } from "vitest";
import { getNextPrayerIndex, prayerMinutes } from "./prayerTimes";

const prayers = ["06:38", "12:38", "14:20", "16:38", "19:00"].map((time) => ({ time }));
describe("next prayer", () => {
  it("does not mark Fajr when times are missing", () => {
    expect(getNextPrayerIndex(prayers.map(() => ({ time: "--:--" })))).toBe(-1);
    expect(getNextPrayerIndex([])).toBe(-1);
    expect(getNextPrayerIndex([{ time: "06:38" }, { time: "--:--" }])).toBe(-1);
  });
  it("selects Dhuhr at 12:32 Amsterdam winter time", () => {
    expect(getNextPrayerIndex(prayers, new Date("2026-12-27T11:32:00Z"))).toBe(1);
  });
  it("moves on after Dhuhr and wraps after Isha", () => {
    expect(getNextPrayerIndex(prayers, new Date("2026-12-27T11:38:00Z"))).toBe(2);
    expect(getNextPrayerIndex(prayers, new Date("2026-12-27T19:00:00Z"))).toBe(0);
  });
  it("rejects invalid times", () => {
    for (const time of ["--:--", "24:00", "12:60", "NaN:NaN", ""]) expect(prayerMinutes(time)).toBeNull();
  });
});