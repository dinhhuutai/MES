// ─────────────────────────────────────────────────────────────────────────────
// GOM SỐ BÁO CÁO TỔNG FINISH (mig 140) — dữ liệu 1 dòng / phần in từ BE `modules/finish/baoCaoTongFinish.js` (luật finish,
//   tổ, số tồn từng trạm tính ở BE). Ở đây chỉ GOM theo nhóm (tổ / khách hàng):
//   · PO = đơn hàng (khách + mã đơn) · Mã hàng = PO + mã hàng · Phần = phần in · SL = SLĐH.
//   · PO / mã hàng "đã finish" khi MỌI phần in của nó TRONG NHÓM đã finish; chưa finish = tổng − đã.
//   · Quá hạn finish = chưa finish & hạn finish < hôm nay · Đến hạn finish hôm nay = chưa finish & hạn finish = hôm nay.
//   · Quá hạn hoàn tất / Đến hạn hoàn tất hôm nay = cùng luật trên HẠN HOÀN TẤT (ngày cuối kiểm xong + 2, BE tính) — 2 nhóm quá
//     hạn có thể trùng nhau. 4 nhóm hạn chỉ đếm Số phần + SL.
//   · Tồn ở các trạm: chỉ phần in CHƯA finish; 1 phần in có thể ở nhiều trạm cùng lúc (đi theo đợt vải) ⇒ không cộng ngang.
//   · TỔ (25/12/2026, người dùng chốt lại): mỗi phần in CHỈ 1 tổ = tổ in lần cuối (chưa chạy ⇒ tổ chuyền kế hoạch, chưa Release 1
//     ⇒ C0) — BE trả `to_ds` 1 phần tử, `theo_to[tổ]` = số trạm cả phần in ⇒ cộng số phần / SL các tổ = dòng Tổng.
//   · Dòng Tổng đếm DISTINCT trên cả tập (không cộng số đếm các dòng — PO / mã hàng có thể ở nhiều tổ).
//   · Bấm 1 số tổng hợp ⇒ bảng chi tiết lọc đúng tập đó (`khopLoai`).
// ─────────────────────────────────────────────────────────────────────────────
import { khopNhieu } from '../../../utils/timKiem';

export const THU_TU_TO = ['C0', 'C1', 'C2', 'C3'];
export const tenTo = (to) => (to === 'GC' ? 'Gia công' : to);
// Nhãn tổ của 1 phần in (nhiều tổ ⇒ "C0, C1").
export const tenToDs = (r) => (r.to_ds || []).map(tenTo).join(', ');
const TRAM_TRONG = {
  co_ready: false, sl_ready: 0, co_r1: false, sl_r1: 0, co_test: false, sl_test: 0, co_r2: false, sl_r2: 0, co_in: false, ton_in: 0,
  sl_cho_kho: 0, sl_cho_kiem: 0, sl_sua: 0, sl_oqc: 0, sl_vao_kho: 0,
};
// Dòng nhìn từ 1 tổ: số trạm của tổ đó đè lên số cả phần in (không tổ ⇒ cả phần in).
export const xemTo = (r, to) => (to && r.theo_to ? { ...r, ...(r.theo_to[to] || TRAM_TRONG) } : r);
// Sắp tổ: C0 → C3 → tổ khác (theo tên) → Gia công cuối.
export const soTo = (a, b) => {
  const r = (x) => (x === 'GC' ? 999 : THU_TU_TO.includes(x) ? THU_TU_TO.indexOf(x) : 100);
  return r(a) - r(b) || String(a).localeCompare(String(b));
};

const khoaPo = (r) => `${r.ten_khach_hang || ''}|${r.ma_don_hang || ''}`;
const khoaMa = (r) => `${khoaPo(r)}|${r.ma_hang || ''}`;

const bonO = () => ({ po: 0, ma: 0, phan: 0, sl: 0 });
const pct = (a, b) => (b ? (a / b) * 100 : null);

