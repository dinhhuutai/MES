import { BANG_TRANG, BANG_MODAL } from '../../../utils/bangTrang';
import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import Modal from '../../../components/common/Modal';
import Button from '../../../components/common/Button';
import Toast from '../../../components/common/Toast';
import Icon from '../../../components/common/Icon';
import Spinner from '../../../components/common/Spinner';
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
  getDoneDelivery, xacNhanDoneDelivery, huyXacNhanDoneDelivery, luuDieuPhoiDone, lichSuDieuPhoiDone,
} from '../../../services/deliveryService';
import {
  FILTER_FIELDS, oTimCols, khopChip, demChipFinish, fmtDMY, FINISH_TABS, tongHop, sapXepDongFinish,
} from '../../quality/utils/danhSachFinish';
import taiTheoLo from '../../finish/utils/taiTheoLo';
import {
  COT_DONE, dongDone, tongDone, dongTongCong, exportDoneDeliveryExcel,
} from '../utils/mauDoneDelivery';
import TieuDeMau from '../../finish/components/TieuDeMau';
import { LoaiFinishBadge } from '../../quality/components/DieuKienFinish';
import NutCoChe from '../../quality/components/CoCheFinishDone';
import { LichSuDieuPhoiModal, NhapDieuPhoiModal } from '../../finish/components/DieuPhoi';

// ─────────────────────────────────────────────────────────────────────────────
// DONE DELIVERY — 1 dòng / PHẦN IN (luật BE `modules/delivery/doneDelivery.js`). 22/12/2026 (người dùng: bỏ khách ký nhận):
//   DONE TỰ ĐỘNG khi phần in ĐÃ FINISH + ĐỦ PHIẾU GIAO (mọi SL đạt OQC đã nằm trên phiếu giao đã giao) + SL giao ≥ SLĐH; giao
//   thiếu ⇒ TP Bán hàng bấm **Duyệt ngoại lệ** (DONE_XAC_NHAN_THIEU, ghi chú bắt buộc) ⇒ "DONE DELIVERY DUYỆT NGOẠI LỆ - SL GIAO
//   <SLĐH". Chưa DONE = mọi phần in có phiếu giao mà chưa DONE (cột Điều kiện chỉ chỗ thiếu) + **điều phối** Nguyên nhân · Owner ·
//   Hạn xử lý (DONE_DIEU_PHOI). Admin hủy được duyệt ngoại lệ ở chế độ Đã done.
//   Chưa DONE MỚI VÀO = MỌI NGÀY giao (ô ngày trống — như Danh sách chưa finish); cả 2 chế độ TẢI THEO LƯỢT (lượt đầu hiện ngay).
//   Đã DONE vẽ theo MẪU "DANH SÁCH DONE DELIVERY" (`utils/mauDoneDelivery.js` — bảng và Excel cùng cột).
// Bộ lọc (ô tìm + panel + chip loại chuyền) dùng chung Danh sách finish.
// ─────────────────────────────────────────────────────────────────────────────

