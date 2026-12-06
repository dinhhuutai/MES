// SƠ ĐỒ DÒNG CHẢY (nút giữa thanh đầu trang, 21/10/2026 — người dùng yêu cầu).
// Mỗi trạm: tên · việc · phòng phụ trách · NGUỒN OWNER (trạm `tram` và/hoặc checklist `checklist` của trang
// *Hệ thống › Owner checkpoint / checklist*, workflow hiện hành) · các ROUTE thuộc trạm đó (đánh dấu "đang ở đây").
// Nút chỉ hiện ở trang có route nằm trong danh sách — trang xác nhận của dòng chảy. Thêm trang mới vào dòng chảy ⇒
// thêm route vào đúng trạm ở đây.
// `con`: checklist con hiện thành dòng nhỏ (vd Film / Khuôn / Mực của Ready kỹ thuật).
export const TRAM_SO_DO = [
  { ma: 'DOT_VAI', ten: 'Đợt vải về', viec: 'Phần in lên MES', phong: 'Phòng bán hàng',
    checklist: ['DOT_VAI'], routes: ['/don-hang/phan-in'] },
  { ma: 'READY_KT', ten: 'Ready kỹ thuật', viec: 'Xác nhận Film · Khuôn · Mực', phong: 'Phòng kỹ thuật',
    tram: 'READY', con: [['FILM', 'Film'], ['KHUON', 'Khuôn'], ['MUC', 'Mực']], routes: ['/ky-thuat/ready'] },
  { ma: 'READY_QC', ten: 'Ready IQC', viec: 'QC xác nhận Ready', phong: 'Phòng QC',
    checklist: ['QC_XAC_NHAN'], routes: ['/chat-luong/ready-qc'] },
  { ma: 'RELEASE_1', ten: 'Release 1', viec: 'Lập kế hoạch sản xuất', phong: 'Phòng kế hoạch',
    tram: 'RELEASE_1', routes: ['/ke-hoach/release-1', '/ke-hoach/ke-hoach-tam', '/ke-hoach/tao-dot-san-xuat', '/ke-hoach/lap-lai'] },
  { ma: 'TEST_RUN', ten: 'Test run', viec: 'QA test in', phong: 'Phòng QC',
    tram: 'TEST_RUN', checklist: ['TEST_QA', 'TEST_CNSP'], routes: ['/chat-luong/test-run'] },
  { ma: 'RELEASE_2', ten: 'Release 2', viec: 'Xác nhận cho in', phong: 'Phòng kế hoạch',
    tram: 'RELEASE_2', routes: ['/ke-hoach/release-2'] },
  { ma: 'SAN_XUAT', ten: 'Sản xuất', viec: 'Xác nhận chạy · in tem', phong: 'Sản xuất',
    tram: 'SAN_XUAT', routes: ['/san-xuat/xac-nhan-chay'] },
  { ma: 'CHO_KHO', ten: 'Chờ khô', viec: 'Xe phơi', phong: 'Sản xuất', tram: 'CHO_KHO', routes: [] },
  { ma: 'KIEM', ten: 'KCS', viec: 'Kiểm hàng · phân loại lỗi', phong: 'KCS',
    tram: 'KIEM', routes: ['/san-xuat/kcs', '/san-xuat/phan-loai-loi'] },
  { ma: 'SUA', ten: 'Sửa', viec: 'Sửa hàng lỗi', phong: 'KCS', tram: 'SUA', routes: ['/san-xuat/sua'] },
  { ma: 'OQC', ten: 'OQC', viec: 'Kiểm bốc mẫu trước giao', phong: 'Phòng QC', tram: 'OQC', routes: ['/chat-luong/oqc'] },
  { ma: 'GIAO', ten: 'Giao hàng', viec: 'Tích tem · in phiếu giao', phong: 'Phòng bán hàng',
    tram: 'DONE_DELIVERY', routes: ['/giao-hang'] },
];

// Trạm của trang đang mở (null ⇒ trang không thuộc dòng chảy ⇒ không hiện nút).
export function tramCuaTrang(pathname) {
  const p = String(pathname || '').replace(/\/+$/, '');
  return TRAM_SO_DO.find((t) => t.routes.some((r) => p === r)) || null;
}

