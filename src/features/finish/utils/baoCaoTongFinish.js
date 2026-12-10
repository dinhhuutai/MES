// ─────────────────────────────────────────────────────────────────────────────
// GOM SỐ BÁO CÁO TỔNG FINISH (mig 140) — dữ liệu 1 dòng / phần in từ BE `modules/finish/baoCaoTongFinish.js` (luật finish,
//   tổ, số tồn từng trạm tính ở BE). Ở đây chỉ GOM theo nhóm (tổ / khách hàng):
//   · PO = đơn hàng (khách + mã đơn) · Mã hàng = PO + mã hàng · Phần = phần in · SL = SLĐH.
//   · PO / mã hàng "đã finish" khi MỌI phần in của nó TRONG NHÓM đã finish; chưa finish = tổng − đã.
//   · Quá hạn = chưa finish & hạn finish < hôm nay · Đến hạn hôm nay = chưa finish & hạn finish = hôm nay (đếm PO / mã có ít
//     nhất 1 phần in như vậy).
//   · Tồn ở các trạm: chỉ phần in CHƯA finish; 1 phần in có thể ở nhiều trạm cùng lúc (đi theo đợt vải).
// ─────────────────────────────────────────────────────────────────────────────

export const THU_TU_TO = ['C0', 'C1', 'C2', 'C3'];
export const tenTo = (to) => (to === 'GC' ? 'Gia công' : to);
// Sắp tổ: C0 → C3 → tổ khác (theo tên) → Gia công cuối.
export const soTo = (a, b) => {
  const r = (x) => (x === 'GC' ? 999 : THU_TU_TO.includes(x) ? THU_TU_TO.indexOf(x) : 100);
  return r(a) - r(b) || String(a).localeCompare(String(b));
};

const khoaPo = (r) => `${r.ten_khach_hang || ''}|${r.ma_don_hang || ''}`;
const khoaMa = (r) => `${khoaPo(r)}|${r.ma_hang || ''}`;

const bonO = () => ({ po: 0, ma: 0, phan: 0, sl: 0 });
const pct = (a, b) => (b ? (a / b) * 100 : null);

// 1 dòng tổng hợp cho 1 tập phần in.
export function tongHopNhom(rows, homNay) {
  const po = new Map();
  const ma = new Map();
  const quaHan = { po: new Set(), ma: new Set(), phan: 0, sl: 0 };
  const denHan = { po: new Set(), ma: new Set(), phan: 0, sl: 0 };
  const tong = bonO();
  const da = bonO();
  rows.forEach((r) => {
    const sl = Number(r.sldh) || 0;
    const kp = khoaPo(r);
    const km = khoaMa(r);
    po.set(kp, (po.get(kp) ?? true) && r.finish);
    ma.set(km, (ma.get(km) ?? true) && r.finish);
    tong.phan += 1; tong.sl += sl;
    if (r.finish) { da.phan += 1; da.sl += sl; return; }
    const han = r.han_finish || '';
    if (han && han < homNay) { quaHan.po.add(kp); quaHan.ma.add(km); quaHan.phan += 1; quaHan.sl += sl; }
    else if (han && han === homNay) { denHan.po.add(kp); denHan.ma.add(km); denHan.phan += 1; denHan.sl += sl; }
  });
  tong.po = po.size; tong.ma = ma.size;
  da.po = [...po.values()].filter(Boolean).length;
  da.ma = [...ma.values()].filter(Boolean).length;
  const chua = { po: tong.po - da.po, ma: tong.ma - da.ma, phan: tong.phan - da.phan, sl: tong.sl - da.sl };
  return {
    tong, da, chua,
    pct: { po: pct(da.po, tong.po), ma: pct(da.ma, tong.ma), phan: pct(da.phan, tong.phan), sl: pct(da.sl, tong.sl) },
    qua_han: { po: quaHan.po.size, ma: quaHan.ma.size, phan: quaHan.phan, sl: quaHan.sl },
    den_han: { po: denHan.po.size, ma: denHan.ma.size, phan: denHan.phan, sl: denHan.sl },
  };
}