// Nhóm hạn (4 nhóm cuối bảng theo dõi): `khop(r, homNay)` — CHỈ phần in chưa finish.
export const NHOM_HAN = [
  { k: 'qua_han', ten: 'QUÁ HẠN FINISH', khop: (r, h) => !!r.han_finish && r.han_finish < h },
  { k: 'den_han', ten: 'ĐẾN HẠN FINISH HÔM NAY', khop: (r, h) => r.han_finish === h },
  { k: 'qua_han_ht', ten: 'QUÁ HẠN HOÀN TẤT', khop: (r, h) => !!r.han_hoan_tat && r.han_hoan_tat < h },
  { k: 'den_han_ht', ten: 'ĐẾN HẠN HOÀN TẤT HÔM NAY', khop: (r, h) => r.han_hoan_tat === h },
];

// 1 dòng tổng hợp cho 1 tập phần in. `o.da` = phần in "đã xong" (mặc định đã finish) · `o.han` = các nhóm hạn — Báo cáo tổng
//   DONE (11/12/2026) dùng lại với `da = done`, nhóm hạn DONE (`utils/baoCaoTongDone.js`).
const XONG_FINISH = { da: (r) => r.finish, han: NHOM_HAN };
export function tongHopNhom(rows, homNay, o = XONG_FINISH) {
  const laDa = o.da || XONG_FINISH.da;
  const nhomHan = o.han || XONG_FINISH.han;
  const po = new Map();
  const ma = new Map();
  const han = Object.fromEntries(nhomHan.map((g) => [g.k, { phan: 0, sl: 0 }]));
  const tong = bonO();
  const da = bonO();
  rows.forEach((r) => {
    const sl = Number(r.sldh) || 0;
    const kp = khoaPo(r);
    const km = khoaMa(r);
    const xong = !!laDa(r);
    po.set(kp, (po.get(kp) ?? true) && xong);
    ma.set(km, (ma.get(km) ?? true) && xong);
    tong.phan += 1; tong.sl += sl;
    if (xong) { da.phan += 1; da.sl += sl; return; }
    nhomHan.forEach((g) => { if (g.khop(r, homNay)) { han[g.k].phan += 1; han[g.k].sl += sl; } });
  });
  tong.po = po.size; tong.ma = ma.size;
  da.po = [...po.values()].filter(Boolean).length;
  da.ma = [...ma.values()].filter(Boolean).length;
  const chua = { po: tong.po - da.po, ma: tong.ma - da.ma, phan: tong.phan - da.phan, sl: tong.sl - da.sl };
  return {
    tong, da, chua,
    pct: { po: pct(da.po, tong.po), ma: pct(da.ma, tong.ma), phan: pct(da.phan, tong.phan), sl: pct(da.sl, tong.sl) },
    ...han,
  };
}

// Cột bảng theo dõi finish (trang + Excel dùng chung): nhóm ⇒ [khóa ô, nhãn].
const O_BON = [['po', 'Số PO'], ['ma', 'Số mã hàng'], ['phan', 'Số phần'], ['sl', 'SL']];
const O_HAI = [['phan', 'Số phần'], ['sl', 'SL']];
export const NHOM_FINISH = [
  { k: 'tong', ten: 'TỔNG', con: O_BON },
  { k: 'da', ten: 'ĐÃ FINISH', con: O_BON },
  { k: 'chua', ten: 'CHƯA FINISH', con: O_BON },
  { k: 'pct', ten: '% FINISH', con: [['po', '% PO'], ['ma', '% mã hàng'], ['phan', '% số phần'], ['sl', '% SL']] },
  ...NHOM_HAN.map((g) => ({ k: g.k, ten: g.ten, con: O_HAI })),
];

