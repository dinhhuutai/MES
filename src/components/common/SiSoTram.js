import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Modal from './Modal';
import Button from './Button';
import Badge from './Badge';
import Icon from './Icon';
import Spinner from './Spinner';
import Pagination from './Pagination';
import DateRangePicker from './DateRangePicker';
import Toast from './Toast';
import { Field, Input, Select } from './controls';
import useToast from '../../hooks/useToast';
import useSocketReload from '../../hooks/useSocketReload';
import { fmtNum, fmtDate, ngayLocalISO } from '../../utils/format';
import { laySiSo, laySiSoChiTiet, laySiSoNgayGiao } from '../../services/siSoService';
import { useSiSoLocHienTai } from '../../hooks/useSiSoLoc';
import PhuongAnInBadge from './PhuongAnInBadge';
import NutLeadTime from './BangLeadTime';

// ─────────────────────────────────────────────────────────────────────────────
// "SĨ SỐ" CHECKPOINT — dải 1 HÀNG nằm THẲNG HÀNG với breadcrumb, mép phải màn xác nhận:
//   Tồn đầu kỳ · Nhận trong kỳ · Làm được trong kỳ · Tồn cuối kỳ
// Bấm 1 ô → modal danh sách chi tiết (bảng đầy đủ như "Danh sách release") + bộ lọc + xuất Excel.
//
// ⚠⚠ NƠI RENDER LÀ `components/layout/ModuleLayout.js` (hàng breadcrumb), KHÔNG phải trong trang.
//   Trang khai mã màn bằng khóa `siSo` ở `constants/modules.js` — thêm màn mới chỉ sửa 1 chỗ đó.
//   Vì nằm ở hàng breadcrumb (cao ~20px) nên dải này phải **1 HÀNG, cao ~28px**: đừng thêm dòng
//   nhãn phía trên như bản cũ, sẽ đội breadcrumb lên và lệch hàng.
//
// ⚠ 4 số LUÔN CÂN: Tồn đầu + Nhận − Làm được = Tồn cuối (mô hình khoảng [tg_vào, tg_ra) ở backend).
//   Nếu backend trả `can=false` thì hiện dấu cảnh báo thay vì im lặng cho số sai.
//
// ⚠ 2 TRỤC NGÀY: "kỳ" (ô ngày ở đầu modal) là mốc VÀO/RA trạm — trục của 4 con số;
//   "lọc thêm theo ngày" là ngày NGHIỆP VỤ khác (nhận vải · lên MES · hạn giao …), chỉ thu hẹp tập
//   đang xét. Đừng gộp 2 thứ này.
//
// ⚠⚠ TỰ NHẢY KHI CÓ NGƯỜI XÁC NHẬN (18/08/2026): 4 số này là ẢNH CHỤP hàng đợi, mà mỗi trạm do
//   NHIỀU MÁY thao tác ⇒ tải 1 lần lúc mở trang là ôm số cũ cả buổi. Nay nghe socket, gộp trong
//   `DELAY_SOCKET` ms thành ĐÚNG 1 lần tải.
// ⚠ Dùng MỘT bộ sự kiện chung cho cả 12 màn thay vì map theo `maTrang`: thiếu 1 sự kiện là số
//   "đứng im" — đúng lỗi đang phải sửa — trong khi thừa chỉ tốn 1 query đếm (đo prod 41–493ms).
// ⚠ CỐ Ý BỎ `dashboard:refresh`: job phơi khô bắn kèm sự kiện đó, mà 2 sự kiện kia (`drying:updated`,
//   `quality:updated`) đã phủ; nghe thêm chỉ nhân đôi số lần tải.
// ⚠ Tải lại phải NGẦM (`tai(true)` — không bật spinner): dải nằm ngay hàng breadcrumb, nháy spinner
//   mỗi lần đồng nghiệp xác nhận là rất chối mắt.
// ─────────────────────────────────────────────────────────────────────────────

const SU_KIEN = ['ready:confirmed', 'workflow:updated', 'production:updated',
  'quality:updated', 'delivery:updated', 'drying:updated'];
// 21/10/2026: 800 → 1500 ms — xưởng xác nhận dồn dập (quét liên tục) thì gộp được nhiều lượt thành 1 lần tải; số vẫn
// luôn mới vì backend xóa cache ngay khi có thao tác ghi (`backend/src/utils/cacheDoc.js`).
const DELAY_SOCKET = 1500;

// Bộ lọc của TRANG gửi lên với tiền tố `t_` để KHÔNG đụng bộ lọc riêng trong modal — backend AND
// 2 tầng với nhau (`dungLocKep`). Trộn chung 1 tên khóa thì tầng này đè mất tầng kia.
const thamSoTrang = (goiLoc) => {
  let loc = {};
  try { loc = JSON.parse(goiLoc || '{}') || {}; } catch (e) { loc = {}; }
  return Object.entries(loc).reduce((a, [k, v]) => (
    v === undefined || v === null || v === '' ? a : { ...a, [`t_${k}`]: v }
  ), {});
};

