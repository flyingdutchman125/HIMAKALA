import { useRef, useState } from "react";
import type { SaveResult } from "@/services/confirmed-save";

export function useConfirmedSubmission() {
  const [saving, setSaving] = useState(false);
  const inFlight = useRef(false);
  const attempt = useRef<{ payload: string; id: string } | null>(null);

  async function save<Payload, Record>(
    payload: Payload,
    submit: (payload: Payload, id: string) => Promise<SaveResult<Record>>,
  ): Promise<SaveResult<Record> | undefined> {
    if (inFlight.current) return;
    inFlight.current = true;
    setSaving(true);

    try {
      const key = JSON.stringify(payload);
      if (attempt.current?.payload !== key) {
        attempt.current = { payload: key, id: crypto.randomUUID() };
      }
      const result = await submit(payload, attempt.current.id);
      if (result.ok) attempt.current = null;
      return result;
    } catch {
      return { ok: false, error: "Penyimpanan belum dapat dikonfirmasi. Coba lagi." };
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  return { saving, save };
}
