import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import NghenListModal, { NghenButton } from '../../../components/common/NghenListModal';
import TraVeListModal, { TraVeListButton, TRA_VE_THEO_MAN } from '../../../components/common/TraVeListModal';
import useSiSoLoc from '../../../hooks/useSiSoLoc';
import taiHetTrang, { LIMIT_TAI_LON } from '../../../utils/taiHetTrang';
import Toolbar from '../../../components/common/Toolbar';
import MenuNut from '../../../components/common/MenuNut';
import Pagination from '../../../components/common/Pagination';
import FieldFilters, { FilterToggle, filterRows } from '../../../components/common/FieldFilters';
import Badge from '../../../components/common/Badge';
import TraVeBadge from '../../../components/common/TraVeBadge';
import TraVeFilter from '../../../components/common/TraVeFilter';
import { locTraVe } from '../../../utils/traVeNgay';
import Button from '../../../components/common/Button';
import Modal from '../../../components/common/Modal';
import SidePanel from '../../../components/common/SidePanel';
import Toast from '../../../components/common/Toast';
import Icon from '../../../components/common/Icon';
import Spinner from '../../../components/common/Spinner';
import HistoryPanel from '../../../components/common/HistoryPanel';
import DonePanel from '../../../components/common/DonePanel';
import { Field, Input, Textarea } from '../../../components/common/controls';
import ChuyenPicker from '../../../components/common/ChuyenPicker';
import CanhBaoGiaCong from '../components/CanhBaoGiaCong';
import { laChuyenGiaCong, tenChuyen } from '../utils/chuyenGiaCong';
import TimeSelect from '../../../components/common/TimeSelect';
import ThoInField from '../components/ThoInField';
import DinhMucField, { chuanDinhMuc } from '../components/DinhMucField';
import ScanCollectModal from '../../../components/common/ScanCollectModal';
import TraVeGnModal, { ungVienGn } from '../../../components/common/TraVeGnModal';
import LoaiDotVaiBadge from '../components/LoaiDotVaiBadge';
import ReleaseListModal from '../components/ReleaseListModal';
import TinhChatInCell from '../../../components/common/TinhChatInCell';
import PhuongAnInBadge from '../../../components/common/PhuongAnInBadge';
import PhuongAnInCell from '../../../components/common/PhuongAnInCell';
import usePermissions from '../../../hooks/usePermissions';
import useToast from '../../../hooks/useToast';
import useSocketReload from '../../../hooks/useSocketReload';
import useNghenMap from '../../../hooks/useNghenMap';
import useLyDoNghen from '../../../hooks/useLyDoNghen';
import { slaRowClass } from '../../../utils/sla';
import {
  listRelease1Candidates, createRelease1, listChuyen, release1History,
  release1Done, release1TraVeKyThuat, listRelease1TestRunTraVe, xacNhanLaiRelease1,
} from '../../../services/planningService';
import { khopNhieu } from '../../../utils/timKiem';
import { listUserOptions } from '../../../services/userService';
import { fmtNum, fmtDate } from '../../../utils/format';
import exportCheckpointExcel, { COT_DOT_VAI, moTaBoLoc } from '../../../utils/exportCheckpointExcel';
// Chip lọc theo PHƯƠNG ÁN IN — nhãn dựng từ `PHUONG_AN_IN` nên không bao giờ lệch với badge.
import { PAIN_TABS, hopChipPain, nhanChipPain, demChipPain } from '../../../components/common/PhuongAnInBadge';
import ChipTabs from '../../../components/common/ChipTabs';
import { gomDotCungCodePhan, dotIdsCuaDong, slaCuaDong, rowKey } from '../utils/gomDotRelease1';
// Luồng theo tính chất in (mig 126): phần in 2 công đoạn có dòng ÉP ỦI riêng nằm ngay dưới dòng in · Logo bỏ Test Run.
import CongDoanBadge from '../../../components/common/CongDoanBadge';
import CodePhanCongDoan from '../../../components/common/CodePhanCongDoan';
import { laEp, laLogo, nhanCongDoan, epChoLapSau, tenCdEp, kiengCuaDong, LUONG_3CD } from '../../../utils/luongSanXuat';

// Dòng ép ủi chưa Ready: có Kế hoạch tạm theo công đoạn (mig 128, BE gắn `ep_tam_duoc`) ⇒ lưu KH tạm như dòng in — lập
//   phần nào trước cũng được; chưa chạy mig ⇒ khóa ô tích như cũ.
const khoaChon = epChoLapSau;

const dateOffsetStr = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

function SelectAllCheckbox({ checked, indeterminate, onChange }) {
  const ref = useRef(null);
  useEffect(() => { if (ref.current) ref.current.indeterminate = indeterminate; }, [indeterminate]);
  return (
    <input ref={ref} type="checkbox" checked={checked} onChange={onChange}
      className="h-4 w-4 rounded border-line text-primary focus:ring-primary" />
  );
}

// Khóa lý do nghẽn (mig 106) — màn đếm theo ĐỢT VẢI.
const KHOA_NGHEN = (r) => ({ phan_in_id: r.phan_in_id, dot_vai_ve_id: r.dot_vai_id, ma: r.ma_phan });

const TH = 'sticky top-0 z-20 bg-surface-muted px-4 py-3 text-xs font-semibold uppercase tracking-wide text-ink-soft';
const TD = 'px-4 py-3 align-middle';

const FILTER_FIELDS = [
  { key: 'codePhan', label: 'Code phần', col: 'ma_phan' }, { key: 'khach', label: 'Khách hàng', col: 'ten_khach_hang' },
  { key: 'don', label: 'Đơn hàng', col: 'ma_don_hang' }, { key: 'maHang', label: 'Mã hàng', col: 'ma_hang' },
  { key: 'mauVai', label: 'Màu vải', col: 'mau_vai' }, { key: 'kichVai', label: 'Kích vải', col: 'kich_vai' },
  { key: 'kichPhim', label: 'Kích phim', col: 'kich_phim' },
];

// Các ô dữ liệu chung cho cả row lẻ lẫn member của set.
// BTP KHÁC KẾ HOẠCH (mig 120, 28/10/2026): in BTP nhiều đầu tấm vải ở các kế hoạch khác nhau ⇒ đợt release được
// số đầu × SL vải, ở lại Release 1 sau mỗi đầu. 29/10/2026: mỗi lần tích BTP lúc release = THÊM 1 ĐẦU (in 3, 4 đầu…).
// Đầu đang lập = gương BE `utils/btpKhacKh.js dauDangLap`.
const soDauBtp = (r) => Math.max(1, Number(r.so_dau_btp) || (r.btp_khac_kh ? 2 : 1));
const dauBtp = (r) => {
  const sl = Number(r.so_luong_vai_ve) || 0;
  return sl > 0 ? Math.min(soDauBtp(r), Math.floor((Number(r.da_release) || 0) / sl) + 1) : 1;
};
const dotBtp = (r) => (r?._dots || (r ? [r] : [])).find((d) => soDauBtp(d) > 1) || null;
function BtpBadge({ r }) {
  const d = dotBtp(r);
  if (!d) return null;
  return (
    <span title={`In BTP ${soDauBtp(d)} đầu tấm vải ở các kế hoạch khác nhau — đợt được lập kế hoạch ${soDauBtp(d)} lần`}>
      <Badge tone="info">BTP khác KH · đầu {dauBtp(d)}/{soDauBtp(d)}</Badge>
    </span>
  );
}
// Ô tích ở form release — tích = THÊM 1 ĐẦU sau lần release này (tích ở lần 2 ⇒ đầu 3…). `dauDangLap` = chữ "đầu k/N"
//   khi đợt đã là BTP. Bỏ đầu thừa ở Lập lại kế hoạch / Sửa kế hoạch / Hệ thống › BTP khác kế hoạch.
function BtpKhacKhField({ checked, onChange, dauDangLap }) {
  return (
    <label className="mt-3 flex items-start gap-2 rounded-control border border-line px-3 py-2 text-sm">
      <input type="checkbox" className="mt-0.5 h-4 w-4 accent-primary" checked={!!checked}
        onChange={(e) => onChange(e.target.checked)} />
      <span>
        <b className="text-ink">BTP khác KH{dauDangLap ? ` — đang lập ${dauDangLap}` : ''}</b>
        <span className="block text-xs text-ink-soft">
          Tích = thêm 1 đầu tấm vải (như thêm 1 đợt vải): release xong, phần in vẫn ở lại Release 1 để lập kế hoạch đầu kế tiếp
        </span>
      </span>
    </label>
  );
}
const chuDauDangLap = (ds) => {
  const d = (ds || []).find((x) => soDauBtp(x) > 1);
  return d ? `đầu ${dauBtp(d)}/${soDauBtp(d)}` : '';
};

// Quyền đổi phương án in ở Release 1 (10/11/2026) — gương BE `utils/duyet.js LOAI_DUYET.DOI_PHUONG_AN_IN.quyenGui` + quyền duyệt.
const QUYEN_DOI_PAIN = ['RELEASE1', 'READY_KHUON', 'READY_FILM', 'READY_MUC', 'READY_QC', 'PA_IN_APPROVE'];

