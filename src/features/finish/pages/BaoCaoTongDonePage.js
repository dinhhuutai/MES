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
import { getBaoCaoTongDone } from '../../../services/finishService';
import { luuDieuPhoiDone, lichSuDieuPhoiDone } from '../../../services/deliveryService';
import { tenTo, soTo, ngayDMY, moTaPhanIn, canhBaoHan, tenToDs, CAP, locNhomCap } from '../utils/baoCaoTongFinish';
import BangTheoCap from '../components/BangTheoCap';
import {
  NHOM_DONE, TRAM_DONE, GIAI_THICH_TRAM_DONE, gomDone, gomTonDone, khopLoaiDone, tenLoaiDone, trangThaiDone,
} from '../utils/baoCaoTongDone';
import exportBaoCaoTongDone from '../utils/exportBaoCaoTongDone';
import { LichSuDieuPhoiModal } from '../components/DieuPhoi';
import DotVaiPhanIn from '../components/DotVaiPhanIn';
import {
  TAT_CA, CHIEU, soO, ptO, OSo, Khung, ChonNut, KhoiTheoDoi, BangTram, ChiTietOModal,
  useTaiLaiNgamThua,
} from '../components/BaoCaoTongChung';
import { ChonBang } from '../../production/components/BangBaoCaoSanXuat';

// ─────────────────────────────────────────────────────────────────────────────
// BẢNG THEO DÕI DONE DELIVERY TỔNG (11/12/2026 — trang ĐẦU module DONE, mẫu Excel của người dùng). Cùng khuôn Báo cáo tổng finish
//   (`components/BaoCaoTongChung`); luật DONE ở BE `delivery/doneDelivery.danhGiaDone`, dòng báo cáo ở `delivery/baoCaoTongDone.js`.
//   3 khối: (1) Bảng theo dõi DONE delivery — nút trượt Theo tổ / Theo khách hàng (TỔNG · ĐÃ / CHƯA DONE · % · QUÁ HẠN · ĐẾN HẠN
//   HÔM NAY) · (2) Phần tồn chưa DONE (Chưa finish · Chưa giao khách hàng · Chờ ký nhận / xác nhận) theo tổ / khách hàng ·
//   (3) Chi tiết — danh sách điều phối: Nguyên nhân · Owner · Hạn xử lý · Bằng chứng / ghi chú nhập ngay trên bảng (`DONE_DIEU_PHOI`,
//   cùng điều phối với Giao hàng › Chưa DONE). Bấm 1 số / thẻ ⇒ modal chi tiết; bấm Phần in ⇒ từng đợt vải.
//   Ký nhận / TP Bán hàng xác nhận vẫn làm ở Giao hàng › Chưa DONE (trang này chỉ xem + điều phối).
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
const CHE_DO = [{ v: 'cong_don', label: 'Cộng dồn' }, { v: 'trong_ky', label: 'Theo ngày chọn' }];
const TRANG_THAI = [{ v: 'CHUA', label: 'Chưa DONE' }, { v: 'DA', label: 'Đã DONE' }, { v: TAT_CA, label: 'Tất cả' }];
// Khối Chi tiết theo mã / đơn (17/12/2026): mã DONE khi mọi phần in của mã DONE, đơn DONE khi mọi mã DONE.
const GOM_CAP_DONE = { xong: (r) => !!r.done, ngay: (r) => r.ngay_done, sl: (r) => r.sl_giao, hanHt: false };
const timPhanDone = (r) => [r.ten_khach_hang, r.ma_don_hang, r.ma_hang, r.ma_phan, r.mau_vai, r.kich_vai, r.kich_phim, r.mau_in,
  r.barcode, r.ma_chuyen, r.khu, r.dieu_phoi?.nguyen_nhan, r.dieu_phoi?.owner, r.dieu_phoi?.ghi_chu];
