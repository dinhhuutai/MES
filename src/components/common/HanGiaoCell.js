import { fmtDate } from '../../utils/format';

// `gon` (31/12/2026): phần "trễ / hôm nay / mai" xuống dòng dưới ⇒ cột hẹp (READY Kỹ thuật).
// Ô "Hạn giao": hiện ngày; tô ĐỎ nếu đã quá hạn, VÀNG nếu hôm nay/ngày mai. value = ngày (chuỗi/Date).
export default function HanGiaoCell({ value, gon = false }) {
  if (!value) return <span className="text-ink-soft">—</span>;
  const han = new Date(value); han.setHours(0, 0, 0, 0);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const diff = Math.round((han - today) / 86400000);
  const cls = diff < 0 ? 'text-danger font-semibold'
    : diff <= 1 ? 'text-amber-600 font-medium'
      : 'text-ink';
  const note = diff < 0 ? ` (trễ ${-diff}n)` : diff === 0 ? ' (hôm nay)' : diff === 1 ? ' (mai)' : '';
  if (gon && note) {
    return (
      <span className={`inline-block whitespace-nowrap tabular-nums ${cls}`}>
        {fmtDate(value)}<span className="block text-[10px] font-medium">{note.replace(/[()]/g, '').trim()}</span>
      </span>
    );
  }
  return <span className={`whitespace-nowrap tabular-nums ${cls}`}>{fmtDate(value)}{note}</span>;
}