// `pa` = { coQuyen, show, onChanged } — ô ↻ đổi phương án in (Bàn → Robot → Máy → Logo → Ép), cùng `PhuongAnInCell` của READY.
function DataCells({ r, pa }) {
  return (
    <>
      <td className={`${TD} font-medium text-ink`}>
        <div className="leading-tight">
          <div className="font-medium text-ink">{r.ten_khach_hang || '—'}</div>
          <div className="text-xs text-ink-soft">{r.ma_don_hang || '—'}</div>
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-1">
          {r.qc_done ? <Badge tone="success">Đã Ready</Badge>
            : epChoLapSau(r) ? <span title="Phần ép ủi chỉ lập kế hoạch được khi đợt vải đã Ready (không lưu Kế hoạch tạm)"><Badge tone="warning">Chờ Ready — ép ủi lập sau</Badge></span>
              : <Badge tone="warning">Chờ Ready → KH tạm</Badge>}
          {r._dots && r._dots.length > 1 && (
            <Badge tone="info" title="Các đợt vải cùng code phần được gom — release ra 1 lệnh, SL = tổng">Gom {r._dots.length} đợt</Badge>
          )}
          <BtpBadge r={r} />
          {/* Badge nhóm gom set — chỉ để BIẾT, KHÔNG còn ràng buộc release chung (chốt 15/08/2026). */}
          {r.ma_set && (
            <Badge tone="info" title="Thuộc gom set — vẫn release riêng từng phần in được">
              {r.ma_set}
            </Badge>
          )}
        </div>
        {(r.tra_ve || r.tra_ve_ly_do) && <div className="mt-1"><TraVeBadge data={r.tra_ve || r.tra_ve_ly_do} label="Bị Test Run trả về" nguon="Test Run (QA)" /></div>}
      </td>
      {/* BADGE CÔNG ĐOẠN dưới mã hàng (01/12/2026, người dùng: "1 code phần có nhiều hơn 1 công đoạn thì cho badge để biết dòng
          đó của công đoạn nào") — bảng chính trước chỉ có badge ở khối Test Run trả về / panel. Phần in 2 công đoạn ⇒ "In" /
          "In kiếng" / "Ép" / "Logo" theo dòng; 1 công đoạn Logo / In kiếng ⇒ badge của nó (`hienLogo`); in thường ⇒ không vẽ. */}
      <td className={TD}>
        <div className="leading-tight">
          <div>{r.ma_hang || '—'}</div>
          <CongDoanBadge luong={r.luong_sx} gd={r.giai_doan} pa={r.phuong_an_in} kieng={kiengCuaDong(r)} hienLogo className="mt-1" />
        </div>
      </td>
      <td className={TD}>
        <div className="leading-tight">
          <div className="text-ink">{r.mau_vai || '—'}</div>
          {r.mau_in && <div className="text-xs text-ink-soft">Mực: {r.mau_in}</div>}
          <div className="text-xs text-ink-soft">{[r.kich_vai, r.kich_phim].filter(Boolean).join(' · ') || '—'}</div>
        </div>
      </td>
      <td className={TD}><TinhChatInCell value={r.tinh_chat_in} /></td>
      {/* Dòng ÉP ỦI: phương án in luôn là Ép (BE `luongSanXuat.paCongDoanSql`) — không có ↻ (đổi PA hồ sơ ở dòng in). */}
      <td className={TD}>
        {pa && !laEp(r) ? (
          <PhuongAnInCell value={r.phuong_an_in} hsktId={r.hskt_id} barcode={r.barcode_hskt}
            disabled={!pa.coQuyen} show={pa.show} onChanged={pa.onChanged} />
        ) : <PhuongAnInBadge value={r.phuong_an_in} />}
      </td>
      <td className={TD}><LoaiDotVaiBadge value={r.loai_dot_vai} /></td>
      <td className={TD}>{r.nha_gia_cong || '—'}</td>
      <td className={`${TD} text-right tabular-nums whitespace-nowrap`}>
        <b className="text-ink">{fmtNum(r.so_luong_vai_ve)}</b><span className="text-ink-soft"> / {fmtNum(r.so_luong_don_hang)}</span>
      </td>
      <td className={`${TD} text-right tabular-nums font-medium text-primary`}>
        {fmtNum(r.con_release ?? r.so_luong_vai_ve)}
        {/* Dòng gom nhiều đợt cùng code phần (18/10/2026) — số từng đợt bên dưới. */}
        {r._dots && r._dots.length > 1 && (
          <div className="text-[11px] font-normal text-ink-soft">
            {r._dots.map((d) => fmtNum(d.con_release ?? d.so_luong_vai_ve)).join(' + ')}
          </div>
        )}
      </td>
      <td className={TD}>{fmtDate(r.ngay_vai_ve)}</td>
      <td className={TD}>{fmtDate(r.han_giao_hang)}</td>
    </>
  );
}

// Giờ 'HH:MM' của 1 mốc đã lưu (đổ sẵn vào TimeSelect khi xác nhận lại lệnh bị Test Run trả về).
const gioCua = (v) => {
  if (!v) return '';
  const d = new Date(v); if (Number.isNaN(d.getTime())) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};
