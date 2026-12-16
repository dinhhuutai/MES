import { useEffect, useState } from 'react';
import Modal from './Modal';
import Button from './Button';
import NgayInput from './NgayInput';

// Hộp "Xuất Excel" chọn Từ ngày – Đến ngày (16/12/2026 — Báo cáo CLSP · Báo cáo sửa hàng): bấm Excel ⇒ hộp mở, điền sẵn
//   khoảng đang xem; đổi ngày rồi bấm Xuất ⇒ `onXuat(tu, den)` (ISO YYYY-MM-DD). Trang tự tải dữ liệu khoảng khác nếu cần.
export default function XuatExcelKhoangModal({ open, onClose, tu, den, dangXuat = false, onXuat, title = 'Xuất Excel', ghiChu = null }) {
  const [a, setA] = useState(tu || '');
  const [b, setB] = useState(den || '');
  useEffect(() => { if (open) { setA(tu || ''); setB(den || ''); } }, [open, tu, den]);
  const loi = !a || !b ? 'Chọn đủ Từ ngày và Đến ngày' : a > b ? 'Từ ngày phải trước hoặc bằng Đến ngày' : '';
  const xuat = (e) => { if (e) e.preventDefault(); if (!loi && !dangXuat) onXuat(a, b); };
  return (
    <Modal open={open} onClose={dangXuat ? () => {} : onClose} title={title} size="sm"
      footer={(
        <>
          <Button variant="secondary" onClick={onClose} disabled={dangXuat}>Đóng</Button>
          <Button icon="download" onClick={xuat} loading={dangXuat} disabled={!!loi}>Xuất</Button>
        </>
      )}>
      <form onSubmit={xuat} className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-xs text-ink-soft">Từ ngày
            <NgayInput value={a} max={b || undefined} onChange={(e) => setA(e.target.value || '')} aria-label="Từ ngày" className="mt-1" />
          </label>
          <label className="block text-xs text-ink-soft">Đến ngày
            <NgayInput value={b} min={a || undefined} onChange={(e) => setB(e.target.value || '')} aria-label="Đến ngày" className="mt-1" />
          </label>
        </div>
        {loi && <p className="text-xs text-red-600">{loi}</p>}
        {ghiChu && <p className="text-xs text-ink-soft">{ghiChu}</p>}
      </form>
    </Modal>
  );
}
