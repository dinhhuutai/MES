import { BANG_TRANG, BANG_MODAL } from '../../../utils/bangTrang';
import { useEffect, useState, useCallback, useMemo } from 'react';
import Modal from '../../../components/common/Modal';
import Button from '../../../components/common/Button';
import Toast from '../../../components/common/Toast';
import Icon from '../../../components/common/Icon';
import ChipTabs from '../../../components/common/ChipTabs';
import DateRangePicker from '../../../components/common/DateRangePicker';
import HuyLyDoModal from '../../../components/common/HuyLyDoModal';
import FieldFilters, { filterRows, FilterToggle } from '../../../components/common/FieldFilters';
import useToast from '../../../hooks/useToast';
import usePermissions from '../../../hooks/usePermissions';
import useSocketReload from '../../../hooks/useSocketReload';
import { fmtNum, fmtDateTime, ngayLocalISO } from '../../../utils/format';
import { khopNhieu } from '../../../utils/timKiem';
import { nhanChip } from '../../../utils/khuChuyen';
import exportCheckpointExcel, { moTaBoLoc } from '../../../utils/exportCheckpointExcel';
import {
  getDoneDelivery, xacNhanDoneDelivery, huyXacNhanDoneDelivery, huyKyNhanDoneDelivery, luuDieuPhoiDone, lichSuDieuPhoiDone,
} from '../../../services/deliveryService';
import { FILTER_FIELDS, oTimCols, khopChip, demChipFinish, fmtDMY, FINISH_TABS } from '../../quality/utils/danhSachFinish';
import { LoaiFinishBadge } from '../../quality/components/DieuKienFinish';
import NutCoChe from '../../quality/components/CoCheFinishDone';
import { LichSuDieuPhoiModal, NhapDieuPhoiModal } from '../../finish/components/DieuPhoi';
import { KyNhanModal, KyNhanTheoMaModal } from './KyNhanDone';

// ─────────────────────────────────────────────────────────────────────────────
// DONE DELIVERY — 1 dòng / PHẦN IN (luật BE `modules/delivery/doneDelivery.js`). 10/12/2026 theo quy định công ty:
//   DONE khi phần in ĐÃ FINISH + mọi SL đạt đã có PHIẾU GIAO (đã giao) + KHÁCH ĐÃ KÝ NHẬN đủ phiếu giao + (SL giao ≥ SLĐH hoặc
//   TP Bán hàng xác nhận giao thiếu). Chưa done (Giao hàng) = đã finish + giao hết mà còn thiếu ký nhận / TP BH xác nhận ⇒
//   nút **Ký nhận** (quyền DONE_KY_NHAN — tích nhiều, tra theo phiếu giao / đơn / mã hàng / code phần) · **Xác nhận DONE**
//   (DONE_XAC_NHAN_THIEU, ghi chú bắt buộc) · **điều phối** Nguyên nhân · Owner · Hạn xử lý (DONE_DIEU_PHOI). Admin hủy được
//   xác nhận TP BH ở chế độ Đã done.
// Bộ lọc (ô tìm + panel + chip loại chuyền) dùng chung Danh sách finish.
// ─────────────────────────────────────────────────────────────────────────────

const DK_DONE = [
  { ma: 'FINISH', gon: 'Finish', ten: 'Phần in đã finish' },
  { ma: 'HET_GIAO', gon: 'Hết phiếu', ten: 'Mọi SL đạt đã có phiếu giao' },
  { ma: 'KY_NHAN', gon: 'Ký nhận', ten: 'Khách đã ký nhận đủ phiếu giao' },
  { ma: 'SL_GIAO', gon: 'SL ≥ SLĐH', ten: 'SL giao ≥ SLĐH (hoặc TP Bán hàng xác nhận giao thiếu)' },
];

