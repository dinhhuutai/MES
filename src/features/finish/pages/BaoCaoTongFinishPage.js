import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Toolbar from '../../../components/common/Toolbar';
import DateRangePicker from '../../../components/common/DateRangePicker';
import Button from '../../../components/common/Button';
import Icon from '../../../components/common/Icon';
import Spinner from '../../../components/common/Spinner';
import taiTheoLo from '../utils/taiTheoLo';
import Toast from '../../../components/common/Toast';
import NgayInput from '../../../components/common/NgayInput';
import Pagination from '../../../components/common/Pagination';
import useToast from '../../../hooks/useToast';
import usePermissions from '../../../hooks/usePermissions';
import { ngayLocalISO, fmtNum, fmtDateTime } from '../../../utils/format';
import { khopNhieu } from '../../../utils/timKiem';
import { nhanKhuFinish } from '../../quality/utils/danhSachFinish';
import { getBaoCaoTongFinish, luuDieuPhoiFinish, lichSuDieuPhoiFinish } from '../../../services/finishService';
import {
  gomFinish, gomTonTram, TRAM, GIAI_THICH_TRAM, NHOM_FINISH, COT_SO_CT, tenTo, soTo, ngayDMY, moTaPhanIn,
  khopLoai, tenLoai, canhBaoHan, hanUuTien, trangThaiFinish, tenToDs, xemTo, CAP, locNhomCap,
} from '../utils/baoCaoTongFinish';
import BangTheoCap from '../components/BangTheoCap';
import exportBaoCaoTongFinish from '../utils/exportBaoCaoTongFinish';
import { LichSuDieuPhoiModal } from '../components/DieuPhoi';
import DotVaiPhanIn from '../components/DotVaiPhanIn';
import {
  TAT_CA, CHIEU, soO, ptO, OSo, Khung, ChonNut, KhoiTheoDoi, BangTram, ChiTietOModal,
  useTaiLaiNgamThua,
} from '../components/BaoCaoTongChung';
import { ChonBang } from '../../production/components/BangBaoCaoSanXuat';
import { usePoTheoDoi, PoTheoDoiModal, moTaDanhSach } from '../components/PoTheoDoi';

// ─────────────────────────────────────────────────────────────────────────────
// BÁO CÁO TỔNG FINISH (mig 140 — trang ĐẦU module Finish), theo mẫu "BẢNG THEO DÕI FINISH TỔNG". Tập phần in = TỒN CHƯA
//   FINISH (hạn finish ≤ ngày cuối, gồm tồn chuyển tiếp) + ĐÃ FINISH trong kỳ (mặc định đầu tháng → hôm nay). Luật finish / tổ /
//   số tồn / hạn hoàn tất ở BE `modules/finish/baoCaoTongFinish.js`; gom ở `utils/baoCaoTongFinish`.
//   3 khối (11/12/2026 — khuôn chung với Báo cáo tổng DONE, `components/BaoCaoTongChung`): (1) Bảng theo dõi finish — nút trượt
//   Theo tổ / Theo khách hàng (khách hàng chọn tổ; bấm tên tổ ⇒ sang khách hàng của tổ) · (2) Phần tồn chưa finish ở các trạm
//   (theo tổ / khách hàng) · (3) Chi tiết — danh sách điều phối (nhập Nguyên nhân · Owner · Hạn xử lý ngay trên bảng,
//   `FINISH_DIEU_PHOI`; bấm Phần in ⇒ xem từng đợt vải). Bấm 1 số / thẻ ở khối 1–2 ⇒ MODAL chi tiết đúng tập phần in của ô đó.
// ─────────────────────────────────────────────────────────────────────────────

const doiNgay = (iso, soNgay) => {
  const [y, m, d] = iso.split('-').map(Number);
  return ngayLocalISO(new Date(y, m - 1, d + soNgay));
};
const NHANH = [
  { v: 'THANG', label: 'Tháng này', tinh: (h) => ({ from: `${h.slice(0, 8)}01`, to: h }) },
  { v: '7_NGAY', label: '7 ngày', tinh: (h) => ({ from: doiNgay(h, -6), to: h }) },
  { v: 'HOM_NAY', label: 'Hôm nay', tinh: (h) => ({ from: h, to: h }) },
];
const MOI_TRANG = 100;
// Tập phần in (11/12/2026): CỘNG DỒN = tồn chưa finish chuyển tiếp (hạn ≤ ngày cuối) + đã finish trong kỳ (mẫu Excel) ·
//   THEO NGÀY CHỌN = chỉ phần in có hạn finish trong kỳ. BE gắn cờ `cong_don` / `trong_ky` cho từng dòng.
const coTo = (r, to) => r.to_ds.includes(to);
const CHE_DO = [{ v: 'cong_don', label: 'Cộng dồn' }, { v: 'trong_ky', label: 'Theo ngày chọn' }];

// Sắp danh sách chi tiết: chưa finish trước, theo hạn ưu tiên xử lý sớm nhất; đã finish sau, theo ngày finish.
const sapChiTiet = (a, b) => (a.finish - b.finish)
  || String(hanUuTien(a) || a.ngay_finish || '9').localeCompare(String(hanUuTien(b) || b.ngay_finish || '9'))
  || String(a.ten_khach_hang || '').localeCompare(String(b.ten_khach_hang || ''), 'vi')
  || String(a.ma_phan || '').localeCompare(String(b.ma_phan || ''), 'vi');

