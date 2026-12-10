import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Toolbar from '../../../components/common/Toolbar';
import DateRangePicker from '../../../components/common/DateRangePicker';
import Button from '../../../components/common/Button';
import Icon from '../../../components/common/Icon';
import Spinner from '../../../components/common/Spinner';
import Toast from '../../../components/common/Toast';
import Modal from '../../../components/common/Modal';
import NgayInput from '../../../components/common/NgayInput';
import Pagination from '../../../components/common/Pagination';
import useToast from '../../../hooks/useToast';
import usePermissions from '../../../hooks/usePermissions';
import useSocketReload from '../../../hooks/useSocketReload';
import { ngayLocalISO, fmtNum, fmtDateTime } from '../../../utils/format';
import { khopNhieu } from '../../../utils/timKiem';
import { nhanKhuChuyen } from '../../../utils/khuChuyen';
import { getBaoCaoTongFinish, luuDieuPhoiFinish, lichSuDieuPhoiFinish } from '../../../services/finishService';
import {
  gomFinish, gomTonTram, TRAM, GIAI_THICH_TRAM, tenTo, soTo, ngayDMY, moTaPhanIn,
} from '../utils/baoCaoTongFinish';
import exportBaoCaoTongFinish from '../utils/exportBaoCaoTongFinish';

// ─────────────────────────────────────────────────────────────────────────────
// BÁO CÁO TỔNG FINISH (mig 140 — trang ĐẦU module Finish). Tập phần in = có đợt vải sống HẠN GIAO trong khoảng ngày (mặc định
//   đầu tháng → hôm nay). Luật finish / tổ / số tồn từng trạm ở BE `modules/finish/baoCaoTongFinish.js`; gom ở `utils/baoCaoTongFinish`.
//   4 khối: (1) Theo dõi finish theo TỔ · (2) theo KHÁCH HÀNG (chọn tổ) · (3) Phần tồn chưa finish ở các trạm (theo tổ / khách
//   hàng) · (4) Chi tiết chưa finish — danh sách điều phối, nhập Nguyên nhân · Owner · Hạn xử lý ngay trên bảng (`FINISH_DIEU_PHOI`).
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

const soO = (v) => (Number(v) ? fmtNum(v) : '-');
const ptO = (v) => (v == null ? '-' : `${v.toFixed(1)}%`);

const TH = 'border-b border-l border-line px-2 py-1.5 text-center font-semibold text-ink whitespace-nowrap';
const TD = 'border-b border-l border-line/60 px-2 py-1.5 text-right tabular-nums whitespace-nowrap';

function OSo({ icon, nhan, giaTri, phu, tone = 'default' }) {
  const mau = {
    default: 'text-ink', primary: 'text-primary', success: 'text-emerald-600 dark:text-emerald-400',
    warning: 'text-amber-600 dark:text-amber-400', danger: 'text-rose-600 dark:text-rose-400',
  }[tone];
  return (
    <div className="rounded-card border border-line bg-surface px-4 py-3">
      <div className="flex items-center gap-1.5 text-xs font-medium text-ink-soft"><Icon name={icon} size={14} />{nhan}</div>
      <div className={`mt-1 text-xl font-bold tabular-nums ${mau}`}>{giaTri}</div>
      {phu ? <div className="mt-0.5 text-xs text-ink-soft">{phu}</div> : null}
    </div>
  );
}

function Khung({ icon, tieuDe, phai, children }) {
  return (
    <div className="overflow-hidden rounded-card border border-line bg-surface">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
        <Icon name={icon} size={16} className="text-primary" />
        <h3 className="text-sm font-semibold text-ink">{tieuDe}</h3>
        <div className="ml-auto flex flex-wrap items-center gap-2">{phai}</div>
      </div>
      {children}
    </div>
  );
}

