import { useEffect, useState, useCallback, useRef } from 'react';
import useChiXem from '../../../hooks/useChiXem';
import { NhanFileMenu, NhanFileModal, SttNhanFile, daNhanFile, coDotNhanFile } from '../components/NhanFileBh';
import { SttChoKyTen, ChoKyTenBadge, coChoKyTen, moTaChoKyTen } from '../components/ChoKyTen';
import NghenListModal, { NghenButton } from '../../../components/common/NghenListModal';
import TraVeListModal, { TraVeListButton, TRA_VE_THEO_MAN } from '../../../components/common/TraVeListModal';
import useSiSoLoc from '../../../hooks/useSiSoLoc';
import { useLocation } from 'react-router-dom';
import Toolbar from '../../../components/common/Toolbar';
import MenuNut from '../../../components/common/MenuNut';
import DataTable from '../../../components/common/DataTable';
import Badge from '../../../components/common/Badge';
import Icon from '../../../components/common/Icon';
import Button from '../../../components/common/Button';
import Modal from '../../../components/common/Modal';
import Toast from '../../../components/common/Toast';
import HistoryPanel from '../../../components/common/HistoryPanel';
import DonePanel from '../../../components/common/DonePanel';
import FieldFilters, { FilterToggle, filterRows } from '../../../components/common/FieldFilters';
import { Field, Select } from '../../../components/common/controls';
import useToast from '../../../hooks/useToast';
import usePermissions from '../../../hooks/usePermissions';
import useNow from '../../../hooks/useNow';
import useSocketReload from '../../../hooks/useSocketReload';
// READY theo công đoạn (14/11/2026): tải cả bộ gốc + bộ Ép/Logo, dòng ép ngay dưới dòng in cùng phần in.
import taiReadyCongDoan, { laDongEp, gdCuaDong, GD_EP } from '../utils/taiReadyCongDoan';
import { evalSla, slaRowClass } from '../../../utils/sla';
import TraVeBadge from '../../../components/common/TraVeBadge';
import TraVeFilter from '../../../components/common/TraVeFilter';
import { locTraVe, demTraVe } from '../../../utils/traVeNgay';
import {
  listReadyCandidates, confirmReadyBulk, readyHistory, readyDone, getReadyItemCounts,
  confirmReadyItemsBatch, uncheckReadyItem, traCuuMaQuet, datNhanFileBh, datChoKyTen,
} from '../../../services/readyService';
import ReadyPanel from '../components/ReadyPanel';
import BatThuongModal from '../components/BatThuongModal';
import { listBatThuong } from '../../../services/readyService';
import LoaiDotVaiBadge from '../../planning/components/LoaiDotVaiBadge';
import HanGiaoCell from '../../../components/common/HanGiaoCell';
import ScanCollectModal from '../../../components/common/ScanCollectModal';
import PhuongAnInCell from '../../../components/common/PhuongAnInCell';
import { PHUONG_AN_IN } from '../../../components/common/PhuongAnInBadge';
import { fmtDateTime, fmtDate, fmtNum } from '../../../utils/format';
import { PhimCuMoiBadge } from '../components/PhimCuMoi';
import slDongReady from '../utils/slDongReady';
import { khuonRequired, filmHien, mucRequired, hsktRequired, conMuc, NHAN_KT_YC } from '../constants';
import exportReadyExcel from '../utils/exportReadyExcel';
import useLyDoNghen from '../../../hooks/useLyDoNghen';
import { trangThaiSla } from '../../../utils/nghen';
import { ungVienGn } from '../../../components/common/TraVeGnModal';
import CodePhanCongDoan from '../../../components/common/CodePhanCongDoan';

// Khóa lý do nghẽn (mig 106) — màn này đếm theo PHẦN IN (`r.id` = phan_in_id).
const KHOA_NGHEN = (r) => ({ phan_in_id: r.id, ma: r.ma_phan });

const FILTER_FIELDS = [
  { key: 'codePhan', label: 'Code phần', col: 'ma_phan' }, { key: 'khach', label: 'Khách hàng', col: 'ten_khach_hang' },
  { key: 'don', label: 'Đơn hàng', col: 'ma_don_hang' }, { key: 'maHang', label: 'Mã hàng', col: 'ma_hang' },
  { key: 'mauVai', label: 'Màu vải', col: 'mau_vai' }, { key: 'kichVai', label: 'Kích vải', col: 'kich_vai' },
  { key: 'kichPhim', label: 'Kích phim', col: 'kich_phim' },
  { key: 'ngc', label: 'Nhà gia công', col: 'nha_gia_cong' },
];

const STATUS = {
  CHUA: { tone: 'default', label: 'Chưa làm' },
  DANG: { tone: 'warning', label: 'Đang chuẩn bị' },
  CHO_QC: { tone: 'info', label: 'Chờ QC' },
  DONE: { tone: 'success', label: 'Hoàn thành' },
};

// Thứ tự hiển thị/thao tác: FILM → KHUÔN → MỰC (HSKT đã bỏ khỏi checklist READY).
const ITEMS = [
  { ma: 'FILM', label: 'Film', perm: 'READY_FILM', hasOptions: true },
  { ma: 'KHUON', label: 'Khuôn', perm: 'READY_KHUON', hasOptions: true },
  { ma: 'MUC', label: 'Mực', perm: 'READY_MUC', hasOptions: true },
  // mig 134 (16/11/2026): chỉ dòng Ép/Logo mà tính chất in bật "Xác nhận HSKT" (`r.kt_hskt`) — BE bỏ qua với dòng không cần.
  { ma: 'HSKT', label: 'HSKT', perm: 'READY_HSKT' },
];

// Số lượng (nhận vải) + hạn giao ở bảng phiên QUÉT / TÍCH (31/12/2026): 1 lần quét xác nhận MỌI đợt đang chờ của phần in ⇒
//   `dot` = các đợt của chính lượt quét đó ([{ sl, han }], chụp lúc quét — xác nhận đủ là dòng rời bảng). SL = tổng, ≥2 đợt thì
//   kèm SL từng đợt; hạn giao = các hạn KHÁC NHAU, sớm nhất trước. Không có đợt chờ ⇒ lấy của dòng.
const SlQuet = ({ r, dot }) => {
  const ds = (dot || []).map((d) => d.sl).filter((v) => v != null);
  const tong = ds.length ? ds.reduce((a, b) => a + b, 0) : slDongReady(r);
  if (tong == null) return '—';
  return (
    <>
      {fmtNum(tong)}
      {ds.length > 1 && <span className="block text-[11px] text-ink-soft">{ds.map((v) => fmtNum(v)).join(' + ')}</span>}
    </>
  );
};
const HanQuet = ({ r, dot }) => {
  const theoNgay = new Map();
  (dot || []).forEach((d) => { if (d.han) theoNgay.set(fmtDate(d.han), d.han); });
  const ds = [...theoNgay.values()].sort((a, b) => new Date(a) - new Date(b));
  if (!ds.length) return <HanGiaoCell gon value={r.han_giao_hang} />;
  return ds.map((h) => <div key={h}><HanGiaoCell gon value={h} /></div>);
};

const DoneCell = (done) =>
  done ? <Badge tone="success">✓</Badge> : <span className="text-ink-soft">–</span>;

// Ô Film (16/12/2026 — Film xác nhận riêng): ✓ + nhãn phim cũ / phim mới (BE `utils/phimCuMoi.js`).
const FilmCell = (r) => (
  <div className="flex flex-col items-center gap-1">
    {DoneCell(r.film_done)}
    <PhimCuMoiBadge row={r} />
  </div>
);

