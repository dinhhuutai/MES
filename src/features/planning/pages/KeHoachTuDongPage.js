import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import HangDau from '../../../components/layout/HangDau';
import Icon from '../../../components/common/Icon';
import Button from '../../../components/common/Button';
import Badge from '../../../components/common/Badge';
import FieldFilters, { FilterToggle, filterRows } from '../../../components/common/FieldFilters';
import TraVeFilter from '../../../components/common/TraVeFilter';
import QrScanner from '../../../components/common/QrScanner';
import Modal from '../../../components/common/Modal';
import Toast from '../../../components/common/Toast';
import { Input } from '../../../components/common/controls';
import useToast from '../../../hooks/useToast';
import useManHep from '../../../hooks/useManHep';
import useChiXem from '../../../hooks/useChiXem';
import useNghenMap from '../../../hooks/useNghenMap';
import useLyDoNghen from '../../../hooks/useLyDoNghen';
import useSocketReload from '../../../hooks/useSocketReload';
import { listUserOptions } from '../../../services/userService';
import { layKeHoachTuDong, luuCaiDatTuDong, nhapDinhMucMay, layDinhMucErp, xacNhanKhoi, suaKeHoachTuDong, huyKeHoachTuDong, datSlNgay, traPhanInTuDong } from '../../../services/keHoachTuDongService';
import { khop } from '../../../utils/timKiem';
import { locTraVe } from '../../../utils/traVeNgay';
import { fmtNum } from '../../../utils/format';
import { gomDotCungCodePhan, dotIdsCuaDong } from '../utils/gomDotRelease1';
import { boGhim, gioChuoi, gioPhut, ngayCua, ngayNgan, phut, taoViec, thuCua, tinhLich } from '../utils/xepLich';
import { SUA_TRONG, boNhapCung, datCho, donSua, keoSau, suaBan, tachBan, tachNhom, tenChung, thaoTac, timLai, xemDat } from '../utils/thaoTacLich';
import GiaiThichMau from '../components/kehoachtudong/GiaiThichMau';
import LichMay, { tenKhoi } from '../components/kehoachtudong/LichMay';
import ChiTietKhoi, { ChiTietBan } from '../components/kehoachtudong/ChiTietKhoi';
import { DsXacNhan, DsChuaDinhMuc, DsDeLai, coBtp, khoaBtp } from '../components/kehoachtudong/DanhSachCho';
import { CachXepModal, ChonPhanInModal, HuyKeHoachModal, LuuThayDoiModal } from '../components/kehoachtudong/ThaoTacModal';
import TraPhanIn from '../components/kehoachtudong/TraPhanIn';
import CaiDatTuDongModal from '../components/kehoachtudong/CaiDatTuDongModal';

// ─────────────────────────────────────────────────────────────────────────────
// KẾ HOẠCH TỰ ĐỘNG — KHU MÁY (13/12/2026): hệ thống tự xếp đợt vải chờ Release 1 (phương án in Máy) vào máy × ca theo định mức
//   + hạn giao; người dùng chỉnh bằng kéo thả / ô nhập (khối đã chỉnh = "ghim", các khối còn lại tự xếp quanh nó) rồi bấm Xác nhận.
// Xác nhận đi qua đúng luật Release 1 ở backend: đợt Ready ⇒ lệnh; chưa Ready ⇒ Kế hoạch tạm.
// Phần chỉnh tay + thợ + BTP giữ trong phiên trình duyệt (chuyển trang quay lại không mất), chưa ghi gì xuống DB tới khi xác nhận.
// Thao tác trên lịch (14/12/2026, `utils/thaoTacLich.js`): kéo thả / ghép chạy chung / chèn / đổi chỗ / thay thế / tách — làm được cả trên kế hoạch
//   ĐÃ XÁC NHẬN chưa chạy; phần đó là NHÁP (`nhap`) tới khi bấm Lưu, vì mỗi lần lưu là ERP hủy kế hoạch cũ + nhận kế hoạch mới.
// SL MỖI NGÀY (14/12/2026): gán 1 lần, lịch tự xếp mỗi ngày đúng số đó; lưu ở máy chủ nên mọi người cùng thấy. Điện thoại: mặc định là danh sách chờ xác
//   nhận + nút quét QR code phần (`TraPhanIn`), lịch là cách xem phụ và không kéo thả. Máy tính: bộ lọc như Release 1.
// ─────────────────────────────────────────────────────────────────────────────

const ZOOM = [[9, 'Tuần'], [28, 'Ngày'], [60, 'Giờ']];
const KHOA_LUU = 'ke-hoach-tu-dong';
const TAI_LAI_MS = 5 * 60 * 1000;
const docLuu = () => { try { return JSON.parse(sessionStorage.getItem(KHOA_LUU)) || {}; } catch { return {}; } };
const SO_HOAN_TAC = 30;
const khoaCaMay = (k) => `${k.ca ? k.ca.khoa : 'NGOAI'}|${k.may}`;
const KHOA_NGHEN = (r) => ({ phan_in_id: r.phan_in_id, dot_vai_ve_id: r.dot_vai_id, ma: r.ma_phan });
const TRUONG_LOC = [
  { key: 'codePhan', label: 'Code phần', col: 'ma_phan' }, { key: 'khach', label: 'Khách hàng', col: 'ten_khach_hang' },
  { key: 'don', label: 'Đơn hàng', col: 'ma_don_hang' }, { key: 'maHang', label: 'Mã hàng', col: 'ma_hang' },
  { key: 'mauVai', label: 'Màu vải', col: 'mau_vai' }, { key: 'kichVai', label: 'Kích vải', col: 'kich_vai' }, { key: 'kichPhim', label: 'Kích phim', col: 'kich_phim' },
];
const LOC_TRONG = { truong: {}, daReady: false, choReady: false, moiNgay: false, traVe: false, traVeNgay: { from: '', to: '' } };
const daReady = (r) => (r.trang_thai ? r.trang_thai !== 'KE_HOACH_TAM' : !!r.qc_done); // kế hoạch đã ra lệnh = đợt đã Ready
const CAO_DAU_TRANG = 156; // thanh trên + hàng đầu + lề dưới của khung module
const CHU_LOI = (e) => (e && e.message) || 'Không kết nối được máy chủ';

