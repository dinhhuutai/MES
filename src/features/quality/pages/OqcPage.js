import { useEffect, useState, useCallback, useMemo } from 'react';
import NghenListModal, { NghenButton } from '../../../components/common/NghenListModal';
import useSiSoLoc from '../../../hooks/useSiSoLoc';
import Toolbar from '../../../components/common/Toolbar';
import MenuNut from '../../../components/common/MenuNut';
import OwnerHint from '../../../components/common/OwnerHint';
import DataTable from '../../../components/common/DataTable';
import Badge from '../../../components/common/Badge';
import Button from '../../../components/common/Button';
import SidePanel from '../../../components/common/SidePanel';
import Toast from '../../../components/common/Toast';
import HistoryPanel from '../../../components/common/HistoryPanel';
import DonePanel from '../../../components/common/DonePanel';
import exportDanhSachOqc from '../utils/exportDanhSachOqc';
import { Field, Input, Textarea } from '../../../components/common/controls';
import SearchableSelect from '../../../components/common/SearchableSelect';
import ChonNhieu from '../../../components/common/ChonNhieu';
import QrScanner from '../../../components/common/QrScanner';
import DateRangePicker from '../../../components/common/DateRangePicker';
import TinhChatInCell from '../../../components/common/TinhChatInCell';
import HanGiaoCell from '../../../components/common/HanGiaoCell';
import FieldFilters, { FilterToggle } from '../../../components/common/FieldFilters';
import Icon from '../../../components/common/Icon';
import useToast from '../../../hooks/useToast';
import useSocketReload from '../../../hooks/useSocketReload';
import useNow from '../../../hooks/useNow';
import { evalSla, slaRowClass } from '../../../utils/sla';
import useLyDoNghen from '../../../hooks/useLyDoNghen';
import { trangThaiSla } from '../../../utils/nghen';
import usePermissions from '../../../hooks/usePermissions';
import useHuyLichSu from '../../../hooks/useHuyLichSu';
import useOTimKiem from '../../../hooks/useOTimKiem';
import {
  listOqcCandidates, recordOqc, oqcHistory, oqcDone, returnOqcToKcs, huyOqcLichSu, listOqcLoaiLoi, ghiNhanTraVeOqc,
} from '../../../services/qualityService';
import Modal from '../../../components/common/Modal';
import { listUserOptions } from '../../../services/userService';
import { listChuyen } from '../../../services/productionService';
import { fmtNum, timTheoMaTem, maTemNhan, trongKhoangNgay } from '../../../utils/format';
// Badge công đoạn của tem (phần in 2 công đoạn) dưới mã tem — 14/11/2026.
import CongDoanBadge from '../../../components/common/CongDoanBadge';
import { laHaiCongDoan, kiengCuaDong } from '../../../utils/luongSanXuat';
import useDsNguoi, { tenNguoi, timNguoi, nhoTen } from '../../../hooks/useDsNguoi';
import { laMaTemTim } from '../../../components/common/HistoryPanel';
// Luật form OQC (người kiểm bắt buộc · 1 nút Xác nhận · không đạt bắt buộc owner + lý do · bốc mẫu) ở 1 chỗ, dùng chung form lẻ
//   và modal xác nhận nhiều tem.
import OqcNhieuModal, {
  KHOA_NGUOI_KIEM_OQC, FORM_MOI, lyDoKhoa, bodyOqc, apBocMau, apSlDat, apDat, loaiTem, nhanLoi, timLoi,
  OSlTungLoi, tongSlTungLoi, tongSlTungLoiTraVe, loiGhiNhanSl, bodyGhiNhanTraVe,
} from '../components/OqcNhieuModal';