const ngayCua = (v) => {
  if (!v) return '';
  const d = new Date(v); if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export default function Release1Page() {
  const { toast, show } = useToast();
  const [searchParams] = useSearchParams();
  const [rows, setRows] = useState([]);
  // LỆNH BỊ TEST RUN TRẢ VỀ KẾ HOẠCH (07/10/2026) — giữ lệnh; 1 dòng / lệnh × đợt vải. Khối riêng ĐẦU màn, KHÔNG
  //   trộn vào bảng đợt vải (đợt đã release đủ, không chọn/release được như dòng thường).
  const [tvRows, setTvRows] = useState([]);
  const [tvDetail, setTvDetail] = useState(null);
  const [tvForm, setTvForm] = useState({ chuyenId: '', ngayKeHoach: '', gioBd: '', gioKt: '', thoIn: '' });
  const [nghenOpen, setNghenOpen] = useState(false); // modal "Danh sách nghẽn"
  const [dsTraVeOpen, setDsTraVeOpen] = useState(false); // modal "Danh sách trả về" (25/09/2026)
  const [loading, setLoading] = useState(true);
  // `?q=` — bấm thông báo "Test Run trả về Kế hoạch" mở sẵn ô tìm code phần.
  const [search, setSearch] = useState(() => searchParams.get('q') || '');
  // ⚠ ĐÃ BỎ state `page` (phân trang SERVER): trang này tải-hết rồi phân trang ở CLIENT bằng `cpage`.
  //   Gửi `page` lên API chỉ tổ nhảy sang lô 200 dòng khác; đổi từ khóa tìm kiếm thì `cpage` đã tự
  //   về 1 nhờ effect theo `viewRowsGom.length`.
  const { statusDot, tgDot } = useNghenMap();
  const { hoiLyDoNghen, lyDoNghenModal } = useLyDoNghen({
    maTrang: 'KH_RELEASE1', trangThai: (r) => statusDot(r.dot_vai_id), khoa: KHOA_NGHEN, thoiGian: (r) => tgDot(r.dot_vai_id),
  });
  const [selected, setSelected] = useState({});      // dot_vai_id -> row
  const [loaiPain, setLoaiPain] = useState('');      // chip lọc theo phương án in ('' = tất cả)
  const [chuyen, setChuyen] = useState([]);
  const [histOpen, setHistOpen] = useState(false);
  const [doneOpen, setDoneOpen] = useState(false);
  const [releaseListOpen, setReleaseListOpen] = useState(false); // modal "Danh sách release" (dùng chung với Tạo đợt SX)
  const [onlyReturned, setOnlyReturned] = useState(false); // lọc đợt vải bị QC trả về
  // Khoảng NGÀY TRẢ VỀ (chỉ dùng khi `onlyReturned`) — rỗng = mọi ngày. Luật ở `utils/traVeNgay`.
  const [traVeRange, setTraVeRange] = useState({ from: '', to: '' });
  const [showReady, setShowReady] = useState(false); // lọc: hiện đợt "Đã Ready" (qc_done) — mặc định KHÔNG tick (hiện tất cả)
  const [showWait, setShowWait] = useState(false);   // lọc: hiện đợt "Chờ Ready" (chưa QC) — mặc định KHÔNG tick (hiện tất cả)
  const [filters, setFilters] = useState({});

  // Dải "Theo dõi" (sĩ số) bám ô tìm + panel lọc + chip PHƯƠNG ÁN IN của màn này.
  // ⚠ `phuongAnIn` phải gửi cả giá trị `'0'` (Chưa xác định) — đó là chip THẬT, không phải "rỗng".
  // ⚠ Gửi cả 3 ô tích của màn: "Chỉ hiện phần bị trả về" (+ khoảng ngày trả về) và cặp
  //   "Đã Ready / Chờ Ready". Tick CẢ HAI ô tình trạng = không lọc (đúng hành vi trên bảng).
  useSiSoLoc({
    timKiem: search,
    ...filters,
    phuongAnIn: loaiPain,
    biTraVe: onlyReturned ? '1' : '',
    daReady: showReady ? '1' : '',
    choReady: showWait ? '1' : '',
    ...(onlyReturned && (traVeRange.from || traVeRange.to)
      ? { loaiNgay: 'NGAY_TRA_VE', ngayTu: traVeRange.from, ngayDen: traVeRange.to } : {}),
  });

  const [showFilters, setShowFilters] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);
  const [cpage, setCpage] = useState(1);             // phân trang CLIENT (chọn-tất-cả vẫn spanning mọi trang)

  const [detail, setDetail] = useState(null);        // row lẻ đang xem
  const [form, setForm] = useState({ chuyenId: '', soLuongRelease: '', ngayKeHoach: '', gioBd: '', gioKt: '', thoIn: '', dinhMuc: '', btp: false });
  const [releaseOpen, setReleaseOpen] = useState(false); // modal release gộp
  const [relForm, setRelForm] = useState({ chuyenId: '', ngayKeHoach: '', gioBd: '', gioKt: '', thoIn: '', dinhMuc: '', btp: false });
  const [users, setUsers] = useState([]);            // tài khoản cho ô "Thợ in" (mig 111)
  const [saving, setSaving] = useState(false);
  const [traVeOpen, setTraVeOpen] = useState(false);     // modal "Trả về Kỹ thuật" (lý do bắt buộc)
  const [gnOpen, setGnOpen] = useState(false);           // modal "Trả về GN" (thông tin phần in sai)
  const [traVeReason, setTraVeReason] = useState('');

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      // Tải-hết để quét/tích khớp mọi đợt vải + lọc client trọn vẹn (mirror Release 2).
      // ⚠ ĐÃ BỎ `listReleaseSets`: đợt vải trong gom set nay hiện thành DÒNG LẺ ngay trong danh sách
      //   này (backend bỏ điều kiện loại chúng ra) ⇒ gọi thêm API set sẽ làm hàng hiện ĐÚP.
      // ⚠⚠ PHẢI đi qua `taiHetTrang`: `limit: 500` cũ bị `getPaging` cắt còn 200 mà không báo gì —
      //   xem sự cố Test Run - QA 19/08/2026 (658 lệnh, màn chỉ thấy 200).
      // Khối "Test Run trả về" tải SONG SONG; lỗi thì để rỗng — không làm hỏng bảng chính.
      const [{ items, total, thieu }, tv] = await Promise.all([
        taiHetTrang((p) => listRelease1Candidates({ search, ...p }), { limit: LIMIT_TAI_LON }),
        listRelease1TestRunTraVe().then((r) => r.data || []).catch(() => null),
      ]);
      setRows(items);
      if (tv) setTvRows(tv);
      if (thieu) show(`Chỉ tải được ${items.length}/${total} đợt vải — hãy thu hẹp bằng ô tìm kiếm`, 'error');
    } catch (e) {
      if (!silent) show(e.message || 'Lỗi tải', 'error');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [search, show]);
  // Ô ↻ phương án in: đổi xong tải lại NGẦM (đổi 1 HSKT là đổi mọi phần in dùng chung hồ sơ).
  const { can } = usePermissions();
  const paProps = { coQuyen: can(...QUYEN_DOI_PAIN), show, onChanged: () => load(true) };

  useEffect(() => { listChuyen().then((r) => setChuyen(r.data)).catch(() => {}); }, []);
  // `/users/options` chỉ cần đăng nhập (không đòi USER_VIEW). Lỗi ⇒ ô Thợ in vẫn gõ tay được.
  useEffect(() => { listUserOptions({ limit: 500 }).then((r) => setUsers(r.data || [])).catch(() => {}); }, []);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);
  // Tự tải lại khi trạm trước xác nhận (tránh màn để lâu → dữ liệu cũ).
  // ⚠ Tải NGẦM khi có sự kiện realtime: `load(true)` bỏ qua `setLoading(true)` (bảng không bị
  // thay bằng spinner) và KHÔNG xóa dòng đang tích. Nhiều sự kiện trong 400ms gộp thành 1 lần tải.
  useSocketReload(['ready:confirmed', 'workflow:updated'], () => load(true));

  // Nghẽn đếm theo ĐỢT VẢI ⇒ chỉ dòng in (dòng ép ủi cùng đợt mang cùng đồng hồ — đếm là đôi). Đợt 1 công đoạn (kiếng ủi:
  //   `cong_doan_dot` — 16/11/2026) chỉ có 1 dòng ⇒ tính cả dòng ép.
  const rowsIn = useMemo(() => rows.filter((r) => !laEp(r) || r.cong_doan_dot), [rows]);
  const soDotTong = useMemo(() => new Set(rows.map((r) => r.dot_vai_id)).size, [rows]);
  const activeCount = Object.values(filters).filter(Boolean).length;
  // Lọc theo tình trạng Ready: cả 2 tick (hoặc cùng bỏ) = hiện tất cả; chỉ 1 tick = lọc theo tick đó.
  const readyPass = (isReady) => (showReady === showWait) || (showReady ? isReady : !isReady);

  // ⚠⚠ ĐÃ BỎ HẲN `viewSets` — không còn 2 đường hiển thị (đợt lẻ ↔ dòng SET) nữa, chỉ còn MỘT danh
  // sách đợt vải. Nhờ vậy hết luôn cả họ lỗi cũ "sửa bộ lọc/tìm kiếm/cột một bên thì bên kia lệch"
  // (fix 2026-08-08 từng phải vá riêng cho set).
  const viewRows = useMemo(() => {
    let base = onlyReturned ? locTraVe(rows, traVeRange) : rows;
    if (loaiPain) base = base.filter((r) => hopChipPain(r, loaiPain));
    return filterRows(base, filters, FILTER_FIELDS).filter((r) => readyPass(!!r.qc_done));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onlyReturned, traVeRange, rows, filters, showReady, showWait, loaiPain]);
  const soDotHien = useMemo(() => new Set(viewRows.map((r) => r.dot_vai_id)).size, [viewRows]);

  // ⚠ Đếm chip tính trên tập TRƯỚC khi lọc chip (nhưng SAU các bộ lọc khác) — bấm 1 chip mà các chip
  //   còn lại về 0 thì không còn biết chỗ khác có bao nhiêu hàng.
  const countPain = useMemo(() => {
    const base = onlyReturned ? locTraVe(rows, traVeRange) : rows;
    return demChipPain(filterRows(base, filters, FILTER_FIELDS).filter((r) => readyPass(!!r.qc_done)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onlyReturned, traVeRange, rows, filters, showReady, showWait]);

  // Khối "Test Run trả về" theo CÙNG ô tìm + bộ lọc trường + chip phương án in của trang (không theo ô tích tình
  // trạng Ready / "chỉ bị trả về" — các dòng này luôn là hàng bị trả về, đã Ready).
  const tvView = useMemo(() => {
    let base = tvRows.filter((r) => khopNhieu([r.ma_phan, r.ten_khach_hang, r.ma_hang, r.mau_vai, r.kich_vai,
      r.kich_phim, r.ma_dot_vai, r.ma_lenh_san_xuat, r.ma_don_hang], search));
    if (loaiPain) base = base.filter((r) => hopChipPain(r, loaiPain));
    return filterRows(base, filters, FILTER_FIELDS);
  }, [tvRows, search, loaiPain, filters]);

  const openTvDetail = (r) => {
    setTvDetail(r);
    setTvForm({
      chuyenId: r.chuyen_id || '', ngayKeHoach: ngayCua(r.ngay_ke_hoach),
      gioBd: gioCua(r.tg_bd_kh), gioKt: gioCua(r.tg_kt_kh), thoIn: r.tho_in_kh || '',
    });
  };
  // Xác nhận lại Release 1 cho lệnh bị Test Run trả về: GIỮ lệnh; backend LUÔN chạy như 1 lần Lập kế hoạch lại
  //   (audit REPLAN + báo ERP kế hoạch lệnh — 08/10/2026), kể cả khi không đổi gì.
  const doXacNhanLai = async () => {
    if (!tvDetail) return;
    if (!(await hoiLyDoNghen([tvDetail]))) return; // mig 106
    setSaving(true);
    try {
      const mkTs = (gio) => (tvForm.ngayKeHoach && gio ? `${tvForm.ngayKeHoach}T${gio}:00` : null);
      const res = await xacNhanLaiRelease1(tvDetail.lenh_id, {
        chuyenId: tvForm.chuyenId || null, ngayKeHoach: tvForm.ngayKeHoach || null,
        tgBdKh: mkTs(tvForm.gioBd), tgKtKh: mkTs(tvForm.gioKt), thoIn: tvForm.thoIn || null,
      });
      const veMan = res?.data?.trang_thai === 'GIA_CONG' ? 'chuyển sang Gia công' : 'quay về Test Run';
      show(`Đã xác nhận lại ${res?.data?.ma_lenh || ''} — lệnh ${veMan}${res?.data?.doi_ke_hoach ? ' (đã cập nhật kế hoạch)' : ''}`
        + ` · đã lập lại kế hoạch + báo ERP${canhBaoThoIn(res)}`);
      setTvDetail(null);
      load(true);
    } catch (e) {
      show(e.message || 'Xác nhận lại thất bại', 'error');
    } finally { setSaving(false); }
  };

  // GOM TẠI CHỖ các đợt vải cùng gom set: giữ NGUYÊN vị trí của thành viên đầu tiên rồi kéo các
  // thành viên còn lại xuống ngay dưới ⇒ nhìn thành 1 khối liền mạch mà KHÔNG đẩy set lên đầu bảng.
  // ⚠ Cố ý không sort theo `ma_set`: bài học 2026-07-29 ở màn QC READY — đẩy set lên đầu làm trang 1
  //   toàn hàng chưa đủ điều kiện, người dùng tưởng mất cột checkbox.
  // ⚠ 18/10/2026: TRƯỚC khi gom tại chỗ theo gom set, các đợt CÙNG code phần được gom thành 1 DÒNG
  //   (`utils/gomDotRelease1.js`) — mỗi dòng mang `_dots` (mọi đợt) + `_key`; release dòng ⇒ BE gộp 1 lệnh.
  const viewRowsGom = useMemo(() => {
    const dong = gomDotCungCodePhan(viewRows);
    const daRa = new Set();
    const out = [];
    dong.forEach((r) => {
      if (daRa.has(r._key)) return;
      out.push(r); daRa.add(r._key);
      if (!r.ma_set) return;
      dong.forEach((x) => {
        if (!daRa.has(x._key) && x.ma_set === r.ma_set) { out.push(x); daRa.add(x._key); }
      });
    });
    return out;
  }, [viewRows]);

  // Xuất Excel: TOÀN BỘ đợt vải sau bộ lọc (trang phân trang client nên `viewRowsGom` đã là
  // "hết mọi trang"). Cột "Gom set" giữ lại để vẫn biết đợt nào vốn định in chung. Excel giữ 1 dòng / ĐỢT VẢI.
  const doExcel = () => exportCheckpointExcel({
    cols: [{ header: 'Gom set', width: 12, value: (r) => r.ma_set || '' },
      { header: 'Công đoạn', width: 11, value: (r) => nhanCongDoan(r.luong_sx, r.giai_doan, r.phuong_an_in, kiengCuaDong(r)) || (laLogo(r.luong_sx) ? tenCdEp(r.phuong_an_in) : r.luong_sx === 'KIENG_KHONG_EP' ? 'In kiếng' : '') },
      ...COT_DOT_VAI],
    rows: viewRowsGom.flatMap((g) => g._dots || [g]),
    title: 'Release 1 — chờ release',
    fileName: 'release-1',
    moTaLoc: moTaBoLoc({
      'tìm kiếm': search, 'chỉ bị trả về': onlyReturned ? 'có' : '',
      'đã Ready': showReady ? 'có' : '', 'chờ Ready': showWait ? 'có' : '',
      'phương án in': nhanChipPain(loaiPain), ...filters,
    }),
  });

  // Phân trang CLIENT — mỗi đợt vải = 1 "mục" (không còn khối SET gộp nhiều dòng).
  // Chọn-tất-cả (toggleAll) vẫn thao tác trên TOÀN BỘ viewRowsGom nên chọn được mọi trang.
  const PAGE_SIZE = 20;
  const totalCPages = Math.max(1, Math.ceil(viewRowsGom.length / PAGE_SIZE));
  const safePage = Math.min(Math.max(cpage, 1), totalCPages);
  useEffect(() => { setCpage(1); }, [viewRowsGom.length]);
  const pageItems = viewRowsGom.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const sttBase = (safePage - 1) * PAGE_SIZE;

  const looseList = useMemo(() => Object.values(selected), [selected]);
  const tongVai = useMemo(() => looseList.reduce((s, r) => s + (Number(r.so_luong_vai_ve) || 0), 0), [looseList]);
  const totalSel = looseList.length;

  // ⚠ Mig 126: khóa chọn = `rowKey` (đợt + công đoạn) — dòng in và dòng ép ủi của cùng đợt chọn riêng được.
  const toggle = (row) => {
    if (khoaChon(row)) return;
    setSelected((s) => {
      const next = { ...s };
      const k = rowKey(row);
      if (next[k]) delete next[k]; else next[k] = row;
      return next;
    });
  };
  // Dòng gom (nhiều đợt cùng code phần): tích = tích MỌI đợt của dòng; "đã tích" khi mọi đợt đã tích.
  const dongDaChon = (g) => (g._dots || [g]).every((d) => selected[rowKey(d)]);
  const toggleDong = (g) => setSelected((s) => {
    const n = { ...s };
    const ds = (g._dots || [g]).filter((d) => !khoaChon(d));
    if (!ds.length) return n;
    if (ds.every((d) => n[rowKey(d)])) ds.forEach((d) => delete n[rowKey(d)]);
    else ds.forEach((d) => { n[rowKey(d)] = d; });
    return n;
  });
  // Chọn tất cả ở header = chọn MỌI đợt vải ĐANG HIỂN THỊ (sau lọc), spanning tất cả trang phân trang
  // — không chỉ trang hiện tại. Dòng ép ủi chưa Ready không chọn được (bỏ qua).
  const dotDangHien = useMemo(() => viewRowsGom.flatMap((g) => g._dots || [g]).filter((r) => !khoaChon(r)), [viewRowsGom]);
  const allChecked = dotDangHien.length > 0 && dotDangHien.every((r) => selected[rowKey(r)]);
  const someChecked = dotDangHien.some((r) => selected[rowKey(r)]);
  const toggleAll = () => {
    if (allChecked) setSelected((s) => { const n = { ...s }; dotDangHien.forEach((r) => delete n[rowKey(r)]); return n; });
    else setSelected((s) => { const n = { ...s }; dotDangHien.forEach((r) => { n[rowKey(r)] = r; }); return n; });
  };

  // ⚠ Panel nay LUÔN là panel thao tác đầy đủ (có nút Release + form chuyền/SL/ngày), kể cả với đợt
  //   vải thuộc gom set — trước đây đợt trong set mở ra panel CHỈ XEM vì phải release chung cả set.
  // `row` có thể là DÒNG GOM nhiều đợt (18/10/2026) — SL mặc định = tổng còn release; release ⇒ 1 lệnh.
  const openDetail = (row) => {
    setDetail(row);
    // Mặc định release phần CÒN LẠI (SL vải về − đã release); release theo số lượng, giữ phần còn.
    setForm({ chuyenId: chuyen[0]?.id || '', soLuongRelease: String(row.con_release ?? row.so_luong_vai_ve ?? ''), ngayKeHoach: dateOffsetStr(1), gioBd: '', gioKt: '', thoIn: '', dinhMuc: '', btp: false });
  };
  // Backend chưa chạy mig 111 ⇒ release vẫn xong nhưng thợ in không được lưu — nói rõ thay vì im lặng.
  const canhBaoThoIn = (res) => (res?.data?.tho_in_chua_luu ? ' · CHƯA lưu thợ in (hệ thống chưa cập nhật cơ sở dữ liệu)' : '')
    + (res?.data?.btp_chua_luu ? ' · CHƯA lưu "BTP khác KH" (hệ thống chưa cập nhật cơ sở dữ liệu)' : '')
    + (res?.data?.btp_khac_kh ? ' · BTP khác KH: phần in ở lại Release 1 để lập kế hoạch đầu kế tiếp' : '');

  // Release 1 phần in lẻ (từ side panel chi tiết)
  // ⚠ CHỐT BẤM ĐÚP (21/10/2026): `saving` chỉ khóa nút SAU khi React vẽ lại (và sau `await hoiLyDoNghen`) ⇒ bấm đúp
  //   nhanh là 2 lượt release cùng đi (prod: 17 đợt bị release gấp đôi, 2 lệnh cách nhau ~0,1 s). Ref chặn ngay cú
  //   thứ 2; backend cũng khóa đợt trong transaction (`planning.service kiemLaiConReleaseTx`).
  const dangGui = useRef(false);
  const submitRelease = async (dotVaiIds, ep = false) => {
    if (dangGui.current) return;
    dangGui.current = true;
    try {
      await submitReleaseLoi(dotVaiIds, ep);
    } finally { dangGui.current = false; }
  };
  // `ep` (mig 126) = dòng đang mở là phần ÉP ỦI ⇒ gửi `dotVaiIdsEp` (lệnh ép, sức chứa riêng).
  const submitReleaseLoi = async (dotVaiIds, ep) => {
    // Đợt vải quá SLA ⇒ nhập lý do nghẽn trước khi release (mig 106).
    if (!(await hoiLyDoNghen(rows.filter((r) => dotVaiIds.includes(r.dot_vai_id) && laEp(r) === ep)))) return;
    setSaving(true);
    try {
      // Giờ BD/KT (HH:MM) ghép với ngày kế hoạch → timestamp, y hệt màn Tạo đợt sản xuất.
      const mkTs = (gio) => (form.ngayKeHoach && gio ? `${form.ngayKeHoach}T${gio}:00` : null);
      const res = await createRelease1({
        ...(ep ? { dotVaiIdsEp: dotVaiIds } : { dotVaiIds }), chuyenId: form.chuyenId,
        soLuongRelease: form.soLuongRelease ? Number(form.soLuongRelease) : null,
        ngayKeHoach: form.ngayKeHoach || null,
        tgBdKh: mkTs(form.gioBd), tgKtKh: mkTs(form.gioKt),
        thoIn: form.thoIn || null,
        dinhMuc: chuanDinhMuc(form.dinhMuc),
        btpKhacKh: !ep && !!form.btp,
      });
      const tam = res?.data?.ke_hoach_tam_count || 0;
      const tamMsg = tam > 0 ? ` · ${tam} phần chưa Ready → lưu Kế hoạch tạm` : '';
      if (res?.data?.chi_tam) show(`${tam} phần chưa Ready → đã lưu Kế hoạch tạm (xác nhận lại khi Ready xong)${canhBaoThoIn(res)}`, 'success');
      else {
        // 27/10/2026: mọi lệnh qua Test Run (BE không còn tự bỏ test) — chỉ chuyền gia công đi thẳng Gia công,
        //   phần in Logo (mig 126) + phần ép ủi (11/11/2026) vào thẳng Chờ chạy (BE `luongSanXuat.boQuaTestRun`).
        const chinh = res?.data?.gia_cong ? `Đã Release 1${ep ? ' phần ép ủi' : ''} — lệnh vào Kế hoạch › Gia công`
          : ep ? 'Đã Release 1 phần ép ủi — lệnh ép vào thẳng Chờ chạy (không qua Test Run)'
            : (res?.data?.skipped_test_count || 0) > 0 ? 'Đã Release 1 — hàng Logo vào thẳng Chờ chạy (không qua Test Run)'
              : 'Đã Release 1 — lệnh vào Test Run';
        show(chinh + tamMsg + canhBaoThoIn(res));
      }
      setSelected((s) => { const n = { ...s }; dotVaiIds.forEach((id) => delete n[ep ? `${id}|EP` : id]); return n; });
      setDetail(null);
      load();
    } catch (e) {
      show(e.message || 'Release thất bại', 'error');
    } finally { setSaving(false); }
  };

  // Trả đợt vải ở Release 1 ngược về Kỹ thuật (mở lại READY) — lý do BẮT BUỘC, nhập trong modal
  // (không dùng window.prompt) và hiện lại ở màn READY để kỹ thuật biết vì sao phải làm lại.
  const doTraVeKyThuat = async () => {
    if (!detail) return;
    const lyDo = traVeReason.trim();
    if (!lyDo) { show('Nhập lý do trả về Kỹ thuật', 'error'); return; }
    setSaving(true);
    try {
      await release1TraVeKyThuat({ dotVaiId: detail.dot_vai_id, lyDo, ...(laEp(detail) ? { giaiDoan: 'EP_UI' } : {}) });
      show('Đã trả về Kỹ thuật — phần in quay lại READY');
      setTraVeOpen(false); setTraVeReason('');
      setDetail(null);
      load();
    } catch (e) {
      show(e.message || 'Trả về Kỹ thuật thất bại', 'error');
    } finally { setSaving(false); }
  };

  const openReleaseAll = () => {
    setRelForm({ chuyenId: chuyen[0]?.id || '', ngayKeHoach: dateOffsetStr(1), gioBd: '', gioKt: '', thoIn: '', dinhMuc: '', btp: false });
    setReleaseOpen(true);
  };

  // Release gộp: MỖI ĐỢT VẢI → 1 lệnh riêng (kể cả đợt thuộc gom set — chốt 15/08/2026).
  // Đợt chưa Ready thì backend tự lưu Kế hoạch tạm thay vì tạo lệnh (`createRelease1` tách 2 nhánh).
  const doReleaseAll = async () => {
    if (dangGui.current) return; // chốt bấm đúp — xem `dangGui`
    dangGui.current = true;
    try {
      await doReleaseAllLoi();
    } finally { dangGui.current = false; }
  };
  const doReleaseAllLoi = async () => {
    if (!(await hoiLyDoNghen(looseList))) return; // mig 106
    setSaving(true);
    try {
      const mkTsR = (gio) => (relForm.ngayKeHoach && gio ? `${relForm.ngayKeHoach}T${gio}:00` : null);
      // Mig 126: dòng ép ủi ⇒ `dotVaiIdsEp` (BE chạy phần in trước, phần ép sau; ép lỗi không hỏng phần in).
      const ids = looseList.filter((r) => !laEp(r)).map((r) => r.dot_vai_id);
      const idsEp = looseList.filter((r) => laEp(r) && !epChoLapSau(r)).map((r) => r.dot_vai_id);
      const res = await createRelease1({
        dotVaiIds: ids, dotVaiIdsEp: idsEp,
        chuyenId: relForm.chuyenId, soLuongRelease: null, ngayKeHoach: relForm.ngayKeHoach || null,
        tgBdKh: mkTsR(relForm.gioBd), tgKtKh: mkTsR(relForm.gioKt),
        thoIn: relForm.thoIn || null,
        dinhMuc: chuanDinhMuc(relForm.dinhMuc),
        btpKhacKh: !!relForm.btp,
      });
      const tam = res?.data?.ke_hoach_tam_count || 0;
      const daTao = res?.data?.created_count || 0;
      const soDot = res?.data?.so_dot_vai || daTao;
      const soEp = res?.data?.ep_count || 0;
      const epChoChay = res?.data?.ep_cho_chay_count || 0;
      const logo = ids.length ? (res?.data?.skipped_test_count || 0) : 0;
      show(`Đã tạo ${daTao} lệnh${soDot > daTao ? ` (gom ${soDot} đợt vải cùng code phần)` : ''}`
        + `${soEp > 0 ? ` · trong đó ${soEp} lệnh ép ủi${epChoChay > 0 ? ' (vào thẳng Chờ chạy)' : ''}` : ''}${logo > 0 ? ` · ${logo} lệnh Logo vào thẳng Chờ chạy` : ''}`
        + `${tam > 0 ? ` · ${tam} đợt chưa Ready → lưu Kế hoạch tạm` : ''}${canhBaoThoIn(res)}`
        + `${res?.data?.ep_loi ? ` · PHẦN ÉP ỦI LỖI: ${res.data.ep_loi}` : ''}`, res?.data?.ep_loi ? 'error' : 'success');
      setSelected({}); setReleaseOpen(false);
      load();
    } catch (e) {
      show(e.message || 'Release thất bại', 'error');
    } finally { setSaving(false); }
  };

  const colCount = 13; // +1 "Tính chất in", +1 "Phương án in", +1 "Nhà gia công" (mig 072)

  return (
    <div>
      <Toolbar title="Release 1" subtitle="Phần in đã READY — chọn đợt vải/set & chuyền để release"
        search={search} onSearch={setSearch}
        searchPlaceholder="Tìm code phần, mã hàng, màu, kích...">
        <Button variant="secondary" icon="scan-line" onClick={() => setScanOpen(true)}>Quét QR code phần</Button>
        <TraVeFilter checked={onlyReturned} onChecked={setOnlyReturned}
          range={traVeRange} onRange={setTraVeRange} label="Chỉ hiện phần bị trả về" />
        <span className="flex items-center gap-2 rounded-control border border-line px-2 py-1 text-xs text-ink-soft">
          <span className="font-medium">Tình trạng:</span>
          <label className="flex items-center gap-1"><input type="checkbox" checked={showReady} onChange={(e) => setShowReady(e.target.checked)} />Đã Ready</label>
          <label className="flex items-center gap-1"><input type="checkbox" checked={showWait} onChange={(e) => setShowWait(e.target.checked)} />Chờ Ready</label>
        </span>
        <FilterToggle open={showFilters} count={activeCount} onClick={() => setShowFilters((v) => !v)} />
        {/* Laptop/PC (từ `md`) giữ NGUYÊN dãy nút cũ (29/10/2026, người dùng chốt); điện thoại gom vào menu "Thêm".
            Danh sách release = cùng modal với màn "Gom đợt vải". */}
        <span className="hidden md:contents">
          <Button chiXemOk variant="secondary" icon="list" onClick={() => setReleaseListOpen(true)}>Danh sách release</Button>
          <Button chiXemOk variant="secondary" icon="download" onClick={doExcel}
            disabled={!viewRowsGom.length}>Excel</Button>
        </span>
        <NghenButton rows={rowsIn} trangThai={(r) => statusDot(r.dot_vai_id)} onClick={() => setNghenOpen(true)} />
        <span className="hidden md:contents">
          <TraVeListButton onClick={() => setDsTraVeOpen(true)} />
          <Button chiXemOk variant="ghost" icon="check-circle" onClick={() => setDoneOpen(true)}>Đã hoàn thành</Button>
          <Button chiXemOk variant="ghost" icon="history" onClick={() => setHistOpen(true)}>Lịch sử</Button>
        </span>
        <MenuNut className="md:hidden" nhom={[
          { muc: [
            { ten: 'Danh sách release', icon: 'list', chiXemOk: true, onClick: () => setReleaseListOpen(true) },
            { ten: 'Danh sách trả về', icon: 'undo', chiXemOk: true, onClick: () => setDsTraVeOpen(true) },
            { ten: 'Đã hoàn thành', icon: 'check-circle', chiXemOk: true, onClick: () => setDoneOpen(true) },
            { ten: 'Lịch sử', icon: 'history', chiXemOk: true, onClick: () => setHistOpen(true) },
          ] },
          { muc: [{ ten: 'Xuất Excel', icon: 'download', chiXemOk: true, ghi: viewRowsGom.length, disabled: !viewRowsGom.length, onClick: doExcel }] },
        ]} />
        {/* Mig 126: dòng ép ủi cùng `dot_vai_id` với dòng in ⇒ đếm đợt vải KHÔNG TRÙNG, không lấy `meta.total` (số dòng). */}
        <Badge tone="info">{activeCount || loaiPain ? `${soDotHien}/` : ''}{soDotTong} đợt vải · {viewRowsGom.length} dòng</Badge>
      </Toolbar>

      <ChipTabs tabs={PAIN_TABS} value={loaiPain} counts={countPain} onChange={setLoaiPain} />

      <FieldFilters fields={FILTER_FIELDS} values={filters} onField={(k, v) => setFilters((f) => ({ ...f, [k]: v }))} onClear={() => setFilters({})} open={showFilters} />

      {/* LỆNH BỊ TEST RUN TRẢ VỀ KẾ HOẠCH (07/10/2026) — lệnh được GIỮ; bấm dòng để xác nhận lại Release 1. */}
      {tvView.length > 0 && (
        <div className="card mb-3 overflow-hidden border-rose-200 dark:border-rose-900/60">
          <div className="flex items-center gap-2 border-b border-rose-200 bg-rose-50 px-4 py-2 text-sm font-semibold text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
            <Icon name="undo" size={15} /> Test Run trả về ({tvView.length})
          </div>
          <div className="max-h-72 overflow-auto">
            <table className="w-full min-w-[1000px] text-[13px] lg:text-sm">
              <thead>
                <tr className="border-b border-line bg-surface-muted/60 text-left">
                  {['Lệnh', 'Khách hàng · Đơn hàng', 'Mã hàng', 'Code phần', 'Màu · Kích (vải/phim)', 'Phương án in', 'Chuyền', 'Ngày KH', 'SL', 'Trả về'].map((h) => (
                    <th key={h} className={`${TH} ${h === 'SL' ? 'text-right' : ''}`}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {tvView.map((r) => (
                  <tr key={r._key} onClick={() => openTvDetail(r)}
                    className={`cursor-pointer border-b border-line/70 transition hover:bg-surface-muted/40 ${slaRowClass(statusDot(r.dot_vai_id))}`}>
                    <td className={`${TD} font-medium text-ink`}>{r.ma_lenh_san_xuat}</td>
                    <td className={TD}>
                      <div className="leading-tight">
                        <div className="font-medium text-ink">{r.ten_khach_hang || '—'}</div>
                        <div className="text-xs text-ink-soft">{r.ma_don_hang || '—'}</div>
                      </div>
                    </td>
                    <td className={TD}>{r.ma_hang || '—'}</td>
                    <td className={TD}><CodePhanCongDoan ma={r.ma_phan} luong={r.luong_sx} gd={r.giai_doan} pa={r.phuong_an_in} hienLogo muiTen={false} /></td>
                    <td className={TD}>
                      <div className="leading-tight">
                        <div className="text-ink">{r.mau_vai || '—'}</div>
          {r.mau_in && <div className="text-xs text-ink-soft">Mực: {r.mau_in}</div>}
                        <div className="text-xs text-ink-soft">{[r.kich_vai, r.kich_phim].filter(Boolean).join(' · ') || '—'}</div>
                      </div>
                    </td>
                    <td className={TD}><PhuongAnInBadge value={r.phuong_an_in} /></td>
                    <td className={TD}>{r.ten_chuyen || r.ma_chuyen || '—'}</td>
                    <td className={TD}>{fmtDate(r.ngay_ke_hoach)}</td>
                    <td className={`${TD} text-right tabular-nums`}>{fmtNum(r.sl_release_dot)}</td>
                    <td className={TD}><TraVeBadge data={r.tra_ve} label="Test Run trả về" nguon="Test Run (QA)" /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="card overflow-hidden">
        <div className="overflow-auto max-h-[calc(100vh-13rem)]">
          <table className="w-full min-w-[1000px] text-[13px] lg:text-sm">
            <thead>
              <tr className="border-b border-line bg-surface-muted/60 text-left">
                <th className={`${TH} w-10`}>
                  <SelectAllCheckbox checked={allChecked} indeterminate={!allChecked && someChecked} onChange={toggleAll} />
                </th>
                <th className={`${TH} w-12 text-right`}>STT</th>
                <th className={TH}>Khách hàng · Đơn hàng</th>
                <th className={TH}>Mã hàng</th>
                <th className={TH}>Màu · Kích (vải/phim)</th>
                <th className={TH}>Tính chất in</th>
                <th className={TH}>Phương án in</th>
                <th className={TH}>Loại đợt vải</th>
                {/* Nhà gia công (ERP NGC, mig 072) — theo ĐỢT NHẬN VẢI. */}
                <th className={TH}>Nhà gia công</th>
                <th className={`${TH} text-right`}>SL vải về / đơn</th>
                <th className={`${TH} text-right`}>Còn release</th>
                <th className={TH}>Ngày nhận vải</th>
                <th className={TH}>Hạn giao</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={colCount} className="px-4 py-12 text-center text-ink-soft"><Spinner size={22} className="mx-auto" /></td></tr>
              ) : viewRowsGom.length === 0 ? (
                <tr><td colSpan={colCount} className="px-4 py-12 text-center text-ink-soft">
                  {loaiPain
                    ? `Không có đợt vải nào thuộc phương án in "${nhanChipPain(loaiPain)}"`
                    : 'Không có đợt vải nào sẵn sàng Release 1'}
                </td></tr>
              ) : (
                pageItems.map((r, idx) => {
                  const stt = sttBase + idx + 1;
                  // Các đợt cùng gom set nằm liền nhau (gom tại chỗ) ⇒ kẻ VIỀN TRÁI xanh cho cả khối
                  // để nhìn ra nhóm. ⚠ Dùng `border-l`, KHÔNG đổi nền — nền dành cho màu cảnh báo SLA.
                  const truoc = pageItems[idx - 1];
                  const sau = pageItems[idx + 1];
                  const dauKhoi = r.ma_set && truoc?.ma_set !== r.ma_set;
                  const cuoiKhoi = r.ma_set && sau?.ma_set !== r.ma_set;
                  // Mig 126: dòng ép ủi nằm ngay dưới dòng in cùng phần in ⇒ nối bằng "↳" + viền trái cam (không đổi nền —
                  //   nền dành cho màu SLA).
                  const noiCap = laEp(r) && truoc && truoc.phan_in_id === r.phan_in_id;
                  const khoa = (r._dots || [r]).every(khoaChon);
                  return (
                    <tr key={r._key} onClick={() => openDetail(r)}
                      className={`cursor-pointer border-b transition hover:bg-surface-muted/40
                        ${cuoiKhoi || !r.ma_set ? 'border-line/70' : 'border-transparent'}
                        ${r.ma_set ? 'border-l-[3px] border-l-primary/60' : laEp(r) ? 'border-l-[3px] border-l-orange-300' : ''}
                        ${slaRowClass(slaCuaDong(r, statusDot))}`}>
                      {/* Ô CHỌN: chặn ở cấp <td> (không chỉ trên <input>) — bấm vào phần đệm quanh
                          checkbox trước đây vẫn mở SidePanel. */}
                      <td className={TD} onClick={(e) => e.stopPropagation()}>
                        <input type="checkbox" checked={!khoa && dongDaChon(r)} disabled={khoa}
                          title={khoa ? 'Phần ép ủi chỉ lập kế hoạch được khi đợt vải đã Ready' : undefined}
                          onChange={() => toggleDong(r)}
                          className="h-4 w-4 rounded border-line text-primary focus:ring-primary disabled:opacity-40" />
                      </td>
                      <td className={`${TD} text-right tabular-nums text-ink-soft`}>
                        {noiCap && <span className="mr-1 text-orange-500" title="Phần ép ủi của phần in ở dòng trên">↳</span>}{stt}
                        {dauKhoi && (
                          <span className="mt-1 flex items-center justify-end gap-0.5 text-[10px] font-medium text-primary">
                            <Icon name="package" size={11} /> set
                          </span>
                        )}
                      </td>
                      <DataCells r={r} pa={paProps} />
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
      <Pagination page={safePage} totalPages={totalCPages} total={viewRowsGom.length} onPage={setCpage} />

      {/* Thanh "Đã chọn" GHIM CỐ ĐỊNH (fixed) ở đáy màn hình — luôn thấy dù bảng dài hay đang cuộn.
          · desktop: cách đáy 5px · dưới lg: nâng lên trên BottomNav (nav fixed z-40, lg:hidden)
          · z-30 để KHÔNG đè Modal/SidePanel (Headless UI z-50) và không che BottomNav
          · căn giữa + rộng theo nội dung ⇒ không phủ lên Sidebar bên trái */}
      {totalSel > 0 && (
        <>
          <div className="h-20 lg:h-16" aria-hidden="true" />{/* chừa chỗ để thanh không che phân trang */}
          <div className="fixed bottom-[4.75rem] left-1/2 z-30 flex max-w-[95vw] -translate-x-1/2 flex-wrap items-center justify-between gap-x-6 gap-y-2 rounded-card border border-line bg-surface px-5 py-3 shadow-card-hover lg:bottom-[5px]">
            <span className="text-sm text-ink">
              Đã chọn <b>{looseList.length}</b> đợt vải (SL {fmtNum(tongVai)})
            </span>
            <div className="flex gap-2">
              <Button chiXemOk variant="ghost" onClick={() => setSelected({})}>Bỏ chọn</Button>
              <Button onClick={openReleaseAll}>Release ({totalSel})</Button>
            </div>
          </div>
        </>
      )}

      {/* Modal release nhiều đợt — MỖI ĐỢT 1 LỆNH RIÊNG (kể cả đợt thuộc gom set). */}
      <Modal
        open={releaseOpen}
        onClose={() => setReleaseOpen(false)}
        title="Release 1"
        footer={
          <>
            <Button chiXemOk variant="ghost" onClick={() => setReleaseOpen(false)}>Hủy</Button>
            <Button onClick={doReleaseAll} loading={saving} disabled={!relForm.chuyenId}>
              {laChuyenGiaCong(chuyen, relForm.chuyenId) ? `Release vào Gia công (${looseList.length})` : 'Xác nhận Release'}
            </Button>
          </>
        }
      >
        <div className="mb-3 rounded-control bg-surface-muted px-3 py-2 text-sm text-ink-soft">
          <div>{looseList.length} đợt vải → <b>mỗi code phần 1 lệnh</b> (các đợt cùng code phần gom số lượng vào chung 1 lệnh)</div>
          {looseList.some((r) => r.ma_set) && (
            <div className="mt-1 text-xs">
              Trong đó có đợt thuộc gom set — mỗi phần in vẫn ra lệnh riêng, không gom chung với phần in khác.
            </div>
          )}
          {looseList.some((r) => !r.qc_done && !epChoLapSau(r)) && (
            <div className="mt-1 text-xs text-amber-600">
              Đợt chưa Ready sẽ được lưu <b>Kế hoạch tạm</b> thay vì tạo lệnh.
            </div>
          )}
          {looseList.some((r) => laEp(r)) && (
            <div className="mt-1 text-xs text-orange-700 dark:text-orange-300">
              Có <b>{looseList.filter((r) => laEp(r)).length}</b> dòng <b>ép ủi</b> — ra lệnh ép riêng (công đoạn ép), không gom với lệnh in,
              vào thẳng <b>Chờ chạy</b> — không qua Test Run / Release 2.
            </div>
          )}
          {looseList.some((r) => laLogo(r.luong_sx) && !laEp(r)) && (
            <div className="mt-1 text-xs text-teal-700 dark:text-teal-300">
              Hàng <b>Logo</b> vào thẳng <b>Chờ chạy</b> — không qua Test Run / Release 2.
            </div>
          )}
        </div>
        <Field label="Chuyền in" required>
          <ChuyenPicker chuyen={chuyen} value={relForm.chuyenId} onChange={(id) => setRelForm({ ...relForm, chuyenId: id })} />
        </Field>
        {laChuyenGiaCong(chuyen, relForm.chuyenId) && (
          <div className="mb-3">
            <CanhBaoGiaCong tenChuyen={tenChuyen(chuyen, relForm.chuyenId)}>
              <b>{looseList.filter((r) => r.qc_done).length}</b> đợt đã Ready sẽ vào ngay <b>Kế hoạch › Gia công</b> (gửi nhà
              gia công — không qua Test Run / Sản xuất).
              {looseList.some((r) => !r.qc_done) && (
                <> <b>{looseList.filter((r) => !r.qc_done).length}</b> đợt chưa Ready lưu Kế hoạch tạm trên chuyền này —
                  sau này bấm "Xác nhận Release 1" ở Kế hoạch tạm cũng vào Gia công.</>
              )}
            </CanhBaoGiaCong>
          </div>
        )}
        <Field label="Ngày kế hoạch">
          <Input type="date" value={relForm.ngayKeHoach} onChange={(e) => setRelForm({ ...relForm, ngayKeHoach: e.target.value })} />
        </Field>
        {/* Giờ BD/KT — ghép với ngày kế hoạch thành `tg_bd_kh`/`tg_kt_kh`; bỏ trống thì không ghi giờ.
            Dùng `TimeSelect` (24h) chứ KHÔNG `<input type="time">` — ô đó hiện AM/PM theo locale máy. */}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Giờ bắt đầu">
            <TimeSelect value={relForm.gioBd} onChange={(v) => setRelForm({ ...relForm, gioBd: v })} minuteStep={5} />
          </Field>
          <Field label="Giờ kết thúc">
            <TimeSelect value={relForm.gioKt} onChange={(v) => setRelForm({ ...relForm, gioKt: v })} minuteStep={5} />
          </Field>
        </div>
        <ThoInField value={relForm.thoIn} users={users}
          onChange={(v) => setRelForm((f) => ({ ...f, thoIn: v }))} />
        <DinhMucField value={relForm.dinhMuc} onChange={(v) => setRelForm((f) => ({ ...f, dinhMuc: v }))} />
        <BtpKhacKhField checked={relForm.btp} onChange={(v) => setRelForm((f) => ({ ...f, btp: v }))}
          dauDangLap={looseList.length === 1 ? chuDauDangLap(looseList[0]._dots || [looseList[0]]) : ''} />
      </Modal>

      {/* Chi tiết / release 1 đợt vải lẻ */}
      <SidePanel
        open={!!detail}
        onClose={() => setDetail(null)}
        title={detail ? `Release 1 — ${detail.ma_phan || ''}${laEp(detail) ? ` · ${nhanCongDoan(detail.luong_sx, detail.giai_doan, detail.phuong_an_in) || 'Logo'}` : ''}` : 'Chi tiết phần in'}
        subtitle={detail ? `${detail.ten_khach_hang || ''} · ${detail.mau_vai || ''}` : ''}
        footer={
          <>
            <Button chiXemOk variant="ghost" onClick={() => setDetail(null)}>Đóng</Button>
            {/* Chỉ phần in ĐÃ READY (QC xác nhận) mới trả về Kỹ thuật được — phần "Chờ Ready" vẫn đang ở READY.
                ⚠ Từ 15/08/2026 trả về LẺ đúng 1 phần in, kể cả đợt thuộc gom set. Dòng ép ủi (mig 126) không có nút này. */}
            {detail?.qc_done && !laEp(detail) && (
              <Button variant="danger" icon="chevron-left"
                onClick={() => { setTraVeReason(''); setTraVeOpen(true); }}>Trả về Kỹ thuật</Button>
            )}
            {/* Thông tin phần in SAI ⇒ trả Giao nhận sửa; đợt tạm rời Release 1 tới khi GN xác nhận lại. */}
            <Button variant="secondary" icon="undo" className="text-danger" onClick={() => setGnOpen(true)}>Trả về GN</Button>
            <Button onClick={() => submitRelease(dotIdsCuaDong(detail), laEp(detail))} loading={saving}
              disabled={!form.chuyenId || (detail && khoaChon(detail))}>
              {laChuyenGiaCong(chuyen, form.chuyenId) ? 'Release vào Gia công' : laEp(detail) ? 'Xác nhận Release 1 ép ủi' : 'Xác nhận Release 1'}
            </Button>
          </>
        }
      >
        {detail && (
          <div className="space-y-4">
            {/* Mig 126: phần in 2 công đoạn — nói rõ dòng đang mở là phần nào. */}
            {nhanCongDoan(detail.luong_sx, detail.giai_doan, detail.phuong_an_in) && (
              <div className={`rounded-control border px-3 py-2 text-sm ${laEp(detail)
                ? 'border-orange-200 bg-orange-50 text-orange-800 dark:border-orange-900/60 dark:bg-orange-950/40 dark:text-orange-300'
                : 'border-violet-200 bg-violet-50 text-violet-800 dark:border-violet-900/60 dark:bg-violet-950/40 dark:text-violet-300'}`}>
                <div className="mb-0.5 flex items-center gap-2"><CongDoanBadge luong={detail.luong_sx} gd={detail.giai_doan} pa={detail.phuong_an_in} kieng={kiengCuaDong(detail)} />
                  <b>{detail.luong_sx === LUONG_3CD ? 'Phần in kiếng ủi có In thường — 3 công đoạn, 3 lệnh (đợt 4I: In kiếng · đợt khác: In + Ép)'
                    : `${detail.luong_sx === 'IN_KIENG' ? 'Phần in kiếng ủi' : 'Phần in + ép'} — 2 công đoạn, 2 lệnh`}</b></div>
                {detail.cong_doan_dot && (
                  <div className="mb-1">Đợt này chỉ là 1 công đoạn (kiếng ủi: đợt <b>4I</b> là <b>In kiếng</b>, đợt khác là <b>Ép</b> — trừ đợt đã đánh dấu
                    công đoạn ở Quản trị phần in) ⇒ chỉ lập kế hoạch công đoạn <b>{nhanCongDoan(detail.luong_sx, detail.giai_doan, detail.phuong_an_in, kiengCuaDong(detail))}</b>.</div>
                )}
                {laEp(detail)
                  ? <>Đây là phần <b>ép ủi</b>: ra lệnh ép riêng (số lượng release riêng, tối đa = SL vải), lập trước hay sau phần in đều được.
                    Lệnh ép vào thẳng <b>Chờ chạy</b> — không qua Test Run / Release 2.
                    {!detail.qc_done && (epChoLapSau(detail)
                      ? <> Đợt <b>chưa Ready</b> ⇒ chưa lập được (ép ủi không lưu Kế hoạch tạm).</>
                      : <> Đợt <b>chưa Ready</b> ⇒ lưu <b>Kế hoạch tạm</b> phần ép, xác nhận ở màn Kế hoạch tạm khi Ready xong.</>)}</>
                  : <>Đây là phần <b>{nhanCongDoan(detail.luong_sx, detail.giai_doan, detail.phuong_an_in, kiengCuaDong(detail)).toLowerCase()}</b>.{detail.cong_doan_dot ? '' : ' Phần ép ủi nằm ở dòng ngay dưới — lập kế hoạch riêng.'}</>}
                {detail.ep_truoc && <div className="mt-1 text-xs">Phần in này đánh dấu <b>ép trước, in sau</b>.</div>}
              </div>
            )}
            {laLogo(detail.luong_sx) && (
              <div className="rounded-control border border-teal-200 bg-teal-50 px-3 py-2 text-sm text-teal-800 dark:border-teal-900/60 dark:bg-teal-950/40 dark:text-teal-300">
                Hàng <b>Logo</b>: release xong lệnh vào thẳng <b>Chờ chạy</b> — không qua Test Run / Release 2.
              </div>
            )}
            {detail.ma_set && (
              <div className="rounded-control border border-primary/30 bg-primary-wash px-3 py-2 text-sm text-primary">
                Đợt vải thuộc <b>{detail.ma_set}</b> (gom set). Từ nay <b>vẫn release riêng đợt này</b> —
                các phần in khác trong set không bị ảnh hưởng.
              </div>
            )}
            {detail._dots && detail._dots.length > 1 && (
              <div className="rounded-control border border-sky-200 bg-sky-50 px-3 py-2 text-sm text-sky-800 dark:border-sky-900/60 dark:bg-sky-950/40 dark:text-sky-300">
                <div className="mb-1">Gom <b>{detail._dots.length} đợt vải</b> cùng code phần → release ra <b>1 lệnh</b>, SL = tổng.
                  Nhập SL ít hơn thì chia lần lượt từ đợt đầu.</div>
                <ul className="space-y-0.5 text-xs">
                  {detail._dots.map((d) => (
                    <li key={d.dot_vai_id} className="flex justify-between gap-2">
                      <span>{d.ma_dot_vai}{d.loai_dot_vai ? ` · ${d.loai_dot_vai}` : ''} · nhận {fmtDate(d.ngay_vai_ve)} · hạn {fmtDate(d.han_giao_hang)}</span>
                      <b className="tabular-nums">{fmtNum(d.con_release ?? d.so_luong_vai_ve)}</b>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
              <Info label="Khách hàng" value={detail.ten_khach_hang} />
              <Info label="Đơn hàng" value={detail.ma_don_hang} />
              <Info label="Mã hàng" value={detail.ma_hang} />
              <Info label="Code phần" value={detail.ma_phan} />
              <Info label="Màu vải" value={detail.mau_vai} />
              <Info label="Đợt vải" value={detail._dots && detail._dots.length > 1 ? `${detail._dots.length} đợt (danh sách ở trên)` : detail.ma_dot_vai} />
              <Info label="Kích vải" value={detail.kich_vai} />
              <Info label="Kích phim" value={detail.kich_phim} />
              <Info label="SL đơn hàng" value={fmtNum(detail.so_luong_don_hang)} />
              <Info label="SL nhận vải" value={fmtNum(detail.so_luong_vai_ve)} />
              <Info label="Đã release" value={fmtNum(detail.da_release || 0)} />
              <Info label="Còn release" value={fmtNum(detail.con_release ?? detail.so_luong_vai_ve)} />
              <Info label="Ngày nhận vải" value={fmtDate(detail.ngay_vai_ve)} />
              <Info label="Hạn giao" value={fmtDate(detail.han_giao_hang)} />
            </div>
            {/* Form release LUÔN hiện — đợt thuộc gom set nay cũng release riêng được. */}
            <div className="space-y-3 border-t border-line pt-4">
              <Field label="Chuyền in" required>
                <ChuyenPicker chuyen={chuyen} value={form.chuyenId} onChange={(id) => setForm({ ...form, chuyenId: id })} />
              </Field>
              {laChuyenGiaCong(chuyen, form.chuyenId) && (
                <CanhBaoGiaCong tenChuyen={tenChuyen(chuyen, form.chuyenId)}>
                  {detail.qc_done
                    ? <>Phần in sẽ vào ngay <b>Kế hoạch › Gia công</b> (gửi nhà gia công — không qua Test Run / Sản xuất).</>
                    : <>Đợt chưa Ready ⇒ lưu Kế hoạch tạm trên chuyền này — bấm "Xác nhận Release 1" ở Kế hoạch tạm sau này sẽ vào <b>Gia công</b>.</>}
                </CanhBaoGiaCong>
              )}
              <div className="grid grid-cols-2 gap-x-4">
                <Field label="Số lượng release" hint={`Còn lại ${fmtNum(detail.con_release ?? detail.so_luong_vai_ve)} — release ít hơn thì đợt vẫn ở lại kế hoạch với phần còn`}>
                  <Input type="number" min="1" max={detail.con_release ?? detail.so_luong_vai_ve}
                    value={form.soLuongRelease} onChange={(e) => setForm({ ...form, soLuongRelease: e.target.value })} />
                </Field>
                <Field label="Ngày kế hoạch">
                  <Input type="date" value={form.ngayKeHoach} onChange={(e) => setForm({ ...form, ngayKeHoach: e.target.value })} />
                </Field>
                <Field label="Giờ bắt đầu">
                  <TimeSelect value={form.gioBd} onChange={(v) => setForm({ ...form, gioBd: v })} minuteStep={5} />
                </Field>
                <Field label="Giờ kết thúc">
                  <TimeSelect value={form.gioKt} onChange={(v) => setForm({ ...form, gioKt: v })} minuteStep={5} />
                </Field>
              </div>
              <ThoInField value={form.thoIn} users={users}
                onChange={(v) => setForm((f) => ({ ...f, thoIn: v }))} />
              <DinhMucField value={form.dinhMuc} onChange={(v) => setForm((f) => ({ ...f, dinhMuc: v }))} />
              {!laEp(detail) && (
                <BtpKhacKhField checked={form.btp} onChange={(v) => setForm((f) => ({ ...f, btp: v }))}
                  dauDangLap={chuDauDangLap(detail._dots || [detail])} />
              )}
            </div>
          </div>
        )}
      </SidePanel>

      {/* Lệnh bị Test Run trả về Kế hoạch — GIỮ lệnh; xác nhận lại (đổi được chuyền/ngày/giờ/thợ in) ⇒ về Test Run. */}
      <SidePanel
        open={!!tvDetail}
        onClose={() => setTvDetail(null)}
        title={tvDetail ? `Xác nhận lại Release 1 — ${tvDetail.ma_lenh_san_xuat}` : ''}
        subtitle={tvDetail ? `${tvDetail.ma_phan || ''} · ${tvDetail.ten_khach_hang || ''}` : ''}
        footer={
          <>
            <Button chiXemOk variant="ghost" onClick={() => setTvDetail(null)}>Đóng</Button>
            <Button onClick={doXacNhanLai} loading={saving} disabled={!tvForm.chuyenId}>
              {laChuyenGiaCong(chuyen, tvForm.chuyenId) ? 'Xác nhận — chuyển sang Gia công' : 'Xác nhận Release 1'}
            </Button>
          </>
        }
      >
        {tvDetail && (
          <div className="space-y-4">
            <div className="rounded-control border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
              <div className="mb-1 flex flex-wrap items-center gap-2">
                <TraVeBadge data={tvDetail.tra_ve} label="Test Run trả về" nguon="Test Run (QA)" />
                <span className="text-xs">{tvDetail.tra_ve?.nguoi || ''}{tvDetail.tra_ve?.tg ? ` · ${new Date(tvDetail.tra_ve.tg).toLocaleString('vi-VN')}` : ''}</span>
              </div>
              <div><b>Lý do:</b> {tvDetail.tra_ve?.ly_do || '—'}</div>
              <div className="mt-1 text-xs">Lệnh <b>{tvDetail.ma_lenh_san_xuat}</b> được giữ nguyên — xác nhận lại là lệnh quay về Test Run.</div>
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
              <Info label="Khách hàng" value={tvDetail.ten_khach_hang} />
              <Info label="Đơn hàng" value={tvDetail.ma_don_hang} />
              <Info label="Mã hàng" value={tvDetail.ma_hang} />
              <Info label="Code phần" value={tvDetail.ma_phan} />
              <Info label="Màu vải" value={tvDetail.mau_vai} />
              <Info label="Đợt vải" value={tvDetail.ma_dot_vai} />
              <Info label="Kích vải" value={tvDetail.kich_vai} />
              <Info label="Kích phim" value={tvDetail.kich_phim} />
              <Info label="SL release (đợt)" value={fmtNum(tvDetail.sl_release_dot)} />
              <Info label="Hạn giao" value={fmtDate(tvDetail.han_giao_hang)} />
            </div>
            <div className="space-y-3 border-t border-line pt-4">
              <Field label="Chuyền in" required>
                <ChuyenPicker chuyen={chuyen} value={tvForm.chuyenId} onChange={(id) => setTvForm((f) => ({ ...f, chuyenId: id }))} />
              </Field>
              {laChuyenGiaCong(chuyen, tvForm.chuyenId) && (
                <CanhBaoGiaCong tenChuyen={tenChuyen(chuyen, tvForm.chuyenId)}>
                  Lệnh <b>{tvDetail.ma_lenh_san_xuat}</b> sẽ chuyển sang <b>Kế hoạch › Gia công</b> thay vì quay về Test Run.
                </CanhBaoGiaCong>
              )}
              <div className="grid grid-cols-2 gap-x-4">
                <Field label="Ngày kế hoạch">
                  <Input type="date" value={tvForm.ngayKeHoach} onChange={(e) => setTvForm((f) => ({ ...f, ngayKeHoach: e.target.value }))} />
                </Field>
                <div />
                <Field label="Giờ bắt đầu">
                  <TimeSelect value={tvForm.gioBd} onChange={(v) => setTvForm((f) => ({ ...f, gioBd: v }))} minuteStep={5} />
                </Field>
                <Field label="Giờ kết thúc">
                  <TimeSelect value={tvForm.gioKt} onChange={(v) => setTvForm((f) => ({ ...f, gioKt: v }))} minuteStep={5} />
                </Field>
              </div>
              <ThoInField value={tvForm.thoIn} users={users}
                onChange={(v) => setTvForm((f) => ({ ...f, thoIn: v }))} />
            </div>
          </div>
        )}
      </SidePanel>

      <TraVeGnModal open={gnOpen} onClose={() => setGnOpen(false)} nguon="RELEASE1"
        dotVaiIds={detail?.dot_vai_id ? dotIdsCuaDong(detail) : undefined} ungVien={ungVienGn(viewRows, { dotIds: (r) => (r.dot_vai_id ? [r.dot_vai_id] : null) })}
        phanIn={detail ? { id: detail.phan_in_id, ma_phan: detail.ma_phan } : null}
        onToast={(m, t) => show(m, t)} onDone={() => { setDetail(null); load(true); }} />

      {/* Trả về Kỹ thuật — lý do bắt buộc (hiện lại ở màn READY / QC READY) */}
      <Modal
        open={traVeOpen}
        onClose={() => setTraVeOpen(false)}
        title={`Trả về Kỹ thuật — ${detail?.ma_phan || ''}`}
        size="sm"
        footer={
          <>
            <Button chiXemOk variant="ghost" onClick={() => setTraVeOpen(false)}>Hủy</Button>
            <Button variant="danger" onClick={doTraVeKyThuat} loading={saving} disabled={!traVeReason.trim()}>
              Xác nhận trả về
            </Button>
          </>
        }
      >
        <p className="mb-3 rounded-control border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-700 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300">
          Phần in sẽ quay lại <b>READY</b>: hủy xác nhận Khuôn/Film/Mực + QC, kỹ thuật phải làm lại.
          Lý do sẽ hiện ở màn Chuẩn bị kỹ thuật.
          {detail?.ma_set && (
            <> Đợt thuộc <b>{detail.ma_set}</b> nhưng <b>chỉ trả về đúng phần in này</b> — các phần in
            khác trong set giữ nguyên.</>
          )}
        </p>
        <Field label="Lý do trả về" required>
          <Textarea rows={3} value={traVeReason} onChange={(e) => setTraVeReason(e.target.value)}
            placeholder="Vì sao trả về kỹ thuật (vd: sai film, khuôn chưa đạt...)" />
        </Field>
      </Modal>

      <ScanCollectModal
        open={scanOpen}
        onClose={() => setScanOpen(false)}
        title="Quét QR code phần — Release 1"
        help="Quét QR code phần để chọn đợt vải lẻ (mọi đợt chưa release của phần in đó). Quét nhiều rồi bấm Release để release tất cả cùng lúc."
        rows={rows.filter((r) => !khoaChon(r))}
        getId={(r) => rowKey(r)}
        getCodes={(r) => [r.ma_phan]}
        matchMultiple
        isSelected={(r) => !!selected[rowKey(r)]}
        onToggle={(r) => toggle(r)}
        primaryLabel={(r) => `${r.ma_phan || '—'}${laEp(r) ? ` · ${nhanCongDoan(r.luong_sx, r.giai_doan, r.phuong_an_in) || 'Logo'}` : ''}`}
        secondaryLabel={(r) => [r.ten_khach_hang, r.mau_vai, r.kich_vai].filter(Boolean).join(' · ')}
        onConfirm={() => { setScanOpen(false); openReleaseAll(); }}
        confirmLabel="Release"
      />

      <HistoryPanel open={histOpen} onClose={() => setHistOpen(false)} title="Lịch sử Release 1" fetcher={release1History} />
      <DonePanel open={doneOpen} onClose={() => setDoneOpen(false)}
        title="Lệnh đã Release 1" maHeader="Lệnh" fetcher={release1Done} />
      <ReleaseListModal open={releaseListOpen} onClose={() => setReleaseListOpen(false)} />
      <TraVeListModal open={dsTraVeOpen} onClose={() => setDsTraVeOpen(false)}
        tenMan="Release 1" loais={TRA_VE_THEO_MAN.KH_RELEASE1} tenFile="tra-ve-release-1" />
      <NghenListModal open={nghenOpen} onClose={() => setNghenOpen(false)}
        tenMan="Release 1" rows={rowsIn} trangThai={(r) => statusDot(r.dot_vai_id)} tenFile="nghen-release-1"
        maTrang="KH_RELEASE1" khoa={KHOA_NGHEN} thoiGian={(r) => tgDot(r.dot_vai_id)} />
      {lyDoNghenModal}
      <Toast toast={toast} />
    </div>
  );
}

function Info({ label, value }) {
  return (
    <div>
      <div className="text-xs uppercase tracking-wide text-ink-soft">{label}</div>
      <div className="mt-0.5 font-medium text-ink">{value || '—'}</div>
    </div>
  );
}