const coTo = (r, to) => r.to_ds.includes(to);
// Chưa DONE trước — theo ngày sớm nhất của Hạn xử lý · Hạn DONE; đã DONE sau — theo ngày DONE.
const mocSap = (r) => (r.done ? r.ngay_done : [r.dieu_phoi?.han_xu_ly, r.han_finish].filter(Boolean).sort()[0]) || '9';
const sapChiTiet = (a, b) => (a.done - b.done)
  || String(mocSap(a)).localeCompare(String(mocSap(b)))
  || String(a.ten_khach_hang || '').localeCompare(String(b.ten_khach_hang || ''), 'vi')
  || String(a.ma_phan || '').localeCompare(String(b.ma_phan || ''), 'vi');

const TONE_CB = {
  danger: 'bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:ring-rose-900',
  warning: 'bg-orange-50 text-orange-700 ring-orange-200 dark:bg-orange-950/40 dark:text-orange-300 dark:ring-orange-900',
  ok: 'bg-surface-muted text-ink-soft ring-line',
};
function CanhBao({ cb }) {
  if (!cb) return <span className="text-ink-soft">—</span>;
  return <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${TONE_CB[cb.tone]}`}>{cb.text}</span>;
}
const ttDoneBadge = (r) => (
  <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${r.done
    ? 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:ring-emerald-900'
    : 'bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:ring-amber-900'}`}
    title={r.done && r.ngay_done ? `Ngày DONE ${ngayDMY(r.ngay_done)}` : undefined}>
    {trangThaiDone(r)}
  </span>
);
const vuongDone = (r) => (r.done ? '' : (r.dieu_phoi?.nguyen_nhan || r.ghi_chu_done || ''));

// Cột MODAL CHI TIẾT 1 ô (sau Khách · PO · Mã hàng · Phần in).
function cotModalDone(homNay) {
  const so = (k, l, title) => ({ k, l, so: true, title, v: (r) => soO(r[k]), x: (r) => Number(r[k]) || 0 });
  return [
    { k: 'to', l: 'Tổ', v: (r) => r.to_ten, x: (r) => r.to_ten },
    { k: 'chuyen', l: 'Chuyền', v: (r) => r.ma_chuyen || '—', x: (r) => r.ma_chuyen || '' },
    { k: 'han', l: 'Hạn Done Delivery', v: (r) => ngayDMY(r.han_finish) || '—', x: (r) => ngayDMY(r.han_finish) },
    so('sldh', 'SLĐH'),
    so('sl_ton_chua_finish', 'SL tồn chưa finish', 'Chưa finish: SLĐH − SL đạt đã GN tích'),
    so('sl_ton_chua_giao', 'SL tồn chưa giao khách', 'SL đạt qua OQC chưa nằm trên phiếu giao đã giao'),
    so('sl_giao', 'SL đã giao'),
    { k: 'cb', l: 'Cảnh báo hạn', v: (r) => <CanhBao cb={canhBaoHan(r.han_finish, homNay, r.done)} />,
      x: (r) => canhBaoHan(r.han_finish, homNay, r.done)?.text || '' },
    { k: 'tt', l: 'Trạng thái', v: ttDoneBadge, x: trangThaiDone },
    { k: 'vuong', l: 'Nguyên nhân / còn thiếu', w: 40, cls: 'min-w-[16rem] max-w-[28rem] whitespace-normal break-words',
      v: (r) => (vuongDone(r) ? <span className={r.dieu_phoi?.nguyen_nhan ? '' : 'italic text-ink-soft'}>{vuongDone(r)}</span> : '—'), x: vuongDone },
    { k: 'owner', l: 'Owner', v: (r) => r.dieu_phoi?.owner || '—', x: (r) => r.dieu_phoi?.owner || '' },
  ];
}

const COT_DAU = ['STT', 'Khách hàng', 'PO', 'Mã hàng', 'Phần in', 'Tổ', 'Khu', 'Chuyền', 'Hạn Done Delivery'];
const GIAI_THICH = {
  'Phần in': 'Bấm để xem từng đợt vải về',
  Tổ: 'Tổ theo từng đợt vải (như Báo cáo tổng finish): C0 = đợt chưa có lệnh · từ Release 1 = tổ của chuyền · phần in nhiều tổ được đếm ở mọi tổ',
  'Hạn Done Delivery': 'Ngày khách yêu cầu giao (sớm nhất các đợt vải) — cùng hạn finish',
  'SL tồn chưa Finish': 'Chưa finish: SLĐH − SL đạt đã GN tích',
  'SL tồn chưa giao khách': 'SL đạt đã qua OQC mà chưa nằm trên phiếu giao đã giao',
};
const SO_COT = COT_DAU.length + 4 + 4 + 2 + 1;

