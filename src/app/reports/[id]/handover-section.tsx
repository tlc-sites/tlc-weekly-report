import { createClient } from "@/lib/supabase/server";
import { campusKeyedRows, handoverLines } from "@/lib/report-forms";
import { HandoverPicker } from "./handover";

// 부산 보고 열람 화면의 '다음 교역자 숙지'. 부산 캠퍼스 담당 교역자에게만 보인다(DB가 같은 조건으로 막는다).
export async function BusanHandover({ reportId, details, myId }: { reportId: string; details: Parameters<typeof campusKeyedRows>[0]; myId: string }) {
  const supabase = await createClient();
  const { data: allowed } = await supabase.rpc("is_campus_clergy");
  if (allowed !== true) return null;
  const { data } = await supabase
    .from("busan_handover_items")
    .select("section_key, excerpt, checked_by, done_at, checker:profiles!busan_handover_items_checked_by_fkey(real_name)")
    .eq("report_id", reportId)
    .returns<{ section_key: string; excerpt: string; checked_by: string; done_at: string | null; checker: { real_name: string | null } | null }[]>();
  const rows = campusKeyedRows(details).map(([key, label, text]) => ({ key, label, lines: handoverLines(text) })).filter((r) => r.lines.length);
  const marks = (data ?? []).map((m) => ({ section: m.section_key, excerpt: m.excerpt, mine: m.checked_by === myId, checkedBy: m.checker?.real_name ?? "", done: Boolean(m.done_at) }));
  return <HandoverPicker reportId={reportId} rows={rows} marks={marks} />;
}
