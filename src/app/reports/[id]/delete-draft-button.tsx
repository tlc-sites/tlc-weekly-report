"use client";

import { useState } from "react";
import { SubmitButton } from "@/components/submit-button";
import { deleteDraft } from "./actions";

// 작성 중인 내 보고 삭제: 제목줄 오른쪽 버튼 → 한 번 더 확인하고 지운다(되돌릴 수 없음).
export function DeleteDraftButton({ reportId }: { reportId: string }) {
  const [asking, setAsking] = useState(false);
  if (!asking) return <button type="button" onClick={() => setAsking(true)} className="draft-delete">삭제</button>;
  return (
    <form action={deleteDraft} className="draft-delete-ask" role="group" aria-label="작성 중 보고 삭제 확인">
      <input type="hidden" name="reportId" value={reportId} />
      <span>지울까요? 되돌릴 수 없습니다.</span>
      <SubmitButton className="draft-delete is-danger" pendingText="지우는 중…">지우기</SubmitButton>
      <button type="button" onClick={() => setAsking(false)} className="draft-delete">취소</button>
    </form>
  );
}