// ─── ĐƠN VỊ ĐẾM — nhớ theo TỪNG NGƯỜI, TỪNG MÀN (localStorage) ───────────────
// ⚠⚠ Người dùng chốt 21/08/2026: mỗi màn mặc định đếm theo đơn vị mà BẢNG bên dưới đang vẽ
//   (READY → phần in · Release 1/KH tạm → đợt vải · Test Run/Release 2/Xác nhận chạy/Gia công →
//   LỆNH SX · KCS/Sửa/OQC/Giao → tem). Ai muốn khác thì bấm nút đổi, máy NHỚ lựa chọn đó.
// ⚠ Danh sách đơn vị + mặc định do BACKEND quyết (`utils/siSoTram.js` `MAN[].donVis`) — FE chỉ hiển
//   thị. Đơn vị lưu trong máy mà backend không còn hỗ trợ ⇒ backend tự lùi về mặc định và trả về
//   `don_vi` thật, nút toggle bám theo giá trị đó (KHÔNG bám `donVi` cục bộ) nên không lệch.
// ⚠ localStorage NÉM LỖI ở chế độ riêng tư / bị chặn ⇒ bọc try/catch, hỏng thì coi như chưa chọn.
const KHOA_LS = (maTrang) => `siso.donVi.${maTrang}`;
const docDonVi = (maTrang) => {
  try { return localStorage.getItem(KHOA_LS(maTrang)) || ''; } catch (e) { return ''; }
};
const ghiDonVi = (maTrang, v) => {
  try { localStorage.setItem(KHOA_LS(maTrang), v); } catch (e) { /* bỏ qua */ }
};

const O_LIST = [
  { ma: 'ton_dau', ten: 'Tồn đầu kỳ', ngan: 'Đầu', mau: 'text-ink-soft' },
  { ma: 'nhan', ten: 'Nhận trong kỳ', ngan: 'Nhận', mau: 'text-primary' },
  { ma: 'lam_duoc', ten: 'Làm được trong kỳ', ngan: 'Xong', mau: 'text-emerald-600' },
  { ma: 'ton_cuoi', ten: 'Tồn cuối kỳ', ngan: 'Cuối', mau: 'text-ink' },
];

