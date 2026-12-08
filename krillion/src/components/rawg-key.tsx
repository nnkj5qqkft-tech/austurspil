"use client";

import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ExternalLink, KeyRound } from "lucide-react";
import { toast } from "sonner";
import { errMsg } from "@/lib/client";
import { RAWG_KEY_STORAGE } from "@/server/rawg";
import { Button, Input } from "./ui";

/** Lets a player paste their own free RAWG key. It's tested against RAWG, then kept in localStorage. */
export function RawgKeyForm({ onSaved }: { onSaved?: () => void }) {
  const qc = useQueryClient();
  const [key, setKey] = React.useState("");
  const [saved, setSaved] = React.useState(false);
  const [testing, setTesting] = React.useState(false);
  React.useEffect(() => {
    const k = localStorage.getItem(RAWG_KEY_STORAGE) ?? "";
    setKey(k);
    setSaved(Boolean(k));
  }, []);
  const save = async () => {
    const k = key.trim();
    if (!k) return;
    setTesting(true);
    try {
      const r = await fetch(`https://api.rawg.io/api/genres?page_size=1&key=${encodeURIComponent(k)}`);
      if (r.status === 401 || r.status === 403) throw new Error("RAWG rejected that key. Copy it again from rawg.io/apidocs.");
      if (!r.ok) throw new Error(`RAWG answered with an error (${r.status}). Try again in a minute.`);
      localStorage.setItem(RAWG_KEY_STORAGE, k);
      setSaved(true);
      qc.invalidateQueries();
      toast.success("Key saved — game data is connected");
      onSaved?.();
    } catch (e) {
      toast.error(e instanceof TypeError ? "RAWG didn't accept that key (or couldn't be reached). Check the key and your connection." : errMsg(e));
    } finally {
      setTesting(false);
    }
  };
  const remove = () => {
    localStorage.removeItem(RAWG_KEY_STORAGE);
    setKey("");
    setSaved(false);
    qc.invalidateQueries();
    toast.success("Key removed from this browser");
  };
  return (
    <div>
      <ol className="mb-4 list-decimal space-y-1 pl-5 text-[13px] text-muted">
        <li>
          Open{" "}
          <a className="inline-flex items-center gap-1 text-accent" href="https://rawg.io/apidocs" target="_blank" rel="noreferrer">
            rawg.io/apidocs <ExternalLink className="size-3" />
          </a>{" "}
          and click <b className="text-fg">Get API Key</b> (free sign-up).
        </li>
        <li>Copy the key and paste it below. It stays in this browser and is only sent to RAWG.</li>
      </ol>
      <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <div className="relative min-w-60 flex-1">
          <KeyRound className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
          <Input className="pl-9 font-mono text-xs" type="password" autoComplete="off" placeholder="Paste your RAWG key" value={key} onChange={(e) => { setKey(e.target.value); setSaved(false); }} aria-label="RAWG API key" />
        </div>
        <Button type="submit" variant="primary" loading={testing} disabled={!key.trim() || saved}>{saved ? "Connected" : "Save & test"}</Button>
        {saved && <Button type="button" variant="ghost" onClick={remove}>Remove</Button>}
      </form>
    </div>
  );
}
