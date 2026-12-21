import { BANG_MODAL } from '../../../utils/bangTrang';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Modal from '../../../components/common/Modal';
import Button from '../../../components/common/Button';
import Icon from '../../../components/common/Icon';
import Spinner from '../../../components/common/Spinner';
import ChipTabs from '../../../components/common/ChipTabs';
import SearchableSelect from '../../../components/common/SearchableSelect';
import Toast from '../../../components/common/Toast';
import useToast from '../../../hooks/useToast';
import useChiXem from '../../../hooks/useChiXem';
import usePermissions from '../../../hooks/usePermissions';
import useSocketReload from '../../../hooks/useSocketReload';
import DateRangePicker from '../../../components/common/DateRangePicker';
import FieldFilters, { FilterToggle, filterRows } from '../../../components/common/FieldFilters';
import { Input } from '../../../components/common/controls';
import { fmtNum, ngayLocalISO } from '../../../utils/format';
import { khopTungTu } from '../../../utils/timKiem';
import {
  getDsReleaseSx, getNhatKyIn, luuDongDsReleaseSx, getChuyenThemDsRelease, luuChuyenThemDsRelease, listChuyen,
} from '../../../services/productionService';
import {
  COT_DS_RELEASE_SX, COT_NHAT_KY_IN, LOC_DS_RELEASE, tieuDeNhom, locDsRelease, tongDsRelease, tongNhatKy, dongTongNhatKy, dongTongDsRelease, tongDong, clDong,
  ganTruongLoc, chuoiTim, COT_TONG_CHUYEN, tongTheoChuyen, maChuyenKhDong, kiemTraInBs, demChipRelease,
} from '../utils/dsReleaseSx';
import { LOAI_TABS, hopChipChuyen, nhanChip } from '../../../utils/khuChuyen';
import exportDsReleaseSx from '../utils/exportDsReleaseSx';

// ─────────────────────────────────────────────────────────────────────────────
// DANH SÁCH RELEASE CỦA SẢN XUẤT (26/10/2026, người dùng gửi mẫu "DANH SÁCH RELEASE BÀN 10/26/2026") — nút ở màn
// *Xác nhận chạy*. Theo khoảng NGÀY SẢN XUẤT của tem = ngày trong MÃ NGÀY CA (ca trước / ca sau — backend
//   `utils/ngaySxTem.js`, cùng luật Báo cáo sản xuất): lệnh có tem gốc thuộc khoảng (SL IN = tem trong kỳ, SL ĐÃ IN = trước kỳ).
//   · Nút chuyển **Danh sách release / Nhật ký in** — Nhật ký in = 1 dòng / tem in trong kỳ, cột theo mẫu ERP "DANH SÁCH
//     NHẬT KÝ IN" (`COT_NHAT_KY_IN`). Chip khu, chuyền thêm, ô tìm, bộ lọc áp CHUNG cho cả hai.
//   · Ô tìm (không dấu, khớp từng từ) + Bộ lọc trường (Code phần · Khách · Đơn/PO · Mã hàng · Màu · Chuyền · Thợ · Lệnh).
//   · Chip KHU / loại chuyền (`LOAI_TABS`) + "Thêm chuyền" vào khu đang xem (vd khu Máy thêm Bàn 10A) — danh sách chuyền
//     thêm LƯU RIÊNG từng người theo từng chip (`/production/ds-release/chuyen-them`), lần sau mở là có; bấm ✕ để bỏ.
//   · DM + TEST và Ghi chú NHẬP TAY ngay trên bảng (lưu khi rời ô, theo lệnh × phần in). Tổng = SL IN + vải hư + vải
//     thiếu + DM+TEST · CL = Tổng − SL release.
//   · Excel = đúng các dòng đang hiện (kể cả chuyền thêm) — `exportDsReleaseSx` (+ ô vàng IN SL · IN BS · CTY · KH và sheet
//     "Tổng theo chuyền", 25/11/2026). Lọc Ca (HC · C1 · C2 · C3 · D1 · D2) cạnh ô Ngày ca — áp cả 2 chế độ.
// ─────────────────────────────────────────────────────────────────────────────

