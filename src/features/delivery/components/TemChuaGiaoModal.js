import { BANG_MODAL } from '../../../utils/bangTrang';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Modal from '../../../components/common/Modal';
import Button from '../../../components/common/Button';
import Icon from '../../../components/common/Icon';
import Spinner from '../../../components/common/Spinner';
import DateRangePicker from '../../../components/common/DateRangePicker';
import { listTemChuaGiao } from '../../../services/deliveryService';
import { fmtNum, fmtDateTime } from '../../../utils/format';
import { chuanTim } from '../../../utils/timKiem';
import { tachDongTheoNguon } from '../utils/dongTemGiao';
import exportBaoCaoGiaoHang, {
  dongBaoCaoGiaoHang, tongBaoCaoGiaoHang, COT_BAO_CAO_GIAO_HANG,
} from '../utils/exportBaoCaoGiaoHang';

// ─────────────────────────────────────────────────────────────────────────────
// DANH SÁCH TEM CHƯA GIAO (16/12/2026, thay nút "Tồn từ KCS" ở màn Giao hàng) — tem GN ĐÃ TÍCH ở Giao mà chưa giao (đúng tập
//   *Danh sách tem giao*, BE `delivery.service.listTemChuaGiao`), 1 dòng / nguồn (KCS 15… · Sửa 17…, `tachDongTheoNguon`).
// Khuôn "BÁO CÁO GIAO HÀNG" 16 cột + dòng tổng (`utils/exportBaoCaoGiaoHang` — bảng và Excel dựng từ CÙNG hàm
//   `dongBaoCaoGiaoHang`): Soct = IDMES JQ0 đã gửi ERP lúc tích (chưa gửi ⇒ trống) · Ngay / Tuan / Thang / Thu = NGÀY TÍCH.
//   Lọc khoảng ngày = ngày tích (trống ⇒ mọi ngày).
// ─────────────────────────────────────────────────────────────────────────────

const ngayTich = (r) => r.tg_tich_giao;
const dmy = (d) => (d instanceof Date
  ? `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}` : '');
const SO = new Set(['Soluong', 'Giatri', 'Sochitiet', 'Soma', 'Tuan', 'Thang', 'Thu']);
const hienO = (k, v) => {
  if (v == null || v === '') return '';
  if (k === 'Ngay') return dmy(v);
  if (k === 'Giatri') return fmtNum(v);
  if (k === 'Soluong') return fmtNum(v);
  return String(v);
};