// Gom theo khóa ⇒ [{ key, ten, ...tongHopNhom }] + dòng tổng. `khoaFn` trả 1 khóa hoặc MẢNG khóa (phần in nhiều tổ ⇒ vào mọi nhóm).
export function gomFinish(items, khoaFn, homNay, { ten = (k) => k, sap, da, han } = {}) {
  const nhom = new Map();
  items.forEach((r) => {
    [].concat(khoaFn(r)).forEach((k) => {
      if (!nhom.has(k)) nhom.set(k, []);
      nhom.get(k).push(r);
    });
  });
  const keys = [...nhom.keys()].sort(sap || ((a, b) => String(a).localeCompare(String(b), 'vi')));
  const o = { da, han };
  return {
    rows: keys.map((k) => ({ key: k, ten: ten(k), ...tongHopNhom(nhom.get(k), homNay, o) })),
    tong: tongHopNhom(items, homNay, o),
  };
}

// ─── TỒN Ở CÁC TRẠM (phần in chưa finish) ─────────────────────────────────────
// `co(r)` = phần in có ở trạm · `sl(r)` = SL của trạm. Thứ tự = thứ tự cột tờ xưởng.
export const TRAM = [
  { k: 'chua', ten: 'Phần chưa Finish', nhanSl: 'SL', co: () => true, sl: (r) => r.sldh },
  { k: 'ready', ten: 'Chưa Ready', nhanSl: 'SL', co: (r) => r.co_ready, sl: (r) => r.sl_ready },
  { k: 'r1', ten: 'Chưa Release 1', nhanSl: 'SL', co: (r) => r.co_r1, sl: (r) => r.sl_r1 },
  { k: 'test', ten: 'Chưa Test Run', nhanSl: 'SL', co: (r) => r.co_test, sl: (r) => r.sl_test },
  { k: 'r2', ten: 'Chưa Release 2', nhanSl: 'SL', co: (r) => r.co_r2, sl: (r) => r.sl_r2 },
  { k: 'in', ten: 'Tồn IN', nhanSl: 'SL tồn in', co: (r) => r.co_in, sl: (r) => r.ton_in },
  { k: 'kho', ten: 'Chờ Khô', nhanSl: 'SL chờ khô', co: (r) => r.sl_cho_kho > 0, sl: (r) => r.sl_cho_kho },
  { k: 'kiem', ten: 'Tồn KIỂM', nhanSl: 'SL chờ Kiểm', co: (r) => r.sl_cho_kiem > 0, sl: (r) => r.sl_cho_kiem },
  { k: 'sua', ten: 'Tồn SỬA', nhanSl: 'SL chờ sửa', co: (r) => r.sl_sua > 0, sl: (r) => r.sl_sua },
  { k: 'oqc', ten: 'Tồn OQC', nhanSl: 'SL chờ OQC', co: (r) => r.sl_oqc > 0, sl: (r) => r.sl_oqc },
  { k: 'vao_kho', ten: 'Chờ Kho', nhanSl: 'SL chờ vào kho', co: (r) => r.sl_vao_kho > 0, sl: (r) => r.sl_vao_kho },
  { k: 'duyet', ten: 'Chờ duyệt thiếu SL', nhanSl: 'SL', co: (r) => r.cho_duyet_thieu, sl: (r) => r.sl_cho_duyet_thieu },
  { k: 'vai', ten: 'Chờ vải', nhanSl: 'SL vải chờ về', co: (r) => r.cho_vai, sl: (r) => r.sl_cho_vai },
  { k: 'thieu_dl', ten: 'Phần thiếu dữ liệu', nhanSl: 'SL', co: (r) => r.thieu_du_lieu, sl: (r) => r.slnv },
];
// Giải thích cột (rê chuột) — nói rõ số lấy từ đâu.
export const GIAI_THICH_TRAM = {
  chua: 'Phần in chưa đủ 7 điều kiện finish (SL = SLĐH)',
  ready: 'Đợt vải còn ở READY Kỹ thuật / QC (SL = SL vải đợt)',
  r1: 'Đợt vải đã READY, chưa Release 1 (hoặc bị trả về Kế hoạch)',
  r2: 'Lệnh đã qua Test Run, chờ Release 2',
  test: 'Lệnh đang ở Test Run (CNSP / QA)',
  in: 'Lệnh đã Release 2 mà chưa chạy hoàn tất: SL release − SL tem đã in',
  kho: 'Tem đang phơi (chưa vào kho chờ kiểm)',
  kiem: 'Tem đã khô, còn chờ KCS',
  sua: 'Hàng hư chờ sửa (gồm chưa nhận sửa)',
  oqc: 'Hàng chờ OQC',
  vao_kho: 'Đã qua OQC, chưa được GN tích tem giao',
  duyet: 'Đủ 6 điều kiện, chỉ thiếu SL đạt < SLĐH ⇒ chờ "Chuyển finish" (SL = SLĐH − SL đạt)',
  vai: 'SL nhận vải < SLĐH (SL = phần vải còn thiếu)',
  thieu_dl: 'Phần in chưa có SLĐH (SL = SL nhận vải)',
};

