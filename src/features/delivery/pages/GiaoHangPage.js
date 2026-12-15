import { useEffect, useState, useCallback, useMemo } from 'react';
import { useSelector } from 'react-redux';
import useSiSoLoc from '../../../hooks/useSiSoLoc';
import NghenListModal, { NghenButton } from '../../../components/common/NghenListModal';
import DoneDeliveryModal from '../components/DoneDeliveryModal';
import HangDau from '../../../components/layout/HangDau';
import MenuNut from '../../../components/common/MenuNut';
import DataTable from '../../../components/common/DataTable';
import Badge from '../../../components/common/Badge';
import Button from '../../../components/common/Button';
import Toast from '../../../components/common/Toast';
import HistoryPanel from '../../../components/common/HistoryPanel';
import DonePanel from '../../../components/common/DonePanel';
import ScanCollectModal from '../../../components/common/ScanCollectModal';
import Modal from '../../../components/common/Modal';
import useToast from '../../../hooks/useToast';
import useSocketReload from '../../../hooks/useSocketReload';
import usePermissions from '../../../hooks/usePermissions';
import useHuyLichSu from '../../../hooks/useHuyLichSu';
import useNow from '../../../hooks/useNow';
import { evalSla, slaRowClass } from '../../../utils/sla';
import useLyDoNghen from '../../../hooks/useLyDoNghen';
import { trangThaiSla } from '../../../utils/nghen';
import {
  listTemSanSang, createGiaoHang, donHangCuaTem, xemTruocPhieuGiao, listGiaoHang, nguoiLapPhieuGiao, getGiaoHang,
  listTemChoTich, tichTemGiao, traCuuTemTich, historyGiao, doneGiao, datGiaoHangTai, datKlgPhieu, huyPhieuGiao,
} from '../../../services/deliveryService';
import { Field, Textarea } from '../../../components/common/controls';
import DateRangePicker from '../../../components/common/DateRangePicker';
import { fmtNum, fmtDate, fmtDateTime, temCode, maTemNhan, laMaTemRieng, ngayLocalISO } from '../../../utils/format';
import exportCheckpointExcel, { moTaBoLoc } from '../../../utils/exportCheckpointExcel';
import HanGiaoCell from '../../../components/common/HanGiaoCell';
import exportPanelExcel from '../../../components/common/exportPanelExcel';
import GiaoHangPanel from '../components/GiaoHangPanel';
import PhieuGiaoXemTruoc from '../components/PhieuGiaoXemTruoc';
import TonKcsModal from '../components/TonKcsModal';
import TemDaTichChuaGiao from '../components/TemDaTichChuaGiao';
import exportBaoCaoGiaoHang from '../utils/exportBaoCaoGiaoHang';
import { printPhieuGiao, laHangRcs, klgSo } from '../utils/printPhieuGiao';
import TemJourneyPanel from '../../../components/common/TemJourneyPanel';
import Icon from '../../../components/common/Icon';
import { getTemHanhTrinh } from '../../../services/qualityService';
import CodePhanCongDoan, { CongDoanDuoiTem } from '../../../components/common/CodePhanCongDoan';

// ══════════════════════════════════════════════════════════════════════════════════════════════
// DANH SÁCH TEM GIAO (module Giao hàng) — luồng chốt 08/09/2026:
//
//   OQC đạt → *Hệ thống › Chờ GN tích* (hàng đợi) → BẤM "Tích tem" ở ĐÂY (quét, chỉ nhận tem đang
//   chờ tích) → tem vào bảng dưới → chọn tem → **IN PHIẾU = XÁC NHẬN GIAO LUÔN** → tem rời bảng,
//   sang sidebar "Đã hoàn thành". Lấy lại: *Hệ thống › Hủy lệnh xác nhận › Hủy phiếu giao*.
//
// ⚠⚠ IN = XÁC NHẬN GIAO (người dùng chốt): `createGiaoHang({ xacNhan: true })` cộng sổ cái
//   `sl_da_giao`, đẩy tem sang DONE_DELIVERY và bắn phiếu sang ERP trong CÙNG một lần bấm. Đừng
//   tách lại thành 2 bước — tem sẽ không rời bảng và người dùng tưởng bấm hụt.
// ⚠⚠ LUÔN TẠO PHIẾU TRƯỚC KHI IN, không in thẳng từ danh sách tem: phiếu mang SỐ PHIẾU (ERP cấp)
//   và là thứ dùng đối soát về sau — tờ giấy không số thì kho cầm ra cổng mà hệ thống không biết gì.
// ══════════════════════════════════════════════════════════════════════════════════════════════

// ⚠ Giống màn OQC (mig 091): TEM CON đã mang sẵn mã `17…` ⇒ hiện THẲNG; tem gốc / dữ liệu cũ mới
//   ghép tiền tố theo nguồn. Dùng `temCode()` chứ không nối chuỗi — mã ERP 12 số phải THAY 2 số đầu.
// ⚠⚠ TEM 13 GIA CÔNG cũng mang mã riêng `13…` (06/09/2026) và đi ở nguồn KCS ⇒ ghép `15` sẽ
//   biến nó thành mã KHÔNG có thật, in lên phiếu giao là quét không ra. `maTemNhan` chặn ca đó.
const maHien = (r, nguon) => maTemNhan(r.ma_tem, nguon === 'SUA' ? 17 : 15, null, r.la_tem_sua);

// Đầu trang GỌN (01/12/2026, cùng kiểu Xác nhận chạy): nút / ô thấp + chữ nhỏ ở laptop, lớn dần ở PC (2xl).
//   Ô nhập điện thoại giữ chữ 16px (`text-base`) — nhỏ hơn thì iOS tự phóng to khi chạm.
const NUT_GON = '!h-8 !gap-1.5 !px-2.5 !py-0 !text-xs whitespace-nowrap 2xl:!h-9 2xl:!px-3 2xl:!text-sm';
const O_GON = 'h-8 rounded-control border border-line bg-surface px-2.5 text-base text-ink outline-none focus:border-primary focus:ring-4 focus:ring-primary/10 md:text-xs 2xl:h-9 2xl:text-sm';
const NHAN_NHO = 'whitespace-nowrap text-[11px] text-ink-soft 2xl:text-xs';

// Mã quét được của 1 tem — khai ĐỦ biến thể tiền tố để `ScanCollectModal` khớp exact ngay lượt đầu.
// ⚠⚠ CHỈ sinh biến thể cho TEM GỐC (dãy `15`). Tem 17 (sửa đạt) và tem 13 (gia công về) mang mã
//   RIÊNG do ERP cấp — bịa biến thể `15…` từ chúng là tạo ra mã của DÃY KHÁC, có thể va vào tem thật
//   của lô khác rồi đưa nhầm hàng đi giao. (Cùng luật với `TichGiaoPage.maQuetCuaTem`.)
const maQuetCuaTem = (r) => {
  if (!r || !r.ma_tem) return [];
  const ma = String(r.ma_tem);
  if (r.la_tem_sua || laMaTemRieng(ma)) return [ma];
  return [...new Set([ma, ...[13, 15, 16, 17].map((p) => temCode(ma, p))].filter(Boolean))];
};

// SIDEBAR "ĐÃ HOÀN THÀNH" — CHI TIẾT TỪNG DÒNG PHIẾU (14/10/2026, người dùng yêu cầu thêm màu vải, kích vải, kích phim…):
// backend `doneGiaoByDate` trả `dong` (tem × nguồn) ⇒ đưa vào `phan_in_list` để DonePanel tách 1 dòng / tem (ô mức
// PHIẾU hợp nhất `merge`) + bộ lọc/tìm soi được từng dòng. Phiếu chỉ 1 dòng thì trải luôn trường của dòng đó lên phiếu
// (DonePanel không tách khi chỉ 1 dòng con). ⚠ Mức module — DonePanel giữ fetcher trong ref.
const chiTietPhieuGiao = (r) => {
  const dong = (Array.isArray(r.dong) ? r.dong : []).map((x) => ({ ...x, ma_tem_hien: maHien(x, x.nguon) }));
  return { ...r, ...(dong.length === 1 ? dong[0] : {}), phan_in_list: dong };
};
const doneGiaoChiTiet = async (ngay) => {
  const res = await doneGiao(ngay);
  return { ...res, data: (res.data || []).map(chiTietPhieuGiao) };
};
// Excel "Đã hoàn thành": 1 dòng / TEM của phiếu (lặp lại mã phiếu · khách · đơn · giờ · người).
const COT_EXCEL_DONE = [
  { header: 'Mã phiếu', width: 16, value: (r) => r.ma || '' },
  { header: 'Khách hàng', width: 14, value: (r) => r.ten_khach_hang || '' },
  { header: 'Đơn hàng', width: 18, value: (r) => r.ma_don_hang || '' },
  { header: 'Tem', width: 15, value: (r) => r.ma_tem_hien || '' },
  { header: 'Nguồn', width: 12, value: (r) => (r.la_tem_sua || r.nguon === 'SUA' ? 'Sửa (tem 17)' : `KCS (tem ${/^17/.test(r.ma_tem_hien || '') ? 17 : 15})`) },
  { header: 'Code phần', width: 24, value: (r) => r.ma_phan || '' },
  { header: 'Mã hàng', width: 20, value: (r) => r.ma_hang || '' },
  { header: 'Màu vải', width: 16, value: (r) => r.mau_vai || '' },
  { header: 'Kích vải', width: 12, value: (r) => r.kich_vai || '' },
  { header: 'Kích phim', width: 14, value: (r) => r.kich_phim || '' },
  { header: 'Chuyền', width: 14, value: (r) => r.ten_chuyen || r.ma_chuyen || '' },
  { header: 'Tính chất in', width: 12, value: (r) => r.tinh_chat_in || '' },
  { header: 'Hạn giao', width: 12, type: 'date', center: true, value: (r) => r.han_giao_hang || '' },
  { header: 'SL giao', width: 10, num: true, value: (r) => Number(r.so_luong_giao) || 0 },
  { header: 'Giờ giao', width: 11, center: true, value: (r) => (r.tg ? new Date(r.tg).toLocaleTimeString('vi-VN') : '') },
  { header: 'Người xác nhận', width: 20, value: (r) => r.nguoi || '' },
];
const xuatExcelDone = ({ rows, date }) => {
  const dong = rows.flatMap((p) => (p.phan_in_list && p.phan_in_list.length
    ? p.phan_in_list.map((x) => ({ ...p, ...x })) : [p]));
  return exportPanelExcel({
    cols: COT_EXCEL_DONE, rows: dong, title: 'PHIẾU GIAO ĐÃ HOÀN THÀNH — CHI TIẾT',
    subtitle: `Ngày ${date} · ${rows.length} phiếu · ${dong.length} dòng tem`, fileName: 'giao-hang-da-hoan-thanh',
  });
};