export default function ReadyPage() {
  const { can } = usePermissions();
  const { toast, show } = useToast();
  const now = useNow(1000);
  // ⚠ Bấm thông báo "phần in bị trả về" (mig 085) dẫn tới `/ky-thuat/ready?q=<code phần>` ⇒ ô tìm
  //   phải ĐIỀN SẴN mã đó. Đọc lúc dựng để lần tải ĐẦU đã đúng, khỏi tải 2 lượt.
  const location = useLocation();
  const [rows, setRows] = useState([]);
  const [nghenOpen, setNghenOpen] = useState(false); // modal "Danh sách nghẽn"
  const [canhBaoOpen, setCanhBaoOpen] = useState(false); // modal "Danh sách cảnh báo" (hàng vàng — 25/09/2026)
  const [traVeOpen, setTraVeOpen] = useState(false); // modal "Danh sách trả về" (25/09/2026)
  const [meta, setMeta] = useState({ total: 0 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(() => new URLSearchParams(location.search).get('q') || '');
  // ⚠ ĐÃ BỎ state `page` + thanh `Pagination` phân trang SERVER: trang tải-hết rồi để `DataTable` tự
  //   phân trang 20/trang ở CLIENT. Giữ cả hai là 2 thanh phân trang chồng nhau trên cùng một bảng.
  const [sel, setSel] = useState(null);

  const [selected, setSelected] = useState(() => new Set());
  const [bulk, setBulk] = useState(null); // { ma, value }
  const [bulkSaving, setBulkSaving] = useState(false);
  const [histOpen, setHistOpen] = useState(false);
  // PHẦN IN BẤT THƯỜNG (mig 103): modal + map phần in đang bị đánh dấu ⇒ badge ở cột Code phần.
  const [btOpen, setBtOpen] = useState(false);
  const [btMap, setBtMap] = useState(() => new Map());
  const taiBatThuong = useCallback(async () => {
    try {
      const res = await listBatThuong();
      setBtMap(new Map((res.data.items || []).map((d) => [d.phan_in_id, d.noi_dung])));
    } catch { /* phần thêm — lỗi thì bỏ qua, không chặn màn READY */ }
  }, []);
  useEffect(() => { taiBatThuong(); }, [taiBatThuong]);
  useSocketReload(['ready:bat-thuong'], taiBatThuong, 600);
  const [doneOpen, setDoneOpen] = useState(false);
  const [onlyReturned, setOnlyReturned] = useState(false); // lọc phần bị QC trả về
  // Khoảng NGÀY TRẢ VỀ (chỉ dùng khi `onlyReturned`) — rỗng = mọi ngày. Luật ở `utils/traVeNgay`.
  const [traVeRange, setTraVeRange] = useState({ from: '', to: '' });
  const [filters, setFilters] = useState({});

  // Dải "Theo dõi" (sĩ số) bám ĐÚNG ô tìm + panel lọc của màn này — xem hooks/useSiSoLoc.js.
  // ⚠ Gửi cả ô tích "Chỉ hiện phần bị trả về" + khoảng NGÀY TRẢ VỀ ⇒ 4 số khớp đúng bảng bên dưới.
  //   Backend hiểu `biTraVe` (bool) và tái dùng luôn `loaiNgay=NGAY_TRA_VE` cho khoảng ngày.
  useSiSoLoc({
    timKiem: search,
    ...filters,
    biTraVe: onlyReturned ? '1' : '',
    ...(onlyReturned && (traVeRange.from || traVeRange.to)
      ? { loaiNgay: 'NGAY_TRA_VE', ngayTu: traVeRange.from, ngayDen: traVeRange.to } : {}),
  });
  const [showFilters, setShowFilters] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);
  const [counts, setCounts] = useState({ khuon: 0, film: 0, muc: 0 }); // chưa xác nhận từng mục (toàn hệ thống)
  const { hoiLyDoNghen, lyDoNghenModal } = useLyDoNghen({ maTrang: 'KT_READY', trangThai: trangThaiSla, khoa: KHOA_NGHEN });

  // ⚠⚠ ĐANG Ở SẴN TRANG NÀY MÀ BẤM THÔNG BÁO thì component KHÔNG mount lại (cùng route, chỉ đổi
  //   query) ⇒ lazy initializer của `useState` ở trên KHÔNG chạy lần nữa và ô tìm đứng im. Phải có
  //   effect này mới áp được mã mới. (Lỗi thật, người dùng bắt được 18/08/2026.)
  // ⚠ Phụ thuộc CẢ OBJECT `location` chứ KHÔNG phải `location.search`: bấm LẠI cùng một thông báo
  //   cho ra URL y hệt ⇒ `search` không đổi, nhưng `useLocation()` vẫn trả OBJECT MỚI cho mỗi lần
  //   điều hướng. Bám `search` thì lần bấm thứ hai (sau khi người dùng đã gõ tay thứ khác) sẽ không
  //   có tác dụng. Object này CHỈ đổi khi điều hướng ⇒ gõ tay trong ô tìm không bị URL ghi đè.
  useEffect(() => {
    const q = new URLSearchParams(location.search).get('q') || '';
    if (!q) return; // vào trang không kèm `?q` → giữ nguyên thứ đang gõ
    setSearch(q);
  }, [location]);

  const permItems = ITEMS.filter((it) => can(it.perm));
  // Đổi phương án in ngay tại cột — khớp đúng rbac của `PATCH /hskt/:id/phuong-an-in`
  // (`READY_KHUON | READY_FILM | READY_MUC`) ⇒ không tính mục HSKT (quyền READY_HSKT không đổi được PA / nhận file).
  const permKt = permItems.filter((it) => it.ma !== 'HSKT');
  const canDoiPain = permKt.length > 0;

  // NHẬN FILE BH (11/11/2026): chuột phải dòng ⇒ menu nhỏ đưa vào / hủy khỏi danh sách đã nhận hồ sơ cứng của Bán hàng
  //   (theo ĐỢT VẢI của dòng). Quyền = quyền xác nhận READY kỹ thuật (BE `POST /ready/nhan-file`). Không quyền / chỉ xem ⇒
  //   để nguyên menu chuột phải của trình duyệt.
  const chiXem = useChiXem();
  const canNhanFile = permKt.length > 0 && !chiXem;
  const [nfMenu, setNfMenu] = useState(null); // { x, y, dong: [row] }
  const [nfOpen, setNfOpen] = useState(false);
  const [nfSaving, setNfSaving] = useState(false);
  const dongMenuNhanFile = useCallback(() => setNfMenu(null), []);
  // Menu chuột phải TRONG modal Quét / tích (vẽ bên trong modal — `ScanCollectModal sessionPhu`).
  const [menuQuet, setMenuQuet] = useState(null);
  const dongMenuQuet = useCallback(() => setMenuQuet(null), []);
  const soNhanFile = rows.filter(daNhanFile).length;
  // Mục sẽ xác nhận khi quét/tích (mặc định = tất cả mục mình có quyền). Người phụ trách 1 mục → tự khóa mục đó.
  const [scanSel, setScanSel] = useState(() => new Set());
  // ⚠ READY dùng chung 1 bộ checklist cho mọi công đoạn ⇒ modal Quét / tích quét trên MỌI dòng (kể cả dòng Ép/Logo).
  //   Bản cũ còn ô chọn "Công đoạn" mặc định In ⇒ quét mã TDTHĐH của phần in Logo / đợt Ép báo không thấy, gõ tay thì có.
  const scanItemsRef = useRef({}); // rowId -> mảng mục đã xác nhận (để Hủy đúng)
  const dotCuaLuotQuet = (r) => (scanItemsRef.current[r.id] || []).at(-1)?.dot; // đợt của lượt quét gần nhất
  const labelOf = (ma) => ITEMS.find((i) => i.ma === ma)?.label || ma;
  useEffect(() => {
    if (scanOpen) setScanSel(new Set(permItems.map((it) => it.ma)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scanOpen]);
  const toggleScanItem = (ma) => setScanSel((s) => {
    const n = new Set(s); if (n.has(ma)) n.delete(ma); else n.add(ma); return n;
  });
  const activeCount = Object.values(filters).filter(Boolean).length;
  // "Chỉ hiện phần bị trả về" gộp CẢ 3 nguồn: QC READY · Kế hoạch (Release 1) · Test Run (QA),
  // kèm lọc theo NGÀY TRẢ VỀ khi người dùng chọn khoảng ngày (`locTraVe` — utils/traVeNgay).
  // ⚠ Khớp khi CÓ ÍT NHẤT MỘT lần trả về rơi trong khoảng, không phải lần mới nhất.
  const viewRows = filterRows(
    onlyReturned ? locTraVe(rows, traVeRange) : rows,
    filters, FILTER_FIELDS,
  );
  // Số phần in bị trả về TRƯỚC khi lọc ngày — để badge nói rõ "đang lọc N/M", tránh cảnh tick ô
  // rồi thấy bảng trống mà không hiểu là do khoảng ngày.
  const tongTraVe = onlyReturned ? demTraVe(rows) : 0;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      // Tải-hết để lọc client-side + quét mã khớp trọn vẹn; DataTable tự phân trang 20/trang.
      // ⚠⚠ `limit: 200` cũ ĐÚNG BẰNG trần của `getPaging` ⇒ vượt 200 phần in là mất dòng ÂM THẦM.
      //   Đo prod 19/08/2026: READY đang 164 — chỉ cách trần 36 dòng. Đây là màn quét mã nhiều nhất,
      //   thiếu dòng thì kỹ thuật quét ra "không thấy" mà không hiểu vì sao (xem sự cố Test Run - QA).
      const { items, total, thieu } = await taiReadyCongDoan(listReadyCandidates, search);
      setRows(items);
      setMeta({ total });
      if (thieu) show(`Chỉ tải được ${items.length}/${total} phần in — hãy thu hẹp bằng ô tìm kiếm`, 'error');
      setSelected(new Set());
      // Số chưa xác nhận từng mục — TOÀN HỆ THỐNG (không theo trang/lọc hiện tại).
      getReadyItemCounts().then((c) => setCounts(c.data)).catch(() => {});
    } catch (e) {
      show(e.message || 'Lỗi tải', 'error');
    } finally {
      setLoading(false);
    }
  }, [search, show]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  // Bộ phận Khuôn/Film/Mực làm trên MÁY KHÁC NHAU ⇒ phải tải lại ngầm khi có ai xác nhận,
  // nếu không mỗi máy giữ dữ liệu lúc mở trang (xem ghi chú cùng vấn đề ở `ReadyQcPage`).
  // KHÔNG dùng `load` vì nó xóa các dòng đang tick.
  const refresh = useCallback(async () => {
    try {
      // ⚠ Lượt tải NGẦM: cờ `thieu` CỐ Ý không báo — người dùng không bấm gì, toast đỏ ở đây là quấy rầy.
      const { items, total } = await taiReadyCongDoan(listReadyCandidates, search);
      setRows(items);
      setMeta({ total });
      getReadyItemCounts().then((c) => setCounts(c.data)).catch(() => {});
    } catch (e) { /* nền: giữ dữ liệu cũ khi lỗi mạng */ }
  }, [search]);
  useSocketReload(['ready:confirmed'], refresh);

  // Quét mã không khớp dòng nào → tra tiếp toàn hệ thống để nói RÕ vì sao (đã QC xong / đã release /
  // đã hủy) thay vì chỉ "Không thấy".
  const giaiThichQuetTruot = useCallback(async (code) => {
    try {
      const res = await traCuuMaQuet(code);
      return res.data?.mo_ta || null;
    } catch (e) { return null; }
  }, []);

  // ⚠⚠ CHỌN THEO `_key`, KHÔNG theo `id` (mig 098): phần in chờ ≥2 loại đợt vải ra 2 DÒNG cùng `id`
  //   phần in — chọn theo `id` thì tick 1 dòng sáng cả 2 và xác nhận hàng loạt ăn nhầm dòng kia.
  const toggleOne = (k) => setSelected((s) => {
    const next = new Set(s);
    if (next.has(k)) next.delete(k); else next.add(k);
    return next;
  });
  // ⚠⚠ CHỌN TẤT CẢ / XÁC NHẬN HÀNG LOẠT CHỈ TRÊN DÒNG ĐANG XEM (`viewRows` — sau bộ lọc, 21/12/2026): bản cũ tích MỌI dòng đã tải
  //   (`rows`) ⇒ lọc 1 khách rồi bấm "Chọn tất cả" là tích luôn dòng đang bị lọc ẩn, xác nhận hàng loạt ăn cả dòng người bấm không
  //   thấy (19/12 14:25: 76 dòng Mực, có dòng gia công KT không định xác nhận). Dòng đã tích mà bị lọc ẩn KHÔNG tính vào lượt xác nhận.
  const chonXem = viewRows.filter((r) => selected.has(r._key));
  const allChecked = viewRows.length > 0 && viewRows.every((r) => selected.has(r._key));
  const toggleAll = () => setSelected((s) => {
    const next = new Set(s);
    if (allChecked) viewRows.forEach((r) => next.delete(r._key)); else viewRows.forEach((r) => next.add(r._key));
    return next;
  });

  // Chuột phải: dòng nằm trong các dòng đang TÍCH (≥2) ⇒ áp cho mọi dòng đang tích; không thì chỉ dòng đó.
  const moMenuNhanFile = (r, e) => {
    if (!canNhanFile) return;
    e.preventDefault();
    const chon = chonXem.length > 1 && selected.has(r._key) ? chonXem : [r];
    const dong = chon.filter(coDotNhanFile);
    if (!dong.length) { show('Dòng này không gắn đợt vải đang chờ — không đánh dấu nhận file / chờ ký tên được', 'error'); return; }
    setNfMenu({ x: e.clientX, y: e.clientY, dong });
  };
  const datNhanFile = async (dong, nhan) => {
    const ap = dong.filter((r) => coDotNhanFile(r) && daNhanFile(r) !== nhan);
    const ids = [...new Set(ap.flatMap((r) => r.dot_vai_ids))];
    if (!ids.length) { setNfMenu(null); return; }
    setNfSaving(true);
    try {
      const res = await datNhanFileBh(ids, nhan);
      show(`${res.message || (nhan ? 'Đã đưa vào danh sách đã nhận file' : 'Đã hủy khỏi danh sách đã nhận')}${ap.length > 1 ? ` (${ap.length} dòng)` : ''}`);
      setNfMenu(null); setMenuQuet(null);
      await refresh();
    } catch (e) {
      show(e.message || 'Không lưu được', 'error');
    } finally { setNfSaving(false); }
  };
  // CHỜ KÝ TÊN (26/11/2026 — `components/ChoKyTen.js`): đánh dấu / bỏ theo đợt của các dòng. Cùng quyền với nhận file.
  const datChoKyTenDong = async (dong, dang) => {
    const ap = dong.filter((r) => coDotNhanFile(r) && (dang ? !(r.cho_ky_ten && r.cho_ky_ten.dang) : coChoKyTen(r)));
    const ids = [...new Set(ap.flatMap((r) => r.dot_vai_ids))];
    if (!ids.length) { setNfMenu(null); setMenuQuet(null); return; }
    setNfSaving(true);
    try {
      const res = await datChoKyTen(ids, dang, 'KT');
      show(`${res.message || (dang ? 'Đã đánh dấu chờ ký tên' : 'Đã bỏ chờ ký tên')}${ap.length > 1 ? ` (${ap.length} dòng)` : ''}`);
      setNfMenu(null); setMenuQuet(null);
      await refresh();
    } catch (e) {
      show(e.message || 'Không lưu được', 'error');
    } finally { setNfSaving(false); }
  };

  // Danh sách cho modal Quét/tích: 1 dòng / PHẦN IN (dòng đầu). Quét code phần mà đưa cả 2 dòng loại
  // đợt vải vào thì `khongGomSet` coi là "mã trỏ nhiều phần in" và từ chối — vòng thử từng nhóm nằm ở
  // `onScanAction` bên dưới.
  const scanDs = rows;
  const scanRows = scanDs.filter((r, i) => scanDs.findIndex((x) => x.id === r.id) === i);
  // Dòng HIỆN TẠI (đọc lại từ `rows` — mục phiên quét chỉ là ảnh chụp lúc quét) của các mục phiên quét: mọi dòng đợt của phần
  //   in đó ở công đoạn đang quét ⇒ chờ ký tên / nhận file áp cho MỌI đợt đang chờ, như quét xác nhận.
  const dongCuaMucQuet = (entries) => {
    const ids = new Set(entries.map((e) => e.row && e.row.id).filter(Boolean));
    return scanDs.filter((x) => ids.has(x.id) && coDotNhanFile(x));
  };

  // ⚠⚠ XÁC NHẬN HÀNG LOẠT CHỈ DÒNG CÒN CHƯA XÁC NHẬN MỤC ĐÓ (29/12/2026, người dùng: "xác nhận rồi thì không cho hiện lên để xác
  //   nhận nữa"). Bản cũ đưa cả dòng đã xác nhận vào lượt: BE bỏ qua nên giờ xác nhận không đổi, nhưng hộp LÝ DO NGHẼN vẫn ghi
  //   thêm 1 lượt "đã xác nhận" cho chúng mỗi lần bấm ⇒ Danh sách nghẽn ra hàng nghìn lượt lặp với giờ mới.
  //   Ô tích của dòng đã xác nhận vẫn dùng được cho menu chuột phải (nhận file · chờ ký tên).
  const chonCan = chonXem.filter((r) => permItems.some((it) => conMuc(r, it.ma)));
  const bulkRows = bulk ? chonXem.filter((r) => conMuc(r, bulk.ma)) : [];
  const openBulk = () => setBulk({ ma: (permItems.find((it) => chonXem.some((r) => conMuc(r, it.ma))) || permItems[0])?.ma || '' });

  // Xuất Excel ĐÚNG danh sách đang lọc trên màn (viewRows) — kèm người + giờ xác nhận từng mục.
  const [exporting, setExporting] = useState(false);
  const doExport = async () => {
    if (viewRows.length === 0) { show('Không có dòng nào để xuất', 'error'); return; }
    setExporting(true);
    try { await exportReadyExcel(viewRows); }
    catch (e) { show(e.message || 'Xuất Excel thất bại', 'error'); }
    finally { setExporting(false); }
  };

  const doBulk = async () => {
    // Mục đang NGHẼN (quá SLA) ⇒ bắt nhập lý do trước khi xác nhận (mig 106).
    const chon = bulkRows;
    if (!chon.length || !(await hoiLyDoNghen(chon))) return;
    setBulkSaving(true);
    try {
      // ⚠⚠ DÒNG NÀO CÓ `dot_vai_ids` THÌ XÁC NHẬN THEO ĐỢT — kể cả khi phần in chỉ còn 1 đợt chờ
      //   (bỏ điều kiện `tach_theo_loai` cũ). Lý do: phần in đã Ready từ đợt trước thì dòng TỔNG đang
      //   DAT, đi đường "mức phần in" sẽ ăn 409 "Mục đã được xác nhận" và đợt MỚI không xác nhận được
      //   — đúng lỗi người dùng báo 16/09/2026. Chỉ dòng KHÔNG có đợt chờ nào (nhánh Test Run trả về)
      //   mới đi đường hàng loạt mức phần in như cũ.
      const coDot = (r) => Array.isArray(r.dot_vai_ids) && r.dot_vai_ids.length > 0;
      const tach = chon.filter(coDot);
      let okCount = 0;
      let skippedCount = 0;
      // Mỗi CÔNG ĐOẠN 1 lượt hàng loạt (dòng Ép/Logo dùng bộ checklist riêng — 14/11/2026).
      for (const ep of [false, true]) {
        const thuong = [...new Set(chon.filter((r) => !coDot(r) && laDongEp(r) === ep).map((r) => r.id))];
        if (!thuong.length) continue;
        const res = await confirmReadyBulk({ phanInIds: thuong, ma: bulk.ma, value: bulk.value || undefined, ...(ep ? { giaiDoan: GD_EP } : {}) });
        okCount += res.data.okCount; skippedCount += res.data.skippedCount;
      }
      for (const r of tach) {
        try { await confirmReadyItemsBatch(r.id, [{ ma: bulk.ma }], r.dot_vai_ids, gdCuaDong(r)); okCount += 1; }
        catch (e) { skippedCount += 1; }
      }
      show(`Đã xác nhận ${okCount} dòng${skippedCount ? `, bỏ qua ${skippedCount}` : ''}`);
      setBulk(null);
      load();
    } catch (e) {
      show(e.message || 'Xác nhận thất bại', 'error');
    } finally {
      setBulkSaving(false);
    }
  };

  const columns = [
    ...(permItems.length ? [{
      key: 'sel', className: 'w-6', selection: true,
      header: <input type="checkbox" checked={allChecked} onChange={toggleAll} aria-label="Chọn tất cả" />,
      render: (r) => (
        <input type="checkbox" checked={selected.has(r._key)}
          onClick={(e) => e.stopPropagation()} onChange={() => toggleOne(r._key)} aria-label="Chọn" />
      ),
    }] : []),
    { key: 'ma_phan', header: 'Code phần', className: 'font-medium text-ink md:min-w-[6.5rem]', copyText: (r) => r.ma_phan, render: (r) => (
      <div>
        <CodePhanCongDoan ma={r.ma_phan} luong={r.luong_sx} gd={r.giai_doan} pa={r.phuong_an_in} hienLogo
          caCongDoan caHaiDot={r.ca_hai_cong_doan} paEp={r.pa_cd_ep} epTruoc={r.ep_truoc} />
        {btMap.has(r.id) && (
          <span title={btMap.get(r.id)} className="mt-1 inline-block"><Badge tone="danger"><Icon name="alert-triangle" size={12} className="mr-1" />Bất thường</Badge></span>
        )}
        {r.gom_set_list && <Badge tone="info" className="mt-1" title="Gom set: phần in này được gom in chung với các phần in KHÁC (cùng màu). ≠ Gộp đợt (cùng phần in, khác đợt)."><Icon name="git-branch" size={12} className="mr-1" />Gom set {r.gom_set_list}</Badge>}
        {(r.tra_ve || r.tra_ve_ly_do) && <div className="mt-1"><TraVeBadge data={r.tra_ve || r.tra_ve_ly_do} label="Bị QC trả về" nguon="QC" /></div>}
        {r.tra_ve_kh && <div className="mt-1"><TraVeBadge data={r.tra_ve_kh} label="Kế hoạch trả về" nguon="Kế hoạch (Release 1)" /></div>}
        {/* Test Run không đạt → QA trả về; modal hiện MỤC RỚT (Khuôn/Film/Mực) + lý do. */}
        {r.tra_ve_test && <div className="mt-1"><TraVeBadge data={r.tra_ve_test} label="Test Run trả về" nguon="Test Run (QA)" /></div>}
      </div>
    ) },
    { key: 'ten_khach_hang', header: 'Khách hàng', className: 'font-medium text-ink', copyText: (r) => r.ten_khach_hang, render: (r) => r.ten_khach_hang || '—' },
    { key: 'ma_don_hang', header: 'Đơn hàng', copyText: (r) => r.ma_don_hang, render: (r) => r.ma_don_hang || '—' },
    { key: 'ma_hang', header: 'Mã hàng', copyText: (r) => r.ma_hang },
    { key: 'mau_vai', header: 'Màu vải', copyText: (r) => r.mau_vai, render: (r) => r.mau_vai || '—' },
    { key: 'mau_in', header: 'Màu mực', copyText: (r) => r.mau_in, render: (r) => r.mau_in || '—' },
    { key: 'kich_vai', header: 'Kích vải', copyText: (r) => r.kich_vai, render: (r) => r.kich_vai || '—' },
    { key: 'kich_phim', header: 'Kích phim', copyText: (r) => r.kich_phim, render: (r) => r.kich_phim || '—' },
    // ⚠⚠ TÁCH DÒNG THEO TỪNG ĐỢT VẢI (16/09/2026 — trước đây theo LOẠI đợt vải): phần in đang chờ ≥2
    //   đợt ⇒ mỗi đợt 1 dòng, xác nhận Khuôn/Film/Mực riêng. 2 đợt CÙNG LOẠI cũng tách, nên phải hiện
    //   SL + ngày vải về — đó là thứ duy nhất phân biệt 2 dòng trên màn hình.
    { key: 'loai_dot_vai', header: 'Loại đợt vải', render: (r) => (
      <div>
        <LoaiDotVaiBadge value={r.loai_dot_vai} />
        {r.tach_theo_loai && (
          <div className="mt-0.5 text-[11px] text-violet-700" title={r.ma_dot_vai_list}>
            Đợt {r.thu_tu_dot}/{r.so_nhom_loai}
            {r.so_luong_dot ? ` · ${Number(r.so_luong_dot).toLocaleString('vi-VN')} pcs` : ''}
            {r.ngay_dot ? ` · ${fmtDate(r.ngay_dot)}` : ''}
          </div>
        )}
      </div>
    ) },
    // Số lượng (28/10/2026, người dùng yêu cầu): SL vải của ĐỢT trên dòng; dòng không có đợt chờ ⇒ Σ đợt sống.
    { key: 'so_luong_dot', header: 'Số lượng', className: 'text-right tabular-nums', copyText: (r) => String(slDongReady(r) ?? ''),
      render: (r) => (slDongReady(r) == null ? '—' : fmtNum(slDongReady(r))) },
    // Phương án in (ERP `Pain`, lấy từ HSKT đang hoạt động): 1 Bàn · 2 Máy · 3 Robot.
    // Đổi được ngay tại chỗ: ⟳ xoay Bàn → Robot → Máy, ✓ mới ghi (kèm đổi số cuối mã vạch HSKT).
    { key: 'phuong_an_in', header: 'Phương án in', copyText: (r) => (r.phuong_an_in != null ? PHUONG_AN_IN[r.phuong_an_in] : ''), render: (r) => (
      <PhuongAnInCell value={r.phuong_an_in} hsktId={r.hskt_id} barcode={r.barcode_hskt}
        disabled={!canDoiPain} show={show} onChanged={refresh} />
    ) },
    // Film / Khuôn 2 CỘT RIÊNG (16/12/2026 — Film là mục bắt buộc, xác nhận riêng; cột Film kèm nhãn phim cũ / mới).
    // Hàng GIA CÔNG (II/AD) không làm khuôn lẫn film; Ép/Logo không có Film ⇒ ô để trống.
    { key: 'film_done', header: `Film${counts.film ? ` (${counts.film})` : ''}`, className: 'text-center', copy: false,
      render: (r) => (filmHien(r) ? FilmCell(r)
        : <span className="text-ink-soft" title={r.kt_ep ? 'Ép/Logo — không có Film' : 'Hàng gia công — không cần xác nhận Film'}>—</span>) },
    { key: 'khuon_done', header: `Khuôn${counts.khuon ? ` (${counts.khuon})` : ''}`, className: 'text-center', copy: false,
      render: (r) => (khuonRequired(r) ? DoneCell(r.khuon_done)
        : <span className="text-ink-soft" title={r.kt_ep ? `Ép/Logo — ${NHAN_KT_YC[r.kt_yc] || ''}` : 'Hàng gia công — không cần xác nhận Khuôn'}>—</span>) },
    { key: 'muc_done', header: `Mực${counts.muc ? ` (${counts.muc})` : ''}`, className: 'text-center', copy: false,
      render: (r) => (mucRequired(r) ? DoneCell(r.muc_done)
        : <span className="text-ink-soft" title={`Ép/Logo — ${NHAN_KT_YC[r.kt_yc] || ''}`}>—</span>) },
    // Cột HSKT (mig 134) — chỉ hiện khi có dòng Ép/Logo cần xác nhận HSKT.
    ...(rows.some(hsktRequired) ? [{ key: 'hskt_done', header: 'HSKT', className: 'text-center', copy: false,
      render: (r) => (hsktRequired(r) ? DoneCell(r.hskt_done) : <span className="text-ink-soft">—</span>) }] : []),
    { key: 'trang_thai_ready', header: 'Trạng thái', render: (r) => {
      const s = STATUS[r.trang_thai_ready] || STATUS.CHUA;
      // Chờ ký tên (26/11/2026) — kèm badge đỏ; đã xong KT ⇒ thay hẳn "Chờ QC" (QC chưa tính giờ tới khi bỏ chờ ký tên).
      if (coChoKyTen(r) && r.tech_done) return <ChoKyTenBadge row={r} />;
      return (
        <div className="flex flex-col items-start gap-1">
          <Badge tone={s.tone}>{s.label}</Badge>
          <ChoKyTenBadge row={r} />
        </div>
      );
    } },
    { key: 'han_giao_hang', header: 'Hạn giao', copyText: (r) => (r.han_giao_hang ? fmtDate(r.han_giao_hang) : ''), render: (r) => <HanGiaoCell gon value={r.han_giao_hang} /> },
    { key: 'tg_qua_ready', header: 'Thời gian ERP lên MES', copyText: (r) => (r.tg_qua_ready ? fmtDateTime(r.tg_qua_ready) : ''), render: (r) => (
      <span className="text-ink-soft">{fmtDateTime(r.tg_qua_ready)}</span>
    ) },
  ];

  return (
    <div>
      <Toolbar gon title="Chuẩn bị kỹ thuật — READY" subtitle="Xác nhận film / khuôn / mực trước khi Release"
        search={search} onSearch={setSearch}
        searchPlaceholder="Tìm code phần, mã TDTHĐH, mã hàng, màu/kích vải, kích phim...">
        {/* ⚠ Danh sách quét lấy từ `rows`, mà `rows` bị ô tìm lọc ở server ⇒ còn chữ trong ô tìm là quét phần in
            khác ra "Không thấy". Mở modal thì bỏ ô tìm (tự tải lại); không có thì tải lại ngầm lấy đợt ERP vừa về. */}
        {permItems.length > 0 && (
          <Button variant="secondary" icon="scan-line"
            onClick={() => { if (search) setSearch(''); else refresh(); setScanOpen(true); }}>Quét / tích mã</Button>
        )}
        {permItems.length > 0 && chonXem.length > 0 && (
          <Button onClick={openBulk} disabled={!chonCan.length}
            title={chonCan.length ? undefined : 'Các dòng đang tích đã xác nhận hết mục của bạn'}>
            Xác nhận hàng loạt ({chonCan.length})
          </Button>
        )}
        <TraVeFilter checked={onlyReturned} onChecked={setOnlyReturned}
          range={traVeRange} onRange={setTraVeRange} label="Chỉ hiện phần bị trả về" />
        <FilterToggle open={showFilters} count={activeCount} onClick={() => setShowFilters((v) => !v)} />
        {/* Laptop/PC (từ `md`) giữ NGUYÊN dãy nút cũ (29/10/2026, người dùng chốt); điện thoại gom vào menu "Thêm". */}
        <span className="hidden md:contents">
          <Button chiXemOk variant="secondary" icon="file-spreadsheet" loading={exporting} onClick={doExport}>Excel ({viewRows.length})</Button>
        </span>
        <NghenButton rows={rows} trangThai={(r) => evalSla(r.tg_vao, r.sla_phut, r.canh_bao_truoc_phut, now).status} onClick={() => setNghenOpen(true)} />
        {/* Cảnh báo = hàng VÀNG (SLA theo hạn giao: còn 2 ngày mà chưa xác nhận đủ) — cùng vị từ với bảng. */}
        <NghenButton loai="SAP_NGHEN" rows={rows} trangThai={(r) => evalSla(r.tg_vao, r.sla_phut, r.canh_bao_truoc_phut, now).status} onClick={() => setCanhBaoOpen(true)} />
        <span className="hidden md:contents">
          <TraVeListButton onClick={() => setTraVeOpen(true)} />
          <Button chiXemOk variant="ghost" icon="check-circle" onClick={() => setDoneOpen(true)}>Đã hoàn thành</Button>
          <Button chiXemOk variant="ghost" icon="history" onClick={() => setHistOpen(true)}>Lịch sử</Button>
          <Button chiXemOk variant={btMap.size ? 'secondary' : 'ghost'} icon="alert-triangle" onClick={() => setBtOpen(true)}>
            Bất thường{btMap.size ? ` (${btMap.size})` : ''}
          </Button>
          <Button chiXemOk variant="ghost" icon="list" onClick={() => setNfOpen(true)}>
            Đã nhận file{soNhanFile ? ` (${soNhanFile})` : ''}
          </Button>
        </span>
        <MenuNut className="md:hidden" nhan={btMap.size ? `Thêm · ${btMap.size} bất thường` : 'Thêm'} nhom={[
          { muc: [
            { ten: 'Bất thường', icon: 'alert-triangle', chiXemOk: true, ghi: btMap.size || '', onClick: () => setBtOpen(true) },
            { ten: 'Đã nhận file', icon: 'list', chiXemOk: true, ghi: soNhanFile || '', onClick: () => setNfOpen(true) },
            { ten: 'Danh sách trả về', icon: 'undo', chiXemOk: true, onClick: () => setTraVeOpen(true) },
            { ten: 'Đã hoàn thành', icon: 'check-circle', chiXemOk: true, onClick: () => setDoneOpen(true) },
            { ten: 'Lịch sử', icon: 'history', chiXemOk: true, onClick: () => setHistOpen(true) },
          ] },
          { muc: [{ ten: exporting ? 'Đang xuất Excel…' : 'Xuất Excel', icon: 'file-spreadsheet', chiXemOk: true, ghi: viewRows.length,
            disabled: exporting, onClick: doExport }] },
        ]} />
        {/* Đang lọc ngày trả về → nói rõ đang thấy bao nhiêu trên tổng số phần bị trả về. */}
        {onlyReturned
          ? <Badge tone="danger">{viewRows.length}/{tongTraVe} bị trả về</Badge>
          : <Badge tone="warning">{activeCount ? `${viewRows.length}/` : ''}{meta.total} chưa READY</Badge>}
      </Toolbar>

      <FieldFilters fields={FILTER_FIELDS} values={filters} onField={(k, v) => setFilters((f) => ({ ...f, [k]: v }))} onClear={() => setFilters({})} open={showFilters} />

      <DataTable gon="nhat" columns={columns} rows={viewRows} rowKey="_key" loading={loading} sttStart={0}
        // Double-click 1 ô = chép đúng chữ của ô đó (27/10/2026) — bấm 1 lần vẫn mở panel.
        onCellCopy={(ok, text, col) => show(ok
          ? `Đã chép${typeof col.header === 'string' ? ` ${col.header.replace(/\s*\(\d+\)$/, '')}` : ''}: ${text.length > 60 ? `${text.slice(0, 60)}…` : text}`
          : 'Trình duyệt không cho chép — bôi đen chữ rồi Ctrl+C', ok ? 'success' : 'error')}
        // Nhận file BH: STT khoanh tròn khi đợt của dòng đã nhận; chuột phải ⇒ menu đưa vào / hủy (11/11/2026).
        // Chờ ký tên (26/11/2026): ô vuông đỏ bao ngoài STT; menu chuột phải có thêm mục Chờ ký tên / Bỏ chờ ký tên.
        renderStt={(r, stt) => <SttChoKyTen row={r}><SttNhanFile row={r} stt={stt} /></SttChoKyTen>}
        onRowContextMenu={moMenuNhanFile}
        onRowClick={(r) => setSel({
          key: r._key,
          id: r.id,
          // Luôn mở panel THEO ĐỢT khi dòng có đợt chờ (không chỉ khi tách dòng) — panel phải hiện
          // đúng trạng thái của đợt đó, nếu không nó nói "đã xác nhận" trong khi bảng nói chưa.
          dotVaiIds: (r.dot_vai_ids && r.dot_vai_ids.length) ? r.dot_vai_ids : null,
          loai: r.loai_dot_vai,
          gd: gdCuaDong(r),
          luong: r.luong_sx,
          paEp: r.pa_cd_ep,
          epTruoc: !!r.ep_truoc,
          caHai: r.ca_hai_cong_doan,
        })}
        rowClassName={(r) => `${slaRowClass(evalSla(r.tg_vao, r.sla_phut, r.canh_bao_truoc_phut, now).status)}${laDongEp(r) ? ' border-l-[3px] border-l-orange-300' : ''}`}
        emptyText="Tất cả phần in đã READY 🎉" />

      {sel && (() => {
        // Dòng đang mở (đọc lại từ `rows` ⇒ trạng thái nhận file luôn mới sau khi tải ngầm).
        const dongSel = rows.find((x) => x._key === sel.key);
        return (
          <ReadyPanel phanInId={sel.id} dotVaiIds={sel.dotVaiIds} loaiDotVai={sel.loai} giaiDoan={sel.gd} luongSx={sel.luong}
            paEp={sel.paEp} epTruoc={sel.epTruoc} caHaiDot={sel.caHai}
            truocXacNhan={() => hoiLyDoNghen(rows.filter((x) => x.id === sel.id))}
            onClose={() => setSel(null)} onChanged={load} onToast={show}
            ungVienGn={ungVienGn(viewRows, { pinId: (r) => r.id, dotIds: (r) => r.dot_vai_ids })}
            // Máy không có chuột phải (iPhone) ⇒ đánh dấu nhận file ngay trong panel.
            nhanFile={dongSel && coDotNhanFile(dongSel) ? {
              daNhan: daNhanFile(dongSel),
              moTa: daNhanFile(dongSel) ? [dongSel.nhan_file.nguoi, fmtDateTime(dongSel.nhan_file.tg)].filter(Boolean).join(' · ') : '',
              coQuyen: canNhanFile, dangLuu: nfSaving,
            } : null}
            onNhanFile={(nhan) => dongSel && datNhanFile([dongSel], nhan)}
            choKyTen={dongSel && coDotNhanFile(dongSel) ? {
              dang: coChoKyTen(dongSel),
              moTa: coChoKyTen(dongSel) ? moTaChoKyTen(dongSel.cho_ky_ten).replace(/^Chờ ký tên( — )?/, '') : '',
              coQuyen: canNhanFile, dangLuu: nfSaving,
            } : null}
            onChoKyTen={(dang) => dongSel && datChoKyTenDong([dongSel], dang)} />
        );
      })()}

      <BatThuongModal open={btOpen} onClose={() => setBtOpen(false)} rows={rows} onToast={show} onChanged={taiBatThuong} />
      <NhanFileMenu menu={nfMenu} dangLuu={nfSaving} onClose={dongMenuNhanFile}
        onPick={(nhan) => nfMenu && datNhanFile(nfMenu.dong, nhan)}
        onChoKyTen={(dang) => nfMenu && datChoKyTenDong(nfMenu.dong, dang)} />
      <NhanFileModal open={nfOpen} onClose={() => setNfOpen(false)} rows={rows} coQuyen={canNhanFile} dangLuu={nfSaving}
        onHuy={(r) => datNhanFile([r], false)} />

      <Modal
        open={!!bulk}
        onClose={() => setBulk(null)}
        title={`Xác nhận hàng loạt — ${bulkRows.length} dòng`}
        size="sm"
        footer={
          <>
            <Button chiXemOk variant="ghost" onClick={() => setBulk(null)}>Hủy</Button>
            <Button onClick={doBulk} loading={bulkSaving} disabled={!bulk?.ma || !bulkRows.length}>
              Xác nhận
            </Button>
          </>
        }
      >
        <Field label="Mục cần xác nhận" required>
          <Select value={bulk?.ma || ''} onChange={(e) => setBulk({ ma: e.target.value })}>
            {permItems.map((it) => <option key={it.ma} value={it.ma}>{it.label} ({chonXem.filter((r) => conMuc(r, it.ma)).length})</option>)}
          </Select>
        </Field>
        <p className="text-xs text-ink-soft">
          {bulkRows.length ? <>Áp cho {bulkRows.length} dòng <b>chưa xác nhận</b> {labelOf(bulk?.ma)}.</> : <>Không còn dòng nào cần xác nhận {labelOf(bulk?.ma)}.</>}
          {chonXem.length > bulkRows.length && ` Bỏ qua ${chonXem.length - bulkRows.length} dòng đã xác nhận hoặc không cần mục này.`}
        </p>
        {/* Liệt kê đúng các dòng sẽ xác nhận — người bấm nhìn thấy trước khi xác nhận (21/12/2026). */}
        <div className="mt-2 max-h-48 overflow-auto rounded-control border border-line bg-surface-muted/40 px-2 py-1 text-xs">
          {bulkRows.map((r) => (
            <div key={r._key} className="flex justify-between gap-2 border-b border-line/50 py-0.5 last:border-0">
              <span className="font-medium text-ink">{r.ma_phan}</span>
              <span className="truncate text-ink-soft">{[r.ten_khach_hang, r.nha_gia_cong].filter(Boolean).join(' · ')}</span>
            </div>
          ))}
        </div>
      </Modal>

      <ScanCollectModal
        open={scanOpen}
        onClose={() => { setScanOpen(false); load(); }}
        title="Quét / tích phần in — READY"
        rows={scanRows}
        immediate
        usbBarcode
        // Gần TRỌN màn hình (26/11/2026, người dùng: "modal quét tích mã ở Ready QA với Kỹ thuật cho rộng ra gần bằng toàn
        //   màn hình") — phiên quét dạng BẢNG nhiều cột.
        size="full"
        gon
        // Neo cách mép trên thay vì canh giữa: danh sách "Đã xác nhận phiên này" dài dần ra
        // theo số mã quét, canh giữa thì mỗi lần quét cả hộp lại nhích lên.
        canhTren={24}
        // CHỜ KÝ TÊN trong phiên quét (26/11/2026): ô tích từng dòng + nút "Chờ ký tên" cạnh tiêu đề + chuột phải (menu vẽ
        //   BÊN TRONG modal qua `sessionPhu`). Áp cho MỌI đợt đang chờ của phần in (dòng hiện tại — `dongCuaMucQuet`).
        sessionChon={canNhanFile}
        sessionNut={canNhanFile ? ({ chon, boChon }) => {
          const dong = dongCuaMucQuet(chon);
          const soCho = dong.filter(coChoKyTen).length;
          return (
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" className="!px-2.5 !py-1 !text-xs" disabled={!dong.length} loading={nfSaving}
                onClick={async () => { await datChoKyTenDong(dong, true); boChon(); }}>
                <span className="mr-1.5 inline-block h-3 w-3 rounded-[2px] ring-2 ring-red-500" aria-hidden="true" />
                Chờ ký tên{chon.length ? ` (${chon.length})` : ''}
              </Button>
              {soCho > 0 && (
                <Button variant="ghost" className="!px-2.5 !py-1 !text-xs text-danger" loading={nfSaving}
                  onClick={async () => { await datChoKyTenDong(dong, false); boChon(); }}>
                  Bỏ chờ ký tên ({soCho})
                </Button>
              )}
              {!chon.length && <span className="text-[11px] normal-case text-ink-soft">tích dòng hoặc chuột phải để đánh dấu</span>}
            </div>
          );
        } : undefined}
        onSessionContextMenu={canNhanFile ? (entries, e) => {
          e.preventDefault();
          const dong = dongCuaMucQuet(entries);
          if (!dong.length) { show('Phần in này không còn đợt vải đang chờ — không đánh dấu được', 'error'); return; }
          setMenuQuet({ x: e.clientX, y: e.clientY, dong });
        } : undefined}
        sessionPhu={(
          <NhanFileMenu menu={menuQuet} dangLuu={nfSaving} onClose={dongMenuQuet}
            onPick={(nhan) => menuQuet && datNhanFile(menuQuet.dong, nhan)}
            onChoKyTen={(dang) => menuQuet && datChoKyTenDong(menuQuet.dong, dang)} />
        )}
        getId={(r) => r.id}
        getCodes={(r) => [r.ma_phan]}
        getBarcodes={(r) => String(r.barcode || '').split(',').map((s) => s.trim()).filter(Boolean)}
        matchMultiple={false}
        // TẮT HẲN gom set ở màn này: quét mã nào thì xác nhận ĐÚNG phần in đó, không kéo theo các phần
        // cùng set. Lý do: READY quét là XÁC NHẬN NGAY, mà Khuôn/Film/Mực xác nhận độc lập theo từng
        // phần in ⇒ kéo cả set = xác nhận hộ những phần in người ta chưa hề quét.
        khongGomSet
        onNotFound={giaiThichQuetTruot}
        primaryLabel={(r) => r.ma_phan || r.barcode || '—'}
        secondaryLabel={(r) => [r.ten_khach_hang, r.ma_hang, r.mau_vai].filter(Boolean).join(' · ')}
        disabledScan={scanSel.size === 0}
        renderHeader={(
          <div className="rounded-control border border-line bg-surface-muted px-3 py-2 md:flex md:h-full md:items-center md:gap-3 md:py-1">
            <div className="mb-1.5 text-xs md:mb-0 md:shrink-0 font-semibold uppercase tracking-wide text-ink-soft">Mục xác nhận khi quét</div>
            {permItems.length === 0 ? (
              <div className="text-xs text-danger">Bạn không có quyền xác nhận mục nào.</div>
            ) : permItems.length === 1 ? (
              <Badge tone="info">{permItems[0].label}</Badge>
            ) : (
              <div className="flex flex-wrap gap-3">
                {permItems.map((it) => (
                  <label key={it.ma} className="flex cursor-pointer items-center gap-1.5 text-sm text-ink md:text-xs">
                    <input type="checkbox" checked={scanSel.has(it.ma)} onChange={() => toggleScanItem(it.ma)} />
                    {it.label}
                  </label>
                ))}
              </div>
            )}
          </div>
        )}
        actionLabel={(r) => {
          const st = scanItemsRef.current[r.id] || [];
          const cuoi = st[st.length - 1];
          return `${r.ma_phan || r.barcode}${cuoi && cuoi.loai ? ` [${cuoi.loai}]` : ''} — ${[...scanSel].map(labelOf).join(' + ')}`;
        }}
        // Phiên quét hiện dạng BẢNG. Cố ý BỎ cột "Code phần" để nhường chỗ cho Khách hàng → Kích phim.
        // ⚠ `row` là ẢNH CHỤP lúc quét (không tự làm mới) — nên ô Phương án in tự giữ state riêng.
        sessionColumns={[
          { key: 'ten_khach_hang', header: 'Khách hàng', className: 'font-medium', render: (r) => r.ten_khach_hang || '—' },
          { key: 'ma_don_hang', header: 'Đơn hàng', render: (r) => r.ma_don_hang || '—' },
          { key: 'ma_hang', header: 'Mã hàng', render: (r) => r.ma_hang || '—' },
          { key: 'mau_vai', header: 'Màu vải', render: (r) => r.mau_vai || '—' },
          { key: 'kich_vai', header: 'Kích vải', render: (r) => r.kich_vai || '—' },
          { key: 'kich_phim', header: 'Kích phim', render: (r) => r.kich_phim || '—' },
          { key: 'so_luong', header: 'Số lượng', headerClassName: '!text-right', className: 'text-right tabular-nums',
            render: (r) => <SlQuet r={r} dot={dotCuaLuotQuet(r)} /> },
          { key: 'han_giao', header: 'Hạn giao', render: (r) => <HanQuet r={r} dot={dotCuaLuotQuet(r)} /> },
          { key: 'phuong_an_in', header: 'Phương án in', render: (r) => (
            <PhuongAnInCell value={r.phuong_an_in} hsktId={r.hskt_id} barcode={r.barcode_hskt}
              disabled={!canDoiPain} show={show} onChanged={refresh} />
          ) },
          { key: 'da_xac_nhan', header: 'Đã xác nhận', render: (r) => (
            <span className="text-ink-soft">{(scanItemsRef.current[r.id] || [])
              .map((x) => `${x.items.map(labelOf).join(' + ')}${x.loai ? ` (${x.loai})` : ''}`).join(' · ') || '—'}</span>
          ) },
          // Trạng thái chờ ký tên HIỆN TẠI (đọc lại từ `rows`, không phải ảnh chụp lúc quét).
          { key: 'cho_ky_ten', header: 'Ký tên', render: (r) => {
            const d = scanDs.find((x) => x.id === r.id && coChoKyTen(x));
            return d ? <ChoKyTenBadge row={d} /> : <span className="text-ink-soft">—</span>;
          } },
        ]}
        onScanAction={async (r) => {
          const items = [...scanSel];
          if (items.length === 0) throw new Error('Chọn mục cần xác nhận');
          // Chỉ hỏi lý do nghẽn cho dòng CÒN mục chưa xác nhận — quét lại phần in đã xong thì BE báo "đã xác nhận đủ".
          if (!(await hoiLyDoNghen(rows.filter((x) => x.id === r.id && items.some((ma) => conMuc(x, ma)))))) throw new Error('Chưa nhập lý do nghẽn — chưa xác nhận');
          const st = scanItemsRef.current[r.id] || (scanItemsRef.current[r.id] = []);
          // ⚠⚠⚠ QUÉT 1 LẦN = XÁC NHẬN **MỌI ĐỢT VẢI ĐANG CHỜ** của phần in đó (người dùng chốt
          //   16/09/2026). Máy quét chỉ đọc được code phần / mã vạch phần in — KHÔNG nói được là đợt
          //   nào ⇒ hệ thống không có cách nào đoán, nên xác nhận hết.
          //   (Bản cũ thử LẦN LƯỢT từng đợt và dừng ở đợt đầu chưa xong ⇒ phải quét 2 lần cho 2 đợt,
          //    người đứng máy không biết mình còn thiếu lần nào.)
          // ⚠ Backend nhận TẬP CON bất kỳ của các đợt đang chờ (`chonNhom`) nên gửi hết id trong MỘT
          //   lời gọi — 1 transaction, không có cảnh nửa đợt xác nhận được nửa đợt lỗi.
          const gdQ = undefined; // READY dùng chung 1 bộ — BE bỏ qua `giaiDoan`
          const nhom = scanDs.filter((x) => x.id === r.id
            && Array.isArray(x.dot_vai_ids) && x.dot_vai_ids.length > 0);
          if (!nhom.length) {
            await confirmReadyItemsBatch(r.id, items.map((ma) => ({ ma })), undefined, gdQ);
            st.push({ items, dotVaiIds: null, loai: null, gd: gdQ });
            return;
          }
          const tatCaIds = [...new Set(nhom.flatMap((g) => g.dot_vai_ids))];
          const dot = nhom.map((g) => ({ sl: slDongReady(g), han: g.han_giao_hang }));
          const nhan = nhom.length > 1
            ? `${nhom.length} đợt` : (nhom[0].loai_dot_vai || null);
          await confirmReadyItemsBatch(r.id, items.map((ma) => ({ ma })), tatCaIds, gdQ);
          st.push({ items, dotVaiIds: tatCaIds, loai: nhan, gd: gdQ, dot });
        }}
        onUndo={async (r) => {
          const st = scanItemsRef.current[r.id] || [];
          const cuoi = st.pop() || { items: [...scanSel], dotVaiIds: null };
          for (const ma of cuoi.items) {
            try { await uncheckReadyItem(r.id, ma, cuoi.dotVaiIds, cuoi.gd); } catch { /* đã bỏ hoặc chưa có */ }
          }
        }}
      />

      <HistoryPanel
        open={histOpen}
        onClose={() => setHistOpen(false)}
        title="Lịch sử xác nhận kỹ thuật"
        fetcher={(date, q) => readyHistory(date, 'tech', q)}
      />
      <DonePanel open={doneOpen} onClose={() => setDoneOpen(false)}
        title="Phần in đã hoàn tất kỹ thuật (3 mục)" maHeader="Phần in"
        khoangNgay fetcher={(date, _q, den) => readyDone(date, 'tech', den)} showPhuongAnIn showGioLenMes />

      <TraVeListModal open={traVeOpen} onClose={() => setTraVeOpen(false)}
        tenMan="Chuẩn bị kỹ thuật — READY" loais={TRA_VE_THEO_MAN.KT_READY} tenFile="tra-ve-ready" />
      <NghenListModal open={nghenOpen} onClose={() => setNghenOpen(false)}
        tenMan="Chuẩn bị kỹ thuật — READY" rows={rows} trangThai={(r) => evalSla(r.tg_vao, r.sla_phut, r.canh_bao_truoc_phut, now).status} tenFile="nghen-ready"
        maTrang="KT_READY" khoa={KHOA_NGHEN} />
      {lyDoNghenModal}
      <NghenListModal loai="SAP_NGHEN" open={canhBaoOpen} onClose={() => setCanhBaoOpen(false)}
        tenMan="Chuẩn bị kỹ thuật — READY" rows={rows} trangThai={(r) => evalSla(r.tg_vao, r.sla_phut, r.canh_bao_truoc_phut, now).status} tenFile="canh-bao-ready" />
      <Toast toast={toast} />
    </div>
  );
}
