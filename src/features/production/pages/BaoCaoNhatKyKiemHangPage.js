import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Toolbar from '../../../components/common/Toolbar';
import DateRangePicker from '../../../components/common/DateRangePicker';
import Button from '../../../components/common/Button';
import Badge from '../../../components/common/Badge';
import Icon from '../../../components/common/Icon';
import Spinner from '../../../components/common/Spinner';
import Pagination from '../../../components/common/Pagination';
import Toast from '../../../components/common/Toast';
import { Select } from '../../../components/common/controls';
import useToast from '../../../hooks/useToast';
import useSocketReload from '../../../hooks/useSocketReload';
import { getNhatKyKiemHang } from '../../../services/productionService';
import { ngayLocalISO, fmtNum } from '../../../utils/format';
import { khopNhieu, chuanTuKhoa } from '../../../utils/timKiem';
import ChonChuyenNhieu from '../components/ChonChuyenNhieu';
import { dsChuyen, locChuyen } from '../utils/gomBaoCao';
import { COT_SO, CHIEU_NK, gomNhatKy, tongNhatKy, LOC_HIEN } from '../utils/gomNhatKyKiemHang';
import exportNhatKyKiemHang from '../utils/exportNhatKyKiemHang';

// ─────────────────────────────────────────────────────────────────────────────
// BÁO CÁO KIỂM HÀNG (Sản xuất › Báo cáo kiểm hàng, 01/12/2026) — người dùng: "thêm 1 báo cáo kiểm hàng theo file
//   SX_NhatKyKiemHang.xls rồi làm ra các số tổng như bên in: theo khu, khách hàng, ca, chuyền…" (báo cáo cũ cùng tên đổi
//   thành "Báo cáo CLSP"). 1 lượt API (`GET /production/nhat-ky-kiem-hang`) trả 1 dòng / tem + tổng; luật ở BE
//   `utils/baoCaoNhatKyKiemHang.js` (KCS nhận = SL in tem trong kỳ · Vải hư = vải hủy lúc in · Nặng / Nhẹ để trống).
//   · SỐ TỔNG theo Khu chuyền · Chuyền · Khách hàng · Ca · Tổ · Thợ in (gom ở FE theo BỘ CHỌN CHUYỀN — `gomNhatKyKiemHang`).
//     Bấm 1 dòng = lọc nhật ký bên dưới.
//   · NHẬT KÝ: 1 dòng / tem như tờ ERP, ô "Hiện" ẩn bớt tem chỉ có tồn. Excel = khuôn tờ ERP + 1 sheet / chiều số tổng,
//     theo đúng danh sách đang hiện.
// ─────────────────────────────────────────────────────────────────────────────

