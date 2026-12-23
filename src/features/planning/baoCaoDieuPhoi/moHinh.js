// ─────────────────────────────────────────────────────────────────────────────
// MÔ HÌNH "BÁO CÁO ĐIỀU PHỐI NHÀ MÁY" (16/12/2026) — đúng khuôn tờ PKH "OPEN – READY – RELEASE" của Phòng Kế hoạch.
// 1 mô hình (danh sách khối) dùng chung cho 4 cách vẽ: màn hình (`KhoiBaoCao.js`, ô nhập tay sửa tại chỗ) · PDF · Word · Excel
//   (`xuatFile.js`) ⇒ sửa bố cục ở ĐÂY là cả 4 cùng đổi. Số liệu do BE tính (`modules/dieuphoi/baoCaoDieuPhoi.js`), ô tay lưu theo
//   ngày (`nhap`). Luật số: docs/luat/06-4-ke-hoach.md.
//
// Khối:
//   { k: 'tieu_de', dong: [{ v, co }] }                         — đầu trang canh giữa (co = cỡ chữ: 'lon' | 'vua' | 'nho')
//   { k: 'thong_tin', dong: [[nhãn, ô]] }                       — dòng "nhãn ……… giá trị" không khung
//   { k: 'muc', v, mau? }                                       — tiêu đề mục (mau 'do' = chữ đỏ)
//   { k: 'chu', v, dam?, mau? }                                 — 1 dòng chữ
//   { k: 'bang', cot: [trọng số], dau: [[ô]], dong: [[ô]], sua? } — bảng; `sua` = bảng danh sách nhập tay (thêm/xóa dòng)
// Ô: chuỗi | { v, nhap?: 'đường.dẫn', so?, dam?, canh?, gc? (gộp cột), gd? (gộp dòng), nen?, mau?, kieu?: 'so' | 'chu' }
//   `\n` trong v = xuống dòng. Ô bị ô gộp phủ thì KHÔNG khai (giống HTML).
// ─────────────────────────────────────────────────────────────────────────────

// `CHO` = số tồn nhà máy CHƯA tính xong (BE trả `dang_tinh_ton` — tải 2 phần, 17/12/2026) ⇒ ô hiện "…".
const CHO = '…';
export const so = (n) => (n === CHO ? CHO : (Number(n) || 0).toLocaleString('vi-VN'));
const pt = (n) => (n === CHO ? CHO : `${(Number(n) || 0).toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`);
const KHOI_CHO = { po: CHO, don: CHO, ma: CHO, phan: CHO, sl: CHO, pt_sl: CHO, pt_don: CHO };
export const ngayVN = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
};

// Đọc / ghi theo đường dẫn 'a.0.b' trên object nhập tay.
export function layGt(obj, duong) {
  return String(duong).split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
}
export function datGt(obj, duong, giaTri) {
  const keys = String(duong).split('.');
  const goc = Array.isArray(obj) ? [...obj] : { ...(obj || {}) };
  let cur = goc;
  keys.forEach((k, i) => {
    if (i === keys.length - 1) { cur[k] = giaTri; return; }
    const tiep = cur[k];
    const laSo = /^\d+$/.test(keys[i + 1]);
    cur[k] = Array.isArray(tiep) ? [...tiep] : (tiep && typeof tiep === 'object' ? { ...tiep } : (laSo ? [] : {}));
    cur = cur[k];
  });
  return goc;
}

// Bảng danh sách nhập tay (Nghẽn · dòng THÊM TAY dưới 2 danh sách tự động "Release ngày mai" / "HOLD"). Khóa `top_*` giữ tên cũ
//   (dữ liệu đã lưu các ngày trước).
export const DS_NHAP = {
  nghen: { toiDa: 20, truong: ['nghen', 'nguyen_nhan', 'anh_huong', 'owner', 'han'] },
  top_release: { toiDa: 30, truong: ['po', 'ma_hang', 'mau_vai', 'kich_vai', 'kich_phim', 'sl', 'ly_do', 'nguy_co', 'owner'], chon: 'READY' },
  top_hold: { toiDa: 30, truong: ['po', 'ma_hang', 'mau_vai', 'kich_vai', 'kich_phim', 'sl', 'ly_do', 'dieu_kien', 'owner'], chon: 'OPEN_READY' },
};
const CO_GIA_TRI = (r) => r && Object.values(r).some((v) => String(v ?? '').trim() !== '');

