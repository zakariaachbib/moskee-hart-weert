import { useEffect, useState } from "react";
import { jsPDF } from "jspdf";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PRIVATE_LINK_SECONDS } from "@/lib/privateFiles";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { certificateResidence, conversionDateLabel, certificateWitnesses } from "@/lib/convertCertificate";
import { toast } from "sonner";
import { Download, Eye, FileText, Loader2, Mail, Save, Search, Trash2, Upload, Award, FolderUp, CheckCircle2, AlertCircle, Paperclip } from "lucide-react";

const PRINT_EMAIL = "peterprintservice@xs4all.nl";
function printMailLinks(naam: string, datum: string, tijd: string) {
  const subject = `Printverzoek certificaat – ${naam}`;
  const body = [
    "Beste Peter,",
    "",
    `Zou u het bijgevoegde certificaat van ${naam} 1x kunnen uitprinten op certificaatpapier van 250 gram?`,
    "",
    `Graag klaar voor: ${datum || "…"} om ${tijd || "…"} uur.`,
    "",
    "Alvast hartelijk bedankt.",
    "",
    "Met vriendelijke groet,",
    "Stichting Islamitische Moskee Weert",
  ].join("\n");
  const enc = encodeURIComponent;
  return {
    outlook: `mailto:${PRINT_EMAIL}?subject=${enc(subject)}&body=${enc(body)}`,
    gmail: `https://mail.google.com/mail/?view=cm&to=${PRINT_EMAIL}&su=${enc(subject)}&body=${enc(body)}`,
  };
}
import certUrl from "@/assets/certificaat-bekering.jpg";

type Fields = {
  voornaam: string; achternaam: string; volledige_naam: string; geboortedatum: string;
  geboorteplaats: string; geboorteplaats_ar: string; nationaliteit: string; nationaliteit_ar: string;
  adres: string; adres_ar: string; geboortedatum_ar?: string; email: string; telefoon: string;
  woonplaats?: string; woonplaats_ar?: string; datum_bekering?: string;
};
const EMPTY: Fields = { voornaam: "", achternaam: "", volledige_naam: "", geboortedatum: "", geboorteplaats: "", geboorteplaats_ar: "", nationaliteit: "", nationaliteit_ar: "", adres: "", adres_ar: "", woonplaats: "", woonplaats_ar: "", datum_bekering: "", email: "", telefoon: "" };

const PT_W = 595.5;
const loadImage = (src: string) => new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
export function toHijri(d: string): string {
  const m = d.trim().match(/^(\d{1,2})\s*[\/.-]\s*(\d{1,2})\s*[\/.-]\s*(\d{2,4})$/) || null;
  if (m && m[3].length === 2) m[3] = String(+m[3] + (+m[3] < 50 ? 2000 : 1900));
  const iso = d.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const date = m ? new Date(+m[3], +m[2] - 1, +m[1], 12) : iso ? new Date(+iso[1], +iso[2] - 1, +iso[3], 12) : null;
  if (!date || isNaN(+date)) return "";
  try { return new Intl.DateTimeFormat("ar-SA-u-ca-islamic-umalqura-nu-arab", { day: "numeric", month: "long", year: "numeric" }).format(date).replace(/\s*هـ\s*$/, "").trim(); } catch { return ""; }
}
const hasArabic = (t: string) => /[\u0600-\u06FF]/.test(t);

const readDataUrl = (f: Blob) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result as string); r.onerror = rej; r.readAsDataURL(f); });

async function imageToJpeg(file: File): Promise<string> {
  const img = await loadImage(URL.createObjectURL(file));
  const k = Math.min(1, 2000 / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.85);
}