// ─── LỌC KHI BẤM SỐ TỔNG HỢP ───────────────────────────────────────────────────
// `loai` = khóa nhóm bảng theo dõi (tong · da · chua · 4 nhóm hạn) hoặc khóa trạm (`TRAM.k`, chỉ phần in chưa finish).
//   `to` (tùy chọn) = tổ đang lọc ⇒ trạm xét theo số của tổ đó. `o` = { da, han, tram } (Báo cáo tổng DONE truyền bộ của nó).
const BO_FINISH = { da: (r) => r.finish, han: NHOM_HAN, tram: TRAM, nhom: null, theoTo: true };
export function khopLoai(r, loai, homNay, to = null, o = BO_FINISH) {
  const laDa = o.da || BO_FINISH.da;
  if (!loai || loai === 'tong') return true;
  if (loai === 'da') return !!laDa(r);
  if (loai === 'chua') return !laDa(r);
  const han = (o.han || NHOM_HAN).find((g) => g.k === loai);
  if (han) return !laDa(r) && han.khop(r, homNay);
  const tram = (o.tram || TRAM).find((t) => t.k === loai);
  return tram ? !laDa(r) && !!tram.co(o.theoTo === false ? r : xemTo(r, to)) : true;
}
export const tenLoai = (loai, o = {}) => ((o.nhom || NHOM_FINISH).find((g) => g.k === loai)?.ten
  || (o.tram || TRAM).find((t) => t.k === loai)?.ten || '');

// ─── HẠN / CẢNH BÁO (bảng chi tiết) ────────────────────────────────────────────
// Số ngày từ hôm nay tới hạn (âm = đã quá).
export const soNgayToi = (han, homNay) => {
  if (!han || !homNay) return null;
  const t = (s) => { const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return Date.UTC(y, m - 1, d); };
  return Math.round((t(han) - t(homNay)) / 86400000);
};
// Cảnh báo 1 hạn: { text, tone: danger | warning | ok } — phần in đã finish không cảnh báo.
export function canhBaoHan(han, homNay, daFinish) {
  if (daFinish || !han) return null;
  const n = soNgayToi(han, homNay);
  if (n < 0) return { text: `Quá hạn ${-n} ngày`, tone: 'danger' };
  if (n === 0) return { text: 'Đến hạn hôm nay', tone: 'warning' };
  return { text: `Còn ${n} ngày`, tone: 'ok' };
}
// Hạn ưu tiên xử lý = ngày SỚM NHẤT của Hạn xử lý (điều phối) · Hạn hoàn tất · Hạn finish (chỉ phần in chưa finish).
export const hanUuTien = (r) => (r.finish ? null
  : [r.dieu_phoi?.han_xu_ly, r.han_hoan_tat, r.han_finish].filter(Boolean).sort()[0] || null);
export const trangThaiFinish = (r) => (!r.finish ? 'Chưa finish'
  : r.loai_finish === 'CHUYEN_TAY' ? 'Đã finish (chuyển tay)' : 'Đã finish');

