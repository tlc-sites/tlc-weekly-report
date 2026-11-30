import Link from "@/components/pending-link";
import { Card } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/week";
import { HandoverDoneButton } from "./busan-handover-done";

type Item = { id: string; report_id: string; meeting_date: string; report_author: string | null; section_label: string; excerpt: string; checked_by_name: string | null };

// 부산 캠퍼스 화면 위쪽: 지난 교역자들이 '다음 교역자 숙지'로 표시한 줄 중 아직 이어받지 않은 것
export async function BusanHandoverList() {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("busan_handover_list", { p_open_only: true });
  // 부산 캠퍼스 담당 교역자가 아니면(또는 DB 적용 전이면) 보이지 않는다
  if (error) return null;
  const items = (data ?? []) as Item[];
  return (
    <section aria-labelledby="busan-handover" className="mb-6">
      <h2 id="busan-handover" className="mb-2 text-xl font-semibold">이어받을 내용</h2>
      <Card>
        {items.length ? (
          <ul className="flex flex-col gap-3">
            {items.map((it) => (
              <li key={it.id} className="border-b border-border pb-3 last:border-0 last:pb-0">
                <p className="text-sm text-muted">
                  <Link href={`/reports/${it.report_id}`} className="text-accent underline">{formatDate(it.meeting_date)} · {it.report_author ?? ""}</Link> · {it.section_label}
                </p>
                <p className="my-1 whitespace-pre-wrap break-words text-[15px]">{it.excerpt}</p>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm text-muted">{it.checked_by_name} 표시</span>
                  <HandoverDoneButton itemId={it.id} />
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[15px] text-muted">아직 이어받을 내용이 없습니다. 부산 보고를 열어 줄마다 「다음 교역자 숙지」를 표시할 수 있습니다.</p>
        )}
      </Card>
    </section>
  );
}