export default function KeHoachTuDongPage() {
  const { toast, show } = useToast();
  const chiXem = useChiXem();
  const [duLieu, setDuLieu] = useState(null);
  const [loi, setLoi] = useState('');
  const [users, setUsers] = useState([]);
  const [tim, setTim] = useState('');
  const [loc, setLoc] = useState(LOC_TRONG);
  const [moLoc, setMoLoc] = useState(false);
  const manHep = useManHep();
  const [xemLich, setXemLich] = useState(false); // chỉ điện thoại: đang xem lịch thay vì danh sách
  const [quet, setQuet] = useState(false);
  const [tra, setTra] = useState(null); // phần in vừa quét: { ma, ds, chonId, dangTai, loi }
  const [pxGio, setPxGio] = useState(28);
  const [luuSua, setSua] = useState(() => ({ ...SUA_TRONG, tho: {}, btp: {}, ...docLuu() }));
  const { ghim, nhom, nhap, tho, btp } = luuSua;
  const sua = useMemo(() => ({ ghim, nhom, nhap }), [ghim, nhom, nhap]);
  const [truocDo, setTruocDo] = useState([]); // các bản `sua` trước đó, cho nút Hoàn tác
  const [chon, setChon] = useState(null);
  const [tab, setTab] = useState('CHO');
  const [nhay, setNhay] = useState(null);
  const [moCaiDat, setMoCaiDat] = useState(false);
  const [dangLuu, setDangLuu] = useState('');
  const [dangGui, setDangGui] = useState(null);
  const [tienDo, setTienDo] = useState(null);
  const [hoiNhieu, setHoiNhieu] = useState(null);
  const [loiGui, setLoiGui] = useState([]);
  const [hoiXep, setHoiXep] = useState(null); // { nguon, dich }: thả phần in này lên phần in kia
  const [chonGhep, setChonGhep] = useState(null); // đích đang chọn phần in để đổi / ghép
  const [hoiLuu, setHoiLuu] = useState(false);
  const [hoiHuy, setHoiHuy] = useState(null); // dòng kế hoạch đang hỏi hủy
  const lich = useRef(null);
  const luot = useRef(0);
  const guiRef = useRef(false); // chốt bấm đúp: state chỉ khóa nút sau khi vẽ lại

  const doiSua = useCallback((k, fn) => setSua((c) => ({ ...c, [k]: fn(c[k]) })), []);
  useEffect(() => { try { sessionStorage.setItem(KHOA_LUU, JSON.stringify(luuSua)); } catch { /* hết chỗ / chặn lưu: bỏ qua */ } }, [luuSua]);

  const load = useCallback(async () => {
    luot.current += 1; const n = luot.current;
    try {
      const r = await layKeHoachTuDong();
      if (n !== luot.current) return null;
      setDuLieu(r.data); setLoi('');
      return r.data;
    } catch (e) { if (n === luot.current) setLoi(CHU_LOI(e)); return null; }
  }, []);
  useEffect(() => { load(); const t = setInterval(load, TAI_LAI_MS); return () => clearInterval(t); }, [load]);
  useEffect(() => { listUserOptions({ limit: 500 }).then((r) => setUsers(r.data || [])).catch(() => {}); }, []);
  // Đang gửi hàng loạt thì không tải giữa chừng (mỗi phần in xong là 1 sự kiện) — gửi xong tự tải 1 lần.
  useSocketReload(['ready:confirmed', 'workflow:updated', 'production:updated', 'ke-hoach-tu-dong:dinh-muc'], () => { if (!guiRef.current) load(); }, 1500);

  const { statusDot, tgDot } = useNghenMap();
  const { hoiLyDoNghen, lyDoNghenModal } = useLyDoNghen({
    maTrang: 'KH_RELEASE1', trangThai: (r) => statusDot(r.dot_vai_id), khoa: KHOA_NGHEN, thoiGian: (r) => tgDot(r.dot_vai_id),
  });

  const dsViec = useMemo(() => (duLieu ? taoViec(gomDotCungCodePhan(duLieu.viec)) : []), [duLieu]);
  // Dữ liệu mới về: bỏ bản nháp hết hiệu lực (lệnh đã chạy / đã hủy), đổi mã việc vừa Ready.
  useEffect(() => { if (duLieu) setSua((c) => donSua(c, dsViec, duLieu.ban)); }, [duLieu, dsViec]);
  const kq = useMemo(() => (duLieu ? tinhLich(duLieu, dsViec, sua) : null), [duLieu, dsViec, sua]);

  // Khung nhìn: từ ca trước ca hiện tại tới sau việc cuối cùng 1 ngày (tối thiểu 4 ngày).
  const [tu, den] = useMemo(() => {
    if (!kq || !duLieu.ca.length) return [0, 1440];
    const ca = duLieu.ca.map((c) => [phut(c.bd), phut(c.kt)]);
    const i = Math.max(0, ca.findIndex(([, b]) => b > kq.bayGio) - 1);
    const cuoi = Math.max(kq.bayGio + 4 * 1440, ...kq.khoi.map((k) => k.kt + 1440), ...kq.may.flatMap((m) => m.ban.map((b) => b.kt)));
    return [ca[i][0], Math.min(ca[ca.length - 1][1], Math.ceil(cuoi / 1440) * 1440)];
  }, [kq, duLieu]);
  // Phần trên khung lịch cao bao nhiêu (bộ lọc mở ra / dải báo) ⇒ trừ khỏi chiều cao lịch.
  const [caoTren, setCaoTren] = useState(0);
  const doTren = useRef(null);
  const phanTren = useCallback((o) => {
    if (doTren.current) { doTren.current.disconnect(); doTren.current = null; }
    if (!o || typeof ResizeObserver === 'undefined') return;
    doTren.current = new ResizeObserver(() => setCaoTren(o.offsetHeight)); doTren.current.observe(o);
  }, []);
  const daCuon = useRef(false);
  useEffect(() => { if (kq && !daCuon.current) { daCuon.current = true; setNhay({ den: kq.bayGio, giua: true }); } }, [kq]);

  // Ô tìm + bộ lọc: lịch làm mờ phần không khớp, các danh sách chỉ giữ phần khớp. Cùng tích / cùng bỏ "Đã Ready" và "Chờ Ready" = lấy cả hai.
  const soLoc = Object.values(loc.truong).filter(Boolean).length + [loc.daReady, loc.choReady, loc.moiNgay, loc.traVe].filter(Boolean).length;
  const khopTim = useMemo(() => {
    const q = tim.trim();
    if (!q && !soLoc) return null;
    return (r) => (!q || khop([r.ma_phan, r.ma_hang, r.ten_khach_hang, r.ma_don_hang, r.ma_lenh, r.barcode_hskt, r.mau_vai].filter(Boolean).join(' '), q))
      && (loc.daReady === loc.choReady || loc.daReady === daReady(r)) && (!loc.moiNgay || r.sl_ngay > 0)
      && (!loc.traVe || locTraVe([r], loc.traVeNgay).length > 0) && filterRows([r], loc.truong, TRUONG_LOC).length > 0;
  }, [tim, loc, soLoc]);
  const doiLoc = (d) => setLoc((c) => ({ ...c, ...d }));

  // ----- QUÉT QR / GÕ MÃ PHẦN IN -----
  const luotTra = useRef(0);
  const traMa = useCallback(async (ma0, ngam) => {
    const ma = String(ma0 || '').trim();
    if (!ma) return;
    luotTra.current += 1; const n = luotTra.current;
    if (!ngam) { setChon(null); setTra({ ma, ds: null, chonId: null, dangTai: true, loi: '' }); }
    try {
      const r = await traPhanInTuDong(ma);
      if (n === luotTra.current) setTra((c) => (c && c.ma === ma ? { ...c, ds: r.data || [], dangTai: false, loi: '' } : c));
    } catch (e) { if (n === luotTra.current && !ngam) setTra((c) => (c && c.ma === ma ? { ...c, dangTai: false, loi: CHU_LOI(e) } : c)); }
  }, []);
  const maTra = useRef(''); maTra.current = tra ? tra.ma : '';
  useEffect(() => { if (duLieu && maTra.current) traMa(maTra.current, true); }, [duLieu, traMa]); // lịch vừa tải lại ⇒ kế hoạch của phần in đang mở cũng mới theo

  const khoiChon = chon && chon.loai === 'KHOI' && kq ? kq.khoi.find((k) => k.id === chon.id) : null;
  // Thanh kế hoạch đã lên máy đang chọn = mọi dòng cùng thanh (cùng giờ, cùng trạng thái) với dòng đầu đã bấm.
  const banChon = useMemo(() => {
    if (!chon || chon.loai !== 'BAN' || !kq) return null;
    const m = kq.may.find((x) => x.ban.some((r) => r.id === chon.ids[0])); const r0 = m && m.ban.find((r) => r.id === chon.ids[0]);
    if (!r0) return null;
    const cum = m.khoang.find((k) => k.ids && k.ids.includes(r0.id));
    return { rows: m.ban.filter((r) => r.tt === r0.tt && r.doi === r0.doi && (r.bd === r0.bd || chon.ids.includes(r.id))), cumNhieu: cum.ids.length > 1, ids: cum.ids };
  }, [chon, kq]);
  useEffect(() => { if (chon && kq && !khoiChon && !banChon) setChon(null); }, [chon, kq, khoiChon, banChon]);
  const chuyenCa = useMemo(() => (kq ? kq.may.flatMap((m) => m.ban).filter((r) => r.tt === 'DANG_CHAY' && r.doan.some((d) => d.chuyen && d.sl > 0)) : []), [kq]);
  const banNhap = useMemo(() => (kq ? kq.may.flatMap((m) => m.ban).filter((r) => r.goc) : []), [kq]);

  const lyDoKhoa = useCallback((k) => {
    if (k.viec.giuCho) return 'Chờ kế hoạch tạm thành lệnh';
    if (k.thuTu > 0 && k.dong.some((g) => !g.qc_done)) return 'Đợt chưa Ready: xác nhận phần đầu trước, phần dư xếp lại sau khi Ready';
    if (kq && k.kt <= kq.bayGio) return 'Khung giờ này đã qua';
    if (banNhap.some((r) => r.may === k.may || r.goc.may === k.may)) return `${k.may} có kế hoạch đã dời chưa lưu — bấm Lưu trước`;
    return '';
  }, [kq, banNhap]);

  const nhomCho = useMemo(() => {
    const m = new Map();
    (kq ? kq.khoi : []).forEach((k) => {
      if (k.viec.giuCho || (khopTim && !k.dong.some(khopTim))) return;
      const khoa = khoaCaMay(k);
      if (!m.has(khoa)) m.set(khoa, { khoa, ca: k.ca, may: k.may, khoi: [] });
      m.get(khoa).khoi.push(k);
    });
    return [...m.values()].sort((a, b) => (a.ca ? a.ca.bd : Infinity) - (b.ca ? b.ca.bd : Infinity) || a.may.localeCompare(b.may, 'vi', { numeric: true }));
  }, [kq, khopTim]);

  // ----- THAO TÁC TRÊN LỊCH -----
  const ctx = useMemo(() => ({ duLieu, dsViec, kq }), [duLieu, dsViec, kq]);
  const ghiSua = useCallback((moi) => { setTruocDo((t) => [...t.slice(1 - SO_HOAN_TAC), sua]); setSua((c) => ({ ...c, ghim: moi.ghim, nhom: moi.nhom, nhap: moi.nhap })); }, [sua]);
  // `fn` = hàm của thaoTacLich; lỗi thì báo, xong thì ghi + chọn lại đúng phần in vừa thao tác.
  const lam = useCallback((fn, ...a) => {
    const r = fn(ctx, sua, ...a);
    if (r.loi) { show(r.loi, 'error'); return null; }
    ghiSua(r.sua);
    return r.sua;
  }, [ctx, sua, ghiSua, show]);
  const chonSau = useCallback((nguon, moi) => {
    if (nguon.loai === 'BAN') { setChon(nguon); return; }
    const k = timLai(kq, tinhLich(duLieu, dsViec, moi), nguon);
    setChon(k ? { loai: 'KHOI', id: k.id } : null);
  }, [kq, duLieu, dsViec]);
  const datLai = useCallback((nguon, doi) => { const moi = lam(datCho, nguon, doi); if (moi) chonSau(nguon, moi); }, [lam, chonSau]);
  const xem = useCallback((nguon, doi) => xemDat(ctx, sua, nguon, doi), [ctx, sua]);
  const onKeo = useCallback((nguon, doi, dich) => { if (dich) setHoiXep({ nguon, dich }); else datLai(nguon, doi); }, [datLai]);
  const xepTheo = (cach) => {
    const { nguon } = hoiXep; setHoiXep(null);
    const moi = lam(thaoTac, { cach, ...hoiXep }); if (moi) chonSau(nguon, moi);
  };
  const hoanTac = () => {
    const moi = donSua({ ...truocDo[truocDo.length - 1] }, dsViec, duLieu.ban);
    setTruocDo((t) => t.slice(0, -1)); setSua((c) => ({ ...c, ghim: moi.ghim, nhom: moi.nhom, nhap: moi.nhap })); setChon(null);
  };
  const doiGhim = (fn) => ghiSua({ ...sua, ghim: fn(ghim) });
  const boNhap = (ids) => ghiSua(ids ? boNhapCung(ctx, sua, ids).sua : { ...sua, nhap: {} });
  const chonKhoi = useCallback((k) => { setChon({ loai: 'KHOI', id: k.id }); setNhay({ den: k.bd, may: k.may, giua: true, muot: true }); }, []);

  // ----- XÁC NHẬN -----
  const guiDs = async (ds) => {
    if (guiRef.current || !ds.length) return;
    guiRef.current = true; setHoiNhieu(null); setLoiGui([]);
    try {
      if (!(await hoiLyDoNghen(ds.flatMap((k) => k.dong.flatMap((g) => g._dots))))) return;
      const loiDs = []; let lenh = 0; let tam = 0; let thoChua = false;
      for (let i = 0; i < ds.length; i += 1) {
        const k = ds[i];
        setDangGui(k.id); setTienDo({ xong: i, tong: ds.length });
        // Chạy chung với kế hoạch đã xác nhận ⇒ cùng giờ kết thúc (phần lâu nhất).
        const voi = k.chung && kq.may.flatMap((m) => m.ban).find((r) => r.id === k.chung);
        for (const g of k.dong) {
          const dm = (k.viec.dmDong ? k.viec.dmDong[g._key] : k.viec.dm)[k.may];
          try {
            // eslint-disable-next-line no-await-in-loop
            const r = await xacNhanKhoi({
              dotVaiIds: dotIdsCuaDong(g), may: k.may, bd: gioChuoi(k.bd), kt: gioChuoi(Math.max(k.kt, voi ? voi.kt : 0)), soLuong: k.sl[g._key],
              thoIn: tho[khoaCaMay(k)] || null, btp: !!btp[`${g._key}#${k.thuTu}`], dinhMuc: dm.sp_gio,
            });
            lenh += r.data?.created_count || 0; tam += r.data?.ke_hoach_tam_count || 0; thoChua = thoChua || !!r.data?.tho_in_chua_luu;
          } catch (e) { loiDs.push(`${g.ma_phan}: ${CHU_LOI(e)}`); }
        }
      }
      const xongId = new Set(ds.map((k) => k.viecId));
      setSua((c) => ({
        ...c, ghim: Object.fromEntries(Object.entries(c.ghim).filter(([id]) => !xongId.has(id))),
        btp: Object.fromEntries(Object.entries(c.btp).filter(([id]) => !ds.some((k) => khoaBtp(k).includes(id)))),
      }));
      setTruocDo([]);
      setLoiGui(loiDs);
      const kqChu = [lenh && `${lenh} lệnh`, tam && `${tam} kế hoạch tạm`].filter(Boolean).join(' + ');
      if (kqChu) show(`Đã tạo ${kqChu}${thoChua ? ' (chưa lưu được thợ in)' : ''}`);
      setChon(null);
      await load();
    } finally { guiRef.current = false; setDangGui(null); setTienDo(null); }
  };

  // ----- LƯU / HỦY KẾ HOẠCH ĐÃ XÁC NHẬN ----- (1 kế hoạch = 1 lần gọi, lần lượt)
  const loaiKh = (r) => (r.trang_thai === 'KE_HOACH_TAM' ? 'TAM' : 'LENH');
  const luuNhap = async (lyDo) => {
    if (guiRef.current) return;
    guiRef.current = true; setHoiLuu(false); setLoiGui([]);
    const loiDs = []; const xong = []; const ds = banNhap;
    try {
      for (let i = 0; i < ds.length; i += 1) {
        const r = ds[i]; const n = nhap[r.id]; const { goc } = r; setTienDo({ xong: i, tong: ds.length });
        const bd = gioChuoi(n.bd); const kt = gioChuoi(n.kt); const doiMay = n.may !== goc.may;
        try {
          // eslint-disable-next-line no-await-in-loop
          await suaKeHoachTuDong(loaiKh(r), r.id, {
            ...(doiMay || bd !== goc.bd || kt !== goc.kt ? { may: n.may, bd, kt } : {}), ...(r.sl !== goc.sl ? { soLuong: r.sl } : {}),
            ...((r.tho_in || '') !== (goc.tho_in || '') ? { thoIn: r.tho_in || '' } : {}), ...(doiMay && r.sp_gio ? { dinhMuc: r.sp_gio } : {}), ...(lyDo ? { lyDo } : {}),
          });
          xong.push(r.id);
        } catch (e) { loiDs.push(`${r.ma_phan}: ${CHU_LOI(e)}`); }
      }
      setSua((c) => ({ ...c, nhap: Object.fromEntries(Object.entries(c.nhap).filter(([id]) => !xong.includes(id))) }));
      setTruocDo([]); setLoiGui(loiDs);
      if (xong.length) show(`Đã lưu ${xong.length} kế hoạch`);
      await load();
    } finally { guiRef.current = false; setTienDo(null); }
  };
  const huyKeHoach = async (r, lyDo, keo) => {
    if (guiRef.current) return;
    guiRef.current = true; setDangLuu('HUY');
    try {
      await huyKeHoachTuDong(loaiKh(r), r.id, lyDo);
      const sau = keo ? keoSau(ctx, sua, [r.id]).sua : sua; const { [r.id]: _bo, ...nhapCon } = sau.nhap;
      setSua((c) => ({ ...c, nhap: nhapCon })); setTruocDo([]); setHoiHuy(null); setChon(null);
      const moi = await load();
      // Phần in vừa hủy về Release 1: để riêng ở mục Để lại, đừng tự xếp lại ngay vào chỗ vừa hủy.
      const coTruoc = new Set(dsViec.map((v) => v.id));
      const cua = moi ? taoViec(gomDotCungCodePhan(moi.viec)).filter((v) => v.dong.some((g) => g.phan_in_id === r.phan_in_id)) : [];
      const ve = cua.filter((v) => !coTruoc.has(v.id));
      if (ve.length) { doiSua('ghim', (g) => ({ ...g, ...Object.fromEntries(ve.map((v) => [v.id, { bo: true }])) })); setTab('LAI'); } else if (cua.length) setChon({ loai: 'KHOI', id: `${cua[0].id}#0` }); // cùng set với phần đang chờ xếp ⇒ nhập vào khối đó, mở ra cho thấy
      show(ve.length ? 'Đã hủy kế hoạch — phần in nằm ở mục Để lại' : 'Đã hủy kế hoạch');
    } catch (e) { show(CHU_LOI(e), 'error'); } finally { guiRef.current = false; setDangLuu(''); }
  };
  const khoaHuy = (r) => ((r.goc || r).ngay < ngayCua(kq.bayGio) ? 'Đã qua ngày kế hoạch' : '');

  // ----- ĐỊNH MỨC + CÀI ĐẶT -----
  const luu = async (ten, goi, xong) => {
    setDangLuu(ten);
    try { await goi(); await load(); show(xong); return true; } catch (e) { show(CHU_LOI(e), 'error'); return false; } finally { setDangLuu(''); }
  };
  const luuSlNgay = (khoa, n) => luu('SL', () => datSlNgay(khoa, n), n ? `Đã gán ${fmtNum(n)} mỗi ngày` : 'Đã bỏ số lượng mỗi ngày');
  const luuDinhMuc = (hsktId, b) => luu('DM', () => nhapDinhMucMay({ hsktId, ...b }), 'Đã lưu định mức');

  if (!duLieu) {
    return (
      <div className="flex h-60 flex-col items-center justify-center gap-3 text-sm text-ink-soft">
        {loi ? <><span>{loi}</span><Button chiXemOk variant="secondary" onClick={load}>Tải lại</Button></> : 'Đang xếp lịch…'}
      </div>
    );
  }

  const tichBtp = (k, v) => doiSua('btp', (b) => ({ ...b, ...Object.fromEntries(khoaBtp(k).map((x) => [x, v])) }));
  const soTre = kq.khoi.filter((k) => k.han === 'TRE').length;
  const soCho = nhomCho.reduce((s, n) => s + n.khoi.length, 0);
  const soGhim = Object.keys(ghim).filter((id) => !ghim[id].bo).length;
  const dich = khoiChon ? { loai: 'KHOI', id: khoiChon.id } : banChon ? { loai: 'BAN', ids: banChon.ids } : null;
  const TABS = [['CHO', 'Chờ xác nhận', soCho], ['DM', 'Chưa định mức', kq.chuaDinhMuc.length], ['LAI', 'Để lại', kq.deLai.length + kq.chuaXep.length]];
  const cuonNgay = (n) => { if (lich.current) lich.current.querySelector('.overflow-auto')?.scrollBy({ left: n * 24 * pxGio, behavior: 'smooth' }); };
  const khopViec = (v) => !khopTim || v.dong.some(khopTim);
  const doiKieuXem = (v) => { setXemLich(v); if (v) setNhay({ den: kq.bayGio, giua: true }); };
  const moTrongTra = (nguon, bd, may) => { setChon(nguon); if (!manHep) setNhay({ den: bd, may, giua: true, muot: true }); };
  const cungCa = hoiNhieu && hoiNhieu.every((k) => khoaCaMay(k) === khoaCaMay(hoiNhieu[0]));
  const nut = 'flex h-9 items-center justify-center rounded-control border border-line bg-surface px-2.5 text-sm font-medium text-ink-soft hover:bg-surface-muted';

  return (
    <div>
      <HangDau>
        <div className="flex w-full flex-wrap items-center gap-2">
          <Button chiXemOk icon="scan-line" onClick={() => setQuet(true)} className="w-full !py-3 !text-base lg:hidden">Quét QR code phần</Button>
          <div className="relative min-w-0 flex-1 lg:w-60 lg:flex-none">
            <Icon name="search" size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft" />
            <Input value={tim} onChange={(e) => setTim(e.target.value)} placeholder="Code phần, mã hàng, khách…" className="!h-10 !pl-9 lg:!h-9"
              enterKeyHint="search" onKeyDown={(e) => { if (e.key === 'Enter' && /\d{3}/.test(tim)) { traMa(tim); e.currentTarget.select(); } }} />
          </div>
          <span className="hidden lg:block"><Button chiXemOk variant="secondary" icon="scan-line" onClick={() => setQuet(true)} className="!h-9 !px-3 !py-0">Quét</Button></span>
          <span className="[&>button]:!h-10 [&>button]:!px-3 [&>button]:!py-0 lg:[&>button]:!h-9"><FilterToggle open={moLoc} count={soLoc} onClick={() => setMoLoc((v) => !v)} /></span>
          <div className="flex w-full overflow-hidden rounded-control border border-line lg:hidden">
            {[[false, 'Danh sách'], [true, 'Lịch máy']].map(([v, ten]) => (
              <button key={ten} type="button" onClick={() => doiKieuXem(v)} className={`h-10 flex-1 text-sm font-semibold ${xemLich === v ? 'bg-primary text-white' : 'bg-surface text-ink-soft'}`}>{ten}</button>
            ))}
          </div>
          <div className={`${xemLich ? 'flex' : 'hidden'} items-center gap-1 lg:flex`}>
            <button type="button" className={nut} onClick={() => cuonNgay(-1)} aria-label="Lùi 1 ngày"><Icon name="chevron-left" size={16} /></button>
            <button type="button" className={nut} onClick={() => setNhay({ den: kq.bayGio, giua: true, muot: true })}>Bây giờ</button>
            <button type="button" className={nut} onClick={() => cuonNgay(1)} aria-label="Tới 1 ngày"><Icon name="chevron-right" size={16} /></button>
          </div>
          <div className={`${xemLich ? 'flex' : 'hidden'} overflow-hidden rounded-control border border-line lg:flex`}>
            {ZOOM.map(([px, ten]) => (
              <button key={px} type="button" onClick={() => { setPxGio(px); setNhay({ den: khoiChon ? khoiChon.bd : kq.bayGio, giua: true }); }}
                className={`h-9 px-3 text-sm font-medium ${pxGio === px ? 'bg-primary text-white' : 'bg-surface text-ink-soft hover:bg-surface-muted'}`}>{ten}</button>
            ))}
          </div>
          {chuyenCa.length > 0 && (
            <button type="button" title="Phần chưa in kịp của lệnh đang chạy, sang ca sau — bấm để tới" onClick={() => { const r = chuyenCa[0]; setChon({ loai: 'BAN', ids: [r.id] }); setNhay({ den: r.doan.find((d) => d.chuyen).bd, may: r.may, giua: true, muot: true }); }}>
              <Badge tone="warning">{chuyenCa.length} lệnh chuyển ca · {fmtNum(chuyenCa.reduce((s, r) => s + r.doan.filter((d) => d.chuyen).reduce((a, d) => a + d.sl, 0), 0))}</Badge>
            </button>
          )}
          {soTre > 0 && <Badge tone="danger">{soTre} trễ hạn giao</Badge>}
          <div className="ml-auto flex items-center gap-2">
            {truocDo.length > 0 && <button type="button" className={nut} onClick={hoanTac}><Icon name="undo" size={15} className="mr-1.5" /> Hoàn tác</button>}
            {soGhim > 0 && <button type="button" className={nut} onClick={() => { ghiSua({ ...sua, nhom: {}, ghim: Object.fromEntries(Object.entries(ghim).filter(([, v]) => v.bo)) }); setChon(null); }}>Xếp lại từ đầu</button>}
            <GiaiThichMau className={nut} />
            <button type="button" className={nut} onClick={() => setMoCaiDat(true)} title="Cài đặt" aria-label="Cài đặt"><Icon name="settings" size={17} /></button>
          </div>
        </div>
      </HangDau>

      <div ref={phanTren} className="flow-root">
      {moLoc && (
        <div className="mb-2 flex flex-wrap items-center gap-x-5 gap-y-2 rounded-control border border-line bg-surface px-3 py-2 text-sm text-ink">
          {[['daReady', 'Đã Ready'], ['choReady', 'Chờ Ready'], ['moiNgay', 'Có SL mỗi ngày']].map(([k, ten]) => (
            <label key={k} className="flex items-center gap-1.5"><input type="checkbox" className="h-4 w-4 accent-primary" checked={loc[k]} onChange={(e) => doiLoc({ [k]: e.target.checked })} /> {ten}</label>
          ))}
          <TraVeFilter checked={loc.traVe} onChecked={(v) => doiLoc({ traVe: v })} range={loc.traVeNgay} onRange={(v) => doiLoc({ traVeNgay: v })} />
          {soLoc > 0 && <button type="button" onClick={() => setLoc(LOC_TRONG)} className="ml-auto text-xs font-medium text-ink-soft underline hover:text-danger">Xóa hết bộ lọc</button>}
        </div>
      )}
      <FieldFilters fields={TRUONG_LOC} values={loc.truong} open={moLoc} onField={(k, v) => setLoc((c) => ({ ...c, truong: { ...c.truong, [k]: v } }))} onClear={() => doiLoc({ truong: {} })} />
      {loi && <p className="mb-2 rounded-control bg-rose-50 px-3 py-2 text-sm text-rose-700">Chưa tải lại được dữ liệu mới: {loi}</p>}
      {loiGui.length > 0 && (
        <div className="mb-2 flex items-start gap-2 rounded-control bg-rose-50 px-3 py-2 text-sm text-rose-700">
          <Icon name="alert-triangle" size={16} className="mt-0.5 shrink-0" />
          <ul className="min-w-0 flex-1 space-y-0.5">{loiGui.map((l) => <li key={l} className="break-words">{l}</li>)}</ul>
          <button type="button" onClick={() => setLoiGui([])} aria-label="Đóng"><Icon name="x" size={16} /></button>
        </div>
      )}

      {banNhap.length > 0 && (
        <div className="mb-2 flex flex-wrap items-center gap-2 rounded-control border border-amber-300 bg-amber-50 px-3 py-1.5 text-sm text-amber-900">
          <span className="mr-auto"><b>{banNhap.length}</b> kế hoạch đã xác nhận đổi chỗ, chưa lưu</span>
          <Button chiXemOk variant="ghost" disabled={!!tienDo} onClick={() => boNhap(null)} className="!px-3 !py-1.5">Bỏ</Button>
          <Button icon="save" loading={!!tienDo} onClick={() => setHoiLuu(true)} className="!px-3 !py-1.5">Lưu</Button>
        </div>
      )}

      </div>

      {/* `--tren` = chiều cao mọi thứ phía trên khung lịch (bộ lọc, dải báo lỗi, dải chưa lưu) ⇒ lịch luôn vừa màn hình */}
      <div className="flex flex-col gap-3 lg:h-[calc(100dvh-var(--tren))] lg:min-h-[420px] lg:flex-row" style={{ '--tren': `${CAO_DAU_TRANG + caoTren}px` }}>
        <div ref={lich} className={`h-[62dvh] min-w-0 lg:block lg:h-full lg:flex-1 ${xemLich ? '' : 'hidden'}`}>
          <LichMay kq={kq} tu={tu} den={den} pxGio={pxGio} chon={chon} onChon={setChon} onKeo={onKeo} xem={xem} khopTim={khopTim} dangGui={dangGui} chiXem={chiXem || !!tienDo || manHep} nhay={nhay} />
        </div>
        <aside data-phai className={`flex min-h-0 flex-col overflow-hidden border-line bg-surface lg:static lg:z-auto lg:w-[336px] lg:shrink-0 lg:rounded-card lg:border lg:p-0 ${chon || tra ? 'fixed inset-0 z-50 pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)]' : 'rounded-card border'}`}>
          {khoiChon ? (
            <ChiTietKhoi khoi={khoiChon} kq={kq} duLieu={duLieu} users={users} tho={tho[khoaCaMay(khoiChon)] || ''} onTho={(v) => doiSua('tho', (t) => ({ ...t, [khoaCaMay(khoiChon)]: v }))}
              btp={coBtp(btp, khoiChon)} onBtp={(v) => tichBtp(khoiChon, v)} onDat={(doi) => datLai(dich, doi)} onGhep={() => setChonGhep(dich)}
              chungVoi={khoiChon.chung ? tenChung(kq.may.flatMap((m) => m.ban).filter((r) => r.id === khoiChon.chung)) : ''} onTach={(id) => { if (lam(tachNhom, khoiChon.viecId, id)) setChon(null); }}
              onTuDong={() => doiGhim((g) => boGhim(g, khoiChon.viecId))} onDeLai={() => { doiGhim((g) => ({ ...g, [khoiChon.viecId]: { bo: true } })); setChon(null); }}
              onXacNhan={() => guiDs([khoiChon])} dangGui={!!tienDo} lyDoKhoa={lyDoKhoa(khoiChon)} onLuuDinhMuc={luuDinhMuc} dangLuuDm={dangLuu === 'DM'}
              onSlNgay={luuSlNgay} dangLuuSl={dangLuu === 'SL'} chiXem={chiXem} onLayErp={(id) => luu('DM', () => layDinhMucErp(id), 'Đã lấy định mức từ ERP')} onDong={() => setChon(null)} />
          ) : banChon ? (
            <ChiTietBan rows={banChon.rows} kq={kq} users={users} cumNhieu={banChon.cumNhieu} chiXem={chiXem} onDat={(doi) => datLai({ loai: 'BAN', ids: banChon.rows.map((r) => r.id) }, doi)}
              onSua={(id, d) => lam(suaBan, id, d)} onTach={(id) => { if (lam(tachBan, id)) setChon({ loai: 'BAN', ids: [id] }); }} onHuy={setHoiHuy} khoaHuy={khoaHuy}
              onGhep={() => setChonGhep(dich)} onLuu={() => setHoiLuu(true)} onBo={() => boNhap(banChon.rows.map((r) => r.id))} dangGui={!!tienDo} onDong={() => setChon(null)} />
          ) : tra ? (
            <TraPhanIn tra={tra} kq={kq} chiXem={chiXem} lyDoKhoa={lyDoKhoa} dangGui={!!tienDo} onQuet={() => setQuet(true)} onDong={() => setTra(null)} onTaiLai={() => traMa(tra.ma)}
              onChonPhanIn={(id) => setTra((c) => ({ ...c, chonId: id }))} onMoKhoi={(k) => moTrongTra({ loai: 'KHOI', id: k.id }, k.bd, k.may)}
              onMoBan={(id) => { const r = kq.may.flatMap((m) => m.ban).find((b) => b.id === id); moTrongTra({ loai: 'BAN', ids: [id] }, r.bd, r.may); }}
              onXacNhan={(ds) => (ds.length > 1 ? setHoiNhieu(ds) : guiDs(ds))} onSlNgay={luuSlNgay} dangLuuSl={dangLuu === 'SL'}
              onXepLai={(id) => doiGhim((g) => boGhim(g, id))} onNhapDinhMuc={() => { setTra(null); setTab('DM'); }} />
          ) : (
            <>
              <div className="flex shrink-0 border-b border-line">
                {TABS.map(([k, ten, n]) => (
                  <button key={k} type="button" onClick={() => setTab(k)}
                    className={`flex-1 whitespace-nowrap border-b-2 px-1.5 py-2.5 text-xs font-semibold ${tab === k ? 'border-primary text-primary' : 'border-transparent text-ink-soft hover:text-ink'}`}>
                    {ten} <span className={k === 'DM' && n ? 'text-amber-600' : ''}>{n}</span>
                  </button>
                ))}
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto">
                {tab === 'CHO' && <DsXacNhan nhom={nhomCho} users={users} tho={tho} onTho={(k, v) => doiSua('tho', (t) => ({ ...t, [k]: v }))} btp={btp} onBtp={tichBtp}
                  onChon={chonKhoi} chonId={chon && chon.id} onXacNhan={(k) => guiDs([k])} onXacNhanNhieu={(ds) => (ds.length > 1 ? setHoiNhieu(ds) : guiDs(ds))} lyDoKhoa={lyDoKhoa} dangGui={dangGui} />}
                {tab === 'DM' && <DsChuaDinhMuc viec={kq.chuaDinhMuc.filter(khopViec)} duLieu={duLieu} onLuu={luuDinhMuc} dangLuu={dangLuu === 'DM'} />}
                {tab === 'LAI' && <DsDeLai deLai={kq.deLai.filter(khopViec)} chuaXep={kq.chuaXep.filter((x) => khopViec(x.viec))} onXepLai={(id) => doiGhim((g) => boGhim(g, id))} />}
              </div>
            </>
          )}
        </aside>
      </div>

      {hoiNhieu && (
        <Modal open onClose={() => setHoiNhieu(null)} size="md" title={cungCa ? `Xác nhận ${hoiNhieu.length} phần in — ${hoiNhieu[0].may}${hoiNhieu[0].ca ? ` · ca ${hoiNhieu[0].ca.ma} ${ngayNgan(hoiNhieu[0].ca.ngay)}` : ''}` : `Xác nhận ${hoiNhieu.length} kế hoạch`}
          footer={<><Button chiXemOk variant="ghost" onClick={() => setHoiNhieu(null)}>Hủy</Button><Button icon="check" onClick={() => guiDs(hoiNhieu)}>Xác nhận</Button></>}>
          <div className="divide-y divide-line">
            {hoiNhieu.map((k) => (
              <div key={k.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span className="min-w-0"><span className="block truncate font-semibold text-ink">{tenKhoi(k)}</span>
                  <span className="text-xs text-ink-soft">{cungCa ? '' : `${k.may} · ${thuCua(ngayCua(k.bd))} ${ngayNgan(ngayCua(k.bd))} `}{gioPhut(k.bd)} – {gioPhut(k.kt)}{coBtp(btp, k) ? ' · BTP' : ''}{k.canhBao.length ? <span className="text-amber-600"> · {k.canhBao.join(' · ')}</span> : ''}</span></span>
                <span className="shrink-0 font-semibold tabular-nums">{fmtNum(k.tongSl)}</span>
              </div>
            ))}
          </div>
        </Modal>
      )}
      {tienDo && tienDo.tong > 1 && <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full bg-ink px-4 py-2 text-sm font-medium text-surface shadow-card-hover">Đang gửi {tienDo.xong + 1}/{tienDo.tong}</div>}
      <CaiDatTuDongModal open={moCaiDat} onClose={() => setMoCaiDat(false)} duLieu={duLieu} kq={kq} dangLuu={dangLuu === 'CD'}
        onLuu={(b) => luu('CD', () => luuCaiDatTuDong(b), 'Đã lưu cài đặt').then((ok) => ok && setMoCaiDat(false))} />
      {hoiXep && <CachXepModal hoi={hoiXep} duLieu={duLieu} dsViec={dsViec} kq={kq} sua={sua} onChon={xepTheo} onDong={() => setHoiXep(null)} />}
      {chonGhep && <ChonPhanInModal dich={chonGhep} kq={kq} onChon={(nguon) => { setHoiXep({ nguon, dich: chonGhep }); setChonGhep(null); }} onDong={() => setChonGhep(null)} />}
      {hoiLuu && banNhap.length > 0 && <LuuThayDoiModal rows={banNhap} onLuu={luuNhap} onDong={() => setHoiLuu(false)} />}
      {hoiHuy && <HuyKeHoachModal row={hoiHuy} dangGui={dangLuu === 'HUY'} onDong={() => setHoiHuy(null)} onHuy={(lyDo, keo) => huyKeHoach(hoiHuy, lyDo, keo)}
        coSau={Object.keys(keoSau(ctx, sua, [hoiHuy.id]).sua.nhap).length > Object.keys(nhap).length} />}
      <QrScanner open={quet} onClose={() => setQuet(false)} title="Quét QR code phần" onResult={(ma) => { setQuet(false); traMa(ma); }} />
      {lyDoNghenModal}
      <Toast toast={toast} />
    </div>
  );
}
