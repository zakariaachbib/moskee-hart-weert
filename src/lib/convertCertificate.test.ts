import { describe, expect, it } from "vitest";
import { certificateResidence, conversionDateLabel } from "./convertCertificate";

describe("certificate fields", () => {
  it("shows conversion date only when supplied", () => {
    expect(conversionDateLabel(null)).toBe("");
    expect(conversionDateLabel("")).toBe("");
    expect(conversionDateLabel("2026-12-21")).toBe("21-12-2026");
  });
  it("uses only the city for new certificates", () => {
    expect(certificateResidence({ woonplaats: "Weert", woonplaats_ar: "ويرت", adres: "Straat 4, Weert" }))
      .toEqual({ isCity: true, nl: "Weert", ar: "ويرت" });
    expect(certificateResidence({ woonplaats: "", adres: "Straat 4, Weert" }).nl).toBe("");
  });
  it("preserves the address on legacy certificates", () => {
    expect(certificateResidence({ woonplaats: null, adres: "Straat 4, Weert", adres_ar: "Weert" }))
      .toEqual({ isCity: false, nl: "Straat 4, Weert", ar: "Weert" });
  });
});