import { useEffect, useState, useCallback, useMemo } from 'react';
import NghenListModal, { NghenButton } from '../../../components/common/NghenListModal';
import TraVeGnModal, { ungVienGn } from '../../../components/common/TraVeGnModal';
import TraVeListModal, { TraVeListButton, TRA_VE_THEO_MAN } from '../../../components/common/TraVeListModal';
import useSiSoLoc from '../../../hooks/useSiSoLoc';
import Toolbar from '../../../components/common/Toolbar';
import MenuNut from '../../../components/common/MenuNut';
import DataTable from '../../../components/common/DataTable';
import FieldFilters, { FilterToggle, filterRows } from '../../../components/common/FieldFilters';
import Badge from '../../../components/common/Badge';
import Icon from '../../../components/common/Icon';
import Button from '../../../components/common/Button';
import SidePanel from '../../../components/common/SidePanel';
import OwnerHint from '../../../components/common/OwnerHint';
import TraVeBadge from '../../../components/common/TraVeBadge';
import Toast from '../../../components/common/Toast';
import useToast from '../../../hooks/useToast';
import usePermissions from '../../../hooks/usePermissions';
import useNow from '../../../hooks/useNow';
import useSocketReload from '../../../hooks/useSocketReload';
// READY theo công đoạn (14/11/2026): QC xác nhận riêng dòng công đoạn Ép/Logo (bộ QC_XAC_NHAN_EP).
import taiReadyCongDoan, { laDongEp, gdCuaDong } from '../../technical-ready/utils/taiReadyCongDoan';
import { evalSla, slaRowClass } from '../../../utils/sla';
import useLyDoNghen from '../../../hooks/useLyDoNghen';
import { trangThaiSla } from '../../../utils/nghen';
import HistoryPanel from '../../../components/common/HistoryPanel';
import DonePanel from '../../../components/common/DonePanel';
import { Field, Textarea } from '../../../components/common/controls';
import { listReadyQcCandidates, getReadyDetail, confirmReadyQC, confirmReadyQcBatch, readyHistory, readyDone, returnReadyToTech, traCuuMaQuet } from '../../../services/readyService';
import LoaiDotVaiBadge from '../../planning/components/LoaiDotVaiBadge';
import HanGiaoCell from '../../../components/common/HanGiaoCell';
import ScanCollectModal from '../../../components/common/ScanCollectModal';
import PhuongAnInCell from '../../../components/common/PhuongAnInCell';
import exportReadyQcExcel from '../utils/exportReadyQcExcel';
import slDongReady from '../../technical-ready/utils/slDongReady';
import { khuonRequired, filmHien, mucRequired, hsktRequired } from '../../technical-ready/constants';
import { PhimCuMoiBadge } from '../../technical-ready/components/PhimCuMoi';
import CodePhanCongDoan from '../../../components/common/CodePhanCongDoan';
import useChiXem from '../../../hooks/useChiXem';
import { datChoKyTen } from '../../../services/readyService';
import { NhanFileMenu } from '../../technical-ready/components/NhanFileBh';
import { SttChoKyTen, ChoKyTenBadge, coChoKyTen, moTaChoKyTen } from '../../technical-ready/components/ChoKyTen';

// Thứ tự hiển thị: FILM → KHUÔN → MỰC (HSKT đã bỏ khỏi checklist READY).
// Khóa lý do nghẽn (mig 106): mỗi dòng = 1 đợt vải của phần in (`r.id` = phan_in_id).
const KHOA_NGHEN = (r) => ({ phan_in_id: r.id, dot_vai_ve_id: (r.dot_vai_ids || []).length === 1 ? r.dot_vai_ids[0] : null, ma: r.ma_phan });

const TECH_ITEMS = [
  { ma: 'FILM', label: 'Film' },
  { ma: 'KHUON', label: 'Khuôn' },
  { ma: 'MUC', label: 'Mực' },
  { ma: 'HSKT', label: 'HSKT' }, // mig 134 — chỉ công đoạn Ép/Logo cần (`state.hskt_required`)
];

const fmt = (t) => (t ? new Date(t).toLocaleString('vi-VN') : '');
// Ngày vải về của đợt (dòng phụ cột "Loại đợt vải") — chỉ ngày, không giờ.
const fmtNgay = (d) => (d ? new Date(d).toLocaleDateString('vi-VN') : '');

const FILTER_FIELDS = [
  { key: 'codePhan', label: 'Code phần', col: 'ma_phan' }, { key: 'khach', label: 'Khách hàng', col: 'ten_khach_hang' },
  { key: 'don', label: 'Đơn hàng', col: 'ma_don_hang' }, { key: 'maHang', label: 'Mã hàng', col: 'ma_hang' },
  { key: 'mauVai', label: 'Màu vải', col: 'mau_vai' }, { key: 'kichVai', label: 'Kích vải', col: 'kich_vai' },
  { key: 'kichPhim', label: 'Kích phim', col: 'kich_phim' },
  { key: 'ngc', label: 'Nhà gia công', col: 'nha_gia_cong' },
];

// Mức MODULE (không lồng trong component) để dùng trong useMemo/useCallback khỏi vướng deps.
const isReady = (r) => r.tech_done === true;

