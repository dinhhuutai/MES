import { Fragment, useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { BANG_TRANG, BANG_MODAL } from '../../../utils/bangTrang';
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
import { fmtNum, ngayLocalISO } from '../../../utils/format';
import { khopNhieu } from '../../../utils/timKiem';
import { nhanChip } from '../../../utils/khuChuyen';
import { getOqcFinishList, chuyenFinish, datChoBoSung } from '../../../services/qualityService';
import {
  FILTER_FIELDS, oTimCols, khopChip, demChipFinish, tongHop, fmtDMY, LOC_CHOT, khopLocChot, FINISH_TABS, KIEU_FINISH, sapXepDongFinish,
} from '../utils/danhSachFinish';
import taiTheoLo from '../../finish/utils/taiTheoLo';
import exportFinishListExcel from '../utils/exportFinishListExcel';
import exportFinishPhanExcel, { dongPhanIn, khoiFinish } from '../utils/exportFinishPhanExcel';
import BangFinishMau, { KhoiTongMau } from '../../finish/components/BangFinishMau';
import { postFinishTheoPhan, getFinishTheoPhan, getFinishMucTieu } from '../../../services/finishService';
import FinishTheoDotModal from '../../finish/components/FinishTheoDotModal';
import { DieuKienFinishChips, LoaiFinishBadge, MoDieuKienBadge } from './DieuKienFinish';
import NutCoChe from './CoCheFinishDone';
import NutSuaTreHan from './SuaTreHan';
import OChoBoSung from './ChoBoSung';

// Chốt Finish (Lead time V.1 DC-41): finish → DONE ≤ 8 giờ hành chánh. BE gắn `han_chot_finish` · `tg_done` · `chot_finish_tre`.
const gioNgan = (v) => (v ? new Date(v).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }) : '');
function ChotFinishChip({ r }) {
  if (!r.han_chot_finish) return null;
  const [nhan, mau] = r.da_done
    ? [r.chot_finish_tre ? 'DONE trễ hạn' : 'DONE đúng hạn', r.chot_finish_tre ? 'text-danger' : 'text-emerald-700 dark:text-emerald-300']
    : [r.chot_finish_tre ? 'Quá hạn DONE' : 'Chờ DONE', r.chot_finish_tre ? 'text-danger' : 'text-amber-700 dark:text-amber-300'];
  return (
    <div className={`mt-1 whitespace-nowrap text-[10px] font-semibold ${mau}`}
      title={`Chốt Finish: finish ${gioNgan(r.tg_finish)} → hạn DONE ${gioNgan(r.han_chot_finish)} (8 giờ hành chánh)${r.tg_done ? ` · DONE ${gioNgan(r.tg_done)}` : ''}`}>
      {nhan} · hạn {gioNgan(r.han_chot_finish)}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// DANH SÁCH FINISH — khuôn tờ Excel xưởng "DANH SÁCH FINISH NGÀY …", 1 dòng / PHẦN IN (code phần); khối MỤC TIÊU (phần
// in có đợt hạn giao = ngày tiêu đề) / KẾT QUẢ. Bộ lọc giống *Danh sách release*: ô tìm 1-ô không dấu + panel lọc từng
// trường + chip loại chuyền/khu — áp cho CẢ bảng lẫn khối tổng.
// ⚠⚠ 18/11/2026 (`nguon="SX"`, mở từ Xác nhận chạy) — FINISH THEO 7 ĐIỀU KIỆN (luật BE `utils/dieuKienFinish.js`): chạy hoàn
//   tất · kiểm xong · phân loại lỗi xong · sửa xong · qua OQC · đã tích tem giao · SL đạt (đã tích) ≥ SLĐH; ngày finish =
//   ngày TÍCH TEM GIAO cuối. Toggle tiêu đề **Đã finish / Chưa finish**: chế độ Chưa finish (khoảng ngày = ngày XÁC NHẬN
//   CHẠY hoặc ngày chạy hoàn tất — vào danh sách ngay khi xác nhận chạy) hiện điều kiện còn thiếu + nút **"Chuyển finish"** (lý do bắt buộc) khi đủ 6 điều kiện mà SL đạt < SLĐH, hoặc admin
//   đã mở điều kiện (trang Hệ thống › Mở điều kiện finish).
// ─────────────────────────────────────────────────────────────────────────────

// Ô chữ dài: XUỐNG DÒNG + thu nhỏ cỡ chữ, không cắt "…" (bảng để đối chiếu — gương Danh sách release).
const coChu = (s) => (s.length > 30 ? 'text-[11px] leading-tight' : s.length > 20 ? 'text-xs leading-tight' : '');
function OChu({ v, rong = '12rem' }) {
  const s = v == null || v === '' ? '—' : String(v);
  return <div className={`whitespace-normal break-words ${coChu(s)}`} style={{ maxWidth: rong }}>{s}</div>;
}

// Ô số của bảng: 0 (hoặc trống) ghi "-" cho dễ nhìn (17/12/2026, người dùng yêu cầu).
const soG = (v) => (Number(v) ? fmtNum(v) : '-');

const td = 'px-2 py-1 align-top whitespace-nowrap';

const HIEN_DAU = 150;  // số dòng vẽ ngay
const HIEN_THEM = 300; // số dòng vẽ thêm mỗi nhịp

// Số có dấu: âm tô đỏ (chênh lệch thiếu so với PO / trễ hạn).
function SoAm({ v }) {
  if (v == null) return <span className="text-ink-soft">—</span>;
  return <span className={Number(v) < 0 ? 'font-semibold text-danger' : ''}>{soG(v)}</span>;
}

// 1 cụm của khối tổng MỤC TIÊU / KẾT QUẢ — nằm NGANG cạnh nhau trên 1 hàng (chừa chỗ cho bảng).
function DongTong({ nhan, t, tone, giaiThich }) {
  const o = (ten, v) => (
    <span className="whitespace-nowrap"><span className="text-ink-soft">{ten}</span> <b className="tabular-nums text-ink">{fmtNum(v)}</b></span>
  );
  return (
    <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs">
      <span title={giaiThich} className={`shrink-0 cursor-help rounded-full px-2 py-px text-[11px] font-bold ${tone}`}>{nhan}</span>
      {o('PO', t.tong_po)}{o('Mã', t.tong_ma)}{o('Phần', t.phan)}{o('SLĐH', t.sldh)}{o('SLNV', t.slnv)}
    </span>
  );
}

const COT = [
  ['Ngày cập nhật DS', 'left'], ['Cty', 'left'], ['Đơn hàng', 'left'], ['Mã hàng', 'left'], ['Màu vải', 'left'],
  ['Kích vải', 'left'], ['Kích film', 'left'], ['Barcode', 'left'], ['Máy/bàn', 'left'], ['SLĐH', 'right'],
  ['SLNV', 'right'], ['SL thiếu/hư', 'right'], ['SLIN', 'right'], ['Sgiao', 'right'], ['Chênh lệch giao/PO', 'right'], ['Tồn cuối', 'right'],
  ['Thời gian giao hàng', 'left'], ['Số ngày tồn đọng', 'right'], ['Ngày cập nhật kết quả', 'left'], ['Sửa đạt', 'right'],
  ['Sửa hủy', 'right'], ['SL còn lại', 'right'], ['Ghi chú', 'left'],
];
// Chú thích cột (title khi rê chuột lên tiêu đề) — nói rõ số lấy từ đâu.
const GIAI_THICH = {
  'Ngày cập nhật DS': 'Ngày OQC cho qua giao (finish) gần nhất trong khoảng ngày đã chọn',
  'SL thiếu/hư': 'Vải thiếu / vải hư ghi ở sổ vải hủy (In tem) của các lệnh của phần in',
  SLIN: 'Tổng SL in của mọi tem',
  Sgiao: 'Tổng SL đã qua OQC (finish) của mọi tem, lũy kế đến hết ngày cuối khoảng',
  'Chênh lệch giao/PO': 'Sgiao − SLĐH',
  'Tồn cuối': 'Hàng lỗi phát hiện ở KCS = Sửa đạt + Sửa hủy + SL còn lại',
  'Số ngày tồn đọng': 'Thời gian giao hàng − ngày danh sách (âm = trễ hạn)',
  'Ngày cập nhật kết quả': 'Lần ghi kết quả xử lý lỗi gần nhất trên mọi tem (Sửa / Phân loại lỗi có hủy)',
  'Sửa hủy': 'Sửa hủy + hủy thẳng ở Phân loại lỗi',
  'SL còn lại': 'Hàng lỗi còn chờ sửa',
  'Ghi chú': 'Hàng còn dở của phần in (chờ kiểm / chờ sửa / chờ OQC)',
};
// Chế độ Sản xuất (`nguon="SX"`) — 7 điều kiện (18/11/2026).
const GIAI_THICH_SX = {
  ...GIAI_THICH,
  'Ngày cập nhật DS': 'Ngày finish = ngày tích tem giao cuối cùng (đủ 7 điều kiện) hoặc ngày bấm "Chuyển finish"',
  Sgiao: 'SL đạt giao khách = tổng SL qua OQC của các tem đã tích ở Giao hàng',
  'Ghi chú': 'Chuyển finish: người + lý do · Chưa finish: điều kiện còn thiếu',
};
const GIAI_THICH_CHUA = {
  ...GIAI_THICH_SX,
  'Ngày cập nhật DS': 'Còn lệnh đang chạy ⇒ ngày xác nhận chạy gần nhất · đã chạy hoàn tất ⇒ ngày chạy hoàn tất gần nhất',
};

// `nguon` 'SX' = finish 7 điều kiện (+ toggle Đã / Chưa finish); không truyền = chế độ OQC cũ.
// `chiCheDo` 'FINISH' | 'CHUA' (mig 140) = KHÓA 1 chế độ, ẩn toggle: Sản xuất chỉ còn Chưa finish (duyệt Chuyển finish),
//   module Finish chỉ có Đã finish.
export default function FinishListModal({ open, onClose, nguon, trang = false, chiCheDo }) {
  const laSx = nguon === 'SX';
  const { toast, show } = useToast();
  const { can } = usePermissions();
  const coQuyenChuyen = can('PROD_RUN', 'OQC');
  const [cheDoChon, setCheDo] = useState('FINISH'); // FINISH | CHUA (chỉ chế độ SX)
  const cheDo = chiCheDo || cheDoChon;
  const chua = laSx && cheDo === 'CHUA';
  const giaiThich = !laSx ? GIAI_THICH : chua ? GIAI_THICH_CHUA : GIAI_THICH_SX;
  // 1 ô chọn KHOẢNG ngày (cùng component Hồ sơ kỹ thuật): bấm ngày đầu → ngày cuối; bấm 1 ngày 2 lần = đúng ngày đó.
  // ⚠ Giữ NGUYÊN giá trị ô trả về (`to` rỗng khi mới bấm ngày đầu) — tự điền `to = from` ngay là ô coi như đã
  //   chọn xong và lần bấm thứ hai sẽ mở khoảng MỚI, không bao giờ chọn được khoảng. Truy vấn thì tạm lấy 1 ngày.
  // Chưa finish MỚI VÀO = TẤT CẢ (ô ngày trống — 21/12/2026, người dùng); Đã finish mới vào = hôm nay.
  const [range, setRange] = useState(() => {
    if (nguon === 'SX' && chiCheDo === 'CHUA') return { from: '', to: '' };
    const t = ngayLocalISO(new Date()); return { from: t, to: t };
  });
  // "Xóa" ô ngày: Chưa finish ⇒ TẤT CẢ phần in đã xác nhận chạy mà chưa finish (17/12/2026); Đã finish ⇒ về hôm nay.
  const doiNgay = (v) => {
    if (v?.from) setRange(v);
    else if (chua) setRange({ from: '', to: '' });
    else { const t = ngayLocalISO(new Date()); setRange({ from: t, to: t }); }
  };
  const tatCa = chua && !range.from;
  const homNay = ngayLocalISO(new Date());
  const tuNgay = range.from || homNay;
  const denNgay = range.to || range.from || homNay;
  const [heThong, setHeThong] = useState(false);    // gồm hàng script hệ thống tự chạy đến giao
  const [conLoi, setConLoi] = useState(false);      // chỉ dòng còn SL lỗi chưa xử lý
  const [chiChuyen, setChiChuyen] = useState(false); // chế độ Chưa finish: chỉ dòng chuyển finish được
  const [locCho, setLocCho] = useState('');          // chế độ Chưa finish: '' | 'CO' (đang chờ bổ sung) | 'CHUA' (chưa ai tiếp nhận)
  const [chon, setChon] = useState(() => new Set()); // phần in đang tích để đánh dấu / gỡ Chờ bổ sung
  const [dangCho, setDangCho] = useState(false);     // đang gửi Chờ bổ sung
  const [locChot, setLocChot] = useState('');        // chế độ Chưa finish: '' | 'THIEU_SL' | 'SUA_DU_SL' (`LOC_CHOT`)
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [chip, setChip] = useState('');
  const [q, setQ] = useState('');
  const [filters, setFilters] = useState({});
  const [moLoc, setMoLoc] = useState(false);
  const [dongChuyen, setDongChuyen] = useState(null); // dòng đang mở hộp "Chuyển finish"
  // 17/12/2026: bấm 1 dòng ⇒ modal chi tiết finish THEO ĐỢT VẢI; Xuất Excel = mẫu "DANH SÁCH FINISH" theo PHẦN IN (bỏ theo đợt).
  const [xemDot, setXemDot] = useState(null);
  const [dangXuat, setDangXuat] = useState(false);
  // ĐÃ FINISH (chế độ SX) vẽ theo MẪU EXCEL (22/12/2026 — `BangFinishMau`): số theo phần tải SAU danh sách. null = đang tải.
  const laMau = laSx && !chua;
  const [theoPhan, setTheoPhan] = useState(null);

  // `ngam` = tải lại do socket: không spinner, không toast lỗi (giữ bảng cũ).
  // TẤT CẢ (chưa finish mọi ngày) TẢI THEO LƯỢT (22/12/2026, người dùng: "nhiều quá thì tải dữ liệu lên từ từ"): lượt đầu hiện
  //   ngay, các lượt sau cộng dần (`finish/utils/taiTheoLo`), dòng xếp lại sau mỗi lượt; Excel khóa tới khi đủ. Tải ngầm gom đủ rồi
  //   mới thay 1 lần. `yeuCau` = lượt tải mới nhất — đổi ngày giữa chừng thì lượt cũ dừng.
  const yeuCau = useRef(0);
  const [tienDo, setTienDo] = useState(null); // { xong, tong } lượt — null = không tải dở
  const load = useCallback(async (ngam = false) => {
    if (!open) return;
    const lan = ++yeuCau.current;
    const conHieuLuc = () => lan === yeuCau.current;
    const xep = (g) => (g ? { ...g, items: [...(g.items || [])].sort(sapXepDongFinish) } : null);
    if (!ngam) { setLoading(true); setTienDo(null); }
    try {
      if (tatCa) {
        const gop = await taiTheoLo((x) => getOqcFinishList(tuNgay, denNgay, heThong, nguon, laSx ? cheDo : undefined, true, x), {
          conHieuLuc,
          moiLuot: (g, xong, tong) => {
            if (ngam) return;
            setData(xep(g)); setLoading(false); setTienDo(xong < tong ? { xong, tong } : null);
          },
        });
        if (gop && ngam && conHieuLuc()) setData(xep(gop));
      } else {
        const r = await getOqcFinishList(tuNgay, denNgay, heThong, nguon, laSx ? cheDo : undefined, false);
        if (conHieuLuc()) setData(r.data || null);
      }
    } catch (e) {
      if (!ngam && conHieuLuc()) { show(e.message || 'Lỗi tải danh sách finish', 'error'); setData(null); }
    } finally {
      if (conHieuLuc()) { if (!ngam) setLoading(false); setTienDo(null); }
    }
  }, [open, tuNgay, denNgay, heThong, nguon, laSx, cheDo, tatCa, show]);

  useEffect(() => { load(); }, [load]);
  // Tích giao / OQC / KCS / chạy hoàn tất đều đổi điều kiện ⇒ nghe đủ 3 kênh.
  useSocketReload(['quality:updated', 'delivery:updated', 'production:updated'], () => load(true), 800);

  const items = useMemo(() => data?.items || [], [data]);
  // Số theo phần của CẢ danh sách (bảng mẫu + khối tổng + Excel). Ít dòng ⇒ POST đúng mã; nhiều ⇒ GET theo tham số (mạng xưởng
  //   rớt POST thân lớn). Tập phần in đổi (đổi ngày) ⇒ về "đang tải"; tải lại ngầm (socket) thì giữ số cũ tới khi có số mới.
  const khoaTap = useMemo(() => items.map((r) => r.phan_in_id).join(','), [items]);
  const khoaTapTruoc = useRef('');
  useEffect(() => {
    if (!laMau || !data) return undefined;
    let song = true;
    if (khoaTapTruoc.current !== khoaTap) setTheoPhan(null);
    khoaTapTruoc.current = khoaTap;
    if (!items.length) { setTheoPhan(new Map()); return undefined; }
    (items.length <= 25 ? postFinishTheoPhan(items.map((x) => x.phan_in_id))
      : getFinishTheoPhan({ tuNgay, denNgay, heThong: heThong ? 1 : undefined, cheDo: 'FINISH' }))
      .then((r) => { if (song) setTheoPhan(new Map((r.data || []).map((x) => [String(x.phan_in_id), x]))); })
      .catch(() => { if (song) setTheoPhan(new Map()); });
    return () => { song = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, laMau]);
  const mucTieuGoc = useMemo(() => data?.muc_tieu || [], [data]);
  const ngayTieuDe = data?.meta?.ngay_tieu_de || denNgay;

  // Lọc: ô tìm + panel từng trường (AND) — áp chung cho dòng finish và tập mục tiêu.
  const quaLoc = useCallback((rows) => filterRows(rows, filters, FILTER_FIELDS).filter((r) => khopNhieu(oTimCols(r), q)),
    [filters, q]);
  const truocLocCho = useMemo(() => quaLoc(items)
    .filter((r) => !conLoi || r.sl_con_lai > 0)
    .filter((r) => !chua || !chiChuyen || r.duoc_chuyen), [quaLoc, items, conLoi, chua, chiChuyen]);
  const soCho = useMemo(() => truocLocCho.filter((r) => r.cho_bo_sung).length, [truocLocCho]);
  const truocLocChot = useMemo(() => (chua && locCho ? truocLocCho.filter((r) => !!r.cho_bo_sung === (locCho === 'CO')) : truocLocCho),
    [truocLocCho, chua, locCho]);
  const demLocChot = useMemo(() => Object.fromEntries(LOC_CHOT.map((x) => [x.ma, truocLocChot.filter(x.khop).length])),
    [truocLocChot]);
  const truocChip = useMemo(() => (chua ? truocLocChot.filter((r) => khopLocChot(r, locChot)) : truocLocChot),
    [truocLocChot, chua, locChot]);
  const viewItems = useMemo(() => truocChip.filter((r) => khopChip(r, chip)), [truocChip, chip]);
  const counts = useMemo(() => demChipFinish(truocChip), [truocChip]);
  // HIỆN DẦN (21/12/2026 — "Tất cả" chưa finish ~3.800 dòng × 25 cột ⇒ vẽ 1 lần là đứng trình duyệt): vẽ ngay `HIEN_DAU` dòng,
  //   sau đó mỗi nhịp thêm `HIEN_THEM` dòng tới hết. Số tổng / chip / Excel vẫn tính trên đủ `viewItems`.
  const [soHien, setSoHien] = useState(HIEN_DAU);
  // Về lại từ đầu khi ĐỔI bộ lọc / ngày; tải lại ngầm (socket) thì giữ số dòng đang hiện (không nháy bảng).
  useEffect(() => { setSoHien(HIEN_DAU); }, [q, filters, chip, locChot, locCho, chiChuyen, conLoi, tuNgay, denNgay, tatCa, cheDo]);
  useEffect(() => {
    if (soHien >= viewItems.length) return undefined;
    const t = setTimeout(() => setSoHien((n) => n + HIEN_THEM), 80);
    return () => clearTimeout(t);
  }, [soHien, viewItems.length]);
  const dongVe = useMemo(() => viewItems.slice(0, soHien), [viewItems, soHien]);
  const mucTieu = useMemo(() => tongHop(quaLoc(mucTieuGoc).filter((r) => khopChip(r, chip))), [quaLoc, mucTieuGoc, chip]);
  const ketQua = useMemo(() => tongHop(chua ? viewItems : viewItems.filter((r) => r.ngay === ngayTieuDe)),
    [viewItems, ngayTieuDe, chua]);
  const khoiMau = useMemo(() => (laMau
    ? khoiFinish(viewItems.map((f) => dongPhanIn(f, theoPhan?.get(String(f.phan_in_id)))), mucTieu) : null),
  [laMau, viewItems, theoPhan, mucTieu]);
  const soDuocChuyen = useMemo(() => (chua ? items.filter((r) => r.duoc_chuyen).length : 0), [chua, items]);

  const xacNhanChuyen = async (r, lyDo) => {
    try {
      await chuyenFinish(r.phan_in_id, lyDo);
      show(`Đã chuyển finish ${r.ma_phan}`);
      setDongChuyen(null);
      load(true);
    } catch (e) {
      show(e.message || 'Chuyển finish thất bại', 'error');
      throw e;
    }
  };

  // CHỜ BỔ SUNG: chỉ thao tác trên dòng ĐANG XEM (tích rồi đổi bộ lọc ⇒ dòng bị lọc mất không bị đụng tới).
  const dongChon = useMemo(() => (chon.size ? viewItems.filter((r) => chon.has(r.phan_in_id)) : []), [chon, viewItems]);
  const tichDong = useCallback((id) => setChon((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; }), []);
  const tichHet = viewItems.length > 0 && dongChon.length === viewItems.length;
  const doiChoBoSung = useCallback(async (ids, cho, ghiChu) => {
    setDangCho(true);
    try {
      const kq = await datChoBoSung(ids, cho, ghiChu);
      const boQua = kq.bo_qua.length ? ` · bỏ qua ${kq.bo_qua.length} (${kq.bo_qua.slice(0, 3).map((x) => `${x.ma_phan || '?'} ${x.ly_do}`).join(', ')}${kq.bo_qua.length > 3 ? '…' : ''})` : '';
      show(ghiChu !== undefined ? 'Đã lưu ghi chú chờ bổ sung'
        : `${cho ? 'Đã ghi nhận chờ bổ sung' : 'Đã bỏ chờ bổ sung'} ${kq.doi} phần in${kq.giu_nguyen ? ` · ${kq.giu_nguyen} phần đã sẵn như vậy` : ''}${boQua}`);
      return true;
    } catch (e) {
      show(e.message || 'Lưu chờ bổ sung thất bại', 'error');
      return false;
    } finally {
      setDangCho(false);
      load(true); // kể cả khi lỗi giữa chừng: các lô trước đã ghi
    }
  }, [show, load]);
  const choNhieu = async (cho) => {
    const ids = dongChon.filter((r) => !!r.cho_bo_sung !== cho).map((r) => r.phan_in_id);
    if (await doiChoBoSung(ids, cho)) setChon(new Set());
  };
  const soChonCho = dongChon.filter((r) => r.cho_bo_sung).length;

  // Ô của từng dòng (trừ ô tích) ghi nhớ riêng ⇒ tích chọn không vẽ lại ~1.500 dòng × 25 cột.
  const oDong = useMemo(() => (laMau ? [] : dongVe.map((r, i) => (
    <Fragment key={r.phan_in_id}>
      <td className={`${td} text-center text-ink-soft`}>{i + 1}</td>
      {chua && (
        <td className={td}>
          {r.duoc_chuyen && coQuyenChuyen ? (
            <Button variant="primary" className="!px-2.5 !py-1 !text-xs" onClick={(e) => { e.stopPropagation(); setDongChuyen(r); }}>
              Chuyển finish
            </Button>
          ) : null}
          <OChoBoSung r={r} suaDuoc={coQuyenChuyen} dangLuu={dangCho} onDoi={doiChoBoSung} />
        </td>
      )}
      <td className={`${td} tabular-nums`}>
        {fmtDMY(r.ngay)}
        {chua && (r.dk?.CHAY
          ? <div className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">Hoàn tất</div>
          : <div className="text-[10px] font-semibold text-amber-700 dark:text-amber-300" title="Ngày xác nhận chạy gần nhất — còn lệnh chưa chạy hoàn tất">Đang chạy</div>)}
      </td>
      {laSx && (
        <td className={td}>
          {chua ? (
            <div className="space-y-1">
              <DieuKienFinishChips r={r} />
              <MoDieuKienBadge r={r} />
            </div>
          ) : <><LoaiFinishBadge r={r} /><ChotFinishChip r={r} /></>}
        </td>
      )}
      <td className={td}>
        <OChu v={r.ten_khach_hang} rong="6rem" />
        {r.nha_gia_cong && <div className="text-[11px] text-ink-soft" title="Nhà gia công">NGC {r.nha_gia_cong}</div>}
      </td>
      <td className={td}><OChu v={r.ma_don_hang} rong="9rem" /></td>
      <td className={td}>
        <OChu v={r.ma_hang} rong="13rem" />
        {laSx && <div className="text-[11px] text-ink-soft">{r.ma_phan}</div>}
      </td>
      <td className={td}><OChu v={r.mau_vai} rong="10rem" /></td>
      <td className={td}><OChu v={r.kich_vai} rong="6rem" /></td>
      <td className={td}><OChu v={r.kich_phim} rong="6rem" /></td>
      <td className={`${td} tabular-nums`}><OChu v={r.barcode} rong="8rem" /></td>
      <td className={td}><OChu v={r.ma_chuyen} rong="6rem" /></td>
      <td className={`${td} text-right tabular-nums`}>{soG(r.so_luong_don_hang)}</td>
      <td className={`${td} text-right tabular-nums`}>{soG(r.slnv)}</td>
      <td className={`${td} text-right tabular-nums whitespace-nowrap`}>
        {r.vai_thieu == null && r.vai_hu == null ? '—' : (
          <span title={`Thiếu ${fmtNum(r.vai_thieu || 0)} · Hư ${fmtNum(r.vai_hu || 0)}`}>
            <span className={r.vai_thieu ? 'text-amber-700 dark:text-amber-400' : 'text-ink-soft'}>{soG(r.vai_thieu)}</span>
            <span className="text-ink-soft"> / </span>
            <span className={r.vai_hu ? 'text-danger' : 'text-ink-soft'}>{soG(r.vai_hu)}</span>
          </span>
        )}
      </td>
      <td className={`${td} text-right tabular-nums`}>{soG(r.slin)}</td>
      <td className={`${td} text-right tabular-nums font-semibold text-primary`}>{soG(r.sgiao)}</td>
      <td className={`${td} text-right tabular-nums`}><SoAm v={r.chenh_lech} /></td>
      <td className={`${td} text-right tabular-nums`}>{soG(r.ton_cuoi)}</td>
      <td className={`${td} tabular-nums`}>{fmtDMY(r.han_giao_hang) || '—'}</td>
      <td className={`${td} text-right tabular-nums`}><SoAm v={r.so_ngay_ton_dong} /></td>
      <td className={`${td} tabular-nums`}>{fmtDMY(r.ngay_cap_nhat_ket_qua) || ''}</td>
      <td className={`${td} text-right tabular-nums`}>{soG(r.sua_dat)}</td>
      <td className={`${td} text-right tabular-nums`}>{soG(r.sua_huy)}</td>
      <td className={`${td} text-right tabular-nums ${r.sl_con_lai > 0 ? 'font-bold text-danger' : ''}`}>{soG(r.sl_con_lai)}</td>
      <td className={td}><OChu v={r.ghi_chu || ''} rong="14rem" /></td>
    </Fragment>
  ))), [laMau, dongVe, chua, laSx, coQuyenChuyen, dangCho, doiChoBoSung]);

  // Chế độ OQC cũ (không màn nào gọi) giữ khuôn 1 dòng / phần in cũ.
  const xuatOqcCu = () => exportFinishListExcel(viewItems, { ngay: ngayTieuDe, mucTieu, ketQua }, 'danh-sach-finish');
  // Chế độ SX: mẫu "DANH SÁCH FINISH" theo phần in. Ít dòng ⇒ POST đúng mã (thân nhỏ); nhiều ⇒ GET số của cả danh sách theo
  //   tham số (mạng xưởng rớt POST thân lớn) rồi lấy dòng đang xem.
  const xuatExcel = async () => {
    setDangXuat(true);
    try {
      const [r, mt] = await Promise.all([
        theoPhan && theoPhan.size ? { data: [...theoPhan.values()] } : viewItems.length <= 25
          ? postFinishTheoPhan(viewItems.map((x) => x.phan_in_id))
          : getFinishTheoPhan({ tuNgay, denNgay, heThong: heThong ? 1 : undefined, cheDo, tatCa: tatCa ? 1 : undefined }),
        getFinishMucTieu(ngayTieuDe),
      ]);
      // Sheet "Mục tiêu finish": cùng ô tìm / bộ lọc / chip với khối MỤC TIÊU trên màn.
      const mtItems = quaLoc(mt.data?.items || []).filter((x) => khopChip(x, chip));
      const khu = chip ? ` ${nhanChip(chip).toUpperCase()}` : '';
      const khoang = tuNgay === denNgay ? fmtDMY(denNgay) : `${fmtDMY(tuNgay)} - ${fmtDMY(denNgay)}`;
      await exportFinishPhanExcel(viewItems, r.data || [], {
        tieuDe: chua
          ? `DANH SÁCH CHƯA FINISH${khu} ${tatCa ? `(TẤT CẢ) ĐẾN ${fmtDMY(denNgay)}` : khoang}`
          : `DANH SÁCH FINISH${khu} ${khoang}`,
        mucTieu, nhanKetQua: chua ? 'CHƯA FINISH' : 'KẾT QUẢ FINISH',
        fileName: chua ? 'danh-sach-chua-finish' : 'danh-sach-finish', ngay: tatCa ? `tat-ca-${denNgay}` : denNgay,
        mucTieuDs: { items: mtItems, theoPhan: mt.data?.theo_phan || [], tieuDe: `MỤC TIÊU FINISH${khu} ${fmtDMY(ngayTieuDe)} (hạn giao ${fmtDMY(ngayTieuDe)})` },
        finishDone: chua ? null : { ngayChu: khoang },
      });
    } catch (e) {
      show(e.message || 'Xuất Excel thất bại', 'error');
    } finally {
      setDangXuat(false);
    }
  };

  const soLoc = Object.values(filters).filter((v) => (v || '').trim()).length + (q.trim() ? 1 : 0);
  const th = 'px-2 py-1.5 text-xs font-semibold text-ink-soft align-bottom';
  const coTich = chua && coQuyenChuyen;
  const soCot = COT.length + 1 + (laSx ? 1 : 0) + (chua ? 1 : 0) + (coTich ? 1 : 0);

  // Toggle ở tiêu đề: Đã finish / Chưa finish (chỉ chế độ SX).
  const nutCheDo = (ma, ten) => (
    <button type="button" onClick={() => { setCheDo(ma); setChiChuyen(false); setLocChot(''); setLocCho(''); setChon(new Set()); }}
      className={`rounded-full px-3 py-1 text-xs font-semibold transition ${cheDo === ma
        ? 'bg-primary text-white shadow-sm' : 'text-ink-soft hover:bg-surface-muted'}`}>
      {ten}
    </button>
  );
  const tieuDe = laSx ? (
    <span className="flex flex-wrap items-center gap-3">
      <span className="inline-flex items-center gap-1">
        {chua ? 'Phần in chưa finish' : `Danh sách finish ngày ${fmtDMY(ngayTieuDe)}`}
        <NutCoChe loai="FINISH" />
      </span>
      {!chiCheDo && (
        <span className="inline-flex rounded-full border border-line bg-surface p-0.5">
          {nutCheDo('FINISH', 'Đã finish')}{nutCheDo('CHUA', 'Chưa finish')}
        </span>
      )}
    </span>
  ) : `Danh sách finish ngày ${fmtDMY(ngayTieuDe)}`;

  // Các khối đầu trang — modal xếp 3 hàng. Trang (`trang`, 17/12/2026): KHÔNG đưa lên khe hàng đầu `ModuleLayout` nữa (chung hàng
  //   breadcrumb + dải Theo dõi thì khe quá hẹp, nút xuống dòng lộn xộn) — 3 hàng gọn trong khung: tiêu đề · ngày · ô tìm + Bộ lọc
  //   + Excel (dính nhau) / ô tích ← → khối tổng / chip.
  const oNgay = (
    <div className="flex shrink-0 items-center gap-2 text-xs">
      <span className="hidden text-ink-soft sm:inline">{!laSx ? 'Ngày OQC' : chua ? 'Ngày chạy / hoàn tất' : 'Ngày finish (tích giao)'}</span>
      <span title={chua ? 'Bấm "Xóa" trong ô ngày để xem TẤT CẢ phần in chưa finish (mọi ngày)' : undefined}>
        <DateRangePicker gon value={range} onChange={doiNgay} placeholder={chua ? 'Tất cả ngày' : 'Chọn ngày'} />
      </span>
    </div>
  );
  const oTim = (
    <div className="relative min-w-[12rem] flex-1">
      <Icon name="search" size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-soft" />
      <input value={q} onChange={(e) => setQ(e.target.value)}
        placeholder="Tìm máy/bàn, khách, đơn, mã hàng, code phần, màu, kích, barcode..."
        className="h-8 w-full rounded-input border border-line bg-surface pl-8 pr-8 text-base md:text-sm outline-none focus:border-primary" />
      {q && (
        <button onClick={() => setQ('')} aria-label="Xóa tìm kiếm"
          className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-soft hover:text-danger">
          <Icon name="x" size={14} />
        </button>
      )}
    </div>
  );
  const nutExcel = (
    <Button chiXemOk variant="secondary" icon="download" disabled={dangXuat || !!tienDo || (!viewItems.length && !mucTieu.phan)}
      onClick={laSx ? xuatExcel : xuatOqcCu}>{dangXuat ? 'Đang xuất…' : 'Xuất Excel'}</Button>
  );
  const oTich = (
    <>
      <label className="flex cursor-pointer items-center gap-1.5 text-xs text-ink-soft">
        <input type="checkbox" checked={conLoi} onChange={(e) => setConLoi(e.target.checked)} />
        Chỉ dòng còn SL lỗi
      </label>
      {chua && (
        <label className="flex cursor-pointer items-center gap-1.5 text-xs text-ink-soft"
          title="Đủ 6 điều kiện mà SL đạt < SLĐH · SL đạt ≥ SLĐH mà phân loại lỗi / sửa chưa xong · hoặc admin đã mở điều kiện">
          <input type="checkbox" checked={chiChuyen} onChange={(e) => setChiChuyen(e.target.checked)} />
          Chỉ dòng chuyển finish được ({fmtNum(soDuocChuyen)})
        </label>
      )}
      {chua && (
        <span className="inline-flex items-center gap-1 text-xs">
          <span className="text-ink-soft">Chốt finish:</span>
          <span className="inline-flex rounded-full border border-line bg-surface p-0.5">
            {[{ ma: '', ten: 'Tất cả' }, ...LOC_CHOT].map((x) => (
              <button key={x.ma || 'tat-ca'} type="button" title={x.giaiThich} onClick={() => setLocChot(x.ma)}
                className={`whitespace-nowrap rounded-full px-2.5 py-0.5 font-semibold transition ${locChot === x.ma
                  ? 'bg-primary text-white shadow-sm' : 'text-ink-soft hover:bg-surface-muted'}`}>
                {x.ten}{x.ma ? ` (${fmtNum(demLocChot[x.ma])})` : ''}
              </button>
            ))}
          </span>
        </span>
      )}
      {chua && (
        <span className="inline-flex items-center gap-1 text-xs">
          <span className="text-ink-soft">Chờ bổ sung:</span>
          <span className="inline-flex rounded-full border border-line bg-surface p-0.5">
            {[['', 'Tất cả'], ['CO', `Đang chờ (${fmtNum(soCho)})`], ['CHUA', `Chưa tiếp nhận (${fmtNum(truocLocCho.length - soCho)})`]].map(([ma, ten]) => (
              <button key={ma || 'tat-ca'} type="button" onClick={() => setLocCho(ma)}
                className={`whitespace-nowrap rounded-full px-2.5 py-0.5 font-semibold transition ${locCho === ma
                  ? 'bg-primary text-white shadow-sm' : 'text-ink-soft hover:bg-surface-muted'}`}>
                {ten}
              </button>
            ))}
          </span>
        </span>
      )}
      {!chua && (
        <label className="flex cursor-pointer items-center gap-1.5 text-xs text-ink-soft"
          title="Hàng do script dọn tồn sản xuất (hệ thống tự chạy đến giao) — mặc định không lên danh sách">
          <input type="checkbox" checked={heThong} onChange={(e) => setHeThong(e.target.checked)} />
          Gồm hàng hệ thống tự chạy
        </label>
      )}
    </>
  );
  const khoiTong = khoiMau ? (
    <KhoiTongMau dong={khoiMau} giaiThich={{
      'MỤC TIÊU FINISH': `Phần in có đợt vải hạn giao ${fmtDMY(ngayTieuDe)}`,
      'KẾT QUẢ FINISH': 'Các phần in đang xem (sau ô tìm / bộ lọc / chip) — SL FINISH = Σ nhập kho (SL đạt GN đã tích)',
      RELEASE: 'Phần in đang xem đã có SL release',
    }} />
  ) : (
    <>
      <DongTong nhan="MỤC TIÊU" t={mucTieu} tone="bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300"
        giaiThich={`Phần in có đợt vải hạn giao ${fmtDMY(ngayTieuDe)}`} />
      {chua ? (
        <DongTong nhan="CHƯA FINISH" t={ketQua} tone="bg-rose-100 text-rose-800 dark:bg-rose-950/50 dark:text-rose-300"
          giaiThich={tatCa ? 'Mọi phần in đã xác nhận chạy mà chưa finish (đang xem). Không gồm phần chạy trước 14/12/2026 mà Giao nhận chưa quét tem vào kho'
            : 'Phần in xác nhận chạy hoặc chạy hoàn tất trong khoảng ngày mà chưa finish (đang xem)'} />
      ) : (
        <DongTong nhan="KẾT QUẢ" t={ketQua} tone="bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
          giaiThich={laSx ? `Phần in finish ngày ${fmtDMY(ngayTieuDe)}` : `Phần in finish (OQC cho qua giao) ngày ${fmtDMY(ngayTieuDe)}`} />
      )}
      <span className="text-xs text-ink-soft"
        title={laSx ? 'Finish khi đủ: chạy hoàn tất · kiểm xong · phân loại lỗi xong · sửa xong · qua OQC · đã tích tem giao · SL đạt (đã tích) ≥ SLĐH' : undefined}>
        <b className="text-ink">{fmtNum(viewItems.length)}</b> code phần
      </span>
    </>
  );
  const boLoc = (
    <FieldFilters fields={FILTER_FIELDS} values={filters} open={moLoc}
      onField={(k, v) => setFilters((x) => ({ ...x, [k]: v }))}
      onClear={() => { setFilters({}); setQ(''); }} />
  );
  const chips = <ChipTabs gon tabs={FINISH_TABS} value={chip} counts={counts} onChange={setChip} />;

  const dauTrang = trang ? (
    <div className="shrink-0">
      <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="shrink-0 whitespace-nowrap text-base font-semibold text-ink">{tieuDe}</div>
        {oNgay}
        <div className="flex min-w-[18rem] flex-1 items-center gap-2">
          {oTim}
          <div className="flex shrink-0 items-center gap-2">
            <FilterToggle open={moLoc} count={soLoc} onClick={() => setMoLoc((v) => !v)} />
            {chua && <NutSuaTreHan />}
            {nutExcel}
          </div>
        </div>
      </div>
      {boLoc}
      <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-control border border-line bg-surface-muted/40 px-3 py-1.5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">{oTich}</div>
        <div className="ml-auto flex flex-wrap items-center gap-x-5 gap-y-1">{khoiTong}</div>
      </div>
      {chips}
    </div>
  ) : (
    <div className="shrink-0">
      {/* HÀNG 1 — khoảng ngày · ô tìm · Bộ lọc · ô tích · Xuất Excel */}
      <div className="mb-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
        {oNgay}
        {oTim}
        <FilterToggle open={moLoc} count={soLoc} onClick={() => setMoLoc((v) => !v)} />
        {oTich}
        <div className="ml-auto flex items-center gap-2">{chua && <NutSuaTreHan />}{nutExcel}</div>
      </div>
      {boLoc}
      {/* HÀNG 2 — khối tổng như tờ giấy, 1 hàng ngang */}
      <div className="mb-1.5 flex flex-wrap items-center gap-x-5 gap-y-1 rounded-control border border-line bg-surface-muted/40 px-3 py-1">
        {khoiTong}
      </div>
      {/* HÀNG 3 — chip loại chuyền / khu */}
      {chips}
    </div>
  );

  const noiDung = (
    <>
      {dauTrang}

      {/* VÙNG CUỘN DUY NHẤT (`min-h-0` bắt buộc — xem Danh sách release) */}
      {tienDo && (
        <div className="mb-2 flex shrink-0 items-center gap-2 rounded-control border border-primary/20 bg-primary-wash/40 px-3 py-1.5 text-xs text-ink">
          <Spinner size={14} />
          Đang tải thêm phần in… {tienDo.xong}/{tienDo.tong} lượt — số dòng đang cộng dần, Excel mở khi tải xong
        </div>
      )}
      {coTich && dongChon.length > 0 && (
        <div className="mb-2 flex shrink-0 flex-wrap items-center gap-2 rounded-control border border-primary/20 bg-primary-wash/40 px-3 py-1.5 text-xs text-ink">
          <span>Đã chọn <b>{fmtNum(dongChon.length)}</b> phần in</span>
          <Button className="!px-3 !py-1 !text-xs" loading={dangCho} disabled={soChonCho === dongChon.length} onClick={() => choNhieu(true)}>
            Chờ bổ sung ({fmtNum(dongChon.length - soChonCho)})
          </Button>
          <Button variant="secondary" className="!px-3 !py-1 !text-xs" disabled={dangCho || !soChonCho} onClick={() => choNhieu(false)}>
            Bỏ chờ bổ sung ({fmtNum(soChonCho)})
          </Button>
          <button type="button" className="ml-1 font-semibold text-ink-soft hover:text-danger" onClick={() => setChon(new Set())}>Bỏ chọn</button>
        </div>
      )}
      <div className={`${trang ? BANG_TRANG : BANG_MODAL} overflow-auto rounded-control border border-line`}>
        {laMau ? (
          <BangFinishMau items={viewItems} dongVe={dongVe} theoPhan={theoPhan} onXem={setXemDot}
            veTrangThai={(r) => (
              <>
                <div className="whitespace-nowrap text-[11px] tabular-nums text-ink-soft" title="Ngày finish">{fmtDMY(r.ngay)}</div>
                <ChotFinishChip r={r} />
              </>
            )}
            trong={loading ? (
              <tr><td colSpan={60} className="px-3 py-10 text-center text-ink-soft">
                <span className="inline-flex flex-col items-center gap-2"><Spinner size={32} />Đang tải danh sách…</span>
              </td></tr>
            ) : viewItems.length === 0 ? (
              <tr><td colSpan={60} className="px-3 py-8 text-left text-ink-soft">
                {soLoc || conLoi ? 'Không có dòng nào khớp ô tìm / bộ lọc'
                  : chip ? `Không có phần in nào thuộc ${nhanChip(chip)} trong khoảng ngày này`
                    : 'Chưa có phần in nào finish (tích tem giao đủ điều kiện) trong khoảng ngày này'}
              </td></tr>
            ) : null} />
        ) : (
        <table className="w-full text-sm">
          <thead className="sticky top-0 z-10 bg-surface-muted">
            <tr className="border-b border-line">
              {coTich && (
                <th className={`${th} w-8 text-center`}>
                  <input type="checkbox" aria-label="Chọn tất cả phần in đang xem" title={`Chọn tất cả ${fmtNum(viewItems.length)} phần in đang xem`}
                    checked={tichHet} ref={(el) => { if (el) el.indeterminate = !tichHet && dongChon.length > 0; }}
                    onChange={() => setChon(tichHet ? new Set() : new Set(viewItems.map((r) => r.phan_in_id)))} />
                </th>
              )}
              <th className={`${th} w-10 text-center`}>STT</th>
              {chua && <th className={`${th} text-left`}>Chuyển finish</th>}
              {COT.map(([ten, canh], i) => {
                const nhan = chua && ten === 'Ngày cập nhật DS' ? 'Ngày chạy / hoàn tất' : ten;
                return [
                  <th key={ten} title={giaiThich[ten] || undefined}
                    className={`${th} ${canh === 'right' ? 'text-right' : 'text-left'} ${giaiThich[ten] ? 'cursor-help' : ''}
                      ${ten === 'Ngày cập nhật kết quả' ? 'bg-yellow-100 dark:bg-yellow-900/40' : ''} ${ten === 'SL còn lại' ? 'text-danger' : ''}`}>
                    <div className="min-w-[3.5rem] max-w-[7rem] whitespace-normal leading-tight">{nhan}</div>
                  </th>,
                  // Sau cột ngày: "Kiểu finish" (Đã finish) / "Điều kiện" (Chưa finish).
                  i === 0 && laSx ? (
                    <th key="dk" className={`${th} text-left`}
                      title={chua ? 'Xanh = đạt, đỏ = còn thiếu' : 'Tự động = đủ 7 điều kiện · Chuyển tay = bấm Chuyển finish'}>
                      <div className="whitespace-normal leading-tight">{chua ? 'Điều kiện finish' : 'Kiểu finish'}</div>
                    </th>
                  ) : null,
                ];
              })}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={soCot} className="px-3 py-10 text-center text-ink-soft">
                <span className="inline-flex flex-col items-center gap-2"><Spinner size={32} />Đang tải danh sách…</span>
              </td></tr>
            ) : viewItems.length === 0 ? (
              <tr><td colSpan={soCot} className="px-3 py-8 text-center text-ink-soft">
                {soLoc || conLoi || chiChuyen || locChot || locCho ? 'Không có dòng nào khớp ô tìm / bộ lọc'
                  : chip ? `Không có phần in nào thuộc ${nhanChip(chip)} trong khoảng ngày này`
                    : chua ? 'Không có phần in nào xác nhận chạy / chạy hoàn tất mà chưa finish trong khoảng ngày này'
                      : laSx ? 'Chưa có phần in nào finish (tích tem giao đủ điều kiện) trong khoảng ngày này'
                        : 'Chưa có phần in nào được OQC cho qua giao trong khoảng ngày này'}
              </td></tr>
            ) : dongVe.map((r, i) => (
              <tr key={r.phan_in_id} onClick={laSx ? () => setXemDot(r) : undefined}
                title={laSx ? 'Bấm để xem chi tiết finish theo đợt vải' : undefined}
                className={`border-t border-line/60 hover:bg-surface-muted/50 ${laSx ? 'cursor-pointer' : ''}`}>
                {coTich && (
                  <td className={`${td} cursor-default text-center`} onClick={(e) => e.stopPropagation()}>
                    <input type="checkbox" aria-label={`Chọn ${r.ma_phan}`} checked={chon.has(r.phan_in_id)} onChange={() => tichDong(r.phan_in_id)} />
                  </td>
                )}
                {oDong[i]}
              </tr>
            ))}
          </tbody>
        </table>
        )}
        {!loading && soHien < viewItems.length && (
          <div className="sticky left-0 px-3 py-2 text-center text-xs text-ink-soft">
            Đang hiện {fmtNum(Math.min(soHien, viewItems.length))}/{fmtNum(viewItems.length)} dòng…
          </div>
        )}
      </div>

      <HuyLyDoModal muc={dongChuyen} onClose={() => setDongChuyen(null)} onXacNhan={xacNhanChuyen}
        tieuDe="Chuyển finish" nhanNut="Chuyển finish" kieuNut="primary" nhanLyDo="Lý do chuyển finish"
        goiY="Vì sao duyệt ngoại lệ (vd: khách chốt giao thiếu, hàng hư không bù, đã đủ SL — hàng sửa giao sau)..." ghiChuErp=""
        moTa={(r) => (
          <div className="space-y-1">
            <div><b>{r.ma_phan}</b> · {r.ten_khach_hang} · {r.ma_don_hang}</div>
            <div className="text-xs font-semibold text-amber-700 dark:text-amber-300">
              {KIEU_FINISH[`NGOAI_LE_${r.loai_ngoai_le}`] || ''}
            </div>
            <div className="text-xs text-ink-soft">
              SL đạt (đã tích giao) <b className="text-ink">{fmtNum(r.sl_dat)}</b> / SLĐH <b className="text-ink">{fmtNum(r.so_luong_don_hang)}</b>
              {r.loai_ngoai_le === 'SUA_DU_SL' && r.ghi_chu ? ` · Còn dở: ${r.ghi_chu}` : ''}
              {r.mo_dieu_kien && r.thieu?.length ? ` · Admin đã mở điều kiện — còn thiếu: ${r.ghi_chu}` : ''}
            </div>
          </div>
        )}
        hauQua="Phần in vào Danh sách finish ngày hôm nay. Admin hủy được ở trang Hệ thống › Mở điều kiện finish." />

      <FinishTheoDotModal phanIn={xemDot} onClose={() => setXemDot(null)} />

      <Toast toast={toast} />
    </>
  );
  // `trang` = vẽ thẳng trong trang (Sản xuất › Danh sách chưa finish · Finish › Danh sách đã finish) thay vì modal.
  if (trang) {
    return (
      // Khung cao TỰ NHIÊN, vùng cuộn của bảng cố định ~1 màn (`BANG_TRANG`) — mở bộ lọc thì trang dài ra, bảng không co (21/12/2026).
      <div className="rounded-card border border-line bg-surface px-3 py-3 sm:px-4">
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