function DongDone({ r, stt, homNay, sua, onSua, onLuu, onHuy, onLichSu, coQuyen, mo, onMo }) {
  const [f, setF] = useState(null);
  // Nạp ô nhập CHỈ lúc bắt đầu sửa — tải ngầm do socket không được xóa chữ đang gõ.
  const rRef = useRef(r);
  rRef.current = r;
  useEffect(() => {
    const dp = rRef.current.dieu_phoi;
    setF(sua ? { nguyenNhan: dp?.nguyen_nhan || '', owner: dp?.owner || '', hanXuLy: dp?.han_xu_ly || '', ghiChu: dp?.ghi_chu || '' } : null);
  }, [sua]);
  const [dangLuu, setDangLuu] = useState(false);
  const luu = async () => {
    setDangLuu(true);
    try { await onLuu(r, f); } finally { setDangLuu(false); }
  };
  const phim = (e) => { if (e.key === 'Enter') luu(); else if (e.key === 'Escape') onHuy(); };
  const dp = r.dieu_phoi;
  const hanQua = !r.done && r.han_finish ? (r.han_finish < homNay ? 'font-semibold text-danger' : r.han_finish === homNay ? 'font-semibold text-orange-600' : '') : '';
  const hanXlQua = !r.done && dp?.han_xu_ly && dp.han_xu_ly < homNay;
  const td = 'border-b border-l border-line/60 px-2 py-1.5 align-top';
  const oDp = 'h-8 w-full rounded-input border border-line bg-surface px-2 text-xs outline-none focus:border-primary';
  const oSua = coQuyen ? 'cursor-text' : '';
  const bamSua = coQuyen ? onSua : undefined;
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
        <td className={`${td} whitespace-nowrap text-center font-semibold`}>{r.to_ten}</td>
        <td className={`${td} whitespace-nowrap`}>{r.khu || '—'}</td>
        <td className={`${td} whitespace-nowrap`}>{r.ma_chuyen || '—'}</td>
        <td className={`${td} whitespace-nowrap tabular-nums ${hanQua}`}>{ngayDMY(r.han_finish) || '—'}</td>
        <td className={`${td} text-right tabular-nums`}>{soO(r.sldh)}</td>
        <td className={`${td} text-right tabular-nums`}>{soO(r.sl_ton_chua_finish)}</td>
        <td className={`${td} text-right tabular-nums`}>{soO(r.sl_ton_chua_giao)}</td>
        <td className={`${td} text-right tabular-nums font-semibold text-primary`}>{soO(r.sl_giao)}</td>
        {sua && f ? (
          <>
            <td className={`${td} min-w-[16rem]`}>
              <input autoFocus value={f.nguyenNhan} onChange={(e) => setF({ ...f, nguyenNhan: e.target.value })} onKeyDown={phim}
                maxLength={1000} placeholder={r.ghi_chu_done || 'Nguyên nhân / điểm vướng'} className={oDp} />
            </td>
            <td className={`${td} min-w-[8rem]`}>
              <input value={f.owner} onChange={(e) => setF({ ...f, owner: e.target.value })} onKeyDown={phim} maxLength={200}
                placeholder="Owner" className={oDp} />
            </td>
            <td className={`${td} min-w-[9rem]`}>
              <NgayInput value={f.hanXuLy} onChange={(v) => setF({ ...f, hanXuLy: v || '' })} className="!h-8 !text-xs" />
            </td>
            <td className={`${td} min-w-[14rem]`}>
              <input value={f.ghiChu} onChange={(e) => setF({ ...f, ghiChu: e.target.value })} onKeyDown={phim} maxLength={1000}
                placeholder="Bằng chứng / ghi chú" className={oDp} />
            </td>
          </>
        ) : (
          <>
            <td className={`${td} min-w-[16rem] ${oSua}`} onClick={bamSua} title={coQuyen ? 'Bấm để nhập' : undefined}>
              {dp?.nguyen_nhan
                ? <div className="whitespace-normal break-words">{dp.nguyen_nhan}</div>
                : <div className="whitespace-normal break-words text-[11px] italic text-ink-soft">{r.ghi_chu_done || '—'}</div>}
            </td>
            <td className={`${td} whitespace-nowrap ${oSua}`} onClick={bamSua}>{dp?.owner || '—'}</td>
            <td className={`${td} whitespace-nowrap tabular-nums ${oSua} ${hanXlQua ? 'font-semibold text-danger' : ''}`} onClick={bamSua}>
              {ngayDMY(dp?.han_xu_ly) || '—'}
            </td>
            <td className={`${td} min-w-[12rem] ${oSua}`} onClick={bamSua}>
              <div className="whitespace-normal break-words">{dp?.ghi_chu || '—'}</div>
            </td>
          </>
        )}
        <td className={`${td} whitespace-nowrap`}><CanhBao cb={canhBaoHan(r.han_finish, homNay, r.done)} /></td>
        <td className={`${td} whitespace-nowrap`}>{ttDoneBadge(r)}</td>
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
          <td colSpan={SO_COT} className="border-b border-line bg-surface-muted/40 p-0">
            <div className="sticky left-0 max-w-[calc(100vw-4rem)] overflow-x-auto"><DotVaiPhanIn phanInId={r.phan_in_id} /></div>
          </td>
        </tr>
      )}
    </>
  );
}

