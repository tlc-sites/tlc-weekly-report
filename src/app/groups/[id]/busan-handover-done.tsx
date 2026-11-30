"use client";

import { useState, useTransition } from "react";
import { smallButtonClass } from "@/components/ui";
import { setHandoverDone } from "@/app/reports/[id]/handover-actions";

export function HandoverDoneButton({ itemId }: { itemId: string }) {
  const [pending, start] = useTransition();
  const [failed, setFailed] = useState(false);
  return (
    <span className="flex items-center gap-2">
      {failed ? <span role="alert" className="text-sm text-danger">저장하지 못했습니다</span> : null}
      <button type="button" disabled={pending} onClick={() => start(async () => setFailed(!(await setHandoverDone(itemId, true)).ok))} className={`${smallButtonClass} min-h-11`}>
        {pending ? "저장 중…" : "이어받았음"}
      </button>
    </span>
  );
}
