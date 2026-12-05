import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { Lock, Mail, LogIn, Eye, EyeOff, Upload, FileText, Trash2, Calendar, LogOut, KeyRound, Pencil, X, Sparkles, Loader2, AlertCircle, RotateCcw } from "lucide-react";
import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";
import pdfjsWorker from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";

// Polyfill voor oudere browsers (o.a. iOS Safari < 17.4) — pdfjs v6 vereist dit
if (typeof (Promise as any).withResolvers !== "function") {
  (Promise as any).withResolvers = function <T>() {
    let resolve!: (value: T | PromiseLike<T>) => void;
    let reject!: (reason?: unknown) => void;
    const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
    return { promise, resolve, reject };
  };
}

if (typeof ReadableStream !== "undefined" && !(ReadableStream.prototype as any)[Symbol.asyncIterator]) {
  (ReadableStream.prototype as any)[Symbol.asyncIterator] = async function* () {
    const reader = this.getReader();
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) return;
        yield value;
      }
    } finally {
      reader.releaseLock();
    }
  };
}
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

async function extractPdfText(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
  let text = "";
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    text += content.items.map((item: any) => item.str).join(" ") + "\n";
  }
  return text;
}
import { format } from "date-fns";
import KhutbahTemplateEditor from "@/components/preken/KhutbahTemplateEditor";
import BekeerlingenPortal from "@/components/bekeerlingen/BekeerlingenPortal";
import { nl } from "date-fns/locale";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { toast as sonnerToast } from "sonner";

function LoginForm() {
  const { signIn } = useAuth();
  const { toast } = useToast();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const { error } = await signIn(email, password);
    if (error) {
      toast({ title: "Inloggen mislukt", description: "Controleer uw e-mailadres en wachtwoord.", variant: "destructive" });
      setSubmitting(false);
    }
  };

  return (
    <section className="min-h-screen flex items-center justify-center bg-background islamic-pattern">
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="bg-card rounded-2xl p-8 border border-border shadow-lg w-full max-w-md mx-4">
        <div className="text-center mb-8">
          <div className="bg-gradient-gold w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <FileText className="text-primary-foreground" size={28} />
          </div>
          <h1 className="font-heading text-2xl text-foreground">Preken uploaden</h1>
          <p className="text-muted-foreground text-sm mt-1">Log in om preken te beheren</p>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-foreground mb-1">E-mailadres</label>
            <div className="relative">
              <Mail className="absolute left-3 top-3.5 text-muted-foreground" size={16} />
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)}
                className="w-full pl-10 pr-4 py-3 rounded-xl bg-background border border-border focus:border-primary focus:ring-1 focus:ring-primary outline-none text-foreground"
                placeholder="uw@email.nl" />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-foreground mb-1">Wachtwoord</label>
            <div className="relative">
              <Lock className="absolute left-3 top-3.5 text-muted-foreground" size={16} />
              <input type={showPassword ? "text" : "password"} required value={password} onChange={(e) => setPassword(e.target.value)}
                className="w-full pl-10 pr-12 py-3 rounded-xl bg-background border border-border focus:border-primary focus:ring-1 focus:ring-primary outline-none text-foreground"
                placeholder="••••••••" />
              <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-3 text-muted-foreground hover:text-foreground">
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>
          <button type="submit" disabled={submitting}
            className="w-full bg-gradient-gold text-primary-foreground py-3 rounded-xl font-semibold hover:opacity-90 disabled:opacity-50 flex items-center justify-center gap-2">
            <LogIn size={16} /> {submitting ? "Bezig..." : "Inloggen"}
          </button>
        </form>
      </motion.div>
    </section>
  );
}

