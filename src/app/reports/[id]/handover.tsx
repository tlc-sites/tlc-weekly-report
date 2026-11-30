"use client";

import { CheckMark } from "@/components/line-icons";
import { useState, useTransition } from "react";
import { markHandover } from "./handover-actions";

export type HandoverRow = { key: string; label: string; lines: string[] };
export type HandoverMark = { section: string; excerpt: string; mine: boolean; checkedBy: string; done: boolean };

// 부산 보고 열람 화면: 줄마다 '다음 교역자 숙지'를 켜고 끈다. 끄기는 표시한 본인만.
export function HandoverPicker({ reportId, rows, marks }: { reportId: string; rows: HandoverRow[]; marks: HandoverMark[] }) {
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState("");
  const [failed, setFailed] = useState(false);
  const find = (section: string, line: string) => marks.find((m) => m.section === section && m.excerpt === line);
  const toggle = (row: HandoverRow, line: string, on: boolean) => {
    setBusy(row.key + "\n" + line);
    setFailed(false);
    start(async () => {
      const res = await markHandover(reportId, row.key, row.label, line, on);
      if (!res.ok) setFailed(true);
      setBusy("");
    });
  };
  if (!rows.length) return null;
  return (
    <details className="mb-4 rounded-xl border border-border bg-surface p-3" open={marks.length > 0 || undefined}>
      <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-accent">
        다음 교역자 숙지 표시{marks.length ? ` · ${marks.length}줄` : ""}
      </summary>
      <p className="mb-3 text-[15px] text-muted">다음 주 부산에 가시는 교역자가 알고 이어 가면 좋을 줄을 눌러 표시해 주세요. 부산 캠퍼스 담당 교역자만 봅니다.</p>
      {failed ? <p role="alert" className="mb-2 text-[15px] text-danger">표시하지 못했습니다. 잠시 후 다시 눌러 주세요.</p> : null}
      <div className="flex flex-col gap-4">
        {rows.map((row) => (
          <div key={row.key}>
            <p className="mb-1 text-sm font-semibold text-muted">{row.label}</p>
            <ul className="flex flex-col gap-1">
              {row.lines.map((line, i) => {
                const mark = find(row.key, line);
                const locked = Boolean(mark && !mark.mine);
                const working = pending && busy === row.key + "\n" + line;
                return (
                  <li key={i}>
                    <button
                      type="button"
                      aria-pressed={Boolean(mark)}
                      disabled={locked || working}
                      onClick={() => toggle(row, line, !mark)}
                      className={`flex min-h-11 w-full items-start gap-2 rounded-lg border px-3 py-2 text-left text-[15px] ${mark ? "border-accent bg-accent/10" : "border-border"} disabled:opacity-80`}
                    >
                      <span aria-hidden="true" className={`box-mark mt-0.5${mark ? " on" : ""}`}>{mark ? <CheckMark size={14} /> : null}</span>
                      <span className="min-w-0 flex-1 whitespace-pre-wrap break-words">
                        {line}
                        {mark ? <span className="mt-1 block text-sm text-muted">{mark.done ? "이어받음" : "숙지"} · {mark.checkedBy}{locked ? " 표시" : ""}</span> : null}
                        {working ? <span className="mt-1 block text-sm text-muted">저장 중…</span> : null}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </details>
  );
}