export default function TemChuaGiaoModal({ open, onClose, show }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [range, setRange] = useState({ from: '', to: '' });
  const [q, setQ] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listTemChuaGiao({ tichTu: range.from || undefined, tichDen: range.to || undefined });
      setRows(res.data || []);
    } catch (e) {
      if (show) show(e.message || 'Lỗi tải danh sách tem chưa giao', 'error');
    } finally {
      setLoading(false);
    }
  }, [show, range.from, range.to]);
  useEffect(() => { if (open) load(); }, [open, load]);

  // 1 dòng / nguồn + Soct = IDMES JQ0 của đúng nguồn đó.
  const dongNguon = useMemo(() => tachDongTheoNguon(rows).map((r) => ({
    ...r, soct: r.nguon === 'SUA' ? r.id_mes_jq0_sua : r.id_mes_jq0_kcs,
  })), [rows]);
  const view = useMemo(() => {
    const tu = chuanTim(q);
    if (!tu) return dongNguon;
    return dongNguon.filter((r) => chuanTim([r.ma_tem_display, r.ma_tem, r.ten_khach_hang, r.khach_list, r.ma_don_hang,
      r.don_list, r.ma_hang, r.phan_list, r.nguoi_tich_giao, r.soct].join(' ')).includes(tu));
  }, [dongNguon, q]);
  const dong = useMemo(() => dongBaoCaoGiaoHang(view, { ngayTheo: ngayTich }), [view]);
  const tong = useMemo(() => tongBaoCaoGiaoHang(dong), [dong]);

  const doExcel = async () => {
    try {
      await exportBaoCaoGiaoHang(view, {
        tuNgay: range.from || '', denNgay: range.to || '', ngayTheo: ngayTich,
        tieuDe: 'BÁO CÁO (TEM CHƯA GIAO)', nhanKhongNgay: 'Tất cả ngày tích',
      }, 'tem-chua-giao');
    } catch (e) { if (show) show(e.message || 'Xuất Excel thất bại', 'error'); }
  };

  return (
    <Modal open={open} onClose={onClose} size="full" lapDay
      title={`Danh sách tem chưa giao — đã tích, chưa giao (${view.length} dòng · ${fmtNum(tong.Soluong)} pcs)`}
      footer={<Button chiXemOk variant="ghost" onClick={onClose}>Đóng</Button>}>
      <div className="flex h-full min-h-0 flex-col">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <div className="relative min-w-[16rem] flex-1">
            <Icon name="search" size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft" />
            <input value={q} onChange={(e) => setQ(e.target.value)}
              placeholder="Tìm mã tem, khách, PO, mã hàng, người tích, Soct..."
              className="h-10 w-full rounded-input border border-line bg-surface pl-9 pr-3 text-base outline-none focus:border-primary md:text-sm" />
          </div>
          <div className="w-60"><DateRangePicker value={range} onChange={setRange} placeholder="Ngày tích (mọi ngày)" /></div>
          {(range.from || range.to) && (
            <Button chiXemOk variant="ghost" onClick={() => setRange({ from: '', to: '' })}>Mọi ngày</Button>
          )}
          <Button chiXemOk variant="ghost" icon="rotate-cw" onClick={load} loading={loading}>Tải lại</Button>
          <Button chiXemOk variant="secondary" icon="download" onClick={doExcel} disabled={!view.length}>Excel ({view.length})</Button>
        </div>
        <div className={`${BANG_MODAL} overflow-auto rounded-card border border-line`}>
          {loading && !rows.length ? (
            <div className="flex justify-center py-16"><Spinner size={28} /></div>
          ) : (
            <table className="w-full border-collapse text-xs">
              <thead className="sticky top-0 z-10 bg-surface-muted">
                <tr>
                  {COT_BAO_CAO_GIAO_HANG.map((c) => (
                    <th key={c.k} className="whitespace-nowrap border-b border-line px-2 py-2 text-center font-semibold text-ink">{c.k}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {dong.map((d, i) => (
                  <tr key={view[i]._key} className="border-b border-line/60 hover:bg-primary-wash/40"
                    title={`Tích lúc ${fmtDateTime(view[i].tg_tich_giao)}${view[i].nguon === 'SUA' ? ' · nguồn Sửa' : ''}`}>
                    {COT_BAO_CAO_GIAO_HANG.map((c) => (
                      <td key={c.k} className={`whitespace-nowrap px-2 py-1.5 ${SO.has(c.k) || c.k === 'Ngay' ? 'text-right tabular-nums' : ''}`}>
                        {hienO(c.k, d[c.k])}
                      </td>
                    ))}
                  </tr>
                ))}
                {!dong.length && (
                  <tr><td colSpan={COT_BAO_CAO_GIAO_HANG.length} className="py-10 text-center text-ink-soft">
                    {q ? 'Không có tem nào khớp ô tìm' : 'Không có tem nào đã tích mà chưa giao'}
                  </td></tr>
                )}
              </tbody>
              {dong.length > 0 && (
                <tfoot className="sticky bottom-0 bg-surface-muted font-bold">
                  <tr>
                    {COT_BAO_CAO_GIAO_HANG.map((c) => (
                      <td key={c.k} className="whitespace-nowrap border-t border-line px-2 py-2 text-right tabular-nums">
                        {c.k === 'Muc' ? <span className="float-left">Tổng</span> : null}
                        {Object.prototype.hasOwnProperty.call(tong, c.k) ? (tong[c.k] ? fmtNum(tong[c.k]) : '-') : ''}
                      </td>
                    ))}
                  </tr>
                </tfoot>
              )}
            </table>
          )}
        </div>
      </div>
    </Modal>
  );
}