// Gom theo khóa ⇒ [{ key, ten, ...tongHopNhom }] + dòng tổng.
export function gomFinish(items, khoaFn, homNay, { ten = (k) => k, sap } = {}) {
  const nhom = new Map();
  items.forEach((r) => {
    const k = khoaFn(r);
    if (!nhom.has(k)) nhom.set(k, []);
    nhom.get(k).push(r);
  });
  const keys = [...nhom.keys()].sort(sap || ((a, b) => String(a).localeCompare(String(b), 'vi')));
  return {
    rows: keys.map((k) => ({ key: k, ten: ten(k), ...tongHopNhom(nhom.get(k), homNay) })),
    tong: tongHopNhom(items, homNay),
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
  { k: 'in', ten: 'IN', nhanSl: 'SL tồn in', co: (r) => r.co_in, sl: (r) => r.ton_in },
  { k: 'kho', ten: 'Chờ khô', nhanSl: 'SL chờ khô', co: (r) => r.sl_cho_kho > 0, sl: (r) => r.sl_cho_kho },
  { k: 'kiem', ten: 'Kiểm', nhanSl: 'SL chờ kiểm', co: (r) => r.sl_cho_kiem > 0, sl: (r) => r.sl_cho_kiem },
  { k: 'sua', ten: 'Sửa', nhanSl: 'SL chờ sửa', co: (r) => r.sl_sua > 0, sl: (r) => r.sl_sua },
  { k: 'oqc', ten: 'OQC', nhanSl: 'SL chờ OQC', co: (r) => r.sl_oqc > 0, sl: (r) => r.sl_oqc },
  { k: 'vao_kho', ten: 'Chờ kho', nhanSl: 'SL chờ vào kho', co: (r) => r.sl_vao_kho > 0, sl: (r) => r.sl_vao_kho },
  { k: 'duyet', ten: 'Chờ duyệt thiếu SL', nhanSl: 'SL', co: (r) => r.cho_duyet_thieu, sl: (r) => r.sl_cho_duyet_thieu },
  { k: 'vai', ten: 'Chờ vải', nhanSl: 'SL vải chờ về', co: (r) => r.cho_vai, sl: (r) => r.sl_cho_vai },
  { k: 'thieu_dl', ten: 'Phần thiếu dữ liệu', nhanSl: 'SL nhận vải', co: (r) => r.thieu_du_lieu, sl: (r) => r.slnv },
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
  thieu_dl: 'Phần in chưa có SLĐH',
};

const tramTrong = () => Object.fromEntries(TRAM.map((t) => [t.k, { phan: 0, sl: 0 }]));
function cong(o, r) {
  TRAM.forEach((t) => {
    if (!t.co(r)) return;
    o[t.k].phan += 1;
    o[t.k].sl += Number(t.sl(r)) || 0;
  });
}
export function gomTonTram(items, khoaFn, { ten = (k) => k, sap } = {}) {
  const chua = items.filter((r) => !r.finish);
  const nhom = new Map();
  const tong = tramTrong();
  chua.forEach((r) => {
    const k = khoaFn(r);
    if (!nhom.has(k)) nhom.set(k, tramTrong());
    cong(nhom.get(k), r);
    cong(tong, r);
  });
  const keys = [...nhom.keys()].sort(sap || ((a, b) => String(a).localeCompare(String(b), 'vi')));
  return { rows: keys.map((k) => ({ key: k, ten: ten(k), ...nhom.get(k) })), tong };
}

// Ô ghi ngày dd/mm/yyyy.
export const ngayDMY = (iso) => (iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : '');
// "Phần in" hiển thị: code phần + màu vải · kích vải · kích film · màu mực.
export const moTaPhanIn = (r) => [r.mau_vai, r.kich_vai, r.kich_phim, r.mau_in].filter(Boolean).join(' · ');
