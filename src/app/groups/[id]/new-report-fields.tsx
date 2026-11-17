"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { Field, buttonClass, inputClass, secondaryButtonClass } from "@/components/ui";
import { formatDate } from "@/lib/week";
import { ChoiceChips } from "./choice-chips";

type Option = { value: string; label: string; date: string; fixedDate?: boolean };

// 예배를 고르면 그 요일에 맞춰 날짜가 자동으로 바뀐다 (직접 고친 날짜는 다음에 예배를 바꿀 때까지 유지)
// initial: 지난번에 이 파트에서 고른 예배·모임(이번 주에 있으면 먼저 골라 둔다)
// quick: 예배·기술팀이면 「이상 없이 마쳤습니다」로 바로 제출할 수 있다(한 번 더 묻고 제출)
export function NewReportFields({ options, fallbackDate, maxDate, minDate, initial, quick }: { options: Option[]; fallbackDate: string; maxDate: string; minDate: string; initial?: string; quick?: boolean }) {
  const first = options.find((o) => o.value === initial) ?? options[0];
  const [meeting, setMeeting] = useState(first?.value ?? "custom");
  const [date, setDate] = useState(first?.date ?? fallbackDate);
  const [asking, setAsking] = useState(false);
  const label = options.find((o) => o.value === meeting)?.label;

  return (
    <>
      <ChoiceChips
        legend="어느 예배·모임인가요?"
        name="meeting"
        value={meeting}
        onChange={(v) => {
          setMeeting(v);
          setAsking(false);
          setDate(options.find((o) => o.value === v)?.date ?? fallbackDate);
        }}
        options={[
          ...options.map((o) => ({ value: o.value, label: o.label, sub: o.fixedDate ? formatDate(o.date) : undefined })),
          { value: "custom", label: "기타 보고·행사", sub: "이름 직접 입력" },
        ]}
      />
      {meeting === "custom" ? (
        <Field label="보고·행사 이름">
          <input name="customLabel" required maxLength={50} placeholder="예: 장비 점검, 팀 준비, 특별예배" className={inputClass} />
        </Field>
      ) : null}
      {options.find(o => o.value === meeting)?.fixedDate ? <p className="text-sm text-muted">예배일 {formatDate(date)} · 선택한 주차에 자동으로 맞춰집니다.<input type="hidden" name="meetingDate" value={date} /></p> : <Field label="날짜">
        <input name="meetingDate" type="date" min={minDate} max={maxDate} required value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
      </Field>}
      {quick && label ? (
        <div className="order-last rounded-xl border border-border p-3">
          {asking ? (
            <>
              <p className="mb-3 font-semibold">{label} · {formatDate(date)} 보고를 「이상 없음」으로 제출할까요?</p>
              <p className="mb-3 text-[15px] text-muted">진행 결과 「정상」, 내용 「특이사항 없습니다.」로 바로 제출됩니다. 확인 전까지는 열어서 고칠 수 있습니다.</p>
              <div className="flex gap-2">
                <button type="button" onClick={() => setAsking(false)} className={`${secondaryButtonClass} flex-1`}>취소</button>
                <QuickSubmit />
              </div>
            </>
          ) : (
            <button type="button" onClick={() => setAsking(true)} className={`${secondaryButtonClass} w-full`}>이상 없이 마쳤습니다</button>
          )}
        </div>
      ) : null}
    </>
  );
}

// 두 번 눌러 같은 보고가 두 개 생기지 않도록 보내는 동안 막는다
function QuickSubmit() {
  const { pending } = useFormStatus();
  return <button type="submit" name="quick" value="1" disabled={pending} className={`${buttonClass} flex-1`}>{pending ? "제출 중…" : "제출"}</button>;
}
