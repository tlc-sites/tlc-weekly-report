"use client";

import { useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { buttonClass } from "@/components/ui";

// 보고 쓰기 화면 아래 고정 버튼: 고른 예배·모임에 맞춰 「영상팀 · 2부 예배 보고 쓰기」처럼 바뀐다.
export function WriteSubmitBar({ partName, fallback }: { partName: string; fallback: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [what, setWhat] = useState("");
  const { pending } = useFormStatus();
  useEffect(() => {
    const form = ref.current?.closest("form");
    if (!form) return;
    const read = () => {
      const kind = form.querySelector<HTMLInputElement>('input[name="reportKind"]:checked');
      if (kind && kind.value !== "standard") return setWhat(kind.dataset.label ?? "");
      if (form.querySelector<HTMLInputElement>('input[name="meeting"][value="campus"]')) return setWhat("부산 방문");
      const meeting = form.querySelector<HTMLInputElement>('input[name="meeting"]:checked');
      if (meeting?.value === "custom") return setWhat(form.querySelector<HTMLInputElement>('input[name="customLabel"]')?.value.trim() ?? "");
      setWhat(meeting?.dataset.label ?? "");
    };
    read();
    form.addEventListener("change", read);
    form.addEventListener("input", read);
    return () => { form.removeEventListener("change", read); form.removeEventListener("input", read); };
  }, []);
  return (
    <div ref={ref} className="write-submit-bar">
      <button type="submit" disabled={pending} aria-busy={pending} className={`${buttonClass} w-full disabled:cursor-wait disabled:opacity-60`}>
        {pending ? "작성 화면 여는 중…" : what ? `${partName} · ${what} 보고 쓰기` : `${partName} · ${fallback}`}
      </button>
    </div>
  );
}
