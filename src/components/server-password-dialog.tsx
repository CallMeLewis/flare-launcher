import { useEffect, useState } from "react";
import { Trans, useLingui } from "@lingui/react/macro";
import { Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { backend, errorMessage } from "@/lib/backend";
import type { ServerRow } from "@/lib/types";
import { Button } from "@/ui/components/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/ui/components/dialog";
import { Input } from "@/ui/components/input";
import { Switch } from "@/ui/components/switch";

type Props = {
  server: ServerRow;
  onClose: () => void;
  onContinue: (password: string) => void;
};

/** Mounted for the server being joined. Closing clears any unsaved password. */
export function ServerPasswordDialog({ server, onClose, onContinue }: Props) {
  const { t } = useLingui();
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [available, setAvailable] = useState<boolean | null>(null);
  const [remember, setRemember] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void backend
      .passwordStoreAvailable()
      .catch(() => false)
      .then(async (supported) => {
        if (cancelled) return;
        const stored = supported ? await backend.savedPassword(server.id).catch(() => null) : null;
        if (cancelled) return;
        setAvailable(supported);
        if (stored) {
          setPassword((typed) => typed || stored);
          setSaved(true);
          setRemember(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [server.id]);

  function submit() {
    if (!password) return;
    if (remember) {
      void backend
        .savePassword(server.id, password)
        .catch((e) => toast.error(t`Couldn't remember the password`, { description: errorMessage(e) }));
    }
    onContinue(password);
  }

  function changeRemember(checked: boolean) {
    setRemember(checked);
    if (checked || !saved) return;
    void backend
      .forgetPassword(server.id)
      .then(() => setSaved(false))
      .catch((e) => {
        setRemember(true);
        toast.error(t`Couldn't forget the password`, { description: errorMessage(e) });
      });
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="signal-dialog signal-password">
        <DialogTitle>
          <Trans>Server password</Trans>
        </DialogTitle>
        <DialogDescription>
          <Trans>This server requires a password before DayZ can join.</Trans>
          <span className="sr-only"> {server.name}</span>
        </DialogDescription>
        <form
          className="flex flex-1 flex-col"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <div className="relative">
            <Input
              id="server-password"
              aria-label={t`Server password`}
              placeholder={t`Enter server password`}
              className="signal-field"
              type={visible ? "text" : "password"}
              autoComplete="off"
              spellCheck={false}
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
            {password && (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => setVisible(!visible)}
                aria-label={visible ? t`Hide password` : t`Show password`}
                className="absolute right-1 top-1/2 -translate-y-1/2 text-muted-foreground"
              >
                {visible ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
              </Button>
            )}
          </div>
          <label className="flex items-center gap-5">
            <Switch
              id="remember-password"
              checked={remember}
              disabled={!available}
              onCheckedChange={changeRemember}
              aria-describedby={available === false ? "remember-hint" : undefined}
            />
            <Trans>Remember password on this computer</Trans>
          </label>
          {available === false && (
            <p id="remember-hint" className="text-sm text-muted-foreground">
              <Trans>Needs a password store on this computer, such as GNOME Keyring or KWallet.</Trans>
            </p>
          )}
          <DialogFooter>
            <Button className="signal-control" variant="outline" type="button" onClick={onClose}>
              <Trans>Cancel</Trans>
            </Button>
            <Button className="signal-control" type="submit">
              <Trans>Continue</Trans>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
