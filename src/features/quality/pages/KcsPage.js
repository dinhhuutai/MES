import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import NghenListModal, { NghenButton } from '../../../components/common/NghenListModal';
import TraVeListModal, { TraVeListButton, TRA_VE_THEO_MAN } from '../../../components/common/TraVeListModal';
import useSiSoLoc from '../../../hooks/useSiSoLoc';
import Toolbar from '../../../components/common/Toolbar';
import MenuNut from '../../../components/common/MenuNut';
import OwnerHint from '../../../components/common/OwnerHint';
import DataTable from '../../../components/common/DataTable';
import Badge from '../../../components/common/Badge';
import TraVeBadge, { TomTatTraVe } from '../../../components/common/TraVeBadge';
import TraVeFilter from '../../../components/common/TraVeFilter';
import KhoiTraVeTrenDau, { biTraVe, cotKhoiTraVe } from '../../../components/common/KhoiTraVeTrenDau';
import { locTraVe } from '../../../utils/traVeNgay';
import Button from '../../../components/common/Button';
import SidePanel from '../../../components/common/SidePanel';
import Modal from '../../../components/common/Modal';
import Toast from '../../../components/common/Toast';
import HistoryPanel from '../../../components/common/HistoryPanel';
import DonePanel, { COT_EXCEL_GIO_HT } from '../../../components/common/DonePanel';
import TemJourneyPanel from '../../../components/common/TemJourneyPanel';
import QrScanner from '../../../components/common/QrScanner';
import DateRangePicker from '../../../components/common/DateRangePicker';
import TinhChatInCell from '../../../components/common/TinhChatInCell';
import HanGiaoCell from '../../../components/common/HanGiaoCell';
import Icon from '../../../components/common/Icon';
import { Field, Input } from '../../../components/common/controls';
import useToast from '../../../hooks/useToast';
import useSocketReload from '../../../hooks/useSocketReload';
import useHoanTai from '../../../hooks/useHoanTai';
import usePermissions from '../../../hooks/usePermissions';
import useHuyLichSu from '../../../hooks/useHuyLichSu';
import useOTimKiem from '../../../hooks/useOTimKiem';
import { listKcsCandidates, recordKcs, gopTem, kcsHistory, kcsDone, getTemHanhTrinh, huyKcsLichSu, luuNguoiKiemKcs, kcsTonChuaKiem } from '../../../services/qualityService';
import useHangDoi from '../../../hooks/useHangDoi';
import HangDoiNut from '../../../components/common/HangDoiNut';
import exportPhieuChuaKiem, { tongTon } from '../utils/exportPhieuChuaKiem';
import XuatTonKcsModal from '../components/XuatTonKcsModal';
import { redryTem, getTemLabel } from '../../../services/productionService';
import { printKcsGiaoTemNhieu, moSanCuaSoIn, dongCuaSoIn } from '../../production/utils/printTemLabel';
import InTemKcsModal from '../components/InTemKcsModal';
import { fmtNum, fmtDateTime, timTheoMaTem } from '../../../utils/format';
import useNow from '../../../hooks/useNow';
import { evalSla, slaRowClass } from '../../../utils/sla';
import useLyDoNghen from '../../../hooks/useLyDoNghen';
import VuaQuet from '../../../components/common/VuaQuet';
import KcsNhieuModal, { danhGiaKcs, coGiaoTruoc, formMoi as formKcsMoi, O_SO as O_SO_KCS } from '../components/KcsNhieuModal';
import TichTemNhapModal from '../../../components/common/TichTemNhapModal';
import KiemTruocKhoModal from '../components/KiemTruocKhoModal';
import { trangThaiSla } from '../../../utils/nghen';
import SearchableSelect from '../../../components/common/SearchableSelect';
import useDsNguoi, { tenNguoi, timNguoi, nhoTen, KHOA_NGUOI_KIEM } from '../../../hooks/useDsNguoi';
// Badge công đoạn của tem (phần in 2 công đoạn) dưới mã tem — 14/11/2026.
import CongDoanBadge from '../../../components/common/CongDoanBadge';
import { laHaiCongDoan, kiengCuaDong } from '../../../utils/luongSanXuat';

// ⚠ ĐÃ BỎ 2 Ô `soLuongSua` (Quyết định sửa) + `soLuongHuy` (Số lượng hủy) — chốt 04/09/2026:
//   KCS chỉ chốt ĐẠT/HƯ, việc chia HƯ thành sửa–hủy làm ở trang *Sản xuất › Phân loại lỗi* (mig 075,
//   "con số ở đó là CHÍNH THỨC"). Backend vẫn nhận 2 khóa này để tương thích ngược — xem `recordKcs`.
const empty = { soLuongDat: '', soLuongHu: '', soLuongThieu: '', soLuongDu: '', soLuongMau: '', nguoiKiem: '' };
// Tối đa số tem tích để xác nhận 1 lượt (27/10/2026) — mỗi tem 1 lần gọi recordKcs tuần tự.
const TOI_DA_TICH = 100;
// Ô nhập của bảng "Tích tem" (29/10/2026) — cùng bộ ô với modal xác nhận nhiều tem; + cột NGƯỜI KIỂM ở cuối (09/11/2026,
//   dựng trong component vì cần danh sách người).
const TRUONG_SO_KCS = O_SO_KCS.map(([k, label]) => ({ k, label }));
// ⚠⚠ NGƯỜI KIỂM BẮT BUỘC ở mọi chỗ xác nhận KCS (09/11/2026, người dùng: "thêm cột người kiểm … ở các chỗ xác nhận của KCS
//   nữa và gửi dữ liệu Sh6 phải là của tên người này") — BE `recordKcs` chặn 422 `NO_NGUOI_KIEM`, Sh6 gửi người này ở
//   `dsthoin`. Điền sẵn tên vừa dùng trên máy này (`nhoTen`) để quét liên tục không phải gõ lại.
const thieuNguoiKiem = (f) => !String((f && f.nguoiKiem) || '').trim();
// Cột "Đã kiểm" ở bảng Tích tem (26/11/2026) = SL KCS đã xác nhận của tem (đạt + hư: sửa + hủy — sổ cái tem, lượt đã hủy
//   xác nhận đã đảo khỏi sổ) ⇒ Đã kiểm + Còn kiểm = SL cần kiểm (SL in ± dư/thiếu).
const slDaKiemKcs = (r) => (Number(r.sl_kcs_dat) || 0) + (Number(r.sl_kcs_sua) || 0) + (Number(r.sl_kcs_huy) || 0);

const FILTER_FIELDS = [
  { key: 'khach', label: 'Khách hàng' },
  { key: 'don', label: 'Đơn hàng' },
  { key: 'maHang', label: 'Mã hàng' },
  { key: 'mauVai', label: 'Màu vải' },
  { key: 'kichVai', label: 'Kích vải' },
  { key: 'kichPhim', label: 'Kích phim' },
  { key: 'ngc', label: 'Nhà gia công' },
];
const FIELD_LABEL = { ...Object.fromEntries(FILTER_FIELDS.map((f) => [f.key, f.label])) };

