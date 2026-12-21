import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import MenuNut from '../../../components/common/MenuNut';
import NghenListModal, { NghenButton } from '../../../components/common/NghenListModal';
import useSiSoLoc from '../../../hooks/useSiSoLoc';
import Icon from '../../../components/common/Icon';
import HangDau from '../../../components/layout/HangDau';
import VuaQuet from '../../../components/common/VuaQuet';
import DataTable from '../../../components/common/DataTable';
import Badge from '../../../components/common/Badge';
import GomBadge from '../../../components/common/GomBadge';
import Button from '../../../components/common/Button';
import Modal from '../../../components/common/Modal';
import Toast from '../../../components/common/Toast';
import { Field, Textarea } from '../../../components/common/controls';
import ChuyenPicker from '../../../components/common/ChuyenPicker';
import TraVeGnModal from '../../../components/common/TraVeGnModal';
import { dsPhanInCuaLenh, ungVienTuLenh } from '../../../utils/phanInTraVeGn';
import useToast from '../../../hooks/useToast';
import usePermissions from '../../../hooks/usePermissions';
import useSocketReload from '../../../hooks/useSocketReload';
import taiHetTrang, { LIMIT_TAI_LON } from '../../../utils/taiHetTrang';
import useNghenMap from '../../../hooks/useNghenMap';
import useLyDoNghen from '../../../hooks/useLyDoNghen';
import { evalSla, slaRowClass } from '../../../utils/sla';
import {
  listProductionCandidates, startProduction, startProductionBatch, getMonitor, listChuyen, traVeKyThuatSanXuat, gopLenh,
} from '../../../services/productionService';
import { fmtNum, fmtDate } from '../../../utils/format';
import { Select } from '../../../components/common/controls';
import DateRangePicker from '../../../components/common/DateRangePicker';
import exportCheckpointExcel, {
  moTaBoLoc, cotKhoangGio, khoangGio, gioNgay,
} from '../../../utils/exportCheckpointExcel';
import { thoInHienThi } from '../../../utils/thoIn';
import { khoaNgcLenh } from '../../../utils/nhaGiaCong';
import ChipTabs from '../../../components/common/ChipTabs';
import { LOAI_TABS, hopChipChuyen, nhanChip, demChip, locSiSoTheoChip } from '../../../utils/khuChuyen';
import RunPanel from '../components/RunPanel';
import RunNhieuPanel from '../components/RunNhieuPanel';
import DsReleaseSxModal from '../components/DsReleaseSxModal';
import LichSuHoanTatModal from '../components/LichSuHoanTatModal';
import TemCuaToiModal from '../components/TemCuaToiModal';
import FinishListModal from '../../quality/components/FinishListModal';
import ChoChayModal, { LocLenhPanel } from '../components/ChoChayModal';
import {
  locLenhChay, coLoc, LOC_TRONG, timLenhTheoMa, gomTheoCodePhan, lenhCuaDong, gomDangChayTheoCodePhan,
  dongConSlBs, loaiBadgeSlBs, tachPhanSlBsChay,
} from '../utils/locLenhChay';
import SlBsBadge from '../components/SlBsBadge';
import useOTimKiem from '../../../hooks/useOTimKiem';
import TheoDoiChuyenPage from './TheoDoiChuyenPage';
import TheoDoiTo from '../components/TheoDoiTo';
import XePhoiPage from './XePhoiPage';
import CodePhanCongDoan from '../../../components/common/CodePhanCongDoan';

// Trần số lệnh mở chung 1 sidebar (mỗi lệnh 1 lượt `getRun`).
const TOI_DA_MO_CHUNG = 30;
// 3 chế độ của modal "Theo dõi chuyền in" (21/10/2026).
const CHE_DO_THEO_DOI = [['chuyen', 'Chuyền đang chạy'], ['tong', 'Tổng nhà máy'], ['to', 'Theo tổ']];
// Nút GỌN của đầu trang (29/10/2026 — đầu trang chỉ còn 3 hàng): thấp + chữ nhỏ ở laptop, lớn dần ở PC màn rộng (2xl).
//   `!` vì `Button` khai sẵn `px-5 py-2.5 text-sm` (thứ tự lớp CSS không theo thứ tự chữ trong `className`).
const NUT_GON = '!h-8 !gap-1.5 !px-2.5 !py-0 !text-xs whitespace-nowrap 2xl:!h-9 2xl:!px-3 2xl:!text-sm';

// ⚠⚠ GỌN LẠI 01/10/2026 (người dùng yêu cầu): trang chỉ còn bảng *Đang chạy*; danh sách *Chờ chạy* chuyển
//   vào modal mở từ nút "Chờ chạy (N)" (`components/ChoChayModal`, bộ lọc RIÊNG đầy đủ). Ô tìm + panel lọc
//   + chip + 2 ô ngày của trang nay chỉ áp cho bảng Đang chạy. Luật lọc dùng chung `utils/locLenhChay.js`
//   — ô tìm khớp cả MÃ VẠCH TDTHĐH / HSKT (`ma_quet` backend gom đủ mã mọi phần in của lệnh).
// ⚠⚠ QUÉT ĐỂ GOM LỆNH ĐANG CHẠY (08/10/2026, người dùng chốt): con trỏ nằm sẵn ở ô tìm của trang (`useOTimKiem`);
//   đầu đọc gõ mã + Enter ⇒ lệnh đang chạy khớp được TÍCH + đưa LÊN ĐẦU bảng, ô tìm tự xóa ⇒ quét tiếp. Thanh
//   "Đã chọn N lệnh" có 1 nút "Mở (N)": 1 lệnh ⇒ `RunPanel` như cũ; ≥ 2 ⇒ `RunNhieuPanel` (phân công · ngừng chuyền
//   làm 1 lần cho tất cả, in tem qua modal danh sách — mỗi tem 1 tờ 15 | 16). Khớp mã: `timLenhTheoMa` (chính xác
//   mã lệnh / code phần / TDTHĐH → mã HSKT ⇒ tích MỌI lệnh khớp; gần đúng chỉ tích khi ra đúng 1 lệnh).
// Hạn Lead time V.1 của lệnh đang chạy (DC-36, BE `monitorRunning`): chưa in tem ⇒ cập nhật kết quả ≤ 2 giờ sau Xác nhận
//   chạy; đã in ⇒ Chạy hoàn tất (đóng đợt) ≤ 4 giờ sau tem cuối.
function HanSxDangChay({ r }) {
  if (!r.han_sx) return null;
  const st = evalSla(r.tg_vao, r.sla_phut, r.canh_bao_truoc_phut).status;
  const gio = new Date(r.han_sx).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });
  const viec = r.loai_han_sx === 'CAP_NHAT' ? 'in tem đầu' : 'chạy hoàn tất';
  const mau = st === 'NGHEN' ? 'text-danger' : st === 'SAP_NGHEN' ? 'text-amber-700 dark:text-amber-300' : 'text-ink-soft';
  return (
    <div className={`mt-0.5 whitespace-nowrap text-[10px] font-semibold ${mau}`}
      title={r.loai_han_sx === 'CAP_NHAT' ? 'Cập nhật kết quả SX vào MES: 2 giờ từ lúc Xác nhận chạy' : 'Đóng đợt SX: 4 giờ sau tem in cuối'}>
      {st === 'NGHEN' ? `Quá hạn ${viec}` : `Hạn ${viec}`} {gio}
    </div>
  );
}