const H = (v, o = {}) => ({ v, dam: true, canh: 'giua', nen: 'dau', ...o });
const C = (v, o = {}) => ({ v, ...o });
const N = (v, o = {}) => ({ v: so(v), kieu: 'so', canh: 'giua', ...o });
const hop = (ok, nhanOk = 'OK | 정상', nhanLoi = 'Lỗi') => C(`${ok ? '☑' : '☐'} ${nhanOk}      ${ok ? '☐' : '☑'} ${nhanLoi}`, { canh: 'giua' });

const DAU_SL = H('Sản lượng (pcs)\n생산량 (pcs)');
const DAU_DON = H('Số đơn | 오더 수');
const DAU_MA = H('Mã | 품번');
const DAU_PHAN = H('Phần | 공정');

// Ô nhập tay: `v` lấy từ `nhap` để bản xuất có chữ.
// `o.macDinh`: giá trị khi CHƯA ai nhập ô (đã nhập — kể cả xóa trắng — thì giữ cái đã nhập).
const nhapO = (nhap, duong, { macDinh = '', ...o } = {}) => ({ v: layGt(nhap, duong) ?? macDinh, nhap: duong, ...o });

// Gộp dòng các ô LIỀN NHAU cùng giá trị ở cột `ci` (Nguyên nhân / BP của bảng "Nhận xét").
function gopDoc(dong, ci) {
  let i = 0;
  while (i < dong.length) {
    let j = i + 1;
    while (j < dong.length && dong[j][ci] && dong[i][ci] && dong[j][ci].v === dong[i][ci].v) j += 1;
    if (j - i > 1) {
      dong[i][ci] = { ...dong[i][ci], gd: j - i };
      for (let k = i + 1; k < j; k += 1) dong[k][ci] = null;
    }
    i = j;
  }
  return dong.map((r) => r.filter((x) => x !== null));
}

function bangDanhSach(nhap, ds, dau, cot, xuat) {
  const cfg = DS_NHAP[ds];
  const rows = (Array.isArray(nhap[ds]) ? nhap[ds] : []);
  if (xuat) {
    const co = rows.filter(CO_GIA_TRI);
    const dong = co.length ? co.map((r) => cfg.truong.map((t) => C(r[t] ?? '', { canh: 'giua' })))
      : [[C('0', { canh: 'giua' }), ...cfg.truong.slice(1).map(() => C(''))]];
    return { k: 'bang', cot, dau: [dau], dong };
  }
  return {
    k: 'bang', cot, dau: [dau],
    dong: rows.map((r, i) => cfg.truong.map((t) => nhapO(nhap, `${ds}.${i}.${t}`, { canh: 'giua' }))),
    sua: { ds, ...cfg },
  };
}

