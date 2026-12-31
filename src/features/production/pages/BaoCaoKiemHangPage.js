import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Toolbar from '../../../components/common/Toolbar';
import DataTable from '../../../components/common/DataTable';
import DateRangePicker from '../../../components/common/DateRangePicker';
import Button from '../../../components/common/Button';
import Badge from '../../../components/common/Badge';
import Icon from '../../../components/common/Icon';
import Spinner from '../../../components/common/Spinner';
import Toast from '../../../components/common/Toast';
import useToast from '../../../hooks/useToast';
import useSocketReload from '../../../hooks/useSocketReload';
import { getBaoCaoKiemHang } from '../../../services/productionService';
import XuatExcelKhoangModal from '../../../components/common/XuatExcelKhoangModal';
import { ngayLocalISO, fmtNum } from '../../../utils/format';
import { khopNhieu, chuanTuKhoa } from '../../../utils/timKiem';
import exportBaoCaoKiemHang from '../utils/exportBaoCaoKiemHang';
import ChonChuyenNhieu from '../components/ChonChuyenNhieu';
import {
  CHIEU, dsChuyen, locChuyen, gomKiemHang, tongKiemHang, dayChuyenKiemHang, soTuNhien,
} from '../utils/gomBaoCao';

// ─────────────────────────────────────────────────────────────────────────────
// BÁO CÁO CLSP — kết quả kiểm hàng (Sản xuất › Báo cáo CLSP, 02/10/2026; tên menu cũ "Báo cáo kiểm hàng" đổi 01/12/2026)
// Khuôn tờ Excel xưởng "KẾT QUẢ KIỂM TRA CLSP THEO DÂY CHUYỀN". 1 lượt API trả đủ: tổng · theo dây chuyền
// (kèm từng chuyền) · chi tiết lượt KCS. Luật (ngày SX 06:00→06:00, sửa/hủy theo Phân loại lỗi) ở backend
// `utils/baoCaoKiemHang.js`.
//   · Bấm dòng dây chuyền = mở/đóng các chuyền bên dưới; bấm dòng chuyền/dây chuyền (ô tên) = lọc chi tiết.
//   · Ô tìm chỉ lọc bảng chi tiết. Excel = bảng dây chuyền + chi tiết ĐANG HIỆN.
//   · Khoảng ngày chứa hôm nay ⇒ nghe socket, tải ngầm.
// ⚠ 11/10/2026 — CHIỀU XEM của bảng tổng hợp: Dây chuyền (khuôn tờ xưởng) · Chuyền · Khách hàng · Thợ in · Chi tiết
//   phần in (chuyền × code phần — như bảng "Chi tiết phần in" của Báo cáo sản xuất) + BỘ CHỌN CHUYỀN. Chọn chuyền
//   ⇒ số tổng, bảng tổng hợp lẫn chi tiết đều tính lại trên các chuyền đó (gom từ `chi_tiet` bằng `utils/gomBaoCao`).
//   "Thợ in" = thợ phụ trách của phiếu in ra tem (người đầu danh sách; chuyền Máy lấy chuyền trưởng).
// ─────────────────────────────────────────────────────────────────────────────

// Chiều xem bảng tổng hợp. `tienTo` = tiền tố khóa lọc chi tiết khi bấm 1 dòng.
const DS_CHIEU = [
  { v: 'DC', label: 'Dây chuyền' },
  { v: 'CH', label: 'Chuyền', tienTo: 'C' },
  { v: 'KH', label: 'Khách hàng', tienTo: 'K' },
  { v: 'TH', label: 'Thợ in', tienTo: 'T' },
  { v: 'CT', label: 'Chi tiết phần in', tienTo: 'P' },
];
const khoaPhan = (r) => `${r.ma_chuyen || '—'}|${r.ma_phan || '—'}`;
// Dòng chi tiết có khớp khóa lọc `loc` ('N:nhóm' | 'C:chuyền' | 'K:khách' | 'T:thợ' | 'P:chuyền|code phần') không.
const hopLoc = (r, loc) => {
  if (!loc) return true;
  const gt = loc.slice(2);
  switch (loc[0]) {
    case 'N': return (r.nhom || 'KHAC') === gt;
    case 'C': return CHIEU.CH.khoa(r) === gt;
    case 'K': return CHIEU.KH.khoa(r) === gt;
    case 'T': return CHIEU.TH.khoa(r) === gt;
    case 'P': return khoaPhan(r) === gt;
    default: return true;
  }
};