const tramTrong = (ds) => Object.fromEntries(ds.map((t) => [t.k, { phan: 0, sl: 0 }]));
function cong(o, r, ds) {
  ds.forEach((t) => {
    if (!t.co(r)) return;
    o[t.k].phan += 1;
    o[t.k].sl += Number(t.sl(r)) || 0;
  });
}
// `theoTo` = khóa là tổ (`khoaFn` trả `to_ds`) ⇒ mỗi tổ cộng SỐ CỦA TỔ ĐÓ (`xemTo`); dòng Tổng = cả phần in (không trùng).
//   `tram` / `chua` (tùy chọn) = bộ cột + phần in còn tồn — Báo cáo tổng DONE truyền bộ của nó.
export function gomTonTram(items, khoaFn, { ten = (k) => k, sap, theoTo = false, tram = TRAM, chua: laChua = (r) => !r.finish } = {}) {
  const chua = items.filter(laChua);
  const nhom = new Map();
  const tong = tramTrong(tram);
  chua.forEach((r) => {
    [].concat(khoaFn(r)).forEach((k) => {
      if (!nhom.has(k)) nhom.set(k, tramTrong(tram));
      cong(nhom.get(k), theoTo ? xemTo(r, k) : r, tram);
    });
    cong(tong, r, tram);
  });
  const keys = [...nhom.keys()].sort(sap || ((a, b) => String(a).localeCompare(String(b), 'vi')));
  return { rows: keys.map((k) => ({ key: k, ten: ten(k), ...nhom.get(k) })), tong };
}

// Cột số của bảng chi tiết (trang + Excel), đúng thứ tự mẫu: sau Hạn hoàn tất.
export const COT_SO_CT = [
  ['sl_ready', 'Chưa Ready'], ['sl_r1', 'Chưa Release 1'], ['sl_test', 'Chưa Test Run'], ['sl_r2', 'Chưa Release 2'],
  ['sldh', 'SLĐH'], ['slnv', 'SL nhận vải'], ['ton_in', 'SL tồn in'], ['sl_cho_kho', 'SL chờ khô'], ['sl_cho_kiem', 'SL tồn kiểm'],
  ['sl_sua', 'SL tồn sửa'], ['sl_oqc', 'SL tồn OQC'], ['sl_vao_kho', 'SL chờ vào kho'], ['sl_thieu_sldh', 'SL thiếu SLĐH'],
];

// Ô ghi ngày dd/mm/yyyy.
export const ngayDMY = (iso) => (iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : '');
// "Phần in" hiển thị: code phần + màu vải · kích vải · kích film · màu mực.
export const moTaPhanIn = (r) => [r.mau_vai, r.kich_vai, r.kich_phim, r.mau_in].filter(Boolean).join(' · ');

