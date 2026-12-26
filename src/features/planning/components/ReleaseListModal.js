import { BANG_MODAL } from '../../../utils/bangTrang';
import { useEffect, useState, useCallback, useMemo, useRef, useLayoutEffect } from 'react';
import Modal from '../../../components/common/Modal';
import Button from '../../../components/common/Button';
import Toast from '../../../components/common/Toast';
import useToast from '../../../hooks/useToast';
import { fmtNum } from '../../../utils/format';
import { getReleaseList } from '../../../services/planningService';
import exportReleaseListExcel from '../utils/exportReleaseListExcel';
import printReleaseList from '../utils/printReleaseList';
import InLenhSanXuatModal from './InLenhSanXuatModal';
import {
  COT_CHECKLIST, dongTieuDe, tieuDeChecklist, maChuyenIn, tongDoanhThuRelease, slReleaseDong, fmtGia, LOC_GIO, hopLocGio,
} from '../utils/cotChecklistRelease';
import ChipTabs from '../../../components/common/ChipTabs';
import Icon from '../../../components/common/Icon';
import Badge from '../../../components/common/Badge';
import PhanInTraCuuPanel from './PhanInTraCuuPanel';
import FieldFilters, { filterRows, FilterToggle } from '../../../components/common/FieldFilters';
import { khopNhieu } from '../../../utils/timKiem';
import { LOAI_TABS, hopChipChuyen, nhanChip, demChip } from '../../../utils/khuChuyen';
import { gopTheoLenh, demLenh, demGiaiDoan, nhanChayChung } from '../utils/gopDongRelease';
import { CA_LOC } from '../../../utils/caLoc';
import NgayInput from '../../../components/common/NgayInput';
import usePermissions from '../../../hooks/usePermissions';
import SuaKeHoachNhieuModal from './SuaKeHoachNhieuModal';

// Bộ lọc từng trường (client-side — modal tải trọn 1 ngày nên lọc tại chỗ là đủ).
// `_chuyen_tim` = mã hiện ở cột "Chuyền in" + mã chuyền + tên chuyền (gắn lúc tải) ⇒ gõ "1A1B", "M1A-1B" hay
//   "Bàn 1A-1B" đều ra.
const themChuyenTim = (r) => ({ ...r, _chuyen_tim: [maChuyenIn(r), r.ma_chuyen, r.ten_chuyen].filter(Boolean).join(' ') });
const FILTER_FIELDS = [
  { key: 'chuyen', label: 'Chuyền', col: '_chuyen_tim' },
  { key: 'khach', label: 'Khách hàng', col: 'ten_khach_hang' },
  { key: 'don', label: 'Đơn hàng', col: 'ma_don_hang' },
  { key: 'maHang', label: 'Mã hàng', col: 'ma_hang' },
  { key: 'codePhan', label: 'Code phần', col: 'ma_phan' },
  { key: 'mauVai', label: 'Màu vải', col: 'mau_vai' },
  { key: 'kichVai', label: 'Kích vải', col: 'kich_vai' },
  { key: 'kichPhim', label: 'Kích phim', col: 'kich_phim' },
];
// Các trường mà ô tìm 1-ô quét qua (bất kỳ trường nào khớp là được) — tìm KHÔNG DẤU.
const oTimCols = (r) => [
  r._chuyen_tim, r.ten_khach_hang, r.ma_don_hang, r.ma_hang, r.ten_ma_hang,
  r.ma_phan, r.mau_vai, r.kich_vai, r.kich_phim, r.ma_lenh_san_xuat, r.ma_lenh_chay,
];