// ─── Khối 3: chi tiết + điều phối ──────────────────────────────────────────────
const TONE_CB = {
  danger: 'bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:ring-rose-900',
  warning: 'bg-orange-50 text-orange-700 ring-orange-200 dark:bg-orange-950/40 dark:text-orange-300 dark:ring-orange-900',
  ok: 'bg-surface-muted text-ink-soft ring-line',
};
function CanhBao({ cb }) {
  if (!cb) return <span className="text-ink-soft">—</span>;
  return <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${TONE_CB[cb.tone]}`}>{cb.text}</span>;
}

const ttFinishBadge = (r) => (
  <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${r.finish
    ? 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:ring-emerald-900'
    : 'bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:ring-amber-900'}`}
    title={r.finish && r.ngay_finish ? `Ngày finish ${ngayDMY(r.ngay_finish)}` : undefined}>
    {trangThaiFinish(r)}
  </span>
);
const vuong = (r) => (r.finish ? '' : (r.dieu_phoi?.nguyen_nhan || r.ghi_chu_thieu || ''));
// Cột MODAL CHI TIẾT 1 ô (sau Khách · PO · Mã hàng · Phần in). Ô trạm (`o.tram`) ⇒ thêm cột SL của trạm, theo tổ của ô.
function cotModalFinish(homNay, o) {
  const so = (k, l, title) => ({ k, l, so: true, title, v: (r) => soO(r[k]), x: (r) => Number(r[k]) || 0 });
  return [
    { k: 'to', l: 'Tổ', v: (r) => r.to_ten, x: (r) => r.to_ten },
    { k: 'chuyen', l: 'Chuyền', v: (r) => r.ma_chuyen || '—', x: (r) => r.ma_chuyen || '' },
    { k: 'han_finish', l: 'Hạn finish', v: (r) => ngayDMY(r.han_finish) || '—', x: (r) => ngayDMY(r.han_finish) },
    { k: 'han_ht', l: 'Hạn hoàn tất', title: 'Ngày cuối kiểm xong + 2 ngày', v: (r) => ngayDMY(r.han_hoan_tat) || '—', x: (r) => ngayDMY(r.han_hoan_tat) },
    so('sldh', 'SLĐH'), so('slnv', 'SL nhận vải'), so('sl_dat', 'SL đạt (qua kho)', 'SL đạt đã được GN tích tem giao'),
    ...(o?.tram ? [{
      k: 'sl_tram', l: `${o.tram.ten} — ${o.tram.nhanSl}`, so: true,
      v: (r) => soO(o.tram.sl(xemTo(r, o.to))), x: (r) => Number(o.tram.sl(xemTo(r, o.to))) || 0,
    }] : []),
    { k: 'cb', l: 'Cảnh báo hạn finish', v: (r) => <CanhBao cb={canhBaoHan(r.han_finish, homNay, r.finish)} />,
      x: (r) => canhBaoHan(r.han_finish, homNay, r.finish)?.text || '' },
    { k: 'tt', l: 'Trạng thái', v: ttFinishBadge, x: trangThaiFinish },
    { k: 'vuong', l: 'Nguyên nhân / còn thiếu', w: 40, cls: 'min-w-[16rem] max-w-[28rem] whitespace-normal break-words',
      v: (r) => (vuong(r) ? <span className={r.dieu_phoi?.nguyen_nhan ? '' : 'italic text-ink-soft'}>{vuong(r)}</span> : '—'), x: vuong },
    { k: 'owner', l: 'Owner', v: (r) => r.dieu_phoi?.owner || '—', x: (r) => r.dieu_phoi?.owner || '' },
  ];
}

const COT_DAU = ['STT', 'Khách hàng', 'PO', 'Mã hàng', 'Phần in', 'Tổ', 'Khu', 'Chuyền', 'Hạn Finish', 'Ngày cuối kiểm xong', 'Hạn hoàn tất'];
const GIAI_THICH_CT = {
  'Phần in': 'Bấm để xem từng đợt vải về',
  Tổ: 'Tổ theo từng đợt vải: C0 = đợt chưa có lệnh (Ready · KH tạm · chờ Release 1) · từ Release 1: lệnh đã chạy = tổ chuyền thực tế, chưa chạy = tổ chuyền kế hoạch · Gia công = chuyền gia công · nhiều tổ ⇒ phần in được đếm ở mọi tổ đó',
  'Hạn Finish': 'Ngày khách yêu cầu giao (sớm nhất các đợt vải)',
  'Ngày cuối kiểm xong': 'Đã chạy hoàn tất và kiểm hết: lượt KCS cuối trên tem gốc',
  'Hạn hoàn tất': 'Ngày cuối kiểm xong + 2 ngày',
  'SL giao qua kho': 'SL đạt đã được GN tích tem giao',
  'Hạn ưu tiên xử lý': 'Ngày sớm nhất của Hạn xử lý · Hạn hoàn tất · Hạn finish',
  'SL dư': 'SL giao qua kho − SLĐH (khi vượt)',
};
const COT_SAU = ['SL giao qua kho', 'Hạn ưu tiên xử lý', 'Cảnh báo hạn FINISH', 'Cảnh báo hạn hoàn tất', 'SL dư', 'Trạng thái FINISH'];
const SO_COT_CT = COT_DAU.length + COT_SO_CT.length + 3 + 3 + COT_SAU.length + 1;

