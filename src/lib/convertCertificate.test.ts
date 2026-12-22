import { describe, expect, it } from "vitest";
import { certificateResidence, conversionDateLabel, certificateWitnesses } from "./convertCertificate";

describe("certificate fields", () => {
  it("provides two male witnesses by default", () => {
    expect(certificateWitnesses()).toEqual([{ nl: "Getuige 1", ar: "شاهد ١" }, { nl: "Getuige 2", ar: "شاهد ٢" }]);
  });
  it("allows each witness to be female independently", () => {
    expect(certificateWitnesses([true, false])).toEqual([{ nl: "Getuige 1", ar: "شاهدة ١" }, { nl: "Getuige 2", ar: "شاهد ٢" }]);
    expect(certificateWitnesses([false, true])[1].ar).toBe("شاهدة ٢");
  });
  it("adds only one optional third witness", () => {
    expect(certificateWitnesses([false, true, true], true)).toHaveLength(3);
    expect(certificateWitnesses([false, true, true], true)[2].ar).toBe("شاهدة ٣");
    expect(certificateWitnesses([false, true, true], false)).toHaveLength(2);
  });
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