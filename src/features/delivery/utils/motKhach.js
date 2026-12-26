// 1 PHIẾU GIAO CHỈ 1 KHÁCH HÀNG — gương BE `delivery.service chanNhieuKhach` (so theo TÊN khách, danh mục có khách trùng tên).
//   Dòng tem mang `khach_list`; so NGUYÊN chuỗi (SG khác SG-CB, không dùng includes).
const chuanKhach = (s) => String(s || '').trim().toUpperCase();
export const cungKhach = (a, b) => chuanKhach(a) === chuanKhach(b);

// Các khách của những dòng đang chọn ⇒ [{ ten, soTem }], bỏ dòng không rõ khách.
export function dsKhachCuaDong(rows) {
  const m = new Map();
  (rows || []).forEach((r) => {
    const k = chuanKhach(r.khach_list);
    if (!k) return;
    if (!m.has(k)) m.set(k, { ten: String(r.khach_list).trim(), tem: new Set() });
    m.get(k).tem.add(r.tem_id);
  });
  return [...m.values()].map((x) => ({ ten: x.ten, soTem: x.tem.size }));
}
export const moTaKhach = (ds) => ds.map((k) => `${k.ten} (${k.soTem} tem)`).join(', ');
