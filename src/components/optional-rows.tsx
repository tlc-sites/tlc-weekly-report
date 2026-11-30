import type { ReactNode } from "react";
import { LineIcon, type LineIconName } from "./line-icons";

// 보고서 쓰기 「더 적을 것 (선택)」: 선택 항목을 줄로 접어 두고, 누르면 그 자리에서 펼친다.
// 내용이 이미 있으면 펼친 채로 보여 준다(open).
export function OptionalGroup({ label = "더 적을 것 (선택)", children, className = "" }: { label?: string | null; children: ReactNode; className?: string }) {
  return (
    <section className={`opt-group ${className}`}>
      {label ? <h2 className="opt-label">{label}</h2> : null}
      <div className="opt-card">{children}</div>
    </section>
  );
}

export function OptionalRow({ icon, title, sub, count, open, children, id }: { icon: LineIconName; title: string; sub?: string; count?: string; open?: boolean; children: ReactNode; id?: string }) {
  return (
    <details className="opt-row" open={open || undefined} id={id}>
      <summary>
        <LineIcon name={icon} className="opt-icon" />
        <span className="min-w-0 flex-1">
          <span className="opt-title">{title}</span>
          {sub ? <span className="opt-sub">{sub}</span> : null}
        </span>
        {count ? <span className="opt-count">{count}</span> : null}
        <LineIcon name="chevron" size={18} className="opt-chevron" />
      </summary>
      <div className="opt-body">{children}</div>
    </details>
  );
}