// ─── Ô SỐ + POPOVER "THEO NGÀY GIAO" (04/09/2026) ────────────────────────────
// Hover vào ô ⇒ hiện con số đó tách theo NGÀY GIAO (hạn giao hàng); bấm 1 dòng ⇒ mở danh sách chi
// tiết đã lọc sẵn đúng ngày đó. Nguồn: `GET /si-so/:maTrang/:o/ngay-giao` — CÙNG bộ lọc, CÙNG điều
// kiện ô với 4 con số nên Σ các dòng LUÔN bằng con số trên ô (backend đã kiểm 27/27).
//
// ⚠⚠ POPOVER PHẢI `position: fixed` + đo `getBoundingClientRect`, KHÔNG `absolute`: dải "Theo dõi"
//   nằm trong hàng breadcrumb của `ModuleLayout`, dùng `absolute` là bị cắt cụt ngay mép hàng đó
//   (đúng bẫy đã ghi ở `ThDangO` của *Danh sách release*).
// ⚠ CHỈ tải khi người dùng thật sự hover (không tải sẵn cho cả 4 ô) — mỗi lượt là 1 query gom nhóm.
// ⚠ Danh sách có thể DÀI (đo prod: 27 ngày giao ở Release 1) ⇒ hộp cuộn, không giới hạn số dòng.
//
// ⚠⚠ DÙNG Ở **2 CHỖ** (09/09/2026): dải "Theo dõi" ở hàng breadcrumb (`kieu='dai'`) và **4 chip bên
//   trong modal danh sách** (`kieu='chip'`). Phải có ở CẢ HAI vì khi modal mở thì overlay của
//   `Dialog` phủ kín màn ⇒ **không hover tới được ô ngoài breadcrumb nữa** (người dùng báo 09/09:
//   *"hover vào Xong thì đang bị che cái modal"*). Nâng z-index KHÔNG chữa được — vấn đề là
//   pointer-events của overlay, không phải thứ tự vẽ.
// ⚠ Đừng chép logic popover ra chỗ thứ hai: 2 bản sẽ lệch nhau (tham số tải, luật xóa cache…).
function ONut({ o, so, nhanKy, maTrang, ky, donVi, goiLoc, onMo, onMoNgayGiao, kieu = 'dai', dangChon = false }) {
  const [hienNG, setHienNG] = useState(false);
  const [viTri, setViTri] = useState(null);
  const [ds, setDs] = useState(null);
  const [dangTaiNG, setDangTaiNG] = useState(false);
  const nutRef = useRef(null);
  const timerRef = useRef(null);

  const moPopover = () => {
    const el = nutRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    // ⚠⚠ KẸP VÀO TRONG MÀN HÌNH (fix 22/09/2026 — "hover vào thì modal bị che mất"): dải "Theo dõi"
    //   nằm sát MÉP PHẢI nên neo theo `r.left` thì hộp rộng 288px tràn ra ngoài viewport, mất nửa hộp.
    //   Ngang: dịch sang trái cho vừa; dọc: không đủ chỗ phía dưới thì lật lên TRÊN ô.
    const W = 288;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const left = Math.max(8, Math.min(r.left, vw - W - 8));
    const choDuoi = vh - r.bottom - 12;
    const top = choDuoi >= 200 ? r.bottom + 6 : null;
    const bottom = top === null ? vh - r.top + 6 : null;
    setViTri({ top, bottom, left, maxH: Math.max(160, (top !== null ? choDuoi : r.top - 12)) });
    setHienNG(true);
    if (ds || dangTaiNG) return;
    setDangTaiNG(true);
    laySiSoNgayGiao(maTrang, o.ma, { tu: ky.tu, den: ky.den, donVi, ...thamSoTrang(goiLoc) })
      .then((r2) => setDs(r2.data))
      // Lỗi ⇒ để `ds` là mảng rỗng, popover hiện "không có dữ liệu". KHÔNG bắn toast: người dùng chỉ
      // đang rê chuột, không phải thao tác có chủ đích.
      .catch(() => setDs({ items: [] }))
      .finally(() => setDangTaiNG(false));
  };
  // Trễ 350ms mới mở: rê chuột lướt qua 4 ô không được bắn 4 request.
  const vaoNut = () => { clearTimeout(timerRef.current); timerRef.current = setTimeout(moPopover, 350); };
  const roiNut = () => { clearTimeout(timerRef.current); timerRef.current = setTimeout(() => setHienNG(false), 200); };
  useEffect(() => () => clearTimeout(timerRef.current), []);

  // Kỳ / bộ lọc / đơn vị đổi ⇒ số cũ không còn đúng, xóa để lần hover sau tải lại.
  useEffect(() => { setDs(null); }, [ky.tu, ky.den, donVi, goiLoc]);

  const laSl = !!so?.la_so_luong;
  const cot = laSl ? (so.don_vi === 'sl_dh' ? 'sl_dh' : 'sl_vai') : 'so_doi_tuong';
  const items = ds?.items || [];
  // Dải ở breadcrumb ⇒ đưa hộp ra `document.body` (portal) để không bị bất kỳ stacking context /
  // khung cha nào che. ⚠ Chip TRONG MODAL thì GIỮ tại chỗ: portal ra ngoài Dialog của Headless UI thì
  // bấm vào hộp bị coi là "bấm ra ngoài" ⇒ modal tự đóng.
  const boc = (node) => (kieu === 'chip' ? node : createPortal(node, document.body));

  return (
    <>
      <button
        ref={nutRef}
        type="button"
        onClick={onMo}
        onMouseEnter={vaoNut}
        onMouseLeave={roiNut}
        className={kieu === 'chip'
          ? `flex items-baseline gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition
             ${dangChon ? 'bg-primary text-white' : 'bg-surface-muted text-ink-soft hover:text-ink'}`
          : 'flex items-baseline gap-1 whitespace-nowrap rounded-md px-1.5 py-0.5 transition hover:bg-surface-muted'}
        title={kieu === 'chip'
          ? `${o.ten} — bấm để xem danh sách của ô này · rê chuột để xem theo ngày giao`
          : `${o.ten} (${nhanKy}) — bấm để xem danh sách · rê chuột để xem theo ngày giao`}
      >
        {kieu === 'chip' ? (
          <>
            <span>{o.ten}</span>
            <span className={`text-sm font-bold leading-none ${dangChon ? 'text-white' : o.mau}`}>
              {so ? fmtNum(so[o.ma]) : '—'}
            </span>
          </>
        ) : (
          <>
            <span className={`text-sm font-bold leading-none ${o.mau}`}>
              {so ? fmtNum(so[o.ma]) : '—'}
            </span>
            <span className="text-[10px] leading-none text-ink-soft">{o.ngan}</span>
          </>
        )}
      </button>

      {hienNG && viTri && boc(
        <div
          className="fixed z-[70] w-72 overflow-auto rounded-control border border-line bg-surface p-2 shadow-lg"
          style={{
            top: viTri.top ?? undefined, bottom: viTri.bottom ?? undefined, left: viTri.left,
            maxHeight: Math.min(viTri.maxH, window.innerHeight * 0.6),
          }}
          onMouseEnter={() => clearTimeout(timerRef.current)}
          onMouseLeave={roiNut}
        >
          <div className="mb-1.5 flex items-center justify-between gap-2 border-b border-line pb-1">
            <span className="text-xs font-semibold text-ink">{o.ten} theo ngày giao</span>
            {dangTaiNG && <Spinner size={12} />}
          </div>
          {!dangTaiNG && items.length === 0 && (
            <div className="py-2 text-center text-xs text-ink-soft">Không có dữ liệu</div>
          )}
          {items.map((r) => (
            <button
              key={r.han_giao_hang || 'chua-co'}
              type="button"
              onClick={() => { setHienNG(false); onMoNgayGiao(r.han_giao_hang); }}
              disabled={!r.han_giao_hang}
              className="flex w-full items-center justify-between gap-2 rounded-md px-1.5 py-1 text-left text-xs transition hover:bg-primary/10 disabled:cursor-default disabled:hover:bg-transparent"
              title={r.han_giao_hang ? 'Bấm để xem danh sách của ngày giao này' : 'Chưa có hạn giao'}
            >
              <span className="text-ink-soft">
                {r.han_giao_hang ? fmtDate(r.han_giao_hang) : '(chưa có hạn giao)'}
              </span>
              <span className="whitespace-nowrap font-semibold text-ink">
                {fmtNum(r[cot])}
                <span className="ml-0.5 text-[10px] font-normal text-ink-soft">
                  {laSl ? so.don_vi_so : ''}
                </span>
              </span>
            </button>
          ))}
          {items.length > 0 && (
            <div className="mt-1 border-t border-line pt-1 text-[10px] text-ink-soft">
              Bấm 1 dòng để mở danh sách của ngày giao đó
            </div>
          )}
        </div>
      )}
    </>
  );
}

const LOAI_NGAY = [
  { ma: '', ten: '— Không lọc theo ngày khác —' },
  { ma: 'NGAY_VAI_VE', ten: 'Ngày nhận vải' },
  { ma: 'TG_LEN_MES', ten: 'Ngày ERP lên MES' },
  { ma: 'HAN_GIAO', ten: 'Hạn giao hàng' },
  { ma: 'NGAY_KE_HOACH', ten: 'Ngày KH sản xuất' },
  { ma: 'NGAY_RELEASE', ten: 'Ngày release' },
];