// Owner của 1 trạm từ dữ liệu `GET /dashboard/so-do-dong-chay` ({ tram: {MA: [...]}, checkpoint: {MA: [...]} }).
// Gộp trạm + checklist chính, bỏ trùng tên (giữ bản "chịu trách nhiệm" nếu cùng người có cả 2 loại), rồi gom theo
// ghi chú phạm vi: [{ ghiChu, nguoi: [{ten, chinh}] }] — nhóm không ghi chú đứng đầu.
export function ownerCuaTram(t, data) {
  const ds = [
    ...((t.tram && data?.tram?.[t.tram]) || []),
    ...(t.checklist || []).flatMap((c) => data?.checkpoint?.[c] || []),
  ];
  return gomOwner(ds);
}
export function gomOwner(ds) {
  const theoTen = new Map();
  ds.forEach((o) => {
    const k = `${o.ghi_chu || ''}|${o.ten}`;
    const cu = theoTen.get(k);
    if (!cu) theoTen.set(k, { ten: o.ten, ghiChu: o.ghi_chu || '', chinh: o.loai === 'CHIU_TRACH_NHIEM' });
    else if (o.loai === 'CHIU_TRACH_NHIEM') cu.chinh = true;
  });
  const nhom = new Map();
  [...theoTen.values()].forEach((o) => {
    if (!nhom.has(o.ghiChu)) nhom.set(o.ghiChu, []);
    nhom.get(o.ghiChu).push(o);
  });
  return [...nhom.entries()]
    .sort((a, b) => (a[0] === '' ? -1 : b[0] === '' ? 1 : 0))
    .map(([ghiChu, nguoi]) => ({ ghiChu, nguoi: nguoi.sort((x, y) => Number(y.chinh) - Number(x.chinh)) }));
}

// ─── TÌM CODE PHẦN ĐANG Ở TRẠM NÀO (26/10/2026) ───────────────────────────────────────────────────────────────
// Dữ liệu `GET /dashboard/so-do-dong-chay/tim` (1 phần in): `dots` = từng đợt vải sống + giai đoạn (`dotStageCase`
//   backend — cùng luật Dashboard / chip Danh sách phần in) · `tem` = sổ cái tem sau sản xuất · `dang_o_gn`.
// ⇒ { MA_TRAM: [{ chu, phu, xong }] } — `xong` = đã qua (đã giao) để vẽ nhạt. Đợt ở giai đoạn sau sản xuất (tem đã
//   in) không ghi theo đợt mà theo TEM (1 lệnh có tem rải nhiều trạm).
const TRAM_THEO_STAGE = {
  READY_KT: 'READY_KT', READY_QA: 'READY_QC', RELEASE_1: 'RELEASE_1', TESTRUN_CNSP: 'TEST_RUN', TESTRUN_QA: 'TEST_RUN',
  RELEASE_2: 'RELEASE_2', CHO_SAN_XUAT: 'SAN_XUAT', SAN_XUAT: 'SAN_XUAT', GIA_CONG: 'RELEASE_1',
};
const NHAN_STAGE = {
  READY_KT: 'chờ Kỹ thuật xác nhận', READY_QA: 'chờ QC xác nhận', RELEASE_1: 'chờ Release 1', TESTRUN_CNSP: 'chờ test',
  TESTRUN_QA: 'chờ QA test', RELEASE_2: 'chờ duyệt Release 2', CHO_SAN_XUAT: 'chờ xác nhận chạy', SAN_XUAT: 'đang chạy',
  GIA_CONG: 'đang ở Gia công (Kế hoạch › Gia công)',
};
const so = (n) => Number(n || 0).toLocaleString('vi-VN');
export function viTriTheoTram(p) {
  const m = {};
  const them = (ma, x) => { (m[ma] = m[ma] || []).push(x); };
  if (!p) return m;
  if (p.dang_o_gn) {
    them('DOT_VAI', { chu: 'Đang trả về Giao nhận sửa thông tin', phu: 'Tạm rời các màn READY → Chờ chạy tới khi GN xác nhận lại trên ERP' });
  }
  // Phần in 2 công đoạn (02/12/2026): BE trả 1 dòng / CÔNG ĐOẠN của đợt (`cong_doan` = In · In kiếng · Ép · Logo) ⇒ mỗi công
  //   đoạn tô đúng trạm của nó (vd In ở Test Run, Logo ở Chờ chạy).
  (p.dots || []).forEach((d) => {
    const ma = TRAM_THEO_STAGE[d.stage];
    if (!ma) return;
    them(ma, {
      chu: `Đợt ${d.thu_tu}/${d.so_dot}${d.cong_doan ? ` · ${d.cong_doan}` : ''} · ${so(d.sl)} pcs — ${NHAN_STAGE[d.stage] || d.stage}`,
      phu: [d.ma_lenh, d.ma_chuyen && `chuyền ${d.ma_chuyen}`].filter(Boolean).join(' · '),
    });
  });
  const t = p.tem || {};
  const tem = (ma, n, sl, viec) => { if (n > 0) them(ma, { chu: `${so(n)} tem · ${so(sl)} pcs — ${viec}` }); };
  tem('CHO_KHO', t.cho_kho_tem, t.cho_kho_sl, 'đang phơi');
  tem('KIEM', t.kcs_tem, t.kcs_sl, 'chờ kiểm');
  tem('SUA', t.sua_tem, t.sua_sl, 'chờ sửa');
  tem('OQC', t.oqc_tem, t.oqc_sl, 'chờ OQC');
  tem('GIAO', t.cho_giao_tem, t.cho_giao_sl, 'chờ GN tích tem / in phiếu giao');
  if (t.da_giao_sl > 0) them('GIAO', { chu: `Đã giao ${so(t.da_giao_sl)} pcs`, xong: true });
  return m;
}