function DongChiTiet({ r, stt, homNay, sua, onSua, onLuu, onHuy, onLichSu, coQuyen, mo, onMo }) {
  const [f, setF] = useState(null);
  // Nạp ô nhập CHỈ lúc bắt đầu sửa — tải ngầm do socket (dòng mới mỗi lần) không được xóa chữ đang gõ.
  const rRef = useRef(r);
  rRef.current = r;
  useEffect(() => {
    const dp = rRef.current.dieu_phoi;
    setF(sua ? { nguyenNhan: dp?.nguyen_nhan || '', owner: dp?.owner || '', hanXuLy: dp?.han_xu_ly || '' } : null);
  }, [sua]);
  const [dangLuu, setDangLuu] = useState(false);
  const luu = async () => {
    setDangLuu(true);
    try { await onLuu(r, f); } finally { setDangLuu(false); }
  };
  const phim = (e) => { if (e.key === 'Enter') luu(); else if (e.key === 'Escape') onHuy(); };
  const tonHan = (han) => (!r.finish && han ? (han < homNay ? 'font-semibold text-danger' : han === homNay ? 'font-semibold text-orange-600' : '') : '');
  const dp = r.dieu_phoi;
  const hanXlQua = !r.finish && dp?.han_xu_ly && dp.han_xu_ly < homNay;
  const uuTien = hanUuTien(r);
  const td = 'border-b border-l border-line/60 px-2 py-1.5 align-top';
  const oDp = 'h-8 w-full rounded-input border border-line bg-surface px-2 text-xs outline-none focus:border-primary';
  const oSua = coQuyen ? 'cursor-text' : '';
  return (
    <>
      <tr className={sua ? 'bg-primary-wash/50' : mo ? 'bg-primary-wash/30' : 'hover:bg-surface-muted/50'}>
        <td className={`${td} text-center text-ink-soft`}>{stt}</td>
        <td className={`${td} max-w-[8rem] break-words`}>{r.ten_khach_hang || '—'}</td>
        <td className={`${td} whitespace-nowrap`}>{r.ma_don_hang || '—'}</td>
        <td className={`${td} max-w-[10rem] break-words`}>{r.ma_hang || '—'}</td>
        <td className={`${td} min-w-[14rem] cursor-pointer`} onClick={onMo} title="Bấm để xem từng đợt vải về">
          <div className="flex items-start gap-1">
            <Icon name={mo ? 'chevron-down' : 'chevron-right'} size={14} className="mt-0.5 shrink-0 text-primary" />
            <div>
              <div className="font-medium text-ink hover:text-primary">{r.ma_phan}</div>
              <div className="text-[11px] leading-tight text-ink-soft">{moTaPhanIn(r) || '—'}</div>
            </div>
          </div>
        </td>
        <td className={`${td} whitespace-nowrap text-center font-semibold`}>
          {r.to_xem ? (
            <>
              {tenTo(r.to_xem)}
              {r.to_khac && <div className="text-[10px] font-normal text-ink-soft" title="Phần in có đợt vải ở tổ khác — số trạm trên dòng chỉ tính phần của tổ đang chọn">cũng ở {r.to_khac}</div>}
            </>
          ) : r.to_ten}
        </td>
        <td className={`${td} whitespace-nowrap`}>{r.khu || '—'}</td>
        <td className={`${td} whitespace-nowrap`}>{r.ma_chuyen || '—'}</td>
        <td className={`${td} whitespace-nowrap tabular-nums ${tonHan(r.han_finish)}`}>{ngayDMY(r.han_finish) || '—'}</td>
        <td className={`${td} whitespace-nowrap tabular-nums`}>{ngayDMY(r.ngay_kiem_cuoi) || '—'}</td>
        <td className={`${td} whitespace-nowrap tabular-nums ${tonHan(r.han_hoan_tat)}`}>{ngayDMY(r.han_hoan_tat) || '—'}</td>
        {COT_SO_CT.map(([k]) => (
          <td key={k} className={`${td} text-right tabular-nums ${k === 'sl_thieu_sldh' && r[k] ? 'font-semibold text-danger' : ''}`}>{soO(r[k])}</td>
        ))}
        <td className={`${td} whitespace-nowrap`}>
          {r.cho_duyet_thieu
            ? <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-300">Chờ duyệt</span>
            : <span className="text-ink-soft">—</span>}
        </td>
        <td className={`${td} text-right tabular-nums`}>{r.cho_vai ? fmtNum(r.sl_cho_vai) : '-'}</td>
        <td className={`${td} whitespace-nowrap`}>
          {r.thieu_du_lieu ? <span className="font-semibold text-danger">Thiếu SLĐH</span> : <span className="text-ink-soft">—</span>}
        </td>
        {sua && f ? (
          <>
            <td className={`${td} min-w-[16rem]`}>
              <input autoFocus value={f.nguyenNhan} onChange={(e) => setF({ ...f, nguyenNhan: e.target.value })} onKeyDown={phim}
                maxLength={1000} placeholder={r.ghi_chu_thieu || 'Nguyên nhân / điểm vướng'} className={oDp} />
            </td>
            <td className={`${td} min-w-[8rem]`}>
              <input value={f.owner} onChange={(e) => setF({ ...f, owner: e.target.value })} onKeyDown={phim} maxLength={200}
                placeholder="Owner" className={oDp} />
            </td>
            <td className={`${td} min-w-[9rem]`}>
              <NgayInput value={f.hanXuLy} onChange={(v) => setF({ ...f, hanXuLy: v || '' })} className="!h-8 !text-xs" />
            </td>
          </>
        ) : (
          <>
            <td className={`${td} min-w-[16rem] ${oSua}`} onClick={coQuyen ? onSua : undefined} title={coQuyen ? 'Bấm để nhập' : undefined}>
              {dp?.nguyen_nhan
                ? <div className="whitespace-normal break-words">{dp.nguyen_nhan}</div>
                : <div className="whitespace-normal break-words text-[11px] italic text-ink-soft">{r.ghi_chu_thieu || '—'}</div>}
            </td>
            <td className={`${td} whitespace-nowrap ${oSua}`} onClick={coQuyen ? onSua : undefined}>{dp?.owner || '—'}</td>
            <td className={`${td} whitespace-nowrap tabular-nums ${oSua} ${hanXlQua ? 'font-semibold text-danger' : ''}`}
              onClick={coQuyen ? onSua : undefined}>{ngayDMY(dp?.han_xu_ly) || '—'}</td>
          </>
        )}
        <td className={`${td} text-right tabular-nums font-semibold text-primary`}>{soO(r.sl_giao_kho)}</td>
        <td className={`${td} whitespace-nowrap tabular-nums ${tonHan(uuTien)}`}>{ngayDMY(uuTien) || '—'}</td>
        <td className={`${td} whitespace-nowrap`}><CanhBao cb={canhBaoHan(r.han_finish, homNay, r.finish)} /></td>
        <td className={`${td} whitespace-nowrap`}><CanhBao cb={canhBaoHan(r.han_hoan_tat, homNay, r.finish)} /></td>
        <td className={`${td} text-right tabular-nums`}>{soO(r.sl_du)}</td>
        <td className={`${td} whitespace-nowrap`}>{ttFinishBadge(r)}</td>
        <td className={`${td} whitespace-nowrap`}>
          {sua && f ? (
            <div className="flex items-center gap-1">
              <Button variant="primary" className="!px-2 !py-1 !text-xs" loading={dangLuu} onClick={luu}>Lưu</Button>
              <button type="button" onClick={onHuy} className="px-1 text-xs text-ink-soft hover:text-danger">Hủy</button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              {coQuyen && <button type="button" onClick={onSua} className="text-ink-soft hover:text-primary" title="Nhập điều phối"><Icon name="pencil" size={14} /></button>}
              {dp && <button type="button" onClick={onLichSu} className="text-ink-soft hover:text-primary"
                title={`Lịch sử — lần cuối ${dp.nguoi || ''} ${dp.tg ? fmtDateTime(dp.tg) : ''}`}><Icon name="history" size={14} /></button>}
            </div>
          )}
        </td>
      </tr>
      {mo && (
        <tr>
          <td colSpan={SO_COT_CT} className="border-b border-line bg-surface-muted/40 p-0">
            {/* sticky trái: khối đợt vải luôn ở vùng nhìn thấy dù bảng đã cuộn ngang */}
            <div className="sticky left-0 max-w-[calc(100vw-4rem)] overflow-x-auto"><DotVaiPhanIn phanInId={r.phan_in_id} /></div>
          </td>
        </tr>
      )}
    </>
  );
}

