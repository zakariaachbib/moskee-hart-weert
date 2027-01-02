import { useState, useMemo } from "react";
import { format, isSunday, addDays, isBefore, startOfDay } from "date-fns";
import { nl } from "date-fns/locale";
import { Calendar } from "@/components/ui/calendar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Phone, Mail, Clock, CalendarDays, AlertTriangle, CheckCircle2, Info, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";
import zaalVerhuur1 from "@/assets/media/zaal-verhuur.jpg";
import zaalVerhuur2 from "@/assets/media/keuken-verhuur.jpg";

const DEFAULT_DURATION_HOURS = 8; // standaard externe verhuur
const MIN_START_HOUR = 8;
const MAX_START_HOUR = 16; // externe: zodat 8u eindigt uiterlijk 00:00
const SUNDAY_MIN_START = "15:30";

// Interne (organisatie-)reserveringen: starttijden van 08:00 tot 22:00 in stappen van 30 min
function generateInternalTimeSlots(date: Date | undefined): string[] {
  if (!date) return [];
  const slots: string[] = [];
  const startHour = isSunday(date) ? 15 : 8;
  const startMin = isSunday(date) ? 30 : 0;
  for (let h = startHour; h <= 22; h++) {
    for (const m of [0, 30]) {
      if (h === startHour && m < startMin) continue;
      if (h === 22 && m > 0) continue;
      slots.push(`${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`);
    }
  }
  return slots;
}

function generateTimeSlots(date: Date | undefined): string[] {
  if (!date) return [];
  const slots: string[] = [];
  if (isSunday(date)) {
    slots.push("15:30");
    slots.push("16:00");
  } else {
    for (let h = MIN_START_HOUR; h <= MAX_START_HOUR; h++) {
      slots.push(`${String(h).padStart(2, "0")}:00`);
      if (h < MAX_START_HOUR) {
        slots.push(`${String(h).padStart(2, "0")}:30`);
      }
    }
  }
  return slots;
}

function addDurationToTime(startTime: string, durationMinutes: number): string {
  const [hours, minutes] = startTime.split(":").map(Number);
  const total = hours * 60 + minutes + durationMinutes;
  const endH = Math.floor(total / 60) % 24;
  const endM = total % 60;
  return `${String(endH).padStart(2, "0")}:${String(endM).padStart(2, "0")}`;
}

function calculateEndTime(startTime: string, durationHours = DEFAULT_DURATION_HOURS): string {
  return addDurationToTime(startTime, durationHours * 60);
}

// Duur-opties voor interne reservering (in minuten)
const INTERNAL_DURATION_OPTIONS: { value: number; label: string }[] = [
  { value: 30, label: "30 minuten" },
  { value: 60, label: "1 uur" },
  { value: 90, label: "1,5 uur" },
  { value: 120, label: "2 uur" },
  { value: 180, label: "3 uur" },
  { value: 240, label: "4 uur" },
];

type Step = "calendar" | "time" | "form" | "summary" | "confirmation";

type BookingMode = "external" | "internal";

