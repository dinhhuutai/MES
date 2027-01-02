// Nút trượt 2 chế độ (Theo đơn hàng / Theo hóa đơn).
export default function NutHaiCheDo({ ds, value, onChange }) {
  return (
    <div className="flex h-10 shrink-0 items-center gap-1 rounded-control border border-line bg-surface-muted p-1">
      {ds.map((c) => (
        <button key={c.v} type="button" onClick={() => onChange(c.v)} aria-pressed={value === c.v}
          className={`h-8 whitespace-nowrap rounded-[10px] px-3 text-xs font-medium transition-colors ${
            value === c.v ? 'bg-surface text-primary shadow-sm ring-1 ring-line' : 'text-ink-soft hover:text-ink'}`}>
          {c.label}
        </button>
      ))}
    </div>
  );
}