const DK_DONE = [
  { ma: 'FINISH', gon: 'Finish', ten: 'Phần in đã finish' },
  { ma: 'HET_GIAO', gon: 'Đủ phiếu giao', ten: 'Mọi SL đạt OQC đều đã nằm trên phiếu giao đã giao (không còn SL đạt chưa lên phiếu)' },
  { ma: 'SL_GIAO', gon: 'SL ≥ SLĐH', ten: 'SL giao ≥ SLĐH (hoặc TP Bán hàng duyệt ngoại lệ giao thiếu)' },
];
const soG = (v) => (Number(v) ? fmtNum(v) : '-');
const ptG = (v) => (v == null ? '-' : `${(v * 100).toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`);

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
            {dat ? '✓' : '✗'} {tpBh ? 'Duyệt ngoại lệ' : d.gon}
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
      <span title={`Duyệt ngoại lệ (SL giao < SLĐH)${x.nguoi ? ` — ${x.nguoi}` : ''}${x.tg ? ` · ${fmtDateTime(x.tg)}` : ''}${x.ghi_chu ? `\nGhi chú: ${x.ghi_chu}` : ''}`}
        className="inline-flex cursor-help items-center whitespace-nowrap rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:ring-amber-900">
        Duyệt ngoại lệ
      </span>
    );
  }
  return (
    <span title="Đã finish + đủ phiếu giao + SL giao ≥ SLĐH — ngày done = ngày phiếu giao cuối"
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

// Ô thao tác 1 dòng Chưa DONE: đã duyệt ngoại lệ · nút TP BH "Duyệt ngoại lệ" (đã finish + đủ phiếu giao, SL giao < SLĐH).
function NutChuaDone({ r, coXacNhan, onXacNhan }) {
  const nut = '!px-2.5 !py-1 !text-xs';
  if (r.xac_nhan_done) {
    return (
      <span className="whitespace-nowrap rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-300"
        title={`${r.xac_nhan_done.nguoi || ''}${r.xac_nhan_done.ghi_chu ? `: ${r.xac_nhan_done.ghi_chu}` : ''}`}>✓ Đã duyệt ngoại lệ</span>
    );
  }
  if (r.duoc_xac_nhan && coXacNhan) {
    return (
      <Button className={nut} onClick={onXacNhan} title="DONE DELIVERY DUYỆT NGOẠI LỆ - SL GIAO < SLĐH (ghi chú bắt buộc)">Duyệt ngoại lệ</Button>
    );
  }
  if (r.duoc_xac_nhan) return <span className="whitespace-nowrap text-xs text-warning" title="Chờ TP Bán hàng duyệt ngoại lệ">Chờ duyệt ngoại lệ</span>;
  return <span className="text-xs text-ink-soft">—</span>;
}

// Ô số của bảng theo mẫu (0 ⇒ "-"); `am` = âm tô đỏ.
function OSo({ v, am = false, dam = false }) {
  return <span className={`${am && Number(v) < 0 ? 'font-semibold text-danger' : ''} ${dam ? 'font-semibold' : ''}`}>{soG(v)}</span>;
}

// Dòng tổng MỤC TIÊU / KẾT QUẢ (ngang, chừa chỗ cho bảng) — chế độ Đã DONE.
function DongTong({ nhan, t, tone, giaiThich }) {
  const o = (ten, v) => (
    <span className="whitespace-nowrap"><span className="text-ink-soft">{ten}</span> <b className="tabular-nums text-ink">{fmtNum(v)}</b></span>
  );
  return (
    <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs">
      <span title={giaiThich} className={`shrink-0 cursor-help rounded-full px-2 py-px text-[11px] font-bold ${tone}`}>{nhan}</span>
      {o('PO', t.tong_po)}{o('Mã', t.tong_ma)}{o('Phần', t.phan)}{o('SLĐH', t.sldh)}{o('SLNV', t.slnv)}
      {t.sl_finish != null && o('SL finish', t.sl_finish)}{t.sl_giao != null && o('SL giao', t.sl_giao)}
    </span>
  );
}

// Cột bảng trên màn = mẫu bỏ STT (STT nằm ở cột đầu cùng Kiểu done / Ngày done).
const COT_BANG = COT_DONE.filter((c) => c.k !== 'stt');
const I_SLDH = COT_BANG.findIndex((c) => c.k === 'sldh');

// `chiCheDo` 'DONE' | 'CHUA' (mig 140) = KHÓA 1 chế độ, ẩn toggle: Giao hàng (nút + trang Danh sách chưa DONE) chỉ có Chưa done,
//   module DONE chỉ có Đã done. `trang` = vẽ thẳng trong trang thay vì modal.
export default function DoneDeliveryModal({ open, onClose, chiCheDo, trang = false }) {
  const { toast, show } = useToast();
  const { can } = usePermissions();
  const coQuyenXacNhan = can('DONE_XAC_NHAN_THIEU'); // TP Bán hàng (mig 141) — Duyệt ngoại lệ
  const coQuyenDieuPhoi = can('DONE_DIEU_PHOI');
  const laAdmin = can('DONE_DELIVERY_HUY'); // mã giả — chỉ quyền '*' qua được (khớp route BE)
  const [cheDoChon, setCheDo] = useState('DONE'); // DONE | CHUA
  const cheDo = chiCheDo || cheDoChon;
  const chua = cheDo === 'CHUA';
  const homNay = ngayLocalISO(new Date());
  // Chưa DONE MỚI VÀO = TẤT CẢ ngày giao (ô ngày trống, 22/12/2026 — như Danh sách chưa finish); Đã DONE mới vào = hôm nay.
  const [range, setRange] = useState(() => (chiCheDo === 'CHUA' ? { from: '', to: '' } : { from: homNay, to: homNay }));
  const doiNgay = (v) => {
    if (v?.from) setRange(v);
    else if (chua) setRange({ from: '', to: '' });
    else setRange({ from: homNay, to: homNay });
  };
  const tatCa = chua && !range.from;
  const tuNgay = range.from || homNay;
  const denNgay = range.to || range.from || homNay;
  const [heThong, setHeThong] = useState(false);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [tienDo, setTienDo] = useState(null); // { xong, tong } lượt — null = không tải dở
  const [chip, setChip] = useState('');
  const [q, setQ] = useState('');
  const [filters, setFilters] = useState({});
  const [moLoc, setMoLoc] = useState(false);
  const [chiChoDuyet, setChiChoDuyet] = useState(false); // Chưa DONE: chỉ dòng chờ TP BH duyệt ngoại lệ
  const [dongXacNhan, setDongXacNhan] = useState(null);
  const [dongHuy, setDongHuy] = useState(null);
  const [dongDieuPhoi, setDongDieuPhoi] = useState(null);
  const [dongLichSu, setDongLichSu] = useState(null);
  const [dangXuat, setDangXuat] = useState(false);

  // TẢI THEO LƯỢT (22/12/2026): lượt đầu hiện ngay, các lượt sau cộng dần, dòng xếp lại sau mỗi lượt; tải ngầm (socket) gom đủ
  //   rồi mới thay 1 lần. `yeuCau` = lượt tải mới nhất — đổi ngày / chế độ giữa chừng thì lượt cũ dừng.
  const yeuCau = useRef(0);
  const load = useCallback(async (ngam = false) => {
    if (!open) return;
    const lan = ++yeuCau.current;
    const conHieuLuc = () => lan === yeuCau.current;
    const xep = (g) => (g ? { ...g, items: [...(g.items || [])].sort(sapXepDongFinish) } : null);
    if (!ngam) { setLoading(true); setTienDo(null); }
    try {
      const gop = await taiTheoLo((x) => getDoneDelivery(tuNgay, denNgay, cheDo, heThong, { tatCa, ...x }), {
        conHieuLuc,
        moiLuot: (g, xong, tong) => {
          if (ngam) return;
          setData(xep(g)); setLoading(false); setTienDo(xong < tong ? { xong, tong } : null);
        },
      });
      if (gop && ngam && conHieuLuc()) setData(xep(gop));
    } catch (e) {
      if (!ngam && conHieuLuc()) { show(e.message || 'Lỗi tải danh sách DONE DELIVERY', 'error'); setData(null); }
    } finally {
      if (conHieuLuc()) { if (!ngam) setLoading(false); setTienDo(null); }
    }
  }, [open, tuNgay, denNgay, cheDo, heThong, tatCa, show]);

  useEffect(() => { load(); }, [load]);
  // Phiếu giao / tích giao / finish / OQC đổi ⇒ điều kiện đổi.
  useSocketReload(['delivery:updated', 'quality:updated', 'production:updated'], () => load(true), 800);

  const items = useMemo(() => data?.items || [], [data]);
  const quaLoc = useCallback((rows) => filterRows(rows, filters, FILTER_FIELDS).filter((r) => khopNhieu(oTimCols(r), q)),
    [filters, q]);
  const truocChoDuyet = useMemo(() => quaLoc(items), [quaLoc, items]);
  const soChoDuyet = useMemo(() => truocChoDuyet.filter((r) => r.duoc_xac_nhan).length, [truocChoDuyet]);
  const truocChip = useMemo(() => (chua && chiChoDuyet ? truocChoDuyet.filter((r) => r.duoc_xac_nhan) : truocChoDuyet),
    [truocChoDuyet, chua, chiChoDuyet]);
  const viewItems = useMemo(() => truocChip.filter((r) => khopChip(r, chip)), [truocChip, chip]);
  const counts = useMemo(() => demChipFinish(truocChip), [truocChip]);
  const tong = useMemo(() => viewItems.reduce((s, r) => ({
    sldh: s.sldh + (Number(r.so_luong_don_hang) || 0), giao: s.giao + (Number(r.sl_giao) || 0),
  }), { sldh: 0, giao: 0 }), [viewItems]);
  // Đã DONE theo mẫu: dòng mẫu + dòng Tổng cộng + khối MỤC TIÊU / KẾT QUẢ (cùng ô tìm / bộ lọc / chip).
  const dongMau = useMemo(() => (chua ? [] : viewItems.map(dongDone)), [chua, viewItems]);
  const tongCong = useMemo(() => dongTongCong(dongMau), [dongMau]);
  const mucTieu = useMemo(() => tongHop(quaLoc(data?.muc_tieu || []).filter((r) => khopChip(r, chip))), [quaLoc, data, chip]);
  const ketQua = useMemo(() => (chua ? null : tongDone(viewItems)), [chua, viewItems]);

  // Hiện dần (như Danh sách chưa finish): vẽ 150 dòng đầu rồi +300 mỗi nhịp — số tổng / chip / Excel vẫn đủ.
  const [soHien, setSoHien] = useState(150);
  useEffect(() => { setSoHien(150); }, [q, filters, chip, chiChoDuyet, tuNgay, denNgay, tatCa, cheDo]);
  useEffect(() => {
    if (soHien >= viewItems.length) return undefined;
    const t = setTimeout(() => setSoHien((n) => n + 300), 80);
    return () => clearTimeout(t);
  }, [soHien, viewItems.length]);

  const xacNhan = async (r, ghiChu) => {
    try {
      await xacNhanDoneDelivery(r.phan_in_id, ghiChu);
      show(`Đã duyệt ngoại lệ — ${r.ma_phan} DONE DELIVERY`);
      setDongXacNhan(null);
      load(true);
    } catch (e) { show(e.message || 'Duyệt ngoại lệ thất bại', 'error'); throw e; }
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
      show(`Đã hủy duyệt ngoại lệ ${r.ma_phan}`);
      setDongHuy(null);
      load(true);
    } catch (e) { show(e.message || 'Hủy duyệt ngoại lệ thất bại', 'error'); throw e; }
  };

  const khoangChu = tatCa ? `TẤT CẢ ĐẾN ${fmtDMY(homNay)}` : (tuNgay === denNgay ? fmtDMY(tuNgay) : `${fmtDMY(tuNgay)} - ${fmtDMY(denNgay)}`);
  const xuatExcel = async () => {
    if (!chua) {
      setDangXuat(true);
      try {
        const khu = chip ? ` ${nhanChip(chip).toUpperCase()}` : '';
        await exportDoneDeliveryExcel(viewItems, {
          tieuDe: `DANH SÁCH DONE DELIVERY${khu} NGÀY ${khoangChu}`, mucTieu,
          fileName: 'danh-sach-done-delivery', ngay: tuNgay === denNgay ? denNgay : `${tuNgay}_${denNgay}`,
        });
      } catch (e) { show(e.message || 'Xuất Excel thất bại', 'error'); } finally { setDangXuat(false); }
      return;
    }
    exportCheckpointExcel({
      cols: [
        { header: 'Ngày giao (phiếu cuối)', width: 13, value: (r) => fmtDMY(r.ngay) },
        { header: 'Điều kiện còn thiếu', width: 30, value: (r) => DK_DONE.filter((d) => !r.dk?.[d.ma] && !(d.ma === 'SL_GIAO' && r.xac_nhan_done)).map((d) => d.gon).join(', ') },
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
        { header: 'Nguyên nhân / điểm vướng', width: 30, value: (r) => r.dieu_phoi?.nguyen_nhan || '' },
        { header: 'Owner', width: 14, value: (r) => r.dieu_phoi?.owner || '' },
        { header: 'Hạn xử lý', width: 11, value: (r) => fmtDMY(r.dieu_phoi?.han_xu_ly) },
        { header: 'Ghi chú', width: 30, value: (r) => r.ghi_chu_done || '' },
      ],
      rows: viewItems,
      title: 'DANH SÁCH CHƯA DONE DELIVERY',
      fileName: 'chua-done-delivery',
      moTaLoc: moTaBoLoc({
        'ngày giao': khoangChu, 'tìm kiếm': q, 'loại chuyền': chip ? nhanChip(chip) : '', 'gồm hàng hệ thống': heThong ? 'có' : '',
        'chỉ chờ duyệt ngoại lệ': chiChoDuyet ? 'có' : '',
      }),
    });
  };

  const soLoc = Object.values(filters).filter((v) => (v || '').trim()).length + (q.trim() ? 1 : 0);
  const th = 'px-2 py-2 text-xs font-semibold text-ink-soft align-bottom text-left';
  const thR = 'px-2 py-2 text-xs font-semibold text-ink-soft align-bottom text-right';
  const td = 'px-2 py-1.5 align-top whitespace-nowrap';
  const tdR = `${td} text-right tabular-nums`;
  const SO_COT = chua ? 22 : COT_BANG.length + 2;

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
        {chua ? 'Chưa DONE DELIVERY' : `Danh sách DONE DELIVERY ngày ${khoangChu}`}
        <NutCoChe loai="DONE" />
      </span>
      {!chiCheDo && (
        <span className="inline-flex rounded-full border border-line bg-surface p-0.5">
          {nutCheDo('DONE', 'Đã done')}{nutCheDo('CHUA', 'Chưa done')}
        </span>
      )}
    </span>
  );

  const oTrong = (
    <tr><td colSpan={SO_COT + 1} className="px-3 py-8 text-center text-ink-soft">
      {soLoc ? 'Không có dòng nào khớp ô tìm / bộ lọc'
        : chip ? `Không có phần in nào thuộc ${nhanChip(chip)}${tatCa ? '' : ' trong khoảng ngày này'}`
          : chua ? `Không có phần in nào chưa DONE${tatCa ? '' : ' trong khoảng ngày này'}`
            : 'Chưa có phần in nào DONE DELIVERY trong khoảng ngày này'}
    </td></tr>
  );
  const dangTaiDong = (
    <tr><td colSpan={SO_COT + 1} className="px-3 py-10 text-center text-ink-soft">
      <span className="inline-flex flex-col items-center gap-2"><Spinner size={32} />Đang tải danh sách…</span>
    </td></tr>
  );
  const dongVe = viewItems.slice(0, soHien);

  // ── Bảng CHƯA DONE ──
  const bangChua = (
    <table className="w-full text-sm">
      <thead className="sticky top-0 z-10 bg-surface-muted">
        <tr className="border-b border-line">
          <th className={`${th} w-10 text-center`}>STT</th>
          <th className={th}>Duyệt</th>
          <th className={th}>Ngày giao</th>
          <th className={th} title="Xanh = đạt, đỏ = còn thiếu">Điều kiện DONE</th>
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
          <th className={th}>Nguyên nhân / điểm vướng</th>
          <th className={th}>Owner</th>
          <th className={th}>Hạn xử lý</th>
          <th className={th} aria-label="Điều phối" />
          <th className={th}>Ghi chú</th>
        </tr>
      </thead>
      <tbody>
        {loading && !items.length ? dangTaiDong : viewItems.length === 0 ? oTrong : dongVe.map((r, i) => (
          <tr key={r.phan_in_id} className="border-t border-line/60 hover:bg-surface-muted/50">
            <td className={`${td} text-center text-ink-soft`}>{i + 1}</td>
            <td className={td}>
              <NutChuaDone r={r} coXacNhan={coQuyenXacNhan} onXacNhan={() => setDongXacNhan(r)} />
            </td>
            <td className={`${td} tabular-nums`}>{fmtDMY(r.ngay)}</td>
            <td className={td}><DieuKienDone r={r} /></td>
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
            <td className={`${td} ${coQuyenDieuPhoi ? 'cursor-text' : ''}`} onClick={coQuyenDieuPhoi ? () => setDongDieuPhoi(r) : undefined}>
              <OChu v={r.dieu_phoi?.nguyen_nhan} rong="14rem" />
            </td>
            <td className={td}>{r.dieu_phoi?.owner || '—'}</td>
            <td className={`${td} tabular-nums ${r.dieu_phoi?.han_xu_ly && r.dieu_phoi.han_xu_ly < homNay ? 'font-semibold text-danger' : ''}`}>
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
            <td className={td}><OChu v={r.ghi_chu_done || ''} rong="14rem" /></td>
          </tr>
        ))}
      </tbody>
    </table>
  );

  // ── Bảng ĐÃ DONE theo MẪU "DANH SÁCH DONE DELIVERY" (cột = `COT_DONE`, cùng Excel) ──
  const oMau = (c, x, r) => {
    if (c.pt) return <td key={c.k} className={tdR}>{ptG(x[c.k])}</td>;
    if (c.so) return <td key={c.k} className={`${tdR} ${c.k === 'g' ? 'font-semibold text-primary' : ''}`}><OSo v={x[c.k]} am={c.k === 'cl'} /></td>;
    if (c.k === 'trang_thai_finish' || c.k === 'trang_thai_done') {
      return <td key={c.k} className={`${td} text-center text-xs font-bold ${x[c.k] === 'FINISH' || x[c.k] === 'DONE DELIVERY' ? 'text-danger' : 'text-warning'}`}>{x[c.k]}</td>;
    }
    if (c.k === 'code') {
      return <td key={c.k} className={td}><OChu v={x.code} rong={c.rem} /><div className="text-[11px] text-ink-soft">{r.ma_chuyen || ''}</div></td>;
    }
    return <td key={c.k} className={td}><OChu v={x[c.k]} rong={c.rem || '7rem'} /></td>;
  };
  // ⚠ Chỉ dựng khi Đã DONE: ở Chưa DONE `dongMau` rỗng ⇒ `x` undefined làm vỡ cả trang (lỗi 22/12/2026).
  const bangDone = !chua && (
    <table className="w-full text-sm">
      <TieuDeMau cot={COT_BANG} cotDau={['STT', 'Kiểu done', 'Ngày done']} th={th} />
      <tbody>
        {loading && !items.length ? dangTaiDong : viewItems.length === 0 ? oTrong : dongVe.map((r, i) => {
          const x = dongMau[i];
          if (!x) return null;
          return (
            <tr key={r.phan_in_id} className="border-t border-line/60 hover:bg-surface-muted/50">
              <td className={`${td} text-center text-ink-soft`}>{i + 1}</td>
              <td className={td}>
                <div className="flex items-center gap-1.5">
                  <LoaiDoneBadge r={r} />
                  {r.loai_done === 'XAC_NHAN' && laAdmin && (
                    <button type="button" onClick={() => setDongHuy(r)} title="Admin: hủy duyệt ngoại lệ"
                      className="text-xs font-semibold text-danger hover:underline">Hủy</button>
                  )}
                </div>
              </td>
              <td className={`${td} tabular-nums`}>{fmtDMY(r.ngay)}</td>
              {COT_BANG.map((c) => oMau(c, x, r))}
            </tr>
          );
        })}
      </tbody>
      {viewItems.length > 0 && (
        <tfoot className="sticky bottom-0 z-10 bg-surface-muted">
          <tr className="border-t-2 border-line font-semibold">
            <td colSpan={3 + I_SLDH} className={`${td} text-center`}>Tổng cộng ({fmtNum(viewItems.length)} phần)</td>
            {COT_BANG.slice(I_SLDH).map((c) => (c.pt
              ? <td key={c.k} className={tdR}>{ptG(tongCong[c.k])}</td>
              : c.so ? <td key={c.k} className={tdR}><OSo v={tongCong[c.k]} am={c.k === 'cl'} dam /></td>
                : <td key={c.k} className={td} />))}
          </tr>
        </tfoot>
      )}
    </table>
  );

  const noiDung = (
    <>
      <div className="shrink-0">
        <div className="mb-2 flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-sm">
            <span className="text-ink-soft">{chua ? 'Ngày giao (phiếu đã giao)' : 'Ngày done'}</span>
            <span title={chua ? 'Bấm "Xóa" trong ô ngày để xem TẤT CẢ phần in chưa DONE (mọi ngày giao)' : undefined}>
              <DateRangePicker value={range} onChange={doiNgay} placeholder={chua ? 'Tất cả ngày' : 'Chọn ngày'} />
            </span>
          </div>
          <label className="flex cursor-pointer items-center gap-1.5 text-xs text-ink-soft"
            title="Phiếu HT-… do script dọn tồn (hệ thống tự chạy đến giao) — mặc định không lên danh sách">
            <input type="checkbox" checked={heThong} onChange={(e) => setHeThong(e.target.checked)} />
            Gồm hàng hệ thống tự chạy
          </label>
          {chua && (
            <label className="flex cursor-pointer items-center gap-1.5 text-xs text-ink-soft"
              title="Đã finish + đủ phiếu giao, chỉ còn SL giao < SLĐH — chờ TP Bán hàng bấm Duyệt ngoại lệ">
              <input type="checkbox" checked={chiChoDuyet} onChange={(e) => setChiChoDuyet(e.target.checked)} />
              Chỉ dòng chờ duyệt ngoại lệ ({fmtNum(soChoDuyet)})
            </label>
          )}
          <div className="ml-auto">
            <Button chiXemOk variant="secondary" icon="download" disabled={!viewItems.length || !!tienDo || dangXuat} onClick={xuatExcel}>
              {dangXuat ? 'Đang xuất…' : 'Xuất Excel'}
            </Button>
          </div>
        </div>

        <div className="mb-2 rounded-control border border-line bg-surface-muted/40 px-3 py-2 text-xs text-ink-soft">
          {chua ? (
            <>
              <b className="text-ink">{fmtNum(viewItems.length)}</b> code phần · SLĐH <b className="text-ink">{fmtNum(tong.sldh)}</b>
              {' '}· SL giao <b className="text-ink">{fmtNum(tong.giao)}</b>
              <span className="ml-2">· Có phiếu giao mà chưa DONE. DONE tự động khi: đã finish · đủ phiếu giao (mọi SL đạt OQC đã lên phiếu giao) · SL giao ≥ SLĐH — thiếu SL thì TP Bán hàng duyệt ngoại lệ.</span>
            </>
          ) : (
            <span className="flex flex-wrap items-center gap-x-5 gap-y-1">
              <DongTong nhan="MỤC TIÊU DONE DELIVERY" t={mucTieu} tone="bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300"
                giaiThich={`Phần in có đợt hạn giao ${fmtDMY(denNgay)} (như mục tiêu finish)`} />
              {ketQua && (
                <DongTong nhan="KẾT QUẢ DONE DELIVERY" t={ketQua} tone="bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
                  giaiThich="Các dòng đang xem · SL finish = Σ nhập kho · SL giao = Σ phiếu giao đã giao" />
              )}
            </span>
          )}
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
        </div>
        <FieldFilters fields={FILTER_FIELDS} values={filters} open={moLoc}
          onField={(k, v) => setFilters((s) => ({ ...s, [k]: v }))}
          onClear={() => { setFilters({}); setQ(''); }} />
        <ChipTabs tabs={FINISH_TABS} value={chip} counts={counts} onChange={setChip} />
        {tienDo && (
          <div className="mb-2 flex items-center gap-2 rounded-control border border-primary/20 bg-primary-wash/40 px-3 py-1.5 text-xs text-ink">
            <Spinner size={14} />
            Đang tải thêm phần in… {tienDo.xong}/{tienDo.tong} lượt — số dòng đang cộng dần, Excel mở khi tải xong
          </div>
        )}
      </div>

      <div className={`${trang ? BANG_TRANG : BANG_MODAL} overflow-auto rounded-control border border-line`}>
        {chua ? bangChua : bangDone}
      </div>

      <HuyLyDoModal muc={dongXacNhan} onClose={() => setDongXacNhan(null)} onXacNhan={xacNhan}
        tieuDe="Duyệt ngoại lệ — DONE DELIVERY (SL giao < SLĐH)" nhanNut="Duyệt ngoại lệ" kieuNut="primary" nhanLyDo="Ghi chú"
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
        hauQua="Phần in DONE DELIVERY ngay (DONE DELIVERY DUYỆT NGOẠI LỆ - SL GIAO <SLĐH). Admin hủy được ở module DONE." />

      <NhapDieuPhoiModal dong={dongDieuPhoi} onClose={() => setDongDieuPhoi(null)} onLuu={luuDp} />
      <LichSuDieuPhoiModal dong={dongLichSu} onClose={() => setDongLichSu(null)} tai={lichSuDieuPhoiDone} />

      <HuyLyDoModal muc={dongHuy} onClose={() => setDongHuy(null)} onXacNhan={huy}
        tieuDe="Hủy duyệt ngoại lệ DONE" nhanNut="Hủy duyệt" ghiChuErp=""
        moTa={(r) => <div><b>{r.ma_phan}</b> · {r.ten_khach_hang} · {r.ma_don_hang}</div>}
        hauQua="Phần in quay lại Chưa done (nếu SL giao vẫn < SLĐH) — cần TP Bán hàng duyệt lại." />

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