export default function Reservering() {
  const { toast } = useToast();
  const { isAdmin, isBeheerder } = useAuth();
  const isStaff = !!(isAdmin || isBeheerder);
  const [step, setStep] = useState<Step>("calendar");
  const [bookingMode, setBookingMode] = useState<BookingMode>("external");
  const [internalDuration, setInternalDuration] = useState<number>(60); // in minuten
  const [date, setDate] = useState<Date>();
  const [startTime, setStartTime] = useState("");
  const [bookedSlots, setBookedSlots] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    name: "",
    phone: "",
    email: "",
    reservationType: "",
    rooms: "1",
    guestCount: "",
    activityType: "",
    notes: "",
    agreed: false,
  });

  const durationMinutes = bookingMode === "internal" ? internalDuration : DEFAULT_DURATION_HOURS * 60;
  const endTime = startTime ? addDurationToTime(startTime, durationMinutes) : "";
  const timeSlots = useMemo(
    () => (bookingMode === "internal" ? generateInternalTimeSlots(date) : generateTimeSlots(date)),
    [date, bookingMode]
  );

  const fetchBookedSlots = async (selectedDate: Date) => {
    const dateStr = format(selectedDate, "yyyy-MM-dd");
    const { data } = await (supabase as any)
      .from("facility_reservations_public")
      .select("start_time")
      .eq("date", dateStr)
      .in("status", ["approved", "pending"]);
    if (data) {
      setBookedSlots(data.map((r: any) => r.start_time?.substring(0, 5)));
    }
  };

  const handleDateSelect = async (d: Date | undefined) => {
    if (!d) return;
    setDate(d);
    setStartTime("");
    await fetchBookedSlots(d);
    setStep("time");
  };

  const handleTimeSelect = (time: string) => {
    setStartTime(time);
    setStep("form");
  };

  const updateField = (field: string, value: string | boolean) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const isFormValid =
    formData.name.trim() &&
    formData.phone.trim() &&
    formData.email.includes("@") &&
    formData.reservationType &&
    formData.activityType &&
    formData.guestCount &&
    formData.agreed;

  const handleSubmit = async () => {
    if (!date || !startTime || !isFormValid) return;
    setLoading(true);
    try {
      const durationHoursValue = bookingMode === "internal"
        ? Math.max(1, Math.round(internalDuration / 60))
        : DEFAULT_DURATION_HOURS;
      const { error } = await supabase.from("facility_reservations").insert({
        name: formData.name.trim(),
        phone: formData.phone.trim(),
        email: formData.email.trim(),
        date: format(date, "yyyy-MM-dd"),
        start_time: startTime + ":00",
        end_time: endTime + ":00",
        duration_hours: durationHoursValue,
        reservation_type: formData.reservationType,
        rooms: parseInt(formData.rooms),
        guest_count: parseInt(formData.guestCount) || 0,
        activity_type: formData.activityType,
        notes: bookingMode === "internal"
          ? `[INTERNE RESERVERING — ${internalDuration} min] ${formData.notes || ""}`.trim()
          : formData.notes || null,
        status: bookingMode === "internal" && isStaff ? "approved" : "pending",
      });
      if (error) throw error;

      const emailData = {
        name: formData.name.trim(),
        phone: formData.phone.trim(),
        email: formData.email.trim(),
        date: format(date, "d MMMM yyyy", { locale: nl }),
        start_time: startTime,
        end_time: endTime,
        reservation_type: formData.reservationType,
        rooms: formData.rooms,
        guest_count: formData.guestCount || "0",
        activity_type: formData.activityType,
        notes: formData.notes || null,
      };

      // Send admin notification + confirmation to applicant in parallel
      const [adminEmail, confirmEmail] = await Promise.allSettled([
        supabase.functions.invoke("send-email", {
          body: { type: "facility_reservation", data: emailData },
        }),
        supabase.functions.invoke("send-email", {
          body: { type: "facility_reservation_confirmation", data: emailData },
        }),
      ]);

      if (adminEmail.status === "rejected" || (adminEmail.status === "fulfilled" && adminEmail.value.error)) {
        console.error("Admin email failed:", adminEmail);
      }
      if (confirmEmail.status === "rejected" || (confirmEmail.status === "fulfilled" && confirmEmail.value.error)) {
        console.error("Confirmation email failed:", confirmEmail);
      }
      setStep("confirmation");
    } catch (err: any) {
      console.error("Reservation error:", err);
      toast({ title: "Fout", description: "Er ging iets mis bij het verzenden. Probeer het opnieuw.", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const reservationTypeLabel: Record<string, string> = {
    hall: "Alleen zaal",
    kitchen: "Alleen keuken",
    hall_and_kitchen: "Zaal + keuken",
  };

  const activityTypeLabel: Record<string, string> = {
    feest: "Feest (zonder muziek)",
    familie: "Familie bijeenkomst",
    vergadering: "Vergadering",
    overig: "Overig",
  };

  return (
    <div className="bg-background min-h-screen">
      {/* Hero */}
      <section className="bg-brown text-cream py-16 md:py-20">
        <div className="container max-w-3xl text-center">
          <h1 className="font-heading text-3xl md:text-4xl lg:text-5xl mb-4">
            Zaal- en keukenreservering
          </h1>
          <p className="text-cream/70 text-base md:text-lg leading-relaxed max-w-2xl mx-auto">
            Via dit formulier kunt u een reserveringsaanvraag indienen voor een zaal, de keuken of beide.
            Externe verhuur duurt minimaal 8 uur. Voor interne organisatie-reserveringen is een flexibele duur vanaf 30 minuten beschikbaar.
          </p>
        </div>
      </section>

      {/* Photo banner */}
      <section className="container max-w-4xl -mt-6 mb-4 relative z-10">
        <div className="grid grid-cols-2 gap-4">
          <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} className="overflow-hidden rounded-2xl">
            <img src={zaalVerhuur1} alt="Zaal 1" className="w-full h-48 sm:h-64 object-cover hover:scale-105 transition-transform duration-500" />
          </motion.div>
          <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: 0.1 }} className="overflow-hidden rounded-2xl">
            <img src={zaalVerhuur2} alt="Zaal 2" className="w-full h-48 sm:h-64 object-cover hover:scale-105 transition-transform duration-500" />
          </motion.div>
        </div>
      </section>

      {/* Info cards */}
      <section className="container max-w-4xl -mt-8 mb-8 relative z-10">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-card rounded-xl border border-border p-5 shadow-sm flex gap-3">
            <AlertTriangle className="text-gold shrink-0 mt-0.5" size={20} />
            <div>
              <p className="font-semibold text-sm text-foreground">Zondagsregel</p>
              <p className="text-sm text-muted-foreground mt-1">
                Op zondag is reserveren vóór 15:30 niet mogelijk vanwege onderwijs.
              </p>
            </div>
          </div>
          <div className="bg-card rounded-xl border border-border p-5 shadow-sm flex gap-3">
            <Info className="text-destructive shrink-0 mt-0.5" size={20} />
            <div>
              <p className="font-semibold text-sm text-foreground">Niet toegestaan</p>
              <p className="text-sm text-muted-foreground mt-1">
                Muziek, onderwijs en lezingen zijn niet toegestaan.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Stepper */}
      <section className="container max-w-4xl pb-20">
        {/* Booking mode toggle */}
        <div className="mb-6 bg-card rounded-xl border border-border p-2 shadow-sm flex gap-2">
          <button
            type="button"
            onClick={() => { setBookingMode("external"); setStartTime(""); }}
            className={cn(
              "flex-1 py-3 px-4 rounded-lg text-sm font-medium transition-colors",
              bookingMode === "external" ? "bg-gold text-white" : "text-muted-foreground hover:bg-muted"
            )}
          >
            Externe verhuur (min. 8 uur)
          </button>
          <button
            type="button"
            onClick={() => { setBookingMode("internal"); setStartTime(""); }}
            className={cn(
              "flex-1 py-3 px-4 rounded-lg text-sm font-medium transition-colors",
              bookingMode === "internal" ? "bg-gold text-white" : "text-muted-foreground hover:bg-muted"
            )}
          >
            Interne reservering (organisatie)
          </button>
        </div>

        {bookingMode === "internal" && (
          <div className="mb-6 bg-gold/10 border border-gold/20 rounded-lg p-4 flex gap-3 text-sm">
            <Info size={18} className="text-gold shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-foreground">Interne reservering</p>
              <p className="text-muted-foreground mt-1">
                Voor eigen vergaderingen en bijeenkomsten van de organisatie. Flexibele duur vanaf 30 minuten. {isStaff ? "Wordt direct goedgekeurd." : "Wordt eerst door de beheerder goedgekeurd."}
              </p>
            </div>
          </div>
        )}

        {/* Progress bar */}
        {step !== "confirmation" && (
          <div className="flex items-center gap-2 mb-8">
            {(["calendar", "time", "form", "summary"] as Step[]).map((s, i) => (
              <div key={s} className="flex-1 flex items-center gap-2">
                <div
                  className={cn(
                    "w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold transition-colors",
                    step === s || (["calendar", "time", "form", "summary"].indexOf(step) > i)
                      ? "bg-gold text-white"
                      : "bg-muted text-muted-foreground"
                  )}
                >
                  {i + 1}
                </div>
                {i < 3 && (
                  <div className={cn(
                    "flex-1 h-0.5 transition-colors",
                    ["calendar", "time", "form", "summary"].indexOf(step) > i ? "bg-gold" : "bg-muted"
                  )} />
                )}
              </div>
            ))}
          </div>
        )}

        <AnimatePresence mode="wait">
          {/* Step 1: Calendar */}
          {step === "calendar" && (
            <motion.div key="cal" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }}>
              <div className="bg-card rounded-xl border border-border p-6 shadow-sm">
                <h2 className="font-heading text-xl mb-1">Kies een datum</h2>
                <p className="text-sm text-muted-foreground mb-4">Selecteer de gewenste datum voor uw reservering.</p>
                <Calendar
                  mode="single"
                  selected={date}
                  onSelect={handleDateSelect}
                  locale={nl}
                  disabled={(d) => isBefore(startOfDay(d), startOfDay(new Date()))}
                  className="p-3 pointer-events-auto w-full [&_.rdp-months]:w-full [&_.rdp-month]:w-full [&_.rdp-table]:w-full [&_.rdp-head_cell]:w-auto [&_.rdp-cell]:w-auto [&_.rdp-cell]:flex-1 [&_.rdp-head_cell]:flex-1 [&_.rdp-row]:flex [&_.rdp-head_row]:flex [&_.rdp-day]:h-12 [&_.rdp-day]:w-full"
                />
              </div>
            </motion.div>
          )}

          {/* Step 2: Time selection */}
          {step === "time" && date && (
            <motion.div key="time" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }}>
              <div className="bg-card rounded-xl border border-border p-6 shadow-sm">
                <div className="flex items-center justify-between mb-1">
                  <h2 className="font-heading text-xl">Kies een starttijd</h2>
                  <button onClick={() => setStep("calendar")} className="text-sm text-gold hover:underline">← Datum wijzigen</button>
                </div>
                <p className="text-sm text-muted-foreground mb-2">
                  {format(date, "EEEE d MMMM yyyy", { locale: nl })}
                </p>
                {isSunday(date) && (
                  <div className="bg-gold/10 border border-gold/20 rounded-lg p-3 mb-4 flex gap-2 text-sm">
                    <AlertTriangle size={16} className="text-gold shrink-0 mt-0.5" />
                    <span>Het is zondag — reserveringen starten pas vanaf 15:30 vanwege onderwijs.</span>
                  </div>
                )}
                {bookingMode === "internal" && (
                  <div className="mt-4 mb-2">
                    <Label className="text-sm font-medium">Duur van de reservering</Label>
                    <Select value={String(internalDuration)} onValueChange={(v) => setInternalDuration(Number(v))}>
                      <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {INTERNAL_DURATION_OPTIONS.map((o) => (
                          <SelectItem key={o.value} value={String(o.value)}>{o.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-3 mt-4">
                  {timeSlots.map((slot) => {
                    const isBooked = bookedSlots.includes(slot);
                    return (
                      <button
                        key={slot}
                        disabled={isBooked}
                        onClick={() => handleTimeSelect(slot)}
                        className={cn(
                          "py-3 px-2 rounded-lg text-sm font-medium border transition-all",
                          isBooked
                            ? "bg-muted text-muted-foreground border-muted cursor-not-allowed line-through"
                            : startTime === slot
                            ? "bg-gold text-white border-gold"
                            : "bg-card border-border hover:border-gold hover:text-gold"
                        )}
                      >
                        {slot}
                      </button>
                    );
                  })}
                </div>
                {timeSlots.length === 0 && (
                  <p className="text-center text-muted-foreground py-8">Geen beschikbare tijden op deze datum.</p>
                )}
              </div>
            </motion.div>
          )}

          {/* Step 3: Form */}
          {step === "form" && date && startTime && (
            <motion.div key="form" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }}>
              <div className="bg-card rounded-xl border border-border p-6 shadow-sm">
                <div className="flex items-center justify-between mb-1">
                  <h2 className="font-heading text-xl">Reserveringsgegevens</h2>
                  <button onClick={() => setStep("time")} className="text-sm text-gold hover:underline">← Tijd wijzigen</button>
                </div>

                {/* Time summary banner */}
                <div className="bg-gold/10 border border-gold/20 rounded-lg p-4 mb-6 mt-3 flex items-center gap-3">
                  <Clock size={18} className="text-gold shrink-0" />
                  <div className="text-sm">
                    <span className="font-semibold">{format(date, "EEEE d MMMM yyyy", { locale: nl })}</span>
                    <br />
                    Uw reservering loopt van <strong>{startTime}</strong> tot <strong>{endTime}</strong> ({bookingMode === "internal" ? `${internalDuration} min` : "8 uur"})
                  </div>
                </div>

                <div className="space-y-5">
                  {/* Contact info */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <Label htmlFor="name">Naam reserveerder *</Label>
                      <Input id="name" maxLength={200} value={formData.name} onChange={(e) => updateField("name", e.target.value)} placeholder="Uw volledige naam" className="mt-1" />
                    </div>
                    <div>
                      <Label htmlFor="phone">Telefoonnummer *</Label>
                      <Input id="phone" type="tel" maxLength={50} value={formData.phone} onChange={(e) => updateField("phone", e.target.value)} placeholder="+31 6 12345678" className="mt-1" />
                    </div>
                  </div>
                  <div>
                    <Label htmlFor="email">E-mailadres *</Label>
                    <Input id="email" type="email" maxLength={255} value={formData.email} onChange={(e) => updateField("email", e.target.value)} placeholder="uw@email.nl" className="mt-1" />
                  </div>

                  {/* Reservation type */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <Label>Wat wilt u reserveren? *</Label>
                      <Select value={formData.reservationType} onValueChange={(v) => updateField("reservationType", v)}>
                        <SelectTrigger className="mt-1"><SelectValue placeholder="Kies een optie" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="hall">Alleen zaal</SelectItem>
                          <SelectItem value="kitchen">Alleen keuken</SelectItem>
                          <SelectItem value="hall_and_kitchen">Zaal + keuken</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label htmlFor="rooms">Aantal zalen / lokalen</Label>
                      <Select value={formData.rooms} onValueChange={(v) => updateField("rooms", v)}>
                        <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {[1, 2, 3, 4, 5].map((n) => (
                            <SelectItem key={n} value={String(n)}>{n}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <Label htmlFor="guestCount">Aantal personen *</Label>
                      <Input id="guestCount" type="number" min="1" max="10000" value={formData.guestCount} onChange={(e) => updateField("guestCount", e.target.value)} placeholder="Bijv. 50" className="mt-1" />
                    </div>
                    <div>
                      <Label>Type activiteit *</Label>
                      <Select value={formData.activityType} onValueChange={(v) => updateField("activityType", v)}>
                        <SelectTrigger className="mt-1"><SelectValue placeholder="Kies een type" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="feest">Feest (zonder muziek)</SelectItem>
                          <SelectItem value="familie">Familie bijeenkomst</SelectItem>
                          <SelectItem value="vergadering">Vergadering</SelectItem>
                          <SelectItem value="overig">Overig</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div>
                    <Label htmlFor="notes">Opmerkingen</Label>
                    <Textarea id="notes" maxLength={4000} value={formData.notes} onChange={(e) => updateField("notes", e.target.value)} placeholder="Eventuele bijzonderheden..." className="mt-1" rows={3} />
                  </div>

                  {/* Agreement */}
                  <div className="bg-muted/50 rounded-lg p-4 space-y-2">
                    <p className="text-sm font-semibold text-foreground">Reserveringsvoorwaarden</p>
                    <ul className="text-sm text-muted-foreground space-y-1 list-disc list-inside">
                      {bookingMode === "internal" ? (
                        <>
                          <li>{`Duur: ${INTERNAL_DURATION_OPTIONS.find(o => o.value === internalDuration)?.label || `${internalDuration} min`}`}</li>
                          <li>{isStaff ? "Interne reservering — direct goedgekeurd" : "Interne reservering — definitief na goedkeuring door de beheerder"}</li>
                        </>
                      ) : (
                        <>
                          <li>Muziek is niet toegestaan</li>
                          <li>Onderwijs en lezingen zijn niet toegestaan</li>
                          <li>De externe huurperiode duurt minimaal 8 uur</li>
                          <li>De reservering is pas definitief na bevestiging door de beheerder</li>
                        </>
                      )}
                    </ul>
                    <div className="flex items-center gap-2 pt-2">
                      <Checkbox
                        id="agree"
                        checked={formData.agreed}
                        onCheckedChange={(checked) => updateField("agreed", !!checked)}
                      />
                      <Label htmlFor="agree" className="text-sm cursor-pointer">
                        Ik ga akkoord met de reserveringsvoorwaarden *
                      </Label>
                    </div>
                  </div>

                  <Button
                    onClick={() => setStep("summary")}
                    disabled={!isFormValid}
                    className="w-full bg-gold hover:bg-gold-dark text-white py-6"
                  >
                    Bekijk samenvatting
                  </Button>
                </div>
              </div>
            </motion.div>
          )}

          {/* Step 4: Summary */}
          {step === "summary" && date && startTime && (
            <motion.div key="summary" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }}>
              <div className="bg-card rounded-xl border border-border p-6 shadow-sm">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="font-heading text-xl">Samenvatting</h2>
                  <button onClick={() => setStep("form")} className="text-sm text-gold hover:underline">← Gegevens wijzigen</button>
                </div>
                <div className="space-y-3 text-sm">
                  <SummaryRow label="Datum" value={format(date, "EEEE d MMMM yyyy", { locale: nl })} />
                  <SummaryRow label="Tijd" value={`${startTime} – ${endTime} (${bookingMode === "internal" ? `${internalDuration} min` : "8 uur"})`} />
                  <SummaryRow label="Type" value={bookingMode === "internal" ? "Interne reservering (organisatie)" : "Externe verhuur"} />
                  <SummaryRow label="Reservering" value={reservationTypeLabel[formData.reservationType] || formData.reservationType} />
                  <SummaryRow label="Aantal zalen" value={formData.rooms} />
                  <SummaryRow label="Aantal personen" value={formData.guestCount} />
                  <SummaryRow label="Type activiteit" value={activityTypeLabel[formData.activityType] || formData.activityType} />
                  <div className="border-t border-border pt-3 mt-3" />
                  <SummaryRow label="Naam" value={formData.name} />
                  <SummaryRow label="Telefoon" value={formData.phone} />
                  <SummaryRow label="E-mail" value={formData.email} />
                  {formData.notes && <SummaryRow label="Opmerkingen" value={formData.notes} />}
                </div>
                <div className="flex gap-3 mt-6">
                  <Button variant="outline" onClick={() => setStep("form")} className="flex-1">
                    Terug
                  </Button>
                  <Button
                    onClick={handleSubmit}
                    disabled={loading}
                    className="flex-1 bg-gold hover:bg-gold-dark text-white"
                  >
                    {loading ? "Verzenden..." : "Aanvraag versturen"}
                  </Button>
                </div>
              </div>
            </motion.div>
          )}

          {/* Step 5: Confirmation */}
          {step === "confirmation" && date && (
            <motion.div key="confirm" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}>
              <div className="bg-card rounded-xl border border-border p-8 shadow-sm text-center">
                <div className="w-16 h-16 rounded-full bg-green-100 flex items-center justify-center mx-auto mb-4">
                  <CheckCircle2 className="text-green-600" size={32} />
                </div>
                <h2 className="font-heading text-2xl mb-2">Aanvraag ontvangen</h2>
                <p className="text-muted-foreground max-w-md mx-auto mb-2">
                  Uw reserveringsaanvraag is succesvol ontvangen. De reservering is pas definitief na bevestiging door de beheerder.
                </p>
                <p className="text-sm text-muted-foreground max-w-md mx-auto mb-6">
                  Er is een bevestigingsmail verzonden naar <strong className="text-foreground">{formData.email}</strong>.
                </p>

                {/* WhatsApp button */}
                <a
                  href={`https://wa.me/31616958298?text=${encodeURIComponent(
                    `Assalamu alaikum,\n\nIk heb zojuist een reserveringsaanvraag ingediend via de website.\n\n📅 Datum: ${format(date, "d MMMM yyyy", { locale: nl })}\n🕐 Tijd: ${startTime} – ${endTime}\n📍 Type: ${reservationTypeLabel[formData.reservationType] || formData.reservationType}\n👥 Personen: ${formData.guestCount}\n👤 Naam: ${formData.name}\n\nKunt u de reservering bevestigen?\n\nBedankt!`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 bg-[#25D366] hover:bg-[#1ebe57] text-white px-6 py-3 rounded-full text-sm font-semibold transition-colors"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>
                  Bevestig via WhatsApp
                </a>
                <p className="text-xs text-muted-foreground mt-3">
                  Stuur de coördinator direct een bericht voor snellere bevestiging
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Contact coordinator */}
        <div className="mt-10 bg-card rounded-xl border border-border p-6 shadow-sm">
          <h3 className="font-heading text-lg mb-3">Reserveringscoördinator</h3>
          <div className="flex flex-col gap-2 text-sm text-muted-foreground">
            <p className="font-semibold text-foreground">Tarik Ghanmi</p>
            <a href="tel:+31616958298" className="flex items-center gap-2 hover:text-gold transition-colors">
              <Phone size={14} /> +31 6 16958298
            </a>
            <a href="https://wa.me/31616958298?text=Assalamu%20alaikum%2C%20ik%20wil%20graag%20een%20zaal%2Fkeuken%20reservering%20maken." target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-2 bg-[#25D366] hover:bg-[#1ebe57] text-white px-4 py-2 rounded-full text-sm font-semibold transition-colors w-fit">
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>
              WhatsApp
            </a>
            <p className="mt-2 text-xs">
              Voor vragen over reserveringen kunt u contact opnemen met de reserveringscoördinator.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium text-foreground text-right">{value}</span>
    </div>
  );
}