// Danh sách TỰ ĐỘNG (4.5 / 4.6 — BE `ds_release_mai` / `ds_hold`) + dòng thêm tay (`nhap[ds]`) bên dưới. Dòng tự động: 7 cột
//   số liệu + `cotTay` = [[trường, giá trị mặc định(r)]] sửa được, lưu theo KHÓA dòng ở `nhap.tay_<ds>.<khoa>.<trường>`.
//   `cho` = số chưa tính xong (danh sách nằm ở phần tồn).
// Dòng tự động người lập XÓA khỏi báo cáo (nút thùng rác) = ẩn theo KHÓA ở `nhap.an_<ds>` (lưu theo ngày, hiện lại được; bản xuất không có).
function bangTuDong({ nhap, ds, tuDong: tuDongGoc, cotTay, dau, cot, xuat, cho }) {
  const cfg = DS_NHAP[ds];
  const an = new Set(Array.isArray(nhap[`an_${ds}`]) ? nhap[`an_${ds}`] : []);
  const tuDong = (tuDongGoc || []).filter((r) => !an.has(r.khoa));
  const oTay = (r, t, macDinh) => {
    const duong = `tay_${ds}.${r.khoa}.${t}`;
    const v = layGt(nhap, duong) ?? macDinh;
    return xuat ? C(v, { canh: 'giua' }) : { v, nhap: duong, canh: 'giua' };
  };
  const dongTu = cho ? [[C('Đang tính…', { gc: cot.length, canh: 'giua' })]] : (tuDong || []).map((r) => [
    C(r.po, { canh: 'giua' }), C(r.ma_hang, { canh: 'giua' }), C(r.mau_vai, { canh: 'giua' }), C(r.kich_vai, { canh: 'giua' }),
    C(r.kich_phim, { canh: 'giua' }), N(r.sl), C(r.ly_do, { canh: 'giua' }), ...cotTay.map(([t, md]) => oTay(r, t, md(r))),
  ]);
  const rows = Array.isArray(nhap[ds]) ? nhap[ds] : [];
  if (xuat) {
    const dong = [...dongTu, ...rows.filter(CO_GIA_TRI).map((r) => cfg.truong.map((t) => C(r[t] ?? '', { canh: 'giua' })))];
    return { k: 'bang', cot, dau: [dau], dong: dong.length ? dong : [[C('Đã kiểm tra và không phát sinh', { gc: cot.length, canh: 'giua', dam: true })]] };
  }
  return {
    k: 'bang', cot, dau: [dau],
    dong: [...dongTu, ...rows.map((r, i) => cfg.truong.map((t) => nhapO(nhap, `${ds}.${i}.${t}`, { canh: 'giua' })))],
    sua: { ds, ...cfg, tuDong: dongTu.length, khoaTu: cho ? [] : tuDong.map((r) => r.khoa), daAn: cho ? 0 : (tuDongGoc || []).length - tuDong.length },
  };
}

// ── 2.1 OPEN (23/12/2026): 5 dòng của tờ mẫu LUÔN hiện (kể cả 0) + nhóm khác khi có. 3 nhóm của Bán hàng lấy từ file Check list Sale khi đã
//   nhập (`nhap.sale_open`, `docFileSale.js`) — thay số MES của nhóm đó; chưa nhập ⇒ đợt Kế hoạch gắn lý do tay (BE).
const NHOM_MAU = [
  { khoa: 'CHO_IN_MAU', ten: 'Chờ in mẫu', ten_kr: '인쇄 대기', nguyen_nhan: 'Chờ in mẫu | 인쇄 대기', bp: 'P. Bán Hàng | 영업부' },
  { khoa: 'CHO_DUYET_MAU', ten: 'Chờ khách hàng duyệt mẫu', ten_kr: '고객 샘플 승인 대기', nguyen_nhan: 'Chờ khách hàng duyệt mẫu | 고객 샘플 승인 대기', bp: 'P. Bán Hàng | 영업부' },
  { khoa: 'CHO_THONG_TIN', ten: 'Chờ thông tin', ten_kr: '정보 대기', nguyen_nhan: 'Chờ thông tin khách hàng (rập + mẫu) | 고객 정보 대기 (패턴 + 샘플)', bp: 'P. Bán Hàng | 영업부' },
  { khoa: 'KT_FILM_KHUON_MUC', ten: 'Chờ film khuôn mực', ten_kr: '필름 대기 / 금형 대기 / 잉크 대기', nguyen_nhan: 'Chờ film khuôn mực từ PKT | 필름 대기 / 금형 대기 / 잉크 대기 (기술부)', bp: 'P. Kỹ thuật | 기술부' },
  { khoa: 'KT_FILM_KHUON', ten: 'Chờ film khuôn', ten_kr: '필름 대기 / 금형 대기', nguyen_nhan: 'Chờ film khuôn từ PKT | 필름 대기 / 금형 대기 (기술부)', bp: 'P. Kỹ thuật | 기술부' },
];
function nhomOpen(open, sale, cho) {
  const mes = new Map(open.nhom.map((n) => [n.khoa, n]));
  const rong = cho ? KHOI_CHO : { don: 0, ma: 0, phan: 0, sl: 0 };
  const mau = NHOM_MAU.map((m) => {
    const tuFile = sale && sale.nhom ? sale.nhom[m.khoa] : null;
    return { ...rong, theo_ngay: [], ...m, ...(tuFile || mes.get(m.khoa) || {}), tu_file: !!tuFile };
  });
  return [...mau, ...open.nhom.filter((n) => !NHOM_MAU.some((m) => m.khoa === n.khoa))];
}

