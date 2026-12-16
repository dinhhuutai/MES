import Badge from '../../../components/common/Badge';
import { fmtDateTime } from '../../../utils/format';

// Nhãn PHIM CŨ / PHIM MỚI (16/12/2026). Luật nằm ở BE `utils/phimCuMoi.js` — FE chỉ đọc 3 trường của dòng:
//   `phim_loai` CU | MOI | null · `phim_han` (14:00 hôm sau của giờ lên MES) · `phim_tre`.
//   Film xác nhận trong 1 giờ sau khi đợt lên MES ⇒ phim cũ; sau đó ⇒ phim mới (quá hạn ⇒ trễ).
//   Chưa xác nhận: trong giờ đầu chưa biết (không hiện); quá 1 giờ ⇒ "Phim mới" kèm hạn.
export const nhanPhim = (r) => {
  if (!r || !r.phim_loai) return '';
  if (r.phim_loai === 'CU') return 'Phim cũ';
  return r.phim_tre ? 'Phim mới (trễ)' : 'Phim mới';
};

export function PhimCuMoiBadge({ row: r }) {
  if (!r || !r.phim_loai) return null;
  const han = r.phim_han ? `hạn ${fmtDateTime(r.phim_han)}` : '';
  if (r.phim_loai === 'CU') {
    return <span title="Film xác nhận trong 1 giờ sau khi đợt lên MES"><Badge tone="info">Phim cũ</Badge></span>;
  }
  const tieuDe = r.film_done
    ? `Film xác nhận sau 1 giờ kể từ khi đợt lên MES — ${han}${r.phim_tre ? ' (đã trễ)' : ''}`
    : `Quá 1 giờ chưa xác nhận Film ⇒ phim mới — ${han}`;
  return (
    <span title={tieuDe}>
      <Badge tone={r.phim_tre ? 'danger' : 'warning'}>{r.phim_tre ? 'Phim mới · trễ' : 'Phim mới'}</Badge>
    </span>
  );
}
