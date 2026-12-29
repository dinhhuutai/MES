import { useEffect, useState, useCallback, useRef, useMemo } from 'react';
import SidePanel from './SidePanel';
import DataTable from './DataTable';
import Badge from './Badge';
import Button from './Button';
import Icon from './Icon';
import Toast from './Toast';
import TinhChatInCell from './TinhChatInCell';
import HanGiaoCell from './HanGiaoCell';
import PhuongAnInBadge, { PHUONG_AN_IN } from './PhuongAnInBadge';
import exportPanelExcel from './exportPanelExcel';
import useToast from '../../hooks/useToast';
import { fmtNum, ngayLocalISO } from '../../utils/format';
import { chuanTim } from '../../utils/timKiem';
import NgayInput from './NgayInput';
import CodePhanCongDoan, { paCuaDong } from './CodePhanCongDoan';
import { laMaTemTim } from './HistoryPanel';

const todayStr = () => ngayLocalISO(new Date());
const fmtTime = (t) => (t ? new Date(t).toLocaleTimeString('vi-VN') : '');
const fmtNgayGioDai = (t) => (t ? new Date(t).toLocaleString('vi-VN') : '');
const TU_KHOA_TOI_THIEU = 3;
// Mã của dòng để ô tìm so: mã đang hiện + mã tem gốc (dòng KCS giao trước hiện tem 17) + tem 17 của lượt (20/11/2026).
//   Gõ mã ERP 12 số ⇒ so 10 số đuôi ⇒ nhãn 16 khớp tem 15.
const khopMa = (r, tu) => {
  const duoi = /^\d{12}$/.test(tu) ? tu.slice(2) : tu;
  return [r.ma, r.ma_tem_goc, r.ma_tem_17].some((m) => m && norm(m).includes(duoi));
};
// Ngày + giờ ngắn "dd/mm/yyyy HH:mm" — cột "Giờ lên MES" (đợt có thể lên MES từ ngày trước ngày hoàn thành).
const fmtNgayGio = (t) => {
  if (!t) return '';
  const d = new Date(t);
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

// Cột Excel "Giờ HT" (giờ hoàn thành) — ĐỨNG NGAY SAU cột "Hạn giao".
// Export để 4 màn khai `excelColumns` RIÊNG (KCS · Sửa · OQC · Gom set) dùng CHUNG 1 định nghĩa,
// khỏi mỗi nơi tự format một kiểu. `exportPanelExcel` không có type 'time' nên xuất thẳng chuỗi
// giống hệt thứ đang hiện trên bảng.
export const COT_EXCEL_GIO_HT = { header: 'Giờ HT', value: (r) => fmtTime(r.tg), center: true, width: 12 };

// Bỏ dấu + hạ chữ thường + gộp khoảng trắng — nguồn chung `utils/timKiem` (gõ "do" ra "đỏ").
const norm = chuanTim;

// Khớp 1 trường lọc trên BẤT KỲ phần in nào của hàng (xem `dsPin` ngay dưới).
const khopTruong = (r, f, tu) => dsPin(r).some((p) => norm(f.get(p)).includes(tu));

// Các trường lọc của panel "Đã hoàn thành" — dùng chung cho ô tìm kiếm 1-ô và panel lọc nhiều trường.
// ⚠ "Code phần" đọc `ma_phan` TRƯỚC, thiếu mới lùi về `ma`: panel READY/QC dùng chính `ma_phan` làm cột
// mã (`pin.ma_phan AS ma`), còn panel theo TEM/LỆNH thì `ma` là mã tem/mã lệnh và code phần nằm ở
// `ma_phan` (backend `DONE_INFO` / `TEM_INFO_LATERAL` đã trả cột này).
// ⚠⚠ LỆNH GOM SET: hàng mang thêm `phan_in_list` (mọi phần in của lệnh) vì `PHAN_INFO_LATERAL` chỉ
//   `LIMIT 1` ⇒ các cột mức PHẦN IN trên hàng cha chỉ là phần in ĐẠI DIỆN. Lọc/tìm phải soi CẢ danh
//   sách, nếu không thì gõ code phần thứ hai sẽ **làm mất cả lệnh** (đúng bẫy đã ghi cho `filterRows`).
// ⚠ Khai ở MỨC MODULE, KHÔNG lồng trong component: hàm dựng lại mỗi render sẽ vào deps của `useMemo`
//   và ESLint chặn build (`CI=true` coi warning là lỗi) — đúng bẫy deps §9.
const dsPin = (r) => (r.phan_in_list && r.phan_in_list.length ? r.phan_in_list : [r]);

const FILTER_FIELDS = [
  { key: 'ma_phan', label: 'Code phần', get: (r) => r.ma_phan || r.ma },
  { key: 'ten_khach_hang', label: 'Khách hàng', get: (r) => r.ten_khach_hang },
  { key: 'ma_don_hang', label: 'Đơn hàng', get: (r) => r.ma_don_hang },
  { key: 'ma_hang', label: 'Mã hàng', get: (r) => r.ma_hang },
  { key: 'mau_vai', label: 'Màu vải', get: (r) => r.mau_vai },
  { key: 'kich_vai', label: 'Kích vải', get: (r) => r.kich_vai },
  { key: 'kich_phim', label: 'Kích phim', get: (r) => r.kich_phim },
];

// Panel "đã hoàn thành ở checkpoint" theo ngày, MỞ BÊN TRÁI (đối xứng với HistoryPanel bên phải).
// fetcher(dateStr) -> { data: [{ ma, ten_khach_hang, ma_don_hang, ma_hang, mau_vai, kich_vai,
//                                kich_phim, so_luong, tg, nguoi }] }.
// maHeader: nhãn cột mã (Tem / Phần in / Lệnh / Set...). columns: override toàn bộ cột nếu cần.
// showChuyen: cột "Chuyền" NGAY SAU "Tính chất in" (cả bảng lẫn Excel), mặc định BẬT từ 05/11/2026 — fetcher trả `ten_chuyen`.
// showLoaiDotVai: cột "Loại đợt vải" sau "Tính chất in" (QC READY, 11/10/2026) — cần fetcher trả `loai_dot_vai`.
// showGioLenMes: cột "Giờ lên MES" ngay TRƯỚC "Giờ HT" (READY KT, 18/10/2026) — cần fetcher trả `tg_len_mes`.
// extraColumns / extraExcelColumns: cột PHỤ nối vào CUỐI bộ cột mặc định. Nhận mảng HOẶC hàm (rows)=>mảng
// (dùng khi số cột phụ thuộc dữ liệu — vd "Lần test 1..N" ở Test Run).
//
// CHỌN NHIỀU DÒNG (tùy chọn — mặc định TẮT, panel nào không truyền thì y như cũ):
//   · `chonNhieu`  : bật ô checkbox trước mỗi dòng
//   · `toiDaChon`  : trần số dòng chọn được (vd 2 = in 2 tem/tờ ở trang Sửa); vượt trần thì ô của
//                    những dòng chưa chọn bị KHÓA + hiện nhắc, không âm thầm bỏ qua lượt bấm
//   · `chonDuoc`   : (row) => true | 'lý do' — dòng không chọn được thì khóa ô + tooltip lý do
//   · `footerChon` : ({ rows, clear }) => JSX — thanh hành động ở CHÂN panel (vd nút "In tem (N)")
// XUẤT EXCEL THEO KHUÔN RIÊNG (14/10/2026): `xuatExcel({ rows, date })` (async) thay hẳn bộ xuất mặc định — vd màn OQC
//   xuất đúng tờ "DANH SÁCH KIỂM TRA CHẤT LƯỢNG ĐẦU RA QCO". `rows` = danh sách ĐANG LỌC (như bộ xuất mặc định).
// TÌM MỌI NGÀY (`timMoiNgay`, 20/11/2026 — KCS · Sửa · OQC; người dùng: "tem 15 giao trước + tem 17 tìm khó, nhập tem nào
//   cũng ra, có tìm mã tem thì xóa ngày vẫn ra"): fetcher(date, q) — bỏ ngày (nút ×) + gõ ≥ 3 ký tự, HOẶC ô tìm là MÃ TEM
//   (9–12 số, kể cả khi đang chọn ngày) ⇒ gọi `fetcher('', q)`: backend tìm mọi ngày, khớp cả tem gốc ↔ tem 17 con (`utils/lichSuTim`).
export default function DonePanel({
  open, onClose, title = 'Đã hoàn thành', maHeader = 'Mã', fetcher, columns, excelColumns, showChuyen = true,
  extraColumns, extraExcelColumns, showPhuongAnIn = false, showLoaiDotVai = false, showGioLenMes = false,
  chonNhieu = false, toiDaChon = 0, chonDuoc, footerChon, xuatExcel, timMoiNgay = false,
  lamMoi = 0, // số đổi ⇒ tải lại danh sách (vd OQC vừa ghi nhận trả về cho 1 lượt — 03/12/2026)
  slHeader = 'SL', // nhãn cột số lượng (`so_luong`) — vd Test Run: "SL release"
  // KHOẢNG NGÀY (08/12/2026 — OQC): thêm ô "Đến" sau ô ngày ⇒ fetcher(date, undefined, den) (BE `lichSuTim` `?den`, ≤ 62 ngày).
  //   `columns` được là HÀM ({ nhieuNgay }) => cột — để cột giờ hiện cả ngày khi xem nhiều ngày. xuatExcel nhận thêm `den`.
  khoangNgay = false,
}) {
  const { toast, show } = useToast();
  const [date, setDate] = useState(todayStr);
  const [den, setDen] = useState('');        // ngày cuối của khoảng (chỉ khi `khoangNgay`); trống = 1 ngày
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [q, setQ] = useState('');            // ô tìm kiếm 1-ô (quét mọi trường ở FILTER_FIELDS + mã)
  const [filters, setFilters] = useState({}); // panel lọc từng trường (kết hợp AND)
  const [showFilters, setShowFilters] = useState(false);
  const [chon, setChon] = useState(() => new Set()); // `_k` các dòng đang tích (khi bật `chonNhieu`)

  // Giữ fetcher trong ref (prop thường là arrow-function nội tuyến) để không refetch mỗi giây
  // khi màn cha dùng useNow(1000) — tránh panel nháy. Chỉ nạp lại khi mở panel hoặc đổi ngày.
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  // Từ khóa gửi server sau khi ngừng gõ 400 ms (chế độ tìm mọi ngày).
  const [qTre, setQTre] = useState('');
  useEffect(() => {
    const h = setTimeout(() => setQTre(q.trim()), 400);
    return () => clearTimeout(h);
  }, [q]);
  const qServer = timMoiNgay && qTre.length >= TU_KHOA_TOI_THIEU && (!date || laMaTemTim(qTre)) ? qTre : '';
  const moiNgay = !!qServer;
  const choTuKhoa = timMoiNgay && !date && !qServer;
  // Khoảng ngày đang dùng (đã đảo nếu chọn ngược) — chỉ khi có cả 2 ngày khác nhau.
  const denHieuLuc = khoangNgay && date && den && den !== date ? den : '';
  const [tuNgay, denNgay] = denHieuLuc && denHieuLuc < date ? [denHieuLuc, date] : [date, denHieuLuc];
  const nhieuNgay = !!denNgay || moiNgay;

  // Số thứ tự lần tải: đổi "Từ" rồi "Đến" liền tay ⇒ 2 lần gọi chồng nhau, chỉ nhận kết quả của lần CUỐI.
  const lanTai = useRef(0);
  const load = useCallback(async () => {
    if (!open || !fetcherRef.current) return;
    lanTai.current += 1;
    const lan = lanTai.current;
    if (!tuNgay && !qServer) { setRows([]); setLoading(false); return; }
    setLoading(true);
    try {
      const res = qServer ? await fetcherRef.current('', qServer)
        : denNgay ? await fetcherRef.current(tuNgay, undefined, denNgay) : await fetcherRef.current(tuNgay);
      if (lan !== lanTai.current) return;
      setRows((res.data || []).map((r, i) => ({ ...r, _k: i })));
      setChon(new Set()); // dữ liệu đổi → bỏ tích cũ (đừng in theo lựa chọn của danh sách trước)
    } catch (e) {
      if (lan !== lanTai.current) return;
      show(e.message || 'Lỗi tải danh sách', 'error');
      setRows([]);
    } finally {
      if (lan === lanTai.current) setLoading(false);
    }
  }, [open, tuNgay, denNgay, qServer, show]);

  useEffect(() => { load(); }, [load, lamMoi]);

  // Lọc CLIENT-SIDE (panel tải trọn 1 ngày nên lọc tại chỗ là đủ, không cần gọi lại API).
  // Ô tìm kiếm quét MỌI trường ở FILTER_FIELDS + cột mã (mã tem / mã lệnh / mã set + mã tem gốc / tem 17) — không dấu.
  //   Chế độ mọi ngày: server đã lọc theo từ khóa (khớp cả tem gốc ↔ tem con) ⇒ ô tìm không lọc thêm.
  const viewRows = useMemo(() => {
    const tuKhoa = moiNgay ? '' : norm(q);
    const dangLoc = FILTER_FIELDS.filter((f) => (filters[f.key] || '').trim());
    if (!tuKhoa && !dangLoc.length) return rows;
    return rows.filter((r) => {
      if (dangLoc.some((f) => !khopTruong(r, f, norm(filters[f.key])))) return false;
      if (!tuKhoa) return true;
      return FILTER_FIELDS.some((f) => khopTruong(r, f, tuKhoa)) || khopMa(r, tuKhoa);
    });
  }, [rows, q, filters, moiNgay]);

  // Số PHẦN IN khác nhau đang hiện — để so trực tiếp với ô "Làm được trong kỳ" của dải "Theo dõi"
  // (dải đó đếm theo PHẦN IN, còn bảng này mỗi dòng là 1 LƯỢT xác nhận / 1 lệnh).
  const soPhanIn = useMemo(() => new Set(
    viewRows.flatMap((r) => dsPin(r).map((p) => p.ma_phan || p.ma)).filter(Boolean)
  ).size, [viewRows]);

  const soLoc = Object.values(filters).filter((v) => (v || '').trim()).length + (q.trim() ? 1 : 0);
  const xoaLoc = () => { setFilters({}); setQ(''); };

  // ⚠⚠ `merge: true` = ô ở MỨC LỆNH (hợp nhất `rowSpan` khi lệnh gom set tách nhiều dòng phần in) —
  //   cùng khuôn với Test Run · Release 2 · Gia công · Replan (18/08/2026). Cột KHÔNG `merge` là mức
  //   PHẦN IN, `DataTable` render bằng hàng ghép `{...row, ...sub}` nên `render(r)` dùng thẳng field
  //   của phần in. Panel theo TEM/PHẦN IN không có `phan_in_list` ⇒ `subRows` trả rỗng, y như cũ.
  const defaultColumns = [
    { key: 'ma', header: maHeader, className: 'whitespace-nowrap', merge: true, render: (r) => <Badge tone="info">{r.ma || '—'}</Badge> },
    // Cột "Code phần" CHỈ hiện ở panel theo LỆNH/TEM — panel READY/QC lấy chính code phần làm cột mã
    // (`pin.ma_phan AS ma`) nên thêm nữa là 2 cột giống hệt nhau.
    // + badge công đoạn của phần in 2 công đoạn (BE `ganCongDoan` gắn `luong_sx` / `giai_doan` / `pa_cd_ep`, 30/11/2026).
    ...(rows.some((r) => r.ma_phan) ? [{ key: 'ma_phan', header: 'Code phần', className: 'whitespace-nowrap', render: (r) => (
      <CodePhanCongDoan ma={r.ma_phan} luong={r.luong_sx} gd={r.giai_doan} pa={paCuaDong(r)} muiTen={false} />) }] : []),
    { key: 'ten_khach_hang', header: 'Khách hàng', className: 'font-medium text-ink', render: (r) => r.ten_khach_hang || '—' },
    { key: 'ma_don_hang', header: 'Đơn hàng', render: (r) => r.ma_don_hang || '—' },
    { key: 'ma_hang', header: 'Mã hàng', render: (r) => r.ma_hang || '—' },
    { key: 'mau_vai', header: 'Màu vải', render: (r) => r.mau_vai || '—' },
    { key: 'kich_vai', header: 'Kích vải', render: (r) => r.kich_vai || '—' },
    { key: 'kich_phim', header: 'Kích phim', render: (r) => r.kich_phim || '—' },
    { key: 'tinh_chat_in', header: 'Tính chất in', render: (r) => <TinhChatInCell value={r.tinh_chat_in} /> },
    ...(showLoaiDotVai ? [{ key: 'loai_dot_vai', header: 'Loại đợt vải', render: (r) => r.loai_dot_vai || '—' }] : []),
    // Phương án in (HSKT đang hoạt động) — bật ở panel READY Kỹ thuật (15/09/2026). Cần fetcher trả `phuong_an_in`.
    ...(showPhuongAnIn ? [{ key: 'phuong_an_in', header: 'Phương án in', render: (r) => <PhuongAnInBadge value={r.phuong_an_in} /> }] : []),
    ...(showChuyen ? [{ key: 'ten_chuyen', header: 'Chuyền', merge: true, render: (r) => r.ten_chuyen || '—' }] : []),
    { key: 'so_luong', header: slHeader, className: 'text-right tabular-nums', merge: true, render: (r) => (r.so_luong != null ? fmtNum(r.so_luong) : '—') },
    { key: 'han_giao_hang', header: 'Hạn giao', merge: true, render: (r) => <HanGiaoCell value={r.han_giao_hang} /> },
    ...(showGioLenMes ? [{ key: 'tg_len_mes', header: 'Giờ lên MES', className: 'whitespace-nowrap tabular-nums', merge: true, render: (r) => fmtNgayGio(r.tg_len_mes) || '—' }] : []),
    { key: 'tg', header: nhieuNgay ? 'Ngày giờ HT' : 'Giờ HT', className: 'whitespace-nowrap tabular-nums', merge: true,
      render: (r) => (nhieuNgay ? fmtNgayGioDai(r.tg) : fmtTime(r.tg)) },
    { key: 'nguoi', header: 'Người', merge: true, render: (r) => r.nguoi || '—' },
  ];

  // Cột Excel mặc định (khớp defaultColumns + STT tự thêm). Panel dùng override columns có thể truyền excelColumns.
  const defaultExcelCols = [
    { header: maHeader, value: (r) => r.ma || '' },
    // ⚠ Excel giữ 1 dòng / LỆNH (khác bảng đã tách theo phần in) ⇒ gộp MỌI code phần vào một ô, nếu
    //   không thì file xuất ra vẫn chỉ có phần in đại diện của lệnh gom set.
    ...(rows.some((r) => r.ma_phan)
      ? [{ header: 'Code phần', value: (r) => dsPin(r).map((p) => p.ma_phan).filter(Boolean).join(', ') }] : []),
    { header: 'Khách hàng', value: (r) => r.ten_khach_hang || '' },
    { header: 'Đơn hàng', value: (r) => r.ma_don_hang || '' },
    { header: 'Mã hàng', value: (r) => r.ma_hang || '' },
    { header: 'Màu vải', value: (r) => r.mau_vai || '' },
    { header: 'Kích vải', value: (r) => r.kich_vai || '' },
    { header: 'Kích phim', value: (r) => r.kich_phim || '' },
    { header: 'Tính chất in', value: (r) => r.tinh_chat_in || '' },
    ...(showLoaiDotVai ? [{ header: 'Loại đợt vải', value: (r) => r.loai_dot_vai || '' }] : []),
    ...(showPhuongAnIn ? [{ header: 'Phương án in', value: (r) => (r.phuong_an_in != null ? (PHUONG_AN_IN[Number(r.phuong_an_in)] || String(r.phuong_an_in)) : '') }] : []),
    ...(showChuyen ? [{ header: 'Chuyền', value: (r) => r.ten_chuyen || '' }] : []),
    { header: slHeader, value: (r) => (r.so_luong != null ? Number(r.so_luong) : ''), num: true },
    { header: 'Hạn giao', value: (r) => r.han_giao_hang || '', type: 'date' },
    ...(showGioLenMes ? [{ header: 'Giờ lên MES', value: (r) => fmtNgayGio(r.tg_len_mes), center: true, width: 18 }] : []),
    nhieuNgay ? { header: 'Ngày giờ HT', value: (r) => fmtNgayGioDai(r.tg), center: true, width: 20 } : COT_EXCEL_GIO_HT,
    { header: 'Người', value: (r) => r.nguoi || '' },
  ];

  const resolveExtra = (x) => (typeof x === 'function' ? x(rows) : x) || [];
  const baseCols = (typeof columns === 'function' ? columns({ nhieuNgay }) : columns)
    || [...defaultColumns, ...resolveExtra(extraColumns)];
  const xlsCols = excelColumns || [...defaultExcelCols, ...resolveExtra(extraExcelColumns)];

  // ── CHỌN NHIỀU DÒNG (tùy chọn) ────────────────────────────────────────────
  // Giữ theo `_k` (chỉ số dòng do panel gán) — panel tải lại thì `_k` cấp lại nên bỏ chọn hết,
  // đúng ý: dữ liệu đổi rồi thì đừng in theo lựa chọn cũ.
  const dsChon = viewRows.filter((r) => chon.has(r._k));
  const dayChon = toiDaChon > 0 && dsChon.length >= toiDaChon;
  const lyDoKhoa = (r) => {
    const kq = chonDuoc ? chonDuoc(r) : true;
    if (typeof kq === 'string') return kq;
    if (kq === false) return 'Dòng này không chọn được';
    if (!chon.has(r._k) && dayChon) return `Chỉ chọn được tối đa ${toiDaChon} dòng`;
    return null;
  };
  const doiChon = (r) => setChon((s) => {
    const n = new Set(s);
    if (n.has(r._k)) n.delete(r._k); else n.add(r._k);
    return n;
  });

  // Ô tích ở TIÊU ĐỀ (02/11/2026): chưa tích gì ⇒ tích mọi dòng ĐANG HIỆN chọn được (tới trần `toiDaChon`);
  // đang có dòng tích ⇒ bỏ tích hết (cùng luật ô tiêu đề màn KCS / Xác nhận chạy).
  const choChon = viewRows.filter((r) => { const kq = chonDuoc ? chonDuoc(r) : true; return kq === true; });
  const doiChonHet = () => setChon(() => {
    if (dsChon.length) return new Set();
    const ds = toiDaChon > 0 ? choChon.slice(0, toiDaChon) : choChon;
    return new Set(ds.map((r) => r._k));
  });
  const colChon = {
    key: '_chon',
    selection: true,
    header: (
      <input type="checkbox" aria-label="Chọn / bỏ chọn mọi dòng đang hiện"
        title={dsChon.length ? 'Bỏ chọn hết' : 'Chọn mọi dòng đang hiện'}
        disabled={!choChon.length && !dsChon.length}
        checked={dsChon.length > 0 && dsChon.length >= Math.min(choChon.length, toiDaChon > 0 ? toiDaChon : Infinity)}
        ref={(el) => { if (el) el.indeterminate = dsChon.length > 0 && dsChon.length < Math.min(choChon.length, toiDaChon > 0 ? toiDaChon : Infinity); }}
        onChange={doiChonHet}
        className="h-4 w-4 rounded border-line text-primary focus:ring-primary/30 disabled:opacity-40" />
    ),
    render: (r) => {
      const khoa = lyDoKhoa(r);
      return (
        <input type="checkbox" title={khoa || undefined} disabled={!!khoa}
          checked={chon.has(r._k)} onChange={() => doiChon(r)}
          className="h-4 w-4 rounded border-line text-primary focus:ring-primary/30 disabled:opacity-40" />
      );
    },
  };
  const tableCols = chonNhieu ? [colChon, ...baseCols] : baseCols;

  const doExport = async () => {
    setExporting(true);
    try {
      if (xuatExcel) { await xuatExcel({ rows: viewRows, date: tuNgay, den: denNgay }); return; }
      // Xuất ĐÚNG danh sách đang lọc (không phải toàn bộ ngày) + ghi bộ lọc vào phụ đề để biết file lọc gì.
      const moTa = [
        q.trim() ? `tìm "${q.trim()}"` : '',
        ...FILTER_FIELDS.filter((f) => (filters[f.key] || '').trim())
          .map((f) => `${f.label.toLowerCase()}: ${filters[f.key].trim()}`),
      ].filter(Boolean).join(' · ');
      await exportPanelExcel({
        cols: xlsCols,
        rows: viewRows,
        title: title.toUpperCase(),
        subtitle: `${moiNgay ? `Mọi ngày · tìm "${qServer}"` : denNgay ? `Từ ${tuNgay} đến ${denNgay}` : `Ngày ${date}`} · ${viewRows.length} dòng${moTa ? ` · Lọc: ${moTa}` : ''}`,
        fileName: 'da-hoan-thanh',
      });
    } catch (e) {
      show(e.message || 'Xuất Excel thất bại', 'error');
    } finally {
      setExporting(false);
    }
  };

  return (
    <SidePanel open={open} onClose={onClose} side="left" title={title}
      subtitle={`${moiNgay
        ? `${viewRows.length} lượt ở mọi ngày khớp "${qServer}"${rows.length >= 500 ? ' (500 lượt mới nhất)' : ''}`
        : choTuKhoa ? 'Mọi ngày — nhập mã tem / code phần để tìm'
          : soLoc
            ? `${viewRows.length}/${rows.length} đã hoàn thành ${denNgay ? 'trong khoảng ngày' : 'trong ngày'} (đang lọc)`
            : `${rows.length} đã hoàn thành ${denNgay ? 'trong khoảng ngày' : 'trong ngày'}`}`
        // Chỉ thêm vế phần in khi KHÁC số dòng (lệnh gom set) — panel theo phần in/tem thì 2 số bằng
        // nhau, hiện thêm chỉ tổ rối.
        + (soPhanIn && soPhanIn !== viewRows.length ? ` · ${soPhanIn} phần in` : '')}
      width="md:max-w-[75vw]"
      footer={chonNhieu && footerChon
        ? footerChon({ rows: dsChon, clear: () => setChon(new Set()) })
        : undefined}>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <label className="text-sm font-medium text-ink">{khoangNgay && date ? 'Từ' : 'Ngày'}</label>
        <div className="relative">
          <NgayInput value={date}
            onChange={(e) => setDate(e.target.value)}
            className="h-10 rounded-input border border-line px-3 pr-8 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-primary/10"
          />
          {date && timMoiNgay && (
            <button onClick={() => setDate('')} aria-label="Bỏ ngày — tìm mọi ngày" title="Bỏ ngày — tìm theo mã tem / code phần ở mọi ngày"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-soft hover:text-danger">
              <Icon name="x" size={14} />
            </button>
          )}
        </div>
        {/* Ô "Đến" (khoảng ngày) — chỉ khi đang chọn ngày; trống = xem 1 ngày. */}
        {khoangNgay && date && (
          <>
            <label className="text-sm font-medium text-ink">Đến</label>
            <div className="relative">
              <NgayInput value={den} onChange={(e) => setDen(e.target.value)}
                className="h-10 rounded-input border border-line px-3 pr-8 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-primary/10"
              />
              {den && (
                <button onClick={() => setDen('')} aria-label="Bỏ ngày cuối — xem 1 ngày" title="Bỏ ngày cuối — chỉ xem 1 ngày"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-soft hover:text-danger">
                  <Icon name="x" size={14} />
                </button>
              )}
            </div>
          </>
        )}
        {/* 1 ô tìm: code phần · khách hàng · đơn hàng · mã hàng · màu vải · kích vải · kích phim (+ cột mã) */}
        <div className="relative min-w-[13rem] flex-1">
          <Icon name="search" size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={timMoiNgay ? 'Tìm mã tem (mọi ngày), code phần, khách, đơn, mã hàng...' : 'Tìm code phần, khách, đơn, mã hàng, màu, kích...'}
            className="h-10 w-full rounded-input border border-line bg-surface pl-9 pr-8 text-base md:text-sm outline-none focus:border-primary focus:ring-4 focus:ring-primary/10"
          />
          {q && (
            <button onClick={() => setQ('')} aria-label="Xóa tìm kiếm"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-soft hover:text-danger">
              <Icon name="x" size={14} />
            </button>
          )}
        </div>
        <Button variant={showFilters || soLoc ? 'secondary' : 'ghost'} icon="filter" chiXemOk
          onClick={() => setShowFilters((v) => !v)}>Bộ lọc{soLoc ? ` (${soLoc})` : ''}</Button>
        <Button variant="secondary" icon="file-spreadsheet" chiXemOk loading={exporting}
          disabled={!viewRows.length} onClick={doExport}>Xuất Excel</Button>
      </div>

      {/* Panel lọc từng trường (kết hợp AND với nhau và với ô tìm kiếm) */}
      {showFilters && (
        <div className="mb-3 rounded-card border border-line p-3">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-ink">Lọc nhiều trường (kết hợp AND)</h3>
            <Button variant="ghost" chiXemOk className="px-2.5 py-1 text-xs" onClick={xoaLoc} disabled={!soLoc}>Xóa lọc</Button>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {FILTER_FIELDS.map((f) => (
              <div key={f.key}>
                <label className="mb-1 block text-xs font-medium text-ink-soft">{f.label}</label>
                <input value={filters[f.key] || ''}
                  onChange={(e) => setFilters((s) => ({ ...s, [f.key]: e.target.value }))}
                  placeholder={`Lọc ${f.label.toLowerCase()}...`}
                  className="h-9 w-full rounded-input border border-line bg-surface px-2.5 text-base md:text-sm outline-none focus:border-primary" />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* `subRows` → lệnh GOM SET tách mỗi phần in 1 dòng, ô mức lệnh hợp nhất `rowSpan`.
          Trả `null` khi không có `phan_in_list` ⇒ mọi panel khác render y như cũ. */}
      <DataTable columns={tableCols} rows={viewRows} loading={loading} rowKey="_k" sttStart={0}
        subRows={(r) => (r.phan_in_list && r.phan_in_list.length > 1 ? r.phan_in_list : null)}
        emptyText={choTuKhoa ? `Chưa chọn ngày — nhập mã tem / code phần (từ ${TU_KHOA_TOI_THIEU} ký tự) để tìm ở mọi ngày`
          : moiNgay ? `Không có lượt nào khớp "${qServer}" ở mọi ngày`
            : soLoc ? 'Không có dòng nào khớp bộ lọc' : `Chưa có mục nào hoàn thành ${denNgay ? 'trong khoảng ngày' : 'trong ngày'}`} />
      <Toast toast={toast} />
    </SidePanel>
  );
}