// `sl` = số liệu BE (live hoặc bản chốt) · `nhap` = ô nhập tay · `xuat` = dựng cho file (bỏ phần chỉ có trên màn hình).
export function dungMoHinh({ sl, nhap = {}, ngay, xuat = false }) {
  const k = [];
  const cho = !!(sl && sl.dang_tinh_ton);
  const t = cho ? {
    ...sl, tong: KHOI_CHO, open: { ...KHOI_CHO, nhom: [] }, ready: KHOI_CHO, release: KHOI_CHO,
    release1: { ...sl.release1, khong_trung: { ...((sl.release1 || {}).khong_trung || {}), pt_sl: CHO, pt_don: CHO } },
    finish: { muc_tieu: KHOI_CHO, ket_qua: KHOI_CHO, chua_dat: KHOI_CHO },
    done: { muc_tieu: KHOI_CHO, da_xac_nhan: KHOI_CHO, cho_xac_nhan: KHOI_CHO },
  } : (sl || {});
  const tong = t.tong || { don: 0, sl: 0 };
  const open = t.open || { nhom: [] };
  const ready = t.ready || {};
  const rel = t.release || {};
  const sale = nhap.sale_open || null;
  const dsNhomOpen = nhomOpen(open, sale, cho);
  const r1 = t.release1 || { nhom: [], tong: {}, khong_trung: {} };

  k.push({ k: 'tieu_de', dong: [
    { v: 'CÔNG TY TNHH THUẬN HƯNG LONG AN | THUAN HUNG LONG AN 유한회사', co: 'vua', dam: true },
    { v: 'Phòng Kế hoạch | 기획 부서', co: 'nho' },
    { v: 'BÁO CÁO ĐIỀU PHỐI NHÀ MÁY (OPEN – READY – RELEASE)', co: 'lon', dam: true },
    { v: '공장 운영 조정 보고서 (OPEN – READY – RELEASE)', co: 'lon', dam: true },
  ] });
  k.push({ k: 'thong_tin', dong: [
    ['Ngày | 날짜', C(ngayVN(ngay))],
    ['Người lập | 작성자', nhapO(nhap, 'nguoi_lap')],
  ] });

  // ── I. SNAPSHOT ──
  k.push({ k: 'muc', v: 'I. TỔNG QUAN NHANH (SNAPSHOT) – TỒN TẠI NHÀ MÁY | I. 빠른 개요 (SNAPSHOT) – 공장 내 재고' });
  k.push({ k: 'thong_tin', dong: [
    ['- Tổng số đơn | 총 주문 수', C(`${so(tong.don)} đơn/건`)],
    ['- Tổng sản lượng | 총 생산량', C(`${so(tong.sl)} (100%)`)],
    ['- Đã RELEASE | RELEASE 완료', C(`${so(rel.sl)} (${pt(rel.pt_sl)})`)],
    ['- Đang READY | READY 상태', C(`${so(ready.sl)} (${pt(ready.pt_sl)})`)],
    ['- Đang OPEN | OPEN 상태', C(`${so(open.sl)} (${pt(open.pt_sl)})`)],
  ] });

  // ── II.1 OPEN ──
  k.push({ k: 'muc', v: 'II. PHÂN LOẠI TRẠNG THÁI ĐƠN HÀNG | 주문 상태 분류' });
  k.push({ k: 'muc', v: '2.1. OPEN (Chưa đủ điều kiện – CẤM RELEASE) | OPEN (조건 미충족 – RELEASE 금지)', nho: true });
  const COT_OPEN = [2.2, 1.2, 1, 1, 1.2, 2.4, 1.6];
  k.push({
    k: 'bang', cot: COT_OPEN,
    dau: [[H('Nhóm lỗi | 오류 유형'), DAU_DON, DAU_MA, DAU_PHAN, DAU_SL, H('Nguyên nhân | 원인'), H('BP Phụ trách\n| 담당 부서')]],
    dong: dsNhomOpen.map((n) => [
      C(`${n.ten}\n${n.ten_kr}`, { canh: 'giua' }), N(n.don, { dam: true }), N(n.ma, { dam: true }), N(n.phan, { dam: true }),
      N(n.sl, { dam: true }), C(n.nguyen_nhan || n.ten, { canh: 'giua' }), C(n.bp, { canh: 'giua' }),
    ]),
  });
  k.push({ k: 'chu', v: `Tổng OPEN | OPEN 총계        ${so(open.don)} đơn/건        ${pt(open.pt_don)}`, dam: true, thut: true });
  if (sale) {
    k.push({ k: 'chu', v: `Chờ in mẫu / duyệt mẫu / thông tin: theo file Sale "${sale.ten_file}"${sale.bo_trung ? ` (bỏ ${so(sale.bo_trung)} dòng trùng code)` : ''} — không cộng vào Tổng OPEN (tổng tính theo đợt vải trên MES).` });
  }
  k.push({ k: 'doan', nhan: 'Nhận xét:', o: nhapO(nhap, 'nhan_xet') });
  dsNhomOpen.filter((n) => (n.theo_ngay || []).length).forEach((n) => {
    k.push({ k: 'chu', v: `${n.ten} | ${n.ten_kr}: Số ngày tồn so với ngày đơn hàng`, dam: true });
    const dong = gopDoc(gopDoc((n.theo_ngay || []).map((r) => [
      C(r.so_ngay == null ? '—' : `${so(r.so_ngay)} ngày`, { canh: 'giua' }), N(r.don), N(r.ma), N(r.phan), N(r.sl),
      C(r.nguyen_nhan || n.nguyen_nhan || n.ten, { canh: 'giua' }), C(n.bp, { canh: 'giua' }),
    ]), 6), 5);
    dong.push([C('TOTAL (không trùng) |\n총계 (중복 제외)', { dam: true, canh: 'giua' }), N(n.don, { dam: true }), N(n.ma, { dam: true }),
      N(n.phan, { dam: true }), N(n.sl, { dam: true }), C(''), C('')]);
    k.push({
      k: 'bang', cot: COT_OPEN,
      dau: [[H('Số ngày tồn\n주문일 대비 체류일수'), DAU_DON, DAU_MA, DAU_PHAN, DAU_SL, H('Nguyên nhân | 원인'), H('BP Phụ trách\n| 담당 부서')]],
      dong,
    });
  });
  k.push({ k: 'chu', v: 'Kết luận | 결론: Không đủ điều kiện sản xuất – KHÔNG RELEASE | 생산 조건 미충족 – RELEASE 불가', dam: true });

  // ── 2.2 READY ──
  k.push({ k: 'muc', v: '2.2. READY (Đủ điều kiện – SẴN SÀNG SẢN XUẤT) | 2. READY (조건 충족 – 생산 준비 완료)', nho: true });
  k.push({
    k: 'bang', cot: [1.4, 1.4, 1.4, 1.8, 3],
    dau: [[DAU_DON, H('Mã | 품번'), H('Phần | 공정'), H('Sản lượng (pcs) | 생산량 (pcs)'), H('Trạng thái | 상태')]],
    dong: [[N(ready.don, { dam: true }), N(ready.ma, { dam: true }), N(ready.phan, { dam: true }), N(ready.sl, { dam: true }),
      hop(true, 'OK | 정상', 'FAIL | 불량')]],
  });
  k.push({ k: 'chu', v: `Tổng READY | READY 총계        ${so(ready.don)} đơn/건        ${pt(ready.pt_don)}`, dam: true });
  k.push({ k: 'chu', v: 'Kết luận/결론: Được phép RELEASE | RELEASE 가능', dam: true });

  // ── 2.3 RELEASE 1 ──
  k.push({ k: 'muc', v: '2.3. RELEASE 1 (phát sinh trong ngày | 당일 발생)', nho: true });
  const COT_R = [1.6, 1.2, 1, 1, 1.2, 2.6];
  const dongR1 = r1.nhom.map((n) => [C(`${n.ten} | ${n.ten_kr}`, { canh: 'giua' }), N(n.don), N(n.ma), N(n.phan), N(n.sl), hop(!n.loi)]);
  dongR1.push([C('TOTAL | 총계', { dam: true, canh: 'giua' }), N(r1.tong.don, { dam: true }), N(r1.tong.ma, { dam: true }),
    N(r1.tong.phan, { dam: true }), N(r1.tong.sl, { dam: true }), hop(!r1.nhom.some((n) => n.loi), 'OK | 정상', 'Lỗi')]);
  dongR1.push([C('TOTAL (không trùng) |\n총계 (중복 제외)', { dam: true, canh: 'giua' }), N(r1.khong_trung.don, { dam: true }),
    N(r1.khong_trung.ma, { dam: true }), N(r1.khong_trung.phan, { dam: true }), N(r1.khong_trung.sl, { dam: true }), C('')]);
  k.push({ k: 'bang', cot: COT_R, dau: [[H('Chuyền | 라인'), DAU_DON, DAU_MA, DAU_PHAN, DAU_SL, H('Tình trạng | 상태')]], dong: dongR1 });
  k.push({ k: 'chu', v: `Tổng RELEASE 1        ${so(r1.khong_trung.don)} đơn/건        ${pt(r1.khong_trung.pt_don)}`, dam: true, thut: true });

  // ── 2.4 TEST RUN / TEST RUN FAILED ──
  const COT_T = [1.6, 1.2, 1, 1, 3.8];
  const tr = t.test_run || {};
  const tf = t.test_fail || {};
  k.push({ k: 'muc', v: '2.4. TEST RUN (trong ngày | 당일)', nho: true });
  k.push({ k: 'bang', cot: COT_T, dau: [[H(''), DAU_DON, DAU_MA, DAU_PHAN, H('Tình trạng | 상태')]],
    dong: [[C('TOTAL', { dam: true, canh: 'giua' }), N(tr.don), N(tr.ma), N(tr.phan), hop(true)]] });
  k.push({ k: 'chu', v: `TỔNG TEST RUN        ${so(tr.don)} đơn/건`, dam: true, thut: true });
  k.push({ k: 'muc', v: '2.4. TEST RUN FAILED (trong ngày | 당일)', nho: true });
  k.push({ k: 'bang', cot: COT_T, dau: [[H(''), DAU_DON, DAU_MA, DAU_PHAN, H('Tình trạng | 상태')]],
    dong: [[C('TOTAL', { dam: true, canh: 'giua' }), N(tf.don), N(tf.ma), N(tf.phan), hop(!(tf.phan > 0))]] });
  if (tf.khong_test != null) {
    k.push({ k: 'chu', v: `Gồm: không test run ${so(tf.khong_test)} phần · test không đạt vẫn cho in ${so(tf.loi_cho_in)} phần` });
  }
  k.push({ k: 'chu', v: `TỔNG TEST RUN FAILED        ${so(tf.don)} đơn/건`, dam: true, thut: true });

  // ── 2.5 RELEASE 2 ──
  const r2 = t.release2 || {};
  k.push({ k: 'muc', v: '2.5. RELEASE 2 (trong ngày | 당일)', nho: true });
  k.push({ k: 'bang', cot: COT_R, dau: [[H('Chuyền | 라인'), DAU_DON, DAU_MA, DAU_PHAN, DAU_SL, H('Tình trạng | 상태')]],
    dong: [[C('TOTAL', { dam: true, canh: 'giua' }), N(r2.don, { dam: true }), N(r2.ma, { dam: true }), N(r2.phan, { dam: true }),
      N(r2.sl, { dam: true }), hop(!r2.loi)]] });
  k.push({ k: 'chu', v: `Tổng RELEASE 2        ${so(r2.don)} đơn/건`, dam: true, thut: true });

  // ── 2.6 CẤM RELEASE / 2.7 VI PHẠM HỆ ──
  const cam = t.cam_release || [];
  k.push({ k: 'muc', v: '2.6. DANH SÁCH ĐƠN CẤM RELEASE (trong ngày | 당일)', nho: true });
  k.push({
    k: 'bang', cot: [1.5, 1.6, 1.2, 1.1, 1.1, 1, 3],
    dau: [[H('PO'), H('Mã hàng'), H('Màu vải'), H('Kích vải'), H('Kích phim'), H('SL RELEASE'), H('Nguyên nhân')]],
    dong: cam.length ? cam.map((r) => [C(r.po, { canh: 'giua' }), C(r.ma_hang, { canh: 'giua' }), C(r.mau_vai, { canh: 'giua' }),
      C(r.kich_vai, { canh: 'giua' }), C(r.kich_phim, { canh: 'giua' }), N(r.sl), C(r.nguyen_nhan, { canh: 'giua' })])
      : [[C('Đã kiểm tra và không phát sinh', { gc: 7, canh: 'giua' })]],
  });
  k.push({ k: 'chu', v: `Đơn cấm Release:        ${so(t.cam_don)} đơn/건`, dam: true });
  const vp = t.vi_pham || [];
  k.push({ k: 'muc', v: '2.7. DANH SÁCH ĐƠN VI PHẠM HỆ (trong ngày | 당일)', nho: true });
  k.push({
    k: 'bang', cot: [1.5, 1.6, 1.1, 1, 1, 1, 1.2, 1.8, 1.4],
    dau: [[H('PO'), H('Mã hàng'), H('Màu vải'), H('Kích vải'), H('Kích phim'), H('SL Release'), H('Owner'), H('Nguyên nhân'), H('Mức độ cảnh báo')]],
    dong: vp.length ? vp.map((r) => [C(r.po, { canh: 'giua' }), C(r.ma_hang, { canh: 'giua' }), C(r.mau_vai, { canh: 'giua' }),
      C(r.kich_vai, { canh: 'giua' }), C(r.kich_phim, { canh: 'giua' }), N(r.sl), C(r.owner, { canh: 'giua' }),
      C(r.nguyen_nhan, { canh: 'giua' }), C(r.muc_do, { canh: 'giua', nen: 'do', mau: 'do' })])
      : [[C('Đã kiểm tra và không phát sinh', { gc: 9, canh: 'giua' })]],
  });
  k.push({ k: 'chu', v: `Đơn vi phạm hệ:        ${so(t.vi_pham_don)} đơn/건`, dam: true });

  // ── 2.8 FINISH ──
  const fi = t.finish || { muc_tieu: {}, ket_qua: {}, chua_dat: {} };
  const CHI_SO = [['po', 'PO'], ['ma', 'MÃ | 품번'], ['phan', 'PHẦN | 공정'], ['sl', 'SỐ LƯỢNG (PCS)\n| 수량 (PCS)']];
  k.push({ k: 'muc', v: '2.8. FINISH (Sửa hàng: tồn đầu ngày + phát sinh trong ngày | 수선: 전일 재고 + 당일 발생)', nho: true });
  k.push({
    k: 'bang', cot: [1.6, 1.4, 1.4, 1.2, 3.2, 1.3, 1.1],
    dau: [[H('Chỉ số | 지표'), H('Mục tiêu hôm nay'), H('Kết quả hôm nay'), H('Chưa đạt mục\ntiêu'), H('Nguyên nhân chưa đạt mục tiêu'),
      H('Owner'), H('Thời hạn đóng')]],
    dong: CHI_SO.map(([key, ten], i) => [
      C(ten, { dam: true, canh: 'giua' }), N(fi.muc_tieu[key], { dam: true }), N(fi.ket_qua[key], { dam: true }), N(fi.chua_dat[key], { dam: true }),
      // Mặc định: nguyên nhân = số phần còn chờ sửa theo dây chuyền (BE tự ghi) · owner "Linda, Hiếu" · thời hạn "Đang cập nhật".
      ...(i === 0 ? [nhapO(nhap, 'finish.nguyen_nhan', { gd: 4, canh: 'giua', dai: true, macDinh: cho ? '' : (fi.nguyen_nhan || '') }),
        nhapO(nhap, 'finish.owner', { gd: 4, canh: 'giua', macDinh: 'Linda, Hiếu' }),
        nhapO(nhap, 'finish.han', { gd: 4, canh: 'giua', macDinh: 'Đang cập nhật' })] : []),
    ]),
  });

  // ── 2.9 DONE ──
  const dn = t.done || { muc_tieu: {}, da_xac_nhan: {}, cho_xac_nhan: {} };
  k.push({ k: 'muc', v: '2.9. DONE (phần đã FINISH trong ngày | 당일 FINISH 완료분)', nho: true });
  k.push({
    k: 'bang', cot: [1.6, 1.4, 1.4, 1.4, 4],
    dau: [
      [H('Chỉ số | 지표', { gd: 3 }), H('Mục tiêu hôm nay', { gd: 3 }), H('Kết quả hôm nay (lũy kế)', { gc: 3 })],
      [H('Phòng Bán hàng', { gc: 3 })],
      [H('Đã xác nhận'), H('Đang chờ xác nhận'), H('Nghẽn cụ thể (nếu có)')],
    ],
    dong: CHI_SO.map(([key, ten], i) => [
      C(ten, { dam: true, canh: 'giua' }), N(dn.muc_tieu[key], { dam: true }), N(dn.da_xac_nhan[key], { dam: true }),
      N(dn.cho_xac_nhan[key], { dam: true }),
      ...(i === 0 ? [nhapO(nhap, 'done.nghen_bh', { gd: 4, canh: 'giua', dai: true })] : []),
    ]),
  });

  // ── 3. NGHẼN ──
  k.push({ k: 'muc', v: '3. NGHẼN HỆ THỐNG | 시스템 병목', mau: 'do' });
  k.push(bangDanhSach(nhap, 'nghen',
    [H('Nghẽn'), H('Nguyên nhân'), H('Ảnh hưởng'), H('Owner'), H('Thời hạn xử lý')], [1.8, 2.6, 2.2, 1.2, 1.1], xuat));

  // ── 4. QUYẾT ĐỊNH ──
  k.push({ k: 'muc', v: '4. QUYẾT ĐỊNH ĐIỀU PHỐI (PHÒNG KẾ HOẠCH) | 운영 조정 결정 (기획부 )' });
  k.push({ k: 'chu', v: '4.1. Chỉ RELEASE các đơn đạt READY 100% | READY 100% 오더만 RELEASE' });
  k.push({ k: 'chu', v: '4.2. Tạm dừng toàn bộ đơn thuộc OPEN | OPEN 오더 전체 일시 중지' });
  k.push({ k: 'doan', nhan: '4.3. Ưu tiên sản xuất | 생산 우선 적용:', o: nhapO(nhap, 'uu_tien'), cung: true });
  k.push({ k: 'doan', nhan: '4.4. Giãn / dời đơn | 오더 지연 / 이동 :', o: nhapO(nhap, 'gian_doi'), cung: true });
  const COT_TOP = [1.3, 1.4, 1.1, 0.9, 0.9, 0.8, 2.4, 1.3, 1.1];
  const DAU_TOP = [H('PO'), H('Mã hàng'), H('Màu vải'), H('Kích vải'), H('Kích phim'), H('SL Release')];
  // 4.5: khách VIP (SL · SL-GLOVIS · KN · VN-* · SG-*) có đợt CHƯA Release 1, hạn giao đã qua, phần in chưa giao đủ (BE `ds_release_mai`).
  k.push({ k: 'muc', v: '4.5. Danh sách đơn phải RELEASE ngày mai (khách VIP trễ hạn giao)', mau: 'do', nho: true });
  k.push(bangTuDong({
    nhap, ds: 'top_release', cot: COT_TOP, xuat, cho,
    dau: [...DAU_TOP, H('Lý do ưu tiên'), H('Nguy cơ nếu\nkhông RELEASE'), H('Owner')],
    tuDong: (t.ds_release_mai || []).map((r) => ({
      ...r, ly_do: `KH ${r.khach} – trễ ${so(r.tre_ngay)} ngày (hạn ${ngayVN(r.han_giao_hang)})\n${r.tinh_trang}`,
    })),
    cotTay: [['nguy_co', () => 'Trễ giao khách VIP'], ['owner', (r) => r.bp || '']],
  }));
  // 4.6: phần in bị QC READY · Test Run · OQC trả về trong ngày (BE `ds_hold`).
  k.push({ k: 'muc', v: '4.6. Danh sách đơn HOLD/Tạm dừng (QC READY · Test Run · OQC trả về trong ngày)', mau: 'do', nho: true });
  k.push(bangTuDong({
    nhap, ds: 'top_hold', cot: COT_TOP, xuat,
    dau: [...DAU_TOP.slice(0, 5), H('SL'), H('Lý do HOLD'), H('Điều kiện mở\nHOLD'), H('Owner')],
    tuDong: t.ds_hold || [],
    cotTay: [['dieu_kien', (r) => r.dieu_kien || ''], ['owner', (r) => r.bp || '']],
  }));
  return k;
}

// Tên file xuất: BAO_CAO_DIEU_PHOI_15-12-2026
export const tenFile = (ngay) => `BAO_CAO_DIEU_PHOI_${ngayVN(ngay).replace(/\//g, '-')}`;