export default function XacNhanChayPage() {
  const { can } = usePermissions();
  const { toast, show } = useToast();
  const { statusLenh, tgLenh } = useNghenMap();
  // Khóa lý do mặc định (`utils/nghen.khoaMacDinh`) đọc `lenh_id` của 2 bảng — khớp màn này.
  const { hoiLyDoNghen, lyDoNghenModal } = useLyDoNghen({
    maTrang: 'SX_CHO_CHAY', trangThai: (r) => statusLenh(r.lenh_id), thoiGian: (r) => tgLenh(r.lenh_id),
  });
  const canRun = can('PROD_RUN');

  const [candidates, setCandidates] = useState([]);
  const [choChayOpen, setChoChayOpen] = useState(false);
  const [nghenOpen, setNghenOpen] = useState(false); // modal "Danh sách nghẽn"
  // ⚠ Theo dõi chuyền + Tình trạng xe phơi GỘP VÀO màn này (24/09/2026): 2 nút mở modal TOÀN MÀN HÌNH
  //   dựng NGUYÊN component trang cũ. Route cũ chuyển hướng về đây kèm `?mo=` (App.js).
  const [params, setParams] = useSearchParams();
  const [moTrang, setMoTrang] = useState(() => {
    const m = params.get('mo');
    return m === 'theo-doi-chuyen' || m === 'xe-phoi' ? m : null;
  });
  const [cheDoTheoDoi, setCheDoTheoDoi] = useState('chuyen');
  // Khe ở tiêu đề modal Theo dõi chuyền in (08/11/2026): mỗi chế độ tự đặt bộ lọc của mình vào đây (portal).
  const [kheTheoDoi, setKheTheoDoi] = useState(null);
  const dongTrang = () => {
    setMoTrang(null);
    if (params.get('mo')) setParams((p) => { const n = new URLSearchParams(p); n.delete('mo'); return n; }, { replace: true });
  };
  const [running, setRunning] = useState([]);
  const [chuyen, setChuyen] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  // Lần quét gần nhất ở ô tìm (19/10/2026) — ô tự xóa sau Enter nên giữ mã + kết quả ở dòng "Vừa quét".
  const [vuaQuet, setVuaQuet] = useState(null);
  const [showFilter, setShowFilter] = useState(false);
  const [filters, setFilters] = useState(LOC_TRONG);
  const [sel, setSel] = useState(null);
  // Phần đang mở của lệnh lẫn số lượng + bổ sung ('SL' | 'BS' | null — 26/11/2026, `RunPanel phan`). Mở lệnh luôn qua `moLenh`.
  const [selPhan, setSelPhan] = useState(null);
  const moLenh = (id, phan = null) => { setSel(id); setSelPhan(phan); };
  const [selNhieu, setSelNhieu] = useState(null);
  const [lichSuHtOpen, setLichSuHtOpen] = useState(false); // modal Lịch sử chạy hoàn tất (28/10/2026)
  const [temCuaToiOpen, setTemCuaToiOpen] = useState(false); // modal Tem của tôi (28/10/2026)
  const [finishOpen, setFinishOpen] = useState(false);       // modal Danh sách finish — chế độ SX (29/10/2026)
  const [dsReleaseOpen, setDsReleaseOpen] = useState(false); // modal Danh sách release sản xuất (26/10/2026) // lenhIds[] — sidebar nhiều lệnh đang chạy
  const [chonRun, setChonRun] = useState([]);     // phieu_id[] đã quét/tích ở bảng Đang chạy (mới nhất đứng đầu)
  const oTim = useOTimKiem();
  const [confirmRun, setConfirmRun] = useState(null); // lệnh đang xác nhận chạy
  const [runChuyenId, setRunChuyenId] = useState('');
  const [traVe, setTraVe] = useState(null);           // lệnh đang trả về Kỹ thuật (lý do bắt buộc)
  const [traVeReason, setTraVeReason] = useState('');
  const [gnLenh, setGnLenh] = useState(null);         // lệnh đang mở "Trả về GN" (lệnh giữ nguyên, tạm rời Chờ chạy)
  // XÁC NHẬN CHẠY NHIỀU (08/10/2026): danh sách tích trong modal Chờ chạy (id lệnh, mới tích đứng đầu) + lỗi
  // từng lệnh của lượt chạy trước + hộp xác nhận (dòng đang chạy, chuyền thực tế đổi theo từng lệnh).
  const [chon, setChon] = useState([]);
  const [loiChay, setLoiChay] = useState({});
  const [xnNhieu, setXnNhieu] = useState(null);
  const [chuyenNhieu, setChuyenNhieu] = useState({});
  const [datConTro, setDatConTro] = useState(0);
  const [busy, setBusy] = useState(false);
  // Chip LOẠI CHUYỀN + KHU BÀN — cùng bộ với "Theo dõi chuyền" / "Test Run - QA".
  const [loai, setLoai] = useState('');
  // Bảng Đang chạy: ngày XÁC NHẬN CHẠY (`phieu_san_xuat.tg_bd`, cạnh title) + ngày SX kế hoạch (mép phải),
  // chồng nhau theo AND. Mặc định RỖNG = không lọc.
  const [ngayRun, setNgayRun] = useState({ from: '', to: '' });
  const [ngayXnRun, setNgayXnRun] = useState({ from: '', to: '' });

  // Dải "Theo dõi" (sĩ số) bám ô tìm + panel lọc + chip + ô chuyền.
  // ⚠⚠ Ô lọc chuyền giữ `chuyenId` (UUID) — backend khớp theo `ma_chuyen` ⇒ phải quy đổi. Chip khu bàn
  //   cũng đặt `maChuyen` ⇒ cả hai bật thì GIAO NHAU (chọn chuyền ngoài khu ⇒ sentinel khớp rỗng).
  useSiSoLoc((() => {
    const chip = locSiSoTheoChip(loai);
    const maChon = (chuyen || []).find((x) => x.id === filters.chuyenId)?.ma_chuyen || '';
    let maChuyen = chip.maChuyen || '';
    if (maChon) {
      const ds = maChuyen ? maChuyen.split(',') : null;
      maChuyen = !ds || ds.includes(maChon) ? maChon : '__KHONG_KHOP__';
    }
    return { timKiem: search, ...filters, ...chip, ...(maChuyen ? { maChuyen } : {}) };
  })());

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      // Chờ chạy tải HẾT (lọc/tìm ở client trong modal; số trên nút). ⚠ Vượt 200 phải đi `taiHetTrang`.
      const [kq, m] = await Promise.all([
        taiHetTrang((p) => listProductionCandidates({ search: '', ...p }), { limit: LIMIT_TAI_LON }),
        getMonitor(),
      ]);
      // ⚠ Dòng chờ chạy chỉ có `id` (= id lệnh) — gắn `lenh_id` để hỏi lý do nghẽn (`trangThai`/`khoaMacDinh`
      //   đọc `lenh_id`) + nút Nghẽn gộp được hàng chờ chạy. Thiếu nó thì 2 việc đó bỏ sót chờ chạy (tới 08/10/2026).
      setCandidates(kq.items.map((r) => (r.lenh_id ? r : { ...r, lenh_id: r.id })));
      if (kq.thieu) show(`Chỉ tải được ${kq.items.length}/${kq.total} lệnh chờ chạy`, 'error');
      setRunning(m.data.running);
    } catch (e) {
      if (!silent) show(e.message || 'Lỗi tải', 'error');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [show]);

  useEffect(() => { listChuyen().then((r) => setChuyen(r.data)).catch(() => {}); }, []);
  useEffect(() => { load(); }, [load]);
  // Tải NGẦM theo sự kiện realtime (không spinner, không xóa lựa chọn); gộp 400ms.
  useSocketReload(['production:updated', 'dashboard:refresh'], () => load(true));

  const hasFilter = coLoc(filters);
  // ⚠ 26/11/2026: lệnh lẫn SỐ LƯỢNG + BỔ SUNG ⇒ 2 DÒNG THẬT (`tachPhanSlBsChay` — ô tích / Mở / sidebar theo phần). Khóa dòng +
  //   khóa tích = `_khoa` (phiếu; phần BS "phiếu#BS"), KHÔNG còn `phieu_id`. Excel Đang chạy vẫn 1 dòng / phiếu (`runFilteredGoc`).
  const runningTach = useMemo(() => tachPhanSlBsChay(running), [running]);
  const locRun = useMemo(() => ({
    search, loc: filters, chuyen, loai, ngay: [{ cot: 'ngay_ke_hoach', ...ngayRun }, { cot: 'tg_bd', ...ngayXnRun }],
  }), [search, filters, chuyen, ngayRun, ngayXnRun, loai]);
  const runFiltered = useMemo(() => locLenhChay(runningTach, locRun), [runningTach, locRun]);
  const runFilteredGoc = useMemo(() => locLenhChay(running, locRun), [running, locRun]);
  // Số trên chip = tập đã qua mọi bộ lọc TRỪ chính chip. Đếm theo DÒNG (đã gom code phần + chuyền — 21/10/2026).
  const countChip = useMemo(() => demChip(gomDangChayTheoCodePhan(locLenhChay(runningTach, {
    search, loc: filters, chuyen, boChip: true, ngay: [{ cot: 'ngay_ke_hoach', ...ngayRun }, { cot: 'tg_bd', ...ngayXnRun }],
  }))), [runningTach, search, filters, chuyen, ngayRun, ngayXnRun]);
  const soDongRun = useMemo(() => gomDangChayTheoCodePhan(runFiltered).length, [runFiltered]);
  const soDongRunTatCa = useMemo(() => gomDangChayTheoCodePhan(runningTach).length, [runningTach]);

  // ── QUÉT / TÍCH lệnh đang chạy (08/10/2026) ──
  const chonRunSet = useMemo(() => new Set(chonRun), [chonRun]);
  const runTheoPhieu = useMemo(() => new Map((runningTach || []).map((r) => [r._khoa, r])), [runningTach]);
  // Lệnh đã tích còn đang chạy (lệnh vừa chạy hoàn tất / bị hủy tự rơi ra).
  const daChonRun = useMemo(() => chonRun.map((id) => runTheoPhieu.get(id)).filter(Boolean), [chonRun, runTheoPhieu]);
  // Bảng = [đã tích — mới nhất trên cùng, LUÔN hiện dù bộ lọc loại nó] + [phần còn lại theo bộ lọc], rồi GOM các
  //   lệnh cùng code phần + cùng chuyền thành 1 dòng (21/10/2026 — `gomDangChayTheoCodePhan`; dòng gom đứng ở vị trí
  //   lệnh đầu của nó nên nhóm có lệnh đã tích vẫn lên đầu).
  const bangRun = useMemo(
    () => gomDangChayTheoCodePhan([...daChonRun, ...runFiltered.filter((r) => !chonRunSet.has(r._khoa))]),
    [daChonRun, runFiltered, chonRunSet]
  );
  // Ô tích của DÒNG: dòng gom tích/bỏ MỌI lệnh của nó; "đã tích" = mọi lệnh đã tích.
  const daTichDong = (r) => lenhCuaDong(r).every((l) => chonRunSet.has(l._khoa));
  const doiTichRun = (r) => {
    const ids = lenhCuaDong(r).map((l) => l._khoa);
    const boHet = ids.every((id) => chonRunSet.has(id));
    if (!boHet && chonRunSet.size + ids.filter((id) => !chonRunSet.has(id)).length > TOI_DA_MO_CHUNG) {
      show(`Tối đa ${TOI_DA_MO_CHUNG} lệnh mỗi lần mở chung`, 'error');
      return;
    }
    setChonRun((c) => (boHet ? c.filter((x) => !ids.includes(x)) : [...ids, ...c.filter((x) => !ids.includes(x))]));
    oTim.datConTro();
  };
  // Ô tích Ở TIÊU ĐỀ bảng Đang chạy (27/10/2026): tích / bỏ MỌI dòng đang hiện — tích thêm theo thứ tự bảng, trọn dòng
  //   (dòng gom = mọi lệnh của nó), tới trần "mở chung" TOI_DA_MO_CHUNG.
  const tichHetRun = bangRun.length > 0 && bangRun.every(daTichDong);
  const tichMotPhanRun = !tichHetRun && chonRun.length > 0;
  // ⚠ 27/10/2026 sửa lỗi: ĐANG có dòng tích ⇒ bấm là BỎ TÍCH HẾT (bản đầu chỉ bỏ khi "đã tích hết" — bảng > 30 lệnh không
  //   bao giờ "hết" vì trần TOI_DA_MO_CHUNG ⇒ bấm lại không bỏ được).
  const doiTichTatCaRun = () => {
    if (chonRun.length) {
      setChonRun([]);
    } else {
      const moi = [...chonRun];
      const co = new Set(moi);
      let thieuCho = false;
      for (const r of bangRun) {
        const them = lenhCuaDong(r).map((l) => l._khoa).filter((id) => !co.has(id));
        if (!them.length) continue;
        if (moi.length + them.length > TOI_DA_MO_CHUNG) { thieuCho = true; break; }
        them.forEach((id) => { co.add(id); moi.push(id); });
      }
      setChonRun(moi);
      if (thieuCho) show(`Chỉ chọn được tối đa ${TOI_DA_MO_CHUNG} lệnh mỗi lần mở chung`, 'error');
    }
    oTim.datConTro();
  };
  // ⚠ 26/10/2026 (người dùng: "gom số lượng đợt vải nếu giống code phần thì hiện modal sản xuất như 1 phần"): các
  //   lệnh ĐANG CHẠY cùng code phần + cùng chuyền ⇒ GỘP THẬT thành 1 lệnh (`POST /production/gop-lenh`, luật 25/10)
  //   rồi mở `RunPanel` của lệnh đích — như 1 phần in. Gộp lỗi (vd lệnh vừa đổi trạng thái) ⇒ lùi về sidebar nhiều lệnh.
  // 27/10/2026: khác nhà gia công (NGC của đợt) thì KHÔNG gộp — mở sidebar nhiều lệnh.
  const cungMotPhan = (ds) => ds.length > 1
    && ds.every((l) => (Number(l.so_phan_in) || 1) === 1 && !(l.phan_in_list && l.phan_in_list.length > 1))
    && ds.every((l) => !khoaNgcLenh(l).includes('|'))
    && new Set(ds.map((l) => `${l.phan_in_id || l.ma_phan || ''}|${l.chuyen_id || ''}|${khoaNgcLenh(l)}|${l.giai_doan === 'EP_UI' ? 'EP' : 'IN'}`)).size === 1
    && !!(ds[0].phan_in_id || ds[0].ma_phan);
  // 26/11/2026: danh sách có thể chứa 2 PHẦN (SL + BS) của cùng 1 lệnh ⇒ khử trùng theo lệnh; còn 1 lệnh ⇒ mở thẳng (đúng phần
  //   nếu mọi dòng cùng 1 phần). Gộp xong mở lệnh đích ở phần chung của các dòng.
  const moNhieu = async (dsVao) => {
    const phanChung = dsVao.every((l) => l.__phan === dsVao[0].__phan) ? (dsVao[0].__phan || null) : null;
    const ds = dsVao.filter((l, i) => dsVao.findIndex((x) => x.lenh_id === l.lenh_id) === i);
    if (ds.length === 1) { moLenh(ds[0].lenh_id, phanChung); return; }
    if (!cungMotPhan(ds)) { setSelNhieu(ds.map((l) => l.lenh_id)); return; }
    setBusy(true);
    try {
      const res = await gopLenh(ds.map((l) => l.lenh_id), 'Mở sản xuất chung — cùng code phần, cùng chuyền');
      const g = res.data || {};
      show(`Đã gộp ${fmtNum(ds.length)} lệnh cùng code phần thành 1 lệnh ${g.ma_lenh || ''}`);
      setChonRun((c) => c.filter((id) => !dsVao.some((l) => l._khoa === id)));
      moLenh(g.lenh_id, phanChung);
      load(true);
    } catch (e) {
      show(`Chưa gộp được lệnh — mở chung từng lệnh (${e.message || 'lỗi'})`, 'error');
      setSelNhieu(ds.map((l) => l.lenh_id));
    } finally {
      setBusy(false);
    }
  };
  // Bấm 1 dòng / nút "Mở": dòng lẻ ⇒ RunPanel; dòng gom ⇒ gộp thành 1 lệnh rồi RunPanel (khác phần ⇒ sidebar chung).
  const moDong = (r) => {
    const ds = lenhCuaDong(r);
    if (ds.length > 1) moNhieu(ds);
    else moLenh(r.lenh_id, r.__phan || null);
  };
  // ENTER ở ô tìm = 1 lần quét: khớp CHÍNH XÁC (mã lệnh · code phần · TDTHĐH → mã HSKT) ⇒ tích mọi lệnh khớp;
  // chỉ khớp GẦN ĐÚNG mà ra > 1 lệnh ⇒ không tích, giữ chữ trong ô để bảng lọc ra cho người dùng tích tay.
  const quetRun = (giaTri) => {
    const ma = String(giaTri || '').trim();
    if (!ma) return;
    const { luot, ds } = timLenhTheoMa(runningTach, ma);
    if (!ds.length) {
      show(`Không có lệnh đang chạy nào khớp «${ma}»`, 'error');
      setVuaQuet({ ma, tone: 'loi', chu: 'Không có lệnh đang chạy nào khớp mã này' });
      setSearch('');
      oTim.datConTro();
      return;
    }
    if (luot === 3 && ds.length > 1) {
      show(`«${ma}» khớp ${ds.length} lệnh — quét mã vạch chính xác hoặc tích tay`, 'info');
      setVuaQuet({ ma, tone: 'info', chu: `Khớp ${ds.length} lệnh — tích tay dòng cần mở` });
      return;
    }
    const ids = ds.map((r) => r._khoa);
    const moi = ids.filter((id) => !chonRunSet.has(id));
    if (chonRunSet.size + moi.length > TOI_DA_MO_CHUNG) {
      show(`Tối đa ${TOI_DA_MO_CHUNG} lệnh mỗi lần mở chung`, 'error');
      setVuaQuet({ ma, tone: 'loi', chu: `Chưa chọn — tối đa ${TOI_DA_MO_CHUNG} lệnh mỗi lần mở chung` });
      return;
    }
    setChonRun((c) => [...ids, ...c.filter((x) => !ids.includes(x))]);
    const ten = ds.length === 1 ? (ds[0].ma_phan || ds[0].phan_list || ds[0].ma_lenh_san_xuat) : `${ds.length} lệnh`;
    show(moi.length ? `Đã thêm ${ten}${ds.length > 1 && luot === 2 ? ' (mã HSKT dùng chung)' : ''}` : `${ten} đã có trong danh sách`,
      moi.length ? 'success' : 'info');
    setVuaQuet(moi.length
      ? { ma, tone: 'ok', chu: `Đã chọn ${ten}${ds.length === 1 && ds[0].ma_lenh_san_xuat ? ` · ${ds[0].ma_lenh_san_xuat}` : ''}` }
      : { ma, tone: 'info', chu: `${ten} — đã chọn từ trước` });
    setSearch('');
    oTim.datConTro();
  };
  // "Mở (N)": 1 lệnh ⇒ RunPanel như cũ; nhiều lệnh cùng code phần + chuyền ⇒ gộp rồi RunPanel; còn lại sidebar chung.
  const moDaChon = () => {
    if (daChonRun.length === 1) moLenh(daChonRun[0].lenh_id, daChonRun[0].__phan || null);
    else if (daChonRun.length > 1) moNhieu(daChonRun);
  };

  // Nguồn "Danh sách nghẽn": GỘP cả Đang chạy + Chờ chạy, tập ĐẦY ĐỦ (chưa lọc), khử trùng `lenh_id`.
  const rowsNghen = useMemo(() => {
    const m = new Map();
    [...(running || []), ...(candidates || [])].forEach((r) => {
      if (r && r.lenh_id && !m.has(r.lenh_id)) m.set(r.lenh_id, r);
    });
    return [...m.values()];
  }, [running, candidates]);
  const locTheoChip = useCallback((rows) => (loai ? (rows || []).filter((r) => hopChipChuyen(r, loai)) : rows), [loai]);

  const selChuyen = (chuyen || []).find((x) => x.id === filters.chuyenId);
  // Bảng "Đang chạy" lấy từ `monitorRunning` — bộ cột KHÁC danh sách lệnh nên khai riêng.
  // ⚠ 11/10/2026 — bộ cột theo MẪU SỔ XƯỞNG (người dùng gửi ảnh tiêu đề vàng): Khách hàng · Đơn hàng · Mã hàng ·
  //   Màu vải · Kích vải · Kích phim · Màu in · Độ in · Tính chất in · Barcode · NGC · SL IN · SLVH · Phút · Tổ in ·
  //   TB in · Thợ · Ca · Ngày ca · Ngày SX KH — đứng ĐẦU, đúng thứ tự mẫu; các cột cũ của MES nối phía sau.
  //   · Barcode = mã vạch phần in (TDTHĐH) · SLVH = SL vải hủy của phiếu · Phút = Σ giờ SX nhập ở ô In tem, chưa
  //     tem nào có giờ ⇒ số phút từ lúc xác nhận chạy trừ thời gian ngừng · TB in = SL IN ÷ giờ in (pcs/giờ) ·
  //     Thợ = thợ in phân công (chuyền Máy lấy chuyền trưởng — `utils/thoIn.js`).
  const phutIn = (r) => {
    const p = Number(r.phut_in) || 0;
    if (p > 0) return p;
    if (!r.tg_bd) return null;
    const chay = Math.round((Date.now() - new Date(r.tg_bd).getTime()) / 60000) - (Number(r.ngung_phut) || 0);
    return chay > 0 ? chay : null;
  };
  const doExcelRunning = () => exportCheckpointExcel({
    cols: [
      { header: 'Khách hàng', width: 16, value: (r) => r.ten_khach_hang || '' },
      { header: 'Đơn hàng', width: 18, value: (r) => r.ma_don_hang || '' },
      { header: 'Mã hàng', width: 22, value: (r) => r.ma_hang || '' },
      { header: 'Màu vải', width: 16, value: (r) => r.mau_vai || '' },
      { header: 'Kích vải', width: 12, value: (r) => r.kich_vai || '' },
      { header: 'Kích phim', width: 12, value: (r) => r.kich_phim || '' },
      { header: 'Màu in', width: 12, value: (r) => r.mau_in || '' },
      { header: 'Độ in', width: 10, value: (r) => r.do_in || '' },
      { header: 'Tính chất in', width: 13, value: (r) => r.tinh_chat_in || '' },
      { header: 'Barcode', width: 18, value: (r) => r.ma_vach_pin || '' },
      { header: 'NGC', width: 10, value: (r) => r.nha_gia_cong || '' },
      { header: 'SL IN', width: 10, num: true, value: (r) => (r.printed == null ? null : Number(r.printed)) },
      { header: 'SLVH', width: 9, num: true, value: (r) => (r.sl_vai_huy ? Number(r.sl_vai_huy) : null) },
      { header: 'Phút', width: 9, num: true, value: phutIn },
      { header: 'Tổ in', width: 9, center: true, value: (r) => r.to_in || '' },
      { header: 'TB in (pcs/giờ)', width: 13, num: true,
        value: (r) => { const p = phutIn(r); const sl = Number(r.printed) || 0; return p && sl ? Math.round((sl / p) * 60) : null; } },
      { header: 'Thợ', width: 26, value: thoInHienThi },
      { header: 'Ca', width: 8, center: true, value: (r) => r.ca || '' },
      { header: 'Ngày ca', width: 12, type: 'date', center: true, value: (r) => r.ngay_ca },
      { header: 'Ngày SX kế hoạch', width: 15, type: 'date', center: true, value: (r) => r.ngay_ke_hoach },
      // 26/10/2026 (người dùng): SLĐH · SL nhận vải (Σ đợt vải của lệnh) · SL đã in · giờ kế hoạch + giờ thực hiện.
      //   Thực hiện: TỪ = giờ BĐ SX nhập ở tem đầu (chưa tem ⇒ lúc xác nhận chạy) · ĐẾN = giờ KT SX tem cuối (chưa tem ⇒
      //   trống) · thời gian = cột "Phút" (Σ khoảng giờ SX của các tem).
      { header: 'SLĐH', width: 10, num: true, value: (r) => (r.so_luong_don_hang == null ? null : Number(r.so_luong_don_hang)) },
      { header: 'SL nhận vải', width: 11, num: true, value: (r) => (r.sl_nhan_vai == null ? null : Number(r.sl_nhan_vai)) },
      { header: 'SL đã in', width: 10, num: true, value: (r) => Number(r.printed) || 0 },
      ...cotKhoangGio('kế hoạch', (r) => khoangGio([[r.tg_bd_kh, r.tg_kt_kh]])),
      { header: 'Từ giờ thực hiện', width: 13, center: true, value: (r) => gioNgay(r.th_tu_tem || r.tg_bd ? new Date(r.th_tu_tem || r.tg_bd).getTime() : null) },
      { header: 'Đến giờ thực hiện', width: 13, center: true, value: (r) => gioNgay(r.th_den_tem ? new Date(r.th_den_tem).getTime() : null) },
      { header: 'Thời gian thực hiện (phút)', width: 13, num: true, value: phutIn },
      { header: 'Mã đợt SX', width: 16, value: (r) => r.ma_lenh_san_xuat || '' },
      { header: 'Chuyền', width: 16, value: (r) => r.ten_chuyen || r.ma_chuyen || '' },
      { header: 'Code phần', width: 24, value: (r) => r.ma_phan || r.phan_list || '' },
      { header: 'SL release', width: 12, num: true, value: (r) => (r.target == null ? null : Number(r.target)) },
      { header: 'Số tem', width: 10, num: true, value: (r) => (r.so_tem == null ? null : Number(r.so_tem)) },
      { header: 'Chuyền trưởng', width: 20, value: (r) => r.chuyen_truong || '' },
      { header: 'Ca trưởng', width: 20, value: (r) => r.ca_truong || '' },
      { header: 'Trạng thái', width: 13, center: true, value: (r) => (r.dang_ngung ? 'Đang ngừng' : 'Đang chạy'),
        red: (r) => !!r.dang_ngung },
      { header: 'Ngừng (phút)', width: 12, num: true, value: (r) => (r.ngung_phut ? Number(r.ngung_phut) : null) },
      { header: 'Hạn giao', width: 13, type: 'date', center: true, value: (r) => r.han_giao_hang },
      { header: 'Xác nhận chạy', width: 17, center: true,
        value: (r) => (r.tg_bd ? new Date(r.tg_bd).toLocaleString('vi-VN') : '') },
    ],
    rows: runFilteredGoc, title: 'Đang sản xuất', fileName: 'dang-san-xuat',
    moTaLoc: moTaBoLoc({
      'tìm kiếm': search, khách: filters.khach, đơn: filters.don, 'mã hàng': filters.maHang,
      'màu vải': filters.mauVai, 'kích vải': filters.kichVai, 'kích phim': filters.kichPhim, NGC: filters.ngc,
      chuyền: selChuyen ? (selChuyen.ten_chuyen || selChuyen.ma_chuyen) : '',
      'loại chuyền': nhanChip(loai),
      'ngày SX kế hoạch': [ngayRun.from, ngayRun.to].filter(Boolean).join(' → '),
      'ngày xác nhận chạy': [ngayXnRun.from, ngayXnRun.to].filter(Boolean).join(' → '),
    }),
  });

  // Số trên nút "Chờ chạy (N)" = số DÒNG của modal (lệnh cùng code phần đã gom 1 dòng — 13/10/2026).
  const soDongChoChay = useMemo(() => gomTheoCodePhan(candidates).length, [candidates]);

  // Mở hộp xác nhận: kế thừa chuyền kế hoạch, cho đổi chuyền thực tế.
  const openConfirm = (lenh) => { setConfirmRun(lenh); setRunChuyenId(lenh.chuyen_id || ''); };

  // ⚠ 25/11/2026: bấm / Enter 2 lần lọt qua trước khi `busy` kịp khóa nút (busy đặt SAU `hoiLyDoNghen`) ⇒ 2 yêu cầu song song ⇒
  //   lệnh 2 phiếu DANG_CHAY. Khóa ngay đầu hàm bằng ref (BE `repo.createPhieu` vẫn chặn 409 `DA_CHAY`).
  const dangGuiChay = useRef(false);
  const doStart = async () => {
    if (dangGuiChay.current) return;
    dangGuiChay.current = true;
    try { await doStartMot(); } finally { dangGuiChay.current = false; }
  };
  const doStartMot = async () => {
    if (!(await hoiLyDoNghen([confirmRun]))) return; // quá SLA ⇒ lý do nghẽn (mig 106)
    setBusy(true);
    try {
      await startProduction(confirmRun.id, runChuyenId || null);
      show('Đã xác nhận chạy — bắt đầu in & tạo tem');
      const startedId = confirmRun.id;
      setConfirmRun(null);
      setChoChayOpen(false); // đóng modal Chờ chạy để thấy ngay sidebar Sản xuất của lệnh vừa chạy
      moLenh(startedId);
      load();
    } catch (e) {
      show(e.message || 'Thất bại', 'error');
    } finally {
      setBusy(false);
    }
  };

  // XÁC NHẬN CHẠY NHIỀU LỆNH — mở hộp xác nhận (chuyền thực tế = chuyền kế hoạch, đổi được từng lệnh).
  const moChayNhieu = (ds) => {
    setChuyenNhieu(Object.fromEntries(ds.map((r) => [r.id, r.chuyen_id || ''])));
    setXnNhieu(ds);
  };
  const dongChayNhieu = () => { setXnNhieu(null); setDatConTro((n) => n + 1); };
  const doStartNhieu = async () => {
    if (dangGuiChay.current) return;
    dangGuiChay.current = true;
    try { await doStartNhieuMot(); } finally { dangGuiChay.current = false; }
  };
  const doStartNhieuMot = async () => {
    const ds = xnNhieu || [];
    if (ds.some((r) => !chuyenNhieu[r.id])) { show('Có lệnh chưa chọn chuyền thực tế', 'error'); return; }
    if (!(await hoiLyDoNghen(ds))) return; // lệnh quá SLA ⇒ lý do nghẽn (mig 106)
    setBusy(true);
    try {
      const res = await startProductionBatch(ds.map((r) => ({
        lenhId: r.id, chuyenId: chuyenNhieu[r.id] !== r.chuyen_id ? chuyenNhieu[r.id] : null,
      })));
      const { ok = [], loi = [] } = res.data || {};
      const daChay = new Set(ok.map((x) => x.lenhId));
      setChon((c) => c.filter((id) => !daChay.has(id)));
      setLoiChay(Object.fromEntries(loi.map((x) => [x.lenhId, x.message])));
      setXnNhieu(null);
      // Lệnh cùng code phần + cùng chuyền trong lượt được BE GỘP thành 1 lệnh (25/10/2026) — `gopVao` = lệnh đích.
      const soGop = ok.filter((x) => x.gopVao).length;
      const ghiGop = soGop ? ` (gộp ${fmtNum(soGop)} lệnh cùng code phần vào lệnh chạy chung)` : '';
      // Cả lượt dồn về ĐÚNG 1 lệnh chạy (các đợt cùng code phần đã gộp — 26/10/2026) ⇒ mở luôn sidebar sản xuất của
      //   lệnh đó như chạy 1 lệnh.
      const dichs = [...new Set(ok.map((x) => x.gopVao || x.lenhId))];
      if (!loi.length) {
        show(`Đã xác nhận chạy ${fmtNum(ok.length - soGop)} lệnh${ghiGop}`);
        setChoChayOpen(false); // về bảng Đang chạy để thấy ngay các lệnh vừa chạy
        if (dichs.length === 1) moLenh(dichs[0]);
      } else {
        show(`Đã chạy ${fmtNum(ok.length - soGop)} lệnh${ghiGop} · ${fmtNum(loi.length)} lệnh chưa chạy được (vẫn tích, có ghi lỗi)`, 'error');
        setDatConTro((n) => n + 1);
      }
      load(true);
    } catch (e) {
      show(e.message || 'Xác nhận chạy thất bại', 'error');
    } finally {
      setBusy(false);
    }
  };

  // TRẢ VỀ KỸ THUẬT (chờ chạy): hủy lệnh + phần in quay về READY; lý do BẮT BUỘC.
  const doTraVeKyThuat = async () => {
    if (!traVe) return;
    const lyDo = traVeReason.trim();
    if (!lyDo) { show('Nhập lý do trả về Kỹ thuật', 'error'); return; }
    setBusy(true);
    try {
      // Dòng gom code phần (13/10/2026) = nhiều lệnh của CÙNG phần in ⇒ trả về mọi lệnh (tuần tự).
      const ds = lenhCuaDong(traVe);
      let d = {};
      for (const l of ds) {
        // eslint-disable-next-line no-await-in-loop
        d = (await traVeKyThuatSanXuat(l.id, lyDo)).data || {};
      }
      show(`Đã trả về Kỹ thuật${ds.length > 1 ? ` ${fmtNum(ds.length)} lệnh` : ''} — ${fmtNum(d.phan_in || 1)} phần in quay lại READY`);
      setTraVe(null); setTraVeReason('');
      load();
    } catch (e) {
      show(e.message || 'Trả về Kỹ thuật thất bại', 'error');
    } finally {
      setBusy(false);
    }
  };

  // LỆNH GOM SET → tách 1 dòng / PHẦN IN; cột mức lệnh `merge`. Lệnh lẫn SỐ LƯỢNG + BỔ SUNG (26/11/2026 — vd đợt bổ sung
  //   cộng thẳng vào lệnh đang chạy) ⇒ 2 dòng con SL / BS, cột Đã in · Tem theo từng dòng con (`dongConSlBs`).
  const subRows = (r) => (r.phan_in_list && r.phan_in_list.length > 1
    ? r.phan_in_list.map((p, i) => ({ ...p, __sub: true, __thu: i }))
    : dongConSlBs(r, 'CHAY'));

  const runCols = [
    // Ô tích (selection — DataTable vẽ ở dòng đầu bản ghi, chặn click mở panel): gom lệnh để "Mở (N)" chung.
    { key: 'chon', selection: true,
      header: (
        <input type="checkbox" className="h-4 w-4 cursor-pointer accent-primary" aria-label="Chọn tất cả dòng đang hiện"
          ref={(el) => { if (el) el.indeterminate = tichMotPhanRun; }}
          checked={tichHetRun} disabled={!bangRun.length} onChange={doiTichTatCaRun} />
      ),
      render: (r) => (
      <input type="checkbox" className="h-4 w-4 cursor-pointer accent-primary" aria-label="Chọn để mở chung"
        checked={daTichDong(r)} onChange={() => doiTichRun(r)} />
    ) },
    { key: 'ten_khach_hang', header: 'Khách hàng', className: 'font-medium text-ink', render: (r) => (
      <span>{r.ten_khach_hang || '—'}<SlBsBadge loai={loaiBadgeSlBs(r, 'CHAY')} /></span>
    ) },
    { key: 'ma_don_hang', header: 'Đơn hàng', render: (r) => r.ma_don_hang || '—' },
    // Dòng gom (cùng code phần + cùng máy) hiện y như 1 phần in — KHÔNG badge "Gom N lệnh" / "Gộp đợt" (21/10/2026,
    //   người dùng chốt). Chỉ giữ badge GOM SET (lệnh nhiều phần in khác nhau).
    { key: 'ma_hang', header: 'Mã hàng', render: (r) => (
      <div>
        <div className="text-ink">{r.ma_hang || '—'}</div>
        {!r.__sub && Number(r.so_phan_in) > 1 && <GomBadge soDotVai={r.so_dot_vai} soPhanIn={r.so_phan_in} />}
      </div>
    ) },
    // Mig 126: nhãn công đoạn (In kiếng / In / Ép ủi) + Logo cạnh code phần.
    { key: 'ma_phan', header: 'Code phần', render: (r) => (
      <CodePhanCongDoan ma={r.ma_phan} luong={r.luong_sx} gd={r.giai_doan} pa={r.phuong_an_in} hienLogo />
    ) },
    { key: 'mau_vai', header: 'Màu vải', render: (r) => r.mau_vai || '—' },
    { key: 'kich_vai', header: 'Kích vải', render: (r) => r.kich_vai || '—' },
    { key: 'kich_phim', header: 'Kích phim', render: (r) => r.kich_phim || '—' },
    { key: 'ma_chuyen', header: 'Chuyền', merge: true },
    { key: 'nha_gia_cong', header: 'Nhà gia công', merge: true, render: (r) => r.nha_gia_cong || '—' },
    { key: 'ngay_ke_hoach', header: 'Ngày SX KH', merge: true, render: (r) => fmtDate(r.ngay_ke_hoach) },
    { key: 'tg_bd', header: 'Xác nhận chạy', merge: true,
      render: (r) => (r.tg_bd ? new Date(r.tg_bd).toLocaleString('vi-VN') : '—') },
    // Dòng gom: đã in / SL release = TỔNG các lệnh, 1 con số (không tách "a + b"). KHÔNG `merge` (26/11/2026): dòng con SL /
    //   BS mỗi dòng 1 số (đã in phần BS = SL bổ sung của tem); dòng con gom set (cùng 1 lệnh) chỉ ghi ở dòng đầu.
    { key: 'printed', header: 'Đã in', className: 'text-right tabular-nums',
      render: (r) => (r.__sub && r.__thu > 0 ? '' : `${fmtNum(r.printed)} / ${fmtNum(r.target)}`) },
    { key: 'so_tem', header: 'Tem', className: 'text-right', render: (r) => (r.__sub && r.__thu > 0 ? '' : r.so_tem) },
    { key: 'tt', header: 'Trạng thái', merge: true, render: (r) => (
      <div>
        {r.dang_ngung ? <Badge tone="danger">Đang ngừng</Badge> : <Badge tone="success">Đang chạy</Badge>}
        <HanSxDangChay r={r} />
      </div>
    ) },
    { key: 'actions', header: '', className: 'text-right whitespace-nowrap', merge: true, render: (r) =>
      <Button chiXemOk variant="secondary" className="!px-2 !py-0.5 !text-[11px] 2xl:!text-xs" onClick={() => moDong(r)}>Mở</Button> },
  ];

  return (
    <div>
      {/* ⚠⚠ BỐ CỤC 29/10/2026 (người dùng: "tối ưu không gian — đầu trang chỉ 3 hàng, bảng Đang chạy nhiều chỗ hơn"):
            hàng 1 = ô tìm + Chờ chạy + Danh sách & theo dõi, THẲNG HÀNG dải sĩ số (portal vào hàng breadcrumb của
            `ModuleLayout` qua `HangDau`) · hàng 2 = tiêu đề "Xác nhận chạy" + thanh Đang chạy (Nghẽn · Tem của tôi ·
            2 ô ngày · Bộ lọc · Excel) · hàng 3 = chip khu chuyền 1 hàng. Nút / chữ nhỏ ở laptop, lớn dần ở PC (2xl). */}
      <HangDau>
        <div className="relative min-w-0 flex-1 md:max-w-md 2xl:max-w-lg">
          <Icon name="search" size={15} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-soft" />
          <input ref={oTim.ref} value={search} onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); quetRun(e.currentTarget.value); } }}
            placeholder="Quét mã vạch rồi Enter để chọn — gõ để tìm code phần, mã hàng, màu/kích, đơn..."
            className="h-8 w-full rounded-control border border-line bg-surface pl-8 pr-2 text-base outline-none focus:border-primary focus:ring-4 focus:ring-primary/10 md:text-xs 2xl:h-9 2xl:text-sm" />
        </div>
        <Button chiXemOk icon="list" className={NUT_GON} onClick={() => setChoChayOpen(true)}>
          Chờ chạy ({fmtNum(soDongChoChay)})
        </Button>
        <MenuNut gon nhan="Danh sách & theo dõi" nhom={[
          { ten: 'Danh sách', muc: [
            // Danh sách release CỦA SẢN XUẤT (26/10/2026) — mẫu "DANH SÁCH RELEASE BÀN …" theo khu + chuyền thêm.
            { ten: 'Danh sách release', icon: 'file-spreadsheet', chiXemOk: true, onClick: () => setDsReleaseOpen(true) },
            // Lịch sử Chạy hoàn tất (28/10/2026) — lọc barcode đầy đủ, mở lại phiếu (lý do bắt buộc).
            { ten: 'Lịch sử hoàn tất', icon: 'history', chiXemOk: true, onClick: () => setLichSuHtOpen(true) },
            // Danh sách finish (29/10/2026 — chuyển từ màn OQC sang đây, cùng modal `quality/components/FinishListModal`).
            // ⚠ Chỉ CHƯA finish (mig 140) — đã finish xem ở module Finish.
            { ten: 'Danh sách chưa finish', icon: 'file-spreadsheet', chiXemOk: true, onClick: () => setFinishOpen(true) },
          ] },
          { ten: 'Theo dõi', muc: [
            can('PROD_MONITOR') && { ten: 'Theo dõi chuyền', icon: 'activity', chiXemOk: true, onClick: () => setMoTrang('theo-doi-chuyen') },
            can('XEPHOI') && { ten: 'Xe phơi', icon: 'truck', chiXemOk: true, onClick: () => setMoTrang('xe-phoi') },
          ] },
        ]} />
      </HangDau>

      {/* Hàng 2: tiêu đề + thanh Đang chạy (Nghẽn · Tem của tôi) — "Vừa quét" chen giữa, tự co · bộ lọc của bảng (phải). */}
      <div className="mb-2 flex flex-col gap-2 md:flex-row md:flex-wrap md:items-center xl:flex-nowrap">
        <div className="flex min-w-0 flex-wrap items-center gap-2 xl:shrink-0 xl:flex-nowrap">
          <h1 className="whitespace-nowrap text-base font-bold text-ink lg:text-[17px] 2xl:text-xl">Xác nhận chạy</h1>
          <span className="hidden h-5 w-px bg-line md:block" />
          <h3 className="whitespace-nowrap text-xs font-semibold text-ink 2xl:text-sm">
            Đang chạy ({soDongRun}{soDongRun !== soDongRunTatCa ? `/${soDongRunTatCa}` : ''})
          </h3>
          {/* Nghẽn gộp Đang chạy + Chờ chạy. Hiện ở MỌI chip (01/10/2026 — gỡ luật ẩn ở "Tất cả" của 26/09);
              đếm đúng chip đang đứng, modal mở sẵn chip đó. */}
          <NghenButton rows={locTheoChip(rowsNghen)} trangThai={(r) => statusLenh(r.lenh_id)}
            onClick={() => setNghenOpen(true)} className={NUT_GON} />
          <Button chiXemOk variant="secondary" icon="printer" className={NUT_GON} onClick={() => setTemCuaToiOpen(true)}>Tem của tôi</Button>
        </div>
        <VuaQuet ket={vuaQuet} className="min-w-0 !py-1 !text-xs md:flex-1" />
        {/* Điện thoại: 1 dải cuộn ngang (lịch ngày nổi `fixed` nên không bị dải cắt). */}
        <div className="-mx-1 flex items-center gap-2 overflow-x-auto px-1 pb-1 max-md:[&>*]:shrink-0 md:mx-0 md:ml-auto md:overflow-visible md:px-0 md:pb-0 xl:shrink-0">
          <DateRangePicker gon value={ngayXnRun} onChange={setNgayXnRun} placeholder="Ngày xác nhận chạy" />
          <DateRangePicker gon value={ngayRun} onChange={setNgayRun} placeholder="Ngày SX kế hoạch" />
          <Button chiXemOk variant={showFilter || hasFilter ? 'secondary' : 'ghost'} icon="filter" className={NUT_GON}
            onClick={() => setShowFilter((v) => !v)}>
            Bộ lọc{hasFilter ? ' ●' : ''}
          </Button>
          <Button chiXemOk variant="secondary" icon="download" className={NUT_GON} onClick={doExcelRunning} disabled={!runFilteredGoc.length}>
            Excel ({runFilteredGoc.length})
          </Button>
        </div>
      </div>
      {showFilter && <LocLenhPanel loc={filters} setLoc={setFilters} chuyen={chuyen} />}

      <ChipTabs gon tabs={LOAI_TABS} value={loai} counts={countChip} onChange={setLoai} />
      {daChonRun.length > 0 && (
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-control border border-primary/30 bg-primary/5 px-3 py-1">
          <span className="text-xs text-ink 2xl:text-sm">Đã chọn <b>{fmtNum(daChonRun.length)}</b> lệnh</span>
          <div className="flex flex-wrap gap-2">
            <Button chiXemOk variant="ghost" className={NUT_GON} onClick={() => { setChonRun([]); oTim.datConTro(); }}>Bỏ chọn</Button>
            <Button chiXemOk icon="eye" className={NUT_GON} onClick={moDaChon}>Mở ({fmtNum(daChonRun.length)})</Button>
          </div>
        </div>
      )}
      <DataTable gon columns={runCols} rows={bangRun} loading={loading} rowKey="_khoa" sttStart={0}
        subRows={subRows}
        rowClassName={(r) => lenhCuaDong(r).map((l) => slaRowClass(statusLenh(l.lenh_id))).find(Boolean)
          || slaRowClass(evalSla(r.tg_vao, r.sla_phut, r.canh_bao_truoc_phut).status)
          || (daTichDong(r) ? 'bg-primary/5' : '')}
        onRowClick={moDong} emptyText="Không có lệnh đang chạy" />

      <ChoChayModal open={choChayOpen} onClose={() => setChoChayOpen(false)} rows={candidates} loading={loading}
        chuyen={chuyen} canRun={canRun} statusLenh={statusLenh}
        onConfirm={openConfirm} onTraVe={(r) => { setTraVeReason(''); setTraVe(r); }}
        onTraVeGn={(r) => setGnLenh(r)}
        chon={chon} setChon={setChon} loiChay={loiChay} onToast={show} onChayNhieu={moChayNhieu}
        datConTro={datConTro} />

      {/* Xác nhận chạy NHIỀU lệnh (từ modal Chờ chạy) — chuyền thực tế mặc định = chuyền kế hoạch, đổi được từng lệnh */}
      <Modal open={!!xnNhieu} onClose={dongChayNhieu} size="xl" title={`Xác nhận chạy ${fmtNum((xnNhieu || []).length)} lệnh`}
        footer={<>
          <Button chiXemOk variant="ghost" onClick={dongChayNhieu}>Hủy</Button>
          <Button onClick={doStartNhieu} loading={busy}
            disabled={!(xnNhieu || []).length || (xnNhieu || []).some((r) => !chuyenNhieu[r.id])}>
            Bắt đầu chạy ({fmtNum((xnNhieu || []).length)})
          </Button>
        </>}>
        {xnNhieu && (
          <div className="overflow-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-ink-soft">
                  <th className="px-2 py-2 text-right">STT</th>
                  <th className="px-2 py-2">Mã lệnh</th>
                  <th className="px-2 py-2">Code phần · Mã hàng</th>
                  <th className="px-2 py-2 text-right">SL release</th>
                  <th className="px-2 py-2">Ngày SX KH</th>
                  <th className="px-2 py-2">Chuyền thực tế</th>
                </tr>
              </thead>
              <tbody>
                {xnNhieu.map((r, i) => (
                  <tr key={r.id} className={`border-b border-line/70 ${slaRowClass(statusLenh(r.id))}`}>
                    <td className="px-2 py-1.5 text-right tabular-nums text-ink-soft">{i + 1}</td>
                    <td className="px-2 py-1.5 font-medium text-ink">{r.ma_lenh_san_xuat}</td>
                    <td className="px-2 py-1.5">
                      <div className="text-ink">{r.phan_list || r.ma_phan || '—'}</div>
                      <div className="text-xs text-ink-soft">{[r.ma_hang, r.mau_vai, r.kich_vai].filter(Boolean).join(' · ')}</div>
                    </td>
                    <td className="px-2 py-1.5 text-right tabular-nums">{fmtNum(r.so_luong_release)}</td>
                    <td className="px-2 py-1.5">{fmtDate(r.ngay_ke_hoach)}</td>
                    <td className="px-2 py-1.5">
                      <div className="min-w-[10rem]">
                        <Select value={chuyenNhieu[r.id] || ''} onChange={(e) => setChuyenNhieu((m) => ({ ...m, [r.id]: e.target.value }))}>
                          <option value="">— Chọn chuyền —</option>
                          {(chuyen || []).map((c) => <option key={c.id} value={c.id}>{c.ten_chuyen || c.ma_chuyen}</option>)}
                        </Select>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Modal>

      {/* Dòng gom nhiều lệnh cùng code phần ⇒ không gửi `lenhId`: phạm vi = mọi đợt chưa vào sản xuất của phần in. */}
      <TraVeGnModal open={!!gnLenh} onClose={() => setGnLenh(null)} nguon="CHO_CHAY"
        lenhId={lenhCuaDong(gnLenh).length > 1 ? undefined : gnLenh?.id}
        phanIn={dsPhanInCuaLenh(gnLenh)[0] || null} dsPhanIn={dsPhanInCuaLenh(gnLenh)}
        ungVien={ungVienTuLenh(candidates)} onToast={(m, t) => show(m, t)} onDone={() => load(true)} />

      {/* Xác nhận thông tin chạy + chọn chuyền thực tế */}
      <Modal open={!!confirmRun} onClose={() => setConfirmRun(null)} title="Xác nhận thông tin chạy"
        footer={<>
          <Button chiXemOk variant="ghost" onClick={() => setConfirmRun(null)}>Hủy</Button>
          <Button onClick={doStart} loading={busy} disabled={!runChuyenId}>Bắt đầu chạy</Button>
        </>}>
        {confirmRun && (
          <div className="space-y-3">
            <div className="rounded-control bg-surface-muted px-3 py-2 text-sm text-ink-soft">
              <div><b className="text-ink">{confirmRun.ten_khach_hang}</b> · {confirmRun.ma_don_hang}</div>
              <div>{confirmRun.ma_hang} · {confirmRun.mau_vai} · {confirmRun.kich_vai}/{confirmRun.kich_phim}</div>
              <div>Code phần: {confirmRun.ma_phan || '—'} · SL release: <b className="text-ink">{fmtNum(confirmRun.so_luong_release)}</b></div>
            </div>
            <Field label="Chuyền thực tế" required hint="Kế thừa chuyền kế hoạch — đổi nếu chạy chuyền khác">
              <ChuyenPicker chuyen={chuyen} value={runChuyenId} onChange={setRunChuyenId} />
            </Field>
          </div>
        )}
      </Modal>

      {/* Trả về Kỹ thuật — lý do bắt buộc (hiện lại ở màn READY / QC READY) */}
      <Modal open={!!traVe} onClose={() => setTraVe(null)} size="sm"
        title={`Trả về Kỹ thuật — ${traVe?.ma_lenh_san_xuat || ''}`}
        footer={<>
          <Button chiXemOk variant="ghost" onClick={() => setTraVe(null)}>Hủy</Button>
          <Button variant="danger" onClick={doTraVeKyThuat} loading={busy} disabled={!traVeReason.trim()}>
            Xác nhận trả về
          </Button>
        </>}>
        {traVe && (
          <div className="space-y-3">
            <div className="rounded-control bg-surface-muted px-3 py-2 text-sm text-ink-soft">
              <div><b className="text-ink">{traVe.ten_khach_hang}</b> · {traVe.ma_don_hang}</div>
              <div>{traVe.ma_hang} · {traVe.mau_vai} · {traVe.kich_vai}/{traVe.kich_phim}</div>
              <div>Code phần: {traVe.ma_phan || '—'} · SL release: <b className="text-ink">{fmtNum(traVe.so_luong_release)}</b></div>
            </div>
            <p className="rounded-control border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-700 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300">
              Lệnh sẽ bị <b>HỦY</b>, phần in quay lại <b>READY</b>: hủy xác nhận Khuôn/Film/Mực + QC,
              kỹ thuật phải làm lại rồi Kế hoạch Release 1 lần nữa. Lý do sẽ hiện ở màn Chuẩn bị kỹ thuật.
              {Number(traVe.da_in_truoc) > 0 && (
                <> <b className="text-danger">Toàn bộ {fmtNum(traVe.da_in_truoc)} đã in trước đó (tem + phiếu) cũng bị hủy theo.</b></>
              )}
            </p>
            <Field label="Lý do trả về" required>
              <Textarea rows={3} value={traVeReason} onChange={(e) => setTraVeReason(e.target.value)}
                placeholder="Vì sao trả về kỹ thuật (vd: sai film, khuôn chưa đạt...)" />
            </Field>
          </div>
        )}
      </Modal>

      {dsReleaseOpen && <DsReleaseSxModal open onClose={() => setDsReleaseOpen(false)} />}
      {finishOpen && <FinishListModal open nguon="SX" chiCheDo="CHUA" onClose={() => { setFinishOpen(false); oTim.datConTro(); }} />}
      {lichSuHtOpen && <LichSuHoanTatModal open onClose={() => setLichSuHtOpen(false)} show={show} onDaMoLai={() => load(true)} />}
      {temCuaToiOpen && <TemCuaToiModal open onClose={() => { setTemCuaToiOpen(false); oTim.datConTro(); }} show={show} />}
      {selNhieu && <RunNhieuPanel lenhIds={selNhieu} onClose={() => { setSelNhieu(null); oTim.datConTro(); }}
        onChanged={() => load(true)} onMoLenh={(id) => { setSelNhieu(null); moLenh(id); }}
        truocXacNhan={(ids) => hoiLyDoNghen(rowsNghen.filter((r) => ids.includes(r.lenh_id)))} />}
      {sel && <RunPanel lenhId={sel} phan={selPhan} onClose={() => { setSel(null); setSelPhan(null); oTim.datConTro(); }} onChanged={load}
        truocXacNhan={() => hoiLyDoNghen(rowsNghen.filter((r) => r.lenh_id === sel))} />}
      {/* Modal TOÀN MÀN HÌNH của 2 trang cũ — chỉ dựng component khi mở (2 trang có vòng tự làm mới 10–15s). */}
      {/* 21/10/2026: thêm "Tổng nhà máy" + "Theo tổ" NGANG HÀNG tiêu đề (người dùng chốt) — màn cũ giữ nguyên ở
          "Chuyền đang chạy". */}
      <Modal open={moTrang === 'theo-doi-chuyen'} onClose={dongTrang} size="full" canhTren={8}
        title={(
          <span className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <span className="whitespace-nowrap">Theo dõi chuyền in</span>
            <span className="inline-flex rounded-full border border-line bg-surface-muted p-0.5 text-sm font-medium">
              {CHE_DO_THEO_DOI.map(([v, ten]) => (
                <button key={v} type="button" onClick={() => setCheDoTheoDoi(v)}
                  className={`rounded-full px-3 py-1 ${cheDoTheoDoi === v ? 'bg-primary text-white' : 'text-ink-soft hover:text-ink'}`}>
                  {ten}
                </button>
              ))}
            </span>
            <span ref={setKheTheoDoi} className="flex min-w-0 flex-wrap items-center gap-2" />
          </span>
        )}>
        {moTrang === 'theo-doi-chuyen' && (cheDoTheoDoi === 'chuyen'
          ? <TheoDoiChuyenPage khe={kheTheoDoi} />
          : <TheoDoiTo cheDo={cheDoTheoDoi} onCheDo={setCheDoTheoDoi} khe={kheTheoDoi} />)}
      </Modal>
      <Modal open={moTrang === 'xe-phoi'} onClose={dongTrang} size="full" canhTren={8} title="Tình trạng xe phơi">
        {moTrang === 'xe-phoi' && <XePhoiPage />}
      </Modal>

      <NghenListModal open={nghenOpen} onClose={() => setNghenOpen(false)}
        tenMan="Xác nhận chạy" rows={rowsNghen} trangThai={(r) => statusLenh(r.lenh_id)} tenFile="nghen-xac-nhan-chay"
        maTrang="SX_CHO_CHAY" thoiGian={(r) => tgLenh(r.lenh_id)}
        chipTabs={LOAI_TABS} chipMacDinh={loai} hopChip={hopChipChuyen} />
      {lyDoNghenModal}
      <Toast toast={toast} />
    </div>
  );
}