export default function ReadyQcPage() {
  const { can } = usePermissions();
  const { toast, show } = useToast();
  const canQC = can('READY_QC');
  // Đổi phương án in ngay tại cột — khớp đúng rbac của `PATCH /hskt/:id/phuong-an-in`
  // (`READY_KHUON | READY_FILM | READY_MUC | READY_QC`). Vai trò QA chỉ có `READY_QC` nên
  // KHÔNG được rút gọn thành `permItems.length > 0` như bên màn READY của Kỹ thuật.
  const canDoiPain = canQC || can('READY_KHUON') || can('READY_FILM') || can('READY_MUC');
  const now = useNow(1000);

  const [rows, setRows] = useState([]);
  const [nghenOpen, setNghenOpen] = useState(false); // modal "Danh sách nghẽn"
  const [traVeOpen, setTraVeOpen] = useState(false); // modal "Danh sách trả về" (25/09/2026)
  const [gnOpen, setGnOpen] = useState(false); // modal "Trả về Giao nhận" (25/09/2026)
  const [, setMeta] = useState({ total: 0 }); // total server — badge nay đếm hàng đợi QC ở `choQc`
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  // ⚠ ĐÃ BỎ state `page` + thanh `Pagination` phân trang SERVER: trang tải-hết rồi để `DataTable` tự
  //   phân trang 20/trang ở CLIENT. Giữ cả hai là 2 thanh phân trang chồng nhau trên cùng một bảng.

  const [editing, setEditing] = useState(null); // phần in row
  const [detail, setDetail] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [saving, setSaving] = useState(false);
  const [selected, setSelected] = useState(() => new Set()); // id phần in đã tích
  const [batching, setBatching] = useState(false);
  const [histOpen, setHistOpen] = useState(false);
  const [doneOpen, setDoneOpen] = useState(false);
  // Trả về kỹ thuật (chọn checklist rớt + lý do)
  const [returnMode, setReturnMode] = useState(false);
  const [returnChecklists, setReturnChecklists] = useState(() => new Set());
  const [returnReason, setReturnReason] = useState('');
  const [filters, setFilters] = useState({});

  // Dải "Theo dõi" (sĩ số) bám ĐÚNG ô tìm + panel lọc của màn này — xem hooks/useSiSoLoc.js.
  useSiSoLoc({ timKiem: search, ...filters });
  const [showFilters, setShowFilters] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);
  const { hoiLyDoNghen, lyDoNghenModal } = useLyDoNghen({ maTrang: 'CL_QC_READY', trangThai: trangThaiSla, khoa: KHOA_NGHEN });
  const activeCount = Object.values(filters).filter(Boolean).length;
  const filtered = useMemo(() => filterRows(rows, filters, FILTER_FIELDS), [rows, filters]);

  // GOM SET hiển thị GIỐNG MÀN RELEASE 1: các phần in cùng set xếp LIỀN NHAU thành một khối
  // (ô set bên trái + viền trái xanh). (1 dòng ở đây = 1 PHẦN IN, còn Release 1 = 1 đợt vải —
  // nên gom theo `gom_set_list` của phần in.)
  // ⚠ GOM TẠI CHỖ, KHÔNG đẩy set lên đầu bảng: đẩy lên đầu thì trang 1 toàn phần in chưa đủ mục
  // (không có checkbox chọn) ⇒ trông như "mất cột checkbox". Giữ nguyên thứ tự cũ, chỉ kéo các
  // thành viên còn lại của set lên ngay sau thành viên ĐẦU TIÊN xuất hiện.
  // Hàng đợi QC thật: đợt KT đã xong (xem badge ở Toolbar).
  // ⚠ Đợt đang CHỜ KÝ TÊN (26/11/2026) chưa phải việc của QC (SLA chưa đếm) ⇒ không đếm vào "chờ QC", đếm riêng.
  const choQc = useMemo(() => {
    const xong = rows.filter((r) => r.tech_done === true && !coChoKyTen(r));
    const ky = rows.filter((r) => r.tech_done === true && coChoKyTen(r));
    return { dot: xong.length, pin: new Set(xong.map((r) => r.id)).size, kyTen: ky.length };
  }, [rows]);
  const viewRows = useMemo(() => {
    const bySet = new Map();
    filtered.forEach((r) => {
      const k = (r.gom_set_list || '').trim();
      if (!k) return;
      if (!bySet.has(k)) bySet.set(k, []);
      bySet.get(k).push(r);
    });
    const done = new Set();
    const out = [];
    filtered.forEach((r) => {
      const k = (r.gom_set_list || '').trim();
      if (!k) { out.push(r); return; }
      if (done.has(k)) return;      // đã đổ cả nhóm ở vị trí thành viên đầu tiên
      done.add(k);
      const list = bySet.get(k);
      // ⚠ Đếm theo PHẦN IN (khử trùng `id`) — bảng nay tách dòng theo đợt vải nên đếm dòng là gấp đôi.
      const chuaDu = new Set(list.filter((x) => x.tech_done !== true).map((x) => x.id)).size;
      list.forEach((m, i) => out.push({
        ...m, _set: k, _setFirst: i === 0, _setSize: list.length, _setChuaQc: chuaDu,
      }));
    });
    return out;
  }, [filtered]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      // Tải-hết để lọc client trọn vẹn; DataTable tự phân trang 20/trang.
      // ⚠⚠ `limit: 500` cũ bị `getPaging` cắt còn 200 mà KHÔNG báo gì. Màn này mới 166 dòng nên chưa
      //   lộ, nhưng vượt 200 là QC quét mã không ra hàng và bộ lọc chỉ soi 200 dòng đầu — đúng sự cố
      //   Test Run - QA 19/08/2026 (658 lệnh, màn chỉ thấy 200).
      const { items, total, thieu } = await taiReadyCongDoan(listReadyQcCandidates, search);
      setRows(items);
      setMeta({ total });
      if (thieu) show(`Chỉ tải được ${items.length}/${total} phần in — hãy thu hẹp bằng ô tìm kiếm`, 'error');
      setSelected(new Set());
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

  // ⚠ TẢI LẠI NGẦM khi kỹ thuật xác nhận Khuôn/Film/Mực ở MÁY KHÁC — trước đây màn này không nghe
  // socket nên giữ mãi dữ liệu lúc mở trang: KT vừa xác nhận xong mà QC quét mã vẫn báo
  // "chưa đủ mục kỹ thuật" (lỗi đã gặp thật 04/08/2026 với SD-2607-001-A25-F04-C01 — 3 mục đủ lúc
  // 16:24, quét lúc 16:27 vẫn báo thiếu). KHÔNG dùng `load` vì nó xóa các dòng đang tick.
  const refresh = useCallback(async () => {
    try {
      const { items, total } = await taiReadyCongDoan(listReadyQcCandidates, search);
      setRows(items);
      setMeta({ total });
      // ⚠ Lượt tải NGẦM: cờ `thieu` CỐ Ý không báo — người dùng không hề bấm gì, bắn toast đỏ ở đây
      //   là quấy rầy giữa lúc họ đang tick chọn. Lượt `load()` có bấm/đổi tìm kiếm đã báo rồi.
    } catch (e) { /* nền: lỗi mạng thì giữ dữ liệu cũ, không quấy người dùng */ }
  }, [search]);
  useSocketReload(['ready:confirmed'], refresh);

  // Quét mã mà không khớp dòng nào → tra tiếp toàn hệ thống để nói RÕ vì sao (thường là phần in đã
  // được QC xác nhận xong nên rời danh sách — trước đây chỉ hiện "Không thấy", người quét tưởng hỏng).
  const giaiThichQuetTruot = useCallback(async (code) => {
    try {
      const res = await traCuuMaQuet(code);
      return res.data?.mo_ta || null;
    } catch (e) { return null; }
  }, []);

  const open = async (row, asReturn = false) => {
    setEditing(row);
    setDetail(null);
    setLoadingDetail(true);
    setReturnMode(asReturn);
    setReturnChecklists(new Set());
    setReturnReason('');
    try {
      // Panel mở từ 1 DÒNG ĐỢT VẢI ⇒ hiện trạng thái Khuôn/Film/Mực CỦA ĐỢT ĐÓ (không phải dòng tổng),
      // nếu không panel nói "đã xác nhận" trong khi dòng trên bảng đang báo chưa.
      const res = await getReadyDetail(row.id, row.dot_vai_ids, gdCuaDong(row));
      setDetail(res.data);
    } catch (e) {
      show(e.message || 'Lỗi tải chi tiết', 'error');
    } finally {
      setLoadingDetail(false);
    }
  };

  const toggleReturnItem = (ma) => setReturnChecklists((s) => {
    const next = new Set(s);
    if (next.has(ma)) next.delete(ma); else next.add(ma);
    return next;
  });

  const doReturn = async () => {
    if (returnChecklists.size === 0) { show('Chọn ít nhất 1 mục không đạt', 'error'); return; }
    if (!returnReason.trim()) { show('Nhập lý do trả về', 'error'); return; }
    setSaving(true);
    try {
      await returnReadyToTech(editing.id, { checklists: [...returnChecklists], lyDo: returnReason.trim(), giaiDoan: gdCuaDong(editing) });
      show(`Đã trả ${editing.ma_phan} về kỹ thuật`);
      setEditing(null);
      load();
    } catch (e) {
      show(e.message || 'Trả về thất bại', 'error');
    } finally {
      setSaving(false);
    }
  };

  const doConfirm = async () => {
    if (!(await hoiLyDoNghen([editing]))) return; // quá SLA ⇒ nhập lý do nghẽn (mig 106)
    setSaving(true);
    try {
      await confirmReadyQC(editing.id, editing.dot_vai_ids, gdCuaDong(editing));
      show(`QC xác nhận ${editing.ma_phan}${editing.tach_theo_loai ? ` · đợt ${editing.thu_tu_dot}` : ''} — READY hoàn thành 🎉`);
      setEditing(null);
      load();
    } catch (e) {
      show(e.message || 'Xác nhận thất bại', 'error');
    } finally {
      setSaving(false);
    }
  };

  const byMa = (detail?.checkpoints || []).reduce((acc, c) => ({ ...acc, [c.ma_checkpoint]: c }), {});
  // ⚠⚠⚠ QC XÁC NHẬN THEO ĐỢT VẢI (21/09/2026 — người dùng chốt): `tech_done` của mỗi dòng nay là của
  //   CHÍNH ĐỢT đó; màn chỉ còn hiện đợt KỸ THUẬT ĐÃ XONG (hàng đợi của QC). Đợt khác chưa xong
  //   KHÔNG còn chặn nút xác nhận của đợt này.
  const techDone = detail?.state?.tech_done === true && editing?.tech_done === true;

  // Khóa chọn = `_key` của DÒNG (mỗi dòng = 1 đợt vải) — xác nhận theo đợt nên 2 dòng cùng phần in
  // phải chọn được riêng.

  const toggleOne = (id) => setSelected((s) => {
    const next = new Set(s);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  // ⚠ "Chọn tất cả" chỉ tích dòng ĐANG XEM (sau ô tìm / bộ lọc — 21/12/2026, cùng lỗi màn READY: tích cả dòng đang bị lọc ẩn).
  //   Dòng tích bằng modal Quét / tích vẫn giữ (người quét đã chọn đúng mã đó).
  const viewKeys = useMemo(() => viewRows.filter(isReady).map((r) => r._key), [viewRows]);
  const allChecked = viewKeys.length > 0 && viewKeys.every((k) => selected.has(k));
  const toggleAll = () => setSelected((s) => {
    const next = new Set(s);
    viewKeys.forEach((k) => (allChecked ? next.delete(k) : next.add(k)));
    return next;
  });

  // 1 dòng / PHẦN IN cho modal quét (máy quét chỉ đọc code phần, không biết đợt nào) — quét 1 lần
  // chọn MỌI đợt đủ mục của phần in đó (cùng luật với màn READY Kỹ thuật).
  const scanRows = useMemo(
    () => rows.filter((r, i) => rows.findIndex((x) => x.id === r.id) === i), [rows]);
  const keysCuaPin = useCallback((id) => rows.filter((x) => x.id === id && isReady(x)).map((x) => x._key), [rows]);
  const scanSelected = (r) => keysCuaPin(r.id).some((k) => selected.has(k));
  const scanToggle = (r) => setSelected((s) => {
    const next = new Set(s);
    const ks = keysCuaPin(r.id);
    const dangChon = ks.some((k) => next.has(k));
    ks.forEach((k) => (dangChon ? next.delete(k) : next.add(k)));
    return next;
  });

  // CHỜ KÝ TÊN (26/11/2026 — `technical-ready/components/ChoKyTen.js`): QC cũng đánh dấu được (KT quên đánh dấu mà đã xác
  //   nhận xong ⇒ đợt đã sang hàng đợi QC). Chuột phải dòng ⇒ menu; dòng nằm trong các dòng đang tích (≥2) ⇒ áp cho mọi dòng
  //   đang tích. Đợt KT xong mà đang chờ ký tên ⇒ SLA QC chưa đếm (BE). Quyền = QC READY.
  const chiXem = useChiXem();
  const canKyTen = canQC && !chiXem;
  const [ckMenu, setCkMenu] = useState(null); // { x, y, dong: [row] }
  const [ckSaving, setCkSaving] = useState(false);
  const dongCkMenu = useCallback(() => setCkMenu(null), []);
  const coDot = (r) => Array.isArray(r && r.dot_vai_ids) && r.dot_vai_ids.length > 0;
  const moMenuKyTen = (r, e) => {
    if (!canKyTen) return;
    e.preventDefault();
    const chon = selected.size > 1 && selected.has(r._key) ? rows.filter((x) => selected.has(x._key)) : [r];
    const dong = chon.filter(coDot);
    if (!dong.length) { show('Dòng này không gắn đợt vải đang chờ — không đánh dấu chờ ký tên được', 'error'); return; }
    setCkMenu({ x: e.clientX, y: e.clientY, dong });
  };
  const datKyTen = async (dong, dang) => {
    const ap = dong.filter((r) => coDot(r) && (dang ? !(r.cho_ky_ten && r.cho_ky_ten.dang) : coChoKyTen(r)));
    const ids = [...new Set(ap.flatMap((r) => r.dot_vai_ids))];
    if (!ids.length) { setCkMenu(null); return; }
    setCkSaving(true);
    try {
      const res = await datChoKyTen(ids, dang, 'QC');
      show(`${res.message || (dang ? 'Đã đánh dấu chờ ký tên' : 'Đã bỏ chờ ký tên')}${ap.length > 1 ? ` (${ap.length} dòng)` : ''}`);
      setCkMenu(null);
      await refresh();
    } catch (e) {
      show(e.message || 'Không lưu được', 'error');
    } finally { setCkSaving(false); }
  };

  const [exporting, setExporting] = useState(false);
  const doExport = async () => {
    if (filtered.length === 0) { show('Không có dòng nào để xuất', 'error'); return; }
    setExporting(true);
    try { await exportReadyQcExcel(filtered); }
    catch (e) { show(e.message || 'Xuất Excel thất bại', 'error'); }
    finally { setExporting(false); }
  };

  const doBatch = async () => {
    if (!(await hoiLyDoNghen(rows.filter((r) => selected.has(r._key))))) return;
    setBatching(true);
    try {
      const items = rows.filter((r) => selected.has(r._key))
        .map((r) => ({ id: r.id, dot_vai_ids: r.dot_vai_ids || [], ...(laDongEp(r) ? { giai_doan: r.giai_doan } : {}) }));
      const res = await confirmReadyQcBatch(items);
      const { okCount, failedCount } = res.data;
      show(failedCount ? `QC xác nhận ${okCount} phần in, ${failedCount} lỗi` : `Đã QC xác nhận ${okCount} phần in 🎉`,
        failedCount ? 'error' : 'success');
      load();
    } catch (e) {
      show(e.message || 'Xác nhận thất bại', 'error');
    } finally {
      setBatching(false);
    }
  };

  const columns = [
    { key: 'sel', className: 'w-10', selection: true,
      header: canQC ? (
        <input type="checkbox" checked={allChecked} onChange={toggleAll} aria-label="Chọn tất cả (đủ kỹ thuật)" />
      ) : '',
      // Phần in CHƯA đủ mục kỹ thuật vẫn hiện ô checkbox nhưng KHÓA (trước đây để trống hẳn nên
      // nhìn như bảng bị mất cột chọn) — kèm tooltip nói rõ vì sao chưa chọn được.
      render: (r) => canQC && (
        <input type="checkbox" checked={selected.has(r._key)} disabled={!isReady(r)}
          onClick={(e) => e.stopPropagation()}
          onChange={() => toggleOne(r._key)}
          className="disabled:cursor-not-allowed disabled:opacity-40"
          title={isReady(r) ? 'Chọn phần in' : 'Chưa đủ mục kỹ thuật — QC chưa xác nhận được'}
          aria-label="Chọn phần in" />
      ) },
    // Ô GOM SET (giống Release 1): dòng đầu của set hiện mã set + số phần in in chung; dòng sau nối tiếp.
    { key: 'gom_set', header: 'Gom set', className: 'w-32', render: (r) => {
      if (!r._set) return <span className="text-ink-soft">—</span>;
      if (!r._setFirst) return <span className="block h-full border-l-2 border-primary/40 pl-2 text-[10px] text-primary/70">↳ cùng set</span>;
      return (
        <div className="flex flex-col items-start gap-1"
          title="Gom set: các phần in KHÁC NHAU (cùng màu) in chung 1 lần. Kế hoạch chỉ release được khi CẢ SET đã Ready.">
          <span className="flex items-center gap-1 text-xs font-bold text-primary">
            <Icon name="package" size={13} /> {r._set}
          </span>
          <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">
            {r._setSize} phần in · in chung
          </span>
          {r._setChuaQc > 0 && (
            <span className="text-[10px] font-medium text-amber-600">{r._setChuaQc} chưa đủ mục</span>
          )}
        </div>
      );
    } },
    { key: 'ma_phan', header: 'Code phần', className: 'font-medium text-ink', render: (r) => (
      <div>
        <CodePhanCongDoan ma={r.ma_phan} luong={r.luong_sx} gd={r.giai_doan} pa={r.phuong_an_in} hienLogo
          caCongDoan caHaiDot={r.ca_hai_cong_doan} paEp={r.pa_cd_ep} epTruoc={r.ep_truoc} />
        {r.tra_ve_kh && <div className="mt-1"><TraVeBadge data={r.tra_ve_kh} label="Kế hoạch trả về" nguon="Kế hoạch (Release 1)" /></div>}
        {/* Test Run không đạt → QA trả về; modal hiện MỤC RỚT (Khuôn/Film/Mực) + lý do. */}
        {r.tra_ve_test && <div className="mt-1"><TraVeBadge data={r.tra_ve_test} label="Test Run trả về" nguon="Test Run (QA)" /></div>}
      </div>
    ) },
    { key: 'khach_don', header: 'Khách hàng · Đơn hàng', render: (r) => (
      <div className="leading-tight">
        <div className="font-medium text-ink">{r.ten_khach_hang || '—'}</div>
        <div className="text-xs text-ink-soft">{r.ma_don_hang || '—'}</div>
        {r.nha_gia_cong && <div className="text-xs text-ink-soft">NGC {r.nha_gia_cong}</div>}
      </div>
    ) },
    { key: 'ma_hang', header: 'Mã hàng' },
    { key: 'mau_kich', header: 'Màu · Kích (vải/phim)', render: (r) => (
      <div className="leading-tight">
        <div className="text-ink">{r.mau_vai || '—'}</div>
        {r.mau_in && <div className="text-xs text-ink-soft">Mực: {r.mau_in}</div>}
        <div className="text-xs text-ink-soft">{[r.kich_vai, r.kich_phim].filter(Boolean).join(' · ') || '—'}</div>
      </div>
    ) },
    // ⚠⚠ TÁCH DÒNG THEO TỪNG ĐỢT VẢI (16/09/2026) — giống màn READY của Kỹ thuật, để cột này chỉ hiện
    //   MỘT loại và QC nhìn ra ĐỢT NÀO kỹ thuật chưa làm xong. 2 đợt cùng loại cũng tách ⇒ phải hiện
    //   SL + ngày vải về, đó là thứ duy nhất phân biệt 2 dòng.
    { key: 'loai_dot_vai', header: 'Loại đợt vải', render: (r) => (
      <div>
        <LoaiDotVaiBadge value={r.loai_dot_vai} />
        {r.tach_theo_loai && (
          <div className="mt-0.5 text-[11px] text-violet-700" title={r.ma_dot_vai_list}>
            Đợt {r.thu_tu_dot}/{r.so_nhom_loai}
            {r.so_luong_dot ? ` · ${Number(r.so_luong_dot).toLocaleString('vi-VN')} pcs` : ''}
            {r.ngay_dot ? ` · ${fmtNgay(r.ngay_dot)}` : ''}
          </div>
        )}
      </div>
    ) },
    // Số lượng (28/10/2026, người dùng yêu cầu) — cùng luật màn READY Kỹ thuật (`slDongReady`).
    { key: 'so_luong_dot', header: 'Số lượng', className: 'text-right tabular-nums',
      render: (r) => (slDongReady(r) == null ? '—' : Number(slDongReady(r)).toLocaleString('vi-VN')) },
    // Phương án in (ERP `Pain` trên HSKT): 1 Bàn · 2 Máy · 3 Robot.
    // Đổi được ngay tại chỗ như màn READY của Kỹ thuật: ⟳ xoay Bàn → Robot → Máy, ✓ mới ghi
    // (kèm đổi số cuối mã vạch HSKT + đặt `pa_in_sua_tay` để job ERP không đè lại).
    { key: 'phuong_an_in', header: 'Phương án in', render: (r) => (
      <PhuongAnInCell value={r.phuong_an_in} hsktId={r.hskt_id} barcode={r.barcode_hskt}
        disabled={!canDoiPain} show={show} onChanged={refresh} />
    ) },
    { key: 'han_giao_hang', header: 'Hạn giao', render: (r) => <HanGiaoCell value={r.han_giao_hang} /> },
    // Film / Khuôn 2 nhãn riêng (16/12/2026 — Film xác nhận riêng, kèm nhãn phim cũ / mới). Hàng gia công (II/AD) ẩn cả 2;
    // Ép/Logo không có Film.
    { key: 'tech', header: 'Kỹ thuật', render: (r) => (
      <div className="flex flex-wrap items-center gap-1">
        {filmHien(r) && <Badge tone={r.film_done ? 'success' : 'default'}>Film</Badge>}
        {filmHien(r) && <PhimCuMoiBadge row={r} />}
        {khuonRequired(r) && <Badge tone={r.khuon_done ? 'success' : 'default'}>Khuôn</Badge>}
        {mucRequired(r) && <Badge tone={r.muc_done ? 'success' : 'default'}>Mực</Badge>}
        {hsktRequired(r) && <Badge tone={r.hskt_done ? 'success' : 'default'}>HSKT</Badge>}
        {r.kt_yc === 'KHONG' && !hsktRequired(r) && <Badge tone="info">Không qua KT</Badge>}
        <ChoKyTenBadge row={r} />
      </div>
    ) },
  ];

  return (
    <div>
      <Toolbar title="QC chuẩn bị kỹ thuật" subtitle="Đợt vải mà kỹ thuật đã xác nhận XONG — QC xác nhận THEO TỪNG ĐỢT (Film + Khuôn + Mực; hàng gia công II/AD chỉ cần Mực)."
        search={search} onSearch={setSearch}
        searchPlaceholder="Tìm code phần, mã TDTHĐH, mã hàng, màu/kích vải, kích phim...">
        {/* Làm tươi NGAY khi mở modal quét: phòng trường hợp tab để lâu / mất socket giữa chừng.
            ⚠ Danh sách quét lấy từ `rows`, mà `rows` bị ô tìm lọc ở server ⇒ mở modal thì bỏ ô tìm (tự tải lại). */}
        {canQC && <Button variant="secondary" icon="scan-line" onClick={() => { if (search) setSearch(''); else refresh(); setScanOpen(true); }}>Quét / tích mã</Button>}
        {canQC && selected.size > 0 && (
          <Button loading={batching} onClick={doBatch}>QC xác nhận ({selected.size})</Button>
        )}
        <FilterToggle open={showFilters} count={activeCount} onClick={() => setShowFilters((v) => !v)} />
        {/* Laptop/PC (từ `md`) giữ NGUYÊN dãy nút cũ (29/10/2026, người dùng chốt); điện thoại gom vào menu "Thêm". */}
        <span className="hidden md:contents">
          <Button chiXemOk variant="secondary" icon="file-spreadsheet" loading={exporting} onClick={doExport}>Excel ({filtered.length})</Button>
        </span>
        <NghenButton rows={rows} trangThai={(r) => evalSla(r.tg_vao, r.sla_phut, r.canh_bao_truoc_phut, now).status} onClick={() => setNghenOpen(true)} />
        <span className="hidden md:contents">
          <TraVeListButton onClick={() => setTraVeOpen(true)} />
          <Button chiXemOk variant="ghost" icon="check-circle" onClick={() => setDoneOpen(true)}>Đã hoàn thành</Button>
          <Button chiXemOk variant="ghost" icon="history" onClick={() => setHistOpen(true)}>Lịch sử</Button>
        </span>
        <MenuNut className="md:hidden" nhom={[
          { muc: [
            { ten: 'Danh sách trả về', icon: 'undo', chiXemOk: true, onClick: () => setTraVeOpen(true) },
            { ten: 'Đã hoàn thành', icon: 'check-circle', chiXemOk: true, onClick: () => setDoneOpen(true) },
            { ten: 'Lịch sử', icon: 'history', chiXemOk: true, onClick: () => setHistOpen(true) },
          ] },
          { muc: [{ ten: exporting ? 'Đang xuất Excel…' : 'Xuất Excel', icon: 'file-spreadsheet', chiXemOk: true, ghi: filtered.length,
            disabled: exporting, onClick: doExport }] },
        ]} />
        {/* ⚠ "Chờ QC" = đợt KỸ THUẬT ĐÃ XÁC NHẬN HẾT checklist (`tech_done` theo đợt) — gương ô "Tồn cuối"
            của dải Theo dõi (`siSoTram DV.READY_QC`). Bảng vẫn hiện CẢ đợt KT chưa xong (chốt 23/09) nên
            KHÔNG đếm `rows.length` (24/09/2026: badge ghi 68 trong khi hàng đợi QC thật nhỏ hơn nhiều). */}
        <Badge tone="warning">{choQc.dot} đợt · {choQc.pin} phần in chờ QC</Badge>
        {choQc.kyTen > 0 && <Badge tone="danger">{choQc.kyTen} đợt chờ ký tên</Badge>}
      </Toolbar>

      <FieldFilters fields={FILTER_FIELDS} values={filters} onField={(k, v) => setFilters((f) => ({ ...f, [k]: v }))} onClear={() => setFilters({})} open={showFilters} />

      {/* ⚠⚠ `rowKey="_key"` BẮT BUỘC sau khi tách dòng theo đợt: 2 dòng của cùng phần in chung `id`,
          để mặc định là React trùng key và bảng vẽ sai/nhảy dòng. */}
      <DataTable columns={columns} rows={viewRows} rowKey="_key" loading={loading} onRowClick={(r) => open(r)} sttStart={0}
        // Chờ ký tên (26/11/2026): ô vuông đỏ ở STT + chuột phải ⇒ Chờ ký tên / Bỏ chờ ký tên.
        renderStt={(r, stt) => <SttChoKyTen row={r}>{stt}</SttChoKyTen>}
        onRowContextMenu={canKyTen ? moMenuKyTen : undefined}
        rowClassName={(r) => `${slaRowClass(evalSla(r.tg_vao, r.sla_phut, r.canh_bao_truoc_phut, now).status)} ${r._set ? 'border-l-[3px] border-l-primary/60' : laDongEp(r) ? 'border-l-[3px] border-l-orange-300' : ''}`}
        emptyText="Không có phần in nào ở READY" />

      <SidePanel
        open={!!editing}
        onClose={() => setEditing(null)}
        title={`QC READY — ${editing?.ma_phan || ''}${editing?.tach_theo_loai ? ` · đợt ${editing.thu_tu_dot}/${editing.so_nhom_loai}` : ''}`}
        subtitle={editing ? [editing.ten_khach_hang, editing.ma_don_hang, editing.ma_hang, editing.mau_vai].filter(Boolean).join(' · ') : ''}
        footer={
          <>
            <Button chiXemOk variant="ghost" onClick={() => setEditing(null)}>Đóng</Button>
            {returnMode ? (
              <Button variant="danger" onClick={doReturn} loading={saving}
                disabled={!canQC || loadingDetail || returnChecklists.size === 0 || !returnReason.trim()}>
                Trả về kỹ thuật ({returnChecklists.size})
              </Button>
            ) : (
              <>
                {/* Thông tin phần in SAI (màu, kích phim, SLĐH…) ⇒ trả về Giao nhận sửa, phần in rời READY. */}
                {canQC && (
                  <Button variant="secondary" icon="undo" className="text-danger" onClick={() => setGnOpen(true)}
                    disabled={loadingDetail}>Trả về GN</Button>
                )}
                <Button onClick={doConfirm} loading={saving} disabled={!canQC || loadingDetail || !techDone}>
                  QC xác nhận
                </Button>
              </>
            )}
          </>
        }
      >
        {loadingDetail ? (
          <div className="py-6 text-center text-ink-soft">Đang tải...</div>
        ) : (
          <div className="space-y-2">
            {/* Chờ ký tên (26/11/2026) — trạng thái đọc lại từ `rows` (sau tải ngầm); máy không chuột phải vẫn đánh dấu được. */}
            {(() => {
              const d = editing && rows.find((x) => x._key === editing._key);
              if (!d || !coDot(d)) return null;
              const dang = coChoKyTen(d);
              return (
                <div className={`flex items-center justify-between gap-2 rounded-control border px-3 py-2 ${dang
                  ? 'border-red-300 bg-red-50 dark:border-red-900/60 dark:bg-red-950/40' : 'border-line'}`}>
                  <div className="min-w-0 text-sm">
                    <span className="font-medium text-ink">Ký tên</span>
                    <span className={`ml-2 text-xs ${dang ? 'text-red-700 dark:text-red-300' : 'text-ink-soft'}`}>
                      {dang ? `${moTaChoKyTen(d.cho_ky_ten)} — SLA QC chưa tính` : 'Không chờ'}
                    </span>
                  </div>
                  {canKyTen && (
                    <Button variant={dang ? 'ghost' : 'secondary'} loading={ckSaving}
                      className={`shrink-0 px-2 py-1 text-xs ${dang ? 'text-danger hover:bg-danger/10' : ''}`}
                      onClick={() => datKyTen([d], !dang)}>
                      {dang ? 'Bỏ chờ ký tên' : 'Chờ ký tên'}
                    </Button>
                  )}
                </div>
              );
            })()}
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wide text-ink-soft">Kết quả kỹ thuật</h3>
              {canQC && (
                <button type="button" onClick={() => { setReturnMode((v) => !v); setReturnChecklists(new Set()); setReturnReason(''); }}
                  className={`text-xs font-medium ${returnMode ? 'text-ink-soft hover:underline' : 'text-danger hover:underline'}`}>
                  {returnMode ? '← QC xác nhận' : 'Trả về kỹ thuật'}
                </button>
              )}
            </div>
            {returnMode && (
              <p className="rounded-control border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-700 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300">
                Tick các mục <b>không đạt</b> để trả về cho bộ phận kỹ thuật làm lại (kèm lý do bắt buộc).
              </p>
            )}
            {TECH_ITEMS.filter((it) => (it.ma !== 'KHUON' || detail?.state?.khuon_required !== false)
              && (it.ma !== 'FILM' || detail?.state?.film_hien !== false)
              && (it.ma !== 'MUC' || detail?.state?.muc_required !== false)
              && (it.ma !== 'HSKT' || detail?.state?.hskt_required === true)).map((it) => {
              const cp = byMa[it.ma];
              const done = cp?.trang_thai === 'DAT';
              return (
                <div key={it.ma} className="rounded-control border border-line px-3 py-2">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-sm font-medium text-ink">
                      {returnMode && (
                        <input type="checkbox" checked={returnChecklists.has(it.ma)}
                          onChange={() => toggleReturnItem(it.ma)} aria-label={`Trả về ${it.label}`} />
                      )}
                      {it.label}
                      {cp?.gia_tri_text ? <span className="ml-2 font-normal text-ink-soft">({cp.gia_tri_text})</span> : null}
                    </span>
                    <div className="flex items-center gap-2">
                      {done && (cp?.nguoi_xac_nhan_ten || cp?.tg_xac_nhan) ? (
                        <span className="text-right text-xs text-ink-soft">
                          {cp.nguoi_xac_nhan_ten ? <span className="block font-medium text-ink">{cp.nguoi_xac_nhan_ten}</span> : null}
                          {cp.tg_xac_nhan ? <span className="block">{fmt(cp.tg_xac_nhan)}</span> : null}
                        </span>
                      ) : null}
                      <Badge tone={done ? 'success' : 'default'}>{done ? 'Đã xác nhận' : 'Chưa'}</Badge>
                    </div>
                  </div>
                  {!returnMode && !done && <OwnerHint checkpoint={it.ma} className="mt-1.5" />}
                </div>
              );
            })}
            {returnMode ? (
              <Field label="Lý do trả về" required>
                <Textarea rows={2} value={returnReason} onChange={(e) => setReturnReason(e.target.value)}
                  placeholder="Vì sao trả về kỹ thuật (vd: film mờ, sai khuôn...)" />
              </Field>
            ) : (
              <>
                {techDone && <OwnerHint checkpoint="QC_XAC_NHAN" className="pt-1" />}
                {techDone
                  ? <p className="pt-1 text-xs text-ink-soft">QC xác nhận → READY hoàn thành, cho phép Release 1.</p>
                  : (
                    <p className="pt-1 text-xs font-medium text-warning">
                      Kỹ thuật chưa xác nhận đủ mục — QC chưa thể xác nhận.
                      {/* Nêu RÕ đợt nào còn thiếu: phần in có thể đã xong đợt đang xem mà còn đợt khác
                          chưa làm ⇒ nếu không nói ra thì QC không hiểu vì sao nút bị khóa. */}
                      {editing?.loai_dot_vai_chua_xong
                        ? ` Còn đợt vải: ${editing.loai_dot_vai_chua_xong}.` : ''}
                    </p>
                  )}
              </>
            )}
          </div>
        )}
      </SidePanel>

      {/* Truyền ĐỦ danh sách (không phải riêng dòng đã đủ mục) để quét phần in nào ĐANG HIỆN trên bảng
          cũng khớp; phần in chưa đủ mục kỹ thuật thì `canSelect` báo rõ lý do thay vì "Không thấy".
          ⚠⚠ DEDUPE THEO `id`: bảng nay tách dòng theo đợt vải nên 1 phần in có nhiều dòng cùng `id` —
          đưa cả vào modal thì `getId` trùng nhau (React key trùng, và `khongGomSet` của màn READY sẽ
          coi là "mã trỏ nhiều phần in"). QC xác nhận ở mức phần in nên 1 dòng/phần in là đúng. */}
      <NhanFileMenu menu={ckMenu} dangLuu={ckSaving} onClose={dongCkMenu} coNhanFile={false}
        onChoKyTen={(dang) => ckMenu && datKyTen(ckMenu.dong, dang)} />

      <ScanCollectModal
        open={scanOpen}
        onClose={() => setScanOpen(false)}
        title="Quét / tích phần in — QC READY"
        // Gần TRỌN màn hình (26/11/2026, người dùng: "modal quét tích mã ở Ready QA với Kỹ thuật cho rộng ra gần bằng toàn màn hình").
        size="full"
        canhTren={24}
        rows={scanRows}
        getId={(r) => r.id}
        getCodes={(r) => [r.ma_phan]}
        getBarcodes={(r) => [r.barcode]}
        matchMultiple={false}
        canSelect={(r) => isReady(r) || (r.loai_dot_vai_chua_xong
          ? `kỹ thuật chưa xác nhận đủ mục cho đợt vải loại ${r.loai_dot_vai_chua_xong}`
          : 'chưa đủ mục kỹ thuật (Khuôn/Film/Mực) — QC chưa xác nhận được')}
        onNotFound={giaiThichQuetTruot}
        isSelected={scanSelected}
        onToggle={scanToggle}
        primaryLabel={(r) => r.ma_phan || r.barcode || '—'}
        secondaryLabel={(r) => [r.ten_khach_hang, r.ma_hang, r.mau_vai].filter(Boolean).join(' · ')}
        rowAction={{ label: 'Trả về', icon: 'log-out', onClick: (r) => { setScanOpen(false); open(r, true); } }}
        onConfirm={() => { setScanOpen(false); doBatch(); }}
        confirmLabel="QC xác nhận"
      />

      <HistoryPanel
        open={histOpen}
        onClose={() => setHistOpen(false)}
        title="Lịch sử QC chuẩn bị kỹ thuật"
        fetcher={(date, q) => readyHistory(date, 'qc', q)}
      />
      <DonePanel open={doneOpen} onClose={() => setDoneOpen(false)}
        title="Phần in đã QC (READY hoàn thành)" maHeader="Phần in"
        khoangNgay fetcher={(date, _q, den) => readyDone(date, 'qc', den)} showLoaiDotVai showPhuongAnIn />

      <TraVeListModal open={traVeOpen} onClose={() => setTraVeOpen(false)}
        tenMan="QC chuẩn bị kỹ thuật" loais={TRA_VE_THEO_MAN.CL_QC_READY} tenFile="tra-ve-qc-ready" />
      <TraVeGnModal open={gnOpen} onClose={() => setGnOpen(false)} nguon="QC" onToast={show}
        dotVaiIds={editing?.dot_vai_ids} ungVien={ungVienGn(viewRows, { pinId: (r) => r.id, dotIds: (r) => r.dot_vai_ids })}
        phanIn={editing ? { id: editing.id, ma_phan: editing.ma_phan } : null}
        onDone={() => { setEditing(null); load(); }} />
      <NghenListModal open={nghenOpen} onClose={() => setNghenOpen(false)}
        tenMan="QC chuẩn bị kỹ thuật" rows={rows} trangThai={(r) => evalSla(r.tg_vao, r.sla_phut, r.canh_bao_truoc_phut, now).status} tenFile="nghen-qc-ready"
        maTrang="CL_QC_READY" khoa={KHOA_NGHEN} />
      {lyDoNghenModal}
      <Toast toast={toast} />
    </div>
  );
}