function DieuKienDone({ r }) {
  const dk = r.dk || {};
  return (
    <div className="flex flex-wrap gap-1">
      {DK_DONE.map((d) => {
        // Giao thiếu mà TP Bán hàng đã xác nhận ⇒ điều kiện SL coi như đạt.
        const tpBh = d.ma === 'SL_GIAO' && !dk.SL_GIAO && !!r.xac_nhan_done;
        const dat = !!dk[d.ma] || tpBh;
        return (
          <span key={d.ma} title={`${d.ten}: ${dat ? 'đạt' : 'chưa đạt'}`}
            className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ring-1 ${dat
              ? 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:ring-emerald-900'
              : 'bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:ring-rose-900'}`}>
            {dat ? '✓' : '✗'} {tpBh ? 'TP BH duyệt' : d.gon}
          </span>
        );
      })}
    </div>
  );
}

function LoaiDoneBadge({ r }) {
  if (r.loai_done === 'XAC_NHAN') {
    const x = r.xac_nhan_done || {};
    return (
      <span title={`Xác nhận DONE${x.nguoi ? ` — ${x.nguoi}` : ''}${x.tg ? ` · ${fmtDateTime(x.tg)}` : ''}${x.ghi_chu ? `\nGhi chú: ${x.ghi_chu}` : ''}`}
        className="inline-flex cursor-help items-center rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:ring-amber-900">
        TP BH xác nhận
      </span>
    );
  }
  return (
    <span title="Đã finish + giao hết SL đạt + khách ký nhận + SL giao ≥ SLĐH — ngày done = ngày điều kiện đạt sau cùng"
      className="inline-flex cursor-help items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:ring-emerald-900">
      Tự động
    </span>
  );
}

// Ô chữ dài xuống dòng, không cắt.
function OChu({ v, rong = '12rem' }) {
  const s = v == null || v === '' ? '—' : String(v);
  return <div className={`whitespace-normal break-words ${s.length > 24 ? 'text-xs leading-tight' : ''}`} style={{ maxWidth: rong }}>{s}</div>;
}
function SoAm({ v }) {
  if (v == null) return <span className="text-ink-soft">—</span>;
  return <span className={Number(v) < 0 ? 'font-semibold text-danger' : ''}>{fmtNum(v)}</span>;
}

// Ô thao tác 1 dòng Chưa DONE: trạng thái ký nhận (+ Hủy) · nút Ký nhận · nút TP BH "Xác nhận DONE" (giao thiếu).
function NutChuaDone({ r, coKy, coXacNhan, onKy, onHuyKy, onXacNhan }) {
  const kn = r.ky_nhan;
  const nut = '!px-2.5 !py-1 !text-xs';
  return (
    <div className="flex min-w-[8.5rem] flex-col items-start gap-1">
      {kn && (
        <span className="inline-flex items-center gap-1.5 text-[11px]">
          <span title={`${kn.nguoi || ''} ${kn.tg ? fmtDateTime(kn.tg) : ''}${kn.ghi_chu ? `\nGhi chú: ${kn.ghi_chu}` : ''}`}
            className={`cursor-help rounded-full px-2 py-0.5 font-semibold ring-1 ${r.dk?.KY_NHAN
              ? 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:ring-emerald-900'
              : 'bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:ring-amber-900'}`}>
            {r.dk?.KY_NHAN ? '✓ Đã ký nhận' : 'Có phiếu mới — ký lại'}
          </span>
          {coKy && <button type="button" onClick={onHuyKy} className="font-semibold text-danger hover:underline">Hủy</button>}
        </span>
      )}
      {r.duoc_ky_nhan && coKy && <Button variant="secondary" className={nut} onClick={onKy}>Ký nhận</Button>}
      {r.xac_nhan_done && (
        <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-300"
          title={`${r.xac_nhan_done.nguoi || ''}${r.xac_nhan_done.ghi_chu ? `: ${r.xac_nhan_done.ghi_chu}` : ''}`}>✓ TP BH xác nhận</span>
      )}
      {r.duoc_xac_nhan && coXacNhan && <Button className={nut} onClick={onXacNhan}>Xác nhận DONE</Button>}
      {!kn && !(r.duoc_ky_nhan && coKy) && !r.xac_nhan_done && !(r.duoc_xac_nhan && coXacNhan) && <span className="text-xs text-ink-soft">—</span>}
    </div>
  );
}

// `chiCheDo` 'DONE' | 'CHUA' (mig 140) = KHÓA 1 chế độ, ẩn toggle: Giao hàng chỉ còn Chưa done (Xác nhận DONE), module DONE
//   chỉ có Đã done. `trang` = vẽ thẳng trong trang (module DONE) thay vì modal.
export default function DoneDeliveryModal({ open, onClose, chiCheDo, trang = false }) {
  const { toast, show } = useToast();
  const { can } = usePermissions();
  const coQuyenXacNhan = can('DONE_XAC_NHAN_THIEU'); // TP Bán hàng (mig 141)
  const coQuyenKy = can('DONE_KY_NHAN');
  const coQuyenDieuPhoi = can('DONE_DIEU_PHOI');
  const laAdmin = can('DONE_DELIVERY_HUY'); // mã giả — chỉ quyền '*' qua được (khớp route BE)
  const [cheDoChon, setCheDo] = useState('DONE'); // DONE | CHUA
  const cheDo = chiCheDo || cheDoChon;
  const chua = cheDo === 'CHUA';
  const [range, setRange] = useState(() => { const t = ngayLocalISO(new Date()); return { from: t, to: t }; });
  const doiNgay = (v) => {
    if (v?.from) setRange(v);
    else { const t = ngayLocalISO(new Date()); setRange({ from: t, to: t }); }
  };
  const tuNgay = range.from;
  const denNgay = range.to || range.from;
  const [heThong, setHeThong] = useState(false);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [chip, setChip] = useState('');
  const [q, setQ] = useState('');
  const [filters, setFilters] = useState({});
  const [moLoc, setMoLoc] = useState(false);
  const [dongXacNhan, setDongXacNhan] = useState(null);
  const [dongHuy, setDongHuy] = useState(null);
  const [chon, setChon] = useState(() => new Set()); // phan_in_id đang tích để ký nhận
  const [dsKy, setDsKy] = useState(null);             // dòng đưa vào hộp xác nhận ký nhận
  const [moTraMa, setMoTraMa] = useState(false);
  const [dongHuyKy, setDongHuyKy] = useState(null);
  const [dongDieuPhoi, setDongDieuPhoi] = useState(null);
  const [dongLichSu, setDongLichSu] = useState(null);

  const load = useCallback(async (ngam = false) => {
    if (!open) return;
    if (!ngam) setLoading(true);
    try {
      const r = await getDoneDelivery(tuNgay, denNgay, cheDo, heThong);
      setData(r.data || null);
    } catch (e) {
      if (!ngam) { show(e.message || 'Lỗi tải danh sách DONE DELIVERY', 'error'); setData(null); }
    } finally {
      if (!ngam) setLoading(false);
    }
  }, [open, tuNgay, denNgay, cheDo, heThong, show]);

  useEffect(() => { load(); }, [load]);
  // Phiếu giao / tích giao / finish / OQC đổi ⇒ điều kiện đổi.
  useSocketReload(['delivery:updated', 'quality:updated', 'production:updated'], () => load(true), 800);

  const items = useMemo(() => data?.items || [], [data]);
  const truocChip = useMemo(() => filterRows(items, filters, FILTER_FIELDS).filter((r) => khopNhieu(oTimCols(r), q)),
    [items, filters, q]);
  const viewItems = useMemo(() => truocChip.filter((r) => khopChip(r, chip)), [truocChip, chip]);
  const counts = useMemo(() => demChipFinish(truocChip), [truocChip]);
  const kyDuoc = useMemo(() => viewItems.filter((r) => r.duoc_ky_nhan), [viewItems]);
  const dsChon = useMemo(() => kyDuoc.filter((r) => chon.has(r.phan_in_id)), [kyDuoc, chon]);
  const doiChon = (id) => setChon((c) => { const n = new Set(c); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const tong = useMemo(() => viewItems.reduce((s, r) => ({
    sldh: s.sldh + (Number(r.so_luong_don_hang) || 0), giao: s.giao + (Number(r.sl_giao) || 0),
  }), { sldh: 0, giao: 0 }), [viewItems]);

  const xacNhan = async (r, ghiChu) => {
    try {
      await xacNhanDoneDelivery(r.phan_in_id, ghiChu);
      show(`Đã xác nhận DONE ${r.ma_phan}`);
      setDongXacNhan(null);
      load(true);
    } catch (e) { show(e.message || 'Xác nhận DONE thất bại', 'error'); throw e; }
  };
  const sauKy = () => { setDsKy(null); setMoTraMa(false); setChon(new Set()); load(true); };
  const huyKy = async (r, lyDo) => {
    try {
      await huyKyNhanDoneDelivery(r.phan_in_id, lyDo);
      show(`Đã hủy ký nhận ${r.ma_phan}`);
      setDongHuyKy(null);
      load(true);
    } catch (e) { show(e.message || 'Hủy ký nhận thất bại', 'error'); throw e; }
  };
  const luuDp = async (r, f) => {
    try {
      await luuDieuPhoiDone(r.phan_in_id, f);
      show(`Đã lưu điều phối ${r.ma_phan}`);
      setDongDieuPhoi(null);
      load(true);
    } catch (e) { show(e.message || 'Lưu điều phối thất bại', 'error'); throw e; }
  };
  const huy = async (r, lyDo) => {
    try {
      await huyXacNhanDoneDelivery(r.phan_in_id, lyDo);
      show(`Đã hủy xác nhận DONE ${r.ma_phan}`);
      setDongHuy(null);
      load(true);
    } catch (e) { show(e.message || 'Hủy xác nhận thất bại', 'error'); throw e; }
  };

  const xuatExcel = () => exportCheckpointExcel({
    cols: [
      { header: chua ? 'Ngày giao (phiếu cuối)' : 'Ngày done', width: 13, value: (r) => fmtDMY(r.ngay) },
      ...(chua ? [] : [{ header: 'Kiểu done', width: 14, value: (r) => (r.loai_done === 'XAC_NHAN' ? 'TP BH xác nhận' : 'Tự động') }]),
      { header: 'Cty', width: 14, value: (r) => r.ten_khach_hang || '' },
      { header: 'Đơn hàng', width: 16, value: (r) => r.ma_don_hang || '' },
      { header: 'Mã hàng', width: 20, value: (r) => r.ma_hang || '' },
      { header: 'Code phần', width: 24, value: (r) => r.ma_phan || '' },
      { header: 'Màu vải', width: 16, value: (r) => r.mau_vai || '' },
      { header: 'Kích vải', width: 10, value: (r) => r.kich_vai || '' },
      { header: 'Kích phim', width: 10, value: (r) => r.kich_phim || '' },
      { header: 'Barcode', width: 14, value: (r) => r.barcode || '' },
      { header: 'Máy/bàn', width: 10, value: (r) => r.ma_chuyen || '' },
      { header: 'SLĐH', width: 10, num: true, value: (r) => Number(r.so_luong_don_hang) || 0 },
      { header: 'SL qua OQC', width: 11, num: true, value: (r) => Number(r.sl_qua_oqc) || 0 },
      { header: 'SL giao', width: 10, num: true, value: (r) => Number(r.sl_giao) || 0 },
      { header: 'Chênh lệch giao/SLĐH', width: 12, num: true, value: (r) => Number(r.chenh_lech_giao) || 0 },
      { header: 'Phiếu giao', width: 24, value: (r) => r.ma_phieu || '' },
      { header: 'Hạn giao', width: 12, value: (r) => fmtDMY(r.han_giao_hang) },
      { header: 'Ký nhận', width: 22, value: (r) => (r.ky_nhan ? `${r.dk?.KY_NHAN ? 'Đã ký' : 'Thiếu phiếu mới'}${r.ky_nhan.nguoi ? ` — ${r.ky_nhan.nguoi}` : ''} ${fmtDMY(r.ky_nhan.ngay)}` : 'Chưa ký') },
      ...(chua ? [
        { header: 'Nguyên nhân / điểm vướng', width: 30, value: (r) => r.dieu_phoi?.nguyen_nhan || '' },
        { header: 'Owner', width: 14, value: (r) => r.dieu_phoi?.owner || '' },
        { header: 'Hạn xử lý', width: 11, value: (r) => fmtDMY(r.dieu_phoi?.han_xu_ly) },
      ] : []),
      { header: 'Ghi chú', width: 30, value: (r) => r.ghi_chu_done || '' },
    ],
    rows: viewItems,
    title: chua ? 'DANH SÁCH CHƯA DONE DELIVERY' : 'DANH SÁCH DONE DELIVERY',
    fileName: chua ? 'chua-done-delivery' : 'done-delivery',
    moTaLoc: moTaBoLoc({
      [chua ? 'ngày giao' : 'ngày done']: tuNgay === denNgay ? fmtDMY(tuNgay) : `${fmtDMY(tuNgay)} → ${fmtDMY(denNgay)}`,
      'tìm kiếm': q, 'loại chuyền': chip ? nhanChip(chip) : '', 'gồm hàng hệ thống': heThong ? 'có' : '',
    }),
  });

  const soLoc = Object.values(filters).filter((v) => (v || '').trim()).length + (q.trim() ? 1 : 0);
  const th = 'px-2 py-2 text-xs font-semibold text-ink-soft align-bottom text-left';
  const thR = 'px-2 py-2 text-xs font-semibold text-ink-soft align-bottom text-right';
  const td = 'px-2 py-1.5 align-top whitespace-nowrap';
  const tdR = `${td} text-right tabular-nums`;
  const coChon = chua && coQuyenKy;
  const SO_COT = 18 + (chua ? 4 : 0) + (coChon ? 1 : 0);

  const nutCheDo = (ma, ten) => (
    <button type="button" onClick={() => setCheDo(ma)}
      className={`rounded-full px-3 py-1 text-xs font-semibold transition ${cheDo === ma
        ? 'bg-primary text-white shadow-sm' : 'text-ink-soft hover:bg-surface-muted'}`}>
      {ten}
    </button>
  );
  const tieuDe = (
    <span className="flex flex-wrap items-center gap-3">
      <span className="inline-flex items-center gap-1">
        {chua ? 'Chưa DONE DELIVERY' : 'DONE DELIVERY'}
        <NutCoChe loai="DONE" />
      </span>
      {!chiCheDo && (
        <span className="inline-flex rounded-full border border-line bg-surface p-0.5">
          {nutCheDo('DONE', 'Đã done')}{nutCheDo('CHUA', 'Chưa done')}
        </span>
      )}
    </span>
  );

  const noiDung = (
    <>
      <div className="shrink-0">
        <div className="mb-2 flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-sm">
            <span className="text-ink-soft">{chua ? 'Ngày giao (phiếu đã giao)' : 'Ngày done'}</span>
            <DateRangePicker value={range} onChange={doiNgay} placeholder="Chọn ngày" />
          </div>
          <label className="flex cursor-pointer items-center gap-1.5 text-xs text-ink-soft"
            title="Phiếu HT-… do script dọn tồn (hệ thống tự chạy đến giao) — mặc định không lên danh sách">
            <input type="checkbox" checked={heThong} onChange={(e) => setHeThong(e.target.checked)} />
            Gồm hàng hệ thống tự chạy
          </label>
          <div className="ml-auto">
            <Button chiXemOk variant="secondary" icon="download" disabled={!viewItems.length} onClick={xuatExcel}>Xuất Excel</Button>
          </div>
        </div>

        <div className="mb-2 rounded-control border border-line bg-surface-muted/40 px-3 py-2 text-xs text-ink-soft">
          <b className="text-ink">{fmtNum(viewItems.length)}</b> code phần · SLĐH <b className="text-ink">{fmtNum(tong.sldh)}</b>
          {' '}· SL giao <b className="text-ink">{fmtNum(tong.giao)}</b>
          <span className="ml-2">
            {chua
              ? '· Đã finish + mọi SL đạt đã có phiếu giao, còn thiếu khách ký nhận và/hoặc (SL giao < SLĐH) TP Bán hàng xác nhận.'
              : '· DONE khi: đã finish · mọi SL đạt đã có phiếu giao · khách đã ký nhận · SL giao ≥ SLĐH (hoặc TP Bán hàng xác nhận).'}
          </span>
        </div>

        <div className="mb-2 flex flex-wrap items-center gap-2">
          <div className="relative min-w-[14rem] flex-1">
            <Icon name="search" size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft" />
            <input value={q} onChange={(e) => setQ(e.target.value)}
              placeholder="Tìm máy/bàn, khách, đơn, mã hàng, code phần, màu, kích, barcode..."
              className="h-10 w-full rounded-input border border-line bg-surface pl-9 pr-8 text-base md:text-sm outline-none focus:border-primary" />
            {q && (
              <button onClick={() => setQ('')} aria-label="Xóa tìm kiếm"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-soft hover:text-danger">
                <Icon name="x" size={14} />
              </button>
            )}
          </div>
          <FilterToggle open={moLoc} count={soLoc} onClick={() => setMoLoc((v) => !v)} />
          {coChon && (
            <>
              <Button variant="secondary" icon="search" onClick={() => setMoTraMa(true)}>Ký nhận theo mã</Button>
              <Button icon="check" disabled={!dsChon.length} onClick={() => setDsKy(dsChon)}>Ký nhận đã chọn ({dsChon.length})</Button>
            </>
          )}
        </div>
        <FieldFilters fields={FILTER_FIELDS} values={filters} open={moLoc}
          onField={(k, v) => setFilters((s) => ({ ...s, [k]: v }))}
          onClear={() => { setFilters({}); setQ(''); }} />
        <ChipTabs tabs={FINISH_TABS} value={chip} counts={counts} onChange={setChip} />
      </div>

      <div className={`${trang ? BANG_TRANG : BANG_MODAL} overflow-auto rounded-control border border-line`}>
        <table className="w-full text-sm">
          <thead className="sticky top-0 z-10 bg-surface-muted">
            <tr className="border-b border-line">
              {coChon && (
                <th className={`${th} w-8 text-center`}>
                  <input type="checkbox" aria-label="Chọn mọi dòng ký nhận được" disabled={!kyDuoc.length}
                    checked={!!kyDuoc.length && dsChon.length === kyDuoc.length}
                    onChange={(e) => setChon(e.target.checked ? new Set(kyDuoc.map((r) => r.phan_in_id)) : new Set())} />
                </th>
              )}
              <th className={`${th} w-10 text-center`}>STT</th>
              <th className={th}>{chua ? 'Xác nhận' : 'Kiểu done'}</th>
              <th className={th}>{chua ? 'Ngày giao' : 'Ngày done'}</th>
              {chua && <th className={th}>Điều kiện</th>}
              <th className={th}>Cty</th>
              <th className={th}>Đơn hàng</th>
              <th className={th}>Mã hàng · code phần</th>
              <th className={th}>Màu vải</th>
              <th className={th}>Kích vải</th>
              <th className={th}>Kích phim</th>
              <th className={th}>Máy/bàn</th>
              <th className={thR}>SLĐH</th>
              <th className={thR} title="Tổng SL qua OQC (SL đạt) của mọi tem">SL qua OQC</th>
              <th className={thR} title="Tổng SL trên phiếu giao đã giao">SL giao</th>
              <th className={thR} title="SL giao − SLĐH">Chênh lệch</th>
              <th className={th}>Phiếu giao</th>
              <th className={th}>Finish</th>
              <th className={th}>Hạn giao</th>
              {chua && <th className={th}>Nguyên nhân / điểm vướng</th>}
              {chua && <th className={th}>Owner</th>}
              {chua && <th className={th}>Hạn xử lý</th>}
              {chua && <th className={th} aria-label="Điều phối" />}
              <th className={th}>Ghi chú</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={SO_COT + 1} className="px-3 py-8 text-center text-ink-soft">Đang tải...</td></tr>
            ) : viewItems.length === 0 ? (
              <tr><td colSpan={SO_COT + 1} className="px-3 py-8 text-center text-ink-soft">
                {soLoc ? 'Không có dòng nào khớp ô tìm / bộ lọc'
                  : chip ? `Không có phần in nào thuộc ${nhanChip(chip)} trong khoảng ngày này`
                    : chua ? 'Không có phần in nào chưa DONE (đã finish, giao hết SL đạt mà chưa ký nhận / chưa đủ SLĐH) trong khoảng ngày này'
                      : 'Chưa có phần in nào DONE DELIVERY trong khoảng ngày này'}
              </td></tr>
            ) : viewItems.map((r, i) => (
              <tr key={r.phan_in_id} className="border-t border-line/60 hover:bg-surface-muted/50">
                {coChon && (
                  <td className={`${td} text-center`}>
                    <input type="checkbox" disabled={!r.duoc_ky_nhan} checked={r.duoc_ky_nhan && chon.has(r.phan_in_id)}
                      onChange={() => doiChon(r.phan_in_id)} aria-label={`Chọn ${r.ma_phan}`} />
                  </td>
                )}
                <td className={`${td} text-center text-ink-soft`}>{i + 1}</td>
                <td className={td}>
                  {chua ? (
                    <NutChuaDone r={r} coKy={coQuyenKy} coXacNhan={coQuyenXacNhan}
                      onKy={() => setDsKy([r])} onHuyKy={() => setDongHuyKy(r)} onXacNhan={() => setDongXacNhan(r)} />
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <LoaiDoneBadge r={r} />
                      {r.loai_done === 'XAC_NHAN' && laAdmin && (
                        <button type="button" onClick={() => setDongHuy(r)} title="Admin: hủy xác nhận DONE"
                          className="text-xs font-semibold text-danger hover:underline">Hủy</button>
                      )}
                    </div>
                  )}
                </td>
                <td className={`${td} tabular-nums`}>{fmtDMY(r.ngay)}</td>
                {chua && <td className={td}><DieuKienDone r={r} /></td>}
                <td className={td}><OChu v={r.ten_khach_hang} rong="6rem" /></td>
                <td className={td}><OChu v={r.ma_don_hang} rong="9rem" /></td>
                <td className={td}>
                  <OChu v={r.ma_hang} rong="13rem" />
                  <div className="text-[11px] text-ink-soft">{r.ma_phan}</div>
                </td>
                <td className={td}><OChu v={r.mau_vai} rong="10rem" /></td>
                <td className={td}><OChu v={r.kich_vai} rong="6rem" /></td>
                <td className={td}><OChu v={r.kich_phim} rong="6rem" /></td>
                <td className={td}><OChu v={r.ma_chuyen} rong="6rem" /></td>
                <td className={tdR}>{fmtNum(r.so_luong_don_hang)}</td>
                <td className={tdR}>{fmtNum(r.sl_qua_oqc)}</td>
                <td className={`${tdR} font-semibold text-primary`}>{fmtNum(r.sl_giao)}</td>
                <td className={tdR}><SoAm v={r.chenh_lech_giao} /></td>
                <td className={td}><OChu v={r.ma_phieu} rong="10rem" /></td>
                <td className={td}><LoaiFinishBadge r={r} /></td>
                <td className={`${td} tabular-nums`}>{fmtDMY(r.han_giao_hang) || '—'}</td>
                {chua && (
                  <>
                    <td className={`${td} ${coQuyenDieuPhoi ? 'cursor-text' : ''}`} onClick={coQuyenDieuPhoi ? () => setDongDieuPhoi(r) : undefined}>
                      <OChu v={r.dieu_phoi?.nguyen_nhan} rong="14rem" />
                    </td>
                    <td className={td}>{r.dieu_phoi?.owner || '—'}</td>
                    <td className={`${td} tabular-nums ${r.dieu_phoi?.han_xu_ly && r.dieu_phoi.han_xu_ly < ngayLocalISO(new Date()) ? 'font-semibold text-danger' : ''}`}>
                      {fmtDMY(r.dieu_phoi?.han_xu_ly) || '—'}
                    </td>
                    <td className={td}>
                      <div className="flex items-center gap-2">
                        {coQuyenDieuPhoi && (
                          <button type="button" onClick={() => setDongDieuPhoi(r)} className="text-ink-soft hover:text-primary" title="Nhập điều phối">
                            <Icon name="pencil" size={14} />
                          </button>
                        )}
                        {r.dieu_phoi && (
                          <button type="button" onClick={() => setDongLichSu(r)} className="text-ink-soft hover:text-primary"
                            title={`Lịch sử — lần cuối ${r.dieu_phoi.nguoi || ''} ${r.dieu_phoi.tg ? fmtDateTime(r.dieu_phoi.tg) : ''}`}>
                            <Icon name="history" size={14} />
                          </button>
                        )}
                      </div>
                    </td>
                  </>
                )}
                <td className={td}><OChu v={r.ghi_chu_done || ''} rong="14rem" /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <HuyLyDoModal muc={dongXacNhan} onClose={() => setDongXacNhan(null)} onXacNhan={xacNhan}
        tieuDe="TP Bán hàng xác nhận DONE (giao thiếu)" nhanNut="Xác nhận DONE" kieuNut="primary" nhanLyDo="Ghi chú"
        goiY="vd: đã thông qua khách hàng, CEO duyệt ngày …" ghiChuErp=""
        moTa={(r) => (
          <div className="space-y-1">
            <div><b>{r.ma_phan}</b> · {r.ten_khach_hang} · {r.ma_don_hang}</div>
            <div className="text-xs text-ink-soft">
              SL giao <b className="text-ink">{fmtNum(r.sl_giao)}</b> / SLĐH <b className="text-ink">{fmtNum(r.so_luong_don_hang)}</b>
              {' '}(thiếu {fmtNum(Math.max(0, (Number(r.so_luong_don_hang) || 0) - (Number(r.sl_giao) || 0)))}) · phiếu {r.ma_phieu || '—'}
            </div>
          </div>
        )}
        hauQua="Miễn điều kiện SL giao ≥ SLĐH. Phần in DONE khi khách cũng đã ký nhận đủ phiếu giao. Admin hủy được ở module DONE." />

      <HuyLyDoModal muc={dongHuyKy} onClose={() => setDongHuyKy(null)} onXacNhan={huyKy}
        tieuDe="Hủy ký nhận" nhanNut="Hủy ký nhận" ghiChuErp=""
        moTa={(r) => <div><b>{r.ma_phan}</b> · {r.ten_khach_hang} · {r.ma_don_hang}</div>}
        hauQua="Phần in quay lại cần tích khách ký nhận." />
      <KyNhanModal ds={dsKy} onClose={() => setDsKy(null)} onXong={sauKy} show={show} />
      <KyNhanTheoMaModal open={moTraMa} onClose={() => setMoTraMa(false)} onXong={sauKy} show={show} />
      <NhapDieuPhoiModal dong={dongDieuPhoi} onClose={() => setDongDieuPhoi(null)} onLuu={luuDp} />
      <LichSuDieuPhoiModal dong={dongLichSu} onClose={() => setDongLichSu(null)} tai={lichSuDieuPhoiDone} />

      <HuyLyDoModal muc={dongHuy} onClose={() => setDongHuy(null)} onXacNhan={huy}
        tieuDe="Hủy xác nhận DONE" nhanNut="Hủy xác nhận" ghiChuErp=""
        moTa={(r) => <div><b>{r.ma_phan}</b> · {r.ten_khach_hang} · {r.ma_don_hang}</div>}
        hauQua="Phần in quay lại Chưa done (nếu SL giao vẫn < SLĐH) — cần TP Bán hàng xác nhận lại." />

      <Toast toast={toast} />
    </>
  );
  if (trang) {
    return (
      // Trang: khung cao TỰ NHIÊN, bảng cố định ~1 màn (`BANG_TRANG`) — mở bộ lọc thì trang dài ra, bảng không co (21/12/2026).
      <div className="rounded-card border border-line bg-surface px-3 py-3 sm:px-5 sm:py-4">
        <div className="mb-3 shrink-0 text-base font-semibold text-ink">{tieuDe}</div>
        {noiDung}
      </div>
    );
  }
  return (
    <Modal open={open} onClose={onClose} size="full" lapDay title={tieuDe}>
      {noiDung}
    </Modal>
  );
}