const doiNgay = (iso, soNgay) => {
  const [y, m, d] = iso.split('-').map(Number);
  return ngayLocalISO(new Date(y, m - 1, d + soNgay));
};
const hienNgay = (iso) => String(iso || '').split('-').reverse().join('/');
const nfPt = new Intl.NumberFormat('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pt = (v) => (v == null ? '—' : `${nfPt.format(v * 100)}%`);
const so = (v) => (Number(v) ? fmtNum(v) : <span className="text-ink-soft/60">-</span>);

const NHANH = [
  { v: 'HOM_NAY', label: 'Hôm nay', tinh: (h) => ({ from: h, to: h }) },
  { v: '7_NGAY', label: '7 ngày', tinh: (h) => ({ from: doiNgay(h, -6), to: h }) },
  { v: '30_NGAY', label: '30 ngày', tinh: (h) => ({ from: doiNgay(h, -29), to: h }) },
  { v: 'THANG', label: 'Tháng này', tinh: (h) => ({ from: `${h.slice(0, 8)}01`, to: h }) },
];
const MOI_TRANG = 50;
const K = COT_SO.filter((c) => c.nhom === 'K');
const P = COT_SO.filter((c) => c.nhom === 'P');

const TH = 'px-2.5 py-2 text-right font-medium whitespace-nowrap border-b border-line';
const TD = 'px-2.5 py-1.5 text-right tabular-nums whitespace-nowrap';
const NHOM_K = 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300';
const NHOM_P = 'bg-sky-50 text-sky-800 dark:bg-sky-950/40 dark:text-sky-300';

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

// 15 ô số + 2 ô % của 1 dòng (nhóm / tổng / tem).
function OSoDong({ x }) {
  return (
    <>
      {K.map((c) => <td key={c.k} className={`${TD} ${c.k === 'ton_cuoi' ? 'font-semibold' : ''}`}>{so(x[c.k])}</td>)}
      {P.map((c, i) => <td key={c.k} className={`${TD} ${i === 0 ? 'border-l border-line' : ''} ${c.k === 'pl_ton_cuoi' ? 'font-semibold' : ''}`}>{so(x[c.k])}</td>)}
      <td className={TD}>{pt(x.ty_le_sua)}</td>
      <td className={TD}>{pt(x.ty_le_huy)}</td>
    </>
  );
}

// Tiêu đề 2 tầng (Số lượng hàng kiểm · Số lượng hàng phân loại lỗi) — `trai` / `sau` = các cột chữ bên trái / sau cùng (rowSpan 2).
function TieuDe({ trai, sau = [] }) {
  return (
    <thead className="sticky top-0 z-10 bg-surface-muted text-xs text-ink-soft">
      <tr>
        {trai.map((t) => (
          <th key={t.l} rowSpan={2} className={`border-b border-line px-2.5 py-2 font-medium whitespace-nowrap ${t.phai ? 'text-right' : 'text-left'}`}>{t.l}</th>
        ))}
        <th colSpan={K.length} className={`border-b border-line px-2.5 py-1.5 text-center font-semibold ${NHOM_K}`}>Số lượng hàng kiểm</th>
        <th colSpan={P.length + 2} className={`border-b border-l border-line px-2.5 py-1.5 text-center font-semibold ${NHOM_P}`}>Số lượng hàng phân loại lỗi</th>
        {sau.map((l, i) => (
          <th key={l} rowSpan={2} className={`border-b border-line px-2.5 py-2 text-left font-medium whitespace-nowrap ${i === 0 ? 'border-l' : ''}`}>{l}</th>
        ))}
      </tr>
      <tr>
        {K.map((c) => <th key={c.k} className={TH}>{c.l}</th>)}
        {P.map((c, i) => <th key={c.k} className={`${TH} ${i === 0 ? 'border-l' : ''}`}>{c.l}</th>)}
        <th className={TH}>% Sửa</th>
        <th className={TH}>% Hủy</th>
      </tr>
    </thead>
  );
}

function BangTong({ chieu, rows, tong, loc, onLoc }) {
  return (
    <div className="overflow-hidden rounded-card border border-line bg-surface">
      <div className="flex items-center gap-2 border-b border-line px-4 py-3">
        <Icon name="layout" size={16} className="text-primary" />
        <h3 className="text-sm font-semibold text-ink">Số tổng theo {chieu.label.toLowerCase()}</h3>
        <span className="ml-auto text-xs text-ink-soft">Bấm 1 dòng để lọc nhật ký bên dưới</span>
      </div>
      <div className="max-h-[52vh] overflow-auto">
        <table className="w-full min-w-max text-sm">
          <TieuDe trai={[{ l: chieu.label }, { l: 'Số tem', phai: true }]} />
          <tbody>
            {rows.length === 0 && (
              <tr><td colSpan={K.length + P.length + 4} className="px-4 py-8 text-center text-sm text-ink-soft">Không có tem nào trong khoảng ngày này</td></tr>
            )}
            {rows.map((d) => {
              const khoa = `${chieu.v}:${d.key}`;
              return (
                <tr key={d.key} onClick={() => onLoc(loc === khoa ? null : khoa)}
                  className={`cursor-pointer border-t border-line/60 transition-colors ${loc === khoa ? 'bg-primary-wash text-primary' : 'hover:bg-surface-muted/60'}`}>
                  <td className="px-2.5 py-1.5 font-medium whitespace-nowrap">{d.ten}</td>
                  <td className={TD}>{fmtNum(d.so_tem)}</td>
                  <OSoDong x={d} />
                </tr>
              );
            })}
          </tbody>
          {rows.length > 0 && (
            <tfoot className="sticky bottom-0 border-t-2 border-line bg-surface-muted font-semibold text-ink">
              <tr><td className="px-2.5 py-2">Tổng</td><td className={TD}>{fmtNum(tong.so_tem)}</td><OSoDong x={tong} /></tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
}

// Nhật ký — 1 dòng / tem (khuôn tờ ERP), phân trang tại chỗ.
function BangNhatKy({ rows, trang, onTrang }) {
  const soTrang = Math.max(1, Math.ceil(rows.length / MOI_TRANG));
  const t = Math.min(trang, soTrang);
  const ds = rows.slice((t - 1) * MOI_TRANG, t * MOI_TRANG);
  const tg = 'px-2.5 py-1.5 whitespace-nowrap';
  return (
    <>
      <div className="overflow-hidden rounded-card border border-line bg-surface">
        <div className="max-h-[70vh] overflow-auto">
          <table className="w-full min-w-max text-[13px]">
            <TieuDe trai={[{ l: 'STT', phai: true }, { l: 'Ngày kiểm' }, { l: 'Bar code' }, { l: 'Công ty · NGC' }, { l: 'Đơn hàng · Mã hàng' },
              { l: 'Màu vải · Kích vải / phim' }, { l: 'Tính chất in' }]} sau={['Chuyền · Tổ · Ca', 'Thợ', 'Ghi chú']} />
            <tbody>
              {ds.length === 0 && (
                <tr><td colSpan={K.length + P.length + 12} className="px-4 py-8 text-center text-sm text-ink-soft">Không có tem nào khớp bộ lọc</td></tr>
              )}
              {ds.map((r, i) => (
                <tr key={r.id} className="border-t border-line/60 align-top hover:bg-surface-muted/40">
                  <td className={`${TD} text-ink-soft`}>{(t - 1) * MOI_TRANG + i + 1}</td>
                  <td className={`${tg} tabular-nums`}>{r.ngay_kiem ? hienNgay(r.ngay_kiem) : <span className="text-ink-soft">—</span>}</td>
                  <td className={tg}>
                    <span className="font-mono font-medium text-ink">{r.ma_tem}</span>
                    {r.ma_phan && <div className="max-w-[200px] truncate text-[11px] text-ink-soft" title={r.ma_phan}>{r.ma_phan}</div>}
                    {/* OQC trả về (03/12/2026) — số lần + lỗi gần nhất (cờ thật + ghi nhận). */}
                    {r.so_lan_tra_ve > 0 && (
                      <span title={r.loi_tra_ve ? `Lần gần nhất: ${r.loi_tra_ve}` : 'Tem bị OQC trả về'}
                        className="mt-0.5 inline-block cursor-help whitespace-nowrap rounded-full bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 ring-1 ring-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:ring-rose-900">
                        OQC trả về{r.so_lan_tra_ve > 1 ? ` ×${r.so_lan_tra_ve}` : ''}
                      </span>
                    )}
                  </td>
                  <td className={tg}>
                    <div className="text-ink">{r.khach || '—'}</div>
                    <div className="text-[11px] text-ink-soft">{r.ngc || '—'}</div>
                  </td>
                  <td className={tg}>
                    <div className="max-w-[180px] truncate text-ink" title={r.po || ''}>{r.po || '—'}</div>
                    <div className="max-w-[180px] truncate text-[11px] text-ink-soft" title={r.ma_hang || ''}>{r.ma_hang || '—'}</div>
                  </td>
                  <td className={tg}>
                    <div className="max-w-[160px] truncate text-ink" title={r.mau_vai || ''}>{r.mau_vai || '—'}</div>
                    <div className="text-[11px] text-ink-soft">{[r.kich_vai, r.kich_phim].filter(Boolean).join(' / ') || '—'}</div>
                  </td>
                  <td className={tg}>{r.tinh_chat_in || '—'}</td>
                  <OSoDong x={r} />
                  <td className={`${tg} border-l border-line`}>
                    <div className="text-ink">{r.ma_chuyen || '—'}<span className="ml-1 text-[11px] text-ink-soft">{r.ten_nhom}</span></div>
                    <div className="text-[11px] text-ink-soft">Tổ {r.to || '—'} · Ca {r.ca || '—'}</div>
                  </td>
                  <td className={tg}><span className="block max-w-[200px] truncate" title={r.tho_ds || ''}>{r.tho_ds || '—'}</span></td>
                  <td className={tg}>
                    {r.ghi_chu ? <span className="block max-w-[240px] truncate text-[11px] text-amber-700 dark:text-amber-400" title={r.ghi_chu}>{r.ghi_chu}</span> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <Pagination page={t} totalPages={soTrang} total={rows.length} onPage={onTrang} />
    </>
  );
}

export default function BaoCaoNhatKyKiemHangPage() {
  const { toast, show } = useToast();
  const homNay = ngayLocalISO(new Date());
  const [khoang, setKhoang] = useState(() => NHANH[0].tinh(homNay));
  const [search, setSearch] = useState('');
  const [chieuV, setChieuV] = useState(() => {
    try { const v = localStorage.getItem('nkkh.chieu'); return CHIEU_NK.some((c) => c.v === v) ? v : 'KHU'; } catch { return 'KHU'; }
  });
  const [loc, setLoc] = useState(null);        // '<chiều>:<khóa>' — bấm dòng số tổng
  const [hien, setHien] = useState('TAT_CA');
  const [chuyenChon, setChuyenChon] = useState([]);
  const [trang, setTrang] = useState(1);
  const [data, setData] = useState(null);
  const [dangTai, setDangTai] = useState(false);
  const [loi, setLoi] = useState('');
  const [dangXuat, setDangXuat] = useState(false);
  const yeuCau = useRef(0);

  const tu = khoang.from || khoang.to || homNay;
  const den = khoang.to || khoang.from || homNay;

  const tai = useCallback(async (ngam = false) => {
    const lan = ++yeuCau.current;
    if (!ngam) setLoi('');
    setDangTai(true);
    try {
      const res = await getNhatKyKiemHang(tu, den);
      if (lan === yeuCau.current) setData(res.data);
    } catch (e) {
      if (lan === yeuCau.current && !ngam) setLoi(e.message || 'Không tải được báo cáo');
    } finally {
      if (lan === yeuCau.current) setDangTai(false);
    }
  }, [tu, den]);
  useEffect(() => { tai(); }, [tai]);
  const coHomNay = tu <= homNay && den >= homNay;
  useSocketReload(['quality:updated', 'production:updated'], () => { if (coHomNay) tai(true); }, 1500);

  const doiKhoang = (v) => { setKhoang(v); setLoc(null); setTrang(1); };
  const nhanhDangChon = (NHANH.find((n) => { const x = n.tinh(homNay); return x.from === tu && x.to === den; }) || {}).v;
  const chieu = CHIEU_NK.find((c) => c.v === chieuV) || CHIEU_NK[0];
  const doiChieu = (v) => {
    setChieuV(v); setLoc(null); setTrang(1);
    try { localStorage.setItem('nkkh.chieu', v); } catch { /* bỏ qua */ }
  };

  const cuKhoang = !!data && (data.tu_ngay !== tu || data.den_ngay !== den);
  const chuyens = useMemo(() => dsChuyen(data ? data.chi_tiet : []), [data]);
  const chonHopLe = useMemo(() => chuyenChon.filter((ma) => chuyens.some((c) => c.ma === ma)), [chuyenChon, chuyens]);
  // Tập gốc sau bộ chọn chuyền — số tổng + ô số tính trên tập này.
  const goc = useMemo(() => locChuyen(data ? data.chi_tiet : [], chonHopLe), [data, chonHopLe]);
  const tong = useMemo(() => tongNhatKy(goc), [goc]);
  const bang = useMemo(() => gomNhatKy(goc, chieu), [goc, chieu]);
  const kw = chuanTuKhoa(search);
  const locHien = (LOC_HIEN.find((x) => x.v === hien) || LOC_HIEN[0]).khop;
  const chiTiet = useMemo(() => {
    const c = loc ? CHIEU_NK.find((x) => x.v === loc.split(':')[0]) : null;
    const k = loc ? loc.slice(loc.indexOf(':') + 1) : null;
    return goc.filter((r) => (!c || c.khoa(r) === k) && locHien(r)
      && (!kw || khopNhieu([r.ma_tem, r.khach, r.ngc, r.po, r.ma_hang, r.ma_phan, r.mau_vai, r.ma_chuyen, r.tho_ds, r.to], kw)));
  }, [goc, loc, locHien, kw]);
  useEffect(() => { setTrang(1); }, [loc, hien, search, chonHopLe.length]);
  const nhanLoc = loc ? `${chieu.v === loc.split(':')[0] ? chieu.label : (CHIEU_NK.find((x) => x.v === loc.split(':')[0]) || {}).label}: ${(bang.find((d) => `${chieu.v}:${d.key}` === loc) || {}).ten || loc.slice(loc.indexOf(':') + 1)}` : '';

  const doExcel = async () => {
    if (!data) return;
    setDangXuat(true);
    try {
      await exportNhatKyKiemHang({
        tu, den, rows: chiTiet,
        moTa: [chonHopLe.length ? `chuyền: ${chonHopLe.join(', ')}` : '', nhanLoc,
          hien !== 'TAT_CA' ? (LOC_HIEN.find((x) => x.v === hien) || {}).label : '', search && `tìm: ${search}`].filter(Boolean).join(' · '),
      });
    } catch (e) {
      show(e.message || 'Xuất Excel thất bại', 'error');
    } finally {
      setDangXuat(false);
    }
  };

  const t = data && !cuKhoang ? tong : null;
  return (
    <div>
      <Toolbar title="Báo cáo kiểm hàng" search={search} onSearch={setSearch}
        searchPlaceholder="Tìm mã tem, khách, đơn hàng, mã hàng, chuyền, thợ...">
        <div className="flex h-10 items-center gap-1 rounded-control border border-line bg-surface-muted p-1">
          {NHANH.map((n) => (
            <button key={n.v} type="button" onClick={() => doiKhoang(n.tinh(homNay))}
              className={`h-8 whitespace-nowrap rounded-[10px] px-3 text-xs font-medium transition-colors ${
                nhanhDangChon === n.v ? 'bg-surface text-primary shadow-sm ring-1 ring-line' : 'text-ink-soft hover:text-ink'}`}>
              {n.label}
            </button>
          ))}
        </div>
        <div className="w-60"><DateRangePicker value={khoang} onChange={doiKhoang} placeholder="Khoảng ngày SX" /></div>
        <ChonChuyenNhieu ds={chuyens} value={chonHopLe} onChange={(v) => { setChuyenChon(v); setLoc(null); }} />
        <Button chiXemOk variant="secondary" icon="download" onClick={doExcel} loading={dangXuat} disabled={!data || cuKhoang}>
          Excel
        </Button>
      </Toolbar>

      <div className="mb-2 text-xs text-ink-soft">
        <span className="font-semibold text-ink">NHẬT KÝ KIỂM HÀNG TỪ NGÀY {hienNgay(tu)} ĐẾN NGÀY {hienNgay(den)}</span>
        <span className="ml-2">Ngày SX 06:00 → 06:00 · KCS nhận = SL in tem trong kỳ · không gồm tem công đoạn không đi KCS (in kiếng, BTP trước) · Vải hư = vải hủy lúc in · Nặng / Nhẹ chưa ghi trên MES</span>
      </div>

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
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
              <OSo icon="package" nhan="KCS nhận" giaTri={t ? fmtNum(t.nhan) : '—'} tone="primary"
                phu={t ? `Tồn đầu chưa kiểm ${fmtNum(t.ton_dau)}` : null} />
              <OSo icon="shield-check" nhan="Đã kiểm" giaTri={t ? fmtNum(t.da_kiem) : '—'}
                phu={t ? `Đạt ${fmtNum(t.dat)} · ${pt(t.da_kiem ? t.dat / t.da_kiem : null)}` : null} tone="success" />
              <OSo icon="alert-triangle" nhan="Không đạt" giaTri={t ? fmtNum(t.khong_dat) : '—'} tone="danger"
                phu={t ? `Sửa ${pt(t.ty_le_sua)} · Hủy ${pt(t.ty_le_huy)}` : null} />
              <OSo icon="clock" nhan="Tồn cuối chưa kiểm" giaTri={t ? fmtNum(t.ton_cuoi) : '—'} tone="warning"
                phu={t ? `${fmtNum(t.so_tem)} tem trong báo cáo` : null} />
              <OSo icon="wrench" nhan="Tồn cuối phân loại lỗi" giaTri={t ? fmtNum(t.pl_ton_cuoi) : '—'}
                phu={t ? `Nhận ${fmtNum(t.pl_nhan)} · sửa ${fmtNum(t.pl_sua)} · hủy ${fmtNum(t.pl_huy)}` : null} />
            </div>
            {t && t.he_thong ? (
              <div className="rounded-control border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300">
                Kỳ này có <b>{fmtNum(t.he_thong)} pcs</b> được <b>hệ thống tự chốt</b> (script dọn tồn, không kiểm thật) — không tính vào
                Đã kiểm nhưng đã trừ khỏi tồn; xem cột Ghi chú của từng tem.
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-ink-soft">Số tổng theo</span>
              <div className="flex h-9 max-w-full items-center gap-1 overflow-x-auto rounded-control border border-line bg-surface-muted p-1">
                {CHIEU_NK.map((c) => (
                  <button key={c.v} type="button" onClick={() => doiChieu(c.v)}
                    className={`h-7 whitespace-nowrap rounded-[10px] px-3 text-xs font-medium transition-colors ${
                      chieuV === c.v ? 'bg-surface text-primary shadow-sm ring-1 ring-line' : 'text-ink-soft hover:text-ink'}`}>
                    {c.label}
                  </button>
                ))}
              </div>
              {chonHopLe.length > 0 && (
                <button type="button" onClick={() => { setChuyenChon([]); setLoc(null); }}
                  className="inline-flex items-center gap-1 rounded-full bg-primary-wash px-3 py-1 text-xs font-medium text-primary hover:text-danger">
                  Chỉ chuyền: {chonHopLe.join(', ')}<Icon name="x" size={12} />
                </button>
              )}
            </div>

            <BangTong chieu={chieu} rows={bang} tong={tong} loc={loc} onLoc={setLoc} />

            <div>
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-semibold text-ink">Nhật ký kiểm hàng (theo tem)</h3>
                <Badge tone="info">{fmtNum(chiTiet.length)} tem</Badge>
                {loc && (
                  <button type="button" onClick={() => setLoc(null)}
                    className="inline-flex items-center gap-1 rounded-full bg-primary-wash px-3 py-1 text-xs font-medium text-primary hover:text-danger">
                    {nhanLoc}<Icon name="x" size={12} />
                  </button>
                )}
                <div className="ml-auto w-52">
                  <Select value={hien} onChange={(e) => setHien(e.target.value)} aria-label="Hiện tem">
                    {LOC_HIEN.map((x) => <option key={x.v} value={x.v}>Hiện: {x.label}</option>)}
                  </Select>
                </div>
              </div>
              <BangNhatKy rows={chiTiet} trang={trang} onTrang={setTrang} />
            </div>
          </div>
        ) : null}
      </div>
      <Toast toast={toast} />
    </div>
  );
}
