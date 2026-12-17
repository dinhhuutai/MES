import { maTemNhan } from '../../../utils/format';
import { renderPhieu, htmlToPhieu, khoPhieu } from './renderMauPhieu';
import { mauChoViTriPhieu } from '../../../services/mauPhieuService';

// ─────────────────────────────────────────────────────────────────────────────
// IN PHIẾU GIAO HÀNG — 2 KIỂU (người dùng chốt 04/09/2026):
//   · CHI TIẾT : 1 dòng = 1 tem (truy được từng lô ra khỏi kho).
//   · GỘP      : cùng CODE PHẦN thì cộng SL thành 1 dòng (phiếu ngắn, khách dễ đối chiếu).
//
// TỪ 08/09/2026 (mig 094) mỗi kiểu có thể gắn MỘT MẪU thiết kế ở *Hệ thống → Thiết kế phiếu*.
// ⚠⚠ ĐƯỜNG LÙI LÀ BẮT BUỘC: chưa gắn mẫu / chưa chạy migration / API lỗi ⇒ in bằng BỐ CỤC CỨNG
//   (A5 ngang, trước 17/12/2026 là A4 dọc) bên dưới. Giao hàng là việc đang chờ ở cổng — module thiết kế không
//   được phép làm hỏng đường in. Vì vậy mọi lỗi ở nhánh mẫu đều nuốt và lùi, KHÔNG ném lên.
// ⚠ KHÔNG dùng `alert/confirm` — popup bị chặn thì NÉM Error để trang gọi hiện Toast (§6).
// ─────────────────────────────────────────────────────────────────────────────