export default function KcsPage() {
  const { can } = usePermissions();
  const { toast, show } = useToast();
  const canKcs = can('KCS');
  // ⚠ 15 s, KHÔNG 1 s (09/11/2026): `now` chỉ để tô màu SLA + đếm nút Nghẽn (SLA tính theo PHÚT). Nhịp 1 s làm trang (hàng
  //   nghìn tem) vẽ lại mỗi giây ⇒ modal Tích tem / hộp KCS mở trên trang bị khựng khi gõ, quét (người dùng báo "xoay và chậm").
  const now = useNow(15000);

  const [rows, setRows] = useState([]);
  const [nghenOpen, setNghenOpen] = useState(false); // modal "Danh sách nghẽn"
  const [traVeOpen, setTraVeOpen] = useState(false); // modal "Danh sách trả về" (25/09/2026)
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  // Vào trang con trỏ nằm sẵn ở ô tìm; xác nhận KCS xong thì xóa ô + đặt con trỏ lại (quét tem kế).
  const oTim = useOTimKiem();
  const [filters, setFilters] = useState({});

  const [range, setRange] = useState(() => ({ from: '', to: '' }));
  const [showFilters, setShowFilters] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(empty);
  const [saving, setSaving] = useState(false);
  const { hoiLyDoNghen, lyDoNghenModal } = useLyDoNghen({ maTrang: 'SX_KCS', trangThai: trangThaiSla });
  const [histOpen, setHistOpen] = useState(false);
  const [doneOpen, setDoneOpen] = useState(false);
  const [redry, setRedry] = useState(null); // tem đang phơi lại
  const [redryMin, setRedryMin] = useState('30');
  const [redrying, setRedrying] = useState(false);
  const [onlyReturned, setOnlyReturned] = useState(false); // lọc tem bị OQC trả về
  // Khoảng NGÀY TRẢ VỀ (chỉ dùng khi `onlyReturned`) — rỗng = mọi ngày. Luật ở `utils/traVeNgay`.
  // ⚠ KHÁC ô "Ngày in tem" (`range`) ở Toolbar: đây là ngày OQC BẤM TRẢ VỀ, không phải ngày in.
  const [traVeRange, setTraVeRange] = useState({ from: '', to: '' });

  // Dải "Theo dõi" (sĩ số) bám ĐÚNG ô tìm + panel lọc + ô tích "Chỉ hiện tem bị trả về" của màn này.
  // ⚠ Đặt Ở ĐÂY (sau `onlyReturned`/`traVeRange`), không đặt cạnh `filters` như các màn khác —
  //   ESLint `no-use-before-define` chặn build nếu dùng state khai bên dưới.
  // ⚠ `traVeRange` là ngày OQC BẤM TRẢ VỀ — KHÁC ô "Ngày in tem" (`range`) ở Toolbar. Ô ngày in tem
  //   lọc ở SERVER lúc tải danh sách nên đã nằm trong tập rồi, không gửi lại ở đây.
  useSiSoLoc({
    timKiem: search,
    ...filters,
    biTraVe: onlyReturned ? '1' : '',
    ...(onlyReturned && (traVeRange.from || traVeRange.to)
      ? { loaiNgay: 'NGAY_TRA_VE', ngayTu: traVeRange.from, ngayDen: traVeRange.to } : {}),
  });

  const [journey, setJourney] = useState(null); // { temId, maTem } — panel hành trình
  const [scanOpen, setScanOpen] = useState(false);
  // TEM ĐÃ TÍCH (27/10/2026): mảng dòng theo thứ tự tích — mới quét lên ĐẦU. Dùng cho "Xác nhận KCS (N)" (modal nhiều tem)
  //   và "Gộp tem". Giữ bản dòng lúc tích ⇒ dòng đã tích luôn hiện (ghim đầu bảng) kể cả khi bộ lọc / ô tìm loại nó.
  const [chon, setChon] = useState([]);
  const selected = useMemo(() => new Set(chon.map((r) => r.tem_id)), [chon]);
  const [vuaQuet, setVuaQuet] = useState(null);
  const [nhieuOpen, setNhieuOpen] = useState(false);
  const [tichTemOpen, setTichTemOpen] = useState(false); // bảng "Tích tem" — quét + nhập nhiều tem theo dòng
  const [kiemTruocOpen, setKiemTruocOpen] = useState(false);
  const [gopOpen, setGopOpen] = useState(false);
  const [targetId, setTargetId] = useState('');
  const [gopping, setGopping] = useState(false);
  const { dsTen, idTheoTen } = useDsNguoi(canKcs);
  const oNguoiKiem = useRef(null);
  const idNguoi = (ten) => idTheoTen.get(String(ten || '').trim()) || null;
  // HÀNG ĐỢI TÍCH TEM (19/11/2026, `useHangDoi`): bảng Tích tem / Xác nhận nhiều tem lưu quá 5 s ⇒ phần còn lại vào hàng đợi
  //   máy chủ; lô của mình chạy xong ⇒ toast + tải lại danh sách.
  const taiNgamRef = useRef(() => {});
  const hd = useHangDoi('KCS', { show, bat: canKcs, onXongLo: () => taiNgamRef.current() });
  const mapKcs = ({ row, f }) => ({ temId: row.tem_id, body: { ...f, nguoiKiemId: idNguoi(f.nguoiKiem) } });
  const hangDoiTichTem = hd.hangDoi(mapKcs, 'TICH_TEM');
  const hangDoiNhieu = hd.hangDoi(mapKcs, 'XAC_NHAN_NHIEU');
  const truongTichTem = useMemo(() => [...TRUONG_SO_KCS, {
    k: 'nguoiKiem', label: 'Người kiểm', kieu: 'nguoi', options: dsTen, keThua: true, minW: 170,
    placeholder: 'Chọn / gõ tên người kiểm…', macDinh: () => nhoTen.lay(KHOA_NGUOI_KIEM),
  }], [dsTen]);

  // Dòng đã tích lấy bản MỚI từ danh sách (số còn kiểm cập nhật theo socket), không còn thì giữ bản lúc tích.
  const rowById = useMemo(() => new Map(rows.map((r) => [r.tem_id, r])), [rows]);
  const selectedRows = useMemo(() => chon.map((c) => rowById.get(c.tem_id) || c), [chon, rowById]);
  const baseRows = onlyReturned ? locTraVe(rows, traVeRange) : rows;
  // TEM BỊ OQC TRẢ VỀ lên KHỐI RIÊNG trên đầu (01/12/2026, giống "Test Run trả về" của Release 1) — rời bảng chính; tem đã
  //   tích vẫn ghim đầu bảng chính. Đang bật "Chỉ hiện tem bị trả về" thì không tách (mọi dòng đều là trả về).
  const tachTraVe = !onlyReturned;
  const traVeRows = tachTraVe ? baseRows.filter((r) => biTraVe(r) && !selected.has(r.tem_id)) : [];
  const viewRows = [...selectedRows, ...baseRows.filter((r) => !selected.has(r.tem_id) && !(tachTraVe && biTraVe(r)))];
  const toggleOne = (row) => setChon((c) => (c.some((x) => x.tem_id === row.tem_id)
    ? c.filter((x) => x.tem_id !== row.tem_id) : [...c, row]));
  // Ô tích tiêu đề: ĐANG có dòng tích ⇒ bấm là BỎ TÍCH HẾT; chưa tích ⇒ tích các dòng đang hiện (tối đa TOI_DA_TICH).
  //   ⚠ 27/10/2026 sửa lỗi: bản đầu đảo theo "đã tích hết" ⇒ bảng > TOI_DA_TICH dòng không bao giờ "hết" ⇒ bấm lại không bỏ được.
  const allSelected = viewRows.length > 0 && viewRows.every((r) => selected.has(r.tem_id));
  const someSelected = chon.length > 0 && !allSelected;
  const toggleAll = () => setChon(() => (chon.length ? [] : viewRows.slice(0, TOI_DA_TICH)));
  const gopMixedPhanIn = selectedRows.length > 1 && new Set(selectedRows.map((r) => r.ma_phan)).size > 1;

  const openGop = () => {
    setTargetId(selectedRows[0]?.tem_id || '');
    setGopOpen(true);
  };
  const doGop = async () => {
    const sources = selectedRows.filter((r) => r.tem_id !== targetId).map((r) => r.tem_id);
    setGopping(true);
    try {
      const r = await gopTem({ targetTemId: targetId, sourceTemIds: sources });
      show(`Đã gộp ${r.data.so_tem_gop} tem vào ${r.data.ma_tem} · +${fmtNum(r.data.sl_gop_them)} pcs → SL mới ${fmtNum(r.data.so_luong_moi)}`);
      setGopOpen(false); setChon([]); load();
    } catch (e) {
      show(e.message || 'Gộp tem thất bại', 'error');
    } finally {
      setGopping(false);
    }
  };

  const filtersKey = useMemo(() => JSON.stringify(filters), [filters]);
  const rangeKey = useMemo(() => `${range.from || ''}|${range.to || ''}`, [range]);
  const activeFilters = useMemo(() => Object.entries(filters).filter(([, v]) => v), [filters]);
  const setField = (key, value) => setFilters((f) => ({ ...f, [key]: value }));
  const clearFilters = () => setFilters({});

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await listKcsCandidates({ search, ...filters, ngayTu: range.from || undefined, ngayDen: range.to || undefined });
      setRows(res.data);
    } catch (e) {
      if (!silent) show(e.message || 'Lỗi tải', 'error');
    } finally {
      if (!silent) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, filtersKey, rangeKey, show]);

  // In tem GIAO (KCS đã hoàn thành) — cấu trúc tem 1, SL IN = số lượng đã kiểm. In 1 hay nhiều tem đều qua modal nhập
  // NGƯỜI KIỂM (03/11/2026). Mỗi tờ 2 tem, mọi tờ trong 1 cửa sổ in.
  // Mẫu in: mẫu riêng của "KCS — In tem giao" nếu đã gắn, không thì Y HỆT tem 15 (khung trái mẫu Sản xuất).
  const [inRows, setInRows] = useState(null);
  const [inBusy, setInBusy] = useState(false);
  const clearChonIn = useRef(null);
  // Tên vừa lưu trong phiên này: sidebar không tự tải lại sau khi in, nên cột + lần in lại đọc từ đây trước.
  const [nguoiKiemDaLuu, setNguoiKiemDaLuu] = useState({});
  const tenNguoiKiem = (r) => nguoiKiemDaLuu[r.kcs_id] ?? r.nguoi_kiem ?? '';
  const moInTem = (ds, clear) => {
    const coTem = ds.filter((r) => r.tem_id);
    if (!coTem.length) return;
    clearChonIn.current = clear || null;
    setInRows(coTem.map((r) => ({ ...r, nguoi_kiem: tenNguoiKiem(r) })));
  };
  const doInTem = async (dong) => {
    // Mở sẵn cửa sổ in NGAY trong cú bấm (trước `await`) — mở sau khi chờ API là trình duyệt chặn popup.
    let w;
    try { w = moSanCuaSoIn(); } catch (e) { show(e.message, 'error'); return; }
    setInBusy(true);
    try {
      // Lưu người kiểm — backend cũng báo ERP (SK6 sửa đạt) cho tem 17 in LẦN ĐẦU (08/11/2026); in lại ⇒ chỉ in.
      const kqLuu = await luuNguoiKiemKcs(dong.map((r) => ({ kcsId: r.kcs_id, nguoiKiem: r.nguoiKiem, nguoiKiemId: r.nguoiKiemId })));
      const guiErp17 = (kqLuu && kqLuu.data && kqLuu.data.gui_erp_tem_17) || [];
      setNguoiKiemDaLuu((m) => ({ ...m, ...Object.fromEntries(dong.map((r) => [r.kcs_id, r.nguoiKiem])) }));
      const labels = await Promise.all(dong.map(async (r) => {
        const res = await getTemLabel(r.tem_id);
        // Của ĐÚNG lượt KCS đang in — nguồn của nhóm trường "KCS" ở Thiết kế tem, `getTemLabelData` không có.
        // Lượt kiểm MỘT PHẦN (mig 122): nhãn là TEM 17 của lượt — mã 17, SL = phần đạt của lượt (lô đi OQC / giao).
        //   `getTemLabel(r.tem_id)` trả nhãn tem gốc nên phải đè mã, như trang Sửa.
        const tem17 = r.ma_tem_17 ? { ma_tem: r.ma_tem_17, so_luong: r.so_luong } : { so_luong: r.so_luong_kiem };
        return { ...res.data, ...tem17, nguoi_kiem_kcs: r.nguoiKiem, tg_kiem_kcs: r.tg || null,
          sl_dat_kcs: r.so_luong != null ? Number(r.so_luong) : null, // trường "SL ĐẠT của lượt KCS"
          sl_loi_kcs: r.so_luong_loi != null ? Number(r.so_luong_loi) : null }; // trường "SL LỖI của lượt KCS"
      }));
      await printKcsGiaoTemNhieu(labels, w);
      show(`Đã mở ${labels.length} tem để in${guiErp17.length
        ? ` · đang báo ERP (SK6) ${guiErp17.length} tem 17 (${guiErp17.slice(0, 3).join(', ')}${guiErp17.length > 3 ? ' …' : ''})` : ''}`);
      setInRows(null);
      clearChonIn.current?.();
    } catch (e) {
      dongCuaSoIn(w);
      show(e.message || 'Không in được tem', 'error');
    } finally { setInBusy(false); }
  };

  // XUẤT EXCEL = khuôn ERP "DANH SÁCH PHIẾU NHẬT KÝ KIỂM PHẨM CHƯA KIỂM" (10/11/2026 — danh sách hàng tồn): hộp chọn Giờ dự
  //   kiến + có gồm tem đang phơi ⇒ tải `GET /quality/kcs/ton-chua-kiem` theo CÙNG ô tìm + panel lọc + ngày in tem của màn,
  //   rồi lọc "chỉ tem bị trả về" như màn (`locTraVe`). Dòng tem đã tích ghim đầu bảng không ảnh hưởng file.
  const [xuatOpen, setXuatOpen] = useState(false);
  const [xuatBusy, setXuatBusy] = useState(false);
  const doExcel = () => setXuatOpen(true);
  // Khoảng ngày của file = NGÀY CHỨNG TỪ chọn trong hộp (BE `ctTu`/`ctDen`) — THAY ô "Ngày in tem" của màn (2 khoảng chồng
  //   nhau là bỏ sót tem in hôm trước mà ngày CT hôm nay). Ô tìm + panel lọc + "chỉ tem bị trả về" vẫn áp như màn.
  const doXuatTon = async ({ gioDuKien, phoi, ctTu, ctDen, gioTu, gioDen }) => {
    setXuatBusy(true);
    try {
      const res = await kcsTonChuaKiem({
        search, ...filters, ctTu: ctTu || undefined, ctDen: ctDen || undefined,
        gioTu: gioTu || undefined, gioDen: gioDen || undefined,
        // `phoi` = TAT_CA | DA_KHO | CHUA_KHO; `gomDangPhoi` gửi kèm cho BE cũ chưa hiểu `phoi`.
        phoi, gomDangPhoi: phoi === 'DA_KHO' ? 0 : 1,
      });
      const ds = onlyReturned ? locTraVe(res.data || [], traVeRange) : (res.data || []);
      const n = await exportPhieuChuaKiem(ds, { tuNgay: ctTu, denNgay: ctDen, tuGio: gioTu, denGio: gioDen, gioDuKien });
      show(`Đã xuất ${fmtNum(n)} tem chưa kiểm · SL chưa kiểm ${fmtNum(tongTon(ds).sl)}`);
      setXuatOpen(false);
    } catch (e) {
      show(e.message || 'Không xuất được Excel', 'error');
    } finally { setXuatBusy(false); }
  };

  const doneColumns = [
    { key: 'ma', header: 'Tem', className: 'whitespace-nowrap', render: (r) => (
      <div className="leading-tight">
        <Badge tone="info">{r.ma || '—'}</Badge>
        {/* Lượt tách tem 17: kiểm một phần (giao trước) HOẶC lượt chốt sau giao trước (18/11/2026). */}
        {r.ma_tem_goc && <div className="mt-0.5 text-xs text-ink-soft">Tách tem 17 · tem gốc {r.ma_tem_goc}</div>}
      </div>
    ) },
    { key: 'ten_khach_hang', header: 'Khách hàng', className: 'font-medium text-ink', render: (r) => r.ten_khach_hang || '—' },
    { key: 'ma_don_hang', header: 'Đơn hàng', render: (r) => r.ma_don_hang || '—' },
    { key: 'ma_hang', header: 'Mã hàng', render: (r) => r.ma_hang || '—' },
    { key: 'mau_vai', header: 'Màu vải', render: (r) => r.mau_vai || '—' },
    { key: 'kich_vai', header: 'Kích vải', render: (r) => r.kich_vai || '—' },
    { key: 'kich_phim', header: 'Kích phim', render: (r) => r.kich_phim || '—' },
    { key: 'tinh_chat_in', header: 'Tính chất in', render: (r) => <TinhChatInCell value={r.tinh_chat_in} /> },
    { key: 'ten_chuyen', header: 'Chuyền', render: (r) => r.ten_chuyen || r.ma_chuyen || '—' },
    { key: 'so_luong_kiem', header: 'SL kiểm', className: 'text-right tabular-nums', render: (r) => fmtNum(r.so_luong_kiem) },
    { key: 'so_luong', header: 'SL đạt', className: 'text-right tabular-nums font-medium text-success', render: (r) => fmtNum(r.so_luong) },
    // SL lỗi của lượt = hư (vào sửa / phân loại lỗi) + hủy ghi thẳng tại KCS (dữ liệu cũ) — 16/11/2026.
    { key: 'so_luong_loi', header: 'SL lỗi', className: 'text-right tabular-nums', render: (r) => (
      Number(r.so_luong_loi) > 0 ? <span className="font-medium text-danger">{fmtNum(r.so_luong_loi)}</span> : '0'
    ) },
    { key: 'han_giao_hang', header: 'Hạn giao', render: (r) => <HanGiaoCell value={r.han_giao_hang} /> },
    { key: 'tg', header: 'Giờ', className: 'whitespace-nowrap tabular-nums', render: (r) => (r.tg ? new Date(r.tg).toLocaleTimeString('vi-VN') : '') },
    { key: 'nguoi_kiem', header: 'Người kiểm', render: (r) => tenNguoiKiem(r) || '—' },
    { key: 'in_tem', header: '', className: 'text-right', render: (r) => (
      r.tem_id ? <Button variant="secondary" className="!px-3 !py-1.5 !text-xs" onClick={() => moInTem([r])}>In tem</Button> : null
    ) },
  ];

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  // Tự tải lại khi trạm khác xác nhận (tránh màn để lâu → dữ liệu cũ).
  // ⚠ Tải NGẦM khi có sự kiện realtime: `load(true)` bỏ qua `setLoading(true)` (bảng không bị
  // thay bằng spinner) và KHÔNG xóa dòng đang tích. Nhiều sự kiện trong 400ms gộp thành 1 lần tải.
  // ⚠ Đang mở bảng Tích tem / modal xác nhận nhiều tem ⇒ HOÃN (mỗi tem lưu xong lại bắn sự kiện — tải lại cả danh sách
  //   hàng nghìn tem giữa lượt lưu làm modal khựng); đóng modal ⇒ tải 1 lần (`useHoanTai`, 09/11/2026).
  const taiNgam = useHoanTai(tichTemOpen || nhieuOpen, () => load(true));
  taiNgamRef.current = taiNgam;
  useSocketReload(['quality:updated', 'drying:updated'], taiNgam);
  // NÚT "HỦY" Ở TỪNG DÒNG LỊCH SỬ (14/10/2026): nhập lý do ⇒ backend đảo sổ cái lượt đó rồi báo ERP hủy chứng từ
  // theo IDMES. Chỉ cần quyền công đoạn của màn này (người dùng chốt).
  const huyLs = useHuyLichSu({
    goiHuy: (r, ly) => huyKcsLichSu(r.id, ly),
    show,
    coQuyen: canKcs,
    tieuDe: 'Hủy xác nhận KCS',
    moTa: (r) => <>Tem <b>{r.doi_tuong}</b> · {r.chi_tiet}</>,
    nhanNut: 'Hủy xác nhận',
    hauQua: 'Số lượng của lượt này quay về chờ KCS.',
    baoXong: (r) => `Đã hủy lượt KCS của tem ${r.doi_tuong || ''}`,
    sauKhiHuy: () => load(true),
  });

  // Tự làm mới ngầm mỗi 30s: tem phơi xong (BE tự chuyển sang chờ KCS) sẽ hiện lên mà không cần bấm.
  useEffect(() => {
    const id = setInterval(taiNgam, 30000);
    return () => clearInterval(id);
  }, [taiNgam]);

  // Prefill SL đạt = SL còn cần kiểm (con_kcs). Kiểm từng phần nhiều lần.
  const open = (row) => {
    setEditing(row);
    setForm({ ...empty, soLuongDat: String(row.con_kcs ?? row.so_luong ?? ''), nguoiKiem: nhoTen.lay(KHOA_NGUOI_KIEM) });
  };
  // Hộp KCS vừa mở ⇒ đặt con trỏ vào ô "Số lượng đạt" + bôi đen (SidePanel Headless UI tự đặt focus lúc mở ⇒ đợi vài nhịp).
  const temDangMo = editing ? editing.tem_id : null;
  useEffect(() => {
    if (!temDangMo) return undefined;
    const hen = [80, 250].map((ms) => setTimeout(() => {
      const el = document.getElementById('kcs-o-dat');
      if (el && document.activeElement !== el) { el.focus(); el.select(); }
    }, ms));
    return () => hen.forEach(clearTimeout);
  }, [temDangMo]);

  // ⚠⚠ CÂN ĐỐI BẮT BUỘC (chốt 04/09/2026): **SL cần kiểm + dư − thiếu = đạt + hư**.
  //   Trước đây KCS cho nhập lệch rồi lặng lẽ coi phần chưa kiểm là "kiểm lần sau", nên số đạt/hư sai
  //   mà không ai biết. Nay lệch dù chỉ 1 pcs là KHÔNG lưu được (backend chặn 422 `LECH_CAN_DOI`).
  // ⚠ Quy ước dấu GIỮ NGUYÊN như sổ cái đang chạy (`sl_chenh_lech` = dư − thiếu): **dư làm TĂNG** tổng
  //   cần kiểm, **thiếu làm GIẢM**. Đổi dấu ở đây là lệch với `addKcsLedger` ⇒ sai tổng cần kiểm về sau.
  // ⚠ MẪU TÍNH VÀO TỔNG (29/10/2026, người dùng: "616 = đạt 615 + mẫu 1 là ok"): vế phải = đạt + hư + mẫu; mẫu bị trừ
  //   khỏi tổng cần kiểm của tem (BE `recordKcs`), không vào SL kiểm / đạt.
  // KIỂM MỘT PHẦN (27/10/2026): không nhập thiếu/dư mà đạt + hư < cần kiểm ⇒ TỰ là lượt một phần (không cần tích ô),
  //   phần còn lại tem ở lại màn KCS — luật GƯƠNG BE (`danhGiaKcs`).
  const canDoi = useMemo(() => {
    const n = (v) => Math.max(0, Math.trunc(Number(v) || 0));
    const canKiem = Number(editing?.con_kcs ?? editing?.so_luong ?? 0) || 0;
    const dat = n(form.soLuongDat); const hu = n(form.soLuongHu);
    const thieu = n(form.soLuongThieu); const du = n(form.soLuongDu); const mau = n(form.soLuongMau);
    const tong = canKiem + du - thieu;
    const daNhap = dat + hu + mau;
    const dg = danhGiaKcs(canKiem, form, coGiaoTruoc(editing));
    const motPhan = dg.motPhan ? dg : null;
    // Lượt chốt của tem đã giao trước: phần đạt thành tem 17 riêng (BE `recordKcs`, 18/11/2026).
    const tem17 = dg.tem17 ? dg.chu : '';
    return { canKiem, dat, hu, thieu, du, mau, tong, daNhap, lech: daNhap - tong, motPhan, tem17,
      can: motPhan ? motPhan.ok : (daNhap === tong && dat + hu > 0) };
  }, [editing, form]);

  // Quét QR (ma_tem) → tra tem đang chờ KCS → mở modal nhập.
  const onScan = async (maTem) => {
    setScanOpen(false);
    // ⚠ Tìm bằng CHÍNH mã vừa quét (backend `timTem()` bỏ 2 số đầu rồi khớp 10 số đuôi nên nhãn
    //   công đoạn nào cũng ra), rồi đối chiếu qua `timTheoMaTem` — ưu tiên mã NGUYÊN VĂN, mã gốc sau.
    //   Từ 06/09/2026 tem 17/13 có mã riêng của ERP nên `baseMaTem` một mình sẽ khớp hụt.
    const code = String(maTem || '').trim();
    if (!code) return;
    try {
      const res = await listKcsCandidates({ search: code });
      const row = timTheoMaTem(res.data || [], code);
      if (row) open(row);
      else show(`Tem ${code} không có phần chờ KCS`, 'error');
    } catch (e) { show(e.message || 'Không tra được tem', 'error'); }
  };

  // QUÉT LIÊN TỤC (27/10/2026, người dùng chốt lại cùng ngày): vào trang con trỏ nằm sẵn ở ô tìm → quét mã tem + Enter
  //   ⇒ ô tìm XÓA + MỞ NGAY hộp KCS của tem đó (con trỏ ở ô "Số lượng đạt", điền sẵn = còn kiểm) → Enter / bấm "Xác nhận
  //   KCS" ⇒ lưu, hộp tự đóng, con trỏ về ô tìm để quét tem kế (`save` → `oTim.datConTro`). Khớp mã như nút Quét QR.
  //   Tích nhiều tem + "Xác nhận KCS (N)" vẫn làm bằng ô tích của bảng.
  const quetKcs = async (giaTri) => {
    const code = String(giaTri || '').trim();
    setSearch('');
    if (!code) { oTim.datConTro(); return; }
    try {
      const res = await listKcsCandidates({ search: code });
      const row = timTheoMaTem(res.data || [], code);
      if (!row) {
        setVuaQuet({ ma: code, tone: 'loi', chu: 'Không có tem chờ KCS khớp mã này' });
        show(`Tem ${code} không có phần chờ KCS`, 'error');
        oTim.datConTro();
        return;
      }
      setVuaQuet({ ma: code, tone: 'ok', chu: `Mở KCS ${row.ma_tem} · ${row.ma_phan || row.ma_hang || ''} · còn kiểm ${fmtNum(row.con_kcs)}` });
      setJourney(null);
      open(row);
    } catch (e) {
      setVuaQuet({ ma: code, tone: 'loi', chu: e.message || 'Không tra được tem' });
      oTim.datConTro();
    }
  };
  // Modal nhiều tem lưu xong: bỏ tích dòng đã lưu; hết lỗi ⇒ đóng modal, con trỏ về ô tìm.
  const sauKcsNhieu = (okIds, loi, soHangDoi = 0) => {
    setChon((c) => c.filter((x) => !okIds.includes(x.tem_id)));
    taiNgam(); // modal còn mở (có lỗi) ⇒ hoãn tới lúc đóng; hết lỗi ⇒ đóng ngay dưới đây ⇒ tải 1 lần
    const soLuu = okIds.length - soHangDoi;
    const hangDoiChu = soHangDoi ? ` · ${soHangDoi} tem vào hàng đợi, máy chủ đang xác nhận dần (xem nút Hàng đợi)` : '';
    if (!loi.length) {
      show(`Đã xác nhận KCS ${soLuu} tem${hangDoiChu}`);
      setNhieuOpen(false);
      oTim.datConTro();
    } else {
      show(`Đã lưu ${soLuu}/${okIds.length + loi.length} tem${hangDoiChu} — lỗi: ${loi.join(', ')}`, 'error');
    }
  };

  // BẢNG "TÍCH TEM" (29/10/2026): mỗi dòng quét 1 tem (khớp mã như ô quét trang), nhập số rồi xác nhận cùng lúc.
  const traTemKcs = async (code) => {
    const res = await listKcsCandidates({ search: code });
    const row = timTheoMaTem(res.data || [], code);
    return row ? { row } : { loi: 'Không có tem chờ KCS khớp mã này' };
  };
  const sauTichTem = (so, loi, _ketIn, soHangDoi = 0) => {
    taiNgam();
    const hangDoiChu = soHangDoi ? ` · ${soHangDoi} tem vào hàng đợi — máy chủ xác nhận dần, xong sẽ báo` : '';
    if (!loi.length) {
      show(`Đã xác nhận KCS ${so} tem${hangDoiChu}`);
      setTichTemOpen(false);
      oTim.datConTro();
    } else {
      show(`Đã lưu ${so}/${so + soHangDoi + loi.length} tem${hangDoiChu} — lỗi: ${loi.join(', ')}`, 'error');
    }
  };

  const doRedry = async () => {
    setRedrying(true);
    try {
      await redryTem(redry.tem_id, Number(redryMin) || 0);
      show(`Đã đưa tem ${redry.ma_tem} phơi lại ${redryMin} phút — hết giờ tự quay lại KCS`);
      setRedry(null);
      setJourney(null);
      load();
    } catch (e) {
      show(e.message || 'Phơi lại thất bại', 'error');
    } finally {
      setRedrying(false);
    }
  };

  const save = async () => {
    // Chốt chặn thật ở backend (422 LECH_CAN_DOI); đây chỉ để khỏi bắn request chắc chắn hỏng.
    if (!canDoi.can) { show(canDoi.motPhan ? canDoi.motPhan.chu : 'Chênh lệch phải bằng 0 mới lưu được', 'error'); return; }
    if (thieuNguoiKiem(form)) {
      show('Nhập người kiểm trước khi xác nhận KCS', 'error');
      setTimeout(() => oNguoiKiem.current?.focus(), 0);
      return;
    }
    if (!(await hoiLyDoNghen([editing]))) return; // tem quá SLA ⇒ nhập lý do nghẽn (mig 106)
    setSaving(true);
    try {
      const r = await recordKcs(editing.tem_id, { ...form, nguoiKiemId: idNguoi(form.nguoiKiem) });
      nhoTen.dat(KHOA_NGUOI_KIEM, form.nguoiKiem);
      const d = r.data;
      const conLai = Number(d.con_kcs) || 0;
      show(`KCS ${editing.ma_tem}: Đạt ${fmtNum(d.so_luong_dat)}→OQC${d.ma_tem_17 ? ` (tem 17 ${d.ma_tem_17})` : ''} · Hư ${fmtNum(d.so_luong_sua)}→chờ sửa`
        + (conLai > 0 ? ` · còn ${fmtNum(conLai)} chờ kiểm` : ' · đã kiểm hết'));
      setEditing(null);
      // Ô tìm đang rỗng thì `load` không đổi ⇒ phải tự tải; có mã thì xóa ô cũng kéo `load` chạy lại.
      if (search) setSearch(''); else load();
      oTim.datConTro();
    } catch (e) {
      show(e.message || 'Lưu thất bại', 'error');
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    { key: 'sel', selection: true,
      header: <input type="checkbox" aria-label="Chọn tất cả / bỏ tích tất cả" checked={allSelected}
        ref={(el) => { if (el) el.indeterminate = someSelected; }} onChange={toggleAll} />,
      render: (r) => (
        <input type="checkbox" aria-label="Chọn tem" checked={selected.has(r.tem_id)}
          onClick={(e) => e.stopPropagation()} onChange={() => toggleOne(r)} />
      ) },
    { key: 'ma_tem', header: 'Tem', render: (r) => (
      <div>
        <Badge tone="info">{r.ma_tem}</Badge>
        {laHaiCongDoan(r.luong_sx) && <div className="mt-1"><CongDoanBadge luong={r.luong_sx} gd={r.giai_doan} pa={r.phuong_an_in} kieng={kiengCuaDong(r)} /></div>}
        {(r.tra_ve || r.tra_ve_ly_do) && (
          <div className="mt-1">
            <TraVeBadge data={r.tra_ve || r.tra_ve_ly_do} label="Bị OQC trả về" nguon="OQC" />
            {/* 03/12/2026: hiện luôn lỗi OQC + lý do dưới badge (không phải bấm mở) */}
            <TomTatTraVe data={r.tra_ve || r.tra_ve_ly_do} />
          </div>
        )}
      </div>
    ) },
    { key: 'ten_khach_hang', header: 'Khách hàng', className: 'font-medium text-ink', render: (r) => r.ten_khach_hang || '—' },
    { key: 'ma_don_hang', header: 'Đơn hàng', render: (r) => r.ma_don_hang || '—' },
    { key: 'ma_hang', header: 'Mã hàng', render: (r) => r.ma_hang || '—' },
    { key: 'mau_kich', header: 'Màu · Kích (vải/phim)', render: (r) => (
      <div className="leading-tight">
        <div className="font-medium text-ink">{r.mau_vai || '—'}</div>
        <div className="text-xs text-ink-soft">{[r.kich_vai, r.kich_phim].filter(Boolean).join(' · ') || '—'}</div>
      </div>
    ) },
    { key: 'ten_chuyen', header: 'Chuyền', render: (r) => r.ten_chuyen || '—' },
    // Nhà gia công (ERP NGC, mig 072) — theo đợt nhận vải, BE gộp DISTINCT khi lệnh gộp nhiều đợt.
    { key: 'nha_gia_cong', header: 'Nhà gia công', render: (r) => r.nha_gia_cong || '—' },
    { key: 'nguoi_gio', header: 'Người XN · Giờ in tem', render: (r) => (
      <div className="leading-tight">
        <div className="text-ink">{r.nguoi_truoc || '—'}</div>
        <div className="whitespace-nowrap text-[10px] tabular-nums text-ink-soft">{fmtDateTime(r.ngay_in_tem)}</div>
      </div>
    ) },
    { key: 'con_sl', header: 'Còn kiểm · SL in', className: 'text-right tabular-nums', render: (r) => (
      <div className="leading-tight">
        <div className="font-medium text-primary">{fmtNum(r.con_kcs)}</div>
        <div className="text-[10px] text-ink-soft">SL in {fmtNum(r.so_luong)}</div>
      </div>
    ) },
    { key: 'actions', header: '', className: 'text-right', render: (r) =>
      canKcs && (
        <Button className="px-3 py-1.5" onClick={(e) => { e.stopPropagation(); open(r); }}>Kiểm KCS</Button>
      ) },
  ];

  const N = (k) => (
    <Field label={k.label} key={k.f}>
      <Input type="number" min="0" value={form[k.f]} id={k.f === 'soLuongDat' ? 'kcs-o-dat' : undefined}
        onKeyDown={(e) => { if (e.key === 'Enter' && !saving) { e.preventDefault(); save(); } }}
        onChange={k.onChange || ((e) => setForm((prev) => ({ ...prev, [k.f]: e.target.value })))} />
    </Field>
  );

  return (
    <div>
      <Toolbar title="KCS — Kiểm tra chất lượng" subtitle="Kiểm theo tem (tem đã khô)"
        search={search} onSearch={setSearch} searchRef={oTim.ref} onSearchEnter={canKcs ? quetKcs : undefined}
        searchPlaceholder="Quét mã tem rồi Enter để mở KCS — gõ để tìm...">
        {canKcs && <Button variant="secondary" icon="scan-line" onClick={() => setScanOpen(true)}>Quét QR</Button>}
        {canKcs && <Button icon="barcode" onClick={() => setTichTemOpen(true)}>Tích tem</Button>}
        {canKcs && <HangDoiNut hd={hd} loai="KCS" />}
        {canKcs && chon.length > 0 && (
          <Button icon="check-circle" onClick={() => setNhieuOpen(true)}>Xác nhận KCS ({chon.length})</Button>
        )}
        {chon.length > 0 && (
          <Button chiXemOk variant="ghost" icon="x" onClick={() => setChon([])}>Bỏ tích</Button>
        )}
        {canKcs && selected.size >= 2 && (
          <Button variant="secondary" icon="git-branch" onClick={openGop}>Gộp tem ({selected.size})</Button>
        )}
        <div className="flex items-center gap-1.5 text-xs text-ink-soft">
          <span>Ngày in tem</span>
          <div className="w-60"><DateRangePicker value={range} onChange={setRange} placeholder="Chọn khoảng ngày in tem" /></div>
          {(range.from || range.to) && <button type="button" onClick={() => setRange({ from: '', to: '' })} className="text-ink-soft hover:text-danger" aria-label="Bỏ lọc ngày"><Icon name="x" size={14} /></button>}
        </div>
        <Button chiXemOk variant={showFilters || activeFilters.length ? 'secondary' : 'ghost'} icon="filter"
          onClick={() => setShowFilters((v) => !v)}>Bộ lọc{activeFilters.length ? ` (${activeFilters.length})` : ''}</Button>
        <TraVeFilter checked={onlyReturned} onChecked={setOnlyReturned}
          range={traVeRange} onRange={setTraVeRange} label="Chỉ hiện tem bị trả về" />
        <NghenButton rows={rows} trangThai={(r) => evalSla(r.tg_vao, r.sla_phut, r.canh_bao_truoc_phut, now).status} onClick={() => setNghenOpen(true)} />
        {/* Laptop/PC (từ `md`) giữ NGUYÊN dãy nút cũ (29/10/2026, người dùng chốt); điện thoại gom vào menu "Thêm". */}
        <span className="hidden md:contents">
          <TraVeListButton onClick={() => setTraVeOpen(true)} />
          <Button chiXemOk variant="secondary" icon="download" onClick={doExcel}>
            Excel
          </Button>
          <Button chiXemOk variant="ghost" icon="clock" onClick={() => setKiemTruocOpen(true)}>Kiểm trước giờ phơi</Button>
          <Button chiXemOk variant="ghost" icon="check-circle" onClick={() => setDoneOpen(true)}>Đã hoàn thành</Button>
          <Button chiXemOk variant="ghost" icon="history" onClick={() => setHistOpen(true)}>Lịch sử</Button>
        </span>
        <MenuNut className="md:hidden" nhom={[
          { muc: [
            { ten: 'Danh sách trả về', icon: 'undo', chiXemOk: true, onClick: () => setTraVeOpen(true) },
            { ten: 'Kiểm trước giờ phơi', icon: 'clock', chiXemOk: true, onClick: () => setKiemTruocOpen(true) },
            { ten: 'Đã hoàn thành', icon: 'check-circle', chiXemOk: true, onClick: () => setDoneOpen(true) },
            { ten: 'Lịch sử', icon: 'history', chiXemOk: true, onClick: () => setHistOpen(true) },
          ] },
          { muc: [{ ten: 'Xuất Excel (tồn chưa kiểm)', icon: 'download', chiXemOk: true, onClick: doExcel }] },
        ]} />
        <Badge tone="warning">{rows.length} tem chờ kiểm</Badge>
      </Toolbar>
      <VuaQuet ket={vuaQuet} className="mb-3" />

      {showFilters && (
        <div className="mb-3 card p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-ink">Lọc nhiều trường (kết hợp AND)</h3>
            <Button chiXemOk variant="ghost" className="px-2.5 py-1 text-xs" onClick={clearFilters}
              disabled={!activeFilters.length}>Xóa lọc</Button>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {FILTER_FIELDS.map((f) => (
              <div key={f.key}>
                <label className="mb-1 block text-xs font-medium text-ink-soft">{f.label}</label>
                <input value={filters[f.key] || ''} onChange={(e) => setField(f.key, e.target.value)}
                  placeholder={`Lọc ${f.label.toLowerCase()}...`}
                  className="h-10 w-full rounded-input border border-line bg-surface px-3 text-sm focus:border-primary focus:outline-none" />
              </div>
            ))}
          </div>
        </div>
      )}

      {activeFilters.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          {activeFilters.map(([k, v]) => (
            <span key={k} className="inline-flex items-center gap-1 rounded-full bg-primary-wash px-3 py-1 text-xs font-medium text-primary">
              {FIELD_LABEL[k]}: {v}
              <button onClick={() => setField(k, '')} className="ml-0.5 hover:text-danger" aria-label="Xóa">
                <Icon name="x" size={12} />
              </button>
            </span>
          ))}
          <button onClick={clearFilters} className="text-xs font-medium text-ink-soft underline hover:text-danger">Xóa tất cả</button>
        </div>
      )}

      <OwnerHint tram="KIEM" className="mb-3" />

      <KhoiTraVeTrenDau tieuDe="OQC trả về" so={traVeRows.length}>
        <DataTable columns={cotKhoiTraVe(columns)} rows={traVeRows} rowKey="tem_id"
          onRowClick={(r) => setJourney({ temId: r.tem_id, maTem: r.ma_tem, row: r })}
          rowClassName={(r) => slaRowClass(evalSla(r.tg_vao, r.sla_phut, r.canh_bao_truoc_phut, now).status)} />
      </KhoiTraVeTrenDau>

      <DataTable columns={columns} rows={viewRows} loading={loading} rowKey="tem_id"
        onRowClick={(r) => setJourney({ temId: r.tem_id, maTem: r.ma_tem, row: r })}
        rowClassName={(r) => slaRowClass(evalSla(r.tg_vao, r.sla_phut, r.canh_bao_truoc_phut, now).status)}
        emptyText={traVeRows.length ? 'Không còn tem nào khác chờ KCS' : 'Không có tem nào chờ KCS'} />

      <SidePanel
        open={!!editing}
        onClose={() => setEditing(null)}
        title={`KCS — ${editing?.ma_tem || ''}`}
        footer={
          <>
            <Button chiXemOk variant="ghost" onClick={() => setEditing(null)}>Hủy</Button>
            <Button onClick={save} loading={saving}>Xác nhận KCS</Button>
          </>
        }
      >
        <div className="mb-3 rounded-control bg-surface-muted px-3 py-2 text-sm text-ink-soft">
          {editing?.ma_lenh_san_xuat} · {editing?.phan_list} · SL in {fmtNum(editing?.so_luong)}
          <span className="ml-1 font-semibold text-primary">· còn cần kiểm {fmtNum(editing?.con_kcs)}</span>
        </div>
        {/* Tem bị OQC trả về (03/12/2026): KCS kiểm lại — lỗi OQC + lý do ngay trên ô nhập; có hư ⇒ sang Phân loại lỗi phân loại lại. */}
        <TomTatTraVe khung data={editing?.tra_ve || editing?.tra_ve_ly_do}
          tieuDe="OQC trả về — KCS kiểm lại (có hư thì sang Phân loại lỗi phân loại lại)" />
        <div className="grid grid-cols-2 gap-x-4">
          {N({ f: 'soLuongDat', label: 'Số lượng đạt' })}
          {N({ f: 'soLuongHu', label: 'Số lượng hư' })}
          {N({ f: 'soLuongThieu', label: 'Số lượng thiếu' })}
          {N({ f: 'soLuongDu', label: 'Số lượng dư' })}
          {N({ f: 'soLuongMau', label: 'Số lượng mẫu' })}
        </div>
        {/* NGƯỜI KIỂM (09/11/2026) — bắt buộc, điền sẵn tên vừa dùng trên máy này; gửi ERP Sh6 theo người này. */}
        <Field label="Người kiểm" required>
          {/* Enter khi danh sách đang đóng = Xác nhận KCS (như các ô số); chọn tên / gõ tên mới + Enter do ô chọn xử lý. */}
          <div onKeyDown={(e) => { if (e.key === 'Enter' && !e.defaultPrevented && !saving && form.nguoiKiem) { e.preventDefault(); save(); } }}>
            <SearchableSelect chapNhanTuDo inputRef={oNguoiKiem} options={dsTen} value={form.nguoiKiem}
              getValue={tenNguoi} getLabel={tenNguoi} getSearch={timNguoi}
              onChange={(v) => setForm((prev) => ({ ...prev, nguoiKiem: v }))}
              placeholder="Chọn hoặc gõ tên người kiểm…" />
          </div>
        </Field>

        {/* KHUNG CÂN ĐỐI — phải về 0 mới lưu được. Hiện đủ 2 vế để người nhập tự thấy sai ở đâu,
            thay vì bấm Lưu rồi mới ăn thông báo lỗi. */}
        <div className={`mt-1 rounded-control border px-3 py-2 text-sm ${
          canDoi.can ? 'border-success/40 bg-success/5' : 'border-danger/40 bg-danger/5'}`}>
          <div className="flex items-center justify-between gap-2">
            <span className="text-ink-soft">
              Cần kiểm <b className="text-ink">{fmtNum(canDoi.canKiem)}</b>
              {canDoi.du ? <> + dư <b className="text-ink">{fmtNum(canDoi.du)}</b></> : null}
              {canDoi.thieu ? <> − thiếu <b className="text-ink">{fmtNum(canDoi.thieu)}</b></> : null}
              {' = '}<b className="text-ink">{fmtNum(canDoi.tong)}</b>
            </span>
            <span className="text-ink-soft">
              Đã nhập: đạt <b className="text-ink">{fmtNum(canDoi.dat)}</b> + hư <b className="text-ink">{fmtNum(canDoi.hu)}</b>
              {canDoi.mau ? <> + mẫu <b className="text-ink">{fmtNum(canDoi.mau)}</b></> : null}
              {' = '}<b className="text-ink">{fmtNum(canDoi.daNhap)}</b>
            </span>
          </div>
          <div className={`mt-1 font-semibold ${canDoi.can ? (canDoi.motPhan ? 'text-amber-700 dark:text-amber-400' : 'text-success') : 'text-danger'}`}>
            {canDoi.motPhan
              ? `${canDoi.motPhan.ok ? '✓ ' : ''}${canDoi.motPhan.chu}`
              : canDoi.can
                ? `✓ Chênh lệch 0 — cân đối, lưu được${canDoi.tem17 ? ` · đã giao trước ⇒ ${fmtNum(canDoi.dat)} đạt thành tem 17` : ''}`
                : `Chênh lệch ${canDoi.lech > 0 ? '+' : ''}${fmtNum(canDoi.lech)} — chưa lưu được`}
          </div>
        </div>

        <p className="mt-2 text-xs text-ink-soft">
          Nhập đạt + hư + mẫu <b>nhỏ hơn</b> số cần kiểm (không nhập thiếu/dư) = <b>kiểm trước một phần</b>, phần còn lại tem ở lại
          màn này. Có nhập thiếu/dư thì <b>cần kiểm + dư − thiếu = đạt + hư + mẫu</b> phải khớp tuyệt đối.
          Toàn bộ <b>SL hư</b> vào <b>chờ sửa</b>; chia sửa/hủy theo từng loại lỗi làm ở trang{' '}
          <b>Sản xuất › Phân loại lỗi</b> (số ở đó là chính thức). <b>Mẫu</b> tính vào tổng (lấy ra khỏi lô), không vào SL đạt.
          Đạt → chờ <b>OQC</b>. Phần chưa kiểm giữ lại kiểm lần sau. Tem <b>đã giao trước</b> thì phần đạt của lượt sau
          (kể cả lượt kiểm hết) cũng thành <b>tem 17</b> riêng.
        </p>
      </SidePanel>

      <Modal
        open={!!redry}
        onClose={() => setRedry(null)}
        title={`Phơi lại — ${redry?.ma_tem || ''}`}
        footer={
          <>
            <Button chiXemOk variant="ghost" onClick={() => setRedry(null)}>Hủy</Button>
            <Button onClick={doRedry} loading={redrying} disabled={!redryMin || Number(redryMin) <= 0}>Phơi lại</Button>
          </>
        }
      >
        <p className="mb-3 text-sm text-ink-soft">
          Đưa tem về <b>đang phơi</b> với thời gian nhập vào. Hết giờ tem <b>tự động quay lại KCS</b>.
        </p>
        <Field label="Thời gian phơi lại (phút)" required>
          <Input type="number" min="1" value={redryMin} onChange={(e) => setRedryMin(e.target.value)} />
        </Field>
      </Modal>

      <Modal
        open={gopOpen}
        onClose={() => setGopOpen(false)}
        title="Gộp tem"
        footer={
          <>
            <Button chiXemOk variant="ghost" onClick={() => setGopOpen(false)}>Hủy</Button>
            <Button onClick={doGop} loading={gopping} disabled={!targetId || selectedRows.length < 2 || gopMixedPhanIn}>Gộp về tem đã chọn</Button>
          </>
        }
      >
        <p className="mb-3 text-sm text-ink-soft">
          Chọn <b>tem đích</b> (giữ lại) — số lượng các tem còn lại sẽ dồn về tem này, các tem kia bị <b>hủy</b>. Dùng khi in dư tem do nhập thiếu số lượng.
        </p>
        {gopMixedPhanIn && (
          <div className="mb-3 rounded-control border border-danger/40 bg-danger/5 px-3 py-2 text-xs text-danger">
            Các tem đang chọn KHÔNG cùng một phần in — chỉ gộp được tem cùng phần in.
          </div>
        )}
        <div className="space-y-2">
          {selectedRows.map((r) => (
            <label key={r.tem_id}
              className={`flex cursor-pointer items-center gap-3 rounded-control border px-3 py-2 text-sm ${targetId === r.tem_id ? 'border-primary bg-primary-wash' : 'border-line'}`}>
              <input type="radio" name="gop-target" checked={targetId === r.tem_id} onChange={() => setTargetId(r.tem_id)} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="font-mono font-semibold text-ink">{r.ma_tem}</span>
                  {targetId === r.tem_id && <Badge tone="info">Tem đích (nhận SL)</Badge>}
                </div>
                <div className="text-xs text-ink-soft">{r.ma_phan || r.ma_hang} · SL in {fmtNum(r.so_luong)} · còn kiểm {fmtNum(r.con_kcs)}</div>
              </div>
            </label>
          ))}
        </div>
        {targetId && !gopMixedPhanIn && (
          <div className="mt-3 rounded-control bg-surface-muted px-3 py-2 text-sm">
            Tem đích <b>{selectedRows.find((r) => r.tem_id === targetId)?.ma_tem}</b> sẽ có SL mới ={' '}
            <b className="text-primary">{fmtNum(selectedRows.reduce((s, r) => s + (Number(r.so_luong) || 0), 0))}</b> pcs
            {' '}(gộp {selectedRows.length - 1} tem).
          </div>
        )}
      </Modal>

      <HistoryPanel open={histOpen} onClose={() => setHistOpen(false)}
        title="Lịch sử KCS" fetcher={kcsHistory} extraColumns={huyLs.cotHuy} taiLai={huyLs.taiLai} />
      {huyLs.modal}
      <DonePanel open={doneOpen} onClose={() => setDoneOpen(false)}
        title="Tem đã KCS" maHeader="Tem" fetcher={kcsDone} timMoiNgay columns={doneColumns}
        chonNhieu
        chonDuoc={(r) => (r.tem_id ? true : 'Dòng này không có tem')}
        footerChon={({ rows: sel, clear }) => (
          <>
            <span className="mr-auto text-xs text-ink-soft">
              {sel.length === 0
                ? 'Tích các dòng để in nhiều tem cùng lúc (mỗi tờ 2 tem: dòng 1 → trái, dòng 2 → phải, dòng 3–4 sang tờ sau…)'
                : `Đã chọn ${sel.length} tem · ${Math.ceil(sel.length / 2)} tờ`}
            </span>
            {sel.length > 0 && <Button chiXemOk variant="ghost" onClick={clear}>Bỏ chọn</Button>}
            <Button icon="printer" disabled={!sel.length} onClick={() => moInTem(sel, clear)}>
              In tem{sel.length ? ` (${sel.length})` : ''}
            </Button>
          </>
        )}
        excelColumns={[
          { header: 'Tem', value: (r) => r.ma || '' },
          // Dòng tem 17 (lượt kiểm một phần / chốt sau giao trước) ⇒ mã TEM 15 gốc của nó (BE `kcsDone` `ma_tem_goc`); tem 15 ⇒ trống.
          { header: 'Tem 15', value: (r) => r.ma_tem_goc || '' },
          { header: 'Khách hàng', value: (r) => r.ten_khach_hang || '' },
          { header: 'Đơn hàng', value: (r) => r.ma_don_hang || '' },
          { header: 'Mã hàng', value: (r) => r.ma_hang || '' },
          { header: 'Màu vải', value: (r) => r.mau_vai || '' },
          { header: 'Kích vải', value: (r) => r.kich_vai || '' },
          { header: 'Kích phim', value: (r) => r.kich_phim || '' },
          { header: 'Tính chất in', value: (r) => r.tinh_chat_in || '' },
          { header: 'Chuyền', value: (r) => r.ten_chuyen || r.ma_chuyen || '' },
          { header: 'SL kiểm', value: (r) => Number(r.so_luong_kiem) || 0, num: true },
          { header: 'SL đạt', value: (r) => Number(r.so_luong) || 0, num: true },
          { header: 'SL lỗi', value: (r) => Number(r.so_luong_loi) || 0, num: true },
          { header: 'Hạn giao', value: (r) => r.han_giao_hang || '', type: 'date' },
          COT_EXCEL_GIO_HT,
          { header: 'Người', value: (r) => r.nguoi || '' },
          { header: 'Người kiểm', value: (r) => tenNguoiKiem(r) },
        ]} />
      <InTemKcsModal open={!!inRows} rows={inRows} busy={inBusy} onClose={() => setInRows(null)} onIn={doInTem} />
      {journey && (
        <TemJourneyPanel temId={journey.temId} maTem={journey.maTem}
          fetcher={getTemHanhTrinh} onClose={() => setJourney(null)} side="left"
          footer={
            <>
              {canKcs && (
                <Button variant="secondary" icon="clock"
                  onClick={() => { setRedry(journey.row); setRedryMin('30'); }}>Phơi lại</Button>
              )}
              {canKcs && (
                <Button onClick={() => { open(journey.row); setJourney(null); }}>Kiểm KCS</Button>
              )}
            </>
          } />
      )}

      <QrScanner open={scanOpen} onClose={() => setScanOpen(false)} onResult={onScan} />
      <KcsNhieuModal open={nhieuOpen} rows={selectedRows} onClose={() => { setNhieuOpen(false); oTim.datConTro(); }}
        onXong={sauKcsNhieu} truocXacNhan={(rs) => hoiLyDoNghen(rs)} show={show}
        hangDoi={hangDoiNhieu} />
      <TichTemNhapModal open={tichTemOpen} onClose={() => { setTichTemOpen(false); oTim.datConTro(); }}
        title="Tích tem — xác nhận KCS nhiều tem" nhanXacNhan="Xác nhận KCS" show={show}
        traMa={traTemKcs} khoaDong={(r) => r.tem_id} maHien={(r) => r.ma_tem}
        soCan={(r) => r.con_kcs} nhanSoCan="Còn kiểm" truong={truongTichTem} formMoi={formKcsMoi}
        soDa={slDaKiemKcs} nhanSoDa="Đã kiểm"
        danhGia={(r, f) => {
          const dg = danhGiaKcs(Number(r.con_kcs ?? r.so_luong ?? 0) || 0, f, coGiaoTruoc(r));
          return dg.ok && thieuNguoiKiem(f) ? { ok: false, chu: 'Nhập người kiểm' } : dg;
        }}
        luu={async (r, f) => {
          // `conKcsMongDoi` (30/11/2026): số còn kiểm LÚC QUÉT — mạng chập chờn mà lượt trước thật ra đã lưu (mất phản hồi),
          //   bấm Xác nhận lại ⇒ BE 409 `DA_DOI_HANG_DOI` thay vì ghi lượt KCS thứ 2 (cùng chốt của hàng đợi tích tem).
          const res = await recordKcs(r.tem_id, { ...f, nguoiKiemId: idNguoi(f.nguoiKiem), conKcsMongDoi: Number(r.con_kcs) || 0 });
          nhoTen.dat(KHOA_NGUOI_KIEM, f.nguoiKiem);
          return res;
        }}
        // Nút "Lưu tạm" + tự lưu tạm khi lượt không trọn (mạng lỗi / ERP xoay lâu) — `TichTemNhapModal` (30/11/2026).
        luuTam="KCS" thuLaiMatMang
        truocXacNhan={(rs) => hoiLyDoNghen(rs)} onXong={sauTichTem} hangDoi={hangDoiTichTem}
        phuTro={({ apMoiDong, dangLuu, coDong }) => (
          <Button variant="secondary" icon="check" disabled={dangLuu || !coDong}
            onClick={() => apMoiDong((r, f) => ({ ...f, soLuongDat: String(r.con_kcs ?? ''), soLuongHu: '', soLuongThieu: '', soLuongDu: '' }))}>
            Đạt hết
          </Button>
        )} />
      <KiemTruocKhoModal open={kiemTruocOpen} onClose={() => setKiemTruocOpen(false)} />

      <TraVeListModal open={traVeOpen} onClose={() => setTraVeOpen(false)}
        tenMan="KCS" loais={TRA_VE_THEO_MAN.SX_KCS} tenFile="tra-ve-kcs" />
      <NghenListModal open={nghenOpen} onClose={() => setNghenOpen(false)}
        tenMan="KCS" rows={rows} trangThai={(r) => evalSla(r.tg_vao, r.sla_phut, r.canh_bao_truoc_phut, now).status} tenFile="nghen-kcs"
        maTrang="SX_KCS" />
      {lyDoNghenModal}
      <XuatTonKcsModal open={xuatOpen} onClose={() => setXuatOpen(false)} busy={xuatBusy} onXuat={doXuatTon}
        tuNgayMacDinh={range.from} denNgayMacDinh={range.to} />
      <Toast toast={toast} />
    </div>
  );
}