function ChangePasswordDialog({ onClose }: { onClose: () => void }) {
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) return sonnerToast.error("Wachtwoord moet minimaal 8 tekens zijn.");
    if (newPassword !== confirmPassword) return sonnerToast.error("Wachtwoorden komen niet overeen.");
    setSubmitting(true);
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setSubmitting(false);
    if (error) return sonnerToast.error("Wijzigen mislukt: " + error.message);
    sonnerToast.success("Wachtwoord bijgewerkt.");
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-card rounded-2xl p-6 border border-border shadow-xl w-full max-w-sm" onClick={(e) => e.stopPropagation()}>
        <h2 className="font-heading text-lg text-foreground mb-4">Wachtwoord wijzigen</h2>
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="space-y-1.5">
            <Label>Nieuw wachtwoord</Label>
            <Input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required minLength={8} />
          </div>
          <div className="space-y-1.5">
            <Label>Bevestig nieuw wachtwoord</Label>
            <Input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required minLength={8} />
          </div>
          <div className="flex gap-2 pt-2">
            <button type="button" onClick={onClose} className="flex-1 py-2.5 rounded-lg border border-border text-foreground text-sm">Annuleren</button>
            <button type="submit" disabled={submitting} className="flex-1 py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-medium disabled:opacity-50">
              {submitting ? "Bezig..." : "Opslaan"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function UploaderPanel() {
  const { signOut, user } = useAuth();
  const queryClient = useQueryClient();
  const [titel, setTitel] = useState("");
  const [datum, setDatum] = useState(new Date().toISOString().split("T")[0]);
  const [omschrijving, setOmschrijving] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [generatingTitle, setGeneratingTitle] = useState(false);
  const [titleStep, setTitleStep] = useState<"pdf" | "ai" | null>(null);
  const [titleError, setTitleError] = useState<string | null>(null);
  const [showChangePwd, setShowChangePwd] = useState(false);
  const [tab, setTab] = useState<"upload" | "schrijven" | "bekeerlingen">("upload");
  const [committeeTenant, setCommitteeTenant] = useState<string | null>(null);
  useEffect(() => {
    if (!user) return;
    supabase.from("convert_committee_members" as any).select("tenant_id").eq("user_id", user.id).limit(1)
      .then(({ data }) => setCommitteeTenant((data as any)?.[0]?.tenant_id ?? null));
  }, [user]);
  const [editing, setEditing] = useState<{ id: string; titel: string; datum: string; omschrijving: string; bestandspad: string } | null>(null);
  const [editGenerating, setEditGenerating] = useState(false);
  const [editTitleError, setEditTitleError] = useState<string | null>(null);

  const regenerateTitleFromStorage = async () => {
    if (!editing) return;
    setEditGenerating(true);
    setEditTitleError(null);
    try {
      const { data: blob, error: downloadError } = await supabase.storage
        .from("sermons")
        .download(editing.bestandspad);
      if (downloadError || !blob) throw new Error("De PDF kon niet worden opgehaald.");

      const pdfFile = new File([blob], editing.bestandspad, { type: "application/pdf" });
      const text = await extractPdfText(pdfFile);
      if (text.trim().length < 20) {
        throw new Error("Er kon geen leesbare tekst uit de PDF worden gehaald.");
      }

      const { data, error } = await supabase.functions.invoke("generate-sermon-title", { body: { text } });
      if (error) throw new Error(error.message || "De titelservice reageerde niet.");
      if (data?.error) throw new Error(data.error);
      if (!data?.title) throw new Error("Er kwam geen titel terug.");

      setEditing({ ...editing, titel: data.title });
      sonnerToast.success("Titel gegenereerd — vergeet niet op te slaan.");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Onbekende fout bij het genereren van de titel.";
      setEditTitleError(message);
      sonnerToast.error("Titel genereren mislukt: " + message);
    } finally {
      setEditGenerating(false);
    }
  };

  const { data: sermons, isLoading } = useQuery({
    queryKey: ["uploader-sermons"],
    queryFn: async () => {
      const { data, error } = await supabase.from("sermons").select("*").order("datum", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const generateTitle = async (pdfFile: File) => {
    setGeneratingTitle(true);
    setTitleError(null);
    try {
      setTitleStep("pdf");
      const text = await extractPdfText(pdfFile);
      if (text.trim().length < 20) throw new Error("Er kon geen leesbare tekst uit de PDF worden gelezen (mogelijk een scan of afbeeldingen). Vul de titel handmatig in.");
      setTitleStep("ai");
      const { data, error } = await supabase.functions.invoke("generate-sermon-title", { body: { text } });
      if (error) throw new Error(error.message || "De titelservice reageerde niet. Probeer het opnieuw.");
      if (data?.error) throw new Error(data.error);
      if (!data?.title) throw new Error("Er kwam geen titel terug. Probeer het opnieuw of vul de titel handmatig in.");
      setTitel(data.title);
      sonnerToast.success("Titel automatisch gegenereerd — u kunt deze nog aanpassen.");
    } catch (err: any) {
      const msg = err?.message || "Onbekende fout bij het genereren van de titel.";
      setTitleError(msg);
      sonnerToast.error("Titel genereren mislukt: " + msg);
    } finally {
      setGeneratingTitle(false);
      setTitleStep(null);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0] || null;
    setFile(selected);
    setTitleError(null);
    if (selected) generateTitle(selected);
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || !titel) return sonnerToast.error("Vul een titel in en selecteer een PDF-bestand.");
    setUploading(true);
    try {
      const filePath = `${Date.now()}-${file.name}`;
      const { error: upErr } = await supabase.storage.from("sermons").upload(filePath, file, { contentType: "application/pdf" });
      if (upErr) throw upErr;
      const { error: dbErr } = await supabase.from("sermons").insert({
        titel, datum, omschrijving: omschrijving || null, bestandsnaam: file.name, bestandspad: filePath,
      });
      if (dbErr) throw dbErr;
      sonnerToast.success("Preek succesvol geüpload!");
      setTitel(""); setDatum(new Date().toISOString().split("T")[0]); setOmschrijving(""); setFile(null);
      (document.getElementById("bestand") as HTMLInputElement | null)?.value && ((document.getElementById("bestand") as HTMLInputElement).value = "");
      queryClient.invalidateQueries({ queryKey: ["uploader-sermons"] });
    } catch (err: any) {
      sonnerToast.error("Fout bij uploaden: " + err.message);
    } finally {
      setUploading(false);
    }
  };

  const deleteMutation = useMutation({
    mutationFn: async (s: { id: string; bestandspad: string }) => {
      const { error: sErr } = await supabase.storage.from("sermons").remove([s.bestandspad]);
      if (sErr) throw sErr;
      const { error: dErr } = await supabase.from("sermons").delete().eq("id", s.id);
      if (dErr) throw dErr;
    },
    onSuccess: () => {
      sonnerToast.success("Preek verwijderd.");
      queryClient.invalidateQueries({ queryKey: ["uploader-sermons"] });
    },
    onError: (err: any) => sonnerToast.error("Fout: " + err.message),
  });

  const updateMutation = useMutation({
    mutationFn: async (s: { id: string; titel: string; datum: string; omschrijving: string }) => {
      const { error } = await supabase.from("sermons")
        .update({ titel: s.titel, datum: s.datum, omschrijving: s.omschrijving || null })
        .eq("id", s.id);
      if (error) throw error;
    },
    onSuccess: () => {
      sonnerToast.success("Preek bijgewerkt.");
      setEditing(null);
      queryClient.invalidateQueries({ queryKey: ["uploader-sermons"] });
    },
    onError: (err: any) => sonnerToast.error("Fout: " + err.message),
  });

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-card">
        <div className="max-w-4xl mx-auto px-4 py-4 flex items-center justify-between gap-3">
          <div>
            <h1 className="font-heading text-lg sm:text-xl text-foreground">Preken portaal</h1>
            <p className="text-xs text-muted-foreground">{user?.email}</p>
          </div>
          <div className="flex items-center gap-2">
            {committeeTenant && (
              <button onClick={() => setTab("bekeerlingen")} className="text-xs sm:text-sm px-3 py-2 rounded-lg bg-primary text-primary-foreground font-medium">
                Bekeerlingen
              </button>
            )}
            <button onClick={() => setShowChangePwd(true)} className="flex items-center gap-1.5 text-xs sm:text-sm px-3 py-2 rounded-lg border border-border text-foreground hover:bg-muted">
              <KeyRound className="w-3.5 h-3.5" /> Wachtwoord
            </button>
            <button onClick={() => signOut()} className="flex items-center gap-1.5 text-xs sm:text-sm px-3 py-2 rounded-lg border border-border text-foreground hover:bg-muted">
              <LogOut className="w-3.5 h-3.5" /> Uitloggen
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-6 space-y-8">
        <div className="flex flex-wrap gap-2 justify-center">
          {([["upload", "PDF uploaden"], ["schrijven", "Samenvatting schrijven"], ...(committeeTenant ? [["bekeerlingen", "Bekeerlingen"]] : [])] as [typeof tab, string][]).map(([k, l]) => (
            <button key={k} type="button" onClick={() => setTab(k)}
              className={`px-4 py-2 rounded-lg text-sm font-medium border ${tab === k ? "bg-primary text-primary-foreground border-primary" : "border-border text-foreground hover:bg-muted"}`}>{l}</button>
          ))}
        </div>
        {tab === "bekeerlingen" && committeeTenant ? (
          <BekeerlingenPortal tenantId={committeeTenant} />
        ) : (<>
        {tab === "schrijven" ? (
          <KhutbahTemplateEditor onPublished={() => queryClient.invalidateQueries({ queryKey: ["uploader-sermons"] })} />
        ) : (
        <form onSubmit={handleUpload} className="bg-card border border-border rounded-xl p-5 sm:p-6 space-y-4">
          <h2 className="font-heading text-lg text-foreground">Nieuwe preek uploaden</h2>
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="titel">Titel *</Label>
              <Input id="titel" value={titel} onChange={(e) => setTitel(e.target.value)} placeholder="Bijv. Vrijdagpreek over geduld" />
              {generatingTitle ? (
                <span className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border border-primary/40 text-primary">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> {titleStep === "pdf" ? "PDF wordt gelezen..." : "Titel wordt gegenereerd..."}
                </span>
              ) : file && !titleError ? (
                <button type="button" onClick={() => file && generateTitle(file)}
                  className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border border-primary/40 text-primary hover:bg-primary/10">
                  <Sparkles className="w-3.5 h-3.5" /> Titel opnieuw genereren
                </button>
              ) : null}
            </div>
            <div className="space-y-2">
              <Label htmlFor="datum">Datum *</Label>
              <Input id="datum" type="date" value={datum} onChange={(e) => setDatum(e.target.value)} />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="omschrijving">Omschrijving (optioneel)</Label>
            <Textarea id="omschrijving" value={omschrijving} onChange={(e) => setOmschrijving(e.target.value)} rows={2} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="bestand">PDF-bestand *</Label>
            <Input id="bestand" type="file" accept=".pdf" onChange={handleFileChange} />
            {generatingTitle && (
              <div className="rounded-lg border border-primary/30 bg-primary/5 p-3" role="status" aria-live="polite">
                <div className="flex items-center gap-2 text-sm text-foreground">
                  <Loader2 className="w-4 h-4 animate-spin text-primary flex-shrink-0" />
                  {titleStep === "pdf" ? "PDF wordt gelezen..." : "Titel wordt gegenereerd, dit kan enkele seconden duren..."}
                </div>
                <div className="mt-2 h-1.5 rounded-full bg-muted overflow-hidden">
                  <motion.div
                    className="h-full w-1/3 rounded-full bg-primary"
                    animate={{ x: ["-110%", "340%"] }}
                    transition={{ repeat: Infinity, duration: 1.4, ease: "easeInOut" }}
                  />
                </div>
              </div>
            )}
            {!generatingTitle && titleError && (
              <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 space-y-2" role="alert">
                <div className="flex items-start gap-2 text-sm">
                  <AlertCircle className="w-4 h-4 text-destructive mt-0.5 flex-shrink-0" />
                  <div>
                    <p className="font-medium text-destructive">Titel genereren mislukt</p>
                    <p className="text-muted-foreground text-xs mt-0.5">{titleError}</p>
                    <p className="text-muted-foreground text-xs mt-1">U kunt de titel ook handmatig invullen en gewoon uploaden.</p>
                  </div>
                </div>
                {file && (
                  <button type="button" onClick={() => generateTitle(file)}
                    className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border border-destructive/40 text-destructive hover:bg-destructive/10">
                    <RotateCcw className="w-3.5 h-3.5" /> Opnieuw proberen
                  </button>
                )}
              </div>
            )}
          </div>
          <button type="submit" disabled={uploading}
            className="flex items-center gap-2 px-6 py-2.5 rounded-lg bg-primary text-primary-foreground font-medium text-sm hover:brightness-110 disabled:opacity-50">
            <Upload className="w-4 h-4" /> {uploading ? "Uploaden..." : "Uploaden"}
          </button>
        </form>
        )}

        <div className="space-y-3">
          <h2 className="font-heading text-lg text-foreground">Geüploade preken</h2>
          {isLoading ? (
            <div className="space-y-3">{[1, 2].map((i) => <div key={i} className="h-16 bg-muted animate-pulse rounded-xl" />)}</div>
          ) : sermons && sermons.length > 0 ? (
            sermons.map((s) => (
              <div key={s.id} className="bg-card border border-border rounded-xl p-4 flex items-center gap-4">
                <FileText className="w-8 h-8 text-primary flex-shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-foreground truncate">{s.titel}</p>
                  <p className="text-muted-foreground text-xs flex items-center gap-1 flex-wrap">
                    <Calendar className="w-3 h-3" />
                    {format(new Date(s.datum), "d MMMM yyyy", { locale: nl })}
                    <span className="mx-1">·</span>
                    <span className="truncate">{s.bestandsnaam}</span>
                  </p>
                </div>
                <button onClick={() => { setEditTitleError(null); setEditing({ id: s.id, titel: s.titel, datum: s.datum, omschrijving: s.omschrijving || "", bestandspad: s.bestandspad }); }}
                  className="p-2 rounded-lg text-muted-foreground hover:text-primary hover:bg-primary/10" title="Wijzigen">
                  <Pencil className="w-4 h-4" />
                </button>
                <button onClick={() => {
                  if (confirm(`"${s.titel}" verwijderen?`)) deleteMutation.mutate({ id: s.id, bestandspad: s.bestandspad });
                }} className="p-2 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10" title="Verwijderen">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))
          ) : (
            <p className="text-muted-foreground text-sm py-8 text-center">Nog geen preken geüpload.</p>
          )}
        </div>
        </>)}
      </main>

      {showChangePwd && <ChangePasswordDialog onClose={() => setShowChangePwd(false)} />}

      {editing && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={() => setEditing(null)}>
          <div className="bg-card rounded-2xl p-6 border border-border shadow-xl w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-heading text-lg text-foreground">Preek wijzigen</h2>
              <button onClick={() => setEditing(null)} className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!editing.titel) return sonnerToast.error("Vul een titel in.");
                updateMutation.mutate(editing);
              }}
              className="space-y-4"
            >
              <div className="space-y-2">
                <Label htmlFor="edit-titel">Titel *</Label>
                <Input id="edit-titel" value={editing.titel} onChange={(e) => setEditing({ ...editing, titel: e.target.value })} />
                {editGenerating ? (
                  <span className="flex items-center gap-1.5 text-xs text-primary">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Titel wordt gegenereerd uit de PDF...
                  </span>
                ) : (
                  <button type="button" onClick={() => void regenerateTitleFromStorage()} className="flex items-center gap-1.5 text-xs text-primary">
                    <Sparkles className="h-3.5 w-3.5" /> Titel genereren uit PDF
                  </button>
                )}
                {editTitleError && (
                  <p className="flex items-start gap-1.5 text-xs text-destructive">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {editTitleError}
                  </p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-datum">Datum *</Label>
                <Input id="edit-datum" type="date" value={editing.datum} onChange={(e) => setEditing({ ...editing, datum: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-omschrijving">Omschrijving (optioneel)</Label>
                <Textarea id="edit-omschrijving" value={editing.omschrijving} onChange={(e) => setEditing({ ...editing, omschrijving: e.target.value })} rows={2} />
              </div>
              <div className="flex gap-2 pt-1">
                <button type="button" onClick={() => setEditing(null)} className="flex-1 py-2.5 rounded-lg border border-border text-foreground text-sm">
                  Annuleren
                </button>
                <button type="submit" disabled={updateMutation.isPending} className="flex-1 py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-medium disabled:opacity-50">
                  {updateMutation.isPending ? "Opslaan..." : "Opslaan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function PrekenUpload() {
  const { user, loading } = useAuth();
  const [allowed, setAllowed] = useState<boolean | null>(null);

  useEffect(() => {
    if (!user) { setAllowed(null); return; }
    (async () => {
      const [{ data: isUploader }, { data: isAdmin }] = await Promise.all([
        supabase.rpc("has_role", { _user_id: user.id, _role: "preken_uploader" as any }),
        supabase.rpc("has_role", { _user_id: user.id, _role: "admin" }),
      ]);
      setAllowed(!!isUploader || !!isAdmin);
    })();
  }, [user]);

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center bg-background"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" /></div>;
  }
  if (!user) return <LoginForm />;
  if (allowed === null) {
    return <div className="min-h-screen flex items-center justify-center bg-background"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" /></div>;
  }
  if (!allowed) {
    return (
      <section className="min-h-screen flex items-center justify-center bg-background p-4">
        <div className="bg-card rounded-2xl p-8 border border-border shadow-lg max-w-md text-center">
          <h1 className="font-heading text-xl text-foreground mb-2">Geen toegang</h1>
          <p className="text-muted-foreground text-sm mb-4">Uw account heeft geen toegang tot het preken-portaal.</p>
          <button onClick={() => supabase.auth.signOut()} className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium">Uitloggen</button>
        </div>
      </section>
    );
  }
  return <UploaderPanel />;
}
