import { useEffect, useMemo, useRef, useState } from 'react';
import Modal from '../../../components/common/Modal';
import Button from '../../../components/common/Button';
import Icon from '../../../components/common/Icon';
import { fmtNum } from '../../../utils/format';
import { kyNhanDoneDelivery, traCuuKyNhanDone } from '../../../services/deliveryService';

// ─────────────────────────────────────────────────────────────────────────────
// KHÁCH KÝ NHẬN cho DONE DELIVERY (10/12/2026, người dùng chốt — quy định "Có xác nhận nhận hàng đầy đủ của khách hàng"):
//   tích THEO PHẦN IN, tích NHIỀU 1 lần; tra theo PHIẾU GIAO / ĐƠN HÀNG / MÃ HÀNG / CODE PHẦN ⇒ hệ thống tự ra các phần in.
//   BE `doneDelivery.kyNhanNhieu` chấm lại từng phần in (không đủ điều kiện ⇒ bỏ qua kèm lý do).
// ─────────────────────────────────────────────────────────────────────────────

const moTa = (r) => [r.ten_khach_hang, r.ma_don_hang, r.ma_hang].filter(Boolean).join(' · ');

// Câu báo kết quả ký nhận (dùng chung 2 hộp).
export const chuKetQuaKy = (kq) => {
  const ok = kq?.ok?.length || 0;
  const bq = kq?.bo_qua || [];
  return `Đã tích ký nhận ${ok} phần in${bq.length ? ` · bỏ qua ${bq.length} (${bq.slice(0, 3).map((x) => `${x.ma_phan || ''}: ${x.ly_do}`).join('; ')}${bq.length > 3 ? '…' : ''})` : ''}`;
};

// Xác nhận ký nhận cho các dòng đã chọn (`ds` = dòng Chưa DONE). Ghi chú không bắt buộc.
export function KyNhanModal({ ds, onClose, onXong, show }) {
  const [ghiChu, setGhiChu] = useState('');
  const [dangLuu, setDangLuu] = useState(false);
  useEffect(() => { if (ds) setGhiChu(''); }, [ds]);
  const luu = async () => {
    setDangLuu(true);
    try {
      const r = await kyNhanDoneDelivery(ds.map((x) => x.phan_in_id), ghiChu.trim());
      show(chuKetQuaKy(r.data), r.data?.bo_qua?.length ? 'warning' : 'success');
      onXong();
    } catch (e) { show(e.message || 'Tích ký nhận thất bại', 'error'); } finally { setDangLuu(false); }
  };
  return (
    <Modal open={!!ds} onClose={() => (dangLuu ? null : onClose())} size="md"
      title={ds ? `Khách đã ký nhận — ${ds.length} phần in` : ''}
      footer={(
        <>
          <Button chiXemOk variant="ghost" onClick={onClose} disabled={dangLuu}>Hủy</Button>
          <Button onClick={luu} loading={dangLuu}>Xác nhận đã ký nhận</Button>
        </>
      )}>
      {ds && (
        <div className="space-y-3 text-sm">
          <p className="text-ink-soft">Xác nhận <b className="text-ink">các phiếu giao đã giao</b> của những phần in dưới đây đã có <b className="text-ink">đủ chữ ký nhận của khách hàng</b>. Phiếu giao mới phát sinh sau lần tích này sẽ phải tích lại.</p>
          <div className="max-h-56 overflow-auto rounded-control border border-line">
            {ds.map((r) => (
              <div key={r.phan_in_id} className="border-b border-line/60 px-3 py-1.5 last:border-0">
                <div className="font-medium text-ink">{r.ma_phan}</div>
                <div className="text-xs text-ink-soft">{moTa(r)} · phiếu {r.ma_phieu || '—'}</div>
              </div>
            ))}
          </div>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-ink-soft">Ghi chú (không bắt buộc)</span>
            <input value={ghiChu} onChange={(e) => setGhiChu(e.target.value)} maxLength={500} placeholder="vd: đã nhận lại phiếu có ký ngày…"
              className="h-10 w-full rounded-input border border-line bg-surface px-3 text-sm outline-none focus:border-primary" />
          </label>
        </div>
      )}
    </Modal>
  );
}