const doiNgay = (iso, soNgay) => {
  const [y, m, d] = iso.split('-').map(Number);
  return ngayLocalISO(new Date(y, m - 1, d + soNgay));
};
const hienNgay = (iso) => String(iso || '').split('-').reverse().join('/');
const ngayGio = (t) => (t ? new Date(t).toLocaleString('vi-VN', {
  day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
}) : '');
const nfPt = new Intl.NumberFormat('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pt = (v) => (v == null ? '—' : `${nfPt.format(v * 100)}%`);

// Tập gốc sau BỘ CHỌN CHUYỀN (+ tên dây chuyền) — dùng chung cho trang và Excel khoảng ngày khác (16/12/2026).
const tenNhomCua = (d) => new Map((d ? d.theo_day_chuyen : []).map((x) => [x.nhom, x.ten]));
const gocCua = (d, chon, tenNhom) => locChuyen(d ? d.chi_tiet : [], chon)
  .map((r) => ({ ...r, ten_nhom: tenNhom.get(r.nhom) || r.nhom }));
// Bảng tổng hợp theo chiều đang xem (Chuyền / Khách hàng / Thợ in / Chi tiết phần in).
function bangChieuCua(goc, chieu) {
  if (chieu === 'CT') {
    const thongTin = new Map();
    goc.forEach((r) => {
      const k = khoaPhan(r);
      const x = thongTin.get(k) || { ...r, thoSet: new Set() };
      (r.tho_ds || '').split(',').map((t) => t.trim()).filter(Boolean).forEach((t) => x.thoSet.add(t));
      thongTin.set(k, x);
    });
    return gomKiemHang(goc, khoaPhan).map((d) => {
      const x = thongTin.get(d.key) || {};
      return {
        ...d, ma_chuyen: x.ma_chuyen, khach: x.khach, po: x.po, ma_hang: x.ma_hang, mau_vai: x.mau_vai,
        kich_vai: x.kich_vai, kich_phim: x.kich_phim, ma_phan: x.ma_phan, tho_ds: [...(x.thoSet || [])].join(', '),
      };
    }).sort((a, b) => soTuNhien(a.ma_chuyen, b.ma_chuyen) || soTuNhien(a.khach, b.khach) || soTuNhien(a.ma_phan, b.ma_phan));
  }
  return CHIEU[chieu] ? gomKiemHang(goc, CHIEU[chieu].khoa) : [];
}
const khopTim = (r, kw) => !kw
  || khopNhieu([r.ma_tem, r.ma_chuyen, r.ma_lenh_san_xuat, r.ma_phan, r.khach, r.po, r.ma_hang, r.mau_vai, r.nguoi_kiem, r.tho_ds], kw);

const NHANH = [
  { v: 'HOM_NAY', label: 'Hôm nay', tinh: (h) => ({ from: h, to: h }) },
  { v: '7_NGAY', label: '7 ngày', tinh: (h) => ({ from: doiNgay(h, -6), to: h }) },
  { v: '30_NGAY', label: '30 ngày', tinh: (h) => ({ from: doiNgay(h, -29), to: h }) },
  { v: 'THANG', label: 'Tháng này', tinh: (h) => ({ from: `${h.slice(0, 8)}01`, to: h }) },
];

// Màu % không đạt: ≥ 10% đỏ · ≥ 5% vàng.
const mauKhongDat = (v) => (v == null ? 'text-ink-soft' : v >= 0.1 ? 'text-rose-600 dark:text-rose-400'
  : v >= 0.05 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400');

function OSo({ icon, nhan, giaTri, phu, tone = 'default' }) {
  const mau = {
    default: 'text-ink', primary: 'text-primary', success: 'text-emerald-600 dark:text-emerald-400',
    warning: 'text-amber-600 dark:text-amber-400', danger: 'text-rose-600 dark:text-rose-400',
  }[tone];
  return (
    <div className="rounded-card border border-line bg-surface px-4 py-3">
      <div className="flex items-center gap-1.5 text-xs font-medium text-ink-soft">
        <Icon name={icon} size={14} />
        {nhan}
      </div>
      <div className={`mt-1 text-xl font-bold tabular-nums ${mau}`}>{giaTri}</div>
      {phu ? <div className="mt-0.5 text-xs text-ink-soft">{phu}</div> : null}
    </div>
  );
}

const TH = 'px-3 py-2 text-right font-medium whitespace-nowrap';
// Ô số in đậm, to, chữ đen (31/12/2026) — cả dòng chuyền con (dòng đó chữ xám).
const TD = 'px-3 py-1.5 text-right text-base font-bold tabular-nums whitespace-nowrap';

const TDD = `${TD} text-ink`;

// 8 ô số của 1 dòng (dây chuyền / chuyền / tổng) — dùng chung cho 3 loại dòng.
function OSoDong({ x }) {
  return (
    <>
      <td className={TDD}>{fmtNum(x.sl_kiem)}</td>
      <td className={TDD}>{fmtNum(x.sl_dat)}</td>
      <td className={TDD}>{pt(x.ty_le_dat)}</td>
      <td className={TDD}>{x.sl_sua ? fmtNum(x.sl_sua) : '-'}</td>
      <td className={TDD}>{pt(x.ty_le_sua)}</td>
      <td className={TDD}>{fmtNum(x.sl_huy)}</td>
      <td className={TDD}>{pt(x.ty_le_huy)}</td>
      <td className={`${TD} ${mauKhongDat(x.ty_le_khong_dat)}`}>{pt(x.ty_le_khong_dat)}</td>
    </>
  );
}

function BangDayChuyen({ data, mo, onMo, loc, onLoc }) {
  const rows = data.theo_day_chuyen || [];
  return (
    <div className="overflow-hidden rounded-card border border-line bg-surface">
      <div className="flex items-center gap-2 border-b border-line px-4 py-3">
        <Icon name="factory" size={16} className="text-primary" />
        <h3 className="text-sm font-semibold text-ink">Kết quả kiểm tra CLSP theo dây chuyền</h3>
        <span className="ml-auto text-xs text-ink-soft">Bấm dây chuyền để xem từng chuyền</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-surface-muted text-xs text-ink-soft">
            <tr>
              <th className="px-3 py-2 text-left font-medium">Dây chuyền</th>
              <th className={TH}>SL kiểm</th><th className={TH}>SL đạt</th><th className={TH}>%Đạt</th>
              <th className={TH}>SL sửa</th><th className={TH}>%Sửa</th><th className={TH}>SL hủy</th>
              <th className={TH}>%Hủy</th><th className={TH}>% K.đạt</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr><td colSpan={9} className="px-4 py-8 text-center text-sm text-ink-soft">Không có lượt kiểm nào trong khoảng ngày này</td></tr>
            )}
            {rows.map((d) => {
              const dangMo = mo.has(d.nhom);
              const khoaD = `N:${d.nhom}`;
              return (
                <Fragment key={d.nhom}>
                  <tr onClick={() => onMo(d.nhom)}
                    className={`cursor-pointer border-t border-line/60 font-medium transition-colors ${loc === khoaD ? 'bg-primary-wash' : 'hover:bg-surface-muted/60'}`}>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-1.5">
                        <Icon name={dangMo ? 'chevron-down' : 'chevron-right'} size={14} className="text-ink-soft" />
                        <button type="button" onClick={(e) => { e.stopPropagation(); onLoc(loc === khoaD ? null : khoaD); }}
                          className={`text-left hover:underline ${loc === khoaD ? 'text-primary' : 'text-ink'}`}
                          title="Lọc chi tiết theo dây chuyền này">{d.ten}</button>
                        <span className="text-[11px] font-normal text-ink-soft">{d.chuyen.length} chuyền · {d.so_luot} lượt</span>
                      </div>
                    </td>
                    <OSoDong x={d} />
                  </tr>
                  {dangMo && d.chuyen.map((c) => {
                    const khoaC = `C:${c.ma_chuyen || '—'}`;
                    return (
                      <tr key={khoaC} onClick={() => onLoc(loc === khoaC ? null : khoaC)}
                        className={`cursor-pointer border-t border-line/40 text-ink-soft transition-colors ${loc === khoaC ? 'bg-primary-wash text-primary' : 'hover:bg-surface-muted/60'}`}>
                        <td className="py-1.5 pl-10 pr-3">
                          <span className="font-medium">{c.ma_chuyen || '— (không rõ chuyền)'}</span>
                          {c.ten_chuyen && c.ten_chuyen !== c.ma_chuyen ? <span className="ml-1 text-[11px]">{c.ten_chuyen}</span> : null}
                        </td>
                        <OSoDong x={c} />
                      </tr>
                    );
                  })}
                </Fragment>
              );
            })}
          </tbody>
          {rows.length > 0 && (
            <tfoot className="border-t-2 border-line bg-surface-muted font-semibold text-ink">
              <tr>
                <td className="px-3 py-2">Tổng</td>
                <OSoDong x={data.tong} />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
}

// Bảng tổng hợp theo 1 chiều (Chuyền · Khách hàng · Thợ in): 1 dòng / khóa, bấm dòng = lọc chi tiết bên dưới.
function BangTheoChieu({ tieuDe, nhan, rows, tong, tienTo, loc, onLoc }) {
  return (
    <div className="overflow-hidden rounded-card border border-line bg-surface">
      <div className="flex items-center gap-2 border-b border-line px-4 py-3">
        <Icon name="factory" size={16} className="text-primary" />
        <h3 className="text-sm font-semibold text-ink">{tieuDe}</h3>
        <span className="ml-auto text-xs text-ink-soft">Bấm 1 dòng để lọc chi tiết</span>
      </div>
      <div className="max-h-[52vh] overflow-auto">
        <table className="w-full text-sm">
          <thead className="sticky top-0 z-10 bg-surface-muted text-xs text-ink-soft">
            <tr>
              <th className="px-3 py-2 text-left font-medium">{nhan}</th>
              <th className={TH}>SL kiểm</th><th className={TH}>SL đạt</th><th className={TH}>%Đạt</th>
              <th className={TH}>SL sửa</th><th className={TH}>%Sửa</th><th className={TH}>SL hủy</th>
              <th className={TH}>%Hủy</th><th className={TH}>% K.đạt</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr><td colSpan={9} className="px-4 py-8 text-center text-sm text-ink-soft">Không có lượt kiểm nào trong khoảng ngày này</td></tr>
            )}
            {rows.map((d) => {
              const khoa = `${tienTo}:${d.key}`;
              return (
                <tr key={d.key} onClick={() => onLoc(loc === khoa ? null : khoa)}
                  className={`cursor-pointer border-t border-line/60 transition-colors ${loc === khoa ? 'bg-primary-wash text-primary' : 'hover:bg-surface-muted/60'}`}>
                  <td className="px-3 py-2">
                    <span className="font-medium">{d.ten}</span>
                    <span className="ml-1.5 text-[11px] text-ink-soft">{d.so_luot} lượt · {d.so_tem} tem</span>
                  </td>
                  <OSoDong x={d} />
                </tr>
              );
            })}
          </tbody>
          {rows.length > 0 && (
            <tfoot className="sticky bottom-0 border-t-2 border-line bg-surface-muted font-semibold text-ink">
              <tr><td className="px-3 py-2">Tổng</td><OSoDong x={tong} /></tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
}

// "Chi tiết phần in" — 1 dòng / (chuyền × code phần), ô Chuyền gộp dọc (khuôn bảng chi tiết Báo cáo sản xuất).
function BangChiTietPhan({ rows, tong, loc, onLoc }) {
  const span = useMemo(() => {
    const sp = new Array(rows.length).fill(0);
    for (let i = 0; i < rows.length;) {
      let j = i;
      while (j < rows.length && rows[j].ma_chuyen === rows[i].ma_chuyen) j += 1;
      sp[i] = j - i; i = j;
    }
    return sp;
  }, [rows]);
  const td = 'px-3 py-2 max-w-[180px] truncate';
  return (
    <div className="overflow-hidden rounded-card border border-line bg-surface">
      <div className="flex items-center gap-2 border-b border-line px-4 py-3">
        <Icon name="list" size={16} className="text-primary" />
        <h3 className="text-sm font-semibold text-ink">Kết quả kiểm hàng — chi tiết phần in</h3>
        <span className="ml-auto text-xs text-ink-soft">Bấm 1 dòng để lọc các lượt kiểm</span>
      </div>
      <div className="max-h-[52vh] overflow-auto">
        <table className="w-full min-w-max text-sm">
          <thead className="sticky top-0 z-10 bg-surface-muted text-xs text-ink-soft">
            <tr>
              {['Chuyền', 'Khách hàng', 'PO', 'Mã hàng', 'Màu vải', 'Kích vải', 'Kích phim', 'Code phần', 'Thợ in'].map((c) => (
                <th key={c} className="px-3 py-2 text-left font-medium whitespace-nowrap">{c}</th>
              ))}
              <th className={TH}>SL kiểm</th><th className={TH}>SL đạt</th><th className={TH}>%Đạt</th>
              <th className={TH}>SL sửa</th><th className={TH}>%Sửa</th><th className={TH}>SL hủy</th>
              <th className={TH}>%Hủy</th><th className={TH}>% K.đạt</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr><td colSpan={17} className="px-4 py-8 text-center text-sm text-ink-soft">Không có lượt kiểm nào trong khoảng ngày này</td></tr>
            )}
            {rows.map((d, i) => {
              const khoa = `P:${d.key}`;
              return (
                <tr key={d.key} onClick={() => onLoc(loc === khoa ? null : khoa)}
                  className={`cursor-pointer border-t border-line/60 transition-colors ${loc === khoa ? 'bg-primary-wash' : 'hover:bg-surface-muted/60'}`}>
                  {span[i] > 0 && <td rowSpan={span[i]} className="border-r border-line/60 bg-surface px-3 py-2 align-middle font-semibold text-ink">{d.ma_chuyen || '—'}</td>}
                  <td className={td} title={d.khach || ''}>{d.khach || '—'}</td>
                  <td className={td} title={d.po || ''}>{d.po || '—'}</td>
                  <td className={td} title={d.ma_hang || ''}>{d.ma_hang || '—'}</td>
                  <td className={td} title={d.mau_vai || ''}>{d.mau_vai || '—'}</td>
                  <td className={td}>{d.kich_vai || '—'}</td>
                  <td className={td}>{d.kich_phim || '—'}</td>
                  <td className={td} title={d.ma_phan || ''}>{d.ma_phan || '—'}</td>
                  <td className={td} title={d.tho_ds || ''}>{d.tho_ds || '—'}</td>
                  <OSoDong x={d} />
                </tr>
              );
            })}
          </tbody>
          {rows.length > 0 && (
            <tfoot className="sticky bottom-0 border-t-2 border-line bg-surface-muted font-semibold text-ink">
              <tr><td colSpan={9} className="px-3 py-2">Tổng</td><OSoDong x={tong} /></tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
}

export default function BaoCaoKiemHangPage() {
  const { toast, show } = useToast();
  const homNay = ngayLocalISO(new Date());
  const [khoang, setKhoang] = useState(() => NHANH[0].tinh(homNay));
  const [search, setSearch] = useState('');
  const [loc, setLoc] = useState(null);      // 'N:<nhóm>' | 'C:<chuyền>' | 'K:<khách>' | 'T:<thợ>' | 'P:<chuyền|code phần>'
  const [chieu, setChieu] = useState('DC');  // chiều xem bảng tổng hợp
  const [chuyenChon, setChuyenChon] = useState([]); // bộ chọn chuyền — rỗng = mọi chuyền
  const [mo, setMo] = useState(() => new Set());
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
      const res = await getBaoCaoKiemHang(tu, den);
      if (lan === yeuCau.current) setData(res.data);
    } catch (e) {
      if (lan === yeuCau.current && !ngam) setLoi(e.message || 'Không tải được báo cáo');
    } finally {
      if (lan === yeuCau.current) setDangTai(false);
    }
  }, [tu, den]);

  useEffect(() => { tai(); }, [tai]);
  const coHomNay = tu <= homNay && den >= homNay;
  useSocketReload(['quality:updated', 'production:updated'], () => { if (coHomNay) tai(true); }, 1200);

  const doiKhoang = (v) => { setKhoang(v); setLoc(null); };
  const nhanhDangChon = (NHANH.find((n) => {
    const x = n.tinh(homNay);
    return x.from === tu && x.to === den;
  }) || {}).v;
  const doiMo = (k) => setMo((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; });

  const cuKhoang = !!data && (data.tu_ngay !== tu || data.den_ngay !== den);
  const tenNhom = useMemo(() => tenNhomCua(data), [data]);
  const kw = chuanTuKhoa(search);
  // Tập gốc sau BỘ CHỌN CHUYỀN — mọi bảng tổng hợp + ô số tổng tính trên tập này.
  const chuyens = useMemo(() => dsChuyen(data ? data.chi_tiet : []), [data]);
  const chonHopLe = useMemo(() => chuyenChon.filter((ma) => chuyens.some((c) => c.ma === ma)), [chuyenChon, chuyens]);
  const goc = useMemo(() => gocCua(data, chonHopLe, tenNhom), [data, chonHopLe, tenNhom]);
  const tongGoc = useMemo(() => tongKiemHang(goc), [goc]);
  const bangDayChuyen = useMemo(() => ({ theo_day_chuyen: dayChuyenKiemHang(goc), tong: tongGoc }), [goc, tongGoc]);
  const bangChieu = useMemo(() => bangChieuCua(goc, chieu), [goc, chieu]);
  const chiTiet = useMemo(() => goc.filter((r) => hopLoc(r, loc) && khopTim(r, kw)), [goc, loc, kw]);
  const tongLoc = useMemo(() => chiTiet.reduce((s, r) => ({
    kiem: s.kiem + r.sl_kiem, khongDat: s.khongDat + r.sl_sua + r.sl_huy,
  }), { kiem: 0, khongDat: 0 }), [chiTiet]);
  const dangLoc = !!(loc || kw);
  const NHAN_LOC = { N: 'Dây chuyền', C: 'Chuyền', K: 'Khách', T: 'Thợ in', P: 'Phần in' };
  const nhanLoc = loc ? `${NHAN_LOC[loc[0]] || ''} ${loc[0] === 'N' ? (tenNhom.get(loc.slice(2)) || loc.slice(2)) : loc.slice(2).replace('|', ' · ')}` : '';
  const doiChieu = (v) => { setChieu(v); setLoc(null); };
  const chieuDang = DS_CHIEU.find((c) => c.v === chieu) || DS_CHIEU[0];

  // Excel (16/12/2026): bấm ⇒ hộp chọn Từ ngày – Đến ngày (điền sẵn khoảng đang xem). Khoảng khác ⇒ tải lại báo cáo của khoảng
  //   đó rồi dựng bằng CÙNG hàm của trang (bộ chọn chuyền · lọc · ô tìm · chiều đang xem giữ nguyên).
  const [hopXuat, setHopXuat] = useState(false);
  const doExcel = async (tuX, denX) => {
    setDangXuat(true);
    try {
      const cung = !!data && data.tu_ngay === tuX && data.den_ngay === denX;
      const d = cung ? data : (await getBaoCaoKiemHang(tuX, denX)).data;
      const g = cung ? goc : gocCua(d, chonHopLe, tenNhomCua(d));
      const tg = tongKiemHang(g);
      await exportBaoCaoKiemHang({ ...d, theo_day_chuyen: dayChuyenKiemHang(g), tong: tg }, {
        chiTiet: g.filter((r) => hopLoc(r, loc) && khopTim(r, kw)),
        moTaLoc: [chonHopLe.length ? `chuyền: ${chonHopLe.join(', ')}` : '', nhanLoc, search && `tìm: ${search}`].filter(Boolean).join(' · '),
        // Bảng tổng hợp theo chiều đang xem (Chuyền / Khách hàng / Thợ in / Chi tiết phần in) ⇒ thêm 1 sheet.
        bangChieu: chieu === 'DC' ? null : { ten: chieuDang.label, laChiTietPhan: chieu === 'CT', rows: bangChieuCua(g, chieu), tong: tg },
      });
      setHopXuat(false);
    } catch (e) {
      show(e.message || 'Xuất Excel thất bại', 'error');
    } finally {
      setDangXuat(false);
    }
  };

  const columns = [
    { key: 'tg_kiem', header: 'Lúc kiểm', className: 'whitespace-nowrap tabular-nums', render: (r) => (
      <div className="leading-tight">
        <div className="font-medium text-ink">{ngayGio(r.tg_kiem)}</div>
        <div className="text-[11px] text-ink-soft">Ngày SX {hienNgay(r.ngay_sx)}</div>
      </div>
    ) },
    // + dấu OQC trả về (03/12/2026): "Kiểm lại" = lượt ghi SAU lần trả về đầu · "OQC trả về ×n" = tem từng bị trả về.
    { key: 'ma_tem', header: 'Mã tem', render: (r) => (
      <div>
        <Badge tone="info">{r.ma_tem}</Badge>
        {r.so_lan_tra_ve > 0 && (
          <div className="mt-0.5" title={r.loi_tra_ve ? `Lần gần nhất: ${r.loi_tra_ve}` : 'Tem bị OQC trả về'}>
            <span className="inline-block cursor-help whitespace-nowrap rounded-full bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 ring-1 ring-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:ring-rose-900">
              {r.kiem_lai ? 'Kiểm lại · ' : ''}OQC trả về{r.so_lan_tra_ve > 1 ? ` ×${r.so_lan_tra_ve}` : ''}
            </span>
          </div>
        )}
      </div>
    ) },
    { key: 'chuyen', header: 'Chuyền', render: (r) => (
      <div className="leading-tight">
        <div className="font-medium text-ink">{r.ma_chuyen || '—'}</div>
        <div className="text-[11px] text-ink-soft">{r.ten_nhom}</div>
      </div>
    ) },
    { key: 'lenh', header: 'Lệnh · Code phần', render: (r) => (
      <div className="leading-tight">
        <div className="text-ink">{r.ma_lenh_san_xuat || '—'}</div>
        <div className="max-w-[220px] truncate text-[11px] text-ink-soft" title={r.ma_phan || ''}>{r.ma_phan || '—'}</div>
      </div>
    ) },
    { key: 'khach', header: 'Khách · Mã hàng', render: (r) => (
      <div className="leading-tight">
        <div className="text-ink">{r.khach || '—'}</div>
        <div className="max-w-[200px] truncate text-[11px] text-ink-soft" title={r.ma_hang || ''}>{r.ma_hang || '—'}</div>
      </div>
    ) },
    { key: 'sl_kiem', header: 'SL kiểm', className: 'text-right tabular-nums font-bold text-ink', render: (r) => fmtNum(r.sl_kiem) },
    { key: 'sl_dat', header: 'Đạt', className: 'text-right tabular-nums font-bold text-emerald-700 dark:text-emerald-400', render: (r) => fmtNum(r.sl_dat) },
    { key: 'sl_sua', header: 'Sửa', className: 'text-right tabular-nums font-bold', render: (r) => (
      <div className="leading-tight">
        <div className={r.sl_sua ? 'text-amber-700 dark:text-amber-400' : 'text-ink-soft'}>{fmtNum(r.sl_sua)}</div>
        {r.chua_phan_loai ? <div className="text-[10px] font-normal text-ink-soft">chưa phân loại</div> : null}
      </div>
    ) },
    { key: 'sl_huy', header: 'Hủy', className: 'text-right tabular-nums font-bold', render: (r) => (
      <span className={r.sl_huy ? 'text-rose-600 dark:text-rose-400' : 'text-ink-soft'}>{fmtNum(r.sl_huy)}</span>
    ) },
    { key: 'tho_ds', header: 'Thợ in', render: (r) => <span className="block max-w-[180px] truncate" title={r.tho_ds || ''}>{r.tho_ds || '—'}</span> },
    { key: 'nguoi_kiem', header: 'Người kiểm', render: (r) => r.nguoi_kiem || '—' },
  ];

  const tong = data && !cuKhoang ? tongGoc : null;

  return (
    <div>
      <Toolbar title="Báo cáo CLSP" search={search} onSearch={setSearch}
        searchPlaceholder="Tìm mã tem, chuyền, code phần, mã hàng...">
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
        <Button chiXemOk variant="secondary" icon="download" onClick={() => setHopXuat(true)} loading={dangXuat}>
          Excel
        </Button>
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
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <OSo icon="shield-check" nhan="SL kiểm" giaTri={tong ? fmtNum(tong.sl_kiem) : '—'} tone="primary"
                phu={tong ? `${tong.so_luot} lượt · ${tong.so_tem} tem · ${tu === den ? `ngày SX ${hienNgay(tu)}` : `${hienNgay(tu)} → ${hienNgay(den)}`}` : null} />
              <OSo icon="check-circle" nhan="Đạt" giaTri={tong ? pt(tong.ty_le_dat) : '—'} tone="success"
                phu={tong ? `${fmtNum(tong.sl_dat)} pcs` : null} />
              <OSo icon="wrench" nhan="Sửa" giaTri={tong ? pt(tong.ty_le_sua) : '—'} tone="warning"
                phu={tong ? `${fmtNum(tong.sl_sua)} pcs${data.chua_phan_loai ? ` · ${data.chua_phan_loai} lượt chưa phân loại` : ''}` : null} />
              <OSo icon="alert-triangle" nhan="Hủy · % không đạt" giaTri={tong ? pt(tong.ty_le_huy) : '—'} tone="danger"
                phu={tong ? `${fmtNum(tong.sl_huy)} pcs · K.đạt ${pt(tong.ty_le_khong_dat)}` : null} />
            </div>

            {/* CHIỀU XEM bảng tổng hợp (11/10/2026) */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-ink-soft">Xem theo</span>
              <div className="flex h-9 max-w-full items-center gap-1 overflow-x-auto rounded-control border border-line bg-surface-muted p-1">
                {DS_CHIEU.map((c) => (
                  <button key={c.v} type="button" onClick={() => doiChieu(c.v)}
                    className={`h-7 whitespace-nowrap rounded-[10px] px-3 text-xs font-medium transition-colors ${
                      chieu === c.v ? 'bg-surface text-primary shadow-sm ring-1 ring-line' : 'text-ink-soft hover:text-ink'}`}>
                    {c.label}
                  </button>
                ))}
              </div>
              {chonHopLe.length > 0 && (
                <button type="button" onClick={() => { setChuyenChon([]); setLoc(null); }}
                  className="inline-flex items-center gap-1 rounded-full bg-primary-wash px-3 py-1 text-xs font-medium text-primary hover:text-danger">
                  Chỉ chuyền: {chonHopLe.join(', ')}
                  <Icon name="x" size={12} />
                </button>
              )}
            </div>

            {chieu === 'DC' && <BangDayChuyen data={bangDayChuyen} mo={mo} onMo={doiMo} loc={loc} onLoc={setLoc} />}
            {(chieu === 'CH' || chieu === 'KH' || chieu === 'TH') && (
              <BangTheoChieu tieuDe={`Kết quả kiểm tra CLSP theo ${chieuDang.label.toLowerCase()}`}
                nhan={chieu === 'TH' ? 'Thợ in (phụ trách)' : chieuDang.label}
                rows={bangChieu} tong={tongGoc} tienTo={chieuDang.tienTo} loc={loc} onLoc={setLoc} />
            )}
            {chieu === 'CT' && <BangChiTietPhan rows={bangChieu} tong={tongGoc} loc={loc} onLoc={setLoc} />}

            <div>
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-semibold text-ink">Chi tiết lượt kiểm</h3>
                <Badge tone="info">{chiTiet.length} lượt · {fmtNum(tongLoc.kiem)} pcs · K.đạt {pt(tongLoc.kiem ? tongLoc.khongDat / tongLoc.kiem : null)}</Badge>
                {loc && (
                  <button type="button" onClick={() => setLoc(null)}
                    className="inline-flex items-center gap-1 rounded-full bg-primary-wash px-3 py-1 text-xs font-medium text-primary hover:text-danger">
                    {nhanLoc}
                    <Icon name="x" size={12} />
                  </button>
                )}
                {dangLoc && (
                  <button type="button" onClick={() => { setLoc(null); setSearch(''); }}
                    className="text-xs font-medium text-ink-soft underline hover:text-danger">Bỏ lọc</button>
                )}
              </div>
              <DataTable columns={columns} rows={chiTiet} rowKey="id" loading={!data && dangTai}
                emptyText={dangLoc ? 'Không có lượt kiểm nào khớp bộ lọc' : 'Không có lượt kiểm nào trong khoảng ngày này'} />
            </div>
          </div>
        ) : null}
      </div>
      <XuatExcelKhoangModal open={hopXuat} onClose={() => setHopXuat(false)} tu={tu} den={den} dangXuat={dangXuat}
        onXuat={doExcel} title="Xuất Excel Báo cáo CLSP"
        ghiChu="Sheet đầu = Nhật ký kiểm hàng theo mẫu ERP (có dòng Tổng); sau đó là các sheet theo dây chuyền / chi tiết. Bộ chọn chuyền, lọc và ô tìm đang dùng được giữ." />
      <Toast toast={toast} />
    </div>
  );
}
