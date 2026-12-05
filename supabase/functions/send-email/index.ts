import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import nodemailer from "npm:nodemailer@6.9.12";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

// Escape user-supplied strings before HTML interpolation.
function esc(s: unknown): string {
  if (s === null || s === undefined) return "";
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Email types that are safe to call from public forms (no auth required).
const PUBLIC_TYPES = new Set([
  "contact",
  "membership",
  "facility_reservation",
  "facility_reservation_confirmation",
  "tour_request",
  "tour_request_confirmation",
  "waitlist_signup",
  "waitlist_confirmation",
  "crowdfunding_donation",
  "feedback_admin",
  "feedback_confirmation",
  "education_registration",
  "education_registration_confirmation",
  "activity_request",
  "activity_request_confirmation",
  "volunteer_application",
  "volunteer_application_confirmation",
  "beheerder_access_fixed",
]);
// All other types (beheerder_invite, activity_request_approved*, activity_request_rejected)
// require a valid admin JWT.


const BRAND = {
  brown: "#3d2e1a",
  brownLight: "#5a4530",
  gold: "#d4a84b",
  goldLight: "#e8c97a",
  cream: "#faf8f4",
  creamDark: "#f0ebe2",
  text: "#2d2418",
  textLight: "#6b5d4d",
  textMuted: "#9a8b78",
  border: "#e8e0d4",
};

function emailShell(title: string, subtitle: string, body: string): string {
  return `
<!DOCTYPE html>
<html lang="nl" style="color-scheme:light only;">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><meta name="color-scheme" content="light only"></head>
<body style="margin:0;padding:0;background:#f4f1ec;color:#2d2418;font-family:'Segoe UI',Arial,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f1ec;padding:24px 0;">
<tr><td align="center">
<table width="580" cellpadding="0" cellspacing="0" style="max-width:580px;width:100%;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(61,46,26,0.12);">
  <!-- Header -->
  <tr><td style="background:${BRAND.brown};padding:32px 28px;text-align:center;">
    <div style="font-size:11px;letter-spacing:3px;text-transform:uppercase;color:${BRAND.goldLight};margin-bottom:8px;">Stichting Islamitische Moskee Weert</div>
    <h1 style="color:${BRAND.gold};font-size:24px;margin:0;font-weight:700;">${title}</h1>
    ${subtitle ? `<p style="color:${BRAND.cream};font-size:13px;margin:8px 0 0;opacity:0.85;">${subtitle}</p>` : ""}
    <div style="width:60px;height:2px;background:${BRAND.gold};margin:16px auto 0;border-radius:1px;"></div>
  </td></tr>
  <!-- Body -->
  <tr><td style="background:${BRAND.cream};padding:0;">
    <div style="border-left:4px solid ${BRAND.gold};margin:0;">
      <div style="padding:28px 28px 24px;">
        ${body}
      </div>
    </div>
  </td></tr>
  <!-- Footer -->
  <tr><td style="background:${BRAND.creamDark};padding:20px 28px;text-align:center;border-top:1px solid ${BRAND.border};">
    <p style="font-size:12px;color:${BRAND.textMuted};margin:0;">Stichting Islamitische Moskee Weert</p>
    <p style="font-size:11px;color:${BRAND.textMuted};margin:4px 0 0;">Charitastraat 4 · 6001 XT Weert · info@simweert.nl</p>
    <p style="font-size:10px;color:${BRAND.textMuted};margin:8px 0 0;opacity:0.7;">Dit bericht is automatisch verzonden via simweert.nl</p>
  </td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

function detailRow(icon: string, label: string, value: string, alt = false): string {
  return `<tr style="background:${alt ? BRAND.creamDark : BRAND.cream};">
    <td style="padding:12px 16px;font-size:13px;color:${BRAND.textLight};white-space:nowrap;vertical-align:top;width:140px;">
      ${icon} ${label}
    </td>
    <td style="padding:12px 16px;font-size:15px;color:${BRAND.text};font-weight:600;">
      ${esc(value)}
    </td>
  </tr>`;
}

function detailTable(rows: [string, string, string][]): string {
  return `<table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;border-radius:12px;overflow:hidden;border:1px solid ${BRAND.border};margin:16px 0;">
    ${rows.map(([icon, label, value], i) => detailRow(icon, label, value, i % 2 === 1)).join("")}
  </table>`;
}

const typeLabels: Record<string, string> = { hall: "Zaal", kitchen: "Keuken", hall_and_kitchen: "Zaal + keuken" };
const activityLabels: Record<string, string> = { feest: "Feest", familie: "Familie bijeenkomst", vergadering: "Vergadering", overig: "Overig" };

function buildFacilityReservationEmail(data: any): string {
  const body = `
    <p style="font-size:15px;color:${BRAND.text};line-height:1.6;margin:0 0 8px;">
      Er is een nieuwe zaalreservering binnengekomen via de website.
    </p>
    <div style="background:${BRAND.creamDark};border-radius:10px;padding:14px 16px;margin:16px 0;">
      <p style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:${BRAND.textMuted};margin:0 0 4px;">Contactgegevens</p>
    </div>
    ${detailTable([
      ["👤", "Naam", data.name],
      ["📞", "Telefoon", data.phone],
      ["✉️", "E-mail", data.email],
    ])}
    <div style="background:${BRAND.creamDark};border-radius:10px;padding:14px 16px;margin:16px 0;">
      <p style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:${BRAND.textMuted};margin:0 0 4px;">Reserveringsdetails</p>
    </div>
    ${detailTable([
      ["📅", "Datum", data.date],
      ["🕐", "Tijd", `${esc(data.start_time)} – ${esc(data.end_time)}`],
      ["📍", "Type", typeLabels[data.reservation_type] || data.reservation_type],
      ["🏠", "Zalen", String(data.rooms)],
      ["👥", "Personen", String(data.guest_count)],
      ["🎯", "Activiteit", activityLabels[data.activity_type] || data.activity_type],
    ])}
    ${data.notes ? `
    <div style="background:${BRAND.creamDark};border-radius:10px;padding:14px 16px;margin:16px 0;">
      <p style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:${BRAND.textMuted};margin:0 0 6px;">Opmerkingen</p>
      <p style="font-size:14px;color:${BRAND.text};margin:0;line-height:1.5;">${esc(data.notes)}</p>
    </div>` : ""}
  `;
  return emailShell("Nieuwe Zaalreservering", "Er is een nieuwe aanvraag binnengekomen", body);
}

function buildFacilityConfirmationEmail(data: any): string {
  const body = `
    <p style="font-size:15px;color:${BRAND.text};line-height:1.6;margin:0 0 16px;">
      Assalamu alaykum <strong>${esc(data.name)}</strong>,
    </p>
    <p style="font-size:15px;color:${BRAND.text};line-height:1.6;margin:0 0 16px;">
      Hartelijk dank voor uw reserveringsaanvraag. Wij hebben deze in goede orde ontvangen.
      De reservering is pas definitief na bevestiging door onze coördinator.
    </p>
    <div style="background:${BRAND.creamDark};border-radius:10px;padding:14px 16px;margin:16px 0;">
      <p style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:${BRAND.textMuted};margin:0 0 4px;">Uw reservering</p>
    </div>
    ${detailTable([
      ["📅", "Datum", data.date],
      ["🕐", "Tijd", `${esc(data.start_time)} – ${esc(data.end_time)}`],
      ["📍", "Type", typeLabels[data.reservation_type] || data.reservation_type],
      ["👥", "Personen", String(data.guest_count)],
      ["🎯", "Activiteit", activityLabels[data.activity_type] || data.activity_type],
    ])}
    <div style="background:${BRAND.brown};border-radius:12px;padding:18px;margin:20px 0;text-align:center;">
      <p style="font-size:14px;color:${BRAND.cream};margin:0;line-height:1.5;">
        Voor vragen kunt u contact opnemen met onze reserveringscoördinator<br>
        <strong style="color:${BRAND.gold};">Tarik Ghanmi</strong> — 
        <a href="tel:+31616958298" style="color:${BRAND.goldLight};text-decoration:none;">+31 6 16958298</a>
      </p>
    </div>
    <p style="font-size:14px;color:${BRAND.textLight};line-height:1.6;margin:0;">
      Met vriendelijke groet,<br>
      <strong>Stichting Islamitische Moskee Weert</strong>
    </p>
  `;
  return emailShell("Reservering Ontvangen", "Uw aanvraag is in behandeling", body);
}

function buildFacilityApprovedEmail(data: any): string {
  const body = `
    <p style="font-size:15px;color:${BRAND.text};line-height:1.6;margin:0 0 16px;">
      Assalamu alaykum <strong>${esc(data.name)}</strong>,
    </p>
    <p style="font-size:15px;color:${BRAND.text};line-height:1.6;margin:0 0 16px;">
      Goed nieuws: uw reservering is <strong>goedgekeurd</strong> en definitief ingepland.
    </p>
    <div style="background:${BRAND.creamDark};border-radius:10px;padding:14px 16px;margin:16px 0;">
      <p style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:${BRAND.textMuted};margin:0 0 4px;">Uw reservering</p>
    </div>
    ${detailTable([
      ["📅", "Datum", data.date],
      ["🕐", "Tijd", `${esc(data.start_time)} – ${esc(data.end_time)}`],
      ["📍", "Type", typeLabels[data.reservation_type] || data.reservation_type],
      ["👥", "Personen", String(data.guest_count)],
      ["🎯", "Activiteit", activityLabels[data.activity_type] || data.activity_type],
    ])}
    ${data.admin_notes ? `
    <div style="background:${BRAND.creamDark};border-radius:10px;padding:14px 16px;margin:16px 0;">
      <p style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:${BRAND.textMuted};margin:0 0 6px;">Opmerking van de coördinator</p>
      <p style="font-size:14px;color:${BRAND.text};margin:0;line-height:1.5;">${esc(data.admin_notes)}</p>
    </div>` : ""}
    <div style="background:${BRAND.brown};border-radius:12px;padding:18px;margin:20px 0;text-align:center;">
      <p style="font-size:14px;color:${BRAND.cream};margin:0;line-height:1.5;">
        Voor vragen of wijzigingen kunt u contact opnemen met onze reserveringscoördinator<br>
        <strong style="color:${BRAND.gold};">Tarik Ghanmi</strong> — 
        <a href="tel:+31616958298" style="color:${BRAND.goldLight};text-decoration:none;">+31 6 16958298</a>
      </p>
    </div>
    <p style="font-size:14px;color:${BRAND.textLight};line-height:1.6;margin:0;">
      Met vriendelijke groet,<br>
      <strong>Stichting Islamitische Moskee Weert</strong>
    </p>
  `;
  return emailShell("Reservering Goedgekeurd", "Uw reservering is definitief", body);
}

function buildTourApprovedEmail(data: any): string {
  const body = `
    <p style="font-size:15px;color:${BRAND.text};line-height:1.6;margin:0 0 16px;">
      Assalamu alaykum <strong>${esc(data.naam)}</strong>,
    </p>
    <p style="font-size:15px;color:${BRAND.text};line-height:1.6;margin:0 0 16px;">
      Goed nieuws: uw aanvraag voor een <strong>rondleiding</strong> in onze moskee is goedgekeurd en definitief ingepland.
    </p>
    ${detailTable([
      ...(data.datum ? [["\uD83D\uDCC5", "Datum", data.datum] as [string, string, string]] : []),
      ...(data.tijd ? [["\uD83D\uDD50", "Tijd", `${esc(data.tijd)} (60 min)`] as [string, string, string]] : []),
    ])}
    ${data.admin_notes ? `
    <div style="background:${BRAND.creamDark};border-radius:10px;padding:14px 16px;margin:16px 0;">
      <p style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:${BRAND.textMuted};margin:0 0 6px;">Opmerking van de co\u00F6rdinator</p>
      <p style="font-size:14px;color:${BRAND.text};margin:0;line-height:1.5;">${esc(data.admin_notes)}</p>
    </div>` : ""}
    <div style="background:${BRAND.brown};border-radius:12px;padding:18px;margin:20px 0;text-align:center;">
      <p style="font-size:14px;color:${BRAND.cream};margin:0;line-height:1.5;">
        Voor vragen of wijzigingen kunt u contact opnemen met onze rondleidingsco\u00F6rdinator<br>
        <strong style="color:${BRAND.gold};">Tarik Ghanmi</strong> &mdash;
        <a href="tel:+31616958298" style="color:${BRAND.goldLight};text-decoration:none;">+31 6 16958298</a>
      </p>
    </div>
    <p style="font-size:14px;color:${BRAND.textLight};line-height:1.6;margin:0;">
      Met vriendelijke groet,<br>
      <strong>Stichting Islamitische Moskee Weert</strong>
    </p>
  `;
  return emailShell("Rondleiding Bevestigd", "Uw rondleiding is ingepland", body);
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { type, data } = await req.json();

    // Auth gate: non-public types require a valid admin JWT.
    if (!PUBLIC_TYPES.has(type)) {
      const authHeader = req.headers.get("Authorization");
      if (!authHeader?.startsWith("Bearer ")) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), {
          status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const token = authHeader.slice("Bearer ".length);
      const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
      // Allow server-to-server calls using the service-role key (e.g. from create-beheerder / create-preken-uploader).
      const isServiceRole = !!serviceRoleKey && token === serviceRoleKey;
      if (!isServiceRole) {
        const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
        const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
        const callerClient = createClient(supabaseUrl, anonKey, {
          global: { headers: { Authorization: authHeader } },
        });
        const { data: { user } } = await callerClient.auth.getUser();
        if (!user) {
          return new Response(JSON.stringify({ error: "Unauthorized" }), {
            status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
        const { data: isAdmin } = await callerClient.rpc("has_role", {
          _user_id: user.id, _role: "admin",
        });
        let allowed = !!isAdmin;
        // Reservation approval mails may also be sent by beheerders (reserveringscoördinator).
        if (!allowed && (type === "facility_reservation_approved" || type === "tour_request_approved")) {
          const { data: isBeheerder } = await callerClient.rpc("has_role", {
            _user_id: user.id, _role: "beheerder",
          });
          allowed = !!isBeheerder;
        }
        if (!allowed) {
          return new Response(JSON.stringify({ error: "Forbidden" }), {
            status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
      }
    }

    const SMTP_PASSWORD = Deno.env.get("STRATO_SMTP_PASSWORD");
    if (!SMTP_PASSWORD) {
      throw new Error("STRATO_SMTP_PASSWORD is not configured");
    }


    const transporter = nodemailer.createTransport({
      host: "smtp.strato.de",
      port: 465,
      secure: true,
      auth: {
        user: "info@simweert.nl",
        pass: SMTP_PASSWORD,
      },
    });

    let subject = "";
    let text = "";
    let html = "";
    // Default admin recipients (contact, membership, reverts/bekeerlingen, contact, etc.)
    let to = "zakariaachbib@live.nl, sina-2@hotmail.com";
    let cc = "";
    let bcc = "";

    if (type === "contact") {
      subject = `Nieuw contactbericht: ${data.onderwerp}`;
      text = `Er is een nieuw contactbericht ontvangen via de website.\n\nNaam: ${data.naam}\nE-mail: ${data.email}\nOnderwerp: ${data.onderwerp}\n\nBericht:\n${data.bericht}\n\n---\nDit bericht is automatisch verzonden via simweert.nl`;
    } else if (type === "membership") {
      subject = `Nieuwe lidmaatschapsaanvraag: ${data.naam}`;
      text = `Er is een nieuwe lidmaatschapsaanvraag ontvangen via de website.\n\nNaam: ${data.naam}\nE-mail: ${data.email}\nTelefoon: ${data.telefoon || "Niet opgegeven"}\nAdres: ${data.adres || "Niet opgegeven"}\nGeboortedatum: ${data.geboortedatum || "Niet opgegeven"}\nOpmerking: ${data.opmerking || "Geen"}\n\n---\nDit bericht is automatisch verzonden via simweert.nl`;
    } else if (type === "facility_reservation") {
      to = "zakariaachbib@live.nl, sina-2@hotmail.com";
      subject = `Nieuwe zaalreservering: ${data.name} — ${data.date}`;
      html = buildFacilityReservationEmail(data);
      text = `Nieuwe zaalreservering\n\nNaam: ${data.name}\nTelefoon: ${data.phone}\nE-mail: ${data.email}\nDatum: ${data.date}\nTijd: ${data.start_time} – ${data.end_time}\nType: ${typeLabels[data.reservation_type] || data.reservation_type}\nZalen: ${data.rooms}\nPersonen: ${data.guest_count}\nActiviteit: ${activityLabels[data.activity_type] || data.activity_type}\nOpmerkingen: ${data.notes || "Geen"}`;
    } else if (type === "facility_reservation_confirmation") {
      to = data.email;
      subject = `Uw reserveringsaanvraag is ontvangen — ${data.date}`;
      html = buildFacilityConfirmationEmail(data);
      text = `Assalamu alaykum ${data.name},\n\nHartelijk dank voor uw reserveringsaanvraag.\n\nDatum: ${data.date}\nTijd: ${data.start_time} – ${data.end_time}\nType: ${typeLabels[data.reservation_type] || data.reservation_type}\n\nDe reservering is pas definitief na bevestiging door onze coördinator.\n\nMet vriendelijke groet,\nStichting Islamitische Moskee Weert`;
    } else if (type === "facility_reservation_approved") {
      to = data.email;
      subject = `Uw reservering is goedgekeurd — ${data.date}`;
      html = buildFacilityApprovedEmail(data);
      text = `Assalamu alaykum ${data.name},\n\nUw reservering is goedgekeurd en definitief ingepland.\n\nDatum: ${data.date}\nTijd: ${data.start_time} – ${data.end_time}\nType: ${typeLabels[data.reservation_type] || data.reservation_type}\nPersonen: ${data.guest_count}\n${data.admin_notes ? `\nOpmerking: ${data.admin_notes}\n` : ""}\nVoor vragen: Tarik Ghanmi, +31 6 16958298\n\nMet vriendelijke groet,\nStichting Islamitische Moskee Weert`;
    } else if (type === "tour_request") {
      to = "zakariaachbib@live.nl, sina-2@hotmail.com";
      subject = `Nieuwe rondleiding aanvraag: ${data.naam}`;
      const tourBody = `
        <p style="font-size:15px;color:${BRAND.text};line-height:1.6;margin:0 0 8px;">
          Er is een nieuwe rondleiding aanvraag binnengekomen via de website.
        </p>
        <div style="background:${BRAND.creamDark};border-radius:10px;padding:14px 16px;margin:16px 0;">
          <p style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:${BRAND.textMuted};margin:0 0 4px;">Contactgegevens</p>
        </div>
        ${detailTable([
          ["👤", "Naam", data.naam],
          ["✉️", "E-mail", data.email],
        ])}
        <div style="background:${BRAND.creamDark};border-radius:10px;padding:14px 16px;margin:16px 0;">
          <p style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:${BRAND.textMuted};margin:0 0 4px;">Rondleidingsdetails</p>
        </div>
        ${detailTable([
          ...(data.datum ? [["📅", "Gewenste datum", data.datum] as [string, string, string]] : []),
          ...(data.tijd ? [["🕐", "Voorkeurstijd", `${esc(data.tijd)} (60 min)`] as [string, string, string]] : []),
        ])}
        ${data.bericht ? `
        <div style="background:${BRAND.creamDark};border-radius:10px;padding:14px 16px;margin:16px 0;">
          <p style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:${BRAND.textMuted};margin:0 0 6px;">Bericht</p>
          <p style="font-size:14px;color:${BRAND.text};margin:0;line-height:1.5;">${esc(data.bericht)}</p>
        </div>` : ""}
      `;
      html = emailShell("Nieuwe Rondleiding Aanvraag", "Er is een nieuwe aanvraag binnengekomen", tourBody);
      text = `Nieuwe rondleiding aanvraag\n\nNaam: ${data.naam}\nE-mail: ${data.email}\nDatum: ${data.datum || "Niet opgegeven"}\nTijd: ${data.tijd || "Niet opgegeven"}\nBericht: ${data.bericht || "Geen"}`;
    } else if (type === "tour_request_approved") {
      to = data.email;
      subject = `Uw rondleiding is bevestigd${data.datum ? ` \u2014 ${data.datum}` : ""}`;
      html = buildTourApprovedEmail(data);
      text = `Assalamu alaykum ${data.naam},\n\nUw aanvraag voor een rondleiding is goedgekeurd.\n${data.datum ? `\nDatum: ${data.datum}` : ""}${data.tijd ? `\nTijd: ${data.tijd}` : ""}\n${data.admin_notes ? `\nOpmerking: ${data.admin_notes}\n` : ""}\nVoor vragen: Tarik Ghanmi, +31 6 16958298\n\nMet vriendelijke groet,\nStichting Islamitische Moskee Weert`;
    } else if (type === "tour_request_confirmation") {
      to = data.email;
      subject = `Uw rondleiding aanvraag is ontvangen`;
      const confirmBody = `
        <p style="font-size:15px;color:${BRAND.text};line-height:1.6;margin:0 0 16px;">
          Assalamu alaykum <strong>${esc(data.naam)}</strong>,
        </p>
        <p style="font-size:15px;color:${BRAND.text};line-height:1.6;margin:0 0 16px;">
          Hartelijk dank voor uw aanvraag voor een rondleiding in onze moskee.
          Wij hebben deze in goede orde ontvangen en nemen zo snel mogelijk contact met u op om de details te bevestigen.
        </p>
        ${(data.datum || data.tijd) ? `
        <div style="background:${BRAND.creamDark};border-radius:10px;padding:14px 16px;margin:16px 0;">
          <p style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:${BRAND.textMuted};margin:0 0 4px;">Uw aanvraag</p>
        </div>
        ${detailTable([
          ...(data.datum ? [["📅", "Gewenste datum", data.datum] as [string, string, string]] : []),
          ...(data.tijd ? [["🕐", "Voorkeurstijd", `${esc(data.tijd)} (60 min)`] as [string, string, string]] : []),
        ])}` : ""}
        <div style="background:${BRAND.brown};border-radius:12px;padding:18px;margin:20px 0;text-align:center;">
          <p style="font-size:14px;color:${BRAND.cream};margin:0;line-height:1.5;">
            Voor vragen kunt u contact opnemen met onze rondleidingscoördinator<br>
            <strong style="color:${BRAND.gold};">Tarik Ghanmi</strong> — 
            <a href="tel:+31616958298" style="color:${BRAND.goldLight};text-decoration:none;">+31 6 16958298</a>
          </p>
        </div>
        <p style="font-size:14px;color:${BRAND.textLight};line-height:1.6;margin:0;">
          Met vriendelijke groet,<br>
          <strong>Stichting Islamitische Moskee Weert</strong>
        </p>
      `;
      html = emailShell("Rondleiding Aanvraag Ontvangen", "Uw aanvraag is in behandeling", confirmBody);
      text = `Assalamu alaykum ${data.naam},\n\nHartelijk dank voor uw aanvraag voor een rondleiding.\n\n${data.datum ? `Datum: ${esc(data.datum)}\n` : ""}${data.tijd ? `Tijd: ${esc(data.tijd)}\n` : ""}\nWij nemen zo snel mogelijk contact met u op.\n\nMet vriendelijke groet,\nStichting Islamitische Moskee Weert`;
    } else if (type === "waitlist_signup") {
      to = "zakariaachbib@live.nl, sina-2@hotmail.com";
      subject = `Nieuwe wachtlijst inschrijving: ${data.naam}`;
      const waitlistBody = `
        <p style="font-size:15px;color:${BRAND.text};line-height:1.6;margin:0 0 8px;">
          Er is een nieuwe inschrijving op de cursus-wachtlijst binnengekomen via de website.
        </p>
        ${detailTable([
          ["👤", "Naam", data.naam],
          ["✉️", "E-mail", data.email],
          ...(data.telefoon ? [["📞", "Telefoon", data.telefoon] as [string, string, string]] : []),
        ])}
      `;
      html = emailShell("Nieuwe Wachtlijst Inschrijving", "Cursusplatform", waitlistBody);
      text = `Nieuwe wachtlijst inschrijving\n\nNaam: ${data.naam}\nE-mail: ${data.email}\nTelefoon: ${data.telefoon || "Niet opgegeven"}`;
    } else if (type === "waitlist_confirmation") {
      to = data.email;
      subject = `Je staat op de wachtlijst — Cursussen SIM Weert`;
      const confirmBody = `
        <p style="font-size:15px;color:${BRAND.text};line-height:1.6;margin:0 0 16px;">
          Assalamu alaykum <strong>${esc(data.naam)}</strong>,
        </p>
        <p style="font-size:15px;color:${BRAND.text};line-height:1.6;margin:0 0 16px;">
          Hartelijk dank voor je inschrijving op de wachtlijst voor ons cursusplatform. We hebben je aanmelding in goede orde ontvangen.
        </p>
        <p style="font-size:15px;color:${BRAND.text};line-height:1.6;margin:0 0 16px;">
          Zodra de cursussen beschikbaar zijn, ontvang je van ons een bericht.
        </p>
        <div style="background:${BRAND.brown};border-radius:12px;padding:18px;margin:20px 0;text-align:center;">
          <p style="font-size:14px;color:${BRAND.cream};margin:0;line-height:1.5;">
            Heb je vragen? Neem contact met ons op via<br>
            <a href="mailto:info@simweert.nl" style="color:${BRAND.goldLight};text-decoration:none;">info@simweert.nl</a>
          </p>
        </div>
        <p style="font-size:14px;color:${BRAND.textLight};line-height:1.6;margin:0;">
          Met vriendelijke groet,<br>
          <strong>Stichting Islamitische Moskee Weert</strong>
        </p>
      `;
      html = emailShell("Wachtlijst Bevestiging", "Je inschrijving is ontvangen", confirmBody);
      text = `Assalamu alaykum ${data.naam},\n\nHartelijk dank voor je inschrijving op de wachtlijst voor ons cursusplatform.\n\nZodra de cursussen beschikbaar zijn, ontvang je van ons een bericht.\n\nMet vriendelijke groet,\nStichting Islamitische Moskee Weert`;
    } else if (type === "crowdfunding_donation") {
      to = data.email;
      const donorName = data.naam || "Beste donateur";
      const projectTitle = data.projectTitle || "Crowdfunding";
      const bedrag = data.bedrag;

      subject = `Bedankt voor uw donatie aan ${projectTitle} 🤲`;
      html = `
        <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 560px; margin: 0 auto; color: #2d2418;">
          <div style="background: #3d2e1a; padding: 24px; border-radius: 16px 16px 0 0; text-align: center;">
            <h1 style="color: #d4a84b; font-size: 22px; margin: 0;">Jazākumullāhu Khairan</h1>
            <p style="color: #f5f0e8; font-size: 13px; margin: 8px 0 0;">Moge Allah u belonen</p>
          </div>
          <div style="background: #faf8f4; padding: 28px 24px; border: 1px solid #e8e0d4; border-top: none; border-radius: 0 0 16px 16px;">
            <p style="font-size: 15px; line-height: 1.6;">Assalamu alaykum ${esc(donorName)},</p>
            <p style="font-size: 15px; line-height: 1.6;">
              Hartelijk dank voor uw donatie van <strong>€${esc(bedrag)}</strong> aan het project <strong>${esc(projectTitle)}</strong>.
            </p>
            <p style="font-size: 15px; line-height: 1.6;">
              Uw bijdrage draagt bij aan de groei van onze moskee en gemeenschap. Moge Allah uw gulheid rijkelijk belonen.
            </p>
            <div style="background: #f0ebe2; border-radius: 12px; padding: 16px; margin: 20px 0; text-align: center;">
              <p style="font-size: 13px; color: #6b5d4d; margin: 0;">"Wie een moskee bouwt voor Allah, Allah bouwt voor hem een huis in het Paradijs."</p>
              <p style="font-size: 11px; color: #9a8b78; margin: 6px 0 0;">— Sahih al-Bukhari & Muslim</p>
            </div>
            <p style="font-size: 14px; color: #6b5d4d; line-height: 1.6;">
              Met vriendelijke groet,<br>
              <strong>Stichting Islamitische Moskee Weert</strong>
            </p>
          </div>
        </div>
      `;
      text = `Assalamu alaykum ${donorName},\n\nHartelijk dank voor uw donatie van €${bedrag} aan ${projectTitle}.\n\nMoge Allah uw gulheid rijkelijk belonen.\n\nMet vriendelijke groet,\nStichting Islamitische Moskee Weert`;
    } else if (type === "feedback_admin") {
      to = "zakariaachbib@live.nl, sina-2@hotmail.com";
      subject = `Nieuwe website feedback ontvangen`;
      const feedbackBody = `
        <p style="font-size:15px;color:${BRAND.text};line-height:1.6;margin:0 0 8px;">
          Er is nieuwe feedback ontvangen via de website.
        </p>
        ${detailTable([
          ["✉️", "E-mail", data.email],
        ])}
        <div style="background:${BRAND.creamDark};border-radius:10px;padding:14px 16px;margin:16px 0;">
          <p style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:${BRAND.textMuted};margin:0 0 6px;">Feedback</p>
          <p style="font-size:14px;color:${BRAND.text};margin:0;line-height:1.5;">${esc(data.bericht)}</p>
        </div>
      `;
      html = emailShell("Nieuwe Feedback", "Via simweert.nl", feedbackBody);
      text = `Nieuwe feedback\n\nE-mail: ${data.email}\n\nFeedback:\n${data.bericht}`;
    } else if (type === "feedback_confirmation") {
      to = data.email;
      subject = `Bedankt voor je feedback — SIM Weert`;
      const confirmBody = `
        <p style="font-size:15px;color:${BRAND.text};line-height:1.6;margin:0 0 16px;">
          Assalamu alaykum,
        </p>
        <p style="font-size:15px;color:${BRAND.text};line-height:1.6;margin:0 0 16px;">
          Hartelijk dank voor je feedback over onze website. We waarderen het dat je de moeite neemt om ons te helpen verbeteren.
        </p>
        <div style="background:${BRAND.creamDark};border-radius:10px;padding:14px 16px;margin:16px 0;">
          <p style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:${BRAND.textMuted};margin:0 0 6px;">Jouw feedback</p>
          <p style="font-size:14px;color:${BRAND.text};margin:0;line-height:1.5;">${esc(data.bericht)}</p>
        </div>
        <p style="font-size:14px;color:${BRAND.textLight};line-height:1.6;margin:0;">
          Met vriendelijke groet,<br>
          <strong>Stichting Islamitische Moskee Weert</strong>
        </p>
      `;
      html = emailShell("Feedback Ontvangen", "Bedankt voor je bijdrage", confirmBody);
      text = `Assalamu alaykum,\n\nHartelijk dank voor je feedback over onze website.\n\nJouw feedback: ${data.bericht}\n\nMet vriendelijke groet,\nStichting Islamitische Moskee Weert`;
    } else if (type === "education_registration") {
      to = "alnahdaweert@gmail.com, zakariaachbib@live.nl";
      subject = `Nieuwe inschrijving onderwijs: ${data.voornamen} ${data.achternaam}`;
      const regBody = `
        <p style="font-size:15px;color:${BRAND.text};line-height:1.6;margin:0 0 8px;">
          Er is een nieuwe inschrijving voor het onderwijs binnengekomen via de website.
        </p>
        <div style="background:${BRAND.creamDark};border-radius:10px;padding:14px 16px;margin:16px 0;">
          <p style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:${BRAND.textMuted};margin:0 0 4px;">Gegevens leerling</p>
        </div>
        ${detailTable([
          ["👤", "Achternaam", data.achternaam],
          ["👤", "Voornamen", data.voornamen],
          ["📅", "Geboortedatum", data.geboortedatum],
          ["⚧", "Geslacht", data.geslacht === "jongen" ? "Jongen" : "Meisje"],
        ])}
        <div style="background:${BRAND.creamDark};border-radius:10px;padding:14px 16px;margin:16px 0;">
          <p style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:${BRAND.textMuted};margin:0 0 4px;">Gegevens ouder/verzorger</p>
        </div>
        ${detailTable([
          ["👤", "Naam", data.ouder_naam],
          ["📞", "Telefoon", data.telefoon],
          ["📍", "Adres", data.adres],
          ["✉️", "E-mail", data.email],
        ])}
        <div style="background:${BRAND.creamDark};border-radius:10px;padding:14px 16px;margin:16px 0;">
          <p style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:${BRAND.textMuted};margin:0 0 4px;">Extra</p>
        </div>
        ${detailTable([
          ["📸", "Toestemming foto's", data.toestemming_foto ? "Ja" : "Nee"],
          ["✅", "Akkoord privacy", data.akkoord_privacy ? "Ja" : "Nee"],
        ])}
        ${data.opmerkingen ? `
        <div style="background:${BRAND.creamDark};border-radius:10px;padding:14px 16px;margin:16px 0;">
          <p style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:${BRAND.textMuted};margin:0 0 6px;">Opmerkingen</p>
          <p style="font-size:14px;color:${BRAND.text};margin:0;line-height:1.5;">${esc(data.opmerkingen)}</p>
        </div>` : ""}
      `;
      html = emailShell("Nieuwe Inschrijving Onderwijs", "استمارة التسجيل", regBody);
      text = `Nieuwe inschrijving onderwijs\n\nLeerling: ${data.voornamen} ${data.achternaam}\nGeboortedatum: ${data.geboortedatum}\nGeslacht: ${data.geslacht}\n\nOuder/verzorger: ${data.ouder_naam}\nTelefoon: ${data.telefoon}\nAdres: ${data.adres}\nE-mail: ${data.email}\n\nToestemming foto's: ${data.toestemming_foto ? "Ja" : "Nee"}\nOpmerkingen: ${data.opmerkingen || "Geen"}`;
    } else if (type === "education_registration_confirmation") {
      to = data.email;
      subject = `Inschrijving ontvangen — Onderwijs Nahda Weert`;
      const confirmBody = `
        <p style="font-size:15px;color:${BRAND.text};line-height:1.6;margin:0 0 16px;">
          Assalamu alaykum <strong>${esc(data.ouder_naam)}</strong>,
        </p>
        <p style="font-size:15px;color:${BRAND.text};line-height:1.6;margin:0 0 16px;">
          Hartelijk dank voor de inschrijving van <strong>${esc(data.voornamen)} ${esc(data.achternaam)}</strong> voor het onderwijs bij Moskee Nahda Weert. Wij hebben uw aanmelding in goede orde ontvangen.
        </p>
        <div style="background:${BRAND.creamDark};border-radius:10px;padding:14px 16px;margin:16px 0;">
          <p style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:${BRAND.textMuted};margin:0 0 4px;">Inschrijvingsgegevens</p>
        </div>
        ${detailTable([
          ["👤", "Leerling", `${esc(data.voornamen)} ${esc(data.achternaam)}`],
          ["📅", "Geboortedatum", data.geboortedatum],
          ["⚧", "Geslacht", data.geslacht === "jongen" ? "Jongen" : "Meisje"],
        ])}
        <div style="background:${BRAND.brown};border-radius:12px;padding:18px;margin:20px 0;text-align:center;">
          <p style="font-size:14px;color:${BRAND.cream};margin:0;line-height:1.5;">
            Voor vragen kunt u contact opnemen via<br>
            <a href="mailto:Alnahdaweert@gmail.com" style="color:${BRAND.goldLight};text-decoration:none;">Alnahdaweert@gmail.com</a>
          </p>
        </div>
        <p style="font-size:14px;color:${BRAND.textLight};line-height:1.6;margin:0;">
          Met vriendelijke groet,<br>
          <strong>Stichting Islamitische Moskee Weert</strong>
        </p>
      `;
      html = emailShell("Inschrijving Ontvangen", "Uw aanmelding is in behandeling", confirmBody);
      text = `Assalamu alaykum ${data.ouder_naam},\n\nHartelijk dank voor de inschrijving van ${data.voornamen} ${data.achternaam} voor het onderwijs bij Moskee Nahda Weert.\n\nWij hebben uw aanmelding in goede orde ontvangen.\n\nMet vriendelijke groet,\nStichting Islamitische Moskee Weert`;
    } else if (type === "preken_uploader_invite") {
      to = data.email;
      cc = "zakariaachbib@live.nl";
      subject = "Toegang tot preken-upload — Nahda Moskee Weert";
      const loginUrl = "https://www.simweert.nl/preken-upload";
      const inviteBody = `
        <p style="font-size:15px;color:${BRAND.text};line-height:1.6;margin:0 0 16px;">
          Assalamu alaykum ${esc(data.naam || "")},
        </p>
        <p style="font-size:15px;color:${BRAND.text};line-height:1.6;margin:0 0 16px;">
          U heeft toegang gekregen tot het uploaden van preken (vrijdagpreken) op de website van Nahda Moskee Weert. Via het onderstaande portaal kunt u nieuwe preken toevoegen, bijwerken of verwijderen.
        </p>
        <div style="background:${BRAND.creamDark};border-radius:12px;padding:18px 20px;margin:20px 0;border-left:4px solid ${BRAND.gold};">
          <p style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:${BRAND.textMuted};margin:0 0 8px;">Inloggegevens</p>
          <p style="font-size:14px;color:${BRAND.text};margin:0 0 6px;"><strong>E-mail:</strong> ${esc(data.email)}</p>
          <p style="font-size:14px;color:${BRAND.text};margin:0;"><strong>Tijdelijk wachtwoord:</strong> <code style="background:${BRAND.cream};padding:3px 8px;border-radius:4px;font-size:14px;letter-spacing:1px;">${esc(data.password)}</code></p>
        </div>
        <p style="font-size:14px;color:${BRAND.textLight};line-height:1.6;margin:0 0 20px;">
          Wijzig uw wachtwoord direct na de eerste keer inloggen via de knop "Wachtwoord wijzigen" in het portaal. Bewaar deze e-mail veilig en deel uw inloggegevens niet met anderen.
        </p>
        <div style="text-align:center;margin:24px 0;">
          <a href="${loginUrl}" style="display:inline-block;background:${BRAND.gold};color:${BRAND.brown};padding:14px 32px;border-radius:10px;text-decoration:none;font-weight:700;font-size:15px;">Inloggen op preken-portaal</a>
        </div>
        <p style="font-size:13px;color:${BRAND.textMuted};line-height:1.6;margin:20px 0 0;text-align:center;">
          Vragen? Neem contact op via <a href="mailto:info@simweert.nl" style="color:${BRAND.brown};">info@simweert.nl</a>
        </p>
      `;
      html = emailShell("Toegang preken-portaal", "U kunt vanaf nu preken uploaden", inviteBody);
      text = `Assalamu alaykum ${data.naam || ""},\n\nU heeft toegang tot het preken-portaal van Nahda Moskee Weert.\n\nE-mail: ${data.email}\nTijdelijk wachtwoord: ${data.password}\n\nInloggen: ${loginUrl}\n\nWijzig uw wachtwoord direct na de eerste keer inloggen.\n\nMet vriendelijke groet,\nStichting Islamitische Moskee Weert`;
    } else if (type === "edu_admin_invite") {
      const isPreview = !!data.preview_to;
      to = isPreview ? data.preview_to : data.email;
      bcc = isPreview ? "" : "zakariaachbib@live.nl";
      subject = `${isPreview ? "[معاينة] " : ""}صلاحية إدارة بوابة التعليم — مسجد النهضة بويرت`;
      const arFont = `font-family:'Noto Naskh Arabic','Amiri','Scheherazade New','Geeza Pro','Traditional Arabic',Tahoma,Arial,sans-serif;`;
      const p = `font-size:17px;color:${BRAND.text};line-height:2.1;margin:0 0 18px;text-align:right;${arFont}`;
      const inviteBody = `
        <div dir="rtl" lang="ar" style="direction:rtl;text-align:right;${arFont}">
          <p style="${p}font-size:19px;color:${BRAND.brown};">السلام عليكم ورحمة الله وبركاته،</p>
          <p style="${p}">يسعدنا إبلاغكم بأنه تم منحكم صلاحية <strong style="color:${BRAND.brown};">إدارة بوابة التعليم</strong> في مسجد النهضة بويرت.</p>
          <p style="${p}">من خلال هذه البوابة تملكون الإشراف الكامل على: الرسوم والمدفوعات، والحضور والغياب والتأخر، إضافة إلى طلبات التسجيل الجديدة للالتحاق بالتعليم.</p>
          <p style="${p}">يرجى الضغط على الزر أدناه لاختيار كلمة المرور الخاصة بكم والدخول مباشرة إلى البوابة.</p>
          <div style="text-align:center;margin:28px 0;">
            <a href="${data.link}" style="display:inline-block;background:${BRAND.gold};color:${BRAND.brown};padding:16px 42px;border-radius:12px;text-decoration:none;font-weight:700;font-size:17px;${arFont}box-shadow:0 2px 8px rgba(61,46,26,0.15);">تعيين كلمة المرور والدخول</a>
          </div>
          <div style="background:#fdfaf5;border-radius:14px;padding:20px 22px;margin:22px 0;border-right:4px solid ${BRAND.gold};">
            <p style="font-size:16px;color:${BRAND.text};margin:0 0 12px;text-align:right;${arFont}"><strong>بريدكم الإلكتروني:</strong> <span dir="ltr">${esc(data.email)}</span></p>
            <p style="font-size:15px;color:${BRAND.text};margin:0;line-height:2.1;text-align:right;${arFont}">هذا الرابط صالح لمرة واحدة فقط ولمدة 24 ساعة. إذا انتهت صلاحيته، استخدموا خيار «نسيت كلمة المرور» على <span dir="ltr">simweert.nl/login</span>.</p>
          </div>
          <div style="background:${BRAND.creamDark};border-radius:12px;padding:16px 18px;margin:20px 0;text-align:right;${arFont}">
            <p style="font-size:15px;color:${BRAND.text};margin:0;line-height:2;text-align:right;">💡 لأفضل تجربة، يُنصح بفتح هذه الرسالة عبر جهاز الكمبيوتر أو سطح المكتب لاستخدام البوابة بشكل كامل وسهل.</p>
          </div>
          <p style="${p}margin-bottom:6px;">جزاكم الله خيرًا،</p>
          <p style="${p}font-weight:700;color:${BRAND.brown};">بالنيابة عن زكريا أشبيب،<br/><span style="font-weight:normal;font-size:16px;color:${BRAND.text};">مدير الموقع — مسجد النهضة بويرت</span></p>
        </div>
      `;
      html = emailShell("صلاحية إدارة بوابة التعليم", "تعيين كلمة المرور", inviteBody);
      text = `السلام عليكم،\n\nتم منحكم صلاحية إدارة بوابة التعليم في مسجد النهضة بويرت، وتشمل هذه الصلاحية الإشراف على الرسوم والمدفوعات، والحضور والغياب والتأخر، وطلبات التسجيل الجديدة.\n\nتعيين كلمة المرور: ${data.link}\n\nالرابط صالح لمرة واحدة ولمدة 24 ساعة.\n\nملاحظة: لأفضل تجربة، يُنصح بفتح هذه الرسالة عبر جهاز الكمبيوتر.\n\nجزاكم الله خيرًا،\nبالنيابة عن زكريا أشبيب — مدير الموقع، مسجد النهضة بويرت`;
    } else if (type === "edu_temp_admin_invite") {
      const isPreview = !!data.preview_to;
      to = isPreview ? data.preview_to : data.email;
      bcc = isPreview ? "" : "zakariaachbib@live.nl";
      subject = `${isPreview ? "[Voorbeeld] " : ""}Tijdelijke toegang onderwijsportaal — Nahda Moskee Weert`;
      const p = `font-size:16px;color:${BRAND.text};line-height:1.7;margin:0 0 16px;`;
      const body = `
        <p style="${p}">Assalamu alaykum ${esc(data.naam || "")},</p>
        <p style="${p}">Je hebt <strong>tijdelijke beheerderstoegang</strong> gekregen tot het onderwijsportaal van Nahda Moskee Weert, zodat je de laatste updates van de leerlingen en leraren kunt bekijken.</p>
        <div style="background:${BRAND.creamDark};border-radius:12px;padding:16px 20px;margin:20px 0;border-left:4px solid ${BRAND.gold};">
          <p style="font-size:15px;color:${BRAND.text};margin:0;line-height:1.6;"><strong>Geldig tot:</strong> ${esc(data.expires || "")} (1 week)</p>
        </div>
        <div style="background:#fdfaf5;border-radius:12px;padding:16px 20px;margin:20px 0;border-left:4px solid ${BRAND.gold};">
          <p style="font-size:15px;color:${BRAND.text};margin:0 0 6px;line-height:1.6;"><strong>Let op:</strong></p>
          <p style="font-size:15px;color:${BRAND.text};margin:0;line-height:1.7;"><span dir="rtl">سمية</span> (<span dir="ltr">+32 485 30 60 27</span>) staat bij "Geen klas". Zij is geen lerares van een vaste klas maar een <strong>ondersteuning</strong>, en is daarom alleen in de aankondigingen gezet.</p>
        </div>
        <p style="${p}">Klik op de knop hieronder om je eigen wachtwoord in te stellen en direct in te loggen.</p>
        <div style="text-align:center;margin:26px 0;">
          <a href="${data.link}" style="display:inline-block;background:${BRAND.gold};color:${BRAND.brown};padding:14px 34px;border-radius:10px;text-decoration:none;font-weight:700;font-size:16px;">Wachtwoord instellen en inloggen</a>
        </div>
        <p style="font-size:14px;color:${BRAND.textLight};line-height:1.6;margin:0 0 16px;">E-mail: ${esc(data.email)} · De link is eenmalig en 24 uur geldig. Verlopen? Gebruik "Wachtwoord vergeten" op simweert.nl/login. Tip: open het portaal bij voorkeur op een computer.</p>
        <p style="${p}">Met vriendelijke groet,<br/><strong>Namens Zakaria Achbib</strong>, beheerder website — Nahda Moskee Weert</p>
      `;
      html = emailShell("Tijdelijke toegang onderwijsportaal", `Geldig tot ${data.expires || ""}`, body);
      text = `Assalamu alaykum ${data.naam || ""},\n\nJe hebt tijdelijke beheerderstoegang (1 week, tot ${data.expires || ""}) tot het onderwijsportaal om de laatste updates van leerlingen en leraren te bekijken.\n\nLet op: سمية (+32485306027) staat bij "Geen klas": zij is een ondersteuning en staat daarom alleen in de aankondigingen.\n\nWachtwoord instellen: ${data.link}\n\nMet vriendelijke groet,\nNamens Zakaria Achbib, beheerder website`;
    } else if (type === "beheerder_invite") {
      to = data.email;
      subject = "U bent aangesteld als beheerder — Nahda Moskee Weert";
      const loginUrl = "https://www.simweert.nl/login";
      const inviteBody = `
        <p style="font-size:15px;color:${BRAND.text};line-height:1.6;margin:0 0 16px;">
          Assalamu alaykum ${data.naam || ""},
        </p>
        <p style="font-size:15px;color:${BRAND.text};line-height:1.6;margin:0 0 16px;">
          U bent aangesteld als <strong>beperkt beheerder</strong> voor de website van Nahda Moskee Weert. U kunt vanaf nu inloggen en reserveringen, berichten en lidmaatschappen beheren.
        </p>
        <div style="background:${BRAND.creamDark};border-radius:12px;padding:18px 20px;margin:20px 0;border-left:4px solid ${BRAND.gold};">
          <p style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:${BRAND.textMuted};margin:0 0 8px;">Inloggegevens</p>
          <p style="font-size:14px;color:${BRAND.text};margin:0 0 6px;"><strong>E-mail:</strong> ${esc(data.email)}</p>
          <p style="font-size:14px;color:${BRAND.text};margin:0;"><strong>Tijdelijk wachtwoord:</strong> <code style="background:${BRAND.cream};padding:3px 8px;border-radius:4px;font-size:14px;letter-spacing:1px;">${esc(data.password)}</code></p>
        </div>
        <p style="font-size:14px;color:${BRAND.textLight};line-height:1.6;margin:0 0 20px;">
          Wijzig uw wachtwoord direct na de eerste keer inloggen. Bewaar deze e-mail veilig en deel uw inloggegevens nooit met anderen.
        </p>
        <div style="text-align:center;margin:24px 0;">
          <a href="${loginUrl}" style="display:inline-block;background:${BRAND.gold};color:${BRAND.brown};padding:14px 32px;border-radius:10px;text-decoration:none;font-weight:700;font-size:15px;">Inloggen op het beheerpaneel</a>
        </div>
        <p style="font-size:13px;color:${BRAND.textMuted};line-height:1.6;margin:20px 0 0;text-align:center;">
          Heeft u vragen? Neem contact op via <a href="mailto:info@simweert.nl" style="color:${BRAND.brown};">info@simweert.nl</a>
        </p>
      `;
      html = emailShell("Welkom als beheerder", "Toegang tot het beperkt beheerpaneel", inviteBody);
      text = `Assalamu alaykum ${data.naam || ""},\n\nU bent aangesteld als beperkt beheerder voor Nahda Moskee Weert.\n\nE-mail: ${data.email}\nTijdelijk wachtwoord: ${data.password}\n\nLog in op: ${loginUrl}\n\nWijzig uw wachtwoord direct na de eerste keer inloggen.\n\nMet vriendelijke groet,\nStichting Islamitische Moskee Weert`;
    } else if (type === "convert_committee_access_confirmation") {
      to = data.email;
      if (typeof to !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
        throw new Error("Invalid recipient email");
      }
      subject = "Toegang tot het bekeerlingenportaal — Nahda Moskee Weert";
      const portalUrl = "https://www.simweert.nl/bekeerlingen-portaal";
      html = emailShell("Toegang tot het bekeerlingenportaal", "Uw toegang is uitgebreid", `
        <p style="font-size:15px;line-height:1.6;">Assalamu alaykum ${esc(data.naam || "Youssra")},</p>
        <p style="font-size:15px;line-height:1.6;">Je hebt vanaf nu ook toegang tot het bekeerlingenportaal van Nahda Moskee Weert. Daar kun je certificaten maken vanuit het kennismakingsformulier en het archief bekijken en beheren.</p>
        <p style="font-size:15px;line-height:1.6;">Log in met je bestaande e-mailadres en wachtwoord. Je toegang voor het uploaden van preken blijft behouden.</p>
        <div style="text-align:center;margin:24px 0;">
          <a href="${portalUrl}" style="display:inline-block;background:${BRAND.gold};color:${BRAND.brown};padding:14px 24px;border-radius:8px;text-decoration:none;font-weight:700;">Open het bekeerlingenportaal</a>
        </div>
        <p style="font-size:14px;line-height:1.6;">Met vriendelijke groet,<br>Namens Zakaria Achbib<br><strong>Nahda Moskee Weert</strong></p>
      `);
      text = `Assalamu alaykum ${data.naam || "Youssra"},\n\nJe hebt vanaf nu ook toegang tot het bekeerlingenportaal van Nahda Moskee Weert. Daar kun je certificaten maken vanuit het kennismakingsformulier en het archief bekijken en beheren.\n\nLog in met je bestaande e-mailadres en wachtwoord. Je toegang voor het uploaden van preken blijft behouden.\n\nOpen het bekeerlingenportaal: ${portalUrl}\n\nMet vriendelijke groet,\nNamens Zakaria Achbib\nNahda Moskee Weert`;
    } else if (type === "beheerder_access_fixed") {
      to = "ghanmi_32@hotmail.com";
      cc = "zakariaachbib@live.nl";
      subject = "Uw beheerderstoegang is hersteld — Nahda Moskee Weert";
      const loginUrl = "https://www.simweert.nl/login";
      const fixedBody = `
        <p style="font-size:15px;color:${BRAND.text};line-height:1.6;margin:0 0 16px;">
          Assalamu alaykum,
        </p>
        <p style="font-size:15px;color:${BRAND.text};line-height:1.6;margin:0 0 16px;">
          Uw toegang tot het <strong>beheerpaneel</strong> van Nahda Moskee Weert is zojuist hersteld. De technische storing waardoor de dashboard-link in de navigatie niet correct werkte, is opgelost.
        </p>
        <div style="background:${BRAND.creamDark};border-radius:12px;padding:18px 20px;margin:20px 0;border-left:4px solid ${BRAND.gold};">
          <p style="font-size:14px;color:${BRAND.text};margin:0;line-height:1.6;">
            U kunt weer inloggen en de volgende onderdelen beheren: reserveringen, leden en berichten.
          </p>
        </div>
        <div style="text-align:center;margin:24px 0;">
          <a href="${loginUrl}" style="display:inline-block;background:${BRAND.gold};color:${BRAND.brown};padding:14px 32px;border-radius:10px;text-decoration:none;font-weight:700;font-size:15px;">Inloggen op beheerpaneel</a>
        </div>
        <p style="font-size:14px;color:${BRAND.textLight};line-height:1.6;margin:0 0 8px;">
          Log eventueel uit en opnieuw in als de wijziging niet direct zichtbaar is.
        </p>
        <p style="font-size:14px;color:${BRAND.textLight};line-height:1.6;margin:0;">
          Met vriendelijke groet,<br>
          <strong>Stichting Islamitische Moskee Weert</strong>
        </p>
      `;
      html = emailShell("Toegang Hersteld", "Beheerpaneel is weer bereikbaar", fixedBody);
      text = `Assalamu alaykum,\n\nUw toegang tot het beheerpaneel van Nahda Moskee Weert is hersteld. U kunt weer inloggen om reserveringen, leden en berichten te beheren.\n\nInloggen: ${loginUrl}\n\nMet vriendelijke groet,\nStichting Islamitische Moskee Weert`;
    } else if (type === "activity_request") {
      to = "zakariaachbib@live.nl";
      subject = `Nieuwe activiteitsaanvraag: ${data.activiteit_naam} — ${data.naam}`;
      const adminUrl = "https://www.simweert.nl/admin/activiteiten";
      const arBody = `
        <p style="font-size:15px;color:${BRAND.text};line-height:1.6;margin:0 0 8px;">
          Er is een nieuwe activiteitsaanvraag binnengekomen via de website.
        </p>
        <div style="background:${BRAND.creamDark};border-radius:10px;padding:14px 16px;margin:16px 0;">
          <p style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:${BRAND.textMuted};margin:0 0 4px;">Contactgegevens</p>
        </div>
        ${detailTable([
          ["👤", "Naam", data.naam],
          ["🏷️", "Werkgroep", data.werkgroep],
          ["📞", "Telefoon", data.telefoon],
          ["✉️", "E-mail", data.email],
        ])}
        <div style="background:${BRAND.creamDark};border-radius:10px;padding:14px 16px;margin:16px 0;">
          <p style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:${BRAND.textMuted};margin:0 0 4px;">Uitgangspunt</p>
        </div>
        ${detailTable([
          ["🎯", "Doel", data.doel],
          ["👥", "Doelgroep", data.doelgroep],
          ...(data.grondslag ? [["🕌", "Grondslag", data.grondslag] as [string, string, string]] : []),
          ...(data.verwacht_resultaat ? [["✨", "Verwacht resultaat", data.verwacht_resultaat] as [string, string, string]] : []),
        ])}
        <div style="background:${BRAND.creamDark};border-radius:10px;padding:14px 16px;margin:16px 0;">
          <p style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:${BRAND.textMuted};margin:0 0 4px;">Activiteit</p>
        </div>
        ${detailTable([
          ["📌", "Naam", data.activiteit_naam],
          ["📂", "Categorie", data.categorie],
          ["📝", "Omschrijving", data.omschrijving],
          ["📅", "Gewenste datum", data.gewenste_datum],
          ...(data.tijdstip ? [["🕐", "Tijdstip", data.tijdstip] as [string, string, string]] : []),
          ["👥", "Aantal personen", String(data.aantal_personen)],
          ...(data.locatie ? [["📍", "Locatie", data.locatie] as [string, string, string]] : []),
        ])}
        <div style="background:${BRAND.creamDark};border-radius:10px;padding:14px 16px;margin:16px 0;">
          <p style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:${BRAND.textMuted};margin:0 0 4px;">Vrijwilligers</p>
        </div>
        ${detailTable([
          ["🙋", "Aantal nodig", String(data.vrijwilligers_aantal)],
          ["📊", "Status", data.vrijwilligers_status],
          ...(data.vrijwilligers_taken ? [["✅", "Taken", data.vrijwilligers_taken] as [string, string, string]] : []),
        ])}
        ${(data.budget || data.opmerkingen) ? `
        <div style="background:${BRAND.creamDark};border-radius:10px;padding:14px 16px;margin:16px 0;">
          <p style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:${BRAND.textMuted};margin:0 0 4px;">Aanvullend</p>
        </div>
        ${detailTable([
          ...(data.budget ? [["💰", "Budget", data.budget] as [string, string, string]] : []),
          ...(data.opmerkingen ? [["💬", "Opmerkingen", data.opmerkingen] as [string, string, string]] : []),
        ])}` : ""}
        <div style="text-align:center;margin:24px 0;">
          <a href="${adminUrl}" style="display:inline-block;background:${BRAND.gold};color:${BRAND.brown};padding:14px 32px;border-radius:10px;text-decoration:none;font-weight:700;font-size:15px;">Bekijk in beheerpaneel</a>
        </div>
      `;
      html = emailShell("Nieuwe Activiteitsaanvraag", "Er is een nieuwe aanvraag binnengekomen", arBody);
      text = `Nieuwe activiteitsaanvraag\n\nNaam: ${data.naam}\nWerkgroep: ${data.werkgroep}\nTelefoon: ${data.telefoon}\nE-mail: ${data.email}\n\nActiviteit: ${data.activiteit_naam}\nCategorie: ${data.categorie}\nDatum: ${data.gewenste_datum}\nAantal personen: ${data.aantal_personen}\n\nBekijk: ${adminUrl}`;
    } else if (type === "activity_request_confirmation") {
      to = data.email;
      subject = `Uw activiteitsaanvraag is ontvangen — ${data.activiteit_naam}`;
      const arcBody = `
        <p style="font-size:15px;color:${BRAND.text};line-height:1.6;margin:0 0 16px;">
          Assalamu alaykum <strong>${esc(data.naam)}</strong>,
        </p>
        <p style="font-size:15px;color:${BRAND.text};line-height:1.6;margin:0 0 16px;">
          Hartelijk dank voor uw activiteitsaanvraag <strong>"${esc(data.activiteit_naam)}"</strong>. Wij hebben deze in goede orde ontvangen en nemen zo snel mogelijk contact met u op.
        </p>
        <div style="background:${BRAND.creamDark};border-radius:10px;padding:14px 16px;margin:16px 0;">
          <p style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:${BRAND.textMuted};margin:0 0 4px;">Uw aanvraag</p>
        </div>
        ${detailTable([
          ["📌", "Activiteit", data.activiteit_naam],
          ["📂", "Categorie", data.categorie],
          ["📅", "Gewenste datum", data.gewenste_datum],
          ["👥", "Aantal personen", String(data.aantal_personen)],
        ])}
        <div style="background:${BRAND.brown};border-radius:12px;padding:18px;margin:20px 0;text-align:center;">
          <p style="font-size:14px;color:${BRAND.cream};margin:0;line-height:1.5;">
            Voor vragen kunt u contact opnemen met onze coördinator activiteiten<br>
            <strong style="color:${BRAND.gold};">Mounir Marzouk</strong> — 
            <a href="tel:+31652142557" style="color:${BRAND.goldLight};text-decoration:none;">+31 6 52142557</a>
          </p>
        </div>
        <p style="font-size:14px;color:${BRAND.textLight};line-height:1.6;margin:0;">
          Met vriendelijke groet,<br>
          <strong>Stichting Islamitische Moskee Weert</strong>
        </p>
      `;
      html = emailShell("Activiteitsaanvraag Ontvangen", "Uw aanvraag is in behandeling", arcBody);
      text = `Assalamu alaykum ${data.naam},\n\nHartelijk dank voor uw activiteitsaanvraag "${data.activiteit_naam}".\n\nWij nemen zo snel mogelijk contact met u op.\n\nMet vriendelijke groet,\nStichting Islamitische Moskee Weert`;
    } else if (type === "activity_request_approved") {
      to = data.email;
      subject = `Uw activiteitsaanvraag is goedgekeurd — ${data.activiteit_naam}`;
      const apBody = `
        <p style="font-size:15px;color:${BRAND.text};line-height:1.6;margin:0 0 16px;">
          Assalamu alaykum <strong>${esc(data.naam)}</strong>,
        </p>
        <p style="font-size:15px;color:${BRAND.text};line-height:1.6;margin:0 0 16px;">
          Goed nieuws! Uw activiteitsaanvraag <strong>"${esc(data.activiteit_naam)}"</strong> is <strong style="color:#2d7a3e;">goedgekeurd</strong> en toegevoegd aan onze activiteitenagenda.
        </p>
        ${data.admin_notes ? `
        <div style="background:${BRAND.creamDark};border-radius:10px;padding:14px 16px;margin:16px 0;border-left:4px solid ${BRAND.gold};">
          <p style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:${BRAND.textMuted};margin:0 0 6px;">Notitie van de coördinator</p>
          <p style="font-size:14px;color:${BRAND.text};margin:0;line-height:1.5;">${esc(data.admin_notes)}</p>
        </div>` : ""}
        <div style="background:${BRAND.brown};border-radius:12px;padding:18px;margin:20px 0;text-align:center;">
          <p style="font-size:14px;color:${BRAND.cream};margin:0;line-height:1.5;">
            Voor verdere afstemming neemt onze coördinator <strong style="color:${BRAND.gold};">Mounir Marzouk</strong> contact met u op.<br>
            U kunt hem ook bereiken via <a href="tel:+31652142557" style="color:${BRAND.goldLight};text-decoration:none;">+31 6 52142557</a>
          </p>
        </div>
        <p style="font-size:14px;color:${BRAND.textLight};line-height:1.6;margin:0;">
          Met vriendelijke groet,<br>
          <strong>Stichting Islamitische Moskee Weert</strong>
        </p>
      `;
      html = emailShell("Aanvraag Goedgekeurd", "Uw activiteit is toegevoegd aan de agenda", apBody);
      text = `Assalamu alaykum ${data.naam},\n\nUw activiteitsaanvraag "${data.activiteit_naam}" is goedgekeurd.\n${data.admin_notes ? `\nNotitie: ${esc(data.admin_notes)}\n` : ""}\nVoor afstemming: Mounir Marzouk — +31 6 52142557\n\nMet vriendelijke groet,\nStichting Islamitische Moskee Weert`;
    } else if (type === "activity_request_approved_admin") {
      to = "zakariaachbib@live.nl";
      subject = `Aanvraag goedgekeurd: ${data.activiteit_naam}`;
      const apaBody = `
        <p style="font-size:15px;color:${BRAND.text};line-height:1.6;margin:0 0 16px;">
          De activiteitsaanvraag <strong>"${esc(data.activiteit_naam)}"</strong> van <strong>${esc(data.naam)}</strong> is goedgekeurd en toegevoegd aan de activiteitenlijst.
        </p>
        ${detailTable([
          ["📌", "Activiteit", data.activiteit_naam],
          ["👤", "Aanvrager", data.naam],
          ["📞", "Telefoon", data.telefoon],
          ["✉️", "E-mail", data.email],
          ["📅", "Datum", data.gewenste_datum],
        ])}
        ${data.admin_notes ? `<p style="font-size:14px;color:${BRAND.textLight};margin:16px 0 0;"><strong>Notitie:</strong> ${esc(data.admin_notes)}</p>` : ""}
      `;
      html = emailShell("Aanvraag Goedgekeurd", "Activiteit is toegevoegd aan de agenda", apaBody);
      text = `Aanvraag goedgekeurd: ${data.activiteit_naam} van ${data.naam}.`;
    } else if (type === "activity_request_rejected") {
      to = data.email;
      subject = `Uw activiteitsaanvraag — ${data.activiteit_naam}`;
      const rjBody = `
        <p style="font-size:15px;color:${BRAND.text};line-height:1.6;margin:0 0 16px;">
          Assalamu alaykum <strong>${esc(data.naam)}</strong>,
        </p>
        <p style="font-size:15px;color:${BRAND.text};line-height:1.6;margin:0 0 16px;">
          Hartelijk dank voor uw activiteitsaanvraag <strong>"${esc(data.activiteit_naam)}"</strong>. Na zorgvuldige afweging hebben wij helaas moeten besluiten om deze aanvraag niet door te zetten.
        </p>
        <div style="background:${BRAND.creamDark};border-radius:10px;padding:16px 18px;margin:16px 0;border-left:4px solid #c44;">
          <p style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:${BRAND.textMuted};margin:0 0 6px;">Reden</p>
          <p style="font-size:14px;color:${BRAND.text};margin:0;line-height:1.6;">${esc(data.reden)}</p>
        </div>
        <div style="background:${BRAND.brown};border-radius:12px;padding:18px;margin:20px 0;text-align:center;">
          <p style="font-size:14px;color:${BRAND.cream};margin:0 0 12px;line-height:1.5;">
            Voor vragen of overleg kunt u contact opnemen met onze coördinator<br>
            <strong style="color:${BRAND.gold};">Mounir Marzouk</strong>
          </p>
          <a href="https://wa.me/31652142557" style="display:inline-block;background:#25D366;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:700;font-size:14px;">WhatsApp Mounir</a>
        </div>
        <p style="font-size:14px;color:${BRAND.textLight};line-height:1.6;margin:0;">
          Met vriendelijke groet,<br>
          <strong>Stichting Islamitische Moskee Weert</strong>
        </p>
      `;
      html = emailShell("Aanvraag Niet Doorgezet", "Reactie op uw activiteitsaanvraag", rjBody);
      text = `Assalamu alaykum ${data.naam},\n\nNa afweging hebben wij besloten uw aanvraag "${data.activiteit_naam}" niet door te zetten.\n\nReden: ${data.reden}\n\nVoor overleg: Mounir Marzouk via WhatsApp +31 6 52142557\n\nMet vriendelijke groet,\nStichting Islamitische Moskee Weert`;
    } else if (type === "volunteer_application") {
      to = "zakariaachbib@live.nl";
      subject = `Nieuwe vrijwilligersaanmelding: ${data.naam}`;
      const vaBody = `
        <p style="font-size:15px;color:${BRAND.text};line-height:1.6;margin:0 0 16px;">
          Er is een nieuwe vrijwilligersaanmelding ontvangen via de website.
        </p>
        ${detailTable([
          ["👤", "Naam", data.naam],
          ["🎂", "Leeftijd", String(data.leeftijd)],
          ["✉️", "E-mail", data.email],
          ["📞", "Telefoon", data.telefoon || "-"],
        ])}
        <div style="background:${BRAND.creamDark};border-radius:10px;padding:14px 16px;margin:16px 0;">
          <p style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:${BRAND.textMuted};margin:0 0 6px;">Achtergrond</p>
          <p style="font-size:14px;color:${BRAND.text};margin:0;line-height:1.6;white-space:pre-wrap;">${esc(data.achtergrond)}</p>
        </div>
        <div style="background:${BRAND.creamDark};border-radius:10px;padding:14px 16px;margin:16px 0;">
          <p style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:${BRAND.textMuted};margin:0 0 6px;">Motivatie</p>
          <p style="font-size:14px;color:${BRAND.text};margin:0;line-height:1.6;white-space:pre-wrap;">${esc(data.motivatie)}</p>
        </div>
        <div style="background:${BRAND.creamDark};border-radius:10px;padding:14px 16px;margin:16px 0;">
          <p style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:${BRAND.textMuted};margin:0 0 6px;">Beschikbare data</p>
          <p style="font-size:14px;color:${BRAND.text};margin:0;line-height:1.6;white-space:pre-wrap;">${esc(data.beschikbare_data)}</p>
        </div>
        <p style="font-size:14px;color:${BRAND.textLight};line-height:1.6;margin:16px 0 0;">
          Het bestuur dient deze aanmelding te toetsen.
        </p>
      `;
      html = emailShell("Nieuwe Vrijwilligersaanmelding", "Te toetsen door het bestuur", vaBody);
      text = `Nieuwe vrijwilligersaanmelding van ${data.naam} (${data.email}, leeftijd ${data.leeftijd}).\n\nAchtergrond: ${data.achtergrond}\n\nMotivatie: ${data.motivatie}\n\nBeschikbaar: ${data.beschikbare_data}`;
    } else if (type === "volunteer_application_confirmation") {
      to = data.email;
      subject = `Uw vrijwilligersaanmelding is ontvangen`;
      const vacBody = `
        <p style="font-size:15px;color:${BRAND.text};line-height:1.6;margin:0 0 16px;">
          Assalamu alaykum <strong>${esc(data.naam)}</strong>,
        </p>
        <p style="font-size:15px;color:${BRAND.text};line-height:1.6;margin:0 0 16px;">
          JazākAllāhu khayran voor uw aanmelding als vrijwilliger bij Nahda Moskee Weert. Wij hebben uw aanmelding in goede orde ontvangen.
        </p>
        <div style="background:${BRAND.creamDark};border-radius:10px;padding:14px 16px;margin:16px 0;border-left:4px solid ${BRAND.gold};">
          <p style="font-size:14px;color:${BRAND.text};margin:0;line-height:1.6;">
            Uw aanmelding wordt door het <strong>bestuur</strong> getoetst. Wij nemen zo spoedig mogelijk contact met u op.
          </p>
        </div>
        <p style="font-size:14px;color:${BRAND.textLight};line-height:1.6;margin:0;">
          Met vriendelijke groet,<br>
          <strong>Stichting Islamitische Moskee Weert</strong>
        </p>
      `;
      html = emailShell("Aanmelding Ontvangen", "Uw aanmelding wordt door het bestuur getoetst", vacBody);
      text = `Assalamu alaykum ${data.naam},\n\nJazākAllāhu khayran voor uw aanmelding als vrijwilliger. Uw aanmelding wordt door het bestuur getoetst.\n\nMet vriendelijke groet,\nStichting Islamitische Moskee Weert`;
    } else {
      throw new Error("Unknown email type");
    }

    const info = await transporter.sendMail({
      from: '"SIM Weert Website" <info@simweert.nl>',
      to,
      ...(cc ? { cc } : {}),
      ...(bcc ? { bcc } : {}),
      subject,
      text,
      ...(html ? { html } : {}),
    });

    return new Response(JSON.stringify({
      success: true,
      messageId: info.messageId,
      accepted: info.accepted,
      rejected: info.rejected,
    }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: unknown) {
    console.error("Error sending email:", error);
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ success: false, error: errorMessage }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
