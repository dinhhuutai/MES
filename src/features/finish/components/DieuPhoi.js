import { useEffect, useState } from 'react';
import Modal from '../../../components/common/Modal';
import Button from '../../../components/common/Button';
import Spinner from '../../../components/common/Spinner';
import NgayInput from '../../../components/common/NgayInput';
import { fmtDateTime } from '../../../utils/format';
import { ngayDMY } from '../utils/baoCaoTongFinish';

// ─────────────────────────────────────────────────────────────────────────────
// ĐIỀU PHỐI (Nguyên nhân / điểm vướng · Owner · Hạn xử lý) — DÙNG CHUNG chưa finish (Báo cáo tổng finish) và chưa DONE
//   (Giao hàng › Chưa DONE, 10/12/2026). BE cùng luật `modules/finish/baoCaoTongFinish.luuDieuPhoi` (khác `ten_bang` audit).
// ─────────────────────────────────────────────────────────────────────────────

// Lịch sử các lần nhập (mới → cũ). `tai(phanInId)` = hàm service trả `{ data: [...] }`.
export function LichSuDieuPhoiModal({ dong, onClose, tai }) {
  const [ds, setDs] = useState(null);
  useEffect(() => {
    if (!dong) return;
    setDs(null);
    tai(dong.phan_in_id).then((r) => setDs(r.data || [])).catch(() => setDs([]));
  }, [dong, tai]);
  // Ô "Bằng chứng / ghi chú" (11/12/2026, Báo cáo tổng DONE) — chỉ hiện cột khi có lần nhập.
  const coGhiChu = !!ds && ds.some((x) => x.ghi_chu);
  return (
    <Modal open={!!dong} onClose={onClose} size="lg" title={dong ? `Lịch sử điều phối — ${dong.ma_phan}` : ''}>
      {!ds ? <div className="flex justify-center py-8"><Spinner /></div> : ds.length === 0 ? (
        <div className="py-6 text-center text-sm text-ink-soft">Chưa có lần nhập nào</div>
      ) : (
        <table className="w-full text-sm">
          <thead><tr className="border-b border-line text-left text-xs text-ink-soft">
            <th className="px-2 py-1.5">Lúc</th><th className="px-2 py-1.5">Người</th><th className="px-2 py-1.5">Nguyên nhân / điểm vướng</th>
            <th className="px-2 py-1.5">Owner</th><th className="px-2 py-1.5">Hạn xử lý</th>
            {coGhiChu && <th className="px-2 py-1.5">Bằng chứng / ghi chú</th>}
          </tr></thead>
          <tbody>
            {ds.map((x, i) => (
              <tr key={`${x.tg}${i}`} className="border-b border-line/60 align-top">
                <td className="whitespace-nowrap px-2 py-1.5 tabular-nums">{fmtDateTime(x.tg)}</td>
                <td className="px-2 py-1.5">{x.nguoi || '—'}</td>
                <td className="px-2 py-1.5">{x.nguyen_nhan || '—'}</td>
                <td className="px-2 py-1.5">{x.owner || '—'}</td>
                <td className="whitespace-nowrap px-2 py-1.5">{ngayDMY(x.han_xu_ly) || '—'}</td>
                {coGhiChu && <td className="px-2 py-1.5">{x.ghi_chu || '—'}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Modal>
  );
}

// Hộp nhập điều phối 1 phần in (`dong.dieu_phoi` = giá trị hiện tại). `onLuu(dong, { nguyenNhan, owner, hanXuLy })` ném lỗi ⇒ giữ hộp.
export function NhapDieuPhoiModal({ dong, onClose, onLuu }) {
  const [f, setF] = useState({ nguyenNhan: '', owner: '', hanXuLy: '' });
  const [dangLuu, setDangLuu] = useState(false);
  useEffect(() => {
    if (!dong) return;
    const dp = dong.dieu_phoi;
    setF({ nguyenNhan: dp?.nguyen_nhan || '', owner: dp?.owner || '', hanXuLy: dp?.han_xu_ly || '' });
  }, [dong]);
  const luu = async () => {
    setDangLuu(true);
    try { await onLuu(dong, f); } catch (e) { /* bên gọi đã báo lỗi */ } finally { setDangLuu(false); }
  };
  const o = 'h-10 w-full rounded-input border border-line bg-surface px-3 text-sm outline-none focus:border-primary';
  return (
    <Modal open={!!dong} onClose={() => (dangLuu ? null : onClose())} size="md"
      title={dong ? `Điều phối — ${dong.ma_phan}` : ''}
      footer={(
        <>
          <Button chiXemOk variant="ghost" onClick={onClose} disabled={dangLuu}>Hủy</Button>
          <Button onClick={luu} loading={dangLuu}>Lưu</Button>
        </>
      )}>
      {dong && (
        <div className="space-y-3 text-sm">
          <div className="text-ink-soft">{[dong.ten_khach_hang, dong.ma_don_hang, dong.ma_hang].filter(Boolean).join(' · ')}</div>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-ink-soft">Nguyên nhân / điểm vướng</span>
            <textarea rows={3} value={f.nguyenNhan} maxLength={1000} onChange={(e) => setF({ ...f, nguyenNhan: e.target.value })}
              className="w-full rounded-input border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-primary" />
          </label>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-ink-soft">Owner</span>
              <input value={f.owner} maxLength={200} onChange={(e) => setF({ ...f, owner: e.target.value })} className={o} />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-ink-soft">Hạn xử lý</span>
              <NgayInput value={f.hanXuLy} onChange={(v) => setF({ ...f, hanXuLy: v || '' })} />
            </label>
          </div>
        </div>
      )}
    </Modal>
  );
}
