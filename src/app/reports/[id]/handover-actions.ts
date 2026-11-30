"use server";
import { refresh } from "next/cache";
import { z } from "zod";
import { requireActive } from "@/lib/auth";

// '다음 교역자 숙지' 표시. 권한(부산 캠퍼스 담당 교역자, 제출된 부산 보고)은 DB 함수가 다시 확인한다.
export async function markHandover(reportId: string, section: string, label: string, excerpt: string, on: boolean) {
  const { supabase } = await requireActive();
  const parsed = z.object({ reportId: z.uuid(), section: z.string().max(40), label: z.string().trim().min(1).max(100), excerpt: z.string().trim().min(1).max(4000) }).safeParse({ reportId, section, label, excerpt });
  if (!parsed.success) return { ok: false as const };
  const { error } = await supabase.rpc("busan_handover_mark", { p_report: parsed.data.reportId, p_section: parsed.data.section, p_label: parsed.data.label, p_excerpt: parsed.data.excerpt, p_on: on });
  if (error) return { ok: false as const };
  refresh();
  return { ok: true as const };
}

export async function setHandoverDone(itemId: string, done: boolean) {
  const { supabase } = await requireActive();
  if (!z.uuid().safeParse(itemId).success) return { ok: false as const };
  const { error } = await supabase.rpc("busan_handover_set_done", { p_item: itemId, p_done: done });
  if (error) return { ok: false as const };
  refresh();
  return { ok: true as const };
}