function ChonNut({ ds, value, onChange }) {
  return (
    <div className="flex h-8 max-w-full items-center gap-1 overflow-x-auto rounded-control border border-line bg-surface-muted p-0.5">
      {ds.map((c) => (
        <button key={c.v} type="button" onClick={() => onChange(c.v)}
          className={`h-7 whitespace-nowrap rounded-[10px] px-3 text-xs font-medium transition-colors ${
            value === c.v ? 'bg-surface text-primary shadow-sm ring-1 ring-line' : 'text-ink-soft hover:text-ink'}`}>
          {c.label}
        </button>
      ))}
    </div>
  );
}

// ─── Khối 1 + 2: bảng theo dõi finish ───────────────────────────────────────────
const NHOM = [
  { k: 'tong', ten: 'TỔNG', nen: '' },
  { k: 'da', ten: 'ĐÃ FINISH', nen: 'bg-emerald-50/60 dark:bg-emerald-950/20' },
  { k: 'chua', ten: 'CHƯA FINISH', nen: 'bg-amber-50/60 dark:bg-amber-950/20' },
  { k: 'pct', ten: '% FINISH', nen: 'bg-primary-wash/40' },
  { k: 'qua_han', ten: 'QUÁ HẠN', nen: 'bg-rose-50/60 dark:bg-rose-950/20' },
  { k: 'den_han', ten: 'ĐẾN HẠN HÔM NAY', nen: 'bg-orange-50/60 dark:bg-orange-950/20' },
];
const CON = {
  tong: ['Số PO', 'Số mã hàng', 'Số phần', 'SL'], da: ['Số PO', 'Số mã hàng', 'Số phần', 'SL'],
  chua: ['Số PO', 'Số mã hàng', 'Số phần', 'SL'], pct: ['% PO', '% mã hàng', '% số phần', '% SL'],
  qua_han: ['PO', 'Mã hàng', 'Phần', 'SL'], den_han: ['PO', 'Mã hàng', 'Phần', 'SL'],
};
const O4 = ['po', 'ma', 'phan', 'sl'];

function OFinish({ x }) {
  return NHOM.map((g) => O4.map((o) => {
    const v = x[g.k][o];
    const do_ = (g.k === 'qua_han' && v) ? 'font-semibold text-danger' : (g.k === 'den_han' && v) ? 'font-semibold text-orange-600' : '';
    return <td key={`${g.k}${o}`} className={`${TD} ${g.nen} ${do_}`}>{g.k === 'pct' ? ptO(v) : soO(v)}</td>;
  }));
}