// Khối 4 lọc 1 tổ (11/12/2026): phần in nhiều tổ vẫn hiện (đếm ở mọi tổ của nó) nhưng dòng NHÌN TỪ TỔ ĐÓ — số trạm (Chưa Ready
//   … SL chờ vào kho) chỉ phần của tổ (`xemTo`, như khối tồn trạm), cột Tổ = tổ đang chọn + "cũng ở …". C0 = đợt chưa có lệnh ⇒
//   không có khu / chuyền. Cột cấp phần in (SLĐH, SL nhận vải, ngày cuối kiểm xong, SL giao qua kho, finish) giữ nguyên.
// Lọc tổ ở khối 4: C0 (đợt chưa có lệnh) ⇒ CHỈ phần in nằm trọn ở C0 (người dùng chốt 11/12/2026: "chọn C0 thì chỉ hiện C0");
//   tổ khác ⇒ mọi phần in có đợt ở tổ đó (kể cả còn đợt ở C0 / tổ khác).
const khopToCt = (r, to) => (to === TAT_CA ? true : to === 'C0' ? r.to_ds.every((t) => t === 'C0') : coTo(r, to));
function dongTheoTo(r, to) {
  const khac = r.to_ds.filter((t) => t !== to).map(tenTo).join(', ');
  return {
    ...xemTo(r, to), to_xem: to, to_khac: khac,
    to_ten: khac ? `${tenTo(to)} (cũng ở ${khac})` : tenTo(to),
    ...(to === 'C0' ? { khu: null, ma_chuyen: null } : {}),
  };
}

const TRANG_THAI = [{ v: 'CHUA', label: 'Chưa finish' }, { v: 'DA', label: 'Đã finish' }, { v: TAT_CA, label: 'Tất cả' }];
// Khối Chi tiết theo mã / đơn (17/12/2026): mã finish khi mọi phần in của mã finish, đơn finish khi mọi mã finish.
const GOM_CAP_FINISH = { xong: (r) => r.finish, ngay: (r) => r.ngay_finish, sl: (r) => r.sl_giao_kho, hanHt: true };
const timPhanFinish = (r) => [r.ten_khach_hang, r.ma_don_hang, r.ma_hang, r.ma_phan, r.mau_vai, r.kich_vai, r.kich_phim, r.mau_in,
  r.barcode, r.ma_chuyen, r.khu, r.dieu_phoi?.nguyen_nhan, r.dieu_phoi?.owner];

const SU_KIEN = ['quality:updated', 'delivery:updated', 'production:updated', 'finish:dieu-phoi'];

