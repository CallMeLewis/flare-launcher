import { useRef, useState } from "react";
import { Trans, useLingui } from "@lingui/react/macro";
import { LoaderCircle } from "lucide-react";
import { Button } from "@/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/ui/components/dialog";
import { Input } from "@/ui/components/input";
import { Label } from "@/ui/components/label";
import { backend, errorMessage } from "@/lib/backend";
import type { ServerRow } from "@/lib/types";

/** Finds a server from its address, for servers that aren't in the server list or on the local network. */
export function JoinAddressDialog({
  initialAddress = "",
  open,
  onOpenChange,
  onFound,
}: {
  initialAddress?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onFound: (server: ServerRow) => void;
}) {
  const { t } = useLingui();
  const [address, setAddress] = useState(initialAddress);
  const [finding, setFinding] = useState(false);
  const [error, setError] = useState("");
  const lookup = useRef(0);

  // The server can answer after the player leaves this dialog or retries.
  const close = () => {
    lookup.current += 1;
    setError("");
    setFinding(false);
    onOpenChange(false);
  };

  const find = async (event: React.FormEvent) => {
    event.preventDefault();
    if (finding || !address.trim()) return;
    const request = ++lookup.current;
    setFinding(true);
    setError("");
    try {
      const server = await backend.findServer(address);
      if (request !== lookup.current) return;
      setAddress("");
      onFound(server);
      close();
    } catch (e) {
      if (request !== lookup.current) return;
      setError(errorMessage(e));
      setFinding(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogContent className="signal-dialog signal-join">
        <form onSubmit={(event) => void find(event)} className="flex flex-1 flex-col">
          <DialogHeader>
            <DialogTitle className="text-base">
              <Trans>Add server</Trans>
            </DialogTitle>
            <DialogDescription>
              <Trans>Enter the server address and port to find it in Flare.</Trans>
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="server-address" className="text-muted-foreground">
              <Trans>Server address</Trans>
            </Label>
            <Input
              id="server-address"
              autoComplete="off"
              spellCheck={false}
              placeholder="192.168.1.20:2302"
              value={address}
              onChange={(event) => setAddress(event.target.value)}
              aria-invalid={error !== "" || undefined}
              aria-describedby="server-address-hint"
              className="signal-field"
              readOnly={finding}
            />
            <p
              id="server-address-hint"
              role={error ? "alert" : undefined}
              className={error ? "text-sm text-danger" : "sr-only"}
            >
              {error || t`The address and the port you join on. Leave the port out to try the usual ones.`}
            </p>
          </div>
          <DialogFooter>
            <Button className="signal-control" type="button" variant="ghost" onClick={close}>
              <Trans>Cancel</Trans>
            </Button>
            <Button className="signal-control" type="submit" aria-busy={finding} disabled={finding || !address.trim()}>
              {finding ? (
                <>
                  <LoaderCircle className="animate-spin motion-reduce:animate-none" aria-hidden />
                  <Trans>Finding…</Trans>
                </>
              ) : (
                <Trans>Find server</Trans>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