const tomorrowStr = () => {
  const d = new Date(); d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const fmtDMY = (s) => { if (!s) return ''; const [y, m, d] = s.split('-'); return `${d}/${m}/${y}`; };

// ─────────────────────────────────────────────────────────────────────────────
// Ô CHỮ CÓ THỂ DÀI — XUỐNG DÒNG + TỰ THU NHỎ CỠ CHỮ, **KHÔNG cắt bằng "…"**.
// ⚠ Bảng này để ĐỐI CHIẾU nên cắt chữ là mất đúng cái người ta đang tra (vd 2 mã hàng chỉ khác nhau
//   ở đuôi, cắt xong nhìn y hệt nhau). `break-words` cho bẻ giữa từ vì mã hàng/code phần là 1 chuỗi
//   liền không có khoảng trắng để xuống dòng.
// ⚠ `white-space` được KẾ THỪA, nên `whitespace-normal` ở div CON đè được `whitespace-nowrap` của
//   `<td>` cha ⇒ các cột số/giờ vẫn giữ 1 dòng như cũ, không phải sửa gì.
const coChuTheoDoDai = (s) => (s.length > 30 ? 'text-[11px] leading-tight' : s.length > 20 ? 'text-xs leading-tight' : '');
// `toiThieu` (17/11/2026, người dùng: "cột Tên hàng rộng ra cho đỡ xuống dòng, PO rộng chút") = bề rộng TỐI THIỂU của ô —
//   bảng nhiều cột nên trình duyệt ép cột chữ về bề rộng nhỏ nhất (mỗi từ 1 dòng) nếu không đặt.
function OChu({ v, rong = '12rem', toiThieu, className = '' }) {
  const s = v == null || v === '' ? '—' : String(v);
  return (
    <div className={`whitespace-normal break-words ${coChuTheoDoDai(s)} ${className}`} style={{ maxWidth: rong, minWidth: toiThieu }}>{s}</div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// HEADER CỘT "ĐANG Ở" — hover hoặc bấm để xem SỐ PHẦN IN theo từng checkpoint.
// Trả lời ngay câu hỏi gốc của xưởng: "release N phần, giờ chúng nằm ở đâu, mỗi trạm bao nhiêu".
//
// ⚠⚠ POPOVER PHẢI `position: fixed` + đo `getBoundingClientRect`, KHÔNG dùng `absolute`: vùng bảng là
//   khối `overflow-auto` nên hộp `absolute` sẽ bị **CẮT CỤT** ngay mép bảng (và `<thead>` còn đang
//   `sticky` nữa). Đo toạ độ thật rồi vẽ `fixed` là cách duy nhất thoát khỏi khung cắt đó.
// ⚠ LỌC CỘT "ĐANG Ở" (24/09/2026): mỗi dòng trong hộp thành Ô TÍCH chọn checkpoint (`chon` = mảng mã
//   giai đoạn, rỗng = không lọc). Số trong hộp tính trên tập CHƯA áp lọc cột này — áp vào thì các
//   checkpoint chưa tích biến mất, không chọn thêm được nữa.
function ThDangO({ th, dong, tong, chon = [], onChon, rowSpan, nhan = 'Đang ở' }) {
  const [ghim, setGhim] = useState(false);      // bấm = GHIM mở (để rê chuột xuống đọc / cuộn danh sách)
  const [hover, setHover] = useState(false);    // rê chuột = xem nhanh
  // ⚠ Bấm để ĐÓNG trong khi con trỏ vẫn nằm trên header thì `hover` còn true ⇒ hộp KHÔNG chịu đóng,
  //   người dùng bấm mãi không được. Cờ này chặn hover cho tới khi rê chuột ra chỗ khác.
  const [chanHover, setChanHover] = useState(false);
  const neo = useRef(null);
  const hop = useRef(null);
  const [viTri, setViTri] = useState(null);
  const hien = ghim || (hover && !chanHover);

  useLayoutEffect(() => {
    if (!hien || !neo.current) { setViTri(null); return; }
    const r = neo.current.getBoundingClientRect();
    // Kẹp mép phải để hộp không tràn ra ngoài màn hình (cột này nằm giữa bảng rất rộng).
    setViTri({ top: r.bottom + 6, left: Math.max(8, Math.min(r.left, window.innerWidth - 268)) });
  }, [hien, dong]);

  // Đang GHIM thì bấm ra ngoài mới đóng (hover tự đóng nên không cần).
  useEffect(() => {
    if (!ghim) return undefined;
    const ngoai = (e) => {
      if (neo.current?.contains(e.target) || hop.current?.contains(e.target)) return;
      setGhim(false);
    };
    document.addEventListener('mousedown', ngoai);
    return () => document.removeEventListener('mousedown', ngoai);
  }, [ghim]);

  return (
    <th className={`${th} text-left`} rowSpan={rowSpan}>
      <button ref={neo} type="button"
        onClick={() => { if (hien) { setGhim(false); setChanHover(true); } else { setGhim(true); } }}
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => { setHover(false); setChanHover(false); }}
        title="Xem số phần in ở từng checkpoint"
        className="inline-flex items-center gap-1 font-semibold text-ink-soft underline decoration-dotted underline-offset-4 hover:text-primary">
        {nhan}{chon.length > 0 && <span className="ml-0.5 rounded-full bg-primary px-1.5 text-[10px] font-bold text-white no-underline">{chon.length}</span>}
        <Icon name="chevron-down" size={13} className={hien ? 'rotate-180 transition-transform' : 'transition-transform'} />
      </button>
      {hien && viTri && (
        <div ref={hop} style={{ top: viTri.top, left: viTri.left }}
          className="fixed z-[60] w-[260px] rounded-control border border-line bg-surface p-3 shadow-card-hover">
          <div className="mb-2 text-xs font-semibold text-ink">Phần in đang ở checkpoint</div>
          {dong.length === 0 ? (
            <div className="text-xs text-ink-soft">Không có dòng nào.</div>
          ) : (
            <>
              <div className="max-h-[46vh] space-y-1 overflow-auto">
                {dong.map((d) => {
                  const tich = chon.includes(d.ma);
                  return (
                    <label key={d.ma} className="flex cursor-pointer items-baseline justify-between gap-3 rounded px-1 py-0.5 text-xs hover:bg-surface-muted">
                      <span className="flex min-w-0 items-baseline gap-1.5">
                        <input type="checkbox" className="translate-y-0.5" checked={tich}
                          onChange={() => onChon && onChon(tich ? chon.filter((x) => x !== d.ma) : [...chon, d.ma])} />
                        <span className={`break-words ${tich ? 'font-semibold text-ink' : 'text-ink-soft'}`}>{d.ten}</span>
                      </span>
                      <b className="shrink-0 tabular-nums text-ink">{fmtNum(d.so)}</b>
                    </label>
                  );
                })}
              </div>
              {/* Tổng ở đây = "Tổng phần" trên đầu modal (cùng cách đếm DISTINCT phần in) ⇒ 2 con số
                  tự kiểm chéo nhau, lệch là biết có chỗ sai ngay. */}
              <div className="mt-2 flex items-baseline justify-between gap-3 border-t border-line pt-2 text-xs">
                <span className="font-medium text-ink">Tổng phần in</span>
                <b className="tabular-nums text-primary">{fmtNum(tong)}</b>
              </div>
            </>
          )}
          <div className="mt-1.5 flex items-start justify-between gap-2 text-[11px] leading-snug text-ink-soft">
            <span>Tích để lọc bảng theo checkpoint. Đếm theo phần in (1 phần in release nhiều lần vẫn tính 1).</span>
            {chon.length > 0 && (
              <button type="button" className="shrink-0 font-semibold text-primary hover:underline" onClick={() => onChon && onChon([])}>Bỏ lọc</button>
            )}
          </div>
        </div>
      )}
    </th>
  );
}

// Modal "Danh sách release" theo ngày kế hoạch — bảng bám form + Xuất Excel + In A4.
export default function ReleaseListModal({ open, onClose }) {
  const { toast, show } = useToast();
  const [date, setDate] = useState(tomorrowStr);
  const [items, setItems] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(false);
  // '' = tat ca | 'MAY'/'BAN'... | 'KHU:<key>' (chia nho chuyen Ban)
  const [chip, setChip] = useState('');
  const [q, setQ] = useState('');            // o tim 1-o
  const [filters, setFilters] = useState({}); // panel loc tung truong
  const [moLoc, setMoLoc] = useState(false);
  const [locDangO, setLocDangO] = useState([]); // lọc cột "Đang ở" — mảng mã giai đoạn, rỗng = không lọc
  // Lọc theo GIỜ KẾ HOẠCH của lệnh: '' tất cả | 'CO' đủ giờ BĐ + KT | 'KHONG' thiếu giờ (`cotChecklistRelease.hopLocGio`).
  const [locGio, setLocGio] = useState('');
  // Ô CA (26/10/2026, người dùng: "chọn ngày rồi chọn ca") — ca chứa GIỜ BẮT ĐẦU KH của lệnh (`ca_kh`, backend dựng theo
  //   cùng luật `Ngayca` gửi ERP: loại ca tuần × loại chuyền). '' = mọi ca; lệnh chưa có giờ BĐ KH không thuộc ca nào.
  const [locCa, setLocCa] = useState('');
  const hopCa = useCallback((r) => !locCa || r.ca_kh === locCa, [locCa]);
  // CHE DO NGAY: 'KE_HOACH' (ngay hang len chuyen - de in phieu release) | 'RELEASE' (ngay bam
  // Release 1). Dung 'RELEASE' thi chip "Tat ca" khop dung voi sidebar "Da hoan thanh" cua Release 1.
  const [mode, setMode] = useState('KE_HOACH');
  // Dòng đang tra cứu → SidePanel "phần in này giờ đang ở đâu + hành trình".
  const [traCuu, setTraCuu] = useState(null);
  const [inLsxOpen, setInLsxOpen] = useState(false); // modal chọn chuyền → in LỆNH SẢN XUẤT (A5)
  // CHỌN NHIỀU LỆNH ĐỂ SỬA KẾ HOẠCH CÙNG LÚC (17/12/2026) — ô tích ở đầu mỗi khối đợt SX (kế hoạch nằm ở LỆNH). Cùng điều kiện nút
  //   "Sửa kế hoạch" ở sidebar: quyền Release 1/2, lệnh sống, không phải dòng kế hoạch gốc đã gộp (`ma_lenh_chay`).
  const { can } = usePermissions();
  const coQuyenSuaKh = can('RELEASE1', 'RELEASE2');
  const duocChon = useCallback((r) => coQuyenSuaKh && !!r.lenh_id && r.lenh_trang_thai !== 'HUY' && !r.ma_lenh_chay, [coQuyenSuaKh]);
  const [chon, setChon] = useState(() => new Set());
  const [suaNhieu, setSuaNhieu] = useState(null); // ảnh chụp các lệnh đã chọn lúc mở modal sửa

  const load = useCallback(async () => {
    if (!open) return;
    setLoading(true);
    try {
      const r = await getReleaseList(date, mode);
      setItems((r.data.items || []).map(themChuyenTim));
      setMeta(r.data.meta || null);
    } catch (e) {
      show(e.message || 'Lỗi tải danh sách release', 'error');
      setItems([]); setMeta(null);
    } finally {
      setLoading(false);
    }
  }, [open, date, mode, show]);

  useEffect(() => { load(); }, [load]);
  // Tải lại / đổi ngày ⇒ bỏ lệnh đã chọn không còn trong danh sách.
  useEffect(() => {
    setChon((cu) => {
      if (!cu.size) return cu;
      const con = new Set(items.filter(duocChon).map((r) => r.lenh_id));
      const moi = new Set([...cu].filter((id) => con.has(id)));
      return moi.size === cu.size ? cu : moi;
    });
  }, [items, duocChon]);

  // Loc theo chip (loai chuyen / khu Ban) - dung chung luat voi Theo doi chuyen & Test Run,
  // roi loc tiep theo o tim 1-o + panel loc tung truong (ket hop AND).
  const chipItems = useMemo(() => items.filter((r) => hopChipChuyen(r, chip)), [items, chip]);
  // ⚠ `gopTheoLenh` gắn `_stt`/`_dau`/`_span` để STT đếm theo ĐỢT SX và ô mức lệnh hợp nhất bằng
  //   rowSpan. Phải gọi SAU khi lọc — span tính trên tập ĐANG HIỂN THỊ (xem ghi chú trong helper).
  const hopDangO = useCallback(
    (r) => !locDangO.length || locDangO.includes(r.giai_doan_hien_tai || '_KHAC'), [locDangO]);
  // Tập TRƯỚC khi áp lọc cột "Đang ở" — nguồn số đếm của hộp chọn checkpoint.
  const truocDangO = useMemo(
    () => filterRows(chipItems, filters, FILTER_FIELDS).filter((r) => khopNhieu(oTimCols(r), q) && hopLocGio(r, locGio) && hopCa(r)),
    [chipItems, filters, q, locGio, hopCa]
  );
  const viewItems = useMemo(() => gopTheoLenh(truocDangO.filter(hopDangO)), [truocDangO, hopDangO]);
  // So dem tren chip tinh tren tap DA qua o tim + bo loc (chip chi la 1 chieu loc khac) => bam chip
  // nao cung thay dung so dong se hien ra.
  const counts = useMemo(
    () => demChip(filterRows(items, filters, FILTER_FIELDS)
      .filter((r) => khopNhieu(oTimCols(r), q) && hopLocGio(r, locGio) && hopCa(r)).filter(hopDangO)),
    [items, filters, q, locGio, hopDangO, hopCa]
  );
  // Số dòng theo từng lựa chọn "có giờ" — tính trên tập đã qua chip + ô tìm + bộ lọc (chưa áp chính lọc giờ).
  const demGio = useMemo(() => {
    const ds = filterRows(chipItems, filters, FILTER_FIELDS).filter((r) => khopNhieu(oTimCols(r), q) && hopCa(r)).filter(hopDangO);
    return { '': ds.length, CO: ds.filter((r) => hopLocGio(r, 'CO')).length, KHONG: ds.filter((r) => hopLocGio(r, 'KHONG')).length };
  }, [chipItems, filters, q, hopDangO, hopCa]);
  // Số dòng mỗi ca — trên tập đã qua chip + ô tìm + bộ lọc + lọc giờ (chưa áp chính ô ca).
  const demCa = useMemo(() => {
    const ds = filterRows(chipItems, filters, FILTER_FIELDS).filter((r) => khopNhieu(oTimCols(r), q) && hopLocGio(r, locGio)).filter(hopDangO);
    const m = { '': ds.length };
    ds.forEach((r) => { if (r.ca_kh) m[r.ca_kh] = (m[r.ca_kh] || 0) + 1; });
    return m;
  }, [chipItems, filters, q, locGio, hopDangO]);
  const soLoc = Object.values(filters).filter((v) => (v || '').trim()).length + (q.trim() ? 1 : 0);
  const dangLoc = !!chip || soLoc > 0 || locDangO.length > 0 || !!locGio || !!locCa;
  // Cac so tong phai tinh LAI theo tap DANG XEM, khong dung `meta` cua server: neu khong thi bam chip
  // loc con 3 dong ma van hien "Tong phan 49" - hai con so da nhau ngay tren cung mot man.
  const metaXem = useMemo(() => {
    if (!meta) return null;
    if (!dangLoc) return meta;
    const uniq = (k) => new Set(viewItems.map((r) => r[k]).filter(Boolean)).size;
    return {
      ...meta,
      tong_don: uniq('ma_don_hang'), tong_ma: uniq('ma_hang'), tong_phan: uniq('ma_phan'),
      so_lenh: uniq('lenh_id'),
      // ⚠ Cộng `sl_release_phan` (đã tách theo phần in), KHÔNG cộng `so_luong_release` — lệnh gom set
      //   ra nhiều dòng nên cộng số của LỆNH sẽ đếm trùng.
      sl_release: viewItems.reduce((acc, r) => acc + (Number(r.sl_release_phan) || 0), 0),
    };
  }, [meta, dangLoc, viewItems]);

  // Ô tích "chọn tất cả" = mọi lệnh chọn được trong tập ĐANG XEM.
  const lenhXemChon = useMemo(() => [...new Set(viewItems.filter(duocChon).map((r) => r.lenh_id))], [viewItems, duocChon]);
  const daChonHet = lenhXemChon.length > 0 && lenhXemChon.every((id) => chon.has(id));
  const tichLenh = (id) => setChon((cu) => { const m = new Set(cu); if (m.has(id)) m.delete(id); else m.add(id); return m; });
  const tichTatCa = () => setChon((cu) => {
    const m = new Set(cu);
    if (daChonHet) lenhXemChon.forEach((id) => m.delete(id)); else lenhXemChon.forEach((id) => m.add(id));
    return m;
  });
  const moSuaNhieu = () => {
    const theoLenh = new Map();
    items.forEach((r) => {
      if (!chon.has(r.lenh_id) || !duocChon(r)) return;
      if (!theoLenh.has(r.lenh_id)) {
        theoLenh.set(r.lenh_id, { lenh_id: r.lenh_id, ma_lenh_san_xuat: r.ma_lenh_san_xuat, lenh_trang_thai: r.lenh_trang_thai, rows: [] });
      }
      theoLenh.get(r.lenh_id).rows.push(r);
    });
    setSuaNhieu([...theoLenh.values()]);
  };

  // Tổng DOANH THU (Σ đơn giá × SL release từng dòng) — luôn tính trên tập ĐANG XEM (cùng luật với BE).
  const tongDt = useMemo(() => tongDoanhThuRelease(viewItems), [viewItems]);

  // Số phần in ở từng checkpoint — tính trên tập ĐANG XEM để khớp với bảng + "Tổng phần" ở đầu modal.
  const bangGiaiDoan = useMemo(() => demGiaiDoan(truocDangO), [truocDangO]);

  const th = 'px-2 py-2 text-xs font-semibold text-ink-soft whitespace-nowrap border border-line/70';
  // `align-top` để hàng có ô xuống dòng vẫn thẳng lối (và ô hợp nhất rowSpan bám đỉnh khối đợt SX).
  const td = 'px-2 py-1.5 align-top whitespace-nowrap border-x border-line/40';

  // BẢNG THEO MẪU "BẢNG CHECKLIST RELEASE" (06/10/2026) — bộ cột dùng chung với Excel (`cotChecklistRelease`).
  const { tren: tieuDeTren, duoi: tieuDeDuoi } = dongTieuDe(COT_CHECKLIST);
  const tieuDe = tieuDeChecklist(chip, date, mode);
  const soCot = COT_CHECKLIST.length + 1; // + ô tích chọn lệnh
  const oSo = (v, dam) => (v === '' || v == null ? '' : <span className={dam ? 'font-semibold text-primary' : ''}>{fmtNum(v)}</span>);
  const oKiem = (v) => (v ? <span className={v === 'OK' ? 'font-semibold text-success' : 'text-ink-soft'}>{v}</span> : '');
  // Nội dung ô theo cột — cột không khai ở đây hiện thẳng `value(r)`.
  const noiDung = (c, r) => {
    const v = c.value(r);
    switch (c.key) {
      case 'tt': return <span className="font-medium text-ink-soft">{v}</span>;
      case 'chuyen': return (
        <>
          <OChu v={v} rong="7rem" />
          {r._span > 1 && (
            <div className="mt-0.5">
              <span className="rounded-full bg-primary-wash px-1.5 py-0.5 text-[10px] font-medium text-primary">gom set {r._span} phần in</span>
            </div>
          )}
          {nhanChayChung(r) && (
            <div className="mt-0.5" title={nhanChayChung(r)}>
              <span className="rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
                {r.ma_lenh_chay ? `chạy chung ${r.ma_lenh_chay}` : `chạy chung ${(r.chay_chung || []).length} KH`}
              </span>
            </div>
          )}
        </>
      );
      case 'khach': return <OChu v={v} rong="4.5rem" />;
      case 'po': return <OChu v={v} rong="10rem" toiThieu="7.5rem" />;
      // Code phần không có trên mẫu giấy nhưng là định danh để tra — để dòng nhỏ dưới Tên hàng (không thêm cột).
      case 'ten_hang': return (
        <>
          <OChu v={v} rong="18rem" toiThieu="12rem" />
          {r.ma_phan && <div className="mt-0.5 whitespace-normal break-words text-[11px] text-ink-soft" style={{ maxWidth: '18rem' }}>{r.ma_phan}</div>}
        </>
      );
      case 'mau_vai': return <OChu v={v} rong="10rem" />;
      case 'kich_vai': case 'kich_phim': return <OChu v={v} rong="7rem" />;
      case 'tho_in': return <OChu v={v} rong="9rem" />;
      case 'trang_thai': return (
        // Nhãn dài nhất là "Gia công (chờ chuyển OQC)" ⇒ cho pill XUỐNG DÒNG thay vì kéo phình cả cột.
        <Badge tone={r.giai_doan_hien_tai === 'DA_GIAO' ? 'success' : 'info'} className="max-w-[8.5rem] whitespace-normal break-words">
          {v || '—'}
        </Badge>
      );
      case 'kt_khuon': case 'kt_muc': case 'kt_test': return oKiem(v);
      case 'sl_release': return oSo(v, true);
      // Doanh thu = đơn giá (ERP `Dongia`) × SL Release của dòng; rê chuột xem phép tính + tách Giá in / Giá ép / Giá in kiếng.
      case 'doanh_thu': return v === '' ? '' : (
        <span title={`Đơn giá ${fmtGia(r.don_gia)} × SL release ${fmtNum(slReleaseDong(r))} · Giá in ${fmtGia(r.gia_in) || '—'} · Giá ép ${fmtGia(r.gia_ep) || '—'} · Giá in kiếng ${fmtGia(r.gia_in_kieng) || '—'}`}>
          {fmtGia(v)}
        </span>
      );
      default: return c.num ? oSo(v) : v;
    }
  };
  const canhCot = (c) => (c.num ? 'text-right tabular-nums' : ['gio_bd', 'gio_kt', 'han_ht', 'han_giao', 'kt_khuon', 'kt_muc', 'kt_test', 'tinh_chat_in'].includes(c.key) ? 'text-center tabular-nums' : '');

  return (
    /* `size="full"` + `lapDay`: bảng 18 cột nên cần gần trọn bề ngang, và modal LUÔN cao hết mức để
       CHỈ BẢNG cuộn (đầu modal đứng yên) — trước đây vừa cuộn modal vừa cuộn bảng, thao tác rất rối. */
    <Modal open={open} onClose={onClose} size="full" lapDay title={`Danh sách release ${fmtDMY(date)}`}>
      {/* KHỐI ĐẦU (ngày · nút · số tổng · ô tìm · bộ lọc · chip) — `shrink-0` để không bị bảng ép co lại;
          phần chiều cao còn lại dành hết cho bảng. */}
      <div className="shrink-0">
      {/* HÀNG 1 — gọn 1 dòng: [Ngày] [toggle chế độ ngày] ....... [Xuất Excel] [In].
          ⚠ Các số tổng ĐÃ TÁCH xuống hàng riêng: để chung hàng thì nó chiếm hết chỗ, đẩy 2 nút xuống
          dòng dưới và đầu modal trông rối. */}
      <div className="mb-2 flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm">
          <span className="text-ink-soft">{mode === 'RELEASE' ? 'Ngày release' : 'Ngày kế hoạch'}</span>
          <NgayInput value={date} onChange={(e) => setDate(e.target.value)}
            className="h-9 rounded-input border border-line px-3 text-sm focus:border-primary focus:outline-none" />
        </label>
        <label className="flex items-center gap-2 text-sm" title="Ca chứa giờ bắt đầu kế hoạch của lệnh (theo cài đặt ca của tuần)">
          <span className="text-ink-soft">Ca</span>
          <select value={locCa} onChange={(e) => setLocCa(e.target.value)} aria-label="Lọc theo ca kế hoạch"
            className="h-9 rounded-input border border-line bg-surface px-2 text-sm focus:border-primary focus:outline-none">
            <option value="">Mọi ca ({fmtNum(demCa[''] || 0)})</option>
            {CA_LOC.map((c) => <option key={c} value={c}>{c} ({fmtNum(demCa[c] || 0)})</option>)}
          </select>
        </label>
        {/* 2 CHẾ ĐỘ NGÀY — 2 câu hỏi khác nhau, đừng lẫn:
            · Ngày kế hoạch = hàng LÊN CHUYỀN ngày đó (dùng in phiếu release cho xưởng)
            · Ngày release  = ngày BẤM Release 1 ⇒ khớp sidebar "Đã hoàn thành" của màn Release 1 */}
        <div className="flex items-center gap-1 rounded-control border border-line p-0.5">
          {[['KE_HOACH', 'Theo ngày kế hoạch'], ['RELEASE', 'Theo ngày release']].map(([m, nhan]) => (
            <button key={m} type="button" onClick={() => setMode(m)}
              className={`rounded-[10px] px-2.5 py-1 text-xs font-medium ${mode === m ? 'bg-primary text-white' : 'text-ink-soft hover:bg-surface-muted'}`}>
              {nhan}
            </button>
          ))}
        </div>
        {/* `ml-auto` đẩy 2 nút sang mép PHẢI của CHÍNH hàng này */}
        <div className="flex items-center gap-2 max-sm:w-full max-sm:[&>*]:flex-1 max-sm:[&>*]:whitespace-nowrap max-sm:[&>*]:px-2 sm:ml-auto">
          {coQuyenSuaKh && (
            <Button variant="secondary" icon="edit" disabled={!chon.size} onClick={moSuaNhieu}
              title={chon.size ? '' : 'Tích ô đầu dòng để chọn các lệnh cần sửa kế hoạch'}>
              Sửa kế hoạch{chon.size ? ` (${chon.size})` : ''}
            </Button>
          )}
          <Button chiXemOk variant="secondary" icon="download" disabled={!viewItems.length}
            onClick={() => exportReleaseListExcel(viewItems, metaXem, { chip })}>Xuất Excel</Button>
          <Button icon="printer" disabled={!viewItems.length}
            onClick={() => printReleaseList(viewItems, metaXem)}>In</Button>
          {/* LỆNH SẢN XUẤT theo CHUYỀN (A5) — chọn chuyền trong modal; lấy `chipItems` (đủ dòng của chuyền, bỏ
              qua ô tìm/bộ lọc trường) để lệnh của 1 chuyền không bị in thiếu. */}
          <Button chiXemOk variant="secondary" icon="printer" disabled={!chipItems.length}
            onClick={() => setInLsxOpen(true)}>In lệnh SX</Button>
        </div>
      </div>

      {/* HÀNG 2 — các số tổng */}
      {metaXem && (
        <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-soft">
          <span>Tổng đơn <b className="text-ink">{fmtNum(metaXem.tong_don)}</b></span>
          <span>Tổng mã <b className="text-ink">{fmtNum(metaXem.tong_ma)}</b></span>
          <span>Tổng phần <b className="text-ink">{fmtNum(metaXem.tong_phan)}</b></span>
          <span>SL release <b className="text-ink">{fmtNum(metaXem.sl_release)}</b></span>
          <span title="Σ doanh thu (đơn giá × SL release) của các dòng đang xem">
            Tổng doanh thu <b className="text-ink">{fmtGia(tongDt.tong_doanh_thu) || '0'}</b>
            {tongDt.so_thieu_gia > 0 && (
              <span className="text-warning"> · {fmtNum(tongDt.so_thieu_gia)} phần chưa có giá</span>
            )}
          </span>
          {/* Đơn vị điều hành là ĐỢT SX ⇒ để nó lên trước; số dòng phần in chỉ là phụ đề. */}
          <span className="text-ink">
            <b>{fmtNum(demLenh(viewItems))}</b> đợt SX
            {dangLoc ? <span className="text-ink-soft">/{metaXem.so_lenh}</span> : ''}
            <span className="text-ink-soft"> · {viewItems.length} dòng phần in</span>
          </span>
        </div>
      )}

      {/* Ô tìm 1-ô + panel lọc từng trường (kết hợp AND với nhau và với chip loại chuyền) */}
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[14rem] flex-1">
          <Icon name="search" size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft" />
          <input value={q} onChange={(e) => setQ(e.target.value)}
            placeholder="Tìm chuyền, khách, đơn, mã hàng, code phần, màu, kích, mã LSX..."
            className="h-10 w-full rounded-input border border-line bg-surface pl-9 pr-8 text-base md:text-sm outline-none focus:border-primary" />
          {q && (
            <button onClick={() => setQ('')} aria-label="Xóa tìm kiếm"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-soft hover:text-danger">
              <Icon name="x" size={14} />
            </button>
          )}
        </div>
        {/* LỌC GIỜ KẾ HOẠCH — lệnh đã nhập đủ giờ bắt đầu + kết thúc lúc làm kế hoạch hay chưa. */}
        <div className="flex items-center gap-1 rounded-control border border-line p-0.5" title="Lọc theo giờ bắt đầu + kết thúc kế hoạch của lệnh">
          {LOC_GIO.map(([m, nhan]) => (
            <button key={m || 'ALL'} type="button" onClick={() => setLocGio(m)}
              className={`rounded-[10px] px-2.5 py-1 text-xs font-medium ${locGio === m ? 'bg-primary text-white' : 'text-ink-soft hover:bg-surface-muted'}`}>
              {nhan} <span className={locGio === m ? 'opacity-80' : 'text-ink-soft'}>({fmtNum(demGio[m] || 0)})</span>
            </button>
          ))}
        </div>
        <FilterToggle open={moLoc} count={soLoc} onClick={() => setMoLoc((v) => !v)} />
      </div>
      <FieldFilters fields={FILTER_FIELDS} values={filters} open={moLoc}
        onField={(k, v) => setFilters((s) => ({ ...s, [k]: v }))}
        onClear={() => { setFilters({}); setQ(''); }} />

      <ChipTabs tabs={LOAI_TABS} value={chip} counts={counts} onChange={setChip} />
      </div>

      {/* VÙNG CUỘN DUY NHẤT — `flex-1 min-h-0` ăn hết chiều cao còn lại của modal.
          ⚠ `min-h-0` BẮT BUỘC: mặc định flex item có `min-height:auto` nên bảng dài sẽ đẩy phồng
          khối này ra ngoài modal thay vì cuộn bên trong. */}
      {/* Tiêu đề như mẫu giấy — phần NGÀY tô đỏ; theo chip đang đứng (vd "IN TAY KHU A"). */}
      <div className="shrink-0 pb-1.5 text-center text-sm font-bold uppercase tracking-wide text-ink">
        {tieuDe.truoc}<span className="text-danger">{tieuDe.ngay}</span>
      </div>
      <div className={`${BANG_MODAL} overflow-auto rounded-control border border-line`}>
        <table className="w-full border-collapse text-sm">
          <thead className="sticky top-0 z-10 bg-emerald-50 dark:bg-emerald-950/40">
            <tr>
              <th rowSpan={2} className={`${th} w-8 text-center`}>
                <input type="checkbox" aria-label="Chọn tất cả lệnh đang xem" disabled={!lenhXemChon.length}
                  checked={daChonHet} onChange={tichTatCa} title="Chọn / bỏ chọn mọi lệnh đang xem để sửa kế hoạch" />
              </th>
              {tieuDeTren.map((h) => (h.cot && h.cot.key === 'trang_thai' ? (
                /* TRẠNG THÁI = giai đoạn HIỆN TẠI của phần in (`dominantStageScalar`, cùng dashboard) —
                   hover/bấm ra số phần in TỪNG checkpoint + tích để lọc (cột "Đang ở" cũ). */
                <ThDangO key="trang_thai" th={th} rowSpan={2} nhan="Trạng thái"
                  dong={bangGiaiDoan.dong} tong={bangGiaiDoan.tong} chon={locDangO} onChon={setLocDangO} />
              ) : (
                <th key={h.cot ? h.cot.key : `nhom-${h.tuCot}`} rowSpan={h.rowSpan} colSpan={h.colSpan}
                  className={`${th} text-center ${h.cot && h.cot.num ? 'text-right' : ''} ${h.cot && h.cot.key === 'khach' ? '!whitespace-normal w-16' : ''}`}>
                  {h.nhan}
                </th>
              )))}
            </tr>
            <tr>
              {tieuDeDuoi.map((c) => (
                <th key={c.key} className={`${th} text-center`}>{c.header}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={soCot} className="px-3 py-8 text-center text-ink-soft">Đang tải...</td></tr>
            ) : viewItems.length === 0 ? (
              <tr><td colSpan={soCot} className="px-3 py-8 text-center text-ink-soft">
                {soLoc || locGio || locCa || locDangO.length ? 'Không có dòng nào khớp ô tìm / bộ lọc'
                  : chip ? `Không có đợt sản xuất nào thuộc ${nhanChip(chip)} trong ngày này`
                    : 'Không có đợt sản xuất release cho ngày này'}
              </td></tr>
            ) : viewItems.map((r) => (
              /* SỐ DÒNG ĐẾM THEO ĐỢT SX: các ô ở MỨC LỆNH (STT · Chuyền · SL đã in/giao · Owner ·
                 Giờ BD/KT) chỉ vẽ ở DÒNG ĐẦU của đợt và hợp nhất bằng `rowSpan`; các dòng sau chỉ
                 mang thông tin riêng của phần in. Viền TRÊN chỉ kẻ ở dòng đầu ⇒ nhìn ra ngay 1 đợt SX
                 là 1 khối. `_span`/`_dau`/`_stt` do `gopTheoLenh` gắn (tính trên tập ĐANG HIỂN THỊ). */
              /* Bấm 1 dòng → tra cứu phần in đó: đang ở checkpoint nào + toàn bộ thông tin + hành trình.
                 Đây là đường trả lời câu "release N phần mà Test Run/Release 2 không khớp". */
              <tr key={`${r.lenh_id}-${r.ma_phan}`}
                onClick={() => setTraCuu(r)}
                title="Bấm để xem phần in này đang ở đâu + hành trình"
                className={`cursor-pointer transition hover:bg-surface-muted/50 ${r._dau ? 'border-t border-line/60' : ''}`}>
                {/* Ô MỨC LỆNH (`mucLenh`: TT · Chuyền · SL đã in/giao · Giờ BĐ/KT · Thợ in · Test · sổ cái tem)
                    chỉ vẽ ở DÒNG ĐẦU của đợt và hợp nhất bằng `rowSpan` — tem không lưu phần in nên KHÔNG lặp
                    số ở từng dòng (lặp là có người cộng dồn thành số sai). Ô chữ dùng `OChu`: dài thì XUỐNG
                    DÒNG + thu nhỏ cỡ chữ, KHÔNG cắt "…". */}
                {r._dau && (
                  <td rowSpan={r._span} className={`${td} text-center`} onClick={(e) => e.stopPropagation()}>
                    <input type="checkbox" aria-label={`Chọn lệnh ${r.ma_lenh_san_xuat || ''}`} disabled={!duocChon(r)}
                      checked={chon.has(r.lenh_id)} onChange={() => tichLenh(r.lenh_id)}
                      title={duocChon(r) ? 'Chọn để sửa kế hoạch cùng lúc' : 'Dòng này không sửa kế hoạch ở đây'} />
                  </td>
                )}
                {COT_CHECKLIST.map((c) => {
                  if (c.mucLenh && !r._dau) return null;
                  return (
                    <td key={c.key} rowSpan={c.mucLenh ? r._span : undefined} className={`${td} ${canhCot(c)}`}>
                      {noiDung(c, r)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {/* SidePanel nằm TRÊN modal (Headless UI xếp chồng theo thứ tự mở) nên không cần đóng modal. */}
      <PhanInTraCuuPanel open={!!traCuu} onClose={() => setTraCuu(null)} row={traCuu} show={show}
        onDaSuaKeHoach={() => { setTraCuu(null); load(); }} />
      <SuaKeHoachNhieuModal open={!!suaNhieu} lenhs={suaNhieu} show={show} onClose={() => setSuaNhieu(null)}
        onDone={(ids) => { setChon((cu) => new Set([...cu].filter((id) => !ids.includes(id)))); load(); }} />
      <InLenhSanXuatModal open={inLsxOpen} onClose={() => setInLsxOpen(false)} rows={chipItems}
        onLoi={(m) => show(m, 'error')} />

      <Toast toast={toast} />
    </Modal>
  );
}