const esc = (v) => String(v ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const num = (n) => (n === null || n === undefined || n === '' ? '' : Number(n).toLocaleString('vi-VN'));
const ngay = (d) => {
  if (!d) return '';
  const x = new Date(d);
  return Number.isNaN(x.getTime()) ? '' : x.toLocaleDateString('vi-VN');
};

// ⚠⚠ Mã tem trên phiếu phải là mã NGƯỜI CẦM HÀNG nhìn thấy trên nhãn: tem con mig 091 đã mang sẵn
//   `17…` ⇒ in thẳng; tem gốc / dữ liệu cũ mới ghép tiền tố theo nguồn. Dùng `temCode()` chứ KHÔNG
//   nối chuỗi `'17-' + ma` — mã ERP 12 số phải THAY 2 số đầu, nối vào ra `17-152608057689` (sai).
// ⚠⚠ TEM 13 GIA CÔNG cũng mang mã riêng `13…` (06/09/2026) và đi ở nguồn KCS ⇒ ghép `15` sẽ biến
//   nó thành mã KHÔNG có thật, in lên phiếu giao là quét không ra. `maTemNhan` chặn ca đó.
const maHien = (t) => maTemNhan(t.ma_tem, t.nguon === 'SUA' ? 17 : 15, null, t.la_tem_sua);

// SL ĐẠT TỪ OQC của 1 dòng, tính theo ĐÚNG nguồn của dòng đó.
// ⚠ Nguồn SỬA = `sl_oqc_dat_sua`; nguồn KCS = phần còn lại (`sl_oqc_dat − sl_oqc_dat_sua`) — lấy
//   thẳng `sl_oqc_dat` cho dòng KCS là cộng nhầm cả phần hàng đã qua sửa vào.
const slOqcDat = (t) => {
  const tong = Number(t.sl_oqc_dat) || 0;
  const sua = Number(t.sl_oqc_dat_sua) || 0;
  return (t.nguon === 'SUA' || t.la_tem_sua) ? sua : Math.max(0, tong - sua);
};

// ─── HÀNG RCS (21/09/2026) ──────────────────────────────────────────────────
// Mã hàng chứa chuỗi "RCS" (không phân biệt hoa–thường) ⇒ phiếu có thêm KLG (kg/pcs, NHẬP LÚC IN, lưu
// `giao_hang_tem.klg` — mig 102) và Tổng TL (KG) = SL giao × KLG. Dòng không phải RCS ⇒ 2 ô để TRỐNG.
// ⚠ 1 nguồn luật cho cả bố cục cứng, mẫu thiết kế và modal nhập KLG — đừng chép so khớp ra chỗ khác.
export const CHUOI_RCS = 'RCS';
export const laHangRcs = (maHang) => String(maHang || '').toUpperCase().includes(CHUOI_RCS);
export const klgSo = (v) => {
  const n = Number(String(v ?? '').replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : null;
};
// Tổng TL (KG) của 1 tem/dòng — null khi không phải RCS hoặc chưa nhập KLG.
const tlKg = (t) => {
  const k = klgSo(t.klg);
  return laHangRcs(t.ma_hang) && k != null ? Math.round((Number(t.so_luong_giao) || 0) * k * 1000) / 1000 : null;
};
const soKg = (n) => (n == null ? '' : Number(n).toLocaleString('vi-VN', { maximumFractionDigits: 3 }));

// GỘP theo CODE PHẦN. Khóa gộp lấy cả mã hàng/màu/kích để 2 phần in trùng tên mà khác quy cách
// không bị cộng nhầm vào nhau. Giữ THỨ TỰ gặp đầu tiên (đừng sort lại — phiếu in ra phải khớp
// thứ tự người soạn nhìn trên màn hình).
export function gopTheoCodePhan(tems) {
  const m = new Map();
  (tems || []).forEach((t) => {
    const k = [t.phan_list || '', t.ma_hang || '', t.mau_vai || '', t.kich_vai || '', t.kich_phim || ''].join('|');
    const cu = m.get(k);
    if (cu) {
      cu.so_luong_giao += Number(t.so_luong_giao) || 0;
      cu.sl_oqc_dat += slOqcDat(t);
      cu.so_tem += 1;
      if (t.nguon === 'SUA' || t.la_tem_sua) cu.co_sua = true;
      // GC màu vải: mỗi tem nhập riêng lúc in ⇒ gộp DISTINCT, giữ thứ tự gặp (đừng sort — phiếu phải
      // khớp thứ tự người soạn nhìn trên màn hình).
      if (t.gc_mau_vai && !cu.gc_list.includes(t.gc_mau_vai)) cu.gc_list.push(t.gc_mau_vai);
      const tl = tlKg(t);
      if (tl != null) { cu.tong_tl_kg = (cu.tong_tl_kg || 0) + tl; cu.sl_co_klg += Number(t.so_luong_giao) || 0; }
    } else {
      m.set(k, {
        phan_list: t.phan_list, ma_hang: t.ma_hang, mau_vai: t.mau_vai,
        kich_vai: t.kich_vai, kich_phim: t.kich_phim,
        so_luong_giao: Number(t.so_luong_giao) || 0, so_tem: 1,
        sl_oqc_dat: slOqcDat(t),
        // Nhóm gộp theo CODE PHẦN nên mọi tem trong nhóm cùng một phần in ⇒ cùng đơn/khách; lấy của
        // tem đầu là đủ.
        ma_don_hang: t.ma_don_hang, ten_khach_hang: t.ten_khach_hang,
        ten_day_du_khach: t.ten_day_du_khach,
        co_sua: t.nguon === 'SUA' || !!t.la_tem_sua,
        gc_list: t.gc_mau_vai ? [t.gc_mau_vai] : [],
        tong_tl_kg: tlKg(t),
        sl_co_klg: tlKg(t) != null ? Number(t.so_luong_giao) || 0 : 0,
      });
    }
  });
  // KLG của nhóm GỘP = Tổng TL ÷ SL có KLG (các tem cùng code phần thường cùng KLG ⇒ ra đúng số đó;
  // lệch nhau thì ra KLG bình quân gia quyền, Tổng TL vẫn đúng tuyệt đối).
  return [...m.values()].map((g) => ({
    ...g, gc_mau_vai: g.gc_list.join(', '),
    klg: g.tong_tl_kg != null && g.sl_co_klg > 0 ? Math.round((g.tong_tl_kg / g.sl_co_klg) * 10000) / 10000 : null,
  }));
}

// Khổ A5 NGANG (17/12/2026, người dùng: in phiếu giao mặc định A5 — trước là A4 dọc): A5 ngang rộng 210mm = đúng bề ngang A4 dọc
//   ⇒ bố cục giữ nguyên, chỉ tờ thấp hơn (bảng dài tự sang tờ sau). Khai tên khổ để trình duyệt chọn sẵn giấy A5 (`sizePage`).
// ⚠ `@page margin: 0` + lề bằng padding của body (02/10/2026): lề `@page` là chỗ trình duyệt in dòng
//   đầu/chân trang của nó (ngày giờ in · "Phiếu giao <số CT>" · URL) — người dùng chốt bỏ. Cùng luật với
//   phiếu theo mẫu (`renderMauPhieu.cssPhieu`).
const CSS = `
  @page { size: A5 landscape; margin: 0; }
  *{box-sizing:border-box}
  body{font-family:Inter,Arial,sans-serif;color:#111827;margin:0;padding:12mm 10mm;font-size:12px}
  .hd{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #111827;padding-bottom:6px}
  .brand{font-size:20px;font-weight:800;letter-spacing:1px}
  .brand small{display:block;font-size:10px;font-weight:400;letter-spacing:0}
  h1{font-size:17px;margin:0;text-align:center;text-transform:uppercase}
  .sub{text-align:center;font-size:11px;color:#6b7280;margin-top:2px}
  .meta{display:grid;grid-template-columns:1fr 1fr;gap:2px 16px;margin:8px 0 10px;font-size:12px}
  .meta b{display:inline-block;min-width:86px;font-weight:600;color:#6b7280}
  table{width:100%;border-collapse:collapse;font-size:11.5px}
  th,td{border:1px solid #9ca3af;padding:4px 6px;vertical-align:top}
  th{background:#f3f4f6;font-size:10.5px;text-transform:uppercase;letter-spacing:.3px}
  td.r,th.r{text-align:right}
  td.c,th.c{text-align:center}
  tfoot td{font-weight:700;background:#f9fafb}
  .wrap{word-break:break-word}
  .ky{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:22px;text-align:center;font-size:11.5px}
  .ky div{padding-top:2px}
  .ky span{display:block;height:52px}
  .ft{margin-top:10px;font-size:10px;color:#6b7280;text-align:right}
  @media print{ .no-print{display:none} }
`;

// ─── DỮ LIỆU CHO MẪU THIẾT KẾ (mig 094) ─────────────────────────────────────
// 2 phạm vi TÁCH BẠCH, khớp `backend/src/utils/mauPhieu.js`:
//   · mức PHIẾU → khối `dau` / `cuoi`
//   · mức DÒNG  → khối `lap` (mỗi phần tử = 1 dòng bảng chi tiết)
// ⚠ Thêm trường mới vào `TRUONG_PHIEU`/`TRUONG_DONG_PHIEU` thì PHẢI thêm ở đây, nếu không ô trên
//   phiếu ra RỖNG mà không báo lỗi gì (đúng bẫy đã ghi cho nhóm "Gia công" của mẫu tem).
// Tên đầy đủ công ty khách (mig 101, nhập tay) — trống thì LÙI về mã khách ERP để ô không bao giờ
// rỗng. Mức PHIẾU: phiếu không gắn đơn (gom nhiều đơn) mà mọi dòng cùng 1 khách thì lấy của dòng.
const tenKhachDong = (t) => t?.ten_day_du_khach || t?.ten_khach_hang || '';
function tenKhachPhieu(gh) {
  if (gh.ten_day_du_khach) return gh.ten_day_du_khach;
  const ds = [...new Set((gh.tems || []).map(tenKhachDong).filter(Boolean))];
  if (!gh.ten_khach_hang && ds.length === 1) return ds[0];
  return gh.ten_khach_hang || '';
}

function duLieuPhieu(gh, gop, soDong, nguoiIn = '') {
  const tems = gh.tems || [];
  return {
    ten_day_du_khach: tenKhachPhieu(gh),
    ma_phieu_giao: gh.ma_phieu_giao || '',
    ngay_giao: gh.ngay_giao || gh.created_date || null,
    ngay_lap: gh.created_date || null,
    ngay_in: new Date().toISOString(),
    ghi_chu: gh.ghi_chu || '',
    kieu_in: gop ? 'Bản GỘP theo code phần' : 'Bản CHI TIẾT theo từng tem',
    // Địa điểm giao của CHÍNH phiếu (mig 099) — in lại vẫn ra đúng nơi đã giao.
    giao_hang_tai: gh.giao_hang_tai || '',
    // Người in LẦN ĐẦU (= người lập phiếu) — in lại vẫn giữ tên này (`nguoiInDau`, 16/12/2026).
    nguoi_in: nguoiIn || '',
    ten_khach_hang: gh.ten_khach_hang || '',
    ma_don_hang: gh.ma_don_hang || '',
    dia_chi: gh.dia_chi || '',
    dia_chi_giao: gh.dia_chi_giao || '',
    bo_phan_bh: gh.bo_phan_bh || '',
    so_tem: tems.length,
    so_dong: soDong,
    tong_sl: tems.reduce((s, t) => s + (Number(t.so_luong_giao) || 0), 0),
    tong_tl_kg: tongTl(tems),
  };
}

// Σ Tổng TL (KG) các dòng RCS của phiếu — null (ô trống) khi phiếu không có hàng RCS nào có KLG.
function tongTl(tems) {
  const ds = (tems || []).map(tlKg).filter((x) => x != null);
  return ds.length ? Math.round(ds.reduce((a, b) => a + b, 0) * 1000) / 1000 : null;
}


function duLieuDong(gh, gop) {
  const tems = gh.tems || [];
  const kichVaiPhim = (a, b) => [a, b].filter(Boolean).join(' / ');
  if (gop) {
    return gopTheoCodePhan(tems).map((g, i) => ({
      stt: i + 1,
      ma_tem: '', nguon: '', ma_lenh_san_xuat: '',
      phan_list: g.phan_list || '', ma_hang: g.ma_hang || '', mau_vai: g.mau_vai || '',
      kich_vai: g.kich_vai || '', kich_phim: g.kich_phim || '',
      kich_vai_phim: kichVaiPhim(g.kich_vai, g.kich_phim),
      so_tem_gop: g.so_tem, co_sua: g.co_sua ? ' *' : '',
      so_luong_giao: Number(g.so_luong_giao) || 0,
      sl_oqc_dat: g.sl_oqc_dat || 0,
      gc_mau_vai: g.gc_mau_vai || '',
      la_rcs: laHangRcs(g.ma_hang) ? CHUOI_RCS : '',
      klg: laHangRcs(g.ma_hang) ? g.klg : null,
      tong_tl_kg: laHangRcs(g.ma_hang) ? g.tong_tl_kg : null,
      ma_don_hang: g.ma_don_hang || '', ten_khach_hang: g.ten_khach_hang || '',
      ten_day_du_khach: g.ten_day_du_khach || g.ten_khach_hang || '',
      // ⚠ Kiểu GỘP dồn nhiều tem vào 1 dòng ⇒ ghi chú của từng tem không còn ứng với dòng nào.
      //   CỐ Ý để trống thay vì lấy ghi chú của tem đầu (in ra sẽ gây hiểu nhầm là của cả nhóm).
      ghi_chu: '',
    }));
  }
  return tems.map((t, i) => ({
    stt: i + 1,
    ma_tem: maHien(t),
    nguon: (t.nguon === 'SUA' || t.la_tem_sua) ? 'Sửa' : 'KCS',
    ma_lenh_san_xuat: t.ma_lenh_san_xuat || '',
    phan_list: t.phan_list || '', ma_hang: t.ma_hang || '', mau_vai: t.mau_vai || '',
    kich_vai: t.kich_vai || '', kich_phim: t.kich_phim || '',
    kich_vai_phim: kichVaiPhim(t.kich_vai, t.kich_phim),
    so_tem_gop: 1, co_sua: (t.nguon === 'SUA' || t.la_tem_sua) ? ' *' : '',
    so_luong_giao: Number(t.so_luong_giao) || 0,
    sl_oqc_dat: slOqcDat(t),
    gc_mau_vai: t.gc_mau_vai || '',
    la_rcs: laHangRcs(t.ma_hang) ? CHUOI_RCS : '',
    klg: laHangRcs(t.ma_hang) ? klgSo(t.klg) : null,
    tong_tl_kg: tlKg(t),
    ma_don_hang: t.ma_don_hang || '', ten_khach_hang: t.ten_khach_hang || '',
    ten_day_du_khach: tenKhachDong(t),
    ghi_chu: t.ghi_chu || '',
  }));
}

// Dựng tờ phiếu theo MẪU đã gắn ⇒ { html, kho } (kho = `khoPhieu`: khổ giấy mm). Trả `null` = chưa gắn mẫu / lỗi → bên gọi
//   lùi về bố cục cứng. `tuIn` = tài liệu tự gọi print (in thật) · false = chỉ xem (modal xem trước).
async function htmlTheoMau(gh, gop, nguoiIn, tuIn = true) {
  const maViTri = gop ? 'GH_PHIEU_GIAO_GOP' : 'GH_PHIEU_GIAO_CT';
  let boCuc;
  try {
    const res = await mauChoViTriPhieu(maViTri);
    boCuc = res?.data?.mau?.bo_cuc_json;
    if (!boCuc || !boCuc.lap) return null;      // chưa gắn mẫu → dùng bố cục cứng
  } catch { return null; }                       // chưa chạy migration / mất mạng → dùng bố cục cứng
  try {
    const dongs = duLieuDong(gh, gop);
    const than = await renderPhieu(boCuc, duLieuPhieu(gh, gop, dongs.length, nguoiIn), dongs);
    return { html: htmlToPhieu(boCuc, than, `Phiếu giao ${gh.ma_phieu_giao}`, tuIn), kho: khoPhieu(boCuc) };
  } catch (e) {
    console.error('[phieu-giao] Dựng phiếu theo mẫu lỗi, dùng bố cục mặc định:', e);
    return null;
  }
}

// ─── BỐ CỤC CỨNG (đường lùi — A5 ngang) ───────────────────────────────────────
function htmlCung(gh, gop, nguoiIn = '') {
  const tems = gh.tems || [];
  const tong = tems.reduce((s, t) => s + (Number(t.so_luong_giao) || 0), 0);
  // ⚠ Chỉ thêm 2 cột KLG / Tổng TL (KG) khi phiếu CÓ hàng RCS — phiếu thường giữ nguyên bố cục cũ.
  const coRcs = tems.some((t) => laHangRcs(t.ma_hang));
  const tongTlKg = tongTl(tems);
  const oRcs = (maHang, klg, tl) => (coRcs
    ? `<td class="r">${laHangRcs(maHang) ? soKg(klg) : ''}</td><td class="r">${laHangRcs(maHang) ? soKg(tl) : ''}</td>` : '');
  const thRcs = coRcs ? '<th class="r" style="width:52px">KLG</th><th class="r" style="width:70px">Tổng TL(KG)</th>' : '';

  const rows = gop
    ? gopTheoCodePhan(tems).map((g, i) => `<tr>
        <td class="c">${i + 1}</td>
        <td class="wrap">${esc(g.phan_list) || '—'}</td>
        <td class="wrap">${esc(g.ma_hang) || '—'}</td>
        <td class="wrap">${esc(g.mau_vai) || '—'}</td>
        <td class="wrap">${esc([g.kich_vai, g.kich_phim].filter(Boolean).join(' / ')) || '—'}</td>
        <td class="c">${g.so_tem}${g.co_sua ? ' *' : ''}</td>
        <td class="r">${num(g.so_luong_giao)}</td>${oRcs(g.ma_hang, g.klg, g.tong_tl_kg)}</tr>`).join('')
    : tems.map((t, i) => `<tr>
        <td class="c">${i + 1}</td>
        <td class="wrap">${esc(maHien(t))}</td>
        <td class="wrap">${esc(t.phan_list) || '—'}</td>
        <td class="wrap">${esc(t.ma_hang) || '—'}</td>
        <td class="wrap">${esc(t.mau_vai) || '—'}</td>
        <td class="wrap">${esc([t.kich_vai, t.kich_phim].filter(Boolean).join(' / ')) || '—'}</td>
        <td class="c">${t.nguon === 'SUA' || t.la_tem_sua ? 'Sửa' : 'KCS'}</td>
        <td class="r">${num(t.so_luong_giao)}</td>${oRcs(t.ma_hang, klgSo(t.klg), tlKg(t))}</tr>`).join('');

  const head = gop
    ? `<tr><th class="c" style="width:26px">TT</th><th>Code phần</th><th style="width:96px">Mã hàng</th>
       <th style="width:74px">Màu vải</th><th style="width:92px">Kích vải / phim</th>
       <th class="c" style="width:44px">Số tem</th><th class="r" style="width:66px">SL giao</th>${thRcs}</tr>`
    : `<tr><th class="c" style="width:26px">TT</th><th style="width:104px">Mã tem</th><th>Code phần</th>
       <th style="width:88px">Mã hàng</th><th style="width:66px">Màu vải</th><th style="width:86px">Kích vải / phim</th>
       <th class="c" style="width:42px">Nguồn</th><th class="r" style="width:62px">SL giao</th>${thRcs}</tr>`;

  const soCot = gop ? 6 : 7;
  const html = `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8">
    <title>Phiếu giao ${esc(gh.ma_phieu_giao)}</title><style>${CSS}</style></head><body>
    <div class="hd">
      <div class="brand">THLA<small>Công ty Thuận Hưng Long An</small></div>
      <div style="flex:1">
        <h1>Phiếu giao hàng</h1>
        <div class="sub">${gop ? 'Bản GỘP theo code phần' : 'Bản CHI TIẾT theo từng tem'}</div>
      </div>
      <div style="text-align:right;font-size:12px"><b>${esc(gh.ma_phieu_giao)}</b><br>${esc(ngay(gh.ngay_giao) || ngay(gh.created_date))}</div>
    </div>
    <div class="meta">
      <div style="grid-column:1/-1"><b>Khách hàng</b>${esc(tenKhachPhieu(gh)) || '—'}${
        gh.ten_day_du_khach && gh.ten_khach_hang ? ` <span style="color:#6b7280">(${esc(gh.ten_khach_hang)})</span>` : ''}</div>
      <div><b>Đơn hàng</b>${esc(gh.ma_don_hang) || '—'}</div>
      <div><b>Số tem</b>${tems.length}</div>
      <div><b>Tổng SL giao</b>${num(tong)}</div>
      ${gh.bo_phan_bh ? `<div><b>Bộ phận BH</b>${esc(gh.bo_phan_bh)}</div>` : ''}
      ${/* Chỉ in dòng khi CÓ dữ liệu — phiếu cũ (trước mig 099) không có gì thì giữ nguyên bố cục. */''}
      ${gh.dia_chi ? `<div style="grid-column:1/-1"><b>Địa chỉ</b>${esc(gh.dia_chi)}</div>` : ''}
      ${gh.giao_hang_tai ? `<div style="grid-column:1/-1"><b>Giao hàng tại</b>${esc(gh.giao_hang_tai)}</div>` : ''}
      ${gh.ghi_chu ? `<div style="grid-column:1/-1"><b>Ghi chú</b>${esc(gh.ghi_chu)}</div>` : ''}
    </div>
    <table><thead>${head}</thead><tbody>${rows || `<tr><td colspan="${soCot + 1 + (coRcs ? 2 : 0)}" class="c">(Phiếu chưa có tem)</td></tr>`}</tbody>
      <tfoot><tr><td colspan="${soCot}" class="r">TỔNG CỘNG</td><td class="r">${num(tong)}</td>${
        coRcs ? `<td></td><td class="r">${soKg(tongTlKg)}</td>` : ''}</tr></tfoot></table>
    ${gop ? '<div class="ft">* = trong nhóm có hàng đã qua SỬA (tem 17)</div>' : ''}
    <div class="ky">
      <div>Người giao<span></span>(Ký, ghi rõ họ tên)</div>
      <div>Người vận chuyển<span></span>(Ký, ghi rõ họ tên)</div>
      <div>Người nhận<span></span>(Ký, ghi rõ họ tên)</div>
    </div>
    <div class="ft">In lúc ${new Date().toLocaleString('vi-VN')}${nguoiIn ? ` · Người in: ${esc(nguoiIn)}` : ''}</div>
    </body></html>`;

  return html;
}

// Mở cửa sổ in. `tuIn` = tài liệu KHÔNG tự gọi print (bố cục cứng) ⇒ phải gọi hộ.
// ⚠ Tài liệu dựng theo MẪU đã có sẵn đoạn tự in (chờ ảnh QR xong mới print) — gọi thêm ở đây là in 2 lần.
function moCuaSo(html, tuIn) {
  const w = window.open('', '_blank', 'width=900,height=700');
  // ⚠ NÉM lỗi để trang gọi hiện Toast — trình duyệt chặn popup là chuyện rất hay gặp, im lặng thì
  //   người dùng bấm mãi không thấy gì (bài học ở `printTemLabel`).
  if (!w) throw new Error('Trình duyệt đã chặn cửa sổ in — cho phép popup cho trang này rồi bấm lại');
  w.document.write(html);
  w.document.close();
  w.focus();
  if (tuIn) setTimeout(() => w.print(), 250);
}

// ⚠⚠ HÀM NAY LÀ `async` (từ 08/09/2026 — phải hỏi mẫu đã gắn trước khi dựng). Bên gọi PHẢI `await`,
//   nếu không lỗi "popup bị chặn" rơi vào promise và try/catch đồng bộ KHÔNG bắt được ⇒ người dùng
//   bấm in mà không thấy gì, cũng không có toast.
// NGƯỜI IN = NGƯỜI IN LẦN ĐẦU (16/12/2026, người dùng chốt): in lại vẫn giữ tên người in đầu. In phiếu = lập + xác nhận giao
//   (mọi phiếu lập ngay lúc bấm in) ⇒ người in đầu = người LẬP phiếu (`nguoi_tao`). Phiếu chưa có (xem trước lúc lập / dữ liệu
//   cũ thiếu) ⇒ người đang bấm.
const nguoiInDau = (gh, nguoiIn) => (gh && gh.nguoi_tao) || nguoiIn || '';

export async function printPhieuGiao(gh, { gop = false, nguoiIn: nguoiBam = '' } = {}) {
  if (!gh) return;
  const nguoiIn = nguoiInDau(gh, nguoiBam);
  const theoMau = await htmlTheoMau(gh, gop, nguoiIn);
  if (theoMau) { moCuaSo(theoMau.html, false); return; }
  moCuaSo(htmlCung(gh, gop, nguoiIn), true);
}

// Tài liệu XEM TRƯỚC 1 phiếu giao (không tự in) — modal In phiếu giao. Đi ĐÚNG đường in ở trên (mẫu đã gắn ⇒ mẫu, chưa gắn ⇒
//   bố cục cứng A5 ngang) ⇒ xem sao in vậy. Trả { html, theoMau, rongMm, caoMm }.
// Chỉ thêm CSS `@media screen` (không ảnh hưởng bản in): mỗi tờ cao đủ khổ giấy + vạch đứt giữa 2 tờ cho dễ hình dung.
export async function htmlPhieuGiaoXem(gh, { gop = false, nguoiIn: nguoiBam = '' } = {}) {
  const nguoiIn = nguoiInDau(gh, nguoiBam);
  const m = await htmlTheoMau(gh, gop, nguoiIn, false);
  const [html, rongMm, caoMm, cssXem] = m
    ? [m.html, m.kho.rongGiay, m.kho.caoGiay, `.to{min-height:${m.kho.caoGiay}mm}.to+.to{border-top:1px dashed #94a3b8}`]
    : [htmlCung(gh, gop, nguoiIn), 210, 148, 'html{min-height:148mm}'];
  return { html: html.replace('</head>', `<style>@media screen{${cssXem}}</style></head>`), theoMau: !!m, rongMm, caoMm };
}

// Dựng tài liệu XEM TRƯỚC (không tự in) — dùng ở màn Thiết kế phiếu.
export async function htmlXemTruocPhieu(boCuc, gh, gop) {
  const dongs = duLieuDong(gh, gop);
  const than = await renderPhieu(boCuc, duLieuPhieu(gh, gop, dongs.length), dongs);
  return htmlToPhieu(boCuc, than, 'Xem trước phiếu', false);
}

// IN THỬ từ màn Thiết kế — dựng bằng ĐÚNG đường in thật, chỉ khác là dữ liệu MẪU.
export async function inThuMauPhieu(boCuc, gh, gop) {
  const dongs = duLieuDong(gh, gop);
  const than = await renderPhieu(boCuc, duLieuPhieu(gh, gop, dongs.length), dongs);
  moCuaSo(htmlToPhieu(boCuc, than, 'In thử mẫu phiếu', true), false);
}

export default printPhieuGiao;