const SU_KIEN = ['quality:updated', 'delivery:updated', 'production:updated'];

export default function BaoCaoTongDonePage() {
  const { toast, show } = useToast();
  const { can } = usePermissions();
  const coQuyenDieuPhoi = can('DONE_DIEU_PHOI');
  const homNay = ngayLocalISO(new Date());
  const [khoang, setKhoang] = useState(() => NHANH[0].tinh(homNay));
  const [cheDo, setCheDo] = useState('cong_don');
  const [data, setData] = useState(null);
  const [dangTai, setDangTai] = useState(false);
  const [tienDo, setTienDo] = useState(null); // { xong, tong } lượt đã tải — null = không tải dở
  const [loi, setLoi] = useState('');
  const [dangXuat, setDangXuat] = useState(false);
  const [chieu, setChieu] = useState('TO');
  const [toKh, setToKh] = useState(TAT_CA);
  const [chieuTon, setChieuTon] = useState('TO');
  const [search, setSearch] = useState('');
  const [toCt, setToCt] = useState(TAT_CA);
  const [trangThai, setTrangThai] = useState('CHUA');
  const [chiQuaHan, setChiQuaHan] = useState(false);
  const [cap, setCap] = useState('PHAN');
  const [oChon, setOChon] = useState(null);
  const [trang, setTrang] = useState(1);
  const [dongSua, setDongSua] = useState(null);
  const [dongMo, setDongMo] = useState(null);
  const [dongLichSu, setDongLichSu] = useState(null);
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
      const gop = await taiTheoLo((lo) => getBaoCaoTongDone(tu, den, lo), {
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

  const items = useMemo(() => (data?.items || []).filter((r) => r[cheDo]).map((r) => {
    const toDs = r.to_ds?.length ? r.to_ds : ['C0'];
    return { ...r, to_ds: toDs, to_ten: tenToDs({ to_ds: toDs }), khu: nhanKhuFinish(r.ma_chuyen, r.ma_loai_chuyen) };
  }), [data, cheDo]);
  const dsTo = useMemo(() => [...new Set(items.flatMap((r) => r.to_ds))].sort(soTo), [items]);
  const chonTo = useMemo(() => [{ v: TAT_CA, label: 'Tất cả' }, ...dsTo.map((t) => ({ v: t, label: tenTo(t) }))], [dsTo]);

  const theoTo = useMemo(() => gomDone(items, (r) => r.to_ds, homNay, { ten: tenTo, sap: soTo }), [items, homNay]);
  const toKhHopLe = toKh === TAT_CA || dsTo.includes(toKh) ? toKh : TAT_CA;
  const theoKh = useMemo(() => gomDone(items.filter((r) => toKhHopLe === TAT_CA || coTo(r, toKhHopLe)),
    (r) => r.ten_khach_hang || '—', homNay), [items, toKhHopLe, homNay]);
  const ton = useMemo(() => (chieuTon === 'KH'
    ? gomTonDone(items, (r) => r.ten_khach_hang || '—')
    : gomTonDone(items, (r) => r.to_ds, { ten: tenTo, sap: soTo })), [items, chieuTon]);

  const bamSo = (o) => {
    const nhan = [o.to ? `Tổ ${tenTo(o.to)}` : '', o.kh ? `KH ${o.kh}` : '', tenLoaiDone(o.loai) || 'TỔNG'].filter(Boolean).join(' · ');
    const rows = items.filter((r) => (!o.to || coTo(r, o.to)) && (!o.kh || (r.ten_khach_hang || '—') === o.kh)
      && khopLoaiDone(r, o.loai, homNay)).sort(sapChiTiet);
    setOChon({
      tieuDe: `Chi tiết DONE delivery — ${nhan}`, rows,
      moTa: `${CHE_DO.find((c) => c.v === cheDo)?.label} ${tu === den ? ngayDMY(tu) : `${ngayDMY(tu)} → ${ngayDMY(den)}`}`,
    });
  };
  const cotModal = useMemo(() => cotModalDone(homNay), [homNay]);

  const toCtHopLe = toCt === TAT_CA || dsTo.includes(toCt) ? toCt : TAT_CA;
  const chiTiet = useMemo(() => items
    .filter((r) => (trangThai === TAT_CA ? true : trangThai === 'DA' ? r.done : !r.done))
    .filter((r) => toCtHopLe === TAT_CA || coTo(r, toCtHopLe))
    .filter((r) => !chiQuaHan || (!r.done && !!r.han_finish && r.han_finish <= homNay))
    .filter((r) => khopNhieu(timPhanDone(r), search))
    .sort(sapChiTiet),
  [items, trangThai, toCtHopLe, chiQuaHan, search, homNay]);
  const locCap = useCallback((c) => locNhomCap(items.filter((r) => toCtHopLe === TAT_CA || coTo(r, toCtHopLe)), c,
    { ...GOM_CAP_DONE, trangThai, chiQuaHan, search, homNay, timPhan: timPhanDone }),
  [items, toCtHopLe, trangThai, chiQuaHan, search, homNay]);
  const nhomCap = useMemo(() => (cap === 'PHAN' ? [] : locCap(cap)), [cap, locCap]);
  const soTrang = Math.max(1, Math.ceil(chiTiet.length / MOI_TRANG));
  const trangHopLe = Math.min(trang, soTrang);
  const dongTrang = chiTiet.slice((trangHopLe - 1) * MOI_TRANG, trangHopLe * MOI_TRANG);
  useEffect(() => { setTrang(1); }, [toCt, trangThai, chiQuaHan, search, tu, den, cheDo]);

  const luuDieuPhoi = async (r, f) => {
    try {
      await luuDieuPhoiDone(r.phan_in_id, f);
      show(`Đã lưu điều phối ${r.ma_phan}`);
      setDongSua(null);
      setData((d) => (d ? {
        ...d,
        items: d.items.map((x) => (x.phan_in_id === r.phan_in_id ? {
          ...x,
          dieu_phoi: {
            nguyen_nhan: f.nguyenNhan.trim(), owner: f.owner.trim(), han_xu_ly: f.hanXuLy || null, ghi_chu: f.ghiChu.trim(),
            tg: new Date().toISOString(),
          },
        } : x)),
      } : d));
    } catch (e) {
      show(e.message || 'Lưu điều phối thất bại', 'error');
    }
  };

  const doExcel = async () => {
    if (!data) return;
    setDangXuat(true);
    try {
      await exportBaoCaoTongDone({
        tu, den, homNay, cheDo, theoTo, theoKh, tenToKh: toKhHopLe === TAT_CA ? 'TẤT CẢ TỔ' : `TỔ ${tenTo(toKhHopLe)}`,
        ton, nhanTon: chieuTon === 'KH' ? 'Khách hàng' : 'Tổ', chiTiet, theoMa: locCap('MA'), theoDon: locCap('DON'),
        moTaLoc: [TRANG_THAI.find((x) => x.v === trangThai)?.label, toCtHopLe !== TAT_CA ? `tổ ${tenTo(toCtHopLe)}` : '',
          chiQuaHan ? 'chỉ quá hạn / đến hạn' : '', search && `tìm: ${search}`].filter(Boolean).join(' · '),
      });
    } catch (e) {
      show(e.message || 'Xuất Excel thất bại', 'error');
    } finally {
      setDangXuat(false);
    }
  };

  const t = theoTo.tong;
  const tonTong = ton.tong;
  const th = 'border-b border-l border-line px-2 py-1.5 text-left text-xs font-semibold text-ink whitespace-nowrap align-bottom';

  return (
    <div>
      <Toolbar title="Bảng theo dõi DONE delivery tổng" search={search} onSearch={setSearch}
        searchPlaceholder="Tìm (bảng chi tiết): khách, PO, mã hàng, code phần, màu, owner...">
        <ChonNut ds={CHE_DO} value={cheDo} onChange={setCheDo} />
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
                  <b className="font-semibold text-ink">Theo ngày chọn:</b> phần in có hạn DONE delivery (ngày khách yêu cầu giao) trong{' '}
                  {tu === den ? ngayDMY(tu) : `${ngayDMY(tu)} → ${ngayDMY(den)}`} — đã / chưa DONE theo tình trạng hiện tại
                </>
              ) : (
                <>
                  <b className="font-semibold text-ink">Cộng dồn:</b> tồn chưa DONE có hạn (ngày khách yêu cầu giao) đến {ngayDMY(den)} — gồm tồn
                  chuyển tiếp — cộng phần in đã DONE trong {tu === den ? ngayDMY(tu) : `${ngayDMY(tu)} → ${ngayDMY(den)}`}
                </>
              )}
              {' '}· DONE = đã finish + mọi SL đạt đã lên phiếu giao + khách ký nhận + đủ SLĐH (hoặc TP Bán hàng xác nhận giao thiếu) · tổ như
              Báo cáo tổng finish · bấm 1 số để xem chi tiết · ký nhận / xác nhận làm ở Giao hàng › Chưa DONE.
            </div>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <OSo icon="package" nhan="Tổng phần in" giaTri={fmtNum(t.tong.phan)} tone="primary"
                phu={`${fmtNum(t.tong.po)} PO · ${fmtNum(t.tong.ma)} mã hàng · SL ${fmtNum(t.tong.sl)}`} onClick={() => bamSo({ loai: 'tong' })} />
              <OSo icon="badge-check" nhan="Đã DONE delivery" giaTri={`${fmtNum(t.da.phan)} · ${ptO(t.pct.phan)}`} tone="success"
                phu={`${fmtNum(t.da.po)} PO · SL ${fmtNum(t.da.sl)} (${ptO(t.pct.sl)})`} onClick={() => bamSo({ loai: 'da' })} />
              <OSo icon="alert-triangle" nhan="Quá hạn" giaTri={fmtNum(t.qua_han.phan)} tone="danger"
                phu={`SL ${fmtNum(t.qua_han.sl)} · đến hạn hôm nay ${fmtNum(t.den_han.phan)}`} onClick={() => bamSo({ loai: 'qua_han' })} />
              <OSo icon="clock" nhan="Chờ ký nhận / xác nhận" giaTri={fmtNum(tonTong.cho_ky.phan)} tone="warning"
                phu={`Chưa finish ${fmtNum(tonTong.chua_finish.phan)} · chưa giao khách ${fmtNum(tonTong.chua_giao.phan)}`}
                onClick={() => bamSo({ loai: 'cho_ky' })} />
            </div>

            <KhoiTheoDoi icon="badge-check" tieuDe="Bảng theo dõi DONE delivery tổng" nhom={NHOM_DONE}
              chieu={chieu} onChieu={setChieu} toKh={toKhHopLe} onToKh={setToKh} chonTo={chonTo}
              theoTo={theoTo} theoKh={theoKh} onSo={bamSo} />

            <Khung icon="activity" tieuDe="Phần tồn chưa DONE delivery"
              phai={<ChonBang ds={CHIEU} value={chieuTon} onChange={setChieuTon} />}>
              <BangTram nhan={chieuTon === 'KH' ? 'Khách hàng' : 'Tổ'} bang={ton} tram={TRAM_DONE} giaiThich={GIAI_THICH_TRAM_DONE}
                rong="Không có phần in nào chưa DONE"
                onSo={(k, loai) => bamSo(chieuTon === 'KH' ? { kh: k, loai } : { to: k, loai })} />
            </Khung>

            <Khung icon="list" tieuDe={cap === 'PHAN' ? `Chi tiết DONE delivery — danh sách điều phối (${fmtNum(chiTiet.length)})`
              : `Chi tiết DONE delivery theo ${cap === 'MA' ? 'mã hàng' : 'đơn'} (${fmtNum(nhomCap.length)} ${cap === 'MA' ? 'mã' : 'đơn'})`}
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
                <BangTheoCap nhom={nhomCap} cap={cap} homNay={homNay} nhan="DONE" nhanSl="SL đã giao" nhanHan="Hạn Done Delivery"
                  ttPhan={ttDoneBadge} vuongPhan={vuongDone} ngayPhan={(r) => (r.done ? r.ngay_done : null)}
                  rong={search || chiQuaHan || toCtHopLe !== TAT_CA ? 'Không có dòng nào khớp bộ lọc'
                    : trangThai === 'CHUA' ? `Không còn ${cap === 'MA' ? 'mã hàng' : 'đơn'} nào chưa DONE` : 'Không có dữ liệu'} />
              ) : (
              <>
              <div className="max-h-[70vh] overflow-auto">
                <table className="w-full min-w-max border-separate border-spacing-0 text-xs">
                  <thead className="sticky top-0 z-10 bg-surface-muted">
                    <tr>
                      {COT_DAU.map((h) => (
                        <th key={h} className={`${th} ${GIAI_THICH[h] ? 'cursor-help' : ''}`} title={GIAI_THICH[h]}>{h}</th>
                      ))}
                      <th className={`${th} text-right`}>SLĐH</th>
                      <th className={`${th} cursor-help text-right`} title={GIAI_THICH['SL tồn chưa Finish']}>SL tồn chưa Finish</th>
                      <th className={`${th} cursor-help text-right`} title={GIAI_THICH['SL tồn chưa giao khách']}>SL tồn chưa giao khách</th>
                      <th className={`${th} text-right`}>SL đã giao</th>
                      <th className={th} title="Chữ nghiêng xám = điều kiện DONE còn thiếu (tự động)">Nguyên nhân / điểm vướng</th>
                      <th className={th}>Owner</th>
                      <th className={th}>Hạn xử lý</th>
                      <th className={th}>Bằng chứng / ghi chú</th>
                      <th className={th}>Cảnh báo hạn</th>
                      <th className={th}>Trạng thái DONE</th>
                      <th className={th} />
                    </tr>
                  </thead>
                  <tbody>
                    {dongTrang.length === 0 ? (
                      <tr><td colSpan={SO_COT} className="px-4 py-8 text-center text-sm text-ink-soft">
                        {search || chiQuaHan || toCtHopLe !== TAT_CA ? 'Không có dòng nào khớp bộ lọc'
                          : trangThai === 'CHUA' ? 'Không còn phần in nào chưa DONE' : 'Không có phần in nào'}
                      </td></tr>
                    ) : dongTrang.map((r, i) => (
                      <Fragment key={r.phan_in_id}>
                        <DongDone r={r} stt={(trangHopLe - 1) * MOI_TRANG + i + 1} homNay={homNay}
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
      <LichSuDieuPhoiModal dong={dongLichSu} onClose={() => setDongLichSu(null)} tai={lichSuDieuPhoiDone} />
      <ChiTietOModal o={oChon} onClose={() => setOChon(null)} cot={cotModal} tenFile="chi-tiet-done-delivery" />
      <Toast toast={toast} />
    </div>
  );
}
