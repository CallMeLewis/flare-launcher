import { useEffect, useState } from "react";
import { Trans, useLingui } from "@lingui/react/macro";
import { LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/ui/components/dialog";
import { Switch } from "@/ui/components/switch";
import { Label } from "@/ui/components/label";
import { Skeleton } from "@/ui/components/skeleton";
import { Textarea } from "@/ui/components/textarea";
import { backend, errorMessage } from "@/lib/backend";
import { closeReport, useReportRequest } from "@/lib/report";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/ui/components/select";
import type { Problem, Report } from "@/lib/types";

/** The longest note, matching what the backend sends. */
const MAX_NOTE = 1000;

/**
 * Sends a report of a failure to the launcher's developer, once the player has seen exactly what it holds. Opened
 * with `openReport` from wherever the failure shows.
 */
export function ReportDialog({ dayzDir }: { dayzDir: string }) {
  const { t } = useLingui();
  const request = useReportRequest();
  // A report opened from About has no error to infer the affected action from.
  const [category, setCategory] = useState<Problem>("join");
  const [report, setReport] = useState<Report | null>(null);
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);
  const [showRaw, setShowRaw] = useState(true);
  const [includeLogs, setIncludeLogs] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setReport(null);
    setShowRaw(true);
    if (!request) {
      setIncludeLogs(false);
      setNote("");
      setCategory("join");
    }
    setError("");
    if (!request) return;
    let cancelled = false;
    backend
      .prepareReport(request.problem ?? category, request.error, dayzDir, includeLogs)
      .then((prepared) => !cancelled && setReport(prepared))
      .catch((e) => !cancelled && setError(errorMessage(e)));
    return () => {
      cancelled = true;
    };
    // Built once per failure: the folder changing meanwhile doesn't make it a different report.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [request, category, includeLogs]);

  const categories: Record<Problem, string> = {
    join: t`Joining a server`,
    slowStart: t`Waiting for DayZ to open`,
    modDownload: t`Downloading mods`,
    modUpdate: t`Updating mods`,
    modVerify: t`Verifying mods`,
    unsubscribe: t`Unsubscribe`,
    update: t`Launcher update`,
  };
  const privacy = t`Sends the details below to the launcher's developer to help fix the problem. Only include a note if you want to share it.`;

  function summary(data: Report) {
    const platform = data.platform === "windows" ? "Windows" : data.platform === "linux" ? "Linux" : data.platform;
    const action = data.problem === "join" && data.error ? t`Game start failed` : categories[data.problem];
    const lines = [`Flare Launcher ${data.version}   /   ${platform}`, "", action];
    if (data.error) lines.push(errorMessage(data.error));
    return lines.join("\n");
  }

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!report || sending) return;
    setSending(true);
    setError("");
    try {
      await backend.sendReport(report, note);
      closeReport();
      toast.success(t`Report sent`, { description: t`Thank you. It helps fix problems like this one.` });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog open={request !== null} onOpenChange={(open) => !open && !sending && closeReport()}>
      <DialogContent className="signal-dialog signal-report">
        <form onSubmit={(event) => void send(event)} className="flex min-w-0 flex-1 flex-col">
          <DialogHeader>
            <DialogTitle className="text-base">
              <Trans>Send a report</Trans>
            </DialogTitle>
            <DialogDescription>{privacy}</DialogDescription>
          </DialogHeader>

          {request?.problem === null && (
            <Select
              value={category}
              disabled={sending}
              onValueChange={(value) => {
                setReport(null);
                setCategory(value as Problem);
              }}
            >
              <SelectTrigger aria-label={t`Problem report`} className="signal-field w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(categories).map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <div className="signal-report-note">
            <Label htmlFor="report-note" className="font-medium">
              <Trans>What were you doing? (optional)</Trans>
            </Label>
            <Textarea
              id="report-note"
              disabled={sending}
              value={note}
              maxLength={MAX_NOTE}
              onChange={(event) => setNote(event.target.value)}
              aria-describedby="report-note-hint"
              className="resize-none"
            />
            <p id="report-note-hint" className="text-xs text-muted-foreground">
              <Trans>Don't include passwords or personal details.</Trans>
            </p>
          </div>

          <Label className="mb-2 flex items-center gap-2">
            <Switch
              checked={includeLogs}
              disabled={sending}
              onCheckedChange={(value) => {
                setReport(null);
                setIncludeLogs(value);
              }}
            />
            <span>
              <Trans>Include extra diagnostics</Trans>
              <span className="block text-xs font-normal text-muted-foreground">
                <Trans>
                  Share Steam and game file checks, recent events and launch exit codes for this report only. No file
                  paths or raw logs.
                </Trans>
              </span>
            </span>
          </Label>
          <div className="flex min-w-0 flex-col gap-2" aria-busy={!report && !error}>
            <div className="flex items-center justify-between gap-2">
              <p className="font-medium" id="report-details-label" title={privacy}>
                <Trans>Details to send</Trans>
              </p>
              {report && (
                <button
                  type="button"
                  className="min-h-6 rounded text-muted-foreground underline-offset-4 hover:underline focus-visible:outline-2"
                  aria-controls="report-preview"
                  onClick={() => setShowRaw(!showRaw)}
                >
                  {showRaw ? t`Show summary` : t`View full report`}
                </button>
              )}
            </div>
            {report ? (
              <pre
                id="report-preview"
                key={String(showRaw)}
                className="data selectable overflow-auto rounded-md text-muted-foreground break-words whitespace-pre-wrap"
                aria-labelledby="report-details-label"
                tabIndex={0}
              >
                {showRaw ? JSON.stringify(report, null, 2) : summary(report)}
              </pre>
            ) : (
              !error && <Skeleton className="signal-report-loading w-full" />
            )}
          </div>

          {error && (
            <p role="alert" className="text-xs text-danger">
              {error}
            </p>
          )}

          <DialogFooter>
            <Button className="signal-control" type="button" variant="ghost" disabled={sending} onClick={closeReport}>
              <Trans>Cancel</Trans>
            </Button>
            <Button className="signal-control" type="submit" aria-busy={sending} disabled={!report || sending}>
              {sending ? (
                <>
                  <LoaderCircle className="animate-spin motion-reduce:animate-none" aria-hidden />
                  <Trans>Sending…</Trans>
                </>
              ) : (
                <Trans>Send report</Trans>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
