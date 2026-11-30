"use client";

import { CheckMark } from "@/components/line-icons";
import { useActionState, useState } from "react";
import { SubmitButton } from "@/components/submit-button";
import { Field, textareaClass, secondaryButtonClass } from "@/components/ui";
import { setNoMeeting } from "./actions";
import { InfoTip } from "@/components/info-tip";
import { HELP } from "@/lib/help-text";

export function NoMeeting({ groupId, week, noMeeting, reason }: { groupId: string; week: string; noMeeting: boolean; reason: string | null }) {
  const [expanded, setExpanded] = useState(false);
  const [state, action] = useActionState(setNoMeeting, { error: "", saved: false });
  return <section className="rounded-xl border border-border bg-surface p-4">
    <InfoTip className="mb-3" title={<span className="text-sm font-semibold">이번 주 모임이 없었나요?</span>} guide={HELP.noMeeting.guide}>{HELP.noMeeting.body}</InfoTip>
    {noMeeting ? <>
      <p role="status" className="mb-2 font-medium text-accent"><CheckMark/> 이번 주 모임 및 사역 해당 사항 없음으로 등록했습니다.</p>
      <p className="mb-3 whitespace-pre-wrap text-sm">사유: {reason}</p>
      <form action={action}>
        <input type="hidden" name="groupId" value={groupId} /><input type="hidden" name="week" value={week} /><input type="hidden" name="on" value="false" />
        <SubmitButton className={secondaryButtonClass} pendingText="해제 중…">해당 사항 없음 해제</SubmitButton>
      </form>
    </> : <>
      <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)} className={`${secondaryButtonClass} w-full transition active:scale-[0.98] ${expanded ? "border-accent bg-accent/10 text-accent" : ""}`}>이번 주 모임 및 사역 해당 사항 없음 {expanded ? "▴" : "▾"}</button>
      {expanded ? <form action={action} className="mt-4 flex flex-col gap-3">
        <input type="hidden" name="groupId" value={groupId} /><input type="hidden" name="week" value={week} /><input type="hidden" name="on" value="true" />
        <Field label="해당 사항이 없는 사유"><textarea name="reason" required maxLength={1000} rows={5} defaultValue={state.reason} placeholder="예: 미배정, 휴무, 모임 취소" className={textareaClass} /></Field>
        <SubmitButton pendingText="등록 중…">사유 저장</SubmitButton>
        <button type="button" onClick={() => setExpanded(false)} className={secondaryButtonClass}>취소</button>
      </form> : null}
    </>}
    {state.error ? <p role="alert" className="mt-3 text-sm text-danger">{state.error}</p> : null}
  </section>;
}
