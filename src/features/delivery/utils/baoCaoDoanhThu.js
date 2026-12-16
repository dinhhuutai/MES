// ─────────────────────────────────────────────────────────────────────────────
// BÁO CÁO DOANH THU (16/12/2026, người dùng yêu cầu — trang *Giao hàng › Báo cáo doanh thu*), khuôn tờ "BÁO CÁO DOANH THU" của ERP.
// Bảng trên trang và Excel (`exportBaoCaoDoanhThu`) dựng từ CÙNG bộ cột này — sửa cột ở ĐÂY.
//   · 1 dòng / phần in (BE `delivery.repository.baoCaoDoanhThu`). Nút trượt:
//       CHƯA GIAO = tem GN đã tích còn giao (lọc ngày tích) ⇒ điền nhóm **Kiểm hàng** (Số lượng · Doanh thu tạm tính);
//       ĐÃ GIAO   = phiếu giao đã giao (lọc ngày giao)      ⇒ điền nhóm **Giao hàng** (Số lượng · Doanh thu).
//   · Doanh thu = SL × đơn giá phần in (ERP `Dongia`, VND), BE làm tròn 2 số lẻ từng dòng; phần in chưa có giá ⇒ trống.
//   · Cột MES không có dữ liệu (Nhóm · Buyer · Dong SP · Dòng SP · nguyên tệ · Giá vốn · Đối chiếu xuất HĐ · Giao không tem · Loại ·
//     SL / DT gia công) GIỮ KHUNG, để trống (người dùng chốt 16/12/2026).
//   · Cuối bảng có dòng TỔNG (cộng các cột số).
// ─────────────────────────────────────────────────────────────────────────────

export const CHE_DO_DT = [
  { v: 'CHUA_GIAO', label: 'Chưa giao' },
  { v: 'DA_GIAO', label: 'Đã giao' },
];

const so = (v) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const kiem = (cd) => cd === 'CHUA_GIAO';

