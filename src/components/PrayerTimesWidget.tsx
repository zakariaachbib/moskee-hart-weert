import { useEffect, useState, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useLanguage } from "@/i18n/LanguageContext";
import { getNextPrayerIndex, MAWAQIT_PRAYER_URL, prayerMinutes } from "@/lib/prayerTimes";

interface PrayerTime {
  name: string;
  nameAr: string;
  time: string;
}

interface MawaqitData {
  prayers: Record<string, string>;
  iqamaTimes: Record<string, string> | null;
  jumuah: string | null;
  sunrise: string | null;
  hijriDate: string | null;
}

// Pelt design palette
const COLORS = {
  bg: "#F5F3EE",
  card: "#FFFFFF",
  border: "rgba(0,0,0,0.06)",
  gold: "#B8860B",
  textPrimary: "#2C2C2A",
  textSecondary: "#888780",
};

const FONT_SANS = "'Inter', 'Segoe UI', system-ui, sans-serif";
const FONT_AR = "'Rabat7', 'Amiri', 'Traditional Arabic', serif";

const FONT_TIME = "'Inter', system-ui, sans-serif";
const TIME_COLOR = "#4a4a4a";

function TimeDisplay({ time, color = TIME_COLOR, size = "1.5rem" }: { time: string; color?: string; size?: string }) {
  const parts = time.split(":");
  if (parts.length !== 2) {
    return <span style={{ color, fontFamily: FONT_TIME }}>{time}</span>;
  }
  return (
    <span
      style={{
        fontFamily: FONT_TIME,
        fontVariantNumeric: "tabular-nums",
        fontSize: size,
        fontWeight: 300,
        letterSpacing: "1.5px",
        color,
        lineHeight: 1,
      }}
    >
      {parts[0]}
      <span style={{ color: COLORS.gold, margin: "0 1px" }}>:</span>
      {parts[1]}
    </span>
  );
}

function nowMinutesSeconds(): number {
  const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Amsterdam",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
  const [h, m, s] = fmt.format(new Date()).split(":").map(Number);
  return h * 3600 + m * 60 + s;
}

function toSeconds(time: string): number | null {
  const minutes = prayerMinutes(time);
  return minutes === null ? null : minutes * 60;
}

function formatCountdown(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function CountdownBar({
  prayers,
  iqamaTimes,
}: {
  prayers: PrayerTime[];
  iqamaTimes: Record<string, string> | null;
}) {
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setTick((v) => v + 1), 1000);
    return () => clearInterval(id);
  }, []);

  const info = useMemo(() => {
    void tick;
    if (prayers.length === 0) return null;
    const now = nowMinutesSeconds();

    // Adhan already passed but iqama still ahead?
    for (const p of prayers) {
      const adhan = toSeconds(p.time);
      const iq = iqamaTimes?.[p.name] ? toSeconds(iqamaTimes[p.name]) : null;
      if (adhan !== null && iq !== null && now >= adhan && now < iq) {
        return { label: `Iqama ${p.name}`, nameAr: p.nameAr, target: iq - now, mode: "iqama" as const };
      }
    }

    // Otherwise next adhan
    for (const p of prayers) {
      const adhan = toSeconds(p.time);
      if (adhan !== null && adhan > now) {
        return { label: p.name, nameAr: p.nameAr, target: adhan - now, mode: "adhan" as const };
      }
    }

    // Wrap to Fajr tomorrow
    const fajr = toSeconds(prayers[0].time);
    if (fajr === null) return null;
    return { label: prayers[0].name, nameAr: prayers[0].nameAr, target: 86400 - now + fajr, mode: "adhan" as const };
  }, [prayers, iqamaTimes, tick]);

  if (!info) return null;

  return (
    <div
      style={{
        backgroundColor: COLORS.card,
        border: `1px solid ${COLORS.border}`,
        borderRadius: "12px",
        padding: "14px 16px",
        marginBottom: "1rem",
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        justifyContent: "center",
        gap: "10px 16px",
        textAlign: "center",
      }}
    >
      <span
        style={{
          fontSize: "11px",
          letterSpacing: "2px",
          textTransform: "uppercase",
          color: COLORS.textSecondary,
          fontFamily: FONT_SANS,
          fontWeight: 600,
        }}
      >
        {info.mode === "iqama" ? "Tot iqama" : "Volgend gebed"}
      </span>
      <span style={{ display: "flex", alignItems: "center", gap: "8px" }}>
        <span style={{ fontFamily: FONT_AR, fontSize: "20px", color: COLORS.gold, lineHeight: 1 }}>{info.nameAr}</span>
        <span style={{ fontFamily: FONT_SANS, fontSize: "13px", fontWeight: 500, color: COLORS.textPrimary }}>
          {info.label}
        </span>
      </span>
      <span
        style={{
          fontFamily: FONT_TIME,
          fontVariantNumeric: "tabular-nums",
          fontSize: "1.9rem",
          fontWeight: 300,
          letterSpacing: "2px",
          color: info.mode === "iqama" ? COLORS.gold : TIME_COLOR,
          lineHeight: 1,
        }}
      >
        {formatCountdown(info.target)}
      </span>
    </div>
  );
}

