// Ô "CHỜ BỔ SUNG" trong cột Chuyển finish của Danh sách chưa finish (26/12/2026): báo phần in đã có người tiếp nhận, đang chờ hàng bổ sung.
//   Chưa đánh dấu ⇒ nút "Chờ bổ sung"; đã đánh dấu ⇒ nhãn (người · giờ ở title) + ghi chú bấm vào sửa ngay tại ô. Luật BE `finishPhanIn.datChoBoSung`.
// `onDoi(ids, cho, ghiChu?)` trả Promise<boolean> (true = đã lưu); `suaDuoc` = có quyền PROD_RUN / OQC.
import { useState } from 'react';
import Button from '../../../components/common/Button';
import Icon from '../../../components/common/Icon';
import useChiXem from '../../../hooks/useChiXem';
import { fmtDateTime } from '../../../utils/format';

export default function OChoBoSung({ r, suaDuoc, dangLuu, onDoi }) {
  const chiXem = useChiXem();
  const [nhap, setNhap] = useState(null); // null = không sửa ghi chú
  const cho = r.cho_bo_sung;
  const duoc = suaDuoc && !chiXem;
  if (!cho) {
    if (!suaDuoc) return r.duoc_chuyen ? null : <span className="text-xs text-ink-soft">—</span>;
    return (
      <div className="mt-1 first:mt-0">
        <Button variant="secondary" className="!px-2.5 !py-1 !text-xs" disabled={dangLuu}
          onClick={(e) => { e.stopPropagation(); onDoi([r.phan_in_id], true); }}>
          Chờ bổ sung
        </Button>
      </div>
    );
  }
  const luu = async () => {
    const moi = nhap.trim();
    if (moi === (cho.ghi_chu || '') || await onDoi([r.phan_in_id], true, moi)) setNhap(null);
  };
  return (
    <div className="mt-1 w-44 cursor-default whitespace-normal first:mt-0" onClick={(e) => e.stopPropagation()}>
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:ring-amber-900"
        title={`Chờ bổ sung${cho.nguoi ? ` — ${cho.nguoi}` : ''}${cho.tg ? ` · ${fmtDateTime(cho.tg)}` : ''}`}>
        Chờ bổ sung
        {duoc && (
          <button type="button" aria-label={`Bỏ chờ bổ sung ${r.ma_phan}`} title="Bỏ chờ bổ sung" disabled={dangLuu}
            className="hover:text-danger disabled:opacity-50" onClick={() => onDoi([r.phan_in_id], false)}>
            <Icon name="x" size={12} />
          </button>
        )}
      </span>
      {nhap !== null ? (
        <div className="mt-1">
          <textarea autoFocus rows={2} maxLength={300} value={nhap} onChange={(e) => setNhap(e.target.value)} placeholder="Ghi chú chờ bổ sung..."
            onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setNhap(null); } if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); luu(); } }}
            className="w-full rounded-input border border-line bg-surface px-2 py-1 text-base outline-none focus:border-primary md:text-xs" />
          <div className="flex gap-3 text-xs font-semibold">
            <button type="button" className="text-primary disabled:opacity-50" disabled={dangLuu} onClick={luu}>Lưu</button>
            <button type="button" className="text-ink-soft" onClick={() => setNhap(null)}>Thôi</button>
          </div>
        </div>
      ) : duoc ? (
        <button type="button" title="Bấm để sửa ghi chú" onClick={() => setNhap(cho.ghi_chu || '')}
          className={`mt-0.5 block w-full break-words text-left text-xs leading-tight hover:text-primary ${cho.ghi_chu ? 'text-ink' : 'text-ink-soft underline decoration-dotted'}`}>
          {cho.ghi_chu || 'Thêm ghi chú'}
        </button>
      ) : cho.ghi_chu ? <div className="mt-0.5 break-words text-xs leading-tight text-ink">{cho.ghi_chu}</div> : null}
    </div>
  );
}