// Tra mã (phiếu giao / đơn hàng / mã hàng / code phần) ⇒ cộng dồn các phần in vào bảng, tích sẵn dòng ký nhận được ⇒ ký 1 lần.
export function KyNhanTheoMaModal({ open, onClose, onXong, show }) {
  const [ma, setMa] = useState('');
  const [dangTra, setDangTra] = useState(false);
  const [baoTra, setBaoTra] = useState('');
  const [ds, setDs] = useState([]); // dòng phần in (gộp theo phan_in_id)
  const [chon, setChon] = useState(() => new Set());
  const [ghiChu, setGhiChu] = useState('');
  const [dangLuu, setDangLuu] = useState(false);
  const oMa = useRef(null);
  useEffect(() => {
    if (!open) return;
    setMa(''); setBaoTra(''); setDs([]); setChon(new Set()); setGhiChu('');
    setTimeout(() => oMa.current?.focus(), 120);
  }, [open]);

  const tra = async () => {
    const m = ma.trim();
    if (!m || dangTra) return;
    setDangTra(true);
    try {
      const r = (await traCuuKyNhanDone(m)).data;
      if (!r?.items?.length) { setBaoTra(`Không tìm thấy phần in nào theo mã ${m}`); return; }
      const moi = r.items.filter((x) => !ds.some((y) => y.phan_in_id === x.phan_in_id));
      const kyDuoc = r.items.filter((x) => x.duoc_ky_nhan);
      setDs((cu) => [...cu, ...moi]);
      setChon((c) => { const n = new Set(c); kyDuoc.forEach((x) => n.add(x.phan_in_id)); return n; });
      setBaoTra(`${r.ten_loai} ${r.ma}: ${r.items.length} phần in · ${kyDuoc.length} ký nhận được`);
      setMa('');
    } catch (e) { setBaoTra(e.message || 'Tra mã thất bại'); } finally {
      setDangTra(false);
      setTimeout(() => oMa.current?.focus(), 50);
    }
  };
  const doi = (id) => setChon((c) => { const n = new Set(c); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const kyDuoc = useMemo(() => ds.filter((r) => r.duoc_ky_nhan), [ds]);
  const soChon = kyDuoc.filter((r) => chon.has(r.phan_in_id)).length;

  const luu = async () => {
    const ids = kyDuoc.filter((r) => chon.has(r.phan_in_id)).map((r) => r.phan_in_id);
    if (!ids.length) return;
    setDangLuu(true);
    try {
      const r = await kyNhanDoneDelivery(ids, ghiChu.trim());
      show(chuKetQuaKy(r.data), r.data?.bo_qua?.length ? 'warning' : 'success');
      onXong();
    } catch (e) { show(e.message || 'Tích ký nhận thất bại', 'error'); } finally { setDangLuu(false); }
  };

  const trangThai = (r) => {
    if (r.done) return <span className="text-success">Đã DONE</span>;
    if (r.duoc_ky_nhan) return <span className="text-primary">Ký nhận được</span>;
    if (r.dk?.KY_NHAN) return <span className="text-success">Đã ký nhận</span>;
    return <span className="text-ink-soft">{r.ghi_chu_done || 'Chưa đủ điều kiện'}</span>;
  };
  return (
    <Modal open={open} onClose={() => (dangLuu ? null : onClose())} size="xl" title="Khách ký nhận — tra theo mã"
      footer={(
        <>
          <span className="mr-auto text-sm text-ink-soft">{ds.length ? `${ds.length} phần in · chọn ${soChon}` : ''}</span>
          <Button chiXemOk variant="ghost" onClick={onClose} disabled={dangLuu}>Đóng</Button>
          <Button onClick={luu} loading={dangLuu} disabled={!soChon}>Xác nhận đã ký nhận ({soChon})</Button>
        </>
      )}>
      <div className="space-y-3 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[16rem] flex-1">
            <Icon name="search" size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft" />
            <input ref={oMa} value={ma} onChange={(e) => setMa(e.target.value)} disabled={dangTra}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); tra(); } }}
              placeholder="Quét / gõ mã phiếu giao, đơn hàng, mã hàng hoặc code phần rồi Enter…"
              className="h-10 w-full rounded-input border border-line bg-surface pl-9 pr-3 text-sm outline-none focus:border-primary" />
          </div>
          <Button variant="secondary" onClick={tra} loading={dangTra} disabled={!ma.trim()}>Tra</Button>
        </div>
        {baoTra && <div className="text-xs text-ink-soft">{baoTra}</div>}
        <div className="max-h-[50vh] overflow-auto rounded-control border border-line">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-surface-muted text-left text-xs text-ink-soft">
              <tr>
                <th className="w-8 px-2 py-2">
                  <input type="checkbox" aria-label="Chọn tất cả" disabled={!kyDuoc.length}
                    checked={!!kyDuoc.length && soChon === kyDuoc.length}
                    onChange={(e) => setChon(e.target.checked ? new Set(kyDuoc.map((r) => r.phan_in_id)) : new Set())} />
                </th>
                <th className="px-2 py-2">Code phần</th>
                <th className="px-2 py-2">Cty · đơn · mã hàng</th>
                <th className="px-2 py-2 text-right">SLĐH</th>
                <th className="px-2 py-2 text-right">SL giao</th>
                <th className="px-2 py-2">Phiếu giao</th>
                <th className="px-2 py-2">Trạng thái</th>
              </tr>
            </thead>
            <tbody>
              {!ds.length ? (
                <tr><td colSpan={7} className="px-3 py-8 text-center text-ink-soft">Tra mã để thêm phần in (tra được nhiều mã liên tiếp)</td></tr>
              ) : ds.map((r) => (
                <tr key={r.phan_in_id} className="border-t border-line/60 align-top">
                  <td className="px-2 py-1.5">
                    <input type="checkbox" disabled={!r.duoc_ky_nhan} checked={r.duoc_ky_nhan && chon.has(r.phan_in_id)}
                      onChange={() => doi(r.phan_in_id)} aria-label={`Chọn ${r.ma_phan}`} />
                  </td>
                  <td className="px-2 py-1.5 font-medium text-ink">{r.ma_phan}</td>
                  <td className="px-2 py-1.5 text-xs text-ink-soft">{moTa(r) || '—'}</td>
                  <td className="px-2 py-1.5 text-right tabular-nums">{fmtNum(r.so_luong_don_hang)}</td>
                  <td className="px-2 py-1.5 text-right tabular-nums">{fmtNum(r.sl_giao)}</td>
                  <td className="px-2 py-1.5 text-xs">{r.ma_phieu || '—'}</td>
                  <td className="max-w-[18rem] px-2 py-1.5 text-xs">{trangThai(r)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-ink-soft">Ghi chú (không bắt buộc)</span>
          <input value={ghiChu} onChange={(e) => setGhiChu(e.target.value)} maxLength={500}
            className="h-10 w-full rounded-input border border-line bg-surface px-3 text-sm outline-none focus:border-primary" />
        </label>
      </div>
    </Modal>
  );
}
