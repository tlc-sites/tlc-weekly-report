export type Seg = { key: string; label: string; value: number; color: string };

// 한 줄로 쌓은 막대(부분 → 전체). 칸 사이 2px 틈, 양 끝 둥글게. 숫자와 글자는 범례에 늘 함께 쓴다(색만으로 구분하지 않음).
export function StackBar({ segs, label }: { segs: Seg[]; label: string }) {
  const total = segs.reduce((n, s) => n + s.value, 0);
  return (
    <figure className="ov-figure">
      <div className="ov-stack" role="img" aria-label={`${label}: ${segs.map((s) => `${s.label} ${s.value}`).join(", ")}`}>
        {total ? segs.filter((s) => s.value).map((s) => <span key={s.key} className="ov-seg" style={{ flexGrow: s.value, background: s.color }} title={`${s.label} ${s.value}건 (${Math.round((s.value / total) * 100)}%)`} />) : <span className="ov-seg ov-empty" />}
      </div>
      <ul className="ov-legend">
        {segs.map((s) => <li key={s.key}><span className="ov-swatch" style={{ background: s.color }} aria-hidden />{s.label}<b>{s.value}</b>{total ? <span className="ov-pct">{Math.round((s.value / total) * 100)}%</span> : null}</li>)}
      </ul>
    </figure>
  );
}