export async function renderCertificate(f: Fields, female = false, witnessFemale: readonly boolean[] = [false, false], extraWitness = false): Promise<HTMLCanvasElement> {
  const AR_SAMPLE = "تاريخ اعتناق الإسلام مكان الإزدياد الجنسية الإقامة العنوان الناطقة بالشهادة شاهد شاهدة الإمام";
  await Promise.all([
    document.fonts.load("120px 'Great Vibes'"), document.fonts.load("40px 'Times New Roman'"),
    document.fonts.load("40px 'Amiri'", AR_SAMPLE), document.fonts.load("bold 40px 'Amiri'", AR_SAMPLE),
  ]).catch(() => {});
  const bg = await loadImage(certUrl);
  const W = bg.naturalWidth, H = bg.naturalHeight, s = W / PT_W;
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const ctx = c.getContext("2d")!;
  ctx.drawImage(bg, 0, 0, W, H);
  ctx.fillStyle = "#111111"; ctx.textBaseline = "alphabetic";
  // One Latin and one Arabic typeface for every field, so labels and values match.
  const latin = (px: number, bold = false) => `${bold ? "bold " : ""}${px}px 'Times New Roman', Times, serif`;
  const arabic = (px: number, bold = false) => `${bold ? "bold " : ""}${px}px 'Amiri', 'Times New Roman', serif`;
  const fit = (text: string, font: (px: number) => string, size: number, maxW: number) => {
    let px = size * s; ctx.font = font(px);
    while (ctx.measureText(text).width > maxW * s && px > 6 * s) { px -= s; ctx.font = font(px); }
  };
  // Replace the complete signature row using the same clean, repeating background.
  const [x, y, w, h] = [60 * s, 628 * s, 475 * s, 102 * s].map(Math.round);
  ctx.drawImage(bg, x, y - 468, w, h, x, y, w, h);
  const signatures = [
    { nl: "Imam", ar: "الإمام" },
    ...certificateWitnesses(witnessFemale, extraWitness).reverse(),
    { nl: "Belanghebbende", ar: female ? "الناطقة بالشهادة" : "الناطق بالشهادة" },
  ];
  signatures.forEach(({ nl, ar }, i) => {
    const center = (82 + (i + 0.5) * (432 / signatures.length)) * s;
    ctx.textAlign = "center"; ctx.direction = "rtl";
    ctx.font = arabic(12 * s); ctx.fillText(ar, center, 646 * s);
    ctx.direction = "ltr"; ctx.font = latin(11 * s); ctx.fillText(nl, center, 668 * s);
    ctx.strokeStyle = "#111111"; ctx.lineWidth = 0.6 * s; ctx.setLineDash([s, s]);
    const half = Math.min(38, 432 / signatures.length / 2 - 8) * s;
    ctx.beginPath(); ctx.moveTo(center - half, 717 * s); ctx.lineTo(center + half, 717 * s); ctx.stroke();
    ctx.setLineDash([]);
  });
  // Name
  const name = f.volledige_naam.trim();
  if (name) {
    fit(name, (px) => `${px}px 'Great Vibes', cursive`, 64, 470);
    ctx.textAlign = "center"; ctx.direction = "ltr";
    ctx.fillText(name, W / 2, 310 * s);
  }
  const residence = certificateResidence(f);
  const conversionDate = conversionDateLabel(f.datum_bekering);
  const rows: [string, string, string, string][] = [
    ["Geboortedatum:", "تاريخ الازدياد:", f.geboortedatum, f.geboortedatum_ar || toHijri(f.geboortedatum)],
    ["Geboorteplaats:", "مكان الإزدياد:", f.geboorteplaats, f.geboorteplaats_ar],
    ["Nationaliteit:", "الجنسية:", f.nationaliteit, f.nationaliteit_ar],
    residence.isCity
      ? ["Woonplaats:", "مكان الإقامة:", residence.nl || "", residence.ar || ""]
      : ["Adres:", "العنوان:", residence.nl || "", residence.ar || ""],
  ];
  if (conversionDate) rows.push(["Datum bekering:", "تاريخ اعتناق الإسلام:", conversionDate, toHijri(f.datum_bekering || "") || conversionDate]);
  const SIZE = 13, GAP = 24, LEFT = 60, VALUE_LEFT = 168, RIGHT = 536, VALUE_RIGHT = 424;
  const first = 548 - ((rows.length - 1) * GAP) / 2;
  rows.forEach(([labelNl, labelAr, nl, ar], i) => {
    const y = (first + i * GAP) * s;
    ctx.direction = "ltr"; ctx.textAlign = "left";
    ctx.font = latin(SIZE * s, true); ctx.fillText(labelNl, LEFT * s, y);
    if (nl) { fit(nl, latin, SIZE, 138); ctx.fillText(nl, VALUE_LEFT * s, y); }
    ctx.direction = "rtl"; ctx.textAlign = "right";
    ctx.font = arabic(SIZE * s, true); ctx.fillText(labelAr, RIGHT * s, y);
    if (ar) {
      const isArabic = hasArabic(ar);
      fit(ar, isArabic ? arabic : latin, SIZE, 112);
      ctx.direction = isArabic ? "rtl" : "ltr"; ctx.textAlign = "right";
      ctx.fillText(ar, VALUE_RIGHT * s, y);
    }
  });
  return c;
}

async function certificatePdf(f: Fields, female = false, witnessFemale: readonly boolean[] = [false, false], extraWitness = false): Promise<Blob> {
  const c = await renderCertificate(f, female, witnessFemale, extraWitness);
  const pdf = new jsPDF({ unit: "mm", format: "a4" });
  pdf.addImage(c.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, 210, 297);
  return pdf.output("blob");
}

const fileSafe = (s: string) => (s || "certificaat").replace(/[^\w-]+/g, "_").slice(0, 60);