// ─── TÌM THEO MÃ TEM (10/11/2026) ──────────────────────────────────────────────────────────────────────────────
// `tem_tim` của `GET /dashboard/so-do-dong-chay/tim` (BE `timTemSoDo`) = sổ cái của RIÊNG 1 tem tách theo trạm sau sản xuất
//   (cùng tên trường khối `tem` gộp theo phần in) ⇒ { MA_TRAM: [{ chu, phu, xong }] } — chỉ vị trí của tem đó.
export function viTriCuaTem(t) {
  const m = {};
  if (!t) return m;
  const them = (ma, x) => { (m[ma] = m[ma] || []).push(x); };
  const ma = t.ma_quet || t.ma_tem;
  const phu = [t.ma_lenh, t.ma_chuyen && `chuyền ${t.ma_chuyen}`].filter(Boolean).join(' · ');
  const o = (maTram, sl, viec) => { if (sl > 0) them(maTram, { chu: `Tem ${ma} · ${so(sl)} pcs — ${viec}`, phu }); };
  o('CHO_KHO', t.cho_kho_sl, 'đang phơi');
  o('KIEM', t.kcs_sl, 'chờ kiểm');
  o('SUA', t.sua_sl, 'chờ sửa');
  o('OQC', t.oqc_sl, 'chờ OQC');
  o('GIAO', t.cho_giao_sl, 'chờ GN tích tem / in phiếu giao');
  if (t.da_giao_sl > 0) them('GIAO', { chu: `Tem ${ma}: đã giao ${so(t.da_giao_sl)} pcs`, phu, xong: true });
  return m;
}
// Câu tình trạng của tem khi KHÔNG còn nằm ở trạm nào (hủy · chờ công đoạn sau · giao hết · loại).
export function tinhTrangTem(t, tramCoHang) {
  if (!t) return '';
  if (t.trang_thai === 'HUY') return 'Tem đã bị hủy — không nằm ở trạm nào.';
  if (tramCoHang.length) return `Đang ở: ${tramCoHang.map((x) => x.ten).join(' · ')}`;
  if (t.trang_thai === 'CHO_CD_SAU') return 'Phần in 2 công đoạn: cùng đợt vải đã được KCS ở công đoạn kia — tem này ẩn khỏi KCS (admin mở lại được ở Danh sách tem in).';
  if (t.da_giao_sl > 0) return 'Tem đã giao hết — không còn ở trạm nào.';
  return 'Tem không còn hàng ở trạm nào (đã xử lý hết).';
}