const F_TRONG = {
  timKiem: '', khach: '', don: '', maHang: '', codePhan: '', mauVai: '', kichVai: '',
  kichPhim: '', chuyen: '', nhaGiaCong: '', loaiNgay: '', ngayTu: '', ngayDen: '',
};

// Các ô nằm TRONG panel "Bộ lọc" (dùng để đếm badge). `timKiem` + bộ 3 ngày phụ ở NGOÀI panel.
const PANEL_KEYS = ['khach', 'don', 'maHang', 'codePhan', 'mauVai', 'kichVai', 'kichPhim',
  'chuyen', 'nhaGiaCong'];

const COT = [
  { key: 'ten_khach_hang', ten: 'Khách hàng' },
  { key: 'ma_don_hang', ten: 'Đơn hàng' },
  { key: 'ma_hang', ten: 'Mã hàng' },
  { key: 'ma_phan', ten: 'Code phần' },
  { key: 'mau_vai', ten: 'Màu vải' },
  { key: 'kich_vai', ten: 'Kích vải' },
  { key: 'kich_phim', ten: 'Kích phim' },
  { key: 'tinh_chat_in', ten: 'Tính chất in' },
  { key: 'ten_loai_dot_vai', ten: 'Loại đợt vải' },
  { key: 'phuong_an_in', ten: 'Phương án in' },
  { key: 'nha_gia_cong', ten: 'Nhà gia công' },
  // ⚠ CỐ Ý KHÔNG có cột "Mã đợt vải" (bỏ theo yêu cầu 16/08/2026) — bảng đã rất nhiều cột.
  // Backend vẫn trả `ma_dot_vai` và ô "Tìm nhanh" vẫn quét trường này; file Excel vẫn giữ cột đó.
  { key: 'ma_lenh_san_xuat', ten: 'Mã đợt SX' },
  { key: 'ma_tem', ten: 'Mã tem' },
  { key: 'ten_chuyen', ten: 'Chuyền' },
  { key: 'so_luong_don_hang', ten: 'SLĐH', so: true },
  { key: 'so_luong_vai_ve', ten: 'SLNV', so: true },
  { key: 'ngay_vai_ve', ten: 'Ngày nhận vải', ngay: true },
  { key: 'tg_len_mes', ten: 'Ngày lên MES', ngay: true },
  { key: 'ngay_ke_hoach', ten: 'Ngày KH SX', ngay: true },
  { key: 'han_giao_hang', ten: 'Hạn giao', ngay: true },
  { key: 'tg_vao', ten: 'Vào trạm', ngay: true, gio: true },
  { key: 'tg_ra', ten: 'Rời trạm', ngay: true, gio: true },
];

const gioVN = (v) => (v
  ? new Date(v).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  : '—');