// ─── FINISH / DONE THEO 3 CẤP: PHẦN · MÃ · ĐƠN (17/12/2026) ─────────────────────
// Luật công ty: phần in finish theo 7 điều kiện · MÃ HÀNG finish khi TẤT CẢ phần in của mã finish · ĐƠN finish khi TẤT CẢ mã
//   của đơn finish (= mọi phần in của đơn). Người dùng chốt: chỉ xét các phần in ĐANG NẰM TRONG TẬP đưa vào (kỳ báo cáo + bộ lọc
//   tổ), như cách đếm Số PO / Số mã ở bảng theo dõi. DONE dùng cùng phép gom (`o.xong` = done).
export const CAP = [
  { v: 'PHAN', label: 'Theo phần', icon: 'square' },
  { v: 'MA', label: 'Theo mã', icon: 'barcode' },
  { v: 'DON', label: 'Theo đơn', icon: 'package' },
];
const minNgay = (ds) => ds.filter(Boolean).sort()[0] || null;
const maxNgay = (ds) => ds.filter(Boolean).sort().pop() || null;
// `o` = { xong(r) · ngay(r) = ngày xong của phần in · sl(r) = SL đạt / đã giao của phần in · hanHt (true ⇒ gom thêm hạn hoàn tất) }.
//   Trả mảng nhóm: khóa, khách, PO, mã (cấp MA), số phần / đã xong, số mã / mã đã xong (cấp DON), SLĐH, SL, hạn sớm nhất của phần
//   CHƯA xong (đã xong hết ⇒ sớm nhất mọi phần), ngày xong (= ngày phần in xong CUỐI CÙNG, chỉ khi cả nhóm xong), phần còn vướng.
export function gomCap(rows, cap, o) {
  const nhom = new Map();
  rows.forEach((r) => {
    const k = cap === 'DON' ? khoaPo(r) : khoaMa(r);
    if (!nhom.has(k)) nhom.set(k, { khoa: k, ten_khach_hang: r.ten_khach_hang, ma_don_hang: r.ma_don_hang, ma_hang: cap === 'DON' ? null : r.ma_hang, ds: [] });
    nhom.get(k).ds.push(r);
  });
  return [...nhom.values()].map((g) => {
    const chua = g.ds.filter((r) => !o.xong(r));
    const xong = chua.length === 0;
    const xet = xong ? g.ds : chua;
    const ma = new Map();
    g.ds.forEach((r) => ma.set(r.ma_hang || '', (ma.get(r.ma_hang || '') ?? true) && !!o.xong(r)));
    return {
      ...g,
      xong,
      so_phan: g.ds.length,
      so_phan_xong: g.ds.length - chua.length,
      so_ma: ma.size,
      so_ma_xong: [...ma.values()].filter(Boolean).length,
      sldh: g.ds.reduce((s, r) => s + (Number(r.sldh) || 0), 0),
      sl: g.ds.reduce((s, r) => s + (Number(o.sl(r)) || 0), 0),
      han: minNgay(xet.map((r) => r.han_finish)),
      han_ht: o.hanHt ? minNgay(chua.map((r) => r.han_hoan_tat)) : null,
      ngay_xong: xong ? maxNgay(g.ds.map(o.ngay)) : null,
      vuong: chua.map((r) => r.ma_phan).filter(Boolean),
      to_ds: [...new Set(g.ds.flatMap((r) => r.to_ds || []))],
    };
  });
}
// Sắp nhóm: chưa xong trước theo hạn sớm nhất; đã xong sau theo ngày xong mới nhất.
export const sapCap = (a, b) => (a.xong - b.xong)
  || (a.xong ? String(b.ngay_xong || '').localeCompare(String(a.ngay_xong || ''))
    : String(a.han || '9').localeCompare(String(b.han || '9')))
  || String(a.ten_khach_hang || '').localeCompare(String(b.ten_khach_hang || ''), 'vi')
  || String(a.ma_don_hang || '').localeCompare(String(b.ma_don_hang || ''), 'vi')
  || String(a.ma_hang || '').localeCompare(String(b.ma_hang || ''), 'vi');

// Lọc + sắp nhóm cấp mã / đơn cho khối Chi tiết (2 báo cáo tổng). `rows` = phần in đã lọc tổ. `o` = bộ gom của `gomCap` + bộ lọc
//   { trangThai: 'CHUA' | 'DA' | khác = tất cả, chiQuaHan, search, homNay, timPhan(r) = các trường tìm của 1 phần in }.
//   Lọc theo TRẠNG THÁI CỦA NHÓM (mã / đơn còn ≥ 1 phần chưa xong = chưa xong); tìm khớp khách / PO / mã hoặc BẤT KỲ phần in nào.
export function locNhomCap(rows, cap, o) {
  return gomCap(rows, cap, o)
    .filter((g) => (o.trangThai === 'DA' ? g.xong : o.trangThai === 'CHUA' ? !g.xong : true))
    .filter((g) => !o.chiQuaHan || (!g.xong && [g.han, g.han_ht].some((h) => h && h <= o.homNay)))
    .filter((g) => !o.search || khopNhieu([g.ten_khach_hang, g.ma_don_hang, g.ma_hang], o.search)
      || g.ds.some((r) => khopNhieu(o.timPhan(r), o.search)))
    .sort(sapCap);
}