// `nhom` = ô gộp hàng tiêu đề trên (không có ⇒ ô tiêu đề gộp dọc 2 hàng) · `ma` = hàng mã trường (hàng 3 tờ mẫu)
// · `so` = cột số (canh phải, cộng ở dòng tổng) · `w` = độ rộng Excel.
export const COT_DT = [
  { k: 'nhom', ten: 'Nhóm', ma: 'Nhóm', w: 8, val: () => null },
  { k: 'khach', ten: 'Khách hàng', ma: 'Khách hàng', w: 14, val: (r) => r.ten_khach_hang },
  { k: 'buyer', ten: 'Buyer', ma: 'Buyer', w: 10, val: () => null },
  { k: 'don', ten: 'Đơn hàng', ma: 'Đơn hàng', w: 20, val: (r) => r.ma_don_hang },
  { k: 'so_dh', ten: 'Số DH', ma: 'Số DH', w: 14, val: (r) => r.so_po },
  { k: 'dong_sp_hh', nhom: 'Hàng hóa', ten: 'Dong SP', ma: 'Dong SP', w: 9, val: () => null },
  { k: 'ma_hang', nhom: 'Hàng hóa', ten: 'Mã hàng', ma: 'Mã hàng', w: 22, val: (r) => r.ma_hang },
  { k: 'mau_vai', nhom: 'Hàng hóa', ten: 'Màu vải', ma: 'Màu vải', w: 14, val: (r) => r.mau_vai },
  { k: 'kich_vai', nhom: 'Hàng hóa', ten: 'Kích vải', ma: 'Kích vải', w: 14, val: (r) => r.kich_vai },
  { k: 'kich_phim', nhom: 'Hàng hóa', ten: 'Kích phim', ma: 'Kích phim', w: 11, val: (r) => r.kich_phim },
  { k: 'mau_in', nhom: 'Hàng hóa', ten: 'Màu in', ma: 'Màu in', w: 11, val: (r) => r.mau_in },
  { k: 'tinh_chat', nhom: 'Hàng hóa', ten: 'Tính chất in', ma: 'Tính chất in', w: 11, val: (r) => r.tinh_chat_in },
  { k: 'do_in', nhom: 'Hàng hóa', ten: 'Độ in', ma: 'Độ in', w: 8, val: (r) => r.do_in },
  { k: 'ddhid', ten: 'DDHID', ma: 'ddhid', w: 16, val: (r) => r.ddh_id },
  { k: 'ddhsubid', ten: 'DDHS UBID', ma: 'ddhsubid', w: 9, val: (r) => r.ddh_sub_id },
  { k: 'dong_sp', ten: 'Dòng SP', ma: 'Dòng SP', w: 9, val: () => null },
  { k: 'sldh', ten: 'Số lượng đơn hàng', ma: 'SLDH', w: 11, so: true, val: (r) => so(r.so_luong_don_hang) },
  { k: 'sl_kiem', nhom: 'Kiểm hàng', ten: 'Số lượng', ma: 'SL kiểm', w: 11, so: true, val: (r, cd) => (kiem(cd) ? so(r.so_luong) : null) },
  { k: 'dt_tam', nhom: 'Kiểm hàng', ten: 'Doanh thu tạm tính', ma: 'DT Tạm', w: 14, so: true, val: (r, cd) => (kiem(cd) ? so(r.doanh_thu) : null) },
  { k: 'sl_giao', nhom: 'Giao hàng', ten: 'Số lượng', ma: 'Slgiao', w: 11, so: true, val: (r, cd) => (kiem(cd) ? null : so(r.so_luong)) },
  { k: 'dt_giao', nhom: 'Giao hàng', ten: 'Doanh thu', ma: 'Doanh thu', w: 14, so: true, val: (r, cd) => (kiem(cd) ? null : so(r.doanh_thu)) },
  { k: 'nt', nhom: 'Doanh thu theo nguyên tệ', ten: '$', ma: 'NT', w: 7, val: () => null },
  { k: 'nt_dt_tam', nhom: 'Doanh thu theo nguyên tệ', ten: 'Doanh thu tạm tính', ma: 'Doanh thu', w: 12, so: true, val: () => null },
  { k: 'nt_dt', nhom: 'Doanh thu theo nguyên tệ', ten: 'Doanh thu', ma: 'Doanh thu', w: 12, so: true, val: () => null },
  { k: 'gia_von', nhom: 'Giá vốn', ten: 'Giá vốn', ma: 'Giá vốn', w: 11, so: true, val: () => null },
  { k: 'hd_sl', nhom: 'Đối chiếu xuất HĐ', ten: 'SL', ma: 'SL', w: 10, so: true, val: () => null },
  { k: 'hd_dt', nhom: 'Đối chiếu xuất HĐ', ten: 'DT', ma: 'Doanh thu', w: 12, so: true, val: () => null },
  { k: 'khong_tem', ten: 'Giao không tem', ma: 'Slkhongtem', w: 10, so: true, val: () => null },
  { k: 'loai', ten: 'Loại', ma: 'Loai', w: 7, val: () => null },
  { k: 'sl_gc', ten: 'SL gia công', ma: 'SL gia', w: 10, so: true, val: () => null },
  { k: 'dt_gc', ten: 'DT gia công', ma: 'DT gia', w: 12, so: true, val: () => null },
];

// Các nhóm cột vàng ở tờ mẫu (Đối chiếu xuất HĐ → DT gia công).
export const COT_VANG = new Set(['hd_sl', 'hd_dt', 'khong_tem', 'loai', 'sl_gc', 'dt_gc']);

// Hàng tiêu đề trên: [{ ten, span, nhom: bool, k }] — cột không nhóm ⇒ 1 ô gộp dọc.
export function hangNhom() {
  const out = [];
  COT_DT.forEach((c) => {
    const cuoi = out[out.length - 1];
    if (c.nhom && cuoi && cuoi.nhom && cuoi.ten === c.nhom) cuoi.span += 1;
    else out.push(c.nhom ? { ten: c.nhom, span: 1, nhom: true, k: c.k } : { ten: c.ten, span: 1, nhom: false, k: c.k });
  });
  return out;
}

// Tổng các cột số ⇒ { [k]: number | null } (cột toàn trống ⇒ null).
export function tongDoanhThu(rows, cheDo) {
  const t = {};
  COT_DT.filter((c) => c.so).forEach((c) => {
    let co = false; let s = 0;
    (rows || []).forEach((r) => { const v = c.val(r, cheDo); if (v != null) { co = true; s += v; } });
    t[c.k] = co ? Math.round(s * 100) / 100 : null;
  });
  return t;
}