// ─── 4 ô sĩ số (đặt ở góc trên bên phải màn) ─────────────────────────────────
// `tre` (ms, 17/12/2026): màn có câu sĩ số NẶNG (Finish ~3–4 s) ⇒ đợi trang tải xong bảng chính rồi mới tải dải này (khai
//   `siSoTre` ở `constants/modules.js`); trước đó dải chưa hiện, socket cũng chưa tải.
export default function SiSoTram({ maTrang, tuDong = true, tre = 0 }) {
  const [sanSang, setSanSang] = useState(!tre);
  useEffect(() => {
    if (!tre) return undefined;
    const id = setTimeout(() => setSanSang(true), tre);
    return () => clearTimeout(id);
  }, [tre]);
  const { toast, show } = useToast();
  const homNay = ngayLocalISO(new Date());
  const [ky, setKy] = useState({ tu: homNay, den: homNay });
  const [so, setSo] = useState(null);
  const [dangTai, setDangTai] = useState(false);
  const [oDangMo, setODangMo] = useState(null);
  // Ngày giao người dùng vừa bấm trong popover ⇒ modal mở ra đã lọc sẵn đúng ngày đó.
  // ⚠ Phải XÓA khi đóng modal, nếu không lần mở sau vẫn dính bộ lọc ngày cũ mà không rõ vì sao.
  const [ngayGiaoLoc, setNgayGiaoLoc] = useState(null);
  // ⚠ `''` = chưa chọn ⇒ backend dùng mặc định của màn. `ModuleLayout` đặt `key={current.siSo}` nên
  //   đổi màn là component dựng lại, initializer chạy lại và đọc đúng lựa chọn của màn mới.
  const [donVi, setDonVi] = useState(() => docDonVi(maTrang));

  // `ngam = true` (socket bắn) → KHÔNG bật spinner và KHÔNG xóa số đang hiện khi lỗi: dải này nằm
  // ngay hàng breadcrumb, nháy mỗi lần đồng nghiệp xác nhận là chối mắt.
  // Bộ lọc ĐANG BẬT TRÊN TRANG (ô tìm + panel lọc + dải chip) — trang công bố qua `useSiSoLoc`.
  // `null` = trang chưa nối ⇒ đếm TOÀN TRẠM y như trước.
  const locTrang = useSiSoLocHienTai();
  // ⚠ Chuỗi hóa để đưa vào deps: object mới mỗi render sẽ làm `tai` đổi mỗi render ⇒ effect bắn
  //   request không ngừng (bẫy deps §9). Chuỗi này cũng là thứ so sánh "bộ lọc có đổi không".
  const goiLoc = JSON.stringify(locTrang || {});
  const coLocTrang = !!locTrang && Object.keys(locTrang).length > 0;

  const tai = useCallback(async (ngam = false) => {
    if (!ngam) setDangTai(true);
    try {
      const r = await laySiSo(maTrang, { tu: ky.tu, den: ky.den, donVi, ...thamSoTrang(goiLoc) });
      setSo(r.data);
    } catch (e) {
      // Không chặn màn thao tác — sĩ số chỉ là số liệu phụ.
      if (!ngam) setSo(null);
    } finally { if (!ngam) setDangTai(false); }
  }, [maTrang, ky.tu, ky.den, goiLoc, donVi]);

  useEffect(() => { if (tuDong && sanSang) tai(); }, [tai, tuDong, sanSang]);

  // Có người xác nhận ở BẤT KỲ máy nào → 4 số tự nhảy (tải ngầm, gộp nhiều sự kiện thành 1 lần).
  useSocketReload(SU_KIEN, () => { if (tuDong && sanSang) tai(true); }, DELAY_SOCKET);

  if (!so && !dangTai) return null;

  const nhanKy = ky.tu === ky.den ? fmtDate(ky.tu) : `${fmtDate(ky.tu)} → ${fmtDate(ky.den)}`;

  // Bấm để đổi đơn vị đếm — xoay vòng trong danh sách backend trả về (hiện mỗi màn nhiều nhất 2).
  // ⚠ Vị trí hiện tại lấy từ `so.don_vi` (đơn vị backend THẬT SỰ dùng), không lấy `donVi` cục bộ:
  //   lựa chọn cũ trong máy có thể đã bị lùi về mặc định, bám biến cục bộ sẽ xoay hụt một nhịp.
  const dsDonVi = so?.don_vis || [];
  const doiDonVi = () => {
    if (dsDonVi.length < 2) return;
    const i = dsDonVi.findIndex((x) => x.ma === so?.don_vi);
    const ke = dsDonVi[(i + 1) % dsDonVi.length].ma;
    ghiDonVi(maTrang, ke);
    setDonVi(ke);
  };

  return (
    <>
      {/* 1 HÀNG, cao ~28px để nằm ngang hàng breadcrumb. Nhãn dài ẩn dần ở màn hẹp. */}
      <div className="flex items-center gap-1 rounded-control border border-line bg-surface px-2 py-1">
        <Icon name="list" size={13} className="shrink-0 text-ink-soft" />
        <span className="hidden whitespace-nowrap text-[11px] text-ink-soft xl:inline">Theo dõi</span>
        {/* ⚠ Nút đổi đơn vị LUÔN HIỆN (không `hidden xl:inline` như chữ "Theo dõi"): trên laptop màn
            hẹp mà giấu nút thì người dùng không biết 4 số đang đếm theo gì, càng dễ hiểu nhầm. Màn
            chỉ có 1 đơn vị (READY / QC READY) thì hiện chữ thường, không có gì để bấm. */}
        {dsDonVi.length > 1 ? (
          <button
            type="button"
            onClick={doiDonVi}
            className="flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-full bg-surface-muted px-1.5 py-0.5 text-[11px] font-medium text-ink outline-none transition hover:bg-primary/10 hover:text-primary"
            title={`Đang đếm theo ${so?.don_vi_nhan}. Bấm để chuyển sang ${
              (dsDonVi[(dsDonVi.findIndex((x) => x.ma === so?.don_vi) + 1) % dsDonVi.length] || {}).nhan
            } (máy sẽ nhớ lựa chọn này cho màn ${so?.ten_man || ''}).`}
          >
            <Icon name="shuffle" size={10} className="shrink-0" />
            {so?.don_vi_nhan}
          </button>
        ) : (
          <span className="hidden whitespace-nowrap text-[11px] text-ink-soft xl:inline">
            {so?.don_vi_nhan || ''}
          </span>
        )}
        <span className="hidden whitespace-nowrap text-[11px] font-medium text-ink sm:inline">{nhanKy}</span>
        {/* ⚠ PHẢI có dấu hiệu khi 4 số đang bị bộ lọc trang thu hẹp: không có thì người dùng thấy
            số tụt xuống mà tưởng hệ thống đếm sai / mất hàng. */}
        {coLocTrang && (
          <span
            className="whitespace-nowrap rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary"
            title="4 số đang tính theo đúng bộ lọc / ô tìm / chip của trang. Xóa lọc để xem toàn trạm."
          >
            đang lọc
          </span>
        )}
        {so && !so.can && (
          <span title="4 số không cân — có dữ liệu mốc thời gian bất thường">
            <Icon name="alert-triangle" size={13} className="text-amber-500" />
          </span>
        )}
        {dangTai && <Spinner size={12} />}
        <span className="mx-0.5 h-4 w-px shrink-0 bg-line" />
        {O_LIST.map((o) => (
          <ONut
            key={o.ma}
            o={o}
            so={so}
            nhanKy={nhanKy}
            maTrang={maTrang}
            ky={ky}
            donVi={so?.don_vi}
            goiLoc={goiLoc}
            onMo={() => setODangMo(o.ma)}
            onMoNgayGiao={(ngay) => { setNgayGiaoLoc(ngay); setODangMo(o.ma); }}
          />
        ))}
        {/* Nút ? — bảng Lead time V.1 (21/12/2026) */}
        <span className="mx-0.5 h-4 w-px shrink-0 bg-line" />
        <NutLeadTime nho />
      </div>

      {oDangMo && (
        <SiSoModal
          maTrang={maTrang}
          o={oDangMo}
          ky={ky}
          onDoiKy={setKy}
          so={so}
          tenMan={so?.ten_man}
          donViNhan={so?.don_vi_nhan}
          onClose={() => { setODangMo(null); setNgayGiaoLoc(null); }}
          onShow={show}
          goiLoc={goiLoc}
          donVi={so?.don_vi}
          ngayGiaoLoc={ngayGiaoLoc}
        />
      )}
      <Toast toast={toast} />
    </>
  );
}