export default function BaoCaoTongFinishPage() {
  const { toast, show } = useToast();
  const { can } = usePermissions();
  const coQuyenDieuPhoi = can('FINISH_DIEU_PHOI');
  const homNay = ngayLocalISO(new Date());
  const [khoang, setKhoang] = useState(() => NHANH[0].tinh(homNay));
  const [cheDo, setCheDo] = useState('cong_don');
  const [data, setData] = useState(null);
  const [dangTai, setDangTai] = useState(false);
  const [tienDo, setTienDo] = useState(null); // { xong, tong } lượt đã tải — null = không tải dở
  const [loi, setLoi] = useState('');
  const [dangXuat, setDangXuat] = useState(false);
  const [chieu, setChieu] = useState('TO');      // khối 1: TO | KH
  const [toKh, setToKh] = useState(TAT_CA);      // khối 1 chế độ khách hàng: tổ đang xem
  const [chieuTram, setChieuTram] = useState('TO'); // khối 2: TO | KH
  const [search, setSearch] = useState('');
  const [toCt, setToCt] = useState(TAT_CA);      // khối 3: lọc tổ
  const [trangThai, setTrangThai] = useState('CHUA'); // khối 3: CHUA | DA | TAT_CA
  const [chiQuaHan, setChiQuaHan] = useState(false);
  const [cap, setCap] = useState('PHAN');        // khối 3: PHAN | MA | DON
  const [oChon, setOChon] = useState(null);      // modal chi tiết 1 ô: { tieuDe, moTa, rows, tram, to }
  const [trang, setTrang] = useState(1);
  const [dongSua, setDongSua] = useState(null);
  const [dongMo, setDongMo] = useState(null);    // phần in đang mở bảng đợt vải
  const [dongLichSu, setDongLichSu] = useState(null);
  const po = usePoTheoDoi('finish.bao-cao-tong.po');
  const locPo = po.loc;
  const [moPo, setMoPo] = useState(false);
  const yeuCau = useRef(0);
  const danhDauRef = useRef(() => {});

  const tu = khoang.from || khoang.to || homNay;
  const den = khoang.to || khoang.from || homNay;

  const tai = useCallback(async (ngam = false) => {
    const lan = ++yeuCau.current;
    danhDauRef.current();
    if (!ngam) setLoi('');
    if (!ngam) setDangTai(true);
    try {
      // Tải dần theo lượt (17/12/2026): lượt đầu hiện ngay, số tổng cộng dần. Tải NGẦM (socket) gom đủ rồi mới thay 1 lần.
      const gop = await taiTheoLo((lo) => getBaoCaoTongFinish(tu, den, lo), {
        conHieuLuc: () => lan === yeuCau.current,
        moiLuot: (g, xong, tong) => { if (!ngam) { setData(g); setTienDo(xong < tong ? { xong, tong } : null); } },
      });
      if (gop && ngam && lan === yeuCau.current) setData(gop);
    } catch (e) {
      if (lan === yeuCau.current && !ngam) setLoi(e.message || 'Không tải được báo cáo');
    } finally {
      if (lan === yeuCau.current) { setDangTai(false); setTienDo(null); }
    }
  }, [tu, den]);
  useEffect(() => { tai(); }, [tai]);
  // Xưởng bắn sự kiện liên tục ⇒ tải ngầm thưa (≥ 60 s / lần), không hiện thanh tải.
  const danhDauTai = useTaiLaiNgamThua(SU_KIEN, () => tai(true));
  danhDauRef.current = danhDauTai;

  const nhanhDangChon = (NHANH.find((n) => { const x = n.tinh(homNay); return x.from === tu && x.to === den; }) || {}).v;
  const cuKhoang = !!data && (data.tu_ngay !== tu || data.den_ngay !== den);

  // Lọc theo tập đang xem + làm giàu dòng: tên tổ · khu. `itemsKy` = cả kỳ (để chọn PO / mã hàng) · `items` = sau lọc PO
  //   theo dõi (bật "Chỉ PO theo dõi" ⇒ CẢ TRANG + Excel chỉ còn các PO đó — PO có tích mã hàng thì chỉ các mã đã tích).
  const itemsKy = useMemo(() => (data?.items || []).filter((r) => r[cheDo]).map((r) => ({
    ...r, to_ds: r.to_ds?.length ? r.to_ds : ['C0'], to_ten: tenToDs({ to_ds: r.to_ds?.length ? r.to_ds : ['C0'] }),
    khu: nhanKhuFinish(r.ma_chuyen, r.ma_loai_chuyen),
  })), [data, cheDo]);
  const items = useMemo(() => locPo(itemsKy), [locPo, itemsKy]);
  const dsTo = useMemo(() => [...new Set(items.flatMap((r) => r.to_ds))].sort(soTo), [items]);
  const chonTo = useMemo(() => [{ v: TAT_CA, label: 'Tất cả' }, ...dsTo.map((t) => ({ v: t, label: tenTo(t) }))], [dsTo]);

  const theoTo = useMemo(() => gomFinish(items, (r) => r.to_ds, homNay, { ten: tenTo, sap: soTo }), [items, homNay]);
  const toKhHopLe = toKh === TAT_CA || dsTo.includes(toKh) ? toKh : TAT_CA;
  const theoKh = useMemo(() => gomFinish(items.filter((r) => toKhHopLe === TAT_CA || coTo(r, toKhHopLe)),
    (r) => r.ten_khach_hang || '—', homNay), [items, toKhHopLe, homNay]);
  const tram = useMemo(() => (chieuTram === 'KH'
    ? gomTonTram(items, (r) => r.ten_khach_hang || '—')
    : gomTonTram(items, (r) => r.to_ds, { ten: tenTo, sap: soTo, theoTo: true })), [items, chieuTram]);

  // Bấm 1 số / thẻ tổng hợp (11/12/2026) ⇒ MODAL chi tiết đúng tập phần in của ô đó (trước: lọc bảng điều phối + cuộn xuống).
  const bamSo = (o) => {
    const nhan = [o.to ? `Tổ ${tenTo(o.to)}` : '', o.kh ? `KH ${o.kh}` : '', tenLoai(o.loai) || 'TỔNG'].filter(Boolean).join(' · ');
    const rows = items.filter((r) => (!o.to || coTo(r, o.to)) && (!o.kh || (r.ten_khach_hang || '—') === o.kh)
      && khopLoai(r, o.loai, homNay, o.to)).sort(sapChiTiet);
    setOChon({
      tieuDe: `Chi tiết finish — ${nhan}`, rows, to: o.to || null, tram: TRAM.find((t) => t.k === o.loai) || null,
      moTa: [`${CHE_DO.find((c) => c.v === cheDo)?.label} ${tu === den ? ngayDMY(tu) : `${ngayDMY(tu)} → ${ngayDMY(den)}`}`, moTaPo]
        .filter(Boolean).join(' · '),
    });
  };
  const cotModal = useMemo(() => cotModalFinish(homNay, oChon), [homNay, oChon]);

  const toCtHopLe = toCt === TAT_CA || dsTo.includes(toCt) ? toCt : TAT_CA;
  const chiTiet = useMemo(() => items
    .filter((r) => (trangThai === TAT_CA ? true : trangThai === 'DA' ? r.finish : !r.finish))
    .filter((r) => khopToCt(r, toCtHopLe))
    .filter((r) => !chiQuaHan || (!r.finish && [r.han_finish, r.han_hoan_tat].some((h) => h && h <= homNay)))
    .filter((r) => khopNhieu(timPhanFinish(r), search))
    .sort(sapChiTiet)
    .map((r) => (toCtHopLe === TAT_CA ? r : dongTheoTo(r, toCtHopLe))),
  [items, trangThai, toCtHopLe, chiQuaHan, search, homNay]);
  // Theo mã / theo đơn: cùng bộ lọc tổ · trạng thái · quá hạn · tìm, nhưng xét ở cấp nhóm. Excel luôn có 2 sheet này.
  const locCap = useCallback((c) => locNhomCap(items.filter((r) => khopToCt(r, toCtHopLe)), c,
    { ...GOM_CAP_FINISH, trangThai, chiQuaHan, search, homNay, timPhan: timPhanFinish }),
  [items, toCtHopLe, trangThai, chiQuaHan, search, homNay]);
  const nhomCap = useMemo(() => (cap === 'PHAN' ? [] : locCap(cap)), [cap, locCap]);
  const soTrang = Math.max(1, Math.ceil(chiTiet.length / MOI_TRANG));
  const trangHopLe = Math.min(trang, soTrang);
  const dongTrang = chiTiet.slice((trangHopLe - 1) * MOI_TRANG, trangHopLe * MOI_TRANG);
  useEffect(() => { setTrang(1); }, [toCt, trangThai, chiQuaHan, search, tu, den, cheDo]);

  const luuDieuPhoi = async (r, f) => {
    try {
      await luuDieuPhoiFinish(r.phan_in_id, f);
      show(`Đã lưu điều phối ${r.ma_phan}`);
      setDongSua(null);
      // Cập nhật ngay dòng trên bảng (tải ngầm sau cũng ra cùng số).
      setData((d) => (d ? {
        ...d,
        items: d.items.map((x) => (x.phan_in_id === r.phan_in_id ? {
          ...x, dieu_phoi: { nguyen_nhan: f.nguyenNhan.trim(), owner: f.owner.trim(), han_xu_ly: f.hanXuLy || null, tg: new Date().toISOString() },
        } : x)),
      } : d));
    } catch (e) {
      show(e.message || 'Lưu điều phối thất bại', 'error');
    }
  };

  const moTaPo = po.bat ? `chỉ ${po.ds.length} PO theo dõi${po.soMa ? ` (${po.soMa} mã hàng)` : ''}` : '';
  const doExcel = async () => {
    if (!data) return;
    setDangXuat(true);
    try {
      await exportBaoCaoTongFinish({
        tu, den, homNay, cheDo, theoTo, theoKh, tenToKh: toKhHopLe === TAT_CA ? 'TẤT CẢ TỔ' : `TỔ ${tenTo(toKhHopLe)}`,
        tram, nhanTram: chieuTram === 'KH' ? 'Khách hàng' : 'Tổ', chiTiet, theoMa: locCap('MA'), theoDon: locCap('DON'),
        moTaLoc: [moTaPo, TRANG_THAI.find((x) => x.v === trangThai)?.label,
          toCtHopLe !== TAT_CA ? `tổ ${tenTo(toCtHopLe)}` : '', chiQuaHan ? 'chỉ quá hạn / đến hạn' : '', search && `tìm: ${search}`]
          .filter(Boolean).join(' · '),
      });
    } catch (e) {
      show(e.message || 'Xuất Excel thất bại', 'error');
    } finally {
      setDangXuat(false);
    }
  };

  const t = theoTo.tong;
  const th = 'border-b border-l border-line px-2 py-1.5 text-left text-xs font-semibold text-ink whitespace-nowrap align-bottom';

  return (
    <div>
      <Toolbar title="Báo cáo tổng finish" search={search} onSearch={setSearch}
        searchPlaceholder="Tìm (bảng chi tiết): khách, PO, mã hàng, code phần, màu, owner...">
        <ChonNut ds={CHE_DO} value={cheDo} onChange={setCheDo} />
        {po.ds.length > 0 && (
          <ChonNut ds={[{ v: 'TAT_CA', label: 'Mọi PO' }, { v: 'PO', label: `Chỉ PO theo dõi (${po.ds.length})` }]}
            value={po.bat ? 'PO' : 'TAT_CA'} onChange={(v) => po.setBat(v === 'PO')} />
        )}
        <Button chiXemOk variant={po.bat ? 'primary' : 'secondary'} icon="filter" onClick={() => setMoPo(true)}>
          {po.ds.length ? 'Sửa PO / mã theo dõi' : 'PO cần theo dõi'}
        </Button>
        <ChonNut ds={NHANH} value={nhanhDangChon} onChange={(v) => setKhoang(NHANH.find((n) => n.v === v).tinh(homNay))} />
        <div className="w-60"><DateRangePicker value={khoang} onChange={(v) => setKhoang(v?.from ? v : NHANH[0].tinh(homNay))} placeholder="Kỳ báo cáo" /></div>
        <Button chiXemOk variant="secondary" icon="download" onClick={doExcel} loading={dangXuat} disabled={!data || cuKhoang || !!tienDo}>Excel</Button>
      </Toolbar>

      <div className="relative">
        {dangTai && data && (
          <div className="absolute inset-x-0 -top-2 z-20 h-0.5 overflow-hidden rounded-full bg-primary/10">
            <div className="h-full w-1/3 animate-pulse bg-primary" />
          </div>
        )}
        {tienDo && (
          <div className="mb-2 flex items-center gap-2 rounded-control border border-primary/20 bg-primary-wash/40 px-3 py-1.5 text-xs text-ink">
            <Spinner size={14} />
            Đang tải thêm phần in… {tienDo.xong}/{tienDo.tong} lượt — số liệu đang cộng dần, Excel mở khi tải xong
          </div>
        )}
        {!data && dangTai ? (
          <div className="flex justify-center py-20"><Spinner size={32} /></div>
        ) : loi && !data ? (
          <div className="rounded-card border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">{loi}</div>
        ) : data ? (
          <div className={`space-y-4 transition-opacity duration-200 ${cuKhoang ? 'opacity-50' : ''}`}>
            <div className="text-xs text-ink-soft">
              {cheDo === 'trong_ky' ? (
                <>
                  <b className="font-semibold text-ink">Theo ngày chọn:</b> phần in có hạn finish (ngày khách yêu cầu giao) trong{' '}
                  {tu === den ? ngayDMY(tu) : `${ngayDMY(tu)} → ${ngayDMY(den)}`} — đã / chưa finish theo tình trạng hiện tại
                </>
              ) : (
                <>
                  <b className="font-semibold text-ink">Cộng dồn:</b> tồn chưa finish có hạn finish (ngày khách yêu cầu giao) đến {ngayDMY(den)} —
                  gồm tồn chuyển tiếp từ trước — cộng phần in đã finish trong {tu === den ? ngayDMY(tu) : `${ngayDMY(tu)} → ${ngayDMY(den)}`}
                </>
              )}
              {' '}· finish theo 7 điều kiện · hạn hoàn tất = ngày cuối kiểm xong + 2 ngày · tổ theo từng đợt vải: C0 = đợt chưa có lệnh,
              từ Release 1 = tổ của chuyền (thực tế / kế hoạch) — phần in ở nhiều tổ được đếm ở mọi tổ, dòng Tổng không đếm trùng · bấm 1 số để xem chi tiết.
            </div>
            {po.bat && (
              <div className="flex flex-wrap items-center gap-2 rounded-card border border-primary/30 bg-primary-wash/40 px-3 py-2 text-xs text-ink">
                <b className="font-semibold text-primary">Chỉ PO theo dõi:</b>
                <span>
                  {fmtNum(new Set(items.map((r) => r.ma_don_hang)).size)} / {fmtNum(po.ds.length)} PO có trong kỳ
                  {po.soMa > 0 && ` · ${fmtNum(new Set(items.map((r) => r.ma_hang)).size)} mã hàng`} · {fmtNum(items.length)} phần in
                </span>
                <span className="min-w-0 flex-1 truncate text-ink-soft" title={moTaDanhSach(po.ds, po.ma)}>{moTaDanhSach(po.ds, po.ma)}</span>
                <button type="button" onClick={() => po.setBat(false)} className="font-medium text-primary hover:underline">Xem mọi PO</button>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <OSo icon="package" nhan="Tổng phần in" giaTri={fmtNum(t.tong.phan)} tone="primary"
                phu={`${fmtNum(t.tong.po)} PO · ${fmtNum(t.tong.ma)} mã hàng · SL ${fmtNum(t.tong.sl)}`} onClick={() => bamSo({ loai: 'tong' })} />
              <OSo icon="flag" nhan="Đã finish" giaTri={`${fmtNum(t.da.phan)} · ${ptO(t.pct.phan)}`} tone="success"
                phu={`${fmtNum(t.da.po)} PO · SL ${fmtNum(t.da.sl)} (${ptO(t.pct.sl)})`} onClick={() => bamSo({ loai: 'da' })} />
              <OSo icon="alert-triangle" nhan="Quá hạn finish" giaTri={fmtNum(t.qua_han.phan)} tone="danger"
                phu={`SL ${fmtNum(t.qua_han.sl)} · đến hạn hôm nay ${fmtNum(t.den_han.phan)}`} onClick={() => bamSo({ loai: 'qua_han' })} />
              <OSo icon="clock" nhan="Quá hạn hoàn tất" giaTri={fmtNum(t.qua_han_ht.phan)} tone="warning"
                phu={`SL ${fmtNum(t.qua_han_ht.sl)} · đến hạn hôm nay ${fmtNum(t.den_han_ht.phan)}`} onClick={() => bamSo({ loai: 'qua_han_ht' })} />
            </div>

            <KhoiTheoDoi icon="flag" tieuDe="Bảng theo dõi finish tổng" nhom={NHOM_FINISH}
              chieu={chieu} onChieu={setChieu} toKh={toKhHopLe} onToKh={setToKh} chonTo={chonTo}
              theoTo={theoTo} theoKh={theoKh} onSo={bamSo} />

            <Khung icon="activity" tieuDe="Phần tồn chưa finish ở các trạm"
              phai={<ChonBang ds={CHIEU} value={chieuTram} onChange={setChieuTram} />}>
              <BangTram nhan={chieuTram === 'KH' ? 'Khách hàng' : 'Tổ'} bang={tram} tram={TRAM} giaiThich={GIAI_THICH_TRAM}
                rong="Không có phần in nào chưa finish"
                onSo={(k, loai) => bamSo(chieuTram === 'KH' ? { kh: k, loai } : { to: k, loai })} />
            </Khung>

            <Khung icon="list" tieuDe={cap === 'PHAN' ? `Chi tiết finish — danh sách điều phối (${fmtNum(chiTiet.length)})`
              : `Chi tiết finish theo ${cap === 'MA' ? 'mã hàng' : 'đơn'} (${fmtNum(nhomCap.length)} ${cap === 'MA' ? 'mã' : 'đơn'})`}
              phai={(
                <>
                  <ChonBang ds={CAP} value={cap} onChange={setCap} />
                  <label className="flex cursor-pointer items-center gap-1.5 text-xs text-ink-soft">
                    <input type="checkbox" checked={chiQuaHan} onChange={(e) => setChiQuaHan(e.target.checked)} />
                    Chỉ quá hạn / đến hạn hôm nay
                  </label>
                  <ChonNut ds={TRANG_THAI} value={trangThai} onChange={setTrangThai} />
                  <ChonNut ds={chonTo} value={toCtHopLe} onChange={setToCt} />
                </>
              )}>
              {cap !== 'PHAN' ? (
                <BangTheoCap nhom={nhomCap} cap={cap} homNay={homNay} nhan="finish" nhanSl="SL giao qua kho" nhanHan="Hạn finish" hanHt
                  ttPhan={ttFinishBadge} vuongPhan={vuong} ngayPhan={(r) => (r.finish ? r.ngay_finish : null)}
                  rong={search || chiQuaHan || po.bat || toCtHopLe !== TAT_CA ? 'Không có dòng nào khớp bộ lọc'
                    : trangThai === 'CHUA' ? `Không còn ${cap === 'MA' ? 'mã hàng' : 'đơn'} nào chưa finish` : 'Không có dữ liệu'} />
              ) : (
              <>
              <div className="max-h-[70vh] overflow-auto">
                <table className="w-full min-w-max border-separate border-spacing-0 text-xs">
                  <thead className="sticky top-0 z-10 bg-surface-muted">
                    <tr>
                      {COT_DAU.map((h) => (
                        <th key={h} className={`${th} ${GIAI_THICH_CT[h] ? 'cursor-help' : ''}`} title={GIAI_THICH_CT[h]}>{h}</th>
                      ))}
                      {COT_SO_CT.map(([k, h]) => <th key={k} className={`${th} text-right`}>{h}</th>)}
                      <th className={th} title={GIAI_THICH_TRAM.duyet}>Duyệt thiếu SL ĐH</th>
                      <th className={`${th} text-right`} title={GIAI_THICH_TRAM.vai}>SL vải chờ về</th>
                      <th className={th} title={GIAI_THICH_TRAM.thieu_dl}>Thiếu dữ liệu</th>
                      <th className={th} title="Chữ nghiêng xám = điều kiện finish còn thiếu (tự động)">Nguyên nhân / điểm vướng</th>
                      <th className={th}>Owner</th>
                      <th className={th}>Hạn xử lý</th>
                      {COT_SAU.map((h) => (
                        <th key={h} className={`${th} ${h.startsWith('SL') ? 'text-right' : ''} ${GIAI_THICH_CT[h] ? 'cursor-help' : ''}`}
                          title={GIAI_THICH_CT[h]}>{h}</th>
                      ))}
                      <th className={th} />
                    </tr>
                  </thead>
                  <tbody>
                    {dongTrang.length === 0 ? (
                      <tr><td colSpan={SO_COT_CT} className="px-4 py-8 text-center text-sm text-ink-soft">
                        {search || chiQuaHan || po.bat || toCtHopLe !== TAT_CA ? 'Không có dòng nào khớp bộ lọc'
                          : trangThai === 'CHUA' ? 'Không còn phần in nào chưa finish' : 'Không có phần in nào'}
                      </td></tr>
                    ) : dongTrang.map((r, i) => (
                      <Fragment key={r.phan_in_id}>
                        <DongChiTiet r={r} stt={(trangHopLe - 1) * MOI_TRANG + i + 1} homNay={homNay}
                          sua={dongSua === r.phan_in_id} coQuyen={coQuyenDieuPhoi}
                          mo={dongMo === r.phan_in_id} onMo={() => setDongMo((v) => (v === r.phan_in_id ? null : r.phan_in_id))}
                          onSua={() => setDongSua(r.phan_in_id)} onHuy={() => setDongSua(null)}
                          onLuu={luuDieuPhoi} onLichSu={() => setDongLichSu(r)} />
                      </Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="px-4 pb-3">
                <Pagination page={trangHopLe} totalPages={soTrang} total={chiTiet.length} onPage={setTrang} />
              </div>
              </>
              )}
            </Khung>
          </div>
        ) : null}
      </div>
      <PoTheoDoiModal open={moPo} onClose={() => setMoPo(false)} td={po} items={itemsKy} />
      <LichSuDieuPhoiModal dong={dongLichSu} onClose={() => setDongLichSu(null)} tai={lichSuDieuPhoiFinish} />
      <ChiTietOModal o={oChon} onClose={() => setOChon(null)} cot={cotModal} tenFile="chi-tiet-finish" />
      <Toast toast={toast} />
    </div>
  );
}