const ngayHien = (iso) => String(iso || '').split('-').reverse().join('/');
// LỌC CA (25/11/2026, người dùng: "bộ lọc cho thêm theo ngày ca / ca"): mã ca của tem = 2 ký tự cuối mã ngày ca. Chọn nhiều,
//   không chọn = mọi ca. Lọc ở backend (`production/dsReleaseSx` — SL IN / bổ sung / vải theo ngày + ca; CL vẫn của cả lệnh).
const CA_TEM = ['HC', 'C1', 'C2', 'C3', 'D1', 'D2'];
// TỔNG THEO CHUYỀN (26/11/2026, người dùng: "cho thêm nút chuyển đổi để qua được cái bảng trong sheet Tổng theo chuyền") =
//   chính sheet 2 của Excel (`tongTheoChuyen` / `COT_TONG_CHUYEN`) trên ĐÚNG các dòng Danh sách release đang hiện (chip khu,
//   chuyền thêm, ô tìm, bộ lọc, ca) — dùng chung dữ liệu với Danh sách release.
const CHE_DO = [
  { v: 'RELEASE', label: 'Danh sách release' },
  { v: 'CHUYEN', label: 'Tổng theo chuyền' },
  { v: 'NHAT_KY', label: 'Nhật ký in' },
];
// Chú thích ô (rê chuột): `tip` của cột, hoặc phần do script hệ thống tạo, không thì chính giá trị.
const tieuDeO = (c, r) => {
  if (c.ht && c.ht(r) > 0) {
    return `${c.value(r)} — trong đó ${c.ht(r)} pcs do script hệ thống "chạy đến giao" ghi (tem HT-), không phải tem in thật`;
  }
  return c.tip ? c.tip(r) : String(c.value(r) ?? '');
};
const docLs = (k, md) => { try { return localStorage.getItem(k) || md; } catch { return md; } };
const ghiLs = (k, v) => { try { localStorage.setItem(k, v); } catch { /* bỏ qua */ } };

// Ô nhập tay — giữ chữ đang gõ, lưu khi rời ô / Enter nếu khác giá trị cũ.
function ONhap({ giaTri, kieu, onLuu, khoa }) {
  const [v, setV] = useState(giaTri == null ? '' : String(giaTri));
  useEffect(() => { setV(giaTri == null ? '' : String(giaTri)); }, [giaTri]);
  const luu = () => { if (v.trim() !== (giaTri == null ? '' : String(giaTri))) onLuu(v.trim()); };
  return (
    <input value={v} disabled={khoa} onChange={(e) => setV(kieu === 'so' ? e.target.value.replace(/[^\d]/g, '') : e.target.value)}
      onBlur={luu} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
      inputMode={kieu === 'so' ? 'numeric' : undefined}
      className={`w-full rounded border border-line bg-surface px-1.5 py-1 text-xs outline-none focus:border-primary disabled:bg-surface-muted ${kieu === 'so' ? 'text-right tabular-nums' : ''}`} />
  );
}