export default function PrayerTimesWidget({ compact = false }: { compact?: boolean }) {
  const { t } = useLanguage();
  const [prayers, setPrayers] = useState<PrayerTime[]>([]);
  const [sunrise, setSunrise] = useState<string | null>(null);
  const [jumuah, setJumuah] = useState<string | null>(null);
  const [iqamaTimes, setIqamaTimes] = useState<Record<string, string> | null>(null);
  const [loading, setLoading] = useState(true);
  const [sourceUnavailable, setSourceUnavailable] = useState(false);
  const [minuteTick, setMinuteTick] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setMinuteTick((tick) => tick + 1), 60_000);
    return () => clearInterval(id);
  }, []);

  const nextPrayerIdx = useMemo(() => {
    if (prayers.length === 0) return -1;
    return getNextPrayerIndex(prayers);
  }, [prayers, minuteTick]);

  function calcIqama(adhan: string, offset: string): string {
    const match = offset.match(/[+-]?\d+/);
    if (!match) return offset;
    const mins = parseInt(match[0]);
    const [h, m] = adhan.split(":").map(Number);
    const total = h * 60 + m + mins;
    const iqH = Math.floor(total / 60) % 24;
    const iqM = total % 60;
    return `${String(iqH).padStart(2, "0")}:${String(iqM).padStart(2, "0")}`;
  }

  useEffect(() => {
    const fetchPrayers = async () => {
      try {
        const { data, error } = await supabase.functions.invoke("mawaqit-prayer-times");
        if (error) throw error;
        const mawaqit = data as MawaqitData;
        const p = mawaqit.prayers;
        if (!p || ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"].some((name) => prayerMinutes(p[name] || "") === null)) {
          throw new Error("Prayer times unavailable");
        }
        setSourceUnavailable(false);
        setPrayers([
          { name: "Fajr", nameAr: "الفجر", time: p.Fajr || "--:--" },
          { name: "Dhuhr", nameAr: "الظهر", time: p.Dhuhr || "--:--" },
          { name: "Asr", nameAr: "العصر", time: p.Asr || "--:--" },
          { name: "Maghrib", nameAr: "المغرب", time: p.Maghrib || "--:--" },
          { name: "Isha", nameAr: "العشاء", time: p.Isha || "--:--" },
        ]);
        setSunrise(mawaqit.sunrise);
        setJumuah(mawaqit.jumuah);
        if (mawaqit.iqamaTimes && p) {
          const computed: Record<string, string> = {};
          for (const [name, offset] of Object.entries(mawaqit.iqamaTimes)) {
            if (p[name]) {
              computed[name] = calcIqama(p[name], offset);
            }
          }
          setIqamaTimes(computed);
        }
      } catch {
        setSourceUnavailable(true);
        setPrayers([
          { name: "Fajr", nameAr: "الفجر", time: "--:--" },
          { name: "Dhuhr", nameAr: "الظهر", time: "--:--" },
          { name: "Asr", nameAr: "العصر", time: "--:--" },
          { name: "Maghrib", nameAr: "المغرب", time: "--:--" },
          { name: "Isha", nameAr: "العشاء", time: "--:--" },
        ]);
      } finally {
        setLoading(false);
      }
    };
    fetchPrayers();
  }, []);

  // Mawaqit now serves its calendar through its own browser application.
  // Use that public display rather than decoding its protected payload or inventing times.
  if (sourceUnavailable) {
    return (
      <section aria-label={t.prayerTimes.title} className="mx-auto max-w-[850px] rounded-2xl bg-cream p-4 sm:p-6">
        <h2 className="mb-3 text-center text-sm font-semibold uppercase tracking-[0.2em] text-gold">{t.prayerTimes.title}</h2>
        <iframe
          src={MAWAQIT_PRAYER_URL}
          title="Mawaqit — Stichting Islamitische Moskee Weert"
          className="w-full rounded-xl border-0"
          style={{ height: compact ? 480 : 620 }}
          referrerPolicy="no-referrer"
        />
        <p className="mt-3 text-center text-xs text-muted-foreground">{t.prayerTimes.source}</p>
        <a href={MAWAQIT_PRAYER_URL} target="_blank" rel="noopener noreferrer" className="mt-2 block text-center text-sm text-gold underline underline-offset-4">
          Mawaqit ↗
        </a>
      </section>
    );
  }

  if (compact) {
    return (
      <div className="flex flex-wrap justify-center gap-4">
        {prayers.map((p) => (
          <div key={p.name} className="flex items-center gap-2 text-sm">
            <span className="font-medium text-gold">{p.name}</span>
            <span className="text-cream/80">{p.time}</span>
          </div>
        ))}
      </div>
    );
  }

  // Build display list with Sunrise inline between Fajr and Dhuhr
  const displayItems: { name: string; nameAr: string; time: string; key: string; isSunrise?: boolean }[] = [];
  prayers.forEach((p, i) => {
    if (i === 1 && sunrise) {
      displayItems.push({ name: "Zonsopgang", nameAr: "الشروق", time: sunrise, key: "sunrise", isSunrise: true });
    }
    displayItems.push({ name: p.name, nameAr: p.nameAr, time: p.time, key: p.name });
  });

  // Dutch date: "Vrijdag 17 april 2026"
  const today = new Date();
  const dutchDate = today.toLocaleDateString("nl-NL", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Amsterdam",
  }).replace(/^./, (c) => c.toUpperCase());

  return (
    <div
      style={{
        backgroundColor: COLORS.bg,
        padding: "2.5rem 1rem",
        borderRadius: "16px",
        maxWidth: "850px",
        margin: "0 auto",
        fontFamily: FONT_SANS,
      }}
    >
      {/* Header */}
      <div style={{ textAlign: "center", marginBottom: "2rem" }}>
        <div
          style={{
            fontSize: "11px",
            letterSpacing: "3px",
            textTransform: "uppercase",
            color: COLORS.gold,
            fontWeight: 600,
            fontFamily: FONT_SANS,
          }}
        >
          {t.prayerTimes.title}
        </div>
        <div
          style={{
            fontSize: "15px",
            color: COLORS.textSecondary,
            marginTop: "8px",
            fontFamily: FONT_SANS,
          }}
        >
          {loading ? t.prayerTimes.loading : dutchDate}
        </div>
      </div>

      {/* Prayer cards grid */}
      {!loading && <CountdownBar prayers={prayers} iqamaTimes={iqamaTimes} />}

      <div className="prayer-grid-pelt">
        {displayItems.map((item) => {
          const prayerIndex = item.isSunrise ? -1 : prayers.findIndex((p) => p.name === item.name);
          const isNext = !item.isSunrise && prayerIndex === nextPrayerIdx;
          return (
            <div
              key={item.key}
              style={{
                position: "relative",
                backgroundColor: COLORS.card,
                border: isNext ? `2px solid ${COLORS.gold}` : `1px solid ${COLORS.border}`,
                borderRadius: "12px",
                padding: "0.85rem 0.5rem 0.9rem",
                textAlign: "center",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "space-between",
                minHeight: "130px",
              }}
            >
              {isNext && (
                <span
                  style={{
                    position: "absolute",
                    top: "-11px",
                    left: "50%",
                    transform: "translateX(-50%)",
                    backgroundColor: COLORS.gold,
                    color: "#FFFFFF",
                    fontSize: "10px",
                    fontWeight: 700,
                    letterSpacing: "1.5px",
                    textTransform: "uppercase",
                    padding: "4px 10px",
                    borderRadius: "999px",
                    fontFamily: FONT_SANS,
                    whiteSpace: "nowrap",
                  }}
                >
                  Volgend
                </span>
              )}

              {/* Arabic name */}
              <div
                style={{
                  fontFamily: FONT_AR,
                  fontSize: "18px",
                  color: COLORS.gold,
                  lineHeight: 1.2,
                  marginTop: "4px",
                }}
              >
                {item.nameAr}
              </div>

              {/* Dutch / prayer name */}
              <div
                style={{
                  fontFamily: FONT_SANS,
                  fontSize: "13px",
                  fontWeight: 500,
                  color: COLORS.textPrimary,
                  marginTop: "4px",
                }}
              >
                {item.name}
              </div>

              {/* Time */}
              <div style={{ marginTop: "10px" }}>
                <TimeDisplay time={item.time} />
              </div>

              {/* Iqama (not for sunrise) */}
              {!item.isSunrise && iqamaTimes?.[item.name] ? (
                <div
                  style={{
                    fontFamily: FONT_SANS,
                    fontSize: "0.65rem",
                    color: "#9a988f",
                    fontWeight: 300,
                    marginTop: "8px",
                    fontVariantNumeric: "tabular-nums",
                    letterSpacing: "0.5px",
                  }}
                >
                  Iqama {iqamaTimes[item.name]}
                </div>
              ) : (
                <div style={{ marginTop: "8px", height: "14px" }} />
              )}
            </div>
          );
        })}
      </div>

      {/* Jumu'ah bar */}
      {jumuah && (
        <div
          style={{
            marginTop: "1rem",
            backgroundColor: COLORS.card,
            border: `1px solid ${COLORS.border}`,
            borderRadius: "12px",
            padding: "10px 16px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: "14px",
          }}
        >
          <span style={{ fontFamily: FONT_AR, fontSize: "20px", color: COLORS.gold, lineHeight: 1 }}>الجمعة</span>
          <span style={{ fontFamily: FONT_SANS, fontSize: "13px", fontWeight: 400, color: COLORS.textPrimary, letterSpacing: "0.3px" }}>
            Jumu'ah
          </span>
          <TimeDisplay time={jumuah} size="1.8rem" />
        </div>
      )}

      {/* Source */}
      <p
        style={{
          textAlign: "center",
          fontSize: "11px",
          color: COLORS.textSecondary,
          marginTop: "1.25rem",
          fontFamily: FONT_SANS,
        }}
      >
        {t.prayerTimes.source}
      </p>

      {/* Responsive grid via styled CSS */}
      <style>{`
        .prayer-grid-pelt {
          display: grid;
          grid-template-columns: repeat(6, 1fr);
          gap: 12px;
        }
        @media (max-width: 900px) {
          .prayer-grid-pelt { grid-template-columns: repeat(3, 1fr); }
        }
        @media (max-width: 520px) {
          .prayer-grid-pelt { grid-template-columns: repeat(2, 1fr); }
        }
      `}</style>
    </div>
  );
}