function BangFinish({ nhan, bang, onChon, chon }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-max border-separate border-spacing-0 text-xs">
        <thead className="bg-surface-muted">
          <tr>
            <th rowSpan={2} className="sticky left-0 z-10 min-w-[140px] border-b border-line bg-surface-muted px-3 py-1.5 text-left font-semibold text-ink">{nhan}</th>
            {NHOM.map((g) => <th key={g.k} colSpan={4} className={`${TH} ${g.nen}`}>{g.ten}</th>)}
          </tr>
          <tr>
            {NHOM.map((g) => CON[g.k].map((c) => <th key={`${g.k}${c}`} className={`${TH} ${g.nen} font-medium text-ink-soft`}>{c}</th>))}
          </tr>
        </thead>
        <tbody>
          {bang.rows.length === 0 && (
            <tr><td colSpan={25} className="px-4 py-8 text-center text-sm text-ink-soft">Không có phần in nào có hạn giao trong khoảng ngày này</td></tr>
          )}
          {bang.rows.map((x) => (
            <tr key={x.key} onClick={onChon ? () => onChon(x.key) : undefined}
              className={`${onChon ? 'cursor-pointer' : ''} ${chon === x.key ? 'bg-primary-wash' : 'hover:bg-surface-muted/60'}`}>
              <td className="sticky left-0 z-10 max-w-[220px] truncate border-b border-line/60 bg-surface px-3 py-1.5 font-medium text-ink" title={x.ten}>{x.ten}</td>
              <OFinish x={x} />
            </tr>
          ))}
        </tbody>
        {bang.rows.length > 0 && (
          <tfoot className="bg-surface-muted font-bold text-ink">
            <tr>
              <td className="sticky left-0 z-10 border-t-2 border-line bg-surface-muted px-3 py-2">Tổng</td>
              <OFinish x={bang.tong} />
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}

// ─── Khối 3: tồn ở các trạm ───────────────────────────────────────────────────
function OTram({ x }) {
  return TRAM.map((t, i) => [
    <td key={`${t.k}p`} className={`${TD} ${i % 2 ? 'bg-surface-muted/40' : ''} ${i === 0 ? 'font-semibold' : ''}`}>{soO(x[t.k].phan)}</td>,
    <td key={`${t.k}s`} className={`${TD} ${i % 2 ? 'bg-surface-muted/40' : ''}`}>{soO(x[t.k].sl)}</td>,
  ]);
}

function BangTram({ nhan, bang }) {
  return (
    <div className="max-h-[60vh] overflow-auto">
      <table className="w-full min-w-max border-separate border-spacing-0 text-xs">
        <thead className="sticky top-0 z-20 bg-surface-muted">
          <tr>
            <th rowSpan={2} className="sticky left-0 z-10 min-w-[140px] border-b border-line bg-surface-muted px-3 py-1.5 text-left font-semibold text-ink">{nhan}</th>
            {TRAM.map((t, i) => (
              <th key={t.k} colSpan={2} title={GIAI_THICH_TRAM[t.k]}
                className={`${TH} cursor-help ${i % 2 ? 'bg-surface-muted/40' : ''}`}>{t.ten}</th>
            ))}
          </tr>
          <tr>
            {TRAM.map((t, i) => [
              <th key={`${t.k}p`} className={`${TH} font-medium text-ink-soft ${i % 2 ? 'bg-surface-muted/40' : ''}`}>Số phần</th>,
              <th key={`${t.k}s`} className={`${TH} font-medium text-ink-soft ${i % 2 ? 'bg-surface-muted/40' : ''}`}>{t.nhanSl}</th>,
            ])}
          </tr>
        </thead>
        <tbody>
          {bang.rows.length === 0 && (
            <tr><td colSpan={1 + TRAM.length * 2} className="px-4 py-8 text-center text-sm text-ink-soft">Không có phần in nào chưa finish</td></tr>
          )}
          {bang.rows.map((x) => (
            <tr key={x.key} className="hover:bg-surface-muted/60">
              <td className="sticky left-0 z-10 max-w-[220px] truncate border-b border-line/60 bg-surface px-3 py-1.5 font-medium text-ink" title={x.ten}>{x.ten}</td>
              <OTram x={x} />
            </tr>
          ))}
        </tbody>
        {bang.rows.length > 0 && (
          <tfoot className="bg-surface-muted font-bold text-ink">
            <tr>
              <td className="sticky left-0 z-10 border-t-2 border-line bg-surface-muted px-3 py-2">Tổng</td>
              <OTram x={bang.tong} />
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}

// ─── Khối 4: chi tiết chưa finish + điều phối ──────────────────────────────────
const COT_SO_CT = [
  ['sl_ready', 'Chưa Ready'], ['sl_r1', 'Chưa Release 1'], ['sl_test', 'Chưa Test Run'], ['sl_r2', 'Chưa Release 2'],
  ['sldh', 'SLĐH'], ['slnv', 'SL nhận vải'], ['ton_in', 'SL tồn in'], ['ton_kiem', 'SL tồn kiểm'], ['sl_sua', 'SL tồn sửa'],
  ['sl_oqc', 'SL tồn OQC'], ['sl_vao_kho', 'SL chờ vào kho'], ['sl_thieu_sldh', 'SL thiếu SLĐH'],
];

function DongChiTiet({ r, stt, homNay, sua, onSua, onLuu, onHuy, onLichSu, coQuyen }) {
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
  const quaHan = r.han_finish && r.han_finish < homNay;
  const denHan = r.han_finish && r.han_finish === homNay;
  const dp = r.dieu_phoi;
  const hanXlQua = dp?.han_xu_ly && dp.han_xu_ly < homNay;
  const td = 'border-b border-l border-line/60 px-2 py-1.5 align-top';
  const oDp = 'h-8 w-full rounded-input border border-line bg-surface px-2 text-xs outline-none focus:border-primary';
  return (
    <tr className={sua ? 'bg-primary-wash/50' : 'hover:bg-surface-muted/50'}>
      <td className={`${td} text-center text-ink-soft`}>{stt}</td>
      <td className={`${td} max-w-[8rem] break-words`}>{r.ten_khach_hang || '—'}</td>
      <td className={`${td} whitespace-nowrap`}>{r.ma_don_hang || '—'}</td>
      <td className={`${td} max-w-[10rem] break-words`}>{r.ma_hang || '—'}</td>
      <td className={`${td} min-w-[14rem]`}>
        <div className="font-medium text-ink">{r.ma_phan}</div>
        <div className="text-[11px] leading-tight text-ink-soft">{moTaPhanIn(r) || '—'}</div>
      </td>
      <td className={`${td} whitespace-nowrap text-center font-semibold`}>{r.to_ten}</td>
      <td className={`${td} whitespace-nowrap`}>
        <div>{r.khu || '—'}</div>
        {r.ma_chuyen ? <div className="text-[11px] text-ink-soft">{r.ma_chuyen}</div> : null}
      </td>
      <td className={`${td} whitespace-nowrap tabular-nums ${quaHan ? 'font-semibold text-danger' : denHan ? 'font-semibold text-orange-600' : ''}`}
        title={quaHan ? 'Quá hạn' : denHan ? 'Đến hạn hôm nay' : undefined}>{ngayDMY(r.han_finish) || '—'}</td>
      <td className={`${td} whitespace-nowrap tabular-nums`}>{ngayDMY(r.ngay_kiem_cuoi) || '—'}</td>
      <td className={`${td} whitespace-nowrap tabular-nums`}>{ngayDMY(r.han_hoan_tat) || '—'}</td>
      {COT_SO_CT.map(([k]) => (
        <td key={k} className={`${td} text-right tabular-nums ${k === 'sl_thieu_sldh' && r[k] ? 'font-semibold text-danger' : ''}`}>{soO(r[k])}</td>
      ))}
      <td className={`${td} whitespace-nowrap`}>
        {r.cho_duyet_thieu
          ? <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-300">Chờ duyệt</span>
          : <span className="text-ink-soft">—</span>}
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
          <td className={`${td} whitespace-nowrap`}>
            <div className="flex items-center gap-1">
              <Button variant="primary" className="!px-2 !py-1 !text-xs" loading={dangLuu} onClick={luu}>Lưu</Button>
              <button type="button" onClick={onHuy} className="px-1 text-xs text-ink-soft hover:text-danger">Hủy</button>
            </div>
          </td>
        </>
      ) : (
        <>
          <td className={`${td} min-w-[16rem] ${coQuyen ? 'cursor-text' : ''}`} onClick={coQuyen ? onSua : undefined}
            title={coQuyen ? 'Bấm để nhập' : undefined}>
            {dp?.nguyen_nhan
              ? <div className="whitespace-normal break-words">{dp.nguyen_nhan}</div>
              : <div className="whitespace-normal break-words text-[11px] italic text-ink-soft">{r.ghi_chu_thieu || '—'}</div>}
          </td>
          <td className={`${td} whitespace-nowrap ${coQuyen ? 'cursor-text' : ''}`} onClick={coQuyen ? onSua : undefined}>{dp?.owner || '—'}</td>
          <td className={`${td} whitespace-nowrap tabular-nums ${coQuyen ? 'cursor-text' : ''} ${hanXlQua ? 'font-semibold text-danger' : ''}`}
            onClick={coQuyen ? onSua : undefined}>{ngayDMY(dp?.han_xu_ly) || '—'}</td>
          <td className={`${td} whitespace-nowrap`}>
            <div className="flex items-center gap-2">
              {coQuyen && <button type="button" onClick={onSua} className="text-ink-soft hover:text-primary" title="Nhập điều phối"><Icon name="pencil" size={14} /></button>}
              {dp && <button type="button" onClick={onLichSu} className="text-ink-soft hover:text-primary"
                title={`Lịch sử — lần cuối ${dp.nguoi || ''} ${dp.tg ? fmtDateTime(dp.tg) : ''}`}><Icon name="history" size={14} /></button>}
            </div>
          </td>
        </>
      )}
    </tr>
  );
}

function LichSuModal({ dong, onClose }) {
  const [ds, setDs] = useState(null);
  useEffect(() => {
    if (!dong) return;
    setDs(null);
    lichSuDieuPhoiFinish(dong.phan_in_id).then((r) => setDs(r.data || [])).catch(() => setDs([]));
  }, [dong]);
  return (
    <Modal open={!!dong} onClose={onClose} size="lg" title={dong ? `Lịch sử điều phối — ${dong.ma_phan}` : ''}>
      {!ds ? <div className="flex justify-center py-8"><Spinner /></div> : ds.length === 0 ? (
        <div className="py-6 text-center text-sm text-ink-soft">Chưa có lần nhập nào</div>
      ) : (
        <table className="w-full text-sm">
          <thead><tr className="border-b border-line text-left text-xs text-ink-soft">
            <th className="px-2 py-1.5">Lúc</th><th className="px-2 py-1.5">Người</th><th className="px-2 py-1.5">Nguyên nhân / điểm vướng</th>
            <th className="px-2 py-1.5">Owner</th><th className="px-2 py-1.5">Hạn xử lý</th>
          </tr></thead>
          <tbody>
            {ds.map((x, i) => (
              <tr key={`${x.tg}${i}`} className="border-b border-line/60 align-top">
                <td className="whitespace-nowrap px-2 py-1.5 tabular-nums">{fmtDateTime(x.tg)}</td>
                <td className="px-2 py-1.5">{x.nguoi || '—'}</td>
                <td className="px-2 py-1.5">{x.nguyen_nhan || '—'}</td>
                <td className="px-2 py-1.5">{x.owner || '—'}</td>
                <td className="whitespace-nowrap px-2 py-1.5">{ngayDMY(x.han_xu_ly) || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Modal>
  );
}

const TAT_CA = '__ALL__';

export default function BaoCaoTongFinishPage() {
  const { toast, show } = useToast();
  const { can } = usePermissions();
  const coQuyenDieuPhoi = can('FINISH_DIEU_PHOI');
  const homNay = ngayLocalISO(new Date());
  const [khoang, setKhoang] = useState(() => NHANH[0].tinh(homNay));
  const [data, setData] = useState(null);
  const [dangTai, setDangTai] = useState(false);
  const [loi, setLoi] = useState('');
  const [dangXuat, setDangXuat] = useState(false);
  const [toKh, setToKh] = useState(TAT_CA);      // khối 2: tổ đang xem
  const [chieuTram, setChieuTram] = useState('TO'); // khối 3: TO | KH
  const [search, setSearch] = useState('');
  const [toCt, setToCt] = useState(TAT_CA);      // khối 4: lọc tổ
  const [chiQuaHan, setChiQuaHan] = useState(false);
  const [trang, setTrang] = useState(1);
  const [dongSua, setDongSua] = useState(null);
  const [dongLichSu, setDongLichSu] = useState(null);
  const yeuCau = useRef(0);

  const tu = khoang.from || khoang.to || homNay;
  const den = khoang.to || khoang.from || homNay;

  const tai = useCallback(async (ngam = false) => {
    const lan = ++yeuCau.current;
    if (!ngam) setLoi('');
    setDangTai(true);
    try {
      const res = await getBaoCaoTongFinish(tu, den);
      if (lan === yeuCau.current) setData(res.data);
    } catch (e) {
      if (lan === yeuCau.current && !ngam) setLoi(e.message || 'Không tải được báo cáo');
    } finally {
      if (lan === yeuCau.current) setDangTai(false);
    }
  }, [tu, den]);
  useEffect(() => { tai(); }, [tai]);
  useSocketReload(['quality:updated', 'delivery:updated', 'production:updated', 'finish:dieu-phoi'], () => tai(true), 2000);

  const nhanhDangChon = (NHANH.find((n) => { const x = n.tinh(homNay); return x.from === tu && x.to === den; }) || {}).v;
  const cuKhoang = !!data && (data.tu_ngay !== tu || data.den_ngay !== den);

  // Làm giàu dòng: tên tổ · khu · tồn kiểm.
  const items = useMemo(() => (data?.items || []).map((r) => ({
    ...r, to_ten: tenTo(r.to), khu: nhanKhuChuyen(r.ma_chuyen, r.ma_loai_chuyen), ton_kiem: r.sl_cho_kho + r.sl_cho_kiem,
  })), [data]);
  const dsTo = useMemo(() => [...new Set(items.map((r) => r.to))].sort(soTo), [items]);
  const chonTo = useMemo(() => [{ v: TAT_CA, label: 'Tất cả' }, ...dsTo.map((t) => ({ v: t, label: tenTo(t) }))], [dsTo]);

  const theoTo = useMemo(() => gomFinish(items, (r) => r.to, homNay, { ten: tenTo, sap: soTo }), [items, homNay]);
  const toKhHopLe = toKh === TAT_CA || dsTo.includes(toKh) ? toKh : TAT_CA;
  const theoKh = useMemo(() => gomFinish(items.filter((r) => toKhHopLe === TAT_CA || r.to === toKhHopLe),
    (r) => r.ten_khach_hang || '—', homNay), [items, toKhHopLe, homNay]);
  const tram = useMemo(() => (chieuTram === 'KH'
    ? gomTonTram(items, (r) => r.ten_khach_hang || '—')
    : gomTonTram(items, (r) => r.to, { ten: tenTo, sap: soTo })), [items, chieuTram]);

  const toCtHopLe = toCt === TAT_CA || dsTo.includes(toCt) ? toCt : TAT_CA;
  const chiTiet = useMemo(() => items
    .filter((r) => !r.finish)
    .filter((r) => toCtHopLe === TAT_CA || r.to === toCtHopLe)
    .filter((r) => !chiQuaHan || (r.han_finish && r.han_finish <= homNay))
    .filter((r) => khopNhieu([r.ten_khach_hang, r.ma_don_hang, r.ma_hang, r.ma_phan, r.mau_vai, r.kich_vai, r.kich_phim, r.mau_in,
      r.barcode, r.ma_chuyen, r.khu, r.dieu_phoi?.nguyen_nhan, r.dieu_phoi?.owner], search))
    .sort((a, b) => String(a.han_finish || '9').localeCompare(String(b.han_finish || '9'))
      || String(a.ten_khach_hang || '').localeCompare(String(b.ten_khach_hang || ''), 'vi')
      || String(a.ma_phan || '').localeCompare(String(b.ma_phan || ''), 'vi')),
  [items, toCtHopLe, chiQuaHan, search, homNay]);
  const soTrang = Math.max(1, Math.ceil(chiTiet.length / MOI_TRANG));
  const trangHopLe = Math.min(trang, soTrang);
  const dongTrang = chiTiet.slice((trangHopLe - 1) * MOI_TRANG, trangHopLe * MOI_TRANG);
  useEffect(() => { setTrang(1); }, [toCt, chiQuaHan, search, tu, den]);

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

  const doExcel = async () => {
    if (!data) return;
    setDangXuat(true);
    try {
      await exportBaoCaoTongFinish({
        tu, den, theoTo, theoKh, tenToKh: toKhHopLe === TAT_CA ? 'TẤT CẢ TỔ' : `TỔ ${tenTo(toKhHopLe)}`,
        tram, nhanTram: chieuTram === 'KH' ? 'Khách hàng' : 'Tổ', chiTiet,
        moTaLoc: [toCtHopLe !== TAT_CA ? `tổ ${tenTo(toCtHopLe)}` : '', chiQuaHan ? 'chỉ quá hạn / đến hạn' : '', search && `tìm: ${search}`]
          .filter(Boolean).join(' · '),
      });
    } catch (e) {
      show(e.message || 'Xuất Excel thất bại', 'error');
    } finally {
      setDangXuat(false);
    }
  };

  const t = theoTo.tong;
  const td = 'border-b border-l border-line px-2 py-1.5 text-left text-xs font-semibold text-ink whitespace-nowrap align-bottom';

  return (
    <div>
      <Toolbar title="Báo cáo tổng finish" search={search} onSearch={setSearch}
        searchPlaceholder="Tìm (bảng chi tiết): khách, PO, mã hàng, code phần, màu, owner...">
        <ChonNut ds={NHANH} value={nhanhDangChon} onChange={(v) => setKhoang(NHANH.find((n) => n.v === v).tinh(homNay))} />
        <div className="w-60"><DateRangePicker value={khoang} onChange={(v) => setKhoang(v?.from ? v : NHANH[0].tinh(homNay))} placeholder="Hạn giao" /></div>
        <Button chiXemOk variant="secondary" icon="download" onClick={doExcel} loading={dangXuat} disabled={!data || cuKhoang}>Excel</Button>
      </Toolbar>

      <div className="relative">
        {dangTai && data && (
          <div className="absolute inset-x-0 -top-2 z-20 h-0.5 overflow-hidden rounded-full bg-primary/10">
            <div className="h-full w-1/3 animate-pulse bg-primary" />
          </div>
        )}
        {!data && dangTai ? (
          <div className="flex justify-center py-20"><Spinner size={32} /></div>
        ) : loi && !data ? (
          <div className="rounded-card border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">{loi}</div>
        ) : data ? (
          <div className={`space-y-4 transition-opacity duration-200 ${cuKhoang ? 'opacity-50' : ''}`}>
            <div className="text-xs text-ink-soft">
              Phần in có đợt vải hạn giao {tu === den ? ngayDMY(tu) : `${ngayDMY(tu)} → ${ngayDMY(den)}`} · finish theo 7 điều kiện
              (giống Danh sách finish) · hạn finish = hạn giao sớm nhất các đợt · tổ = tổ in ở phiếu sản xuất gần nhất (chưa chạy = C0).
            </div>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <OSo icon="package" nhan="Tổng phần in" giaTri={fmtNum(t.tong.phan)} tone="primary"
                phu={`${fmtNum(t.tong.po)} PO · ${fmtNum(t.tong.ma)} mã hàng · SL ${fmtNum(t.tong.sl)}`} />
              <OSo icon="flag" nhan="Đã finish" giaTri={`${fmtNum(t.da.phan)} · ${ptO(t.pct.phan)}`} tone="success"
                phu={`${fmtNum(t.da.po)} PO · SL ${fmtNum(t.da.sl)} (${ptO(t.pct.sl)})`} />
              <OSo icon="alert-triangle" nhan="Quá hạn chưa finish" giaTri={fmtNum(t.qua_han.phan)} tone="danger"
                phu={`${fmtNum(t.qua_han.po)} PO · SL ${fmtNum(t.qua_han.sl)}`} />
              <OSo icon="clock" nhan="Đến hạn hôm nay" giaTri={fmtNum(t.den_han.phan)} tone="warning"
                phu={`${fmtNum(t.den_han.po)} PO · SL ${fmtNum(t.den_han.sl)}`} />
            </div>

            <Khung icon="flag" tieuDe="Bảng theo dõi finish tổng — theo tổ"
              phai={<span className="text-xs text-ink-soft">Bấm 1 tổ để xem theo khách hàng của tổ đó</span>}>
              <BangFinish nhan="Tổ" bang={theoTo} chon={toKhHopLe}
                onChon={(k) => setToKh((v) => (v === k ? TAT_CA : k))} />
            </Khung>

            <Khung icon="users" tieuDe="Bảng theo dõi finish — theo khách hàng"
              phai={<ChonNut ds={chonTo} value={toKhHopLe} onChange={setToKh} />}>
              <BangFinish nhan="Khách hàng" bang={theoKh} />
            </Khung>

            <Khung icon="activity" tieuDe="Phần tồn chưa finish ở các trạm"
              phai={<ChonNut ds={[{ v: 'TO', label: 'Theo tổ' }, { v: 'KH', label: 'Theo khách hàng' }]} value={chieuTram} onChange={setChieuTram} />}>
              <BangTram nhan={chieuTram === 'KH' ? 'Khách hàng' : 'Tổ'} bang={tram} />
            </Khung>

            <Khung icon="list" tieuDe={`Chi tiết chưa finish — danh sách điều phối (${fmtNum(chiTiet.length)})`}
              phai={(
                <>
                  <label className="flex cursor-pointer items-center gap-1.5 text-xs text-ink-soft">
                    <input type="checkbox" checked={chiQuaHan} onChange={(e) => setChiQuaHan(e.target.checked)} />
                    Chỉ quá hạn / đến hạn hôm nay
                  </label>
                  <ChonNut ds={chonTo} value={toCtHopLe} onChange={setToCt} />
                </>
              )}>
              <div className="max-h-[70vh] overflow-auto">
                <table className="w-full min-w-max border-separate border-spacing-0 text-xs">
                  <thead className="sticky top-0 z-10 bg-surface-muted">
                    <tr>
                      {['STT', 'Khách hàng', 'PO', 'Mã hàng', 'Phần in', 'Tổ', 'Khu', 'Hạn Finish', 'Ngày cuối kiểm xong', 'Hạn hoàn tất'].map((h) => (
                        <th key={h} className={td}
                          title={h === 'Hạn hoàn tất' ? 'Giờ kết thúc kế hoạch muộn nhất của các lệnh' : h === 'Ngày cuối kiểm xong' ? 'Lần KCS gần nhất' : undefined}>
                          {h}
                        </th>
                      ))}
                      {COT_SO_CT.map(([k, h]) => <th key={k} className={`${td} text-right`}>{h}</th>)}
                      <th className={td} title={GIAI_THICH_TRAM.duyet}>Duyệt thiếu SL ĐH</th>
                      <th className={td} title="Chữ nghiêng xám = điều kiện finish còn thiếu (tự động)">Nguyên nhân / điểm vướng</th>
                      <th className={td}>Owner</th>
                      <th className={td}>Hạn xử lý</th>
                      <th className={td} />
                    </tr>
                  </thead>
                  <tbody>
                    {dongTrang.length === 0 ? (
                      <tr><td colSpan={27} className="px-4 py-8 text-center text-sm text-ink-soft">
                        {search || chiQuaHan || toCtHopLe !== TAT_CA ? 'Không có dòng nào khớp bộ lọc' : 'Mọi phần in trong khoảng ngày đã finish'}
                      </td></tr>
                    ) : dongTrang.map((r, i) => (
                      <DongChiTiet key={r.phan_in_id} r={r} stt={(trangHopLe - 1) * MOI_TRANG + i + 1} homNay={homNay}
                        sua={dongSua === r.phan_in_id} coQuyen={coQuyenDieuPhoi}
                        onSua={() => setDongSua(r.phan_in_id)} onHuy={() => setDongSua(null)}
                        onLuu={luuDieuPhoi} onLichSu={() => setDongLichSu(r)} />
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="px-4 pb-3">
                <Pagination page={trangHopLe} totalPages={soTrang} total={chiTiet.length} onPage={setTrang} />
              </div>
            </Khung>
          </div>
        ) : null}
      </div>
      <LichSuModal dong={dongLichSu} onClose={() => setDongLichSu(null)} />
      <Toast toast={toast} />
    </div>
  );
}