// Bảng "Tích OQC" mở TRỐNG (dòng thêm bằng quét) — hằng ổn định để modal không dựng lại bảng mỗi lần trang vẽ.
const KHONG_DONG = [];
// "Ngày kiểm" theo NGUỒN của dòng (18/10/2026, BE `tgKiemByTems`): nguồn Sửa (dữ liệu cũ) = lượt sửa gần nhất; còn lại
// = lượt KCS gần nhất / lượt sửa sinh ra tem 17 / lúc nhận hàng gia công.
const tgKiem = (r, nguon) => (nguon === 'SUA' ? (r.tg_kiem_sua || r.tg_kiem_kcs) : r.tg_kiem_kcs) || null;
const fmtNgayGio = (t) => (t ? new Date(t).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');

// ⚠⚠ MÃ TEM HIỆN ĐÚNG NHÃN GIẤY (mig 091 — tem 17 nay là DÒNG TEM THẬT):
//   · TEM CON (`la_tem_sua`) mang sẵn `ma_tem` `17…` ⇒ hiện THẲNG, không ghép gì.
//   · TEM 13 GIA CÔNG cũng mang sẵn mã riêng `13…` (từ 06/09/2026) và đi vào OQC ở nguồn **KCS**
//     ⇒ nếu cứ ghép `15` thì `13…` biến thành `15…` — mã KHÔNG có thật. `maTemNhan` chặn ca này.
//   · Tem gốc / dữ liệu CŨ chưa tách (parent còn `con_oqc_sua`) ⇒ vẫn ghép tiền tố theo nguồn.
// ⚠ Dùng `maTemNhan()`/`temCode()` chứ KHÔNG nối chuỗi `'15-' + ma_tem` như bản cũ: mã ERP 12 số
//   phải THAY 2 số đầu, nối chuỗi cho ra `15-152608057689` — sai hẳn so với mã in trên tem.
const maHien = (r, nguon) => maTemNhan(r.ma_tem, nguon === 'SUA' ? 17 : 15, null, r.la_tem_sua);
// Bảng Lịch sử / Đã hoàn thành: hàng lấy từ bảng `oqc` nên mã nằm ở `r.ma`, nguồn ở `r.nguon`.
const laSuaDone = (r) => !!r.la_tem_sua || r.nguon === 'SUA';
const maHienDone = (r) => maTemNhan(r.ma || '', r.nguon === 'SUA' ? 17 : 15, null, r.la_tem_sua);

// "ĐÃ XÁC NHẬN LẠI" (01/12/2026): dòng từng bị OQC trả về, KCS / Sửa đã xác nhận lại, OQC chưa kiểm lại — BE
//   `quality.repository xacNhanLaiSauTraVe` gắn theo NGUỒN của dòng (`xac_nhan_lai_kcs` / `xac_nhan_lai_sua`).
const xacNhanLai = (r) => (r ? (r.nguon === 'SUA' ? r.xac_nhan_lai_sua : r.xac_nhan_lai_kcs) || null : null);
const moTaXacNhanLai = (x) => [
  `Bị OQC trả về ${x.loai === 'OQC_SUA' ? 'Sửa / KCS (phân loại lỗi → sửa)' : 'KCS'}${x.so_lan > 1 ? ` ${x.so_lan} lần` : ''}`
    + `${x.tg_tra_ve ? ` · lần cuối ${fmtNgayGio(x.tg_tra_ve)}` : ''}${x.nguoi_tra_ve ? ` (${x.nguoi_tra_ve})` : ''}`,
  x.ly_do ? `Lý do: ${x.ly_do}` : '',
  `${x.loai === 'OQC_SUA' ? 'Sửa' : 'KCS'} xác nhận lại${x.tg_xac_nhan_lai ? ` ${fmtNgayGio(x.tg_xac_nhan_lai)}` : ''}`
    + `${x.nguoi_xac_nhan_lai ? ` (${x.nguoi_xac_nhan_lai})` : ''}`,
].filter(Boolean).join('\n');
function XacNhanLaiBadge({ r }) {
  const x = xacNhanLai(r);
  if (!x) return null;
  return (
    <span title={moTaXacNhanLai(x)}
      className="inline-flex cursor-help items-center gap-1 whitespace-nowrap rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-semibold text-violet-700 ring-1 ring-violet-200 dark:bg-violet-950/40 dark:text-violet-300 dark:ring-violet-900">
      <Icon name="rotate-cw" size={11} />
      Đã xác nhận lại{x.so_lan > 1 ? ` ×${x.so_lan}` : ''}
    </span>
  );
}

// DẤU "TEM CÓ TRẢ VỀ" trên LƯỢT OQC ở Đã hoàn thành / Lịch sử (03/12/2026, người dùng: "ở OQC có đánh dấu tem này có trả về"): số lần
//   OQC đã trả phần cùng nguồn của tem về KCS / Sửa TRƯỚC lượt này (BE `TRA_VE_TRUOC_OQC_SQL` — `so_lan_tra_ve`, `ly_do_tra_ve` = lỗi —
//   lý do lần gần nhất). Excel QCO ghi thêm "ĐÃ TRẢ VỀ n LẦN" ở cột Ghi chú.
// + badge tím "Gửi KH kiểm tra" (lượt Không đạt gửi khách xem — 03/12/2026, BE `gui_kh_kiem_tra`).
// CÁC LẦN GHI NHẬN TRẢ VỀ của lượt (BE `ghi_nhan_tra_ve` — audit `oqc` · GHI_NHAN_TRA_VE): số lần · lỗi · SL lỗi / SL kiểm · lý do.
const chuoiGhiNhanTraVe = (g) => [
  `${Number(g.so_lan) || 1} lần`,
  g.loi || '',
  g.sl_loi != null || g.sl_kiem != null ? `SL lỗi ${g.sl_loi ?? '—'} / SL kiểm ${g.sl_kiem ?? '—'}` : '',
  g.ly_do || '',
].filter(Boolean).join(' · ');
function GhiNhanTraVeCell({ r }) {
  const ds = Array.isArray(r && r.ghi_nhan_tra_ve) ? r.ghi_nhan_tra_ve : [];
  if (!ds.length) return '—';
  return (
    <div className="min-w-[180px] space-y-0.5 text-xs leading-tight text-rose-700 dark:text-rose-300">
      {ds.map((g, i) => <div key={i}>{chuoiGhiNhanTraVe(g)}</div>)}
    </div>
  );
}

function CoTraVeTruoc({ r, trong = null }) {
  const n = Number(r && r.so_lan_tra_ve) || 0;
  const guiKh = !!(r && r.gui_kh_kiem_tra);
  if (!n && !guiKh) return trong;
  return (
    <div className="mt-1 flex flex-wrap gap-1">
      {n > 0 && (
        <span title={r.ly_do_tra_ve ? `Lần trả về gần nhất: ${r.ly_do_tra_ve}` : 'Tem từng bị OQC trả về'}
          className="inline-flex cursor-help items-center gap-1 whitespace-nowrap rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 ring-1 ring-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:ring-rose-900">
          <Icon name="undo-2" size={11} />
          Có trả về{n > 1 ? ` ×${n}` : ''}
        </span>
      )}
      {guiKh && (
        <span className="inline-flex items-center whitespace-nowrap rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-semibold text-violet-700 ring-1 ring-violet-200 dark:bg-violet-950/40 dark:text-violet-300 dark:ring-violet-900">
          Gửi KH kiểm tra
        </span>
      )}
    </div>
  );
}

const FILTER_FIELDS = [
  { key: 'khach', label: 'Khách hàng' }, { key: 'don', label: 'Đơn hàng' }, { key: 'maHang', label: 'Mã hàng' },
  { key: 'mauVai', label: 'Màu vải' }, { key: 'kichVai', label: 'Kích vải' }, { key: 'kichPhim', label: 'Kích phim' },
  { key: 'ngc', label: 'Nhà gia công' },
];
// Ô chọn CHUYỀN (02/12/2026) = chuyền THỰC TẾ của tem (cột Chuyền — BE `chuyenTemSql`: chuyền lúc in / sửa tem → phiếu → lệnh).
//   Khóa `maChuyen` = mã chuyền, BE so mã chuẩn (`utils/maChuyen`); cùng khóa dải "Theo dõi" đọc (`useSiSoLoc`).
const oChuyen = (dsChuyen) => ({
  key: 'maChuyen', label: 'Chuyền', placeholder: 'Mọi chuyền',
  options: dsChuyen.map((c) => ({ value: c.ma_chuyen, label: c.ten_chuyen && c.ten_chuyen !== c.ma_chuyen ? `${c.ten_chuyen} (${c.ma_chuyen})` : c.ma_chuyen })),
});

export default function OqcPage() {
  const { can } = usePermissions();
  const { toast, show } = useToast();
  // Đồng hồ CHỈ để tô màu SLA + đếm nghẽn ⇒ 15 s (CLAUDE.md §9). Bản cũ 1 s vẽ lại cả trang + modal nhiều tem mỗi giây (lag).
  const now = useNow(15000);
  const canOqc = can('OQC');

  const [rows, setRows] = useState([]);
  const [nghenOpen, setNghenOpen] = useState(false); // modal "Danh sách nghẽn"
  const { hoiLyDoNghen, lyDoNghenModal } = useLyDoNghen({ maTrang: 'CL_OQC', trangThai: trangThaiSla });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  // Vào trang con trỏ nằm sẵn ở ô tìm; xác nhận / trả về xong thì xóa ô + đặt con trỏ lại (quét tem kế).
  const oTim = useOTimKiem();
  const [range, setRange] = useState(() => ({ from: '', to: '' }));
  const [filters, setFilters] = useState({});

  // Dải "Theo dõi" (sĩ số) bám ĐÚNG ô tìm + panel lọc của màn này — xem hooks/useSiSoLoc.js.
  useSiSoLoc({ timKiem: search, ...filters });
  const [showFilters, setShowFilters] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(FORM_MOI);
  const [saving, setSaving] = useState(false);
  const [histOpen, setHistOpen] = useState(false);
  const [doneOpen, setDoneOpen] = useState(false);
  // Ghi nhận trả về cho 1 lượt ĐÃ xác nhận (sidebar Đã hoàn thành, 03/12/2026): { r, f } đang mở; `doneLamMoi` ⇒ panel tải lại.
  const [ghiNhan, setGhiNhan] = useState(null);
  const [doneLamMoi, setDoneLamMoi] = useState(0);
  const [users, setUsers] = useState([]);
  const [returnReason, setReturnReason] = useState('');
  const [returnLoi, setReturnLoi] = useState([]); // id lỗi OQC khi trả về KCS / Sửa (03/12/2026, bắt buộc)
  const [returnMode, setReturnMode] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);
  // Lọc "Ngày kiểm" (lọc tại chỗ — danh sách OQC tải trọn) + XÁC NHẬN NHANH nhiều dòng cùng 1 bộ thông tin (18/10/2026).
  const [rangeKiem, setRangeKiem] = useState(() => ({ from: '', to: '' }));
  const [chon, setChon] = useState(() => new Set()); // `_key` các dòng đang tích
  const [nhanhOpen, setNhanhOpen] = useState(false);
  const [nhanhRows, setNhanhRows] = useState([]); // ảnh chụp các dòng đã tích lúc mở modal nhiều tem
  const [tichOpen, setTichOpen] = useState(false); // bảng "Tích OQC" — quét + nhập nhiều tem (cùng bảng Xác nhận nhanh)

  // Danh sách người để chọn owner. Dùng /users/options (chỉ cần đăng nhập) — endpoint /users cũ đòi
  // quyền USER_VIEW mà role QA/OQC không có ⇒ 403 → combobox rỗng, gõ tên không ra ai.
  // Lỗi tải phải BÁO, không nuốt im lặng như trước.
  useEffect(() => {
    listUserOptions({ limit: 500 })
      .then((r) => setUsers(r.data || []))
      .catch((e) => show(e.message || 'Không tải được danh sách người dùng', 'error'));
  }, [show]);
  // Danh mục lỗi đang dùng cho ô "Lỗi cho giao" (01/12/2026) — chỉ người có quyền OQC mới cần (route mở theo quyền OQC).
  const [dsLoi, setDsLoi] = useState([]);
  useEffect(() => {
    if (!canOqc) return;
    listOqcLoaiLoi()
      .then((r) => setDsLoi(r.data || []))
      .catch((e) => show(e.message || 'Không tải được Danh mục lỗi', 'error'));
  }, [canOqc, show]);

  // Danh mục chuyền cho ô lọc "Chuyền" (`/catalog/chuyen` — chỉ cần đăng nhập). Lỗi tải ⇒ ô chỉ còn "Mọi chuyền".
  const [dsChuyen, setDsChuyen] = useState([]);
  useEffect(() => { listChuyen().then((r) => setDsChuyen(r.data || [])).catch(() => setDsChuyen([])); }, []);
  const truongLoc = useMemo(() => [...FILTER_FIELDS, oChuyen(dsChuyen)], [dsChuyen]);

  // Ô người kiểm: mỗi họ tên 1 dòng, gõ tên tay được (người chưa có tài khoản) — cùng khuôn KCS.
  const { dsTen, idTheoTen } = useDsNguoi(canOqc);
  const idNguoi = (ten) => idTheoTen.get(String(ten || '').trim()) || null;

  const rangeKey = useMemo(() => `${range.from || ''}|${range.to || ''}`, [range]);
  const filtersKey = useMemo(() => JSON.stringify(filters), [filters]);
  const activeCount = useMemo(() => Object.values(filters).filter(Boolean).length, [filters]);
  const setField = (k, v) => setFilters((f) => ({ ...f, [k]: v }));
  const clearFilters = () => setFilters({});

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await listOqcCandidates({ search, ...filters, ngayTu: range.from || undefined, ngayDen: range.to || undefined });
      setRows(res.data);
    } catch (e) {
      if (!silent) show(e.message || 'Lỗi tải', 'error');
    } finally {
      if (!silent) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, filtersKey, rangeKey, show]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  // Tự tải lại khi trạm khác xác nhận (tránh màn để lâu → dữ liệu cũ).
  // ⚠ Tải NGẦM khi có sự kiện realtime: `load(true)` bỏ qua `setLoading(true)` (bảng không bị
  // thay bằng spinner) và KHÔNG xóa dòng đang tích. Nhiều sự kiện trong 400ms gộp thành 1 lần tải.
  useSocketReload(['quality:updated'], () => load(true));
  // NÚT "HỦY" Ở TỪNG DÒNG LỊCH SỬ (14/10/2026): nhập lý do ⇒ backend đảo sổ cái lượt đó rồi báo ERP hủy chứng từ
  // theo IDMES. Chỉ cần quyền công đoạn của màn này (người dùng chốt).
  const huyLs = useHuyLichSu({
    goiHuy: (r, ly) => huyOqcLichSu(r.id, ly),
    show,
    coQuyen: canOqc,
    tieuDe: 'Hủy xác nhận OQC',
    moTa: (r) => <>Tem <b>{r.doi_tuong}</b> · {r.chi_tiet}</>,
    nhanNut: 'Hủy xác nhận',
    hauQua: 'Số lượng của lượt này quay về chờ OQC.',
    baoXong: (r) => `Đã hủy lượt OQC của tem ${r.doi_tuong || ''}`,
    sauKhiHuy: () => load(true),
  });

  // row = display-row đã tách nguồn (có nguon + con_src + ma_tem_display).
  const open = (row) => {
    setEditing(row);
    setReturnMode(false);
    setReturnReason('');
    setReturnLoi([]);
    // ⚠ Ô SL = SỐ BỐC MẪU người kiểm tự nhập (30/09/2026) — KHÔNG điền sẵn cả lô như trước.
    setForm(FORM_MOI());
  };

  // ⚠⚠ LUẬT OQC (người dùng chốt 30/09/2026): chỉ nhập SL BỐC MẪU; "Đạt" = ĐẠT HẾT mẫu (SL đạt = SL
  //   bốc mẫu). Nhập SL đạt NHỎ HƠN mẫu (vd bốc 50 đạt 20) ⇒ TỰ nhảy sang "Không đạt"; nhập lại bằng mẫu
  //   ⇒ về "Đạt". Backend chặn "Đạt" khi đạt < mẫu (422 `DAT_THIEU`).
  const doiBocMau = (v) => setForm((f) => apBocMau(f, v));
  const doiSlDat = (v) => setForm((f) => apSlDat(f, v));
  const chonDat = () => setForm(apDat);

  // Tách mỗi tem thành tối đa 2 dòng theo NGUỒN: KCS-đạt (tem 15-) & Sửa-đạt (tem 17-).
  // ⚠ useMemo: trang vẽ lại mỗi giây (đồng hồ SLA) — mảng mới mỗi lần vẽ làm modal nhiều tem nạp lại form liên tục.
  const displayRows = useMemo(() => rows.flatMap((r) => {
    const out = [];
    const kcs = Number(r.con_oqc_kcs) || 0;
    const sua = Number(r.con_oqc_sua) || 0;
    if (kcs > 0) out.push({ ...r, _key: `${r.tem_id}-KCS`, nguon: 'KCS', con_src: kcs, ma_tem_display: maHien(r, 'KCS'), la_sua: !!r.la_tem_sua, tg_kiem: tgKiem(r, 'KCS') });
    if (sua > 0) out.push({ ...r, _key: `${r.tem_id}-SUA`, nguon: 'SUA', con_src: sua, ma_tem_display: maHien(r, 'SUA'), la_sua: true, tg_kiem: tgKiem(r, 'SUA') });
    // Dữ liệu cũ (chưa chạy mig 047 → 2 cột null): fallback 1 dòng gộp coi như nguồn KCS.
    if (out.length === 0 && (Number(r.con_oqc) || 0) > 0) {
      out.push({ ...r, _key: `${r.tem_id}-KCS`, nguon: 'KCS', con_src: Number(r.con_oqc), ma_tem_display: maHien(r, 'KCS'), la_sua: !!r.la_tem_sua, tg_kiem: tgKiem(r, 'KCS') });
    }
    return out;
  }).filter((r) => trongKhoangNgay(r.tg_kiem, rangeKiem.from, rangeKiem.to)), [rows, rangeKiem]);

  // ── XÁC NHẬN NHIỀU TEM (ô tích đầu dòng) ──────────────────────────────────
  // Dòng đã tích nhưng rời danh sách (tải lại / lọc) thì không còn tính — chỉ xét dòng ĐANG HIỆN.
  // ⚠⚠ GIỮ Ô TÍCH + Ô TÌM + BỘ LỌC sau khi xác nhận (01/12/2026, người dùng: "xác nhận 1 phần thì vẫn giữ nguyên các checkbox đã
  //   check và bộ lọc với tìm kiếm"): chỉ bỏ tích đúng dòng ĐÃ xác nhận, tải lại NGẦM — không xóa ô tìm như lượt quét lẻ.
  const dsChon = useMemo(() => displayRows.filter((r) => chon.has(r._key)), [displayRows, chon]);
  const doiChon = (k) => setChon((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const boChon = (keys) => setChon((s) => { const n = new Set(s); keys.forEach((k) => n.delete(k)); return n; });
  const tatCaDaChon = displayRows.length > 0 && displayRows.every((r) => chon.has(r._key));
  const chonTatCa = () => setChon(tatCaDaChon ? new Set() : new Set(displayRows.map((r) => r._key)));
  const moNhanh = () => { setNhanhRows(dsChon); setNhanhOpen(true); };
  const dongNhanh = () => { setNhanhOpen(false); setNhanhRows([]); oTim.datConTro(); };

  // Modal nhiều tem lưu xong (mỗi dòng 1 lần `recordOqc`, tuần tự): bỏ tích dòng đã xác nhận, giữ tích dòng lỗi / chưa nhập mẫu;
  //   còn dòng chưa xong ⇒ modal ở lại (kết quả từng dòng), hết ⇒ đóng.
  const sauNhanh = (okKeys, loi, conLai) => {
    boChon(okKeys);
    load(true);
    if (okKeys.length) {
      show(`Đã xác nhận OQC ${okKeys.length} dòng${loi.length ? ` · LỖI ${loi.length}: ${loi.join(', ')}` : ''}${conLai > loi.length ? ` · ${conLai - loi.length} dòng chưa nhập mẫu vẫn giữ tích` : ''}`,
        loi.length ? 'error' : 'success');
    } else if (loi.length) show(`Chưa xác nhận được dòng nào — lỗi: ${loi.join(', ')}`, 'error');
    if (!conLai) dongNhanh();
  };
  // ✕ ở modal = bỏ dòng khỏi lượt + bỏ tích ở trang.
  const boDongNhanh = (k) => {
    boChon([k]);
    const con = nhanhRows.filter((r) => r._key !== k);
    setNhanhRows(con);
    if (!con.length) setNhanhOpen(false);
  };

  // ── "TÍCH OQC" (01/12/2026, người dùng: "nút tích OQC hiện modal thao tác nhanh như bên KCS; cột và layout bảng giống y hệt
  //   modal Xác nhận OQC nhiều tem") ⇒ CHÍNH `OqcNhieuModal` ở chế độ quét (`traMa`). Quét mã ⇒ 1 dòng OQC (tem × nguồn): tem 15 / tem 17 thật ⇒ nguồn KCS; dữ liệu cũ quét nhãn 17 của tem gốc còn phần Sửa
  //   ⇒ nguồn SỬA; tem chỉ còn phần Sửa ⇒ SỬA. Khóa dòng = `_key` (cùng khóa ô tích của trang).
  const traTemOqc = async (code) => {
    const res = await listOqcCandidates({ search: code });
    const r = timTheoMaTem(res.data || [], code);
    if (!r) return { loi: 'Không có tem chờ OQC khớp mã này' };
    const kcs = Number(r.con_oqc_kcs) || 0;
    const sua = Number(r.con_oqc_sua) || 0;
    const quetNhan17 = /^17/.test(String(code).trim()) && !r.la_tem_sua;
    const nguon = sua > 0 && (quetNhan17 || !(kcs > 0)) ? 'SUA' : 'KCS';
    const con = nguon === 'SUA' ? sua : (kcs || Number(r.con_oqc) || 0);
    if (!(con > 0)) return { loi: 'Tem không còn phần chờ OQC' };
    return { row: {
      ...r, _key: `${r.tem_id}-${nguon}`, nguon, con_src: con, ma_tem_display: maHien(r, nguon),
      la_sua: nguon === 'SUA' || !!r.la_tem_sua, tg_kiem: tgKiem(r, nguon),
    } };
  };
  // Lưu xong: tải lại NGẦM (giữ ô tìm + bộ lọc + ô tích), bỏ tích các dòng đã xác nhận; còn dòng chưa xong ⇒ bảng ở lại.
  const sauTichOqc = (okKeys, loi, conLai) => {
    boChon(okKeys);
    load(true);
    if (okKeys.length) {
      show(`Đã xác nhận OQC ${okKeys.length} dòng${loi.length ? ` · LỖI ${loi.length}: ${loi.join(', ')}` : ''}${conLai > loi.length ? ` · ${conLai - loi.length} dòng chưa nhập mẫu` : ''}`,
        loi.length ? 'error' : 'success');
    } else if (loi.length) show(`Chưa xác nhận được dòng nào — lỗi: ${loi.join(', ')}`, 'error');
    if (!conLai) { setTichOpen(false); oTim.datConTro(); }
  };

  // Quét QR (ma_tem) → tra tem đang chờ OQC → mở modal nhập (ưu tiên nguồn KCS nếu còn).
  const onScan = async (maTem) => {
    setScanOpen(false);
    // ⚠⚠ QUAN TRỌNG NHẤT Ở MÀN NÀY: tem 17 (sửa đạt) là DÒNG TEM RIÊNG với mã RIÊNG của ERP từ
    //   06/09/2026 ⇒ quét nhãn 17 phải ra ĐÚNG tem con đó. `baseMaTem` một mình sẽ đổi `17…` thành
    //   `15…` và mở nhầm tem gốc (hoặc không thấy gì) — `timTheoMaTem` ưu tiên mã nguyên văn.
    const code = String(maTem || '').trim();
    if (!code) return;
    try {
      const res = await listOqcCandidates({ search: code });
      const r = timTheoMaTem(res.data || [], code);
      if (!r) { show(`Tem ${code} không có phần chờ OQC`, 'error'); return; }
      const kcs = Number(r.con_oqc_kcs) || 0;
      const sua = Number(r.con_oqc_sua) || 0;
      if (kcs > 0) open({ ...r, nguon: 'KCS', con_src: kcs, ma_tem_display: maHien(r, 'KCS'), la_sua: !!r.la_tem_sua });
      else if (sua > 0) open({ ...r, nguon: 'SUA', con_src: sua, ma_tem_display: maHien(r, 'SUA'), la_sua: true });
      else open({ ...r, nguon: 'KCS', con_src: Number(r.con_oqc) || 0, ma_tem_display: maHien(r, 'KCS'), la_sua: !!r.la_tem_sua });
    } catch (e) { show(e.message || 'Không tra được tem', 'error'); }
  };

  // Trạm nhận tem trả về = trạm trước của nguồn đang mở.
  // ⚠⚠ NƠI TRẢ VỀ THEO ĐÚNG LOẠI TEM (01/12/2026, người dùng: "tem 15 trả về KCS, tem 17 trả về Sửa, tem 17 giao trước cũng trả
  //   về KCS") — gương nhánh của BE `returnOqcToKcs`: tem 17 SỬA ĐẠT (`la_sua` = tem con không `kcs_tach_id`, hoặc dòng nguồn SỬA
  //   dữ liệu cũ) ⇒ Sửa · tem 15 / tem 17 GIAO TRƯỚC (`la_tem_giao_truoc`) ⇒ KCS · tem gia công ⇒ Kế hoạch. Bản cũ chỉ xét
  //   `nguon` ⇒ tem 17 sửa đạt (mang nguồn 'KCS' vì SL nằm ở `sl_kcs_dat`) hiện "Trả về KCS" nhưng BE lại trả về Sửa.
  // ⚠ 03/12/2026 (người dùng: "OQC trả về KCS thì tem quay lại màn KCS, có thông báo OQC trả về do lỗi gì. KCS tích lại, phân lỗi
  //   lại, nếu có sửa thì qua sửa"): tem 15 / tem 17 giao trước về THẲNG màn KCS kiểm lại (bỏ luồng 02/12 "vào Phân loại lỗi").
  //   Trả về KCS / Sửa BẮT BUỘC chọn LỖI OQC (Danh mục lỗi — cùng danh mục "Lỗi cho giao") + lý do ⇒ hiện ở màn nhận.
  const returnTram = editing?.la_gia_cong ? 'Kế hoạch' : (editing?.la_sua ? 'Sửa' : 'KCS');
  const canLoiTraVe = !editing?.la_gia_cong;
  const noiToi = !editing?.la_gia_cong && !editing?.la_sua ? ' — KCS kiểm lại (có hư thì Phân loại lỗi → Sửa)' : '';
  const nhanTem = (r) => {
    if (!r) return '';
    if (r.la_sua) return 'tem 17 sửa đạt';
    if (r.la_tem_giao_truoc) return 'tem 17 giao trước';
    return `tem ${/^1[3-7]/.test(r.ma_tem_display || '') ? String(r.ma_tem_display).slice(0, 2) : 15}`;
  };

  // Sau khi xác nhận / trả về 1 dòng: bỏ tích dòng đó (nếu đang tích); ô tìm là MÃ TEM vừa quét ⇒ xóa để quét tem kế; ô tìm là
  //   chữ lọc người dùng gõ (khách, đơn…) ⇒ GIỮ cùng bộ lọc + ô tích, chỉ tải lại ngầm.
  const lamMoiSauXacNhan = (row) => {
    if (row?._key) boChon([row._key]);
    if (search && laMaTemTim(search)) setSearch(''); else load(true);
    oTim.datConTro();
  };

  // Trả về ĐÚNG trạm trước theo nguồn: tem 15- / 17 giao trước → KCS (kiểm lại) · tem 17- (đã sửa) → Sửa.
  const doReturn = async () => {
    if (canLoiTraVe && !returnLoi.length) { show(`Chọn lỗi OQC trả về ${returnTram}`, 'error'); return; }
    if (!returnReason.trim()) { show(`Nhập lý do trả về ${returnTram}`, 'error'); return; }
    setSaving(true);
    try {
      await returnOqcToKcs(editing.tem_id, {
        lyDo: returnReason.trim(), nguon: editing.nguon, loaiLoiIds: canLoiTraVe ? returnLoi : [],
      });
      show(`Đã trả tem ${editing.ma_tem_display || editing.ma_tem} về ${returnTram}${noiToi}`);
      setEditing(null);
      lamMoiSauXacNhan(editing);
    } catch (e) {
      show(e.message || 'Trả về thất bại', 'error');
    } finally {
      setSaving(false);
    }
  };

  // Ghi nhận trả về cho lượt đã xác nhận (Đã hoàn thành → nút "+ Trả về").
  const moGhiNhan = (r) => setGhiNhan({ r, f: { ghiNhanTraVe: true, loaiLoiTraVeIds: [], slTungLoiTraVe: {}, soLanTraVe: '1', lyDoTraVe: '', slKiemTraVe: '' } });
  const setFGhiNhan = (fn) => setGhiNhan((g) => (g ? { ...g, f: fn(g.f) } : g));
  const luuGhiNhan = async () => {
    const { r, f } = ghiNhan;
    if (!(f.loaiLoiTraVeIds || []).length) { show('Chọn lỗi OQC trả về', 'error'); return; }
    const loiSl = loiGhiNhanSl(f);
    if (loiSl) { show(loiSl, 'error'); return; }
    setSaving(true);
    try {
      const res = await ghiNhanTraVeOqc(r.luot_id, bodyGhiNhanTraVe(f));
      show(res.message || `Đã ghi nhận trả về tem ${maHienDone(r)}`);
      setGhiNhan(null);
      setDoneLamMoi((x) => x + 1);
    } catch (e) {
      show(e.message || 'Ghi nhận thất bại', 'error');
    } finally {
      setSaving(false);
    }
  };

  const save = async () => {
    const mau = Number(form.soLuongKiem);
    const lo = Number(editing?.con_src ?? editing?.con_oqc) || 0;
    if (!form.soLuongKiem || !(mau > 0)) { show('Nhập SL bốc mẫu', 'error'); return; }
    if (lo && mau > lo) { show(`SL bốc mẫu (${mau}) vượt SL chờ OQC của lô (${lo})`, 'error'); return; }
    if (form.ketQua === 'KHONG_DAT' && ((form.soLuongDat === '' && !form.guiKhKiemTra) || Number(form.soLuongDat) > mau)) {
      show('Nhập SL đạt trong mẫu (không vượt SL bốc mẫu)', 'error'); return;
    }
    const khoa = lyDoKhoa(form);
    if (khoa) { show(khoa, 'error'); return; }
    if (form.ketQua === 'KHONG_DAT' && lo && tongSlTungLoi(form) > lo) {
      show(`Tổng SL lỗi cho giao (${tongSlTungLoi(form)}) vượt SL chờ OQC của lô (${lo})`, 'error'); return;
    }
    if (!(await hoiLyDoNghen([editing]))) return; // tem quá SLA ⇒ nhập lý do nghẽn (mig 106)
    setSaving(true);
    try {
      nhoTen.dat(KHOA_NGUOI_KIEM_OQC, form.nguoiKiem);
      const r = await recordOqc(editing.tem_id, { ...bodyOqc(form, idNguoi), nguon: editing.nguon });
      const map = {
        OQC_DAT: 'OQC đạt ✓ → TOÀN BỘ lô qua giao',
        CHO_GIAO_NGOAI_LE: 'không đạt → CHO GIAO NGOẠI LỆ toàn bộ (có owner)',
        GIU_OQC: 'không đạt → cả lô nằm lại OQC (chưa có owner cho giao)',
      };
      const chu = r.data.gui_kh_kiem_tra ? 'gửi khách hàng kiểm tra (tính Đạt) → TOÀN BỘ lô qua giao' : (map[r.data.next] || r.data.next);
      show(`OQC ${editing.ma_tem_display || editing.ma_tem}: ${chu}`, r.data.next === 'GIU_OQC' ? 'warning' : 'success');
      setEditing(null);
      lamMoiSauXacNhan(editing);
    } catch (e) {
      show(e.message || 'Lưu thất bại', 'error');
    } finally {
      setSaving(false);
    }
  };

  const colChon = {
    key: '_chon',
    selection: true,
    header: (
      <input type="checkbox" checked={tatCaDaChon} onChange={chonTatCa} title="Chọn mọi dòng đang hiện"
        className="h-4 w-4 rounded border-line text-primary focus:ring-primary/30" />
    ),
    render: (r) => (
      <input type="checkbox" checked={chon.has(r._key)} onChange={() => doiChon(r._key)}
        className="h-4 w-4 rounded border-line text-primary focus:ring-primary/30" />
    ),
  };
  const columns = [
    ...(canOqc ? [colChon] : []),
    { key: 'ma_tem', header: 'Tem', render: (r) => (<>
      <div className="flex flex-wrap items-center gap-1.5">
        {/* ⚠ `la_sua` = tem 17 THẬT (tem con, mig 091) HOẶC dòng nguồn SỬA của dữ liệu cũ. Tem con
            mang số lượng ở `sl_kcs_dat` nên `nguon` gửi lên backend vẫn là 'KCS' (đúng sổ cái) —
            chỉ NHÃN hiển thị mới theo `la_sua`. Đừng gộp 2 khái niệm này làm một. */}
        <Badge tone={r.la_gia_cong ? 'success' : r.la_sua ? 'warning' : 'info'}>{r.ma_tem_display || r.ma_tem}</Badge>
        <span className="text-[11px] text-ink-soft">{loaiTem(r)}</span>
        <XacNhanLaiBadge r={r} />
      </div>
      {laHaiCongDoan(r.luong_sx) && <div className="mt-1"><CongDoanBadge luong={r.luong_sx} gd={r.giai_doan} pa={r.phuong_an_in} kieng={kiengCuaDong(r)} /></div>}
    </>) },
    { key: 'khach_don', header: 'Khách hàng · Đơn hàng', render: (r) => (
      <div className="leading-tight">
        <div className="font-medium text-ink">{r.ten_khach_hang || '—'}</div>
        <div className="text-xs text-ink-soft">{r.ma_don_hang || '—'}</div>
      </div>
    ) },
    { key: 'ma_hang', header: 'Mã hàng', render: (r) => r.ma_hang || '—' },
    { key: 'mau_kich', header: 'Màu · Kích (vải/phim)', render: (r) => (
      <div className="leading-tight">
        <div className="text-ink">{r.mau_vai || '—'}</div>
        <div className="text-xs text-ink-soft">{[r.kich_vai, r.kich_phim].filter(Boolean).join(' · ') || '—'}</div>
      </div>
    ) },
    { key: 'chuyen', header: 'Chuyền', render: (r) => r.ten_chuyen || '—' },
    { key: 'nha_gia_cong', header: 'Nhà gia công', render: (r) => r.nha_gia_cong || '—' },
    { key: 'nguoi_truoc', header: 'Người XN trạm trước', render: (r) => r.nguoi_truoc || '—' },
    { key: 'tg_kiem', header: 'Ngày kiểm', className: 'whitespace-nowrap tabular-nums', render: (r) => fmtNgayGio(r.tg_kiem) },
    { key: 'so_luong', header: 'SL in', className: 'text-right tabular-nums', render: (r) => fmtNum(r.so_luong) },
    { key: 'con_src', header: 'Còn OQC', className: 'text-right tabular-nums font-medium text-primary', render: (r) => fmtNum(r.con_src ?? r.con_oqc) },
    { key: 'actions', header: '', className: 'text-right', render: (r) =>
      canOqc && <Button className="px-3 py-1.5" onClick={() => open(r)}>Kiểm OQC</Button> },
  ];

  return (
    <div>
      <Toolbar title="OQC — Kiểm cuối" subtitle="Kiểm cuối theo tem trước giao hàng"
        search={search} onSearch={setSearch} searchPlaceholder="Quét/nhập mã tem..." searchRef={oTim.ref}>
        {canOqc && <Button variant="secondary" icon="scan-line" onClick={() => setScanOpen(true)}>Quét QR</Button>}
        {canOqc && <Button icon="barcode" onClick={() => setTichOpen(true)}>Tích OQC</Button>}
        <div className="flex items-center gap-1.5 text-xs text-ink-soft">
          <span>Ngày in tem</span>
          <div className="w-60"><DateRangePicker value={range} onChange={setRange} placeholder="Chọn khoảng ngày in tem" /></div>
          {(range.from || range.to) && <button type="button" onClick={() => setRange({ from: '', to: '' })} className="text-ink-soft hover:text-danger" aria-label="Bỏ lọc ngày"><Icon name="x" size={14} /></button>}
        </div>
        <div className="flex items-center gap-1.5 text-xs text-ink-soft">
          <span>Ngày kiểm</span>
          <div className="w-60"><DateRangePicker value={rangeKiem} onChange={setRangeKiem} placeholder="Chọn khoảng ngày kiểm" /></div>
          {(rangeKiem.from || rangeKiem.to) && <button type="button" onClick={() => setRangeKiem({ from: '', to: '' })} className="text-ink-soft hover:text-danger" aria-label="Bỏ lọc ngày kiểm"><Icon name="x" size={14} /></button>}
        </div>
        {canOqc && dsChon.length > 0 && (<>
          <Button icon="check-circle" onClick={moNhanh}>Xác nhận nhanh ({dsChon.length})</Button>
          <Button chiXemOk variant="ghost" icon="x" onClick={() => setChon(new Set())}>Bỏ tích</Button>
        </>)}
        <FilterToggle open={showFilters} count={activeCount} onClick={() => setShowFilters((v) => !v)} />
        <NghenButton rows={rows} trangThai={(r) => evalSla(r.tg_vao, r.sla_phut, r.canh_bao_truoc_phut, now).status} onClick={() => setNghenOpen(true)} />
        {/* Laptop/PC (từ `md`) giữ NGUYÊN dãy nút cũ (29/10/2026, người dùng chốt); điện thoại gom vào menu "Thêm". */}
        <span className="hidden md:contents">
          <Button chiXemOk variant="ghost" icon="check-circle" onClick={() => setDoneOpen(true)}>Đã hoàn thành</Button>
          <Button chiXemOk variant="ghost" icon="history" onClick={() => setHistOpen(true)}>Lịch sử</Button>
        </span>
        <MenuNut className="md:hidden" nhom={[{ muc: [
          { ten: 'Đã hoàn thành', icon: 'check-circle', chiXemOk: true, onClick: () => setDoneOpen(true) },
          { ten: 'Lịch sử', icon: 'history', chiXemOk: true, onClick: () => setHistOpen(true) },
        ] }]} />
        <Badge tone="warning">{displayRows.length} dòng chờ OQC</Badge>
      </Toolbar>

      <FieldFilters fields={truongLoc} values={filters} onField={setField} onClear={clearFilters} open={showFilters} />

      <OwnerHint tram="OQC" className="mb-3" />

      <DataTable columns={columns} rows={displayRows} loading={loading} rowKey="_key"
        rowClassName={(r) => slaRowClass(evalSla(r.tg_vao, r.sla_phut, r.canh_bao_truoc_phut, now).status)}
        emptyText="Không có tem nào chờ OQC" />

      {/* Panel xác nhận 1 tem rộng NỬA MÀN HÌNH (01/12/2026, người dùng) — điện thoại vẫn tràn màn. */}
      <SidePanel
        open={!!editing}
        onClose={() => setEditing(null)}
        width="md:max-w-[50vw]"
        title={`OQC — ${editing?.ma_tem_display || editing?.ma_tem || ''}`}
        footer={
          <>
            {lyDoKhoa(form) && <span className="mr-auto text-xs text-warning">{lyDoKhoa(form)}</span>}
            <Button chiXemOk variant="ghost" onClick={() => setEditing(null)}>Hủy</Button>
            <Button onClick={save} loading={saving} disabled={!!lyDoKhoa(form)} title={lyDoKhoa(form) || undefined}>Xác nhận</Button>
          </>
        }
      >
        <div className="mb-3 rounded-control bg-surface-muted px-3 py-2 text-sm text-ink-soft">
          {editing?.ma_lenh_san_xuat} · {editing?.phan_list} · SL in {fmtNum(editing?.so_luong)}
          <span className="ml-1 font-semibold text-primary">· cả lô chờ OQC {fmtNum(editing?.con_src ?? editing?.con_oqc)}</span>
          <span className={`ml-1 rounded px-1.5 py-0.5 text-[11px] font-semibold ${editing?.la_sua ? 'bg-amber-100 text-amber-700' : 'bg-sky-100 text-sky-700'}`}>
            {editing?.la_gia_cong ? 'Tem gia công' : editing?.la_sua ? 'Nguồn đã sửa (tem 17)' : `Nguồn từ KCS (${nhanTem(editing)})`}
          </span>
        </div>
        {xacNhanLai(editing) && (
          <div className="mb-3 whitespace-pre-line rounded-control border border-violet-200 bg-violet-50 px-3 py-2 text-xs text-violet-800 dark:border-violet-900/60 dark:bg-violet-950/40 dark:text-violet-200">
            <b>Tem đã được xác nhận lại sau khi OQC trả về.</b>{'\n'}{moTaXacNhanLai(xacNhanLai(editing))}
          </div>
        )}
        <div className="mb-1 rounded-control border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-700 dark:border-sky-900/60 dark:bg-sky-950/40 dark:text-sky-300">
          Kiểm <b>bốc mẫu</b>: chọn <b>Đạt</b> → <b>toàn bộ {fmtNum(editing?.con_src ?? editing?.con_oqc)} pcs</b> của lô qua giao. Chọn <b>Không đạt</b> → phải có <b>owner + lỗi + lý do cho giao</b> (cả lô cho giao ngoại lệ); không cho giao thì <b>Trả về {returnTram}</b>.
        </div>
        <div className="grid grid-cols-2 gap-x-4">
          <Field label="SL bốc mẫu" required hint="Số lấy mẫu ra kiểm">
            <Input type="number" min="1" value={form.soLuongKiem} autoFocus
              onChange={(e) => doiBocMau(e.target.value)} />
          </Field>
          <Field label="SL đạt trong mẫu" hint="Đạt = đạt hết mẫu; nhỏ hơn mẫu ⇒ tự chuyển Không đạt">
            <Input type="number" min="0" value={form.soLuongDat} onChange={(e) => doiSlDat(e.target.value)} />
          </Field>
        </div>
        <Field label="Kết quả">
          <div className="flex gap-2">
            <button type="button" onClick={chonDat}
              className={`flex-1 rounded-control border px-4 py-2.5 text-sm font-semibold transition ${
                form.ketQua === 'DAT' ? 'border-emerald-300 bg-emerald-50 text-emerald-700' : 'border-line text-ink-soft'
              }`}>Đạt</button>
            <button type="button" onClick={() => setForm({ ...form, ketQua: 'KHONG_DAT' })}
              className={`flex-1 rounded-control border px-4 py-2.5 text-sm font-semibold transition ${
                form.ketQua === 'KHONG_DAT' ? 'border-rose-300 bg-rose-50 text-rose-700' : 'border-line text-ink-soft'
              }`}>Không đạt</button>
          </div>
        </Field>

        <ONguoiKiemChoGiao f={form} setF={setForm} users={users} dsTen={dsTen} dsLoi={dsLoi} />

        {/* Trả về trạm trước theo nguồn — tem 15- / 17 giao trước về KCS kiểm lại, tem 17 sửa đạt về Sửa (kèm lỗi OQC + lý do) */}
        <div className="mt-3 border-t border-line pt-3">
          {!returnMode ? (
            <button type="button" onClick={() => setReturnMode(true)}
              className="text-xs font-medium text-danger hover:underline">↩ Trả về {returnTram}</button>
          ) : (
            <div className="rounded-control border border-rose-200 bg-rose-50 p-3 dark:border-rose-900/60 dark:bg-rose-950/40">
              <p className="mb-2 text-xs font-medium text-rose-700 dark:text-rose-300">
                Trả <b>toàn bộ {fmtNum(editing?.con_src ?? editing?.con_oqc)} pcs</b> của lô{' '}
                {editing?.la_gia_cong
                  ? <>(tem gia công) về <b>Kế hoạch</b> — tem bị hủy, chờ trả lại nhà gia công</>
                  : editing?.la_sua
                    ? <>đã sửa ({nhanTem(editing)}) về <b>Sửa</b> để sửa lại</>
                    : <>({nhanTem(editing)}) về <b>KCS</b> để kiểm lại — có hư thì Phân loại lỗi lại rồi Sửa</>}
                {canLoiTraVe ? ' (kèm lỗi OQC + lý do bắt buộc — hiện ở màn nhận).' : ' (kèm lý do bắt buộc).'}
              </p>
              {canLoiTraVe && (
                <Field label="Lỗi OQC" required hint="Chọn ở Danh mục lỗi — được chọn nhiều lỗi">
                  <ChonNhieu value={returnLoi} onChange={setReturnLoi}
                    options={dsLoi || []} getValue={(l) => l.id} getLabel={nhanLoi} getSearch={timLoi}
                    placeholder="Gõ mã hoặc tên lỗi để tìm..." />
                </Field>
              )}
              <Field label={`Lý do trả về ${returnTram}`} required>
                <Textarea rows={2} value={returnReason} onChange={(e) => setReturnReason(e.target.value)}
                  placeholder={`Vì sao trả về ${returnTram}...`} />
              </Field>
              <div className="flex justify-end gap-2">
                <Button chiXemOk variant="ghost" className="px-3 py-1.5" onClick={() => { setReturnMode(false); setReturnReason(''); setReturnLoi([]); }}>Hủy</Button>
                <Button variant="danger" className="px-3 py-1.5" onClick={doReturn} loading={saving}
                  disabled={!returnReason.trim() || (canLoiTraVe && !returnLoi.length)}>Trả về {returnTram}</Button>
              </div>
            </div>
          )}
        </div>
      </SidePanel>

      <HistoryPanel open={histOpen} onClose={() => setHistOpen(false)}
        title="Lịch sử OQC" fetcher={oqcHistory} taiLai={huyLs.taiLai}
        extraColumns={[
          { key: 'so_lan_tra_ve', header: 'Trả về trước', render: (r) => <CoTraVeTruoc r={r} trong="—" /> },
          { key: 'ghi_nhan_tra_ve', header: 'Ghi nhận trả về', render: (r) => <GhiNhanTraVeCell r={r} /> },
          ...(huyLs.cotHuy || []),
        ]} />
      {huyLs.modal}
      <DonePanel open={doneOpen} onClose={() => setDoneOpen(false)}
        title="Tem đã OQC" maHeader="Tem" fetcher={oqcDone} timMoiNgay khoangNgay lamMoi={doneLamMoi}
        columns={({ nhieuNgay }) => [
          // Ghi nhận trả về cho lượt đã xác nhận (03/12/2026) — hàng đã kiểm lại ngoài xưởng, chỉ ghi lại lần trả về + lỗi.
          ...(canOqc ? [{ key: 'ghi_nhan_tv', header: 'Trả về', render: (r) => (r.luot_id ? (
            <button type="button" onClick={() => moGhiNhan(r)} title="Ghi nhận lần OQC trả về của tem này (lỗi gì)"
              className="whitespace-nowrap rounded-control border border-rose-300 px-2 py-0.5 text-xs font-medium text-rose-700 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-300 dark:hover:bg-rose-950/40">
              + Ghi nhận
            </button>
          ) : null) }] : []),
          { key: 'ma', header: 'Tem', className: 'whitespace-nowrap', render: (r) => (
            <div>
              <Badge tone={laSuaDone(r) ? 'warning' : 'info'}>{maHienDone(r)}</Badge>
              <CoTraVeTruoc r={r} />
            </div>
          ) },
          { key: 'nguon', header: 'Nguồn', render: (r) => (r.nguon === 'SUA' ? 'Sửa' : 'KCS') },
          { key: 'ghi_nhan_tra_ve', header: 'Ghi nhận trả về', render: (r) => <GhiNhanTraVeCell r={r} /> },
          { key: 'ten_khach_hang', header: 'Khách hàng', className: 'font-medium text-ink', render: (r) => r.ten_khach_hang || '—' },
          { key: 'ma_don_hang', header: 'Đơn hàng', render: (r) => r.ma_don_hang || '—' },
          { key: 'ma_hang', header: 'Mã hàng', render: (r) => r.ma_hang || '—' },
          { key: 'mau_vai', header: 'Màu vải', render: (r) => r.mau_vai || '—' },
          { key: 'kich_vai', header: 'Kích vải', render: (r) => r.kich_vai || '—' },
          { key: 'kich_phim', header: 'Kích phim', render: (r) => r.kich_phim || '—' },
          { key: 'tinh_chat_in', header: 'Tính chất in', render: (r) => <TinhChatInCell value={r.tinh_chat_in} /> },
          { key: 'ten_chuyen', header: 'Chuyền', render: (r) => r.ten_chuyen || r.ma_chuyen || '—' },
          { key: 'nha_gia_cong', header: 'Nhà gia công', render: (r) => r.nha_gia_cong || '—' },
          { key: 'so_luong', header: 'SL đạt', className: 'text-right tabular-nums', render: (r) => fmtNum(r.so_luong) },
          { key: 'sl_qua_giao', header: 'SL qua giao', className: 'text-right tabular-nums font-medium text-primary', render: (r) => fmtNum(r.sl_qua_giao) },
          { key: 'han_giao_hang', header: 'Hạn giao', render: (r) => <HanGiaoCell value={r.han_giao_hang} /> },
          // Xem nhiều ngày (khoảng ngày / tìm mọi ngày) ⇒ hiện cả NGÀY + giờ.
          { key: 'tg', header: nhieuNgay ? 'Ngày giờ HT' : 'Giờ HT', className: 'whitespace-nowrap tabular-nums',
            render: (r) => (r.tg ? (nhieuNgay ? fmtNgayGio(r.tg) : new Date(r.tg).toLocaleTimeString('vi-VN')) : '') },
          // Người kiểm · owner + lý do cho giao (01/12/2026) — lượt cũ chưa nhập người kiểm ⇒ "—".
          { key: 'nguoi_kiem', header: 'Người kiểm', render: (r) => r.nguoi_kiem || '—' },
          { key: 'owner_cho_giao', header: 'Owner cho giao', render: (r) => (r.owner_cho_giao
            ? (
              <div className="min-w-[140px] leading-tight">
                <div className="font-medium text-warning">{r.owner_cho_giao}</div>
                {r.ly_do_cho_giao && <div className="text-xs text-ink-soft">{r.ly_do_cho_giao}</div>}
              </div>
            ) : '—') },
          // Lỗi cho giao (01/12/2026) — chọn từ Danh mục lỗi khi Không đạt; lượt cũ / lượt đạt ⇒ "—".
          { key: 'loi_cho_giao', header: 'Lỗi cho giao', render: (r) => (r.ma_loi_cho_giao
            ? (
              <div className="min-w-[140px] leading-tight">
                {/* Có SL từng lỗi (10/12/2026) ⇒ mỗi lỗi 1 dòng "MÃ ×SL". */}
                {Array.isArray(r.ds_loi_cho_giao) && r.ds_loi_cho_giao.some((l) => l.sl_loi != null)
                  ? r.ds_loi_cho_giao.map((l) => (
                    <div key={l.loai_loi_id || l.ma_loi} title={l.ten_loi || ''}>
                      <span className="font-medium text-danger">{l.ma_loi}</span>
                      <span className="text-xs text-ink-soft"> {l.ten_loi}</span>
                      {l.sl_loi != null && <span className="text-xs font-medium text-danger"> ×{fmtNum(l.sl_loi)}</span>}
                    </div>
                  ))
                  : (
                    <>
                      <div className="font-medium text-danger">{r.ma_loi_cho_giao}</div>
                      {r.ten_loi_cho_giao && <div className="text-xs text-ink-soft">{r.ten_loi_cho_giao}</div>}
                    </>
                  )}
                {r.sl_loi_cho_giao != null && r.sl_loi_cho_giao !== '' && <div className="text-xs font-medium text-danger">SL lỗi {fmtNum(r.sl_loi_cho_giao)}</div>}
                {r.ghi_chu_loi_cho_giao && <div className="text-xs italic text-ink-soft">Ghi chú: {r.ghi_chu_loi_cho_giao}</div>}
              </div>
            ) : '—') },
          { key: 'nguoi', header: 'Người xác nhận', render: (r) => r.nguoi || '—' },
        ]}
        // Excel theo ĐÚNG khuôn tờ "DANH SÁCH KIỂM TRA CHẤT LƯỢNG ĐẦU RA QCO" (14/10/2026) — `utils/exportDanhSachOqc.js`.
        xuatExcel={({ rows: ds, date, den }) => exportDanhSachOqc(ds, { tuNgay: date, denNgay: den, maTem: maHienDone })} />

      <Modal open={!!ghiNhan} onClose={() => (saving ? null : setGhiNhan(null))} size="md"
        title={ghiNhan ? `Ghi nhận trả về — ${maHienDone(ghiNhan.r)}` : 'Ghi nhận trả về'}
        footer={(
          <>
            <Button chiXemOk variant="ghost" onClick={() => setGhiNhan(null)} disabled={saving}>Hủy</Button>
            <Button onClick={luuGhiNhan} loading={saving} disabled={!ghiNhan || !(ghiNhan.f.loaiLoiTraVeIds || []).length}>Ghi nhận</Button>
          </>
        )}>
        {ghiNhan && (
          <div className="space-y-3">
            <p className="text-sm text-ink-soft">
              Ghi lại lần OQC đã trả tem này về (hàng đã kiểm lại xong). Tem <b>không</b> bị đẩy về KCS — chỉ đánh dấu "Có trả về" ở lượt
              OQC này và ở báo cáo CLSP / Kiểm hàng.
            </p>
            <OGhiNhanTraVe f={ghiNhan.f} setF={setFGhiNhan} dsLoi={dsLoi} luonMo />
          </div>
        )}
      </Modal>

      {/* OQC quét MÃ VẠCH trên tem là chính ⇒ mở ra đã ở chế độ mã vạch (vẫn bấm đổi sang QR được). */}
      <QrScanner open={scanOpen} onClose={() => setScanOpen(false)} onResult={onScan} cheDoMacDinh="barcode" />

      <NghenListModal open={nghenOpen} onClose={() => setNghenOpen(false)}
        tenMan="OQC" rows={rows} trangThai={(r) => evalSla(r.tg_vao, r.sla_phut, r.canh_bao_truoc_phut, now).status} tenFile="nghen-oqc"
        maTrang="CL_OQC" />
      {lyDoNghenModal}

      {/* TÍCH OQC — CHÍNH bảng Xác nhận OQC nhiều tem ở chế độ quét (01/12/2026): mở trống, quét mã ở dòng cuối để thêm tem. */}
      <OqcNhieuModal open={tichOpen} rows={KHONG_DONG} traMa={traTemOqc} tieuDe="Tích OQC"
        onClose={() => { setTichOpen(false); oTim.datConTro(); }} onXong={sauTichOqc}
        truocXacNhan={(rs) => hoiLyDoNghen(rs)} show={show} users={users} dsTen={dsTen} idTheoTen={idTheoTen} dsLoi={dsLoi} />

      {/* XÁC NHẬN NHIỀU TEM — modal gần toàn màn hình, nhập thông tin TỪNG tem (01/12/2026). */}
      <OqcNhieuModal open={nhanhOpen} rows={nhanhRows} onClose={dongNhanh} onXong={sauNhanh} onBo={boDongNhanh}
        truocXacNhan={(rs) => hoiLyDoNghen(rs)} show={show} users={users} dsTen={dsTen} idTheoTen={idTheoTen} dsLoi={dsLoi} />
      <Toast toast={toast} />
    </div>
  );
}

// Người kiểm (luôn) · ô "Gửi khách hàng kiểm tra" (luôn, ngay dưới người kiểm — Đạt hay Không đạt đều có) · khung owner / lỗi / lý do
//   cho giao CHỈ HIỆN KHI KẾT QUẢ "KHÔNG ĐẠT" (03/12/2026, người dùng chốt — thay luật "luôn hiện" 01/12) ở form lẻ (SidePanel; modal
//   nhiều tem có cột riêng). Không đạt (chưa tích gửi KH) ⇒ bắt buộc cả ba; tích gửi KH ⇒ tính Đạt, cả ba không bắt buộc.
function ONguoiKiemChoGiao({ f, setF, users, dsTen, dsLoi }) {
  const guiKh = !!f.guiKhKiemTra;
  const chonKhongDat = f.ketQua === 'KHONG_DAT';
  const khongDat = chonKhongDat && !guiKh; // bắt buộc owner / lỗi / lý do
  return (
    <div className="space-y-3">
      <Field label="Người kiểm" required>
        <SearchableSelect chapNhanTuDo options={dsTen} value={f.nguoiKiem}
          getValue={tenNguoi} getLabel={tenNguoi} getSearch={timNguoi}
          onChange={(v) => setF((x) => ({ ...x, nguoiKiem: v }))}
          placeholder="Chọn hoặc gõ tên người kiểm…" />
      </Field>
      {/* GỬI KHÁCH HÀNG KIỂM TRA (03/12/2026): hàng lỗi không hủy được ⇒ gửi khách xem; tích = TÍNH ĐẠT, xác nhận được ngay. */}
      <label className="flex cursor-pointer items-center gap-2 rounded-control border border-violet-300 bg-violet-50 px-3 py-2 text-sm font-medium text-violet-800 dark:border-violet-900/60 dark:bg-violet-950/40 dark:text-violet-300">
        <input type="checkbox" className="h-4 w-4 accent-primary" checked={guiKh}
          onChange={(e) => { const v = e.target.checked; setF((x) => ({ ...x, guiKhKiemTra: v })); }} />
        Gửi khách hàng kiểm tra
        <span className="text-xs font-normal">(tính là Đạt — cả lô qua giao)</span>
      </label>
      {chonKhongDat && (
      <div className={`rounded-control border p-3 ${khongDat
        ? 'border-amber-200 bg-amber-50 dark:border-amber-900/60 dark:bg-amber-950/40'
        : 'border-line bg-surface-muted'}`}>
        <p className={`mb-2 text-xs ${khongDat ? 'font-medium text-amber-700 dark:text-amber-300' : 'text-ink-soft'}`}>
          {guiKh ? 'Đã tích Gửi khách hàng kiểm tra (tính Đạt): owner / lỗi / lý do không bắt buộc (lỗi chọn thì vẫn lưu).'
            : <>Không đạt: <b>bắt buộc</b> chọn owner chịu trách nhiệm + lỗi cho giao + nhập lý do mới xác nhận được — toàn bộ lô <b>cho giao ngoại lệ</b>.</>}
        </p>
        <Field label="Owner cho giao (chịu trách nhiệm)" required={khongDat}>
          <SearchableSelect value={f.ownerChoGiaoId}
            onChange={(v) => setF((x) => ({ ...x, ownerChoGiaoId: v }))}
            options={users} getValue={(u) => u.id} getLabel={(u) => u.ho_ten || u.ten_dang_nhap || ''}
            getSearch={(u) => `${u.ho_ten || ''} ${u.ten_dang_nhap || ''}`} placeholder="Gõ tên hoặc tên đăng nhập để tìm..." />
        </Field>
        {/* Chọn NHIỀU lỗi cho 1 tem (02/12/2026). */}
        <Field label="Lỗi cho giao (Danh mục lỗi — chọn được nhiều)" required={khongDat}>
          <ChonNhieu value={f.loaiLoiChoGiaoIds || []}
            onChange={(v) => setF((x) => ({ ...x, loaiLoiChoGiaoIds: v }))}
            options={dsLoi || []} getValue={(l) => l.id} getLabel={nhanLoi} getSearch={timLoi}
            placeholder="Gõ mã hoặc tên lỗi để tìm..." />
        </Field>
        {/* SL TỪNG LỖI CHO GIAO (10/12/2026) — mỗi lỗi đã chọn 1 ô; nhiều lỗi ⇒ bắt buộc; tổng ≤ SL chờ OQC của lô (BE 422). */}
        <div className="mb-3"><OSlTungLoi f={f} dsLoi={dsLoi} onDoi={setF} /></div>
        <Field label="Lý do cho giao" required={khongDat}>
          <Textarea rows={2} value={f.lyDoChoGiao} onChange={(e) => { const v = e.target.value; setF((x) => ({ ...x, lyDoChoGiao: v })); }}
            placeholder="Vì sao cho giao dù không đạt..." />
        </Field>
        {/* GHI CHÚ LỖI CHO GIAO (10/12/2026) — tùy chọn, ra cột "Ghi chú" Excel QCO. */}
        <Field label="Ghi chú lỗi cho giao">
          <Textarea rows={2} value={f.ghiChuLoiChoGiao || ''} maxLength={500}
            onChange={(e) => { const v = e.target.value; setF((x) => ({ ...x, ghiChuLoiChoGiao: v })); }}
            placeholder="Tùy chọn — hiện ở cột Ghi chú của Excel QCO..." />
        </Field>
      </div>
      )}
      <OGhiNhanTraVe f={f} setF={setF} dsLoi={dsLoi} />
    </div>
  );
}

// GHI NHẬN TRẢ VỀ (03/12/2026, người dùng: "ở OQC cho ghi nhận lại những lần trả về, nhập trả về là lỗi gì"): tem đã bị OQC trả về
//   và KCS đã kiểm lại ngoài xưởng trước khi tích trên hệ thống ⇒ tích ô này để GHI LẠI lần trả về (không đẩy tem về KCS).
//   Lượt OQC mang dấu "Có trả về ×n"; báo cáo CLSP / Kiểm hàng đánh dấu tem. Dùng cả ở form lẻ và hộp ghi nhận cho lượt đã xác nhận.
function OGhiNhanTraVe({ f, setF, dsLoi, luonMo = false }) {
  const mo = luonMo || !!f.ghiNhanTraVe;
  return (
    <div className={`rounded-control border p-3 ${mo ? 'border-rose-200 bg-rose-50 dark:border-rose-900/60 dark:bg-rose-950/40' : 'border-line bg-surface-muted'}`}>
      {!luonMo && (
        <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-ink">
          <input type="checkbox" className="h-4 w-4 accent-primary" checked={!!f.ghiNhanTraVe}
            onChange={(e) => { const v = e.target.checked; setF((x) => ({ ...x, ghiNhanTraVe: v })); }} />
          Ghi nhận trả về <span className="text-xs font-normal text-ink-soft">(tem này đã bị OQC trả về, đã kiểm lại xong)</span>
        </label>
      )}
      {mo && (
        <div className={luonMo ? '' : 'mt-2'}>
          <Field label="Lỗi OQC trả về (Danh mục lỗi — chọn được nhiều)" required>
            <ChonNhieu value={f.loaiLoiTraVeIds || []}
              onChange={(v) => setF((x) => ({ ...x, loaiLoiTraVeIds: v }))}
              options={dsLoi || []} getValue={(l) => l.id} getLabel={nhanLoi} getSearch={timLoi}
              placeholder="Gõ mã hoặc tên lỗi để tìm..." />
          </Field>
          {/* SL TỪNG LỖI (10/12/2026) — mỗi lỗi đã chọn 1 ô, SL lỗi = tổng (≤ SL kiểm); SL kiểm vẫn 1 ô. */}
          <div className="mb-3"><OSlTungLoi f={f} dsLoi={dsLoi} onDoi={setF} traVe /></div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="SL lỗi (tổng)">
              <Input value={tongSlTungLoiTraVe(f) ?? ''} placeholder="= tổng SL từng lỗi" readOnly tabIndex={-1} className="bg-surface-muted" />
            </Field>
            <Field label="SL kiểm">
              <Input type="number" min="0" value={f.slKiemTraVe ?? ''} placeholder="Tùy chọn"
                onChange={(e) => { const v = e.target.value; setF((x) => ({ ...x, slKiemTraVe: v })); }} />
            </Field>
          </div>
          {loiGhiNhanSl(f) && <p className="mt-1 text-xs text-danger">{loiGhiNhanSl(f)}</p>}
          <div className="mt-3 grid grid-cols-3 gap-3">
            <Field label="Số lần trả về" required>
              <Input type="number" min="1" max="10" value={f.soLanTraVe}
                onChange={(e) => { const v = e.target.value; setF((x) => ({ ...x, soLanTraVe: v })); }} />
            </Field>
            <div className="col-span-2">
              <Field label="Lý do / ghi chú">
                <Input value={f.lyDoTraVe} maxLength={500}
                  onChange={(e) => { const v = e.target.value; setF((x) => ({ ...x, lyDoTraVe: v })); }} placeholder="Tùy chọn" />
              </Field>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