export default function DsReleaseSxModal({ open, onClose }) {
  const { toast, show } = useToast();
  const chiXem = useChiXem();
  const { can } = usePermissions();
  const ghiDuoc = !chiXem && can('PROD_RUN');
  // Khoảng NGÀY SẢN XUẤT (ngày ca của tem) — mặc định hôm nay; chỉ chọn 1 ngày (chưa có "đến") ⇒ đúng ngày đó.
  const [khoang, setKhoang] = useState(() => { const h = ngayLocalISO(new Date()); return { from: h, to: h }; });
  const ngay = khoang.from || ngayLocalISO(new Date());
  const denNgay = khoang.to || ngay;
  const [dsCa, setDsCa] = useState([]);            // mã ca đang lọc (rỗng = mọi ca)
  const khoaCa = dsCa.join(',');
  const doiCa = (c) => setDsCa((ds) => (ds.includes(c) ? ds.filter((x) => x !== c) : CA_TEM.filter((x) => x === c || ds.includes(x))));
  const [cheDo, setCheDo] = useState(() => docLs('dsrsx.cheDo', 'RELEASE'));
  const nhatKy = cheDo === 'NHAT_KY';
  const theoChuyen = cheDo === 'CHUYEN';
  const [items, setItems] = useState([]);          // Danh sách release (lệnh × phần in)
  const [tems, setTems] = useState([]);            // Nhật ký in (tem)
  const [dangTai, setDangTai] = useState(false);
  const [chip, setChip] = useState(() => docLs('dsrsx.chip', 'MAY'));
  const [them, setThem] = useState([]);            // mã chuyền thêm vào khu đang xem
  const [dsChuyen, setDsChuyen] = useState([]);
  const [dangXuat, setDangXuat] = useState(false);
  const [tim, setTim] = useState('');
  const [loc, setLoc] = useState({});
  const [moLoc, setMoLoc] = useState(false);
  // Thu gọn phần lọc (26/11/2026) — nhớ theo máy (màn nhỏ bật 1 lần là lần sau mở vẫn gọn).
  const [thuGon, setThuGon] = useState(() => docLs('dsrsx.thuGon', '') === '1');
  const doiThuGon = () => setThuGon((v) => { ghiLs('dsrsx.thuGon', v ? '' : '1'); return !v; });

  // `beCu` (26/11/2026): backend trả về KHÔNG có `ca` ⇒ máy chủ chạy bản trước 25/11 — chưa lọc được ca, chưa có số bổ sung
  //   (FE hiện 0) ⇒ báo rõ thay vì để người dùng tưởng số 0 là thật.
  const [beCu, setBeCu] = useState(false);
  // Mỗi lượt tải 1 số thứ tự — bấm ca / ngày liên tục thì CHỈ lượt mới nhất được ghi dữ liệu + tắt "Đang tải" (lượt cũ về sau
  //   không đè kết quả mới).
  const luotTai = useRef(0);

  // Chỉ tải nguồn của chế độ đang xem (Nhật ký in tải khi bấm sang).
  const tai = useCallback(async (ngam = false) => {
    if (!open) return;
    const luot = ++luotTai.current;
    if (!ngam) setDangTai(true);
    try {
      const ca = khoaCa ? khoaCa.split(',') : [];
      const r = nhatKy ? await getNhatKyIn(ngay, denNgay, ca) : await getDsReleaseSx(ngay, denNgay, ca);
      if (luot !== luotTai.current) return;
      const ds = ((r.data && r.data.items) || []).map(ganTruongLoc);
      if (nhatKy) setTems(ds); else setItems(ds);
      setBeCu(!Array.isArray(r.data && r.data.ca));
    } catch (e) {
      if (!ngam && luot === luotTai.current) show(e.message || (nhatKy ? 'Không tải được nhật ký in' : 'Không tải được danh sách release'), 'error');
    } finally { if (luot === luotTai.current) setDangTai(false); }
  }, [open, ngay, denNgay, khoaCa, nhatKy, show]);
  useEffect(() => { tai(); }, [tai]);
  useSocketReload(['production:updated'], () => { if (open) tai(true); }, 1500);

  useEffect(() => {
    if (!open) return;
    listChuyen().then((r) => setDsChuyen((r.data || []).filter((c) => c.ma_loai_chuyen !== 'GIA_CONG'))).catch(() => setDsChuyen([]));
  }, [open]);
  // Chuyền thêm đã lưu của khu đang chọn.
  useEffect(() => {
    if (!open) return;
    getChuyenThemDsRelease(chip).then((r) => setThem(r.data || [])).catch(() => setThem([]));
  }, [open, chip]);

  const doiChip = (v) => { setChip(v); ghiLs('dsrsx.chip', v); };
  const doiCheDo = (v) => { setCheDo(v); ghiLs('dsrsx.cheDo', v); };
  const luuThem = async (ds) => {
    setThem(ds);
    try { await luuChuyenThemDsRelease(chip, ds); } catch (e) { show(e.message || 'Không lưu được chuyền thêm', 'error'); }
  };

  // Ô tìm + bộ lọc trường — áp chung 2 chế độ; số trên chip tính SAU tìm/lọc (chip không tự áp chính nó).
  const nguon = nhatKy ? tems : items;
  const locTim = useCallback((ds) => {
    const t = tim.trim();
    return filterRows(t ? ds.filter((r) => khopTungTu(chuoiTim(r), t)) : ds, loc, LOC_DS_RELEASE);
  }, [tim, loc]);
  const daLoc = useMemo(() => locTim(nguon), [locTim, nguon]);
  // Xem 1 khu ⇒ lệnh in ở nhiều chuyền chỉ tính phần in của chuyền thuộc khu (`locDsRelease`); dòng vừa tách lọc lại 1 lần.
  const conKhop = useCallback((r) => locTim([r]).length > 0, [locTim]);
  const rows = useMemo(() => locDsRelease(daLoc, chip, them, conKhop), [daLoc, chip, them, conKhop]);
  // `items` = mọi dòng đã tải ⇒ đếm "có in" theo lệnh kể cả khi dòng đầu của lệnh (mang SL IN) bị chip / lọc giấu.
  const tong = useMemo(() => tongDsRelease(rows, items), [rows, items]);
  const tongNk = useMemo(() => tongNhatKy(rows), [rows]);
  // Dòng TỔNG cuối bảng — Nhật ký in (19/11/2026) · Danh sách release (09/12/2026); cùng hàm với Excel.
  const dongTong = useMemo(() => (nhatKy ? dongTongNhatKy(rows) : dongTongDsRelease(rows)), [nhatKy, rows]);
  // Bảng Tổng theo chuyền — cùng hàm với sheet 2 của Excel.
  const bangChuyen = useMemo(() => (theoChuyen ? tongTheoChuyen(rows) : null), [theoChuyen, rows]);
  const counts = useMemo(() => demChipRelease(daLoc, LOAI_TABS, conKhop), [daLoc, conKhop]);
  const soLoc = Object.values(loc).filter(Boolean).length;
  const cols = nhatKy ? COT_NHAT_KY_IN : COT_DS_RELEASE_SX;
  // Chuyền chọn thêm được = chuyền KHÔNG thuộc chip đang xem và chưa thêm.
  const chuyenChon = useMemo(() => dsChuyen
    .filter((c) => !them.includes(c.ma_chuyen) && !hopChipChuyen({ ma_chuyen: c.ma_chuyen, ma_loai_chuyen: c.ma_loai_chuyen }, chip))
    .map((c) => ({ id: c.ma_chuyen, label: `${c.ma_chuyen}${c.ten_chuyen && c.ten_chuyen !== c.ma_chuyen ? ` · ${c.ten_chuyen}` : ''}` })), [dsChuyen, them, chip]);
  const khu = `${(nhanChip(chip) || 'TẤT CẢ').toUpperCase()}${them.length ? ` + ${them.join(', ')}` : ''}`;
  const ngayTieuDe = `${denNgay !== ngay ? `${ngayHien(ngay)} – ${ngayHien(denNgay)}` : ngayHien(ngay)}${dsCa.length ? ` · Ca ${dsCa.join(', ')}` : ''}`;
  const tieuDeRelease = `DANH SÁCH RELEASE ${khu} ${ngayTieuDe}`;
  const tieuDe = nhatKy ? `DANH SÁCH NHẬT KÝ IN ${khu}${dsCa.length ? ` · Ca ${dsCa.join(', ')}` : ''}` : tieuDeRelease;

  const luuDong = async (r, truong, v) => {
    const body = { lenhId: r.lenh_id, phanInId: r.phan_in_id, [truong]: v === '' ? null : (truong === 'dmTest' ? Number(v) : v) };
    try {
      const res = await luuDongDsReleaseSx(body);
      const d = res.data || {};
      // Chỉ cập nhật ĐÚNG trường vừa lưu — 2 lượt lưu liền nhau (DM+TEST rồi Ghi chú) có thể về không theo thứ tự.
      const capNhat = truong === 'dmTest' ? { dm_test: d.dm_test ?? null } : { ghi_chu_sx: d.ghi_chu ?? null };
      setItems((ds) => ds.map((x) => (x.lenh_id === r.lenh_id && x.phan_in_id === r.phan_in_id ? { ...x, ...capNhat } : x)));
    } catch (e) { show(e.message || 'Không lưu được', 'error'); }
  };

  const xuat = async () => {
    setDangXuat(true);
    try { await exportDsReleaseSx(rows, { tieuDe, ngay, denNgay, cheDo, nguon: items }); } catch (e) { show(e.message || 'Xuất Excel thất bại', 'error'); }
    finally { setDangXuat(false); }
  };

  const nhom = tieuDeNhom(cols);
  const th = 'border border-line bg-[#e2efda] px-1.5 py-1 text-[11px] font-semibold text-ink dark:bg-emerald-950/40';
  const o = (c, r) => {
    if (nhatKy) { const v = c.value(r); return c.num && typeof v === 'number' ? fmtNum(v) : v; }
    // Dòng phần in của khu khác: DM+TEST nhập ở dòng chính của lệnh (lưu theo lệnh × phần in) ⇒ ở đây để trống.
    if (c.key === 'dm_test' && r._phan_khu) return '';
    if (c.key === 'dm_test') return <ONhap giaTri={r.dm_test} kieu="so" khoa={!ghiDuoc} onLuu={(v) => luuDong(r, 'dmTest', v)} />;
    if (c.key === 'ghi_chu') return <ONhap giaTri={r.ghi_chu_sx} khoa={!ghiDuoc} onLuu={(v) => luuDong(r, 'ghiChu', v)} />;
    const v = c.value(r);
    // Phần in 2 công đoạn: nhãn công đoạn tô màu cho dễ thấy 2 dòng In / Ép của cùng phần in.
    if (c.key === 'cong_doan') {
      return r.hai_cong_doan
        ? <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${r.giai_doan === 'EP_UI' ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200' : 'bg-sky-100 text-sky-800 dark:bg-sky-900/50 dark:text-sky-200'}`}>{v}</span>
        : <span className="text-ink-soft">{v}</span>;
    }
    // Lệnh in ở chuyền khác kế hoạch (đổi chuyền khi chạy) ⇒ chuyền kế hoạch nhỏ bên dưới.
    if (c.key === 'chuyen' && r.ma_chuyen_kh) {
      return <span>{v}<span className="block text-[10px] font-normal leading-tight text-ink-soft">KH {maChuyenKhDong(r)}</span></span>;
    }
    if (c.key === 'tong') return fmtNum(tongDong(r));
    // Số có phần do script "chạy đến giao" tạo (tem HT-, không phải tem in thật) ⇒ dấu * màu cam.
    if (c.ht && c.ht(r) > 0) return <span>{fmtNum(v)}<span className="ml-0.5 font-bold text-amber-600">*</span></span>;
    if (c.key === 'cl') { const cl = clDong(r); return cl ? <span className={cl < 0 ? 'text-danger' : 'text-success'}>{cl > 0 ? `+${fmtNum(cl)}` : fmtNum(cl)}</span> : '-'; }
    return c.num && typeof v === 'number' ? fmtNum(v) : v;
  };

  // BỐ CỤC GỌN (26/11/2026, người dùng: "thiết kế lại cho cái bảng nhiều không gian hơn — màn hình nhỏ bảng ngắn quá, phải
  //   lướt nhiều"): nút chế độ lên THANH TIÊU ĐỀ modal · lọc + Excel 1 hàng · chip khu 1 hàng cuộn ngang (+ chuyền thêm cuối
  //   hàng) · tiêu đề bảng + số tổng 1 dòng · nút "Thu gọn" giấu cả phần lọc (nhớ theo máy) ⇒ còn 1 dòng số tổng + bảng.
  const vang = 'rounded bg-amber-100 px-1.5 dark:bg-amber-900/40';
  const dangLocAn = thuGon && (tim.trim() || soLoc > 0);
  return (
    <Modal open={open} onClose={onClose} size="full" lapDay gon title={(
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <span className="whitespace-nowrap">Danh sách release sản xuất</span>
        {/* Danh sách release ⇄ Tổng theo chuyền ⇄ Nhật ký in. */}
        <span className="inline-flex rounded-full border border-line bg-surface-muted p-0.5 text-sm font-medium" role="tablist" aria-label="Chế độ xem">
          {CHE_DO.map((x) => (
            <button key={x.v} type="button" role="tab" aria-selected={cheDo === x.v} onClick={() => doiCheDo(x.v)}
              className={`whitespace-nowrap rounded-full px-3 py-1 transition-colors ${cheDo === x.v ? 'bg-primary text-white shadow-sm' : 'text-ink-soft hover:text-ink'}`}>
              {x.label}
            </button>
          ))}
        </span>
      </span>
    )}>
      <div className="shrink-0 space-y-1.5">
        {!thuGon && (
          <>
            {/* Hàng lọc: Ngày ca · Ca · Tìm · Bộ lọc · Excel. */}
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
              <div className="flex items-center gap-1.5 text-sm">
                <span className="hidden text-xs text-ink-soft sm:inline">Ngày ca</span>
                <DateRangePicker value={khoang} placeholder="Ngày ca"
                  onChange={({ from, to }) => setKhoang({ from: from || ngayLocalISO(new Date()), to: to || '' })} />
              </div>
              {/* Ca của tem (2 ký tự cuối mã ngày ca) — bấm chọn / bỏ, chọn nhiều; không chọn = mọi ca. */}
              <div className="flex items-center gap-1" role="group" aria-label="Lọc theo ca">
                <span className="mr-0.5 text-xs text-ink-soft">Ca</span>
                {CA_TEM.map((c) => {
                  const bat = dsCa.includes(c);
                  return (
                    <button key={c} type="button" aria-pressed={bat} onClick={() => doiCa(c)}
                      className={`rounded-full border px-2 py-0.5 text-xs font-semibold transition-colors ${bat ? 'border-primary bg-primary text-white' : 'border-line bg-surface text-ink-soft hover:text-ink'}`}>
                      {c}
                    </button>
                  );
                })}
                {dsCa.length > 0 && (
                  <button type="button" onClick={() => setDsCa([])} className="ml-0.5 text-xs text-primary hover:underline">Mọi ca</button>
                )}
              </div>
              <div className="min-w-[11rem] flex-1 sm:max-w-xs">
                <Input value={tim} onChange={(e) => setTim(e.target.value)} placeholder="Tìm code phần / mã tem / lệnh / mã hàng..." />
              </div>
              <FilterToggle open={moLoc} count={soLoc} onClick={() => setMoLoc((v) => !v)} />
              <Button chiXemOk variant="secondary" icon="download" loading={dangXuat} disabled={!rows.length} onClick={xuat}
                className="ml-auto !px-3 !py-2">
                Excel ({fmtNum(rows.length)})
              </Button>
            </div>
            <FieldFilters fields={LOC_DS_RELEASE} values={loc} open={moLoc}
              onField={(k, v) => setLoc((s) => ({ ...s, [k]: v }))} onClear={() => setLoc({})} />
            {/* Chip khu 1 HÀNG (cuộn ngang) + chuyền THÊM vào khu đang xem (lưu riêng từng người theo chip) ở cuối hàng. */}
            <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center">
              <div className="min-w-0 sm:flex-1 [&>div]:!mb-0">
                <ChipTabs gon tabs={LOAI_TABS} value={chip} counts={counts} onChange={doiChip} />
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                {them.map((m) => (
                  <span key={m} className="inline-flex items-center gap-1 rounded-full bg-primary-wash px-2 py-0.5 text-xs font-semibold text-primary">
                    + {m}
                    <button type="button" aria-label={`Bỏ chuyền ${m}`} onClick={() => luuThem(them.filter((x) => x !== m))}
                      className="text-primary/70 hover:text-danger"><Icon name="x" size={12} /></button>
                  </span>
                ))}
                <div className="w-44" title="Thêm chuyền ngoài khu đang xem vào danh sách (lưu riêng cho bạn)">
                  <SearchableSelect value="" options={chuyenChon} getValue={(x) => x.id} getLabel={(x) => x.label}
                    getSearch={(x) => x.label} placeholder="+ Thêm chuyền…" emptyLabel="— Chọn chuyền —"
                    onChange={(ma) => { if (ma) luuThem([...them, ma]); }} />
                </div>
              </div>
            </div>
          </>
        )}
        {/* Tiêu đề bảng + số tổng — 1 DÒNG (xuống dòng khi hẹp) + nút Thu gọn / Mở bộ lọc. */}
        <div className="flex items-start gap-2">
          <div className="flex min-w-0 flex-1 flex-wrap items-baseline justify-center gap-x-4 gap-y-0.5 text-xs text-ink-soft">
            <span className="text-sm font-bold text-ink">{theoChuyen ? `TỔNG THEO CHUYỀN — ${tieuDe}` : tieuDe}</span>
            {nhatKy ? (
              <>
                <span>Từ <b className="text-ink">{ngayHien(ngay)}</b> đến <b className="text-ink">{ngayHien(denNgay)}</b></span>
                <span>Số tem <b className="text-ink">{fmtNum(tongNk.so_tem)}</b></span>
                <span>Code phần <b className="text-ink">{fmtNum(tongNk.so_phan)}</b></span>
                <span className={vang}>SL in <b className="text-ink">{fmtNum(tongNk.sl_in)}</b></span>
                <span>Vải hư <b className="text-ink">{fmtNum(tongNk.vai_hu)}</b></span>
                <span>Vải thiếu <b className="text-ink">{fmtNum(tongNk.vai_thieu)}</b></span>
              </>
            ) : (
              <>
                <span>Đơn <b className="text-ink">{fmtNum(tong.tong_don)}</b> · Mã <b className="text-ink">{fmtNum(tong.tong_ma)}</b> · Phần <b className="text-ink">{fmtNum(tong.tong_phan)}</b></span>
                {/* Theo SL in thực tế: chỉ đếm dòng có lệnh in > 0 trong kỳ (02/12/2026). */}
                <span title="Chỉ đếm đơn / mã / phần có SL IN thực tế > 0 trong kỳ đang xem (theo lệnh)">
                  Có in: Đơn <b className="text-ink">{fmtNum(tong.don_co_in)}</b> · Mã <b className="text-ink">{fmtNum(tong.ma_co_in)}</b> · Phần <b className="text-ink">{fmtNum(tong.phan_co_in)}</b>
                </span>
                {/* SL release = Σ cột SL RELEASE = SL in của lệnh trong kỳ; SL release CẢ LỆNH để ở tooltip. */}
                <span title={`SL release theo ngày = SL in trong kỳ. SL release cả lệnh: ${fmtNum(tong.sl_release)} (đợt thường ${fmtNum(tong.release_sl)} · đợt Bổ sung ${fmtNum(tong.release_bs)})`}>
                  SL release <b className="text-ink">{fmtNum(tong.sl_release_ngay)}</b>
                </span>
                {/* Ô vàng như mẫu Excel (25/11/2026): In BS = Σ SL bổ sung (công ty + khách) của tem in trong kỳ; In SL = phần còn lại. */}
                <span className={vang}>Tổng SL in <b className="text-ink">{fmtNum(tong.sl_in)}</b></span>
                <span className={vang}>In SL <b className="text-ink">{fmtNum(tong.in_sl)}</b></span>
                <span className={vang}>In BS <b className="text-ink">{fmtNum(tong.in_bs)}</b></span>
                <span className={vang}>KH <b className="text-ink">{fmtNum(tong.bs_khach)}</b></span>
                <span className={vang}>Cty <b className="text-ink">{fmtNum(tong.bs_cty)}</b></span>
              </>
            )}
            {dangLocAn && <span className="font-semibold text-warning">· đang tìm / lọc</span>}
          </div>
          <button type="button" onClick={doiThuGon} aria-expanded={!thuGon}
            title={thuGon ? 'Hiện lại phần lọc (ngày, ca, khu, tìm, Excel)' : 'Giấu phần lọc để bảng cao hơn'}
            className="inline-flex shrink-0 items-center gap-1 rounded-full border border-line px-2 py-0.5 text-xs font-medium text-ink-soft hover:border-primary hover:text-primary">
            <Icon name={thuGon ? 'chevron-down' : 'chevron-up'} size={14} />
            <span className="hidden sm:inline">{thuGon ? 'Mở bộ lọc' : 'Thu gọn'}</span>
          </button>
        </div>
        {beCu && (
          <div className="mx-auto flex max-w-3xl items-start gap-2 rounded-card border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200">
            <Icon name="alert-triangle" size={14} className="mt-0.5 shrink-0" />
            <span>
              <b>Máy chủ (backend) đang chạy bản cũ</b> — chưa lọc được theo <b>Ca</b> (đang ra mọi ca) và chưa có số <b>bổ sung</b>
              (Release BS · In BS · Cty · KH đang hiện 0 không phải số thật). Cần cập nhật backend.
            </span>
          </div>
        )}
      </div>

      {/* Lớp phủ "Đang tải…" khi tải lại lúc bảng đã có dữ liệu (đổi ngày / ca / chế độ — 26/11/2026: trước chỉ có spinner khi
          bảng trống ⇒ đổi ca không thấy gì). */}
      <div className="relative mt-1.5 flex min-h-0 flex-1 flex-col">
      {dangTai && nguon.length > 0 && (
        <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center rounded-card bg-surface/60 dark:bg-black/30" aria-live="polite">
          <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1.5 text-sm font-medium text-ink shadow">
            <Spinner size={16} /> Đang tải…
          </span>
        </div>
      )}
      <div className={`${BANG_MODAL} overflow-auto rounded-card border border-line transition-opacity ${dangTai && nguon.length ? 'opacity-60' : ''}`}>
        {dangTai && !nguon.length ? (
          <div className="flex justify-center py-16"><Spinner size={28} /></div>
        ) : !rows.length ? (
          <div className="py-16 text-center text-sm text-ink-soft">
            {tim.trim() || soLoc ? 'Không có dòng khớp ô tìm / bộ lọc.'
              : `Không có ${nhatKy ? 'tem nào' : 'lệnh nào có tem'} in ngày ${ngayTieuDe} ở khu này.`}
          </div>
        ) : bangChuyen ? (
          // TỔNG THEO CHUYỀN — 1 dòng / chuyền (chuyền như cột "Chuyền" của Danh sách release) + dòng Tổng cộng, như sheet 2 Excel.
          <table className="mx-auto min-w-[48rem] border-separate border-spacing-0 text-sm">
            <thead className="sticky top-0 z-10">
              <tr>
                {COT_TONG_CHUYEN.map((c) => <th key={c.key} className={`${th} px-3 py-2 text-center text-xs`}>{c.header}</th>)}
              </tr>
            </thead>
            <tbody>
              {bangChuyen.dong.map((d) => (
                <tr key={d.chuyen} className="hover:bg-surface-muted/40">
                  {COT_TONG_CHUYEN.map((c) => (
                    <td key={c.key}
                      className={`whitespace-nowrap border-b border-r border-line/60 px-3 py-1.5 ${c.num ? 'text-right tabular-nums' : 'text-center font-medium text-ink'}`}>
                      {c.num ? fmtNum(d[c.key]) : d[c.key]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
            <tfoot className="sticky bottom-0 z-10">
              <tr>
                {COT_TONG_CHUYEN.map((c) => (
                  <td key={c.key}
                    className={`whitespace-nowrap border-r border-t-2 border-line border-t-ink/40 bg-amber-100 px-3 py-2 font-bold text-ink dark:bg-amber-900/50 ${c.num ? 'text-right tabular-nums' : 'text-center'}`}>
                    {c.num ? fmtNum(bangChuyen.tong[c.key]) : bangChuyen.tong[c.key]}
                  </td>
                ))}
              </tr>
              {/* KIỂM TRA (02/12/2026): dưới cột Tổng in BS = Tổng in BS − BS do KH − BS do cty — bằng 0 là số liệu khớp. */}
              <tr>
                {COT_TONG_CHUYEN.map((c) => {
                  if (c.key === 'chuyen') {
                    return <td key={c.key} className="whitespace-nowrap border-r border-line bg-surface px-3 py-1.5 text-center text-xs font-semibold text-ink-soft">Kiểm tra</td>;
                  }
                  if (c.key !== 'in_bs') return <td key={c.key} className="border-r border-line/60 bg-surface" />;
                  const k = kiemTraInBs(bangChuyen.tong);
                  return (
                    <td key={c.key} title="Tổng in BS − BS do KH − BS do cty (dòng Tổng cộng) — bằng 0 là số liệu khớp"
                      className={`whitespace-nowrap border-r border-line/60 px-3 py-1.5 text-right font-bold tabular-nums ${k === 0
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                        : 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'}`}>
                      {k === 0 ? '0 ✓' : fmtNum(k)}
                    </td>
                  );
                })}
              </tr>
            </tfoot>
          </table>
        ) : (
          <table className="w-full min-w-max border-separate border-spacing-0 text-xs">
            <thead className="sticky top-0 z-10">
              <tr>
                {nhom.map((h) => (
                  <th key={h.nhan + h.tuCot} colSpan={h.colSpan} rowSpan={h.rowSpan} className={`${th} text-center`}>{h.nhan}</th>
                ))}
              </tr>
              <tr>
                {cols.filter((c) => c.nhom).map((c) => <th key={c.key} className={`${th} text-center`}>{c.header}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={nhatKy ? r.id : `${r.lenh_id}|${r.phan_in_id}`} className="hover:bg-surface-muted/40">
                  {cols.map((c) => (
                    <td key={c.key} title={c.nhap ? '' : tieuDeO(c, r)}
                      className={`border-b border-r border-line/60 px-1.5 py-1 align-middle ${c.num ? 'text-right tabular-nums' : ''} ${c.key === 'tong' ? 'bg-indigo-50 font-semibold dark:bg-indigo-950/30' : ''} ${c.key === 'ma' ? 'max-w-[16rem] whitespace-normal' : 'whitespace-nowrap'} ${c.key === 'dm_test' ? 'w-20' : ''} ${c.key === 'ghi_chu' ? 'min-w-[14rem]' : ''}`}>
                      {o(c, r)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
            {dongTong && (
              <tfoot className="sticky bottom-0 z-10">
                <tr>
                  {cols.map((c) => {
                    const v = dongTong[c.key];
                    return (
                      <td key={c.key}
                        className={`whitespace-nowrap border-r border-t-2 border-line border-t-ink/40 bg-amber-100 px-1.5 py-1.5 font-bold text-ink dark:bg-amber-900/50 ${c.num ? 'text-right tabular-nums' : ''}`}>
                        {typeof v === 'number' ? fmtNum(v) : (v || '')}
                      </td>
                    );
                  })}
                </tr>
              </tfoot>
            )}
          </table>
        )}
      </div>
      </div>
      <Toast toast={toast} />
    </Modal>
  );
}
