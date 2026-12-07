import {canManage,isClergy,type Profile} from "./auth";
import type {ReportClient} from "./groups";

// PD 체크리스트는 교역자·관리자, 'PD 체크리스트 작성'으로 지정된 분(DB48), PD 파트 소속만 본다(사용자 결정 2026-11-07).
// 메뉴·화면만 가린다. 큐시트는 모두가 보고, 큐시트와 같이 쓰는 담당자 칸은 큐시트에서 보인다.
export async function canSeePdChecklist(supabase: ReportClient, profile: Profile) {
  if (isClergy(profile) || canManage(profile)) return true;
  // 'PD' 파트 소속(직책 상관없이)도 본다(사용자 결정 2026-12-07). 고치기는 여전히 작성자 지정(can_write_worship_doc)을 따른다.
  const [{data}, {data: mine}, {data: pdGroups}] = await Promise.all([
    supabase.from("worship_doc_roles").select("role").eq("user_id", profile.id).eq("role", "pd").limit(1),
    supabase.from("memberships").select("group_id").eq("user_id", profile.id),
    supabase.from("groups").select("id").eq("name", "PD"),
  ]);
  if (data?.length) return true;
  const pdIds = new Set((pdGroups ?? []).map(g => g.id as string));
  return (mine ?? []).some(m => pdIds.has(m.group_id as string));
}