const FILTER_FIELDS = [
  { key: 'tem', label: 'Mã tem' },
  { key: 'khach', label: 'Khách hàng' },
  { key: 'don', label: 'Đơn hàng' },
  { key: 'maHang', label: 'Mã hàng' },
  { key: 'mauVai', label: 'Màu vải' },
  { key: 'kichVai', label: 'Kích vải' },
  { key: 'kichPhim', label: 'Kích phim' },
];
const FIELD_LABEL = { ...Object.fromEntries(FILTER_FIELDS.map((f) => [f.key, f.label])), ngayTu: 'Từ ngày', ngayDen: 'Đến ngày' };
const TT_PHIEU = {
  TAO: ['Chờ giao', 'warning'],
  DA_GIAO: ['Đã giao', 'success'],
  HUY: ['Đã hủy', 'danger'],
};
const badgePhieu = (v) => {
  const [ten, tone] = TT_PHIEU[v] || ['Chờ giao', 'warning'];
  return <Badge tone={tone}>{ten}</Badge>;
};

export default function GiaoHangPage() {
  const { can } = usePermissions();
  const { toast, show } = useToast();
  const now = useNow(1000);
  const canManage = can('DELIVERY_MANAGE');
  // Người BẤM IN (in lại phiếu của người khác thì đây mới là người cầm tờ giấy) — trường `nguoi_in`
  // của mẫu phiếu. ⚠ Lấy ở TRANG rồi truyền xuống: `printPhieuGiao` là util, không đọc redux store.
  // ⚠ User trong store là camelCase (`auth.service.toPublicUser`: hoTen/tenDangNhap) — đọc `ho_ten` là luôn rỗng.
  const nguoiIn = useSelector((s) => s.auth.user?.hoTen || s.auth.user?.tenDangNhap || '');

  const [tab, setTab] = useState('tem');           // 'tem' = tem chờ giao · 'phieu' = danh sách phiếu
  const [nghenOpen, setNghenOpen] = useState(false);
  const [doneDeliveryOpen, setDoneDeliveryOpen] = useState(false);
  const { hoiLyDoNghen, lyDoNghenModal } = useLyDoNghen({ maTrang: 'GH_TEM', trangThai: trangThaiSla });
  const [tems, setTems] = useState([]);
  const [choTich, setChoTich] = useState([]);      // tem đang ở *Chờ GN tích* — nguồn của modal quét
  const [phieus, setPhieus] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState({});
  const [sel, setSel] = useState(null);            // phiếu đang mở panel
  const [creating, setCreating] = useState(false);
  // Modal nhập "Giao hàng tại" trước khi in — `{ gop }` = kiểu in đang chờ, null = đóng.
  // ⚠ Địa điểm này lưu vào PHIẾU (mig 099) nên in lại vẫn ra đúng; bỏ trống vẫn in được bình thường.
  const [inForm, setInForm] = useState(null);
  const [giaoTai, setGiaoTai] = useState('');
  // Phiếu gom tem NHIỀU KHÁCH ⇒ người lập chọn khách đại diện (khách · đơn ở danh sách / phiếu in); cùng khách khác đơn thì
  //   KHÔNG hỏi (BE tự lấy đơn nhiều tem nhất — `delivery.service.donHienThi`).
  //   `donDs` = null đang tải · [] lỗi/không cần · mảng đơn của các tem đang chọn; `donChon` = id đơn đại diện của khách đã chọn.
  const [donDs, setDonDs] = useState([]);
  const [donChon, setDonChon] = useState('');
  // Dữ liệu phiếu XEM TRƯỚC lúc lập mới (BE dựng như phiếu thật, chưa ghi) — null đang tải · { loi } lỗi.
  const [ghMoi, setGhMoi] = useState(null);
  // KLG (kg/pcs) hàng RCS nhập lúc in — khóa: `_key` dòng chọn (tạo phiếu) · `giao_hang_tem.id` (in lại).
  const [klgMap, setKlgMap] = useState({});
  const [journey, setJourney] = useState(null);
  const [scanOpen, setScanOpen] = useState(false);
  const [selTich, setSelTich] = useState(() => new Set());
  const [tichBusy, setTichBusy] = useState(false);
  const [hisOpen, setHisOpen] = useState(false);
  const [doneOpen, setDoneOpen] = useState(false);
  const [range, setRange] = useState(() => ({ from: '', to: '' }));
  // NGÀY GIAO (= hạn giao sớm nhất của lệnh) — 14/10/2026. Lọc ở backend (`hanTu`/`hanDen`), là khoảng ngày ghi trên
  //   tiêu đề Excel "BÁO CÁO GIAO HÀNG".
  const [hanRange, setHanRange] = useState(() => ({ from: '', to: '' }));
  const [tonKcsOpen, setTonKcsOpen] = useState(false);
  const [filters, setFilters] = useState({});
  const [showFilters, setShowFilters] = useState(false);
  // Bộ lọc riêng của tab "Phiếu giao".
  const [pSearch, setPSearch] = useState('');
  const [pTrangThai, setPTrangThai] = useState('');
  // Mới vào: Ngày lập = HÔM NAY (15/12/2026, người dùng chốt); bấm ✕ ⇒ mọi ngày.
  const [pRange, setPRange] = useState(() => { const h = ngayLocalISO(new Date()); return { from: h, to: h }; });
  // Lọc theo NGƯỜI LẬP phiếu (id người dùng) — danh sách người lấy từ BE (ai từng lập phiếu), tải 1 lần.
  const [pNguoi, setPNguoi] = useState('');
  const [dsNguoiLap, setDsNguoiLap] = useState([]);
  useEffect(() => {
    nguoiLapPhieuGiao().then((r) => setDsNguoiLap(Array.isArray(r.data) ? r.data : [])).catch(() => setDsNguoiLap([]));
  }, []);

  // Dải "Theo dõi" (sĩ số) bám ô tìm + panel lọc của màn này.
  useSiSoLoc({ ...filters });

  const rangeKey = useMemo(
    () => `${range.from || ''}|${range.to || ''}|${hanRange.from || ''}|${hanRange.to || ''}`, [range, hanRange]
  );
  const filtersKey = useMemo(() => JSON.stringify(filters), [filters]);
  const activeFilters = useMemo(() => Object.entries(filters).filter(([, v]) => v), [filters]);
  const setField = (key, value) => setFilters((f) => ({ ...f, [key]: value }));
  const clearFilters = () => setFilters({});

  const pKey = useMemo(
    () => `${pSearch}|${pTrangThai}|${pNguoi}|${pRange.from || ''}|${pRange.to || ''}`, [pSearch, pTrangThai, pNguoi, pRange]
  );

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const params = {
        ...filters, ngayTu: range.from || undefined, ngayDen: range.to || undefined,
        hanTu: hanRange.from || undefined, hanDen: hanRange.to || undefined,
      };
      // ⚠ Danh sách "chờ tích" tải KÈM để modal quét khớp được ngay — nó là tập KHÁC (tem chưa tích),
      //   không phải bảng đang hiện. Lỗi ở nhánh này KHÔNG được chặn màn Giao ⇒ nuốt riêng.
      const [t, p] = await Promise.all([
        listTemSanSang(params),
        listGiaoHang({
          search: pSearch || undefined, trangThai: pTrangThai || undefined, nguoiTao: pNguoi || undefined,
          ngayTu: pRange.from || undefined, ngayDen: pRange.to || undefined,
        }),
      ]);
      setTems(t.data);
      setPhieus(p.data);
      try {
        const ct = await listTemChoTich({});
        setChoTich((ct.data && ct.data.items) || []);
      } catch { setChoTich([]); }
    } catch (e) {
      if (!silent) show(e.message || 'Lỗi tải', 'error');
    } finally {
      if (!silent) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rangeKey, filtersKey, pKey, show]);

  useEffect(() => { load(); }, [load]);

  // ⚠ Tải NGẦM khi có sự kiện realtime: `load(true)` bỏ qua spinner và KHÔNG xóa dòng đang tích.
  useSocketReload(['delivery:updated', 'quality:updated'], () => load(true));

  // NÚT "HỦY" Ở LỊCH SỬ PHIẾU GIAO (14/10/2026): nhập lý do ⇒ backend hủy phiếu (trả sổ cái tem về chờ giao) rồi báo
  // ERP hủy phiếu theo IDMES đã gửi. Mỗi phiếu có nhiều dòng lịch sử (tạo · xác nhận giao) ⇒ nút chỉ hiện ở dòng MỚI
  // NHẤT của phiếu còn hiệu lực (xem `extraColumns` của HistoryPanel bên dưới).
  const huyLs = useHuyLichSu({
    goiHuy: (r, ly) => huyPhieuGiao(r.id, ly),
    show,
    coQuyen: canManage,
    tieuDe: 'Hủy phiếu giao',
    moTa: (r) => <>Phiếu <b>{r.doi_tuong}</b>{r.chi_tiet ? <> · {r.chi_tiet}</> : null}</>,
    hauQua: 'Tem của phiếu quay lại danh sách chờ giao (vẫn giữ dấu đã tích).',
    baoXong: (r) => `Đã hủy phiếu giao ${r.doi_tuong || ''}`,
    sauKhiHuy: () => load(true),
  });

  const selectedList = useMemo(() => Object.values(selected), [selected]);
  // Dòng hàng RCS cần nhập KLG trong modal in: lúc TẠO lấy từ dòng đang chọn, lúc IN LẠI lấy từ phiếu.
  const dongRcs = !inForm ? [] : inForm.id
    ? (inForm.gh?.tems || []).filter((t) => laHangRcs(t.ma_hang))
      .map((t) => ({ key: t.id, ma: t.ma_tem, maHang: t.ma_hang, sl: Number(t.so_luong_giao) || 0 }))
    : selectedList.filter((x) => laHangRcs(x.row.ma_hang))
      .map((x) => ({ key: x.row._key, ma: x.row.ma_tem_display || x.row.ma_tem, maHang: x.row.ma_hang, sl: Number(x.qty) || 0 }));

  // TÁCH mỗi tem theo NGUỒN: KCS (15-) + Sửa (17-) — như màn OQC, KHÔNG gộp 1 dòng.
  // _key = tem_id + nguồn; con_src = SL còn giao của đúng nguồn đó.
  const displayRows = useMemo(() => {
    const out = [];
    (tems || []).forEach((r) => {
      const kcs = Number(r.con_giao_kcs);
      const sua = Number(r.con_giao_sua);
      if (r.con_giao_kcs == null && r.con_giao_sua == null) { // backend cũ chưa tách → 1 dòng tổng
        out.push({ ...r, _key: `${r.tem_id}-KCS`, nguon: 'KCS', con_src: Number(r.con_giao) || 0, ma_tem_display: r.ma_tem });
        return;
      }
      if (kcs > 0) out.push({ ...r, _key: `${r.tem_id}-KCS`, nguon: 'KCS', con_src: kcs, ma_tem_display: maHien(r, 'KCS'), la_sua: !!r.la_tem_sua });
      if (sua > 0) out.push({ ...r, _key: `${r.tem_id}-SUA`, nguon: 'SUA', con_src: sua, ma_tem_display: maHien(r, 'SUA'), la_sua: true });
    });
    return out;
  }, [tems]);

  // Mỗi dòng chọn = { row, qty } — qty = SL giao lần này (mặc định = còn giao nguồn đó).
  const toggle = (row) =>
    setSelected((s) => {
      const n = { ...s };
      if (n[row._key]) delete n[row._key]; else n[row._key] = { row, qty: Number(row.con_src) || 0 };
      return n;
    });
  const setQty = (key, v) => setSelected((s) => (s[key] ? { ...s, [key]: { ...s[key], qty: v } } : s));
  // Ô tích ở TIÊU ĐỀ = chọn/bỏ MỌI dòng đang hiện (mọi trang của bảng, sau bộ lọc) — 02/10/2026.
  // Dòng đã chọn từ trước GIỮ NGUYÊN "SL giao lần này" đã sửa; dòng mới chọn lấy mặc định = còn giao.
  const allSelected = displayRows.length > 0 && displayRows.every((r) => selected[r._key]);
  const someSelected = !allSelected && displayRows.some((r) => selected[r._key]);
  const toggleAll = () => setSelected((s) => {
    if (allSelected) return {};
    const n = { ...s };
    displayRows.forEach((r) => { if (!n[r._key]) n[r._key] = { row: r, qty: Number(r.con_src) || 0 }; });
    return n;
  });

  // ─── IN PHIẾU = TẠO PHIẾU + XÁC NHẬN GIAO + IN ────────────────────────────────────────────
  // `gop`: false = in CHI TIẾT (1 dòng/tem) · true = in GỘP theo code phần.
  // Mở modal in phiếu MỚI: tải đơn hàng của các tem đang chọn (BE — lệnh gộp có thể trải nhiều đơn, bảng không đủ biết).
  const moInMoi = async (gop) => {
    setGiaoTai(''); setKlgMap({}); setDonChon(''); setDonDs(null); setGhMoi(null); setInForm({ gop });
    try {
      const r = await donHangCuaTem([...new Set(selectedList.map((x) => x.row.tem_id))]);
      setDonDs(Array.isArray(r.data) ? r.data : []);
    } catch (e) {
      setDonDs([]);
      show(`${e.message || 'Không tải được đơn hàng của tem'} — phiếu vẫn lập được, chỉ không chọn được đơn hiển thị`, 'error');
    }
  };
  // Gom đơn theo KHÁCH (đơn nhiều tem nhất đứng đầu mỗi khách — BE đã xếp `so_tem` giảm dần) ⇒ chỉ hỏi khi ≥ 2 khách.
  //   Số tem của khách đếm KHÔNG TRÙNG (`tem_ids`): tem của lệnh gộp trải 2 đơn có mặt ở cả 2 đơn.
  const khachDs = useMemo(() => {
    const m = new Map();
    (Array.isArray(donDs) ? donDs : []).forEach((d) => {
      const k = String(d.khach_hang_id ?? '');
      if (!m.has(k)) m.set(k, { khoa: k, ten: d.ten_khach_hang, dons: [], tem: new Set() });
      const g = m.get(k); g.dons.push(d);
      (d.tem_ids || []).forEach((id) => g.tem.add(String(id)));
    });
    return [...m.values()].map((g) => ({ ...g, soTem: g.tem.size || g.dons[0].so_tem }));
  }, [donDs]);
  const canChonDon = !inForm?.id && khachDs.length >= 2;

  // Tải dữ liệu xem trước phiếu MỚI: mở modal · đổi khách đại diện (đầu phiếu đổi theo). Tem/SL không đổi khi modal mở.
  const itemsXem = useMemo(() => selectedList.map((x) => ({ temId: x.row.tem_id, nguon: x.row.nguon, soLuong: Number(x.qty) || 0 })), [selectedList]);
  useEffect(() => {
    if (!inForm || inForm.id || donDs === null || !itemsXem.length) return undefined;
    let huy = false;
    xemTruocPhieuGiao({ items: itemsXem, ...(canChonDon && donChon ? { donHangId: donChon } : {}) })
      .then((r) => { if (!huy) setGhMoi(r.data); })
      .catch((e) => { if (!huy) setGhMoi({ loi: e.message || 'Không tải được dữ liệu xem trước' }); });
    return () => { huy = true; };
  }, [inForm, donDs, donChon, canChonDon, itemsXem]);
  // Phiếu đưa vào khung xem trước = dữ liệu phiếu + ô đang gõ (Giao hàng tại · KLG). ⚠ `useMemo`: trang vẽ lại mỗi giây
  //   (`useNow`), object mới mỗi lần sẽ làm khung dựng lại phiếu liên tục.
  //   KLG: lập mới khóa theo `_key` dòng chọn (= `id` dòng xem trước `<tem_id>-<nguon>`) · in lại theo `giao_hang_tem.id`.
  const ghXem = useMemo(() => {
    if (!inForm) return null;
    const goc = inForm.id ? inForm.gh : ghMoi;
    if (!goc || goc.loi) return null;
    return {
      ...goc, ...(inForm.id ? {} : { ma_phieu_giao: '(số cấp khi lưu)' }), giao_hang_tai: (giaoTai || '').trim(),
      tems: (goc.tems || []).map((t) => (laHangRcs(t.ma_hang) ? { ...t, klg: klgSo(klgMap[t.id]) } : t)),
    };
  }, [inForm, ghMoi, giaoTai, klgMap]);

  const doInPhieu = async (gop, giaoHangTai = '', donHangId = '') => {
    // Tem quá SLA ⇒ nhập lý do nghẽn trước khi xác nhận giao (mig 106).
    if (!(await hoiLyDoNghen(selectedList.map((x) => x.row)))) return;
    setCreating(true);
    try {
      const items = selectedList.map((x) => ({
        temId: x.row.tem_id, nguon: x.row.nguon, soLuong: Number(x.qty) || null,
        // Hàng RCS: KLG lưu vào dòng phiếu (mig 102) ⇒ in lại ra đúng số.
        ...(laHangRcs(x.row.ma_hang) && klgSo(klgMap[x.row._key]) != null ? { klg: klgSo(klgMap[x.row._key]) } : {}),
      }));
      // `giaoHangTai` lưu vào CHÍNH phiếu (mig 099) ⇒ in lại từ sidebar vẫn ra đúng địa điểm.
      // ⚠ Thiếu migration thì backend tự bỏ qua trường này, phiếu vẫn lập bình thường.
      const r = await createGiaoHang({ items, xacNhan: true, giaoHangTai, ...(donHangId ? { donHangId } : {}) });
      show(`Đã tạo & xác nhận giao phiếu ${r.data.ma_phieu_giao}`);
      setSelected({});
      load();
      // In sau khi chốt — popup bị chặn thì báo Toast, KHÔNG được nuốt (phiếu đã chốt rồi, người dùng
      // phải biết là chỉ thiếu bước in để còn vào "Đã hoàn thành" bấm In lại).
      // ⚠ `printPhieuGiao` là ASYNC (phải hỏi mẫu đã gắn) ⇒ BẮT BUỘC `await`, thiếu thì lỗi rơi vào
      //   promise và khối catch đồng bộ không bắt được.
      try { await printPhieuGiao(r.data, { gop, nguoiIn }); }
      catch (e) { show(`${e.message} — phiếu ${r.data.ma_phieu_giao} đã chốt, vào "Đã hoàn thành" để in lại`, 'error'); }
    } catch (e) {
      show(e.message || 'Tạo phiếu thất bại', 'error');
    } finally {
      setCreating(false);
    }
  };

  // IN LẠI phiếu đã có (sidebar Lịch sử / Đã hoàn thành / tab Phiếu giao).
  // ⚠ Phải tải lại chi tiết phiếu: bảng chỉ có dòng tóm tắt, không có danh sách tem để dựng phiếu.
  // ⚠⚠ KHÔNG in ngay mà MỞ MODAL hỏi "Giao hàng tại" y như lúc tạo phiếu (người dùng chốt 20/09/2026):
  //   in lại thường là in cho chuyến đi thật, mà nơi giao có thể khác lúc lập. Ô đổ SẴN giá trị đang
  //   lưu của phiếu ⇒ không sửa gì thì bấm in là xong, đúng như trước.
  const inLaiPhieu = async (id, gop) => {
    try {
      const r = await getGiaoHang(id);
      setGiaoTai(r.data.giao_hang_tai || '');
      setKlgMap(Object.fromEntries((r.data.tems || []).filter((t) => laHangRcs(t.ma_hang))
        .map((t) => [t.id, t.klg != null ? String(Number(t.klg)) : ''])));
      setInForm({ gop, id, gh: r.data });
    } catch (e) {
      show(e.message || 'Không mở được phiếu để in lại', 'error');
    }
  };

  // Bấm nút in trong modal: (1) địa điểm có đổi ⇒ GHI ĐÈ vào phiếu trước · (2) rồi mới in.
  // ⚠⚠ Lưu hỏng thì DỪNG, KHÔNG in: in ra tờ mang địa điểm CŨ trong khi người dùng vừa gõ địa điểm
  //   mới là kiểu sai âm thầm khó phát hiện nhất (họ tin vào thứ mình vừa nhập).
  const doInLai = async () => {
    const { id, gop, gh } = inForm;
    const cu = gh.giao_hang_tai || '';
    const moi = (giaoTai || '').trim();
    setCreating(true);
    try {
      let phieu = gh;
      if (moi !== cu) {
        await datGiaoHangTai(id, moi);
        phieu = { ...gh, giao_hang_tai: moi };
      }
      // KLG hàng RCS đổi ⇒ ghi đè vào phiếu trước khi in (cùng luật "Giao hàng tại").
      const doiKlg = (gh.tems || []).filter((t) => laHangRcs(t.ma_hang)
        && klgSo(klgMap[t.id]) !== (t.klg != null ? Number(t.klg) : null));
      if (doiKlg.length) {
        await datKlgPhieu(id, doiKlg.map((t) => ({ id: t.id, klg: klgSo(klgMap[t.id]) })));
        phieu = { ...phieu, tems: (phieu.tems || []).map((t) => (laHangRcs(t.ma_hang) ? { ...t, klg: klgSo(klgMap[t.id]) } : t)) };
      }
      setInForm(null);
      await printPhieuGiao(phieu, { gop, nguoiIn });
      if (moi !== cu || doiKlg.length) load();   // bảng/panel đang mở hiện lại dữ liệu mới
    } catch (e) {
      show(e.message || 'Không in lại được phiếu', 'error');
    } finally {
      setCreating(false);
    }
  };

  // ⚠ GỌI BẰNG HÀM (`{nutInLai(id)}`), KHÔNG khai component lồng rồi dùng `<NutInLai/>`: màn này chạy
  //   `useNow(1000)` nên re-render MỖI GIÂY — component lồng có TYPE mới mỗi lần ⇒ React unmount +
  //   mount lại toàn bộ nút (bẫy "Flicker" đã ghi ở CLAUDE.md §9).
  const nutInLai = (id) => (
    <div className="flex justify-end gap-1">
      <Button variant="ghost" className="px-2 py-1 text-xs" onClick={() => inLaiPhieu(id, false)}>In chi tiết</Button>
      <Button variant="ghost" className="px-2 py-1 text-xs" onClick={() => inLaiPhieu(id, true)}>In gộp</Button>
    </div>
  );

  // ─── TÍCH TEM (modal quét) ────────────────────────────────────────────────────────────────
  const toggleTich = (r) => setSelTich((s) => {
    const n = new Set(s);
    if (n.has(r.tem_id)) n.delete(r.tem_id); else n.add(r.tem_id);
    return n;
  });

  const doTich = async () => {
    const ids = [...selTich];
    if (!ids.length) return;
    setTichBusy(true);
    try {
      const res = await tichTemGiao(ids);
      const d = res.data || {};
      show(d.bo_qua
        ? `Đã tích ${d.da_tich} tem · bỏ qua ${d.bo_qua} (đã tích trước đó hoặc không còn chờ giao)`
        : `Đã tích ${d.da_tich} tem — đã vào danh sách tem giao`);
      setSelTich(new Set());
      setScanOpen(false);
      load();
    } catch (e) { show(e.message || 'Tích tem thất bại', 'error'); } finally { setTichBusy(false); }
  };

  // Quét trượt hẳn → hỏi backend VÌ SAO (chưa OQC / đã tích rồi / đã giao hết / dữ liệu cũ) thay vì
  // để người quét đoán là máy hỏng.
  const giaiThichQuetTruot = async (raw) => {
    try { return (await traCuuTemTich(raw)).data.mo_ta || null; } catch { return null; }
  };

  // ─── XUẤT EXCEL ───────────────────────────────────────────────────────────────────────────
  // ⚠ Mỗi tab xuất ĐÚNG tập đang hiện của nó: tab "Tem chờ giao" dùng `displayRows` (1 tem TÁCH 2
  //   dòng theo nguồn KCS/Sửa — giống hệt bảng và nút Nghẽn), tab "Phiếu giao" dùng `phieus`.
  //   Lấy `tems` cho tab đầu là ra ÍT dòng hơn bảng; gộp 2 tab vào 1 nút thì cột của 2 tập khác hẳn nhau.
  // ⚠ 14/10/2026: Excel tab "Tem chờ giao" theo ĐÚNG khuôn "BÁO CÁO GIAO HÀNG" người dùng gửi (16 cột Muc…sophu,
  //   `utils/exportBaoCaoGiaoHang.js`); khoảng ngày trên tiêu đề = bộ lọc "Ngày giao". Bộ cột cũ không còn dùng.
  const doExcelTem = async () => {
    try {
      await exportBaoCaoGiaoHang(displayRows, { tuNgay: hanRange.from || '', denNgay: hanRange.to || '' });
    } catch (e) { show(e.message || 'Xuất Excel thất bại', 'error'); }
  };

  const doExcelPhieu = () => exportCheckpointExcel({
    cols: [
      { header: 'Mã phiếu', width: 18, value: (r) => (r.ma_phieu_giao == null ? '' : String(r.ma_phieu_giao)) },
      { header: 'Trạng thái', width: 13, value: (r) => (TT_PHIEU[r.trang_thai] || ['Chờ giao'])[0] },
      { header: 'Khách hàng', width: 18, value: (r) => (r.ten_khach_hang == null ? '' : String(r.ten_khach_hang)) },
      { header: 'Đơn hàng', width: 18, value: (r) => (r.ma_don_hang == null ? '' : String(r.ma_don_hang)) },
      { header: 'Số tem', width: 10, num: true, value: (r) => (r.so_tem == null ? null : Number(r.so_tem)) },
      { header: 'Tổng SL', width: 12, num: true, value: (r) => (r.tong_sl == null ? null : Number(r.tong_sl)) },
      { header: 'Giờ lập', width: 18, center: true,
        value: (r) => (r.created_date ? new Date(r.created_date).toLocaleString('vi-VN') : '') },
      { header: 'Người lập', width: 18, value: (r) => (r.nguoi_tao == null ? '' : String(r.nguoi_tao)) },
      { header: 'Ngày giao', width: 13, type: 'date', center: true, value: (r) => r.ngay_giao },
    ],
    rows: phieus,
    title: 'Giao hàng — danh sách phiếu giao',
    fileName: 'giao-hang-phieu',
    moTaLoc: moTaBoLoc({
      'tìm kiếm': pSearch,
      'trạng thái': pTrangThai ? (TT_PHIEU[pTrangThai] || [pTrangThai])[0] : '',
      'người lập': pNguoi ? ((dsNguoiLap.find((n) => n.id === pNguoi) || {}).ho_ten || '') : '',
      'ngày lập': [pRange.from, pRange.to].filter(Boolean).join(' → '),
    }),
  });

  const temCols = [
    { key: 'sel', className: 'w-10', selection: true,
      header: (
        <input type="checkbox" aria-label="Chọn tất cả tem" checked={allSelected}
          ref={(el) => { if (el) el.indeterminate = someSelected; }}
          onChange={toggleAll} disabled={!displayRows.length}
          className="h-4 w-4 rounded border-line text-primary focus:ring-primary" />
      ),
      render: (r) => (
      <input type="checkbox" checked={!!selected[r._key]} onChange={() => toggle(r)}
        className="h-4 w-4 rounded border-line text-primary focus:ring-primary" />
    ) },
    // ⚠ 01/12/2026 (người dùng: "bảng chỉ thấy 2 tem"): bỏ cột Nguồn (2 số đầu mã tem đã nói 15/17) · Code phần · Người
    //   tích · nút Hành trình ⇒ bấm dòng mở "Chi tiết tem" (`TemChiTiet`: các trường đó + hành trình).
    { key: 'ma_tem', header: 'Tem', className: 'whitespace-nowrap', render: (r) => (
      <div><Badge tone={r.nguon === 'SUA' ? 'warning' : 'info'}>{r.ma_tem_display || r.ma_tem}</Badge><CongDoanDuoiTem r={r} /></div>) },
    { key: 'khach_don', header: 'Khách hàng · Đơn hàng', render: (r) => (
      <div className="leading-tight">
        <div className="font-medium text-ink">{r.khach_list || '—'}</div>
        <div className="text-xs text-ink-soft">{r.don_list || '—'}</div>
      </div>
    ) },
    { key: 'ma_hang', header: 'Mã hàng', render: (r) => r.ma_hang || '—' },
    { key: 'mau_kich', header: 'Màu · Kích (vải/phim)', render: (r) => (
      <div className="leading-tight">
        <div className="text-ink">{r.mau_vai || '—'}</div>
        <div className="text-xs text-ink-soft">{[r.kich_vai, r.kich_phim].filter(Boolean).join(' · ') || '—'}</div>
      </div>
    ) },
    // Nhà gia công (ERP NGC, mig 072) — theo đợt nhận vải, BE gộp DISTINCT theo lệnh của tem.
    { key: 'nha_gia_cong', header: 'Nhà gia công', render: (r) => r.nha_gia_cong || '—' },
    { key: 'han_giao_hang', header: 'Ngày giao', className: 'whitespace-nowrap', render: (r) => <HanGiaoCell value={r.han_giao_hang} /> },
    { key: 'so_luong', header: 'SL in', className: 'text-right tabular-nums', render: (r) => fmtNum(r.so_luong) },
    { key: 'con_src', header: 'Còn giao', className: 'text-right tabular-nums font-medium text-primary', render: (r) => fmtNum(r.con_src) },
    { key: 'giao_qty', header: 'SL giao lần này', className: 'w-28', render: (r) => (
      selected[r._key] ? (
        <input type="number" min="1" max={r.con_src} value={selected[r._key].qty}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => setQty(r._key, e.target.value)}
          className="h-7 w-full rounded-input border border-line bg-surface px-2 text-right text-base tabular-nums outline-none focus:border-primary md:text-xs 2xl:text-sm" />
      ) : <span className="text-ink-soft">—</span>
    ) },
  ];

  // "Chi tiết tem" (bấm dòng) — các trường đã bỏ khỏi bảng, đặt trên hành trình của tem. Gọi bằng hàm (trang re-render mỗi
  //   giây vì `useNow`, component lồng sẽ mount lại liên tục — bẫy §9 CLAUDE.md).
  const temChiTiet = (r) => {
    const o = (nhan, giaTri) => (
      <div className="min-w-0">
        <dt className="text-[11px] font-medium uppercase tracking-wide text-ink-soft">{nhan}</dt>
        <dd className="mt-0.5 break-words text-sm text-ink">{giaTri || '—'}</dd>
      </div>
    );
    return (
      <div className="mb-4">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-control border border-line bg-surface-muted/40 p-3">
          {o('Nguồn', r.la_sua || r.nguon === 'SUA' ? 'Sửa (tem 17)' : 'KCS (tem 15)')}
          {o('Ngày giao', <HanGiaoCell value={r.han_giao_hang} />)}
          {o('Khách hàng', r.khach_list)}
          {o('Đơn hàng', r.don_list)}
          {o('Mã hàng', r.ma_hang)}
          {o('Code phần', r.phan_list
            ? <CodePhanCongDoan ma={r.phan_list} luong={r.luong_sx} gd={r.giai_doan} pa={r.phuong_an_in} muiTen={false} /> : null)}
          {o('Màu vải', r.mau_vai)}
          {o('Kích vải · Kích phim', [r.kich_vai, r.kich_phim].filter(Boolean).join(' · '))}
          {o('Nhà gia công', r.nha_gia_cong)}
          {o('Người tích', r.nguoi_tich_giao
            ? <>{r.nguoi_tich_giao}{r.tg_tich_giao && <span className="text-ink-soft"> · {fmtDateTime(r.tg_tich_giao)}</span>}</> : null)}
          {o('SL in', fmtNum(r.so_luong))}
          {o('Còn giao (nguồn này)', <span className="font-semibold text-primary">{fmtNum(r.con_src)}</span>)}
        </dl>
        <h4 className="mt-4 text-sm font-semibold text-ink">Hành trình</h4>
      </div>
    );
  };

  const phieuCols = [
    { key: 'ma_phieu_giao', header: 'Mã phiếu', render: (r) => <Badge tone="info">{r.ma_phieu_giao}</Badge> },
    { key: 'trang_thai', header: 'Trạng thái', render: (r) => badgePhieu(r.trang_thai) },
    { key: 'khach_don', header: 'Khách hàng · Đơn hàng', render: (r) => (
      <div className="leading-tight">
        <div className="font-medium text-ink">{r.ten_khach_hang || '—'}</div>
        <div className="text-xs text-ink-soft">{r.ma_don_hang || '—'}</div>
      </div>
    ) },
    { key: 'so_tem', header: 'Số tem', className: 'text-right' },
    { key: 'tong_sl', header: 'Tổng SL', className: 'text-right tabular-nums', render: (r) => fmtNum(r.tong_sl) },
    { key: 'created_date', header: 'Giờ lập', render: (r) => <span className="whitespace-nowrap">{fmtDateTime(r.created_date)}</span> },
    { key: 'nguoi_tao', header: 'Người lập', render: (r) => r.nguoi_tao || '—' },
    { key: 'ngay_giao', header: 'Ngày giao', render: (r) => fmtDate(r.ngay_giao) },
    { key: 'in', header: '', className: 'text-right', render: (r) => (
      <div onClick={(e) => e.stopPropagation()}>{nutInLai(r.id)}</div>
    ) },
  ];

  // Cột "Đã hoàn thành": 1 PHIẾU đã xác nhận giao trong ngày, tách 1 dòng / TEM (cột `merge` = mức phiếu, hợp nhất).
  // Cột chi tiết (14/10/2026): Tem · Code phần · Mã hàng · Màu vải · Kích vải · Kích phim · Tính chất in · SL giao.
  const doneCols = [
    { key: 'ma', header: 'Mã phiếu', merge: true, className: 'whitespace-nowrap', render: (r) => <Badge tone="info">{r.ma}</Badge> },
    { key: 'ten_khach_hang', header: 'Khách hàng', merge: true, render: (r) => r.ten_khach_hang || '—' },
    { key: 'ma_don_hang', header: 'Đơn hàng', merge: true, render: (r) => r.ma_don_hang || '—' },
    { key: 'ma_tem_hien', header: 'Tem', className: 'whitespace-nowrap', render: (r) => (r.ma_tem_hien
      ? <div><Badge tone={r.la_tem_sua || r.nguon === 'SUA' ? 'warning' : 'default'}>{r.ma_tem_hien}</Badge><CongDoanDuoiTem r={r} /></div> : '—') },
    { key: 'ma_phan', header: 'Code phần', className: 'whitespace-nowrap', render: (r) => r.ma_phan || '—' },
    { key: 'ma_hang', header: 'Mã hàng', render: (r) => r.ma_hang || '—' },
    { key: 'mau_vai', header: 'Màu vải', render: (r) => r.mau_vai || '—' },
    { key: 'kich_vai', header: 'Kích vải', render: (r) => r.kich_vai || '—' },
    { key: 'kich_phim', header: 'Kích phim', render: (r) => r.kich_phim || '—' },
    { key: 'tinh_chat_in', header: 'Tính chất in', render: (r) => r.tinh_chat_in || '—' },
    { key: 'ten_chuyen', header: 'Chuyền', render: (r) => r.ten_chuyen || r.ma_chuyen || '—' },
    { key: 'so_luong_giao', header: 'SL giao', className: 'text-right tabular-nums', render: (r) => (r.so_luong_giao != null ? fmtNum(r.so_luong_giao) : '—') },
    { key: 'so_tem', header: 'Số tem', merge: true, className: 'text-right tabular-nums' },
    { key: 'so_luong', header: 'Tổng SL giao', merge: true, className: 'text-right tabular-nums', render: (r) => fmtNum(r.so_luong) },
    { key: 'tg', header: 'Giờ giao', merge: true, className: 'whitespace-nowrap', render: (r) => (r.tg ? new Date(r.tg).toLocaleTimeString('vi-VN') : '—') },
    { key: 'nguoi', header: 'Người xác nhận', merge: true, render: (r) => r.nguoi || '—' },
    { key: 'in', header: '', merge: true, className: 'text-right', render: (r) => nutInLai(r.id) },
  ];

  // Dòng đang mở "Chi tiết tem" — đọc lại từ bảng mới nhất (socket tải ngầm) để số không cũ; tem rời bảng ⇒ giữ bản đã mở.
  const temDangMo = journey ? (displayRows.find((r) => r._key === journey._key) || journey) : null;
  const xoaNho = (onClick, nhan) => (
    <button type="button" onClick={onClick} className="shrink-0 text-ink-soft hover:text-danger" aria-label={nhan}>
      <Icon name="x" size={13} />
    </button>
  );
  const nutTab = ([k, ten, n]) => (
    <button key={k} type="button" onClick={() => setTab(k)}
      className={`whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold transition 2xl:text-sm ${tab === k
        ? 'bg-primary text-white shadow-sm' : 'text-ink-soft hover:bg-surface-muted'}`}>
      {ten} ({fmtNum(n)})
    </button>
  );

  return (
    <div>
      {/* ⚠⚠ BỐ CỤC GỌN (01/12/2026, người dùng: "nút và lọc chiếm không gian quá, bảng chỉ thấy 2 tem") — cùng kiểu
            Xác nhận chạy: hàng 1 = ô tìm của tab đang mở + Tích tem + Tồn từ KCS · Đã hoàn thành · Lịch sử, THẲNG HÀNG dải
            sĩ số (`HangDau`; dưới xl 3 nút cuối gom vào menu) · hàng 2 = tiêu đề + 2 tab + Nghẽn + DONE | lọc ngày · Bộ lọc
            · Excel (bám TAB đang mở — 2 tab là 2 tập dữ liệu khác hẳn nhau). Nút / chữ nhỏ ở laptop, lớn dần ở PC (2xl).
            · Tồn từ KCS = tem đã kiểm phẩm mà chưa giao — Chờ sửa · Chờ OQC · Chờ GN tích · Chờ giao. */}
      <HangDau>
        {/* Ô MÃ TEM ở ngoài trang (tra theo mã tem là thao tác thường xuyên nhất) — vẫn ghi vào CHÍNH `filters.tem` nên
            backend + chip + "Xóa lọc" không đổi; panel Bộ lọc ẩn ô này. Tab Phiếu giao: ô tìm phiếu. */}
        <div className="relative min-w-0 flex-1 md:max-w-xs 2xl:max-w-sm">
          <Icon name={tab === 'tem' ? 'scan-line' : 'search'} size={15}
            className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-soft" />
          {tab === 'tem' ? (
            <input value={filters.tem || ''} onChange={(e) => setField('tem', e.target.value)}
              placeholder="Mã tem (quét hoặc gõ)..." aria-label="Lọc theo mã tem" className={`${O_GON} w-full pl-8 pr-7`} />
          ) : (
            <input value={pSearch} onChange={(e) => setPSearch(e.target.value)} aria-label="Tìm phiếu giao"
              placeholder="Tìm mã phiếu / khách / đơn / mã tem / code phần..." className={`${O_GON} w-full pl-8 pr-7`} />
          )}
          {(tab === 'tem' ? filters.tem : pSearch) && (
            <span className="absolute right-2 top-1/2 -translate-y-1/2">
              {xoaNho(() => (tab === 'tem' ? setField('tem', '') : setPSearch('')), 'Xóa ô tìm')}
            </span>
          )}
        </div>
        {canManage && (
          <Button variant="secondary" icon="scan-line" className={NUT_GON}
            onClick={() => { setSelTich(new Set()); setScanOpen(true); }}>
            Tích tem ({fmtNum(choTich.length)})
          </Button>
        )}
        <span className="hidden xl:contents">
          <Button chiXemOk variant="secondary" icon="package" className={NUT_GON} onClick={() => setTonKcsOpen(true)}>Tồn từ KCS</Button>
          <Button chiXemOk variant="ghost" icon="check" className={NUT_GON} onClick={() => setDoneOpen(true)}>Đã hoàn thành</Button>
          <Button chiXemOk variant="ghost" icon="history" className={NUT_GON} onClick={() => setHisOpen(true)}>Lịch sử</Button>
        </span>
        <MenuNut gon className="xl:hidden" nhom={[
          { muc: [
            { ten: 'Tồn từ KCS', icon: 'package', chiXemOk: true, onClick: () => setTonKcsOpen(true) },
            { ten: 'Đã hoàn thành', icon: 'check', chiXemOk: true, onClick: () => setDoneOpen(true) },
            { ten: 'Lịch sử', icon: 'history', chiXemOk: true, onClick: () => setHisOpen(true) },
          ] },
        ]} />
      </HangDau>

      {/* Hàng 2: tiêu đề + 2 tab + Nghẽn + DONE (trái) · lọc của tab đang mở + Excel (phải). */}
      <div className="mb-2 flex flex-col gap-2 md:flex-row md:flex-wrap md:items-center">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <h1 className="whitespace-nowrap text-base font-bold text-ink lg:text-[17px] 2xl:text-xl"
            title="Tem đã được bán hàng tích ở Hệ thống › Chờ GN tích — chọn tem rồi IN PHIẾU (in = xác nhận giao)">
            Danh sách tem giao
          </h1>
          <span className="inline-flex rounded-full border border-line bg-surface p-0.5">
            {[['tem', 'Tem chờ giao', displayRows.length], ['phieu', 'Phiếu giao', phieus.length]].map(nutTab)}
          </span>
          {/* ⚠ Màn này dùng `displayRows` (1 tem TÁCH 2 dòng theo nguồn KCS/Sửa), không phải `tems` —
              phải đúng tập đang hiện trên bảng thì số trên nút mới khớp số hàng đỏ. */}
          <NghenButton rows={displayRows} trangThai={(r) => evalSla(r.tg_vao, r.sla_phut, r.canh_bao_truoc_phut, now).status}
            onClick={() => setNghenOpen(true)} className={NUT_GON} />
          {/* CHƯA done theo phần in + Xác nhận DONE (mig 140: danh sách ĐÃ done ở module DONE). */}
          <Button chiXemOk variant="secondary" icon="check" className={NUT_GON} onClick={() => setDoneDeliveryOpen(true)}>Chưa DONE</Button>
        </div>
        {/* Điện thoại: 1 dải cuộn ngang (lịch ngày nổi `fixed` nên không bị dải cắt). */}
        <div className="-mx-1 flex items-center gap-1.5 overflow-x-auto px-1 pb-1 max-md:[&>*]:shrink-0 md:mx-0 md:ml-auto md:overflow-visible md:px-0 md:pb-0">
          {tab === 'tem' ? (
            <>
              <span className={NHAN_NHO}>Ngày in</span>
              <DateRangePicker gon value={range} onChange={setRange} placeholder="Ngày in tem" />
              {(range.from || range.to) && xoaNho(() => setRange({ from: '', to: '' }), 'Bỏ lọc ngày in tem')}
              {/* NGÀY GIAO = hạn giao sớm nhất của lệnh — cũng là khoảng ngày trên Excel "BÁO CÁO GIAO HÀNG". */}
              <span className={`${NHAN_NHO} ml-1`}>Ngày giao</span>
              <DateRangePicker gon value={hanRange} onChange={setHanRange} placeholder="Hạn giao" />
              {(hanRange.from || hanRange.to) && xoaNho(() => setHanRange({ from: '', to: '' }), 'Bỏ lọc ngày giao')}
              <Button chiXemOk variant={showFilters || activeFilters.length ? 'secondary' : 'ghost'} icon="filter"
                className={NUT_GON} onClick={() => setShowFilters((v) => !v)}>
                Bộ lọc{activeFilters.length ? ` (${activeFilters.length})` : ''}
              </Button>
            </>
          ) : (
            <>
              <select value={pTrangThai} onChange={(e) => setPTrangThai(e.target.value)} aria-label="Trạng thái phiếu"
                className={`${O_GON} pr-7`}>
                <option value="">Mọi trạng thái</option>
                <option value="TAO">Chờ giao</option>
                <option value="DA_GIAO">Đã giao</option>
                <option value="HUY">Đã hủy</option>
              </select>
              <select value={pNguoi} onChange={(e) => setPNguoi(e.target.value)} aria-label="Người lập phiếu"
                className={`${O_GON} max-w-[12rem] pr-7`}>
                <option value="">Mọi người lập</option>
                {dsNguoiLap.map((n) => <option key={n.id} value={n.id}>{n.ho_ten || n.ten_dang_nhap} ({fmtNum(n.so_phieu)})</option>)}
              </select>
              <span className={`${NHAN_NHO} ml-1`}>Ngày lập</span>
              <DateRangePicker gon value={pRange} onChange={setPRange} placeholder="Ngày lập phiếu" />
              {(pRange.from || pRange.to) && xoaNho(() => setPRange({ from: '', to: '' }), 'Bỏ lọc ngày lập')}
            </>
          )}
          <Button chiXemOk variant="secondary" icon="download" className={NUT_GON}
            onClick={tab === 'tem' ? doExcelTem : doExcelPhieu}
            disabled={tab === 'tem' ? !displayRows.length : !phieus.length}>
            Excel ({fmtNum(tab === 'tem' ? displayRows.length : phieus.length)})
          </Button>
        </div>
      </div>

      {tab === 'tem' ? (
        <>
          {showFilters && (
            <div className="mb-2 card p-3">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-xs font-semibold text-ink 2xl:text-sm">Lọc nhiều trường (kết hợp AND)</h3>
                <Button chiXemOk variant="ghost" className={NUT_GON} onClick={clearFilters} disabled={!activeFilters.length}>Xóa lọc</Button>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6">
                {/* ⚠ Bỏ 'tem' khỏi panel — ô đó đã nằm NGOÀI trang. Vẫn GIỮ nó trong `FILTER_FIELDS`
                    vì `FIELD_LABEL` lấy nhãn từ đó cho chip "Mã tem: …"; xóa khỏi mảng là chip hiện
                    `undefined`. */}
                {FILTER_FIELDS.filter((f) => f.key !== 'tem').map((f) => (
                  <div key={f.key}>
                    <label className="mb-0.5 block text-[11px] font-medium text-ink-soft 2xl:text-xs">{f.label}</label>
                    <input value={filters[f.key] || ''} onChange={(e) => setField(f.key, e.target.value)}
                      placeholder={`Lọc ${f.label.toLowerCase()}...`} className={`${O_GON} w-full`} />
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeFilters.length > 0 && (
            <div className="mb-2 flex flex-wrap items-center gap-1.5">
              {activeFilters.map(([k, v]) => (
                <span key={k} className="inline-flex items-center gap-1 rounded-full bg-primary-wash px-2.5 py-0.5 text-[11px] font-medium text-primary 2xl:text-xs">
                  {FIELD_LABEL[k]}: {v}
                  <button onClick={() => setField(k, '')} className="ml-0.5 hover:text-danger" aria-label="Xóa"><Icon name="x" size={12} /></button>
                </span>
              ))}
              <button onClick={clearFilters} className="text-xs font-medium text-ink-soft underline hover:text-danger">Xóa tất cả</button>
            </div>
          )}
          {/* Bấm dòng ⇒ "Chi tiết tem" (Nguồn · Code phần · Người tích … + hành trình). Ô chọn / ô SL giao chặn nổi bọt. */}
          <DataTable gon columns={temCols} rows={displayRows} loading={loading} rowKey="_key" sttStart={0}
            onRowClick={(r) => setJourney(r)}
            rowClassName={(r) => slaRowClass(evalSla(r.tg_vao, r.sla_phut, r.canh_bao_truoc_phut, now).status)}
            emptyText="Chưa có tem nào — bấm “Tích tem” để quét tem đang chờ ở Hệ thống › Chờ GN tích" />
          {selectedList.length > 0 && (
            <div className="sticky bottom-4 mt-2 flex flex-wrap items-center justify-between gap-2 rounded-card border border-line bg-surface px-4 py-2 shadow-card-hover">
              <span className="text-sm text-ink">Đã chọn <b>{selectedList.length}</b> tem · Tổng giao <b>{fmtNum(selectedList.reduce((s, x) => s + (Number(x.qty) || 0), 0))}</b></span>
              <div className="flex items-center gap-2">
                <span className="hidden text-xs text-ink-soft sm:inline">In phiếu = xác nhận giao</span>
                <Button chiXemOk variant="ghost" onClick={() => setSelected({})}>Bỏ chọn</Button>
                {canManage && <>
                  {/* 2 kiểu in (người dùng chốt): chi tiết từng tem · gộp theo code phần.
                      Bấm ra modal nhập "Giao hàng tại" rồi mới tạo phiếu — xem `inForm`. */}
                  <Button variant="secondary" icon="printer" onClick={() => moInMoi(false)} loading={creating}>In phiếu (chi tiết)</Button>
                  <Button icon="printer" onClick={() => moInMoi(true)} loading={creating}>In phiếu (gộp theo phần in)</Button>
                </>}
              </div>
            </div>
          )}
        </>
      ) : (
        <DataTable gon columns={phieuCols} rows={phieus} loading={loading} onRowClick={(r) => setSel(r.id)}
          emptyText="Chưa có phiếu giao nào" />
      )}

      {sel && <GiaoHangPanel giaoHangId={sel} onClose={() => setSel(null)} onChanged={load} />}
      <TonKcsModal open={tonKcsOpen} onClose={() => setTonKcsOpen(false)} show={show} />
      {temDangMo && (
        <TemJourneyPanel temId={temDangMo.tem_id} maTem={temDangMo.ma_tem_display || temDangMo.ma_tem}
          title={`Chi tiết tem — ${temDangMo.ma_tem_display || temDangMo.ma_tem}`} headerExtra={temChiTiet(temDangMo)}
          fetcher={getTemHanhTrinh} onClose={() => setJourney(null)} />
      )}

      {/* Modal quét/tích — nguồn là danh sách CHỜ TÍCH (tem chưa được bán hàng tích), không phải bảng
          đang hiện. Quét trúng thì nháy xanh, quét trượt thì dòng chữ đỏ tự mất sau 5 giây. */}
      <ScanCollectModal
        open={scanOpen} onClose={() => setScanOpen(false)}
        title="Quét / tích tem cho chuyến giao" size="full" logTuTatMs={5000} nhayKhiQuet
        // ⚠⚠ CÙNG BỘ PROP với modal tích tem ở *Hệ thống › Chờ GN tích* — HAI màn có nút "Tích tem"
        //   và người dùng mở màn nào cũng phải quét y như nhau. Sửa một bên mà quên bên kia là đúng
        //   lỗi đã mắc 09/09/2026 (chỉ sửa TichGiaoPage nên màn này vẫn đòi mở camera).
        //   Máy tính → đầu đọc mã vạch (không dựng camera) · điện thoại → camera · mặc định mã vạch ·
        //   con trỏ nằm sẵn trong ô và tự về ô sau mỗi lần quét (giống quét mã vạch ở READY kỹ thuật).
        usbBarcode cheDoMacDinh="barcode" tuFocusONhap thuTuQuet chiDongBangNut
        // Tem đã tích lộn mà chưa giao: hủy tích ngay trong modal ⇒ tem về lại Chờ GN tích.
        nganPhu={{
          nhanQuet: 'Quét / tích tem', nhan: 'Đã tích, chưa giao',
          node: <TemDaTichChuaGiao getCodes={maQuetCuaTem} onDaHuy={() => load(true)} />,
        }}
        help="Máy tính: quét bằng đầu đọc mã vạch (con trỏ đã nằm sẵn trong ô, quét xong tự về ô). Điện thoại: dùng camera. Nhãn 13/15/16/17 đều được. Tem phải đang ở Hệ thống › Chờ GN tích thì mới hiện lên. Quét xong bấm “Tích tem”."
        rows={choTich}
        getId={(r) => r.tem_id}
        getCodes={maQuetCuaTem}
        onNotFound={giaiThichQuetTruot}
        isSelected={(r) => selTich.has(r.tem_id)}
        onToggle={toggleTich}
        primaryLabel={(r) => r.ma_tem}
        secondaryLabel={(r) => [r.khach_list, r.ma_hang, r.mau_vai].filter(Boolean).join(' · ')}
        // ⚠ `ScanCollectModal` TỰ nối `(số dòng đã chọn)` vào sau nhãn ⇒ ĐỪNG tự ghép số vào đây,
        //   bản cũ ghép nên nút hiện "Tích tem (3) (3)".
        confirmLabel={tichBusy ? 'Đang xác nhận...' : 'Xác nhận'}
        onConfirm={doTich}
      />

      <HistoryPanel open={hisOpen} onClose={() => setHisOpen(false)} title="Lịch sử phiếu giao"
        fetcher={historyGiao}
        taiLai={huyLs.taiLai}
        extraColumns={(ds) => {
          // Dòng mới nhất của từng phiếu (bảng xếp mới → cũ) — chỉ dòng đó có nút Hủy.
          const dau = new Set(); const thay = new Set();
          ds.forEach((r) => { if (r.id && !thay.has(r.id)) { thay.add(r.id); dau.add(r._k); } });
          return [
            { key: 'in', header: '', className: 'text-right', render: (r) => (r.id ? nutInLai(r.id) : null) },
            ...huyLs.taoCot((r) => !!r.id && dau.has(r._k) && r.trang_thai_phieu !== 'HUY'),
          ];
        }} />
      {huyLs.modal}

      <DonePanel open={doneOpen} onClose={() => setDoneOpen(false)} title="Phiếu giao đã hoàn thành"
        maHeader="Mã phiếu" fetcher={doneGiaoChiTiet} columns={doneCols} xuatExcel={xuatExcelDone} />

      <NghenListModal open={nghenOpen} onClose={() => setNghenOpen(false)}
        tenMan="Giao hàng" rows={displayRows} tenFile="nghen-giao-hang"
        trangThai={(r) => evalSla(r.tg_vao, r.sla_phut, r.canh_bao_truoc_phut, now).status}
        maTrang="GH_TEM" />
      <DoneDeliveryModal open={doneDeliveryOpen} chiCheDo="CHUA" onClose={() => setDoneDeliveryOpen(false)} />
      {lyDoNghenModal}
      {/* ⚠⚠ Bấm "In phiếu" KHÔNG in ngay mà hỏi "Giao hàng tại" trước — địa điểm này được LƯU VÀO
          PHIẾU (mig 099) nên phải nhập TRƯỚC khi tạo, không vá vào sau được.
          Bỏ trống vẫn in bình thường (ô trên phiếu để trống) — đây là thông tin thêm, không chặn
          việc giao hàng. */}
      <Modal
        open={!!inForm}
        onClose={() => setInForm(null)}
        title={`${inForm?.id ? 'In lại phiếu giao' : 'In phiếu giao'} ${inForm?.gop ? '(gộp theo phần in)' : '(chi tiết)'}`}
        size="xl" caoCoDinh="75vh"
        footer={
          <>
            <Button chiXemOk variant="ghost" onClick={() => setInForm(null)}>Đóng</Button>
            <Button icon="printer" loading={creating}
              disabled={!inForm?.id && (donDs === null || (canChonDon && !donChon))}
              onClick={async () => {
                if (inForm.id) { await doInLai(); return; }          // in lại phiếu đã có
                const g = inForm.gop; setInForm(null); await doInPhieu(g, giaoTai, canChonDon ? donChon : '');
              }}>
              {inForm?.id ? 'In phiếu' : 'Tạo phiếu & in'}
            </Button>
          </>
        }
      >
        {/* 2 cột: trái = thông tin in · phải = phiếu xem trước (dựng bằng chính đường in). Điện thoại: xếp chồng. */}
        <div className="flex flex-col gap-4 lg:h-full lg:flex-row">
        <div className="lg:w-[380px] lg:shrink-0 lg:overflow-y-auto lg:pr-1">
        {inForm?.id ? (
          <div className="mb-3 rounded-control bg-surface-muted px-3 py-2 text-xs text-ink-soft">
            Phiếu <b className="text-ink">{inForm.gh?.ma_phieu_giao}</b> · {inForm.gh?.tems?.length || 0} tem.
            Sửa ô dưới rồi bấm in thì <b>nơi giao được ghi đè vào phiếu</b> (in lại lần sau ra địa điểm mới).
          </div>
        ) : (
          <div className="mb-3 rounded-control border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-700">
            Bấm <b>Tạo phiếu &amp; in</b> là <b>xác nhận giao luôn</b>: {selectedList.length} tem
            (tổng <b>{fmtNum(selectedList.reduce((s, x) => s + (Number(x.qty) || 0), 0))}</b>) sẽ rời
            danh sách này. Lấy lại ở <i>Hệ thống › Hủy lệnh xác nhận › Hủy phiếu giao</i>.
          </div>
        )}
        {!inForm?.id && donDs === null && (
          <div className="mb-3 text-xs text-ink-soft">Đang kiểm đơn hàng của các tem…</div>
        )}
        {canChonDon && (
          <div className="mb-3">
            <div className="mb-1 text-sm font-medium text-ink">Khách hàng đại diện trên phiếu <span className="text-red-600">*</span></div>
            <p className="mb-2 text-xs text-ink-soft">
              Các tem thuộc <b>{khachDs.length}</b> khách hàng — chọn 1 khách để phiếu hiện tên khách và mã đơn.
            </p>
            <div className="max-h-56 overflow-auto rounded-control border border-line">
              {khachDs.map((k) => {
                const dai = String(k.dons[0].id);
                const dangChon = k.dons.some((d) => String(d.id) === String(donChon));
                return (
                  <label key={k.khoa}
                    className={`flex cursor-pointer items-start gap-2 border-t border-line px-3 py-2 text-sm first:border-t-0 ${dangChon ? 'bg-primary/5' : 'hover:bg-surface-muted'}`}>
                    <input type="radio" name="khach-dai-dien" className="mt-1" checked={dangChon} onChange={() => setDonChon(dai)} />
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium text-ink">{k.ten || 'không rõ khách'}</span>
                      <span className="block truncate text-xs text-ink-soft" title={k.dons.map((d) => d.ma_don_hang).join(', ')}>
                        {k.dons.length > 1 ? `${k.dons.length} đơn: ` : 'Đơn '}{k.dons.map((d) => d.ma_don_hang || '—').join(', ')}
                      </span>
                    </span>
                    <span className="shrink-0 text-xs text-ink-soft">{k.soTem} tem</span>
                  </label>
                );
              })}
            </div>
          </div>
        )}
        <Field label="Giao hàng tại">
          <Textarea rows={2} value={giaoTai} onChange={(e) => setGiaoTai(e.target.value)}
            placeholder="Vd: Kho B — Lô A1, KCN Long An (để trống nếu không cần in địa điểm)" />
        </Field>
        {dongRcs.length > 0 && (
          <div className="mt-3">
            <div className="mb-1 text-sm font-medium text-ink">Hàng RCS — nhập KLG (kg / pcs)</div>
            <p className="mb-2 text-xs text-ink-soft">Phiếu sẽ có thêm cột <b>KLG</b> và <b>Tổng TL (KG)</b> = SL × KLG. Bỏ trống thì ô để trống.</p>
            <div className="max-h-64 overflow-auto rounded-control border border-line">
              <table className="w-full text-sm">
                <thead className="bg-surface-muted text-xs text-ink-soft">
                  <tr><th className="px-2 py-1 text-left">Mã tem</th><th className="px-2 py-1 text-left">Mã hàng</th>
                    <th className="px-2 py-1 text-right">SL</th><th className="px-2 py-1 text-right">KLG</th>
                    <th className="px-2 py-1 text-right">Tổng TL (KG)</th></tr>
                </thead>
                <tbody>
                  {dongRcs.map((d) => {
                    const k = klgSo(klgMap[d.key]);
                    return (
                      <tr key={d.key} className="border-t border-line">
                        <td className="px-2 py-1 font-mono text-xs">{d.ma}</td>
                        <td className="px-2 py-1">{d.maHang}</td>
                        <td className="px-2 py-1 text-right">{fmtNum(d.sl)}</td>
                        <td className="px-2 py-1 text-right">
                          <input inputMode="decimal" value={klgMap[d.key] ?? ''} placeholder="0.000"
                            onChange={(e) => setKlgMap((m) => ({ ...m, [d.key]: e.target.value }))}
                            className="h-8 w-24 rounded-input border border-line bg-surface px-2 text-right text-base outline-none focus:border-primary md:text-sm" />
                        </td>
                        <td className="px-2 py-1 text-right">
                          {k != null ? (Math.round(d.sl * k * 1000) / 1000).toLocaleString('vi-VN') : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
        </div>
        <div className="h-[70vh] min-w-0 flex-1 lg:h-full">
          {ghMoi && ghMoi.loi && !inForm?.id ? (
            <div className="rounded-control border border-danger/40 bg-danger/5 p-3 text-sm text-danger">{ghMoi.loi} — phiếu vẫn lập được, chỉ không xem trước được.</div>
          ) : ghXem ? (
            <PhieuGiaoXemTruoc gh={ghXem} gop={!!inForm?.gop} nguoiIn={nguoiIn} />
          ) : (
            <div className="flex h-full items-center justify-center rounded-control bg-surface-muted text-sm text-ink-soft">Đang dựng phiếu…</div>
          )}
        </div>
        </div>
      </Modal>

      <Toast toast={toast} />
    </div>
  );
}