// ─── Modal danh sách chi tiết ────────────────────────────────────────────────
function SiSoModal({ maTrang, o, ky, onDoiKy, so, tenMan, donViNhan, onClose, onShow, goiLoc, donVi, ngayGiaoLoc }) {
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [oHienTai, setOHienTai] = useState(o);
  // Mở từ popover "theo ngày giao" ⇒ đổ sẵn bộ lọc HẠN GIAO = đúng ngày đó (người dùng vẫn xóa được
  // trong panel Bộ lọc như mọi bộ lọc khác).
  const [f, setF] = useState(() => (ngayGiaoLoc
    ? { ...F_TRONG, loaiNgay: 'HAN_GIAO', ngayTu: ngayLocalISO(new Date(ngayGiaoLoc)), ngayDen: ngayLocalISO(new Date(ngayGiaoLoc)) }
    : F_TRONG));
  const [moLoc, setMoLoc] = useState(false);
  const [xuat, setXuat] = useState(false);
  const LIMIT = 20;

  // ⚠ Modal PHẢI mang theo bộ lọc của TRANG (`t_*`), nếu không: bấm ô "Tồn cuối" đang hiện 12 mà
  //   danh sách mở ra 300 dòng — số trên ô và số dòng trong modal đá nhau ngay trước mắt người dùng.
  // ⚠ `donVi` phải đi kèm: mỗi dòng trong modal = 1 ĐƠN VỊ ĐANG ĐẾM (1 tem / 1 lệnh / 1 phần in /
  //   1 đợt vải). Thiếu nó thì bảng liệt kê theo mặc định của màn trong khi ô số đang theo đơn vị
  //   khác — đúng kiểu "2 con số đá nhau" mà dải này sinh ra để tránh.
  const params = useMemo(() => {
    const p = { tu: ky.tu, den: ky.den, donVi, ...thamSoTrang(goiLoc) };
    Object.entries(f).forEach(([k, v]) => { if (v) p[k] = v; });
    return p;
  }, [ky.tu, ky.den, f, goiLoc, donVi]);

  const tai = useCallback(async (ngam = false) => {
    if (!ngam) setLoading(true);
    try {
      const r = await laySiSoChiTiet(maTrang, oHienTai, { ...params, page, limit: LIMIT });
      setRows(r.data.items || []);
      setTotal(r.data.meta?.total || 0);
    } catch (e) {
      // Lỗi ở lượt tải NGẦM thì im lặng giữ danh sách cũ — đừng bắn toast đỏ khi người dùng
      // không hề bấm gì (socket có thể bắn lúc mạng chớp).
      if (ngam) return;
      onShow(e.message || 'Không tải được danh sách', 'error');
      setRows([]); setTotal(0);
    } finally { if (!ngam) setLoading(false); }
  }, [maTrang, oHienTai, params, page, onShow]);

  useEffect(() => { tai(); }, [tai]);

  // Modal đang mở mà có người xác nhận → danh sách tự cập nhật cho khớp 4 số ở dải ngoài.
  useSocketReload(SU_KIEN, () => tai(true), DELAY_SOCKET);
  useEffect(() => { setPage(1); }, [oHienTai, params]);

  // ⚠ Badge "Bộ lọc (N)" CHỈ đếm các ô NẰM TRONG panel — ô "Tìm nhanh" và "lọc thêm theo ngày" đã
  //   được đưa RA NGOÀI (thao tác hằng ngày, mở panel mới gõ được thì chậm), đếm vào đây là người
  //   dùng mở panel ra thấy trống mà badge vẫn báo có lọc.
  const soLoc = PANEL_KEYS.filter((k) => f[k]).length;
  const tenO = (O_LIST.find((x) => x.ma === oHienTai) || {}).ten;

  const doXuat = async () => {
    setXuat(true);
    try {
      // `limit: 0` = lấy HẾT theo đúng bộ lọc đang xem (không chỉ trang hiện tại).
      const r = await laySiSoChiTiet(maTrang, oHienTai, { ...params, limit: 0 });
      const { xuatSiSoExcel } = await import('../../utils/exportSiSoExcel');
      await xuatSiSoExcel(r.data.items || [], {
        tenMan, tenO, ky, donViNhan, moTaLoc: moTaBoLoc(f),
      });
    } catch (e) {
      onShow(e.message || 'Xuất Excel thất bại', 'error');
    } finally { setXuat(false); }
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="full"
      lapDay
      title={`${tenMan || 'Checkpoint'} — ${tenO}`}
      footer={<Button variant="ghost" chiXemOk onClick={onClose}>Đóng</Button>}
    >
      <div className="flex h-full flex-col">
        {/* ⚠⚠ `relative` để panel "Bộ lọc" neo NỔI vào đây — xem ghi chú ở chỗ render panel. */}
        <div className="relative shrink-0 space-y-2 pb-2">
          <div className="flex flex-wrap items-center gap-2">
            {/* ⚠ DateRangePicker nhận `value={{from,to}}` và trả `onChange({from,to})` — KHÔNG phải
                (tu, den). `to` rỗng nghĩa là mới chọn ngày đầu ⇒ coi như 1 ngày. */}
            <DateRangePicker
              value={{ from: ky.tu, to: ky.den }}
              onChange={({ from, to }) => onDoiKy({ tu: from || ky.tu, den: to || from || ky.tu })}
            />
            {/* ⚠⚠ HIỆN LUÔN 4 CON SỐ TRÊN CHIP (21/08/2026): đổi ngày ngay trong modal thì dải ở
                hàng breadcrumb có cập nhật thật, nhưng nó **nằm dưới modal** ⇒ người dùng phải đóng
                modal mới thấy. Nay số đi kèm tên ô, khỏi phải thoát ra vào. `so` do component cha
                truyền xuống và tự tải lại mỗi khi `ky` đổi (cùng một nguồn với dải ngoài, không có
                truy vấn thêm nào). */}
            {/* ⚠⚠ 4 chip này dùng CHUNG `ONut` với dải ngoài breadcrumb (09/09/2026) ⇒ rê chuột vào
                chip cũng ra popover "theo ngày giao". Bắt buộc phải có ở đây: modal mở là overlay
                của `Dialog` phủ kín màn, **không hover tới ô ngoài breadcrumb được nữa**. */}
            <div className="flex flex-wrap gap-1">
              {O_LIST.map((x) => (
                <ONut
                  key={x.ma}
                  kieu="chip"
                  dangChon={oHienTai === x.ma}
                  o={x}
                  so={so}
                  maTrang={maTrang}
                  ky={ky}
                  donVi={donVi}
                  goiLoc={goiLoc}
                  onMo={() => { setOHienTai(x.ma); setPage(1); }}
                  onMoNgayGiao={(ngay) => {
                    if (!ngay) return;
                    const d = ngayLocalISO(new Date(ngay));
                    setOHienTai(x.ma);
                    setPage(1);
                    setF((cu) => ({ ...cu, loaiNgay: 'HAN_GIAO', ngayTu: d, ngayDen: d }));
                  }}
                />
              ))}
            </div>
            <div className="ml-auto flex items-center gap-2">
              <Button variant="secondary" icon="filter" chiXemOk onClick={() => setMoLoc((v) => !v)}>
                Bộ lọc{soLoc ? ` (${soLoc})` : ''}
              </Button>
              <Button variant="secondary" icon="download" chiXemOk loading={xuat} onClick={doXuat} disabled={!total}>
                Excel
              </Button>
            </div>
          </div>

          {/* ⚠ Ô TÌM NHANH + LỌC THÊM THEO NGÀY đặt NGOÀI panel (16/08/2026): đây là 2 thứ dùng
              thường xuyên nhất, bắt bấm "Bộ lọc" mới gõ được thì chậm. Khoảng ngày dùng
              DateRangePicker nên lọc được NHIỀU NGÀY, không chỉ 1 ngày. */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[16rem] flex-1">
              <Icon name="search" size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft" />
              <input
                value={f.timKiem}
                onChange={(e) => setF({ ...f, timKiem: e.target.value })}
                placeholder="Tìm nhanh: khách, đơn, mã hàng, code phần, mã đợt SX, mã tem, mã đợt vải..."
                className="h-10 w-full rounded-control border border-line pl-9 pr-3 text-base outline-none focus:border-primary focus:ring-4 focus:ring-primary/10 md:text-sm"
              />
            </div>
            <div className="w-52 shrink-0">
              <Select value={f.loaiNgay} onChange={(e) => setF({ ...f, loaiNgay: e.target.value })}>
                {LOAI_NGAY.map((x) => <option key={x.ma} value={x.ma}>{x.ten}</option>)}
              </Select>
            </div>
            {f.loaiNgay && (
              <DateRangePicker
                value={{ from: f.ngayTu, to: f.ngayDen }}
                onChange={({ from, to }) => setF({ ...f, ngayTu: from || '', ngayDen: to || from || '' })}
              />
            )}
            {(f.timKiem || f.loaiNgay || soLoc > 0) && (
              <Button variant="ghost" chiXemOk onClick={() => setF(F_TRONG)}>Xóa lọc</Button>
            )}
          </div>

          <div className="text-xs text-ink-soft">
            <b className="text-ink">{fmtNum(total)}</b> {donViNhan || 'mục'}
            {(soLoc || f.timKiem || f.loaiNgay) ? ' (đang lọc)' : ''}
            <span className="ml-2">· Kỳ tính theo <b>mốc vào/rời trạm</b>; "lọc thêm theo ngày" là ngày nghiệp vụ khác.</span>
          </div>

          {/* ⚠⚠ PANEL NỔI (absolute), KHÔNG chiếm chỗ trong luồng (fix 16/08/2026 "mở bộ lọc là mất
              bảng"): modal bật `lapDay` nên thân KHÔNG cuộn — khối đầu `shrink-0` phình ra bao nhiêu
              thì vùng bảng (`flex-1 min-h-0`) co lại bấy nhiêu, trên laptop màn thấp là co về ~0 và
              bảng biến mất. Cho panel nổi đè lên bảng thì bảng giữ nguyên chiều cao.
              ⚠ `max-h` + `overflow-auto` để panel không tràn khỏi đáy modal (`overflow-hidden` sẽ cắt). */}
          {moLoc && (
            <div className="absolute right-0 top-full z-30 grid w-full max-w-3xl grid-cols-2 gap-2 rounded-control border border-line bg-surface p-3 shadow-card-hover md:grid-cols-4"
              style={{ maxHeight: '55vh', overflowY: 'auto' }}>
              <Field label="Khách hàng"><Input value={f.khach} onChange={(e) => setF({ ...f, khach: e.target.value })} /></Field>
              <Field label="Đơn hàng"><Input value={f.don} onChange={(e) => setF({ ...f, don: e.target.value })} /></Field>
              <Field label="Mã hàng"><Input value={f.maHang} onChange={(e) => setF({ ...f, maHang: e.target.value })} /></Field>
              <Field label="Code phần"><Input value={f.codePhan} onChange={(e) => setF({ ...f, codePhan: e.target.value })} /></Field>
              <Field label="Màu vải"><Input value={f.mauVai} onChange={(e) => setF({ ...f, mauVai: e.target.value })} /></Field>
              <Field label="Kích vải"><Input value={f.kichVai} onChange={(e) => setF({ ...f, kichVai: e.target.value })} /></Field>
              <Field label="Kích phim"><Input value={f.kichPhim} onChange={(e) => setF({ ...f, kichPhim: e.target.value })} /></Field>
              <Field label="Chuyền"><Input value={f.chuyen} onChange={(e) => setF({ ...f, chuyen: e.target.value })} /></Field>
              <Field label="Nhà gia công"><Input value={f.nhaGiaCong} onChange={(e) => setF({ ...f, nhaGiaCong: e.target.value })} /></Field>
              <div className="col-span-2 flex items-end md:col-span-4">
                <Button variant="ghost" chiXemOk onClick={() => setF({ ...F_TRONG, timKiem: f.timKiem, loaiNgay: f.loaiNgay, ngayTu: f.ngayTu, ngayDen: f.ngayDen })}>
                  Xóa lọc trong panel
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* `min-h-[10rem]`: lưới an toàn — dù khối đầu có phình thì bảng vẫn luôn thấy được. */}
        <div className="min-h-[10rem] flex-1 overflow-auto rounded-control border border-line">
          <table className="w-full text-sm">
            <thead className="sticky top-0 z-10 bg-surface-muted">
              <tr>
                <th className="whitespace-nowrap px-2 py-2 text-left text-xs font-semibold text-ink-soft">STT</th>
                {COT.map((c) => (
                  <th key={c.key} className={`whitespace-nowrap px-2 py-2 text-xs font-semibold text-ink-soft ${c.so ? 'text-right' : 'text-left'}`}>
                    {c.ten}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr><td colSpan={COT.length + 1} className="py-10 text-center"><Spinner size={22} /></td></tr>
              )}
              {!loading && !rows.length && (
                <tr><td colSpan={COT.length + 1} className="py-10 text-center text-sm text-ink-soft">Không có dữ liệu</td></tr>
              )}
              {!loading && rows.map((r, i) => (
                <tr key={r.id} className="border-t border-line/70 align-top hover:bg-surface-muted/40">
                  <td className="px-2 py-1.5 text-xs text-ink-soft">{(page - 1) * LIMIT + i + 1}</td>
                  {COT.map((c) => (
                    <td key={c.key} className={`px-2 py-1.5 ${c.so ? 'whitespace-nowrap text-right' : ''}`}>
                      {oCell(r, c)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {total > LIMIT && (
          <div className="shrink-0 pt-2">
            {/* ⚠ Pagination nhận `totalPages` + `onPage` (KHÔNG phải limit/onChange). */}
            <Pagination page={page} total={total} totalPages={Math.ceil(total / LIMIT)} onPage={setPage} />
          </div>
        )}
      </div>
    </Modal>
  );
}

function oCell(r, c) {
  const v = r[c.key];
  if (c.key === 'phuong_an_in') return <PhuongAnInBadge value={v} />;
  if (c.key === 'ma_phan') {
    return (
      <div className="max-w-[13rem] whitespace-normal break-words">
        {v || '—'}
        {Number(r.so_phan_in) > 1 && (
          <Badge tone="info" className="ml-1 whitespace-nowrap">gom set {r.so_phan_in}</Badge>
        )}
      </div>
    );
  }
  if (v == null || v === '') return <span className="text-ink-soft">—</span>;
  if (c.gio) return <span className="whitespace-nowrap text-xs">{gioVN(v)}</span>;
  if (c.ngay) return <span className="whitespace-nowrap text-xs">{fmtDate(v)}</span>;
  if (c.so) return fmtNum(v);
  return <div className="max-w-[13rem] whitespace-normal break-words">{String(v)}</div>;
}

// Mô tả bộ lọc đang bật — đưa vào phụ đề file Excel để biết file lọc theo gì.
function moTaBoLoc(f) {
  const nhan = {
    timKiem: 'Tìm', khach: 'Khách', don: 'Đơn', maHang: 'Mã hàng', codePhan: 'Code phần',
    mauVai: 'Màu vải', kichVai: 'Kích vải', kichPhim: 'Kích phim', chuyen: 'Chuyền',
    nhaGiaCong: 'Nhà gia công',
  };
  const ds = Object.entries(nhan).filter(([k]) => f[k]).map(([k, t]) => `${t}: ${f[k]}`);
  if (f.loaiNgay && (f.ngayTu || f.ngayDen)) {
    const t = (LOAI_NGAY.find((x) => x.ma === f.loaiNgay) || {}).ten || f.loaiNgay;
    ds.push(`${t}: ${f.ngayTu || '…'} → ${f.ngayDen || '…'}`);
  }
  return ds.join(' · ');
}