export default function BekeerlingenPortal({ tenantId }: { tenantId: string }) {
  const qc = useQueryClient();
  const [fields, setFields] = useState<Fields>(EMPTY);
  const [includeConversionDate, setIncludeConversionDate] = useState(false);
  const [femaleCertificate, setFemaleCertificate] = useState(false);
  const [witnessFemale, setWitnessFemale] = useState([false, false, false]);
  const [extraWitness, setExtraWitness] = useState(false);
  const [formFile, setFormFile] = useState<File | null>(null);
  const [reading, setReading] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [readError, setReadError] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState<null | "preview" | "save" | "download">(null);
  const [search, setSearch] = useState("");
  const [archivePreview, setArchivePreview] = useState<{ id: string; url: string } | null>(null);
  const [archivePreviewBusy, setArchivePreviewBusy] = useState<string | null>(null);
  const [printFor, setPrintFor] = useState<string | null>(null);
  const [printDatum, setPrintDatum] = useState("");
  const [printTijd, setPrintTijd] = useState("");

  useEffect(() => {
    if (!reading) return;
    setElapsed(0);
    const t = setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => clearInterval(t);
  }, [reading]);

  const { data: archive = [], isLoading } = useQuery({
    queryKey: ["convert-certificates", tenantId],
    queryFn: async () => {
      const { data, error } = await supabase.from("convert_certificates" as any).select("*").eq("tenant_id", tenantId).order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as any[];
    },
  });

  const set = (k: keyof Fields, v: string) => { setFields((p) => ({ ...p, [k]: v, ...(k === "geboortedatum" ? { geboortedatum_ar: toHijri(v) } : {}) })); setPreview(null); };

  const readForm = async (file: File) => {
    setFormFile(file); setReadError(null); setPreview(null); setReading(true);
    try {
      const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
      const dataUrl = isPdf ? (await readDataUrl(file)).replace(/^data:[^;]*;/, "data:application/pdf;") : await imageToJpeg(file);
      const { data, error } = await supabase.functions.invoke("extract-intake-form", { body: { file: dataUrl, filename: file.name } });
      if (error || data?.error) throw new Error(data?.error || error?.message);
      setFields({ ...EMPTY, ...data, geboortedatum_ar: toHijri(data.geboortedatum || ""), datum_bekering: includeConversionDate ? fields.datum_bekering : "" });
      toast.success("Formulier uitgelezen — controleer de gegevens.");
    } catch (e: any) {
      setReadError(e.message || "Uitlezen mislukt");
    } finally { setReading(false); }
  };

  const doPreview = async () => {
    setBusy("preview");
    try { setPreview((await renderCertificate(fields, femaleCertificate, witnessFemale, extraWitness)).toDataURL("image/jpeg", 0.7)); } finally { setBusy(null); }
  };

  const doDownload = async (f: Fields = fields) => {
    setBusy("download");
    try {
      const blob = await certificatePdf(f, femaleCertificate, witnessFemale, extraWitness);
      const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `Certificaat_${fileSafe(f.volledige_naam)}.pdf`; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    } finally { setBusy(null); }
  };

  const doSave = async () => {
    if (!fields.volledige_naam.trim()) return toast.error("Vul de naam in.");
    setBusy("save");
    try {
      const stamp = Date.now(), base = fileSafe(fields.volledige_naam);
      const certPath = `${tenantId}/${stamp}-certificaat-${base}.pdf`;
      const { error: e1 } = await supabase.storage.from("convert-certificates").upload(certPath, await certificatePdf(fields, femaleCertificate, witnessFemale, extraWitness), { contentType: "application/pdf" });
      if (e1) throw e1;
      let formPath: string | null = null;
      if (formFile) {
        const ext = formFile.name.split(".").pop()?.toLowerCase() || "pdf";
        formPath = `${tenantId}/${stamp}-formulier-${base}.${ext}`;
        const { error: e2 } = await supabase.storage.from("convert-certificates").upload(formPath, formFile, { contentType: formFile.type || undefined });
        if (e2) throw e2;
      }
      const { data: u } = await supabase.auth.getUser();
      const { error } = await supabase.from("convert_certificates" as any).insert({ ...(({ geboortedatum_ar, ...r }) => r)(fields), datum_bekering: fields.datum_bekering || null, tenant_id: tenantId, certificate_path: certPath, form_path: formPath, created_by: u.user?.id });
      if (error) throw error;
      toast.success("Certificaat opgeslagen in het archief.");
      setFields(EMPTY); setFormFile(null); setPreview(null); setFemaleCertificate(false);
      setIncludeConversionDate(false);
      setWitnessFemale([false, false, false]); setExtraWitness(false);
      qc.invalidateQueries({ queryKey: ["convert-certificates", tenantId] });
    } catch (e: any) {
      toast.error("Opslaan mislukt: " + e.message);
    } finally { setBusy(null); }
  };

  const downloadFile = async (path: string, name: string) => {
    const ext = path.split(".").pop();
    const { data, error } = await supabase.storage.from("convert-certificates").createSignedUrl(path, PRIVATE_LINK_SECONDS, { download: `${name}.${ext}` });
    if (error || !data) return toast.error("Downloaden mislukt");
    const a = document.createElement("a"); a.href = data.signedUrl; a.click();
  };
  const updateBulk = (i: number, patch: Partial<BulkItem>) => setBulk((b) => b && b.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  const openFile = async (path: string) => {
    const { data, error } = await supabase.storage.from("convert-certificates").createSignedUrl(path, PRIVATE_LINK_SECONDS);
    if (error || !data) return toast.error("Openen mislukt");
    window.open(data.signedUrl, "_blank");
  };

  const toggleArchivePreview = async (row: any) => {
    if (archivePreview?.id === row.id) return setArchivePreview(null);
    if (row.certificate_path) return openFile(row.certificate_path);
    setArchivePreviewBusy(row.id);
    try {
      const c = await renderCertificate({ ...EMPTY, ...row });
      setArchivePreview({ id: row.id, url: c.toDataURL("image/jpeg", 0.7) });
    } catch {
      toast.error("Voorbeeld maken mislukt");
    } finally { setArchivePreviewBusy(null); }
  };

  const remove = async (row: any) => {
    if (!confirm(`Certificaat van ${row.volledige_naam} verwijderen?`)) return;
    const paths = [row.certificate_path, row.form_path].filter(Boolean);
    if (paths.length) await supabase.storage.from("convert-certificates").remove(paths);
    const { error } = await supabase.from("convert_certificates" as any).delete().eq("id", row.id);
    if (error) return toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["convert-certificates", tenantId] });
  };

  // ---------- Bulk import & attach ----------
  type BulkItem = { name: string; files: File[]; cert: File | null; form: File | null; extra: number; dup: boolean; dupId?: string; action: "skip" | "replace" | "new"; certConflict: boolean; formConflict: boolean };
  const [bulk, setBulk] = useState<BulkItem[] | null>(null);
  const [bulkDone, setBulkDone] = useState(0);
  const [bulkRunning, setBulkRunning] = useState(false);
  const [attaching, setAttaching] = useState<string | null>(null);

  const classify = (f: File): "cert" | "form" | null => {
    const n = f.name.toLowerCase();
    if (/certific|certifikat|shahada|شهادة/.test(n)) return "cert";
    if (/kennis|formulier|intake|aanmeld/.test(n)) return "form";
    return null;
  };
  const cleanName = (s: string) => s.replace(/^\s*\d+\s*[.)\-_]\s*/, "").trim();

  const pickFolder = (list: FileList | null) => {
    if (!list?.length) return;
    const groups = new Map<string, File[]>();
    Array.from(list).forEach((f) => {
      const parts = ((f as any).webkitRelativePath || f.name).split("/");
      if (parts.length < 3 || f.name.startsWith(".")) return; // root/persoon/bestand
      const k = parts[1];
      groups.set(k, [...(groups.get(k) ?? []), f]);
    });
    const existing = new Map(archive.map((r) => [(r.volledige_naam || "").toLowerCase().trim(), r.id]));
    const items: BulkItem[] = [...groups.entries()].map(([folder, files]) => {
      const docs = files.filter((f) => /\.(pdf|jpe?g|png|webp|docx?)$/i.test(f.name));
      let cert = docs.find((f) => classify(f) === "cert") ?? null;
      let form = docs.find((f) => classify(f) === "form") ?? null;
      const rest = docs.filter((f) => f !== cert && f !== form);
      if (!cert) cert = rest.find((f) => f.name.toLowerCase().endsWith(".pdf")) ?? null;
      if (!form) form = rest.find((f) => f !== cert) ?? null;
      const name = cleanName(folder);
      const dupId = existing.get(name.toLowerCase());
      return { name, files: docs, cert, form, extra: docs.length - [cert, form].filter(Boolean).length, dup: !!dupId, dupId, action: (dupId ? "skip" : "new") as BulkItem["action"],
        certConflict: docs.filter((f) => classify(f) === "cert").length > 1, formConflict: docs.filter((f) => classify(f) === "form").length > 1 };
    }).sort((a, b) => a.name.localeCompare(b.name, "nl"));
    if (!items.length) return toast.error("Geen submappen gevonden. Kies de hoofdmap met per bekeerling een eigen map.");
    setBulk(items); setBulkDone(0);
  };

  const upload = async (file: File, kind: string, base: string) => {
    const ext = file.name.split(".").pop()?.toLowerCase() || "pdf";
    const path = `${tenantId}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${kind}-${base}.${ext}`;
    const { error } = await supabase.storage.from("convert-certificates").upload(path, file, { contentType: file.type || undefined });
    if (error) throw error;
    return path;
  };

  const runBulk = async () => {
    if (!bulk) return;
    setBulkRunning(true); setBulkDone(0);
    const { data: u } = await supabase.auth.getUser();
    let ok = 0, fail = 0;
    for (const it of bulk) {
      if (it.action === "skip" || (!it.cert && !it.form)) { setBulkDone((d) => d + 1); continue; }
      try {
        const base = fileSafe(it.name);
        const certificate_path = it.cert ? await upload(it.cert, "certificaat", base) : null;
        const form_path = it.form ? await upload(it.form, "formulier", base) : null;
        if (it.action === "replace" && it.dupId) {
          const old = archive.find((r) => r.id === it.dupId);
          const patch: any = {}; const rm: string[] = [];
          if (certificate_path) { patch.certificate_path = certificate_path; if (old?.certificate_path) rm.push(old.certificate_path); }
          if (form_path) { patch.form_path = form_path; if (old?.form_path) rm.push(old.form_path); }
          const { error } = await supabase.from("convert_certificates" as any).update(patch).eq("id", it.dupId);
          if (error) throw error;
          if (rm.length) await supabase.storage.from("convert-certificates").remove(rm);
          ok++; setBulkDone((d) => d + 1); continue;
        }
        const [voornaam, ...rest] = it.name.split(/\s+/);
        const { error } = await supabase.from("convert_certificates" as any).insert({ tenant_id: tenantId, voornaam, achternaam: rest.join(" ") || "-", volledige_naam: it.name, certificate_path, form_path, created_by: u.user?.id });
        if (error) throw error;
        ok++;
      } catch { fail++; }
      setBulkDone((d) => d + 1);
    }
    setBulkRunning(false);
    qc.invalidateQueries({ queryKey: ["convert-certificates", tenantId] });
    fail ? toast.error(`${ok} opgeslagen, ${fail} mislukt.`) : toast.success(`${ok} bekeerlingen in het archief gezet.`);
    if (!fail) setBulk(null);
  };

  const attach = async (row: any, kind: "form" | "cert", file: File | undefined) => {
    if (!file) return;
    setAttaching(row.id + kind);
    try {
      const path = await upload(file, kind === "form" ? "formulier" : "certificaat", fileSafe(row.volledige_naam));
      const col = kind === "form" ? "form_path" : "certificate_path";
      const old = row[col];
      const { error } = await supabase.from("convert_certificates" as any).update({ [col]: path }).eq("id", row.id);
      if (error) throw error;
      if (old) await supabase.storage.from("convert-certificates").remove([old]);
      toast.success(kind === "form" ? "Kennismakingsformulier toegevoegd." : "Certificaat toegevoegd.");
      qc.invalidateQueries({ queryKey: ["convert-certificates", tenantId] });
    } catch (e: any) { toast.error("Uploaden mislukt: " + e.message); } finally { setAttaching(null); }
  };

  const field = (k: keyof Fields, label: string, ar = false) => (
    <div className="space-y-1.5">
      <Label htmlFor={`bk-${k}`} className={ar ? "font-rabat" : ""}>{label}</Label>
      <Input id={`bk-${k}`} value={fields[k] ?? ""} onChange={(e) => set(k, e.target.value)} dir={ar ? "rtl" : "ltr"} />
    </div>
  );

  const btn = "flex items-center justify-center gap-1.5 text-sm px-4 py-2 rounded-lg border border-border text-foreground hover:bg-muted disabled:opacity-50";
  const filtered = archive.filter((r) => !search.trim() || `${r.volledige_naam} ${r.geboortedatum} ${r.woonplaats || r.adres || ""}`.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="space-y-8">
      {/* Template */}
      <div className="bg-card border border-border rounded-xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center gap-4 justify-between">
        <div className="flex items-center gap-3">
          <FileText className="w-8 h-8 text-primary shrink-0" />
          <div>
            <h2 className="font-heading text-lg text-foreground">Template kennismakingsformulier</h2>
            <p className="text-sm text-muted-foreground">Leeg formulier om te printen of door te sturen naar de bekeerling.</p>
          </div>
        </div>
        <div className="flex gap-2">
          <a href="/templates/kennismakingsformulier.pdf" download="Kennismakingsformulier.pdf" className="flex items-center justify-center gap-1.5 text-sm px-4 py-2 rounded-lg bg-primary text-primary-foreground hover:opacity-90">
            <Download className="w-4 h-4" /> PDF
          </a>
          <a href="/templates/kennismakingsformulier.docx" download="Kennismakingsformulier.docx" className="flex items-center justify-center gap-1.5 text-sm px-4 py-2 rounded-lg border border-primary text-primary hover:bg-primary/10">
            <Download className="w-4 h-4" /> Word
          </a>
          <a href="/templates/voorbeeld-kennismakingsformulier.pdf" download="Voorbeeld-kennismakingsformulier.pdf" className="flex items-center justify-center gap-1.5 text-sm px-4 py-2 rounded-lg border border-border hover:bg-muted" title="Ingevuld voorbeeld met fictieve persoon (training)">
            <Eye className="w-4 h-4" /> Voorbeeld
          </a>
        </div>
      </div>

      {/* New certificate */}
      <div className="bg-card border border-border rounded-xl p-5 sm:p-6 space-y-5">
        <div>
          <h2 className="font-heading text-lg text-foreground">Nieuw certificaat maken</h2>
          <p className="text-sm text-muted-foreground">Upload het ingevulde kennismakingsformulier (PDF of foto). De gegevens worden automatisch uitgelezen; controleer ze voordat je opslaat.</p>
        </div>
        <label className={`flex items-center justify-center gap-2 border-2 border-dashed border-border rounded-xl py-6 cursor-pointer hover:bg-muted ${reading ? "pointer-events-none opacity-60" : ""}`}>
          <Upload className="w-5 h-5 text-primary" />
          <span className="text-sm text-foreground">{formFile ? formFile.name : "Kies ingevuld formulier (PDF of foto)"}</span>
          <input type="file" accept="application/pdf,image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) readForm(f); e.target.value = ""; }} />
        </label>
        {reading && (
          <div className="space-y-2">
            <div className="flex justify-between text-xs text-primary"><span className="flex items-center gap-1.5"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Formulier uitlezen…</span><span>{elapsed}s</span></div>
            <div className="h-2 bg-muted rounded-full overflow-hidden"><div className="h-full bg-primary transition-all" style={{ width: `${Math.min(95, 10 + elapsed * 4)}%` }} /></div>
          </div>
        )}
        {readError && (
          <div className="flex items-center justify-between gap-3 border border-destructive/40 bg-destructive/10 text-destructive rounded-lg p-3 text-sm">
            <span>Uitlezen mislukt: {readError}. Vul de gegevens handmatig in of probeer opnieuw.</span>
            {formFile && <button type="button" onClick={() => readForm(formFile)} className="underline shrink-0">Opnieuw</button>}
          </div>
        )}

        <div className="space-y-4">
          {field("volledige_naam", "Naam op certificaat *")}
          <div className="flex items-center gap-2">
            <Checkbox id="bk-female-certificate" checked={femaleCertificate} onCheckedChange={(checked) => { setFemaleCertificate(checked === true); setPreview(null); }} />
            <Label htmlFor="bk-female-certificate">Certificaat voor een vrouw</Label>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            {field("geboortedatum", "Geboortedatum (dd/mm/jjjj)")}
            {field("geboortedatum_ar", "تاريخ الازدياد (هجري)", true)}
            {field("geboorteplaats", "Geboorteplaats")}
            {field("geboorteplaats_ar", "مكان الإزدياد", true)}
            {field("nationaliteit", "Nationaliteit")}
            {field("nationaliteit_ar", "الجنسية", true)}
            {field("woonplaats", "Woonplaats")}
            {field("woonplaats_ar", "مكان الإقامة", true)}
            {field("email", "E-mail (niet op certificaat)")}
            {field("telefoon", "Telefoon (niet op certificaat)")}
          </div>
          <div className="rounded-lg border border-border p-3 space-y-3">
            <div className="flex items-center gap-2">
              <Checkbox id="bk-include-conversion" checked={includeConversionDate} onCheckedChange={(checked) => { setIncludeConversionDate(checked === true); if (checked !== true) set("datum_bekering", ""); }} />
              <Label htmlFor="bk-include-conversion">Datum bekering op certificaat</Label>
            </div>
            {includeConversionDate && <div className="space-y-1.5 max-w-xs">
              <Label htmlFor="bk-datum_bekering">Datum bekering</Label>
              <Input id="bk-datum_bekering" type="date" value={fields.datum_bekering || ""} onChange={(e) => set("datum_bekering", e.target.value)} />
              {fields.datum_bekering && <p dir="rtl" className="text-sm text-muted-foreground">{toHijri(fields.datum_bekering)}</p>}
            </div>}
          </div>
        </div>

        <div className="rounded-lg border border-border p-3 space-y-3">
          <p className="text-sm font-medium">Getuigen op certificaat</p>
          <p className="text-xs text-muted-foreground">Standaard: belanghebbende, imam en twee getuigen. Je kunt één extra getuige toevoegen.</p>
          <div className="grid sm:grid-cols-3 gap-3">
            {certificateWitnesses(witnessFemale, extraWitness).map((witness, i) => (
              <div key={witness.nl} className="space-y-1.5">
                <Label htmlFor={`bk-witness-${i}`}>{witness.nl}</Label>
                <Select value={witnessFemale[i] ? "female" : "male"} onValueChange={(value) => { setWitnessFemale((previous) => previous.map((female, index) => index === i ? value === "female" : female)); setPreview(null); }}>
                  <SelectTrigger id={`bk-witness-${i}`}><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="male">Man · شاهد</SelectItem><SelectItem value="female">Vrouw · شاهدة</SelectItem></SelectContent>
                </Select>
              </div>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <Checkbox id="bk-extra-witness" checked={extraWitness} onCheckedChange={(checked) => { setExtraWitness(checked === true); setPreview(null); }} />
            <Label htmlFor="bk-extra-witness">Extra getuige toevoegen</Label>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={doPreview} disabled={!!busy} className={btn}>{busy === "preview" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Eye className="w-4 h-4" />} Voorbeeld</button>
          <button type="button" onClick={() => doDownload()} disabled={!!busy} className={btn}>{busy === "download" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />} PDF downloaden</button>
          <button type="button" onClick={doSave} disabled={!!busy} className="flex items-center justify-center gap-1.5 text-sm px-4 py-2 rounded-lg bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-50">{busy === "save" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Opslaan in archief</button>
        </div>
        {preview && <img src={preview} alt="Voorbeeld certificaat" className="w-full max-w-xl mx-auto border border-border rounded-lg shadow-sm" />}
      </div>

      {/* Archive */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-border pb-3">
          <div>
            <h2 className="font-heading text-xl text-foreground">Archief</h2>
            <p className="text-xs text-muted-foreground">{archive.length} bekeerlingen · certificaat en kennismakingsformulier per persoon</p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <label className="flex items-center justify-center gap-1.5 text-sm px-4 py-2 rounded-lg border border-primary text-primary hover:bg-primary/10 cursor-pointer">
              <FolderUp className="w-4 h-4" /> Map in bulk importeren
              <input type="file" className="hidden" multiple {...({ webkitdirectory: "", directory: "" } as any)} onChange={(e) => { pickFolder(e.target.files); e.target.value = ""; }} />
            </label>
            <div className="relative sm:w-60">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Zoek op naam…" className="pl-9" />
            </div>
          </div>
        </div>

        {bulk && (
          <div className="bg-card border border-primary/40 rounded-xl p-5 space-y-4 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-heading text-lg text-foreground">Bulkimport controleren</p>
                <p className="text-xs text-muted-foreground">Per map één bekeerling. Bestanden met “certificaat” in de naam worden het certificaat, met “kennismaking/formulier” het formulier.</p>
              </div>
              <button onClick={() => setBulk(null)} disabled={bulkRunning} className="text-sm text-muted-foreground hover:text-foreground">Sluiten</button>
            </div>
            <div className="divide-y divide-border border border-border rounded-lg overflow-hidden">
              {bulk.map((it, i) => {
                const pick = (k: "cert" | "form", conflict: boolean) => (
                  <div className="space-y-1 min-w-0">
                    <select value={it.files.indexOf(it[k] as File)} onChange={(e) => updateBulk(i, { [k]: it.files[+e.target.value] ?? null } as any)} disabled={bulkRunning}
                      className={`w-full text-xs rounded-md border bg-background px-2 py-1.5 ${conflict ? "border-primary" : "border-border"} ${it[k] ? "text-foreground" : "text-destructive"}`}>
                      <option value={-1}>{k === "cert" ? "Geen certificaat" : "Geen formulier"}</option>
                      {it.files.map((f, j) => <option key={j} value={j}>{f.name}</option>)}
                    </select>
                    {conflict && <p className="text-[11px] text-primary flex items-center gap-1"><AlertCircle className="w-3 h-3" />Meerdere gevonden — kies welke je bewaart</p>}
                  </div>
                );
                return (
                  <div key={i} className={`grid grid-cols-1 sm:grid-cols-[1.1fr_1fr_1fr] gap-2 px-4 py-3 text-sm items-start ${it.action === "skip" ? "bg-muted/40" : ""}`}>
                    <div className="space-y-1 min-w-0">
                      <p className="font-medium text-foreground truncate">{it.name}</p>
                      {it.dup && (
                        <div className="space-y-1">
                          <p className="text-[11px] text-primary flex items-center gap-1"><AlertCircle className="w-3 h-3" />Staat al in het archief</p>
                          <select value={it.action} onChange={(e) => updateBulk(i, { action: e.target.value as any })} disabled={bulkRunning} className="w-full text-xs rounded-md border border-primary bg-background px-2 py-1.5">
                            <option value="skip">Bestaande bewaren (overslaan)</option>
                            <option value="replace">Vervangen door deze bestanden</option>
                            <option value="new">Beide bewaren</option>
                          </select>
                        </div>
                      )}
                    </div>
                    {pick("cert", it.certConflict)}
                    {pick("form", it.formConflict)}
                  </div>
                );
              })}
            </div>
            {bulkRunning && <div className="h-2 rounded-full bg-muted overflow-hidden"><div className="h-full bg-primary transition-all" style={{ width: `${(bulkDone / bulk.length) * 100}%` }} /></div>}
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs text-muted-foreground">{bulk.filter((b) => b.action !== "skip" && (b.cert || b.form)).length} worden opgeslagen{bulkRunning && ` · ${bulkDone}/${bulk.length}`}</p>
              <button onClick={runBulk} disabled={bulkRunning} className="flex items-center gap-1.5 text-sm px-4 py-2 rounded-lg bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-50">{bulkRunning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Alles opslaan in archief</button>
            </div>
          </div>
        )}

        {isLoading ? <Loader2 className="w-5 h-5 animate-spin mx-auto text-primary" /> : filtered.length === 0 ? (
          <p className="text-muted-foreground text-sm py-8 text-center">Nog geen certificaten.</p>
        ) : filtered.map((r) => (
          <div key={r.id} className="bg-card border border-border rounded-xl p-4 space-y-3 hover:border-primary/40 transition-colors">
            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <div className="w-11 h-11 rounded-full bg-primary/10 flex items-center justify-center shrink-0"><Award className="w-5 h-5 text-primary" /></div>
                <div className="min-w-0">
                  <p className="font-medium text-foreground truncate">{r.volledige_naam}</p>
                  <p className="text-xs text-muted-foreground">{r.geboortedatum ? `Geboren ${r.geboortedatum} · ` : ""}opgeslagen {new Date(r.created_at).toLocaleDateString("nl-NL")}</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {([["cert", "Certificaat", r.certificate_path, Award], ["form", "Kennismakingsformulier", r.form_path, FileText]] as const).map(([k, label, path, Icon]) => path ? (
                  <div key={k} className="flex items-center rounded-full bg-primary/10 text-primary overflow-hidden">
                    <button onClick={() => openFile(path)} className="flex items-center gap-1.5 text-xs pl-3 pr-2 py-1.5 hover:bg-primary/20" title={`${label} bekijken`}><Icon className="w-3.5 h-3.5" />{label}<Eye className="w-3.5 h-3.5 opacity-70" /></button>
                    <button onClick={() => downloadFile(path, `${label}_${fileSafe(r.volledige_naam)}`)} className="px-2 py-1.5 border-l border-primary/20 hover:bg-primary/20" title={`${label} downloaden`}><Download className="w-3.5 h-3.5" /></button>
                  </div>
                ) : (
                  <label key={k} className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full border border-dashed border-border text-muted-foreground hover:border-primary hover:text-primary cursor-pointer" title={`${label} toevoegen`}>
                    {attaching === r.id + k ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Paperclip className="w-3.5 h-3.5" />}{label} toevoegen
                    <input type="file" accept=".pdf,image/*,.doc,.docx" className="hidden" onChange={(e) => { attach(r, k, e.target.files?.[0]); e.target.value = ""; }} />
                  </label>
                ))}
                <div className="flex items-center gap-0.5 sm:border-l sm:border-border sm:pl-2">
                  <button onClick={() => toggleArchivePreview(r)} className="p-2 rounded-lg hover:bg-muted" title="Voorbeeld">
                    {archivePreviewBusy === r.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Eye className="w-4 h-4" />}
                  </button>
                  <button onClick={() => (r.certificate_path ? downloadFile(r.certificate_path, `Certificaat_${fileSafe(r.volledige_naam)}`) : doDownload(r))} className="p-2 rounded-lg hover:bg-muted" title="Downloaden"><Download className="w-4 h-4" /></button>
                  <button onClick={() => setPrintFor(printFor === r.id ? null : r.id)} className="p-2 rounded-lg hover:bg-muted" title="Printverzoek mailen"><Mail className="w-4 h-4" /></button>
                  <button onClick={() => remove(r)} className="p-2 rounded-lg hover:bg-muted text-destructive" title="Verwijderen"><Trash2 className="w-4 h-4" /></button>
                </div>
              </div>
            </div>
            {printFor === r.id && (() => {
              const links = printMailLinks(r.volledige_naam, printDatum, printTijd);
              return (
                <div className="border border-border rounded-lg p-3 space-y-3 bg-muted/30">
                  <p className="text-sm font-medium text-foreground">Printverzoek naar Peter Printservice</p>
                  <div className="grid grid-cols-2 gap-2 max-w-xs">
                    <div><Label className="text-xs">Klaar op datum</Label><Input type="date" value={printDatum} onChange={(e) => setPrintDatum(e.target.value)} /></div>
                    <div><Label className="text-xs">Tijd</Label><Input type="time" value={printTijd} onChange={(e) => setPrintTijd(e.target.value)} /></div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <a href={links.outlook} className="flex items-center gap-1.5 text-sm px-4 py-2 rounded-lg bg-primary text-primary-foreground hover:opacity-90"><Mail className="w-4 h-4" /> Verstuur via Outlook</a>
                    <a href={links.gmail} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 text-sm px-4 py-2 rounded-lg border border-border hover:bg-muted"><Mail className="w-4 h-4" /> Verstuur via Gmail</a>
                  </div>
                  <p className="text-xs text-muted-foreground">Voeg het gedownloade certificaat als bijlage toe aan de mail.</p>
                </div>
              );
            })()}
            {archivePreview?.id === r.id && <img src={archivePreview.url} alt={`Voorbeeld certificaat ${r.volledige_naam}`} className="w-full max-w-xl mx-auto border border-border rounded-lg shadow-sm" />}
          </div>
        ))}
      </div>
    </div>
  );
}
