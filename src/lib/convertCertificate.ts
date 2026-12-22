export function certificateWitnesses(female: readonly boolean[] = [false, false], extra = false) {
  return Array.from({ length: extra ? 3 : 2 }, (_, i) => ({
    nl: `Getuige ${i + 1}`,
    ar: `${female[i] ? "شاهدة" : "شاهد"} ${new Intl.NumberFormat("ar-u-nu-arab", { useGrouping: false }).format(i + 1)}`,
  }));
}

export function conversionDateLabel(value?: string | null): string {
  if (!value) return "";
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return match ? `${match[3]}-${match[2]}-${match[1]}` : "";
}

// Never relabel a legacy full address as a city.
export function certificateResidence(f: { woonplaats?: string | null; woonplaats_ar?: string | null; adres?: string; adres_ar?: string }) {
  const isCity = f.woonplaats != null;
  return { isCity, nl: isCity ? f.woonplaats : f.adres, ar: isCity ? f.woonplaats_ar : f.adres_ar };
}