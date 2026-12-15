import { temCode, maTemNhan, laMaTemRieng } from '../../../utils/format';

// DÒNG TEM CHỜ GIAO — dùng chung màn *Danh sách tem giao* (`GiaoHangPage`) và modal *Thêm tem vào phiếu* (`ThemTemPhieuModal`).
// ⚠ Sửa luật ở ĐÂY, đừng chép ra chỗ thứ hai.

// ⚠ Giống màn OQC (mig 091): TEM CON đã mang sẵn mã `17…` ⇒ hiện THẲNG; tem gốc / dữ liệu cũ mới
//   ghép tiền tố theo nguồn. Dùng `temCode()` chứ không nối chuỗi — mã ERP 12 số phải THAY 2 số đầu.
// ⚠⚠ TEM 13 GIA CÔNG cũng mang mã riêng `13…` (06/09/2026) và đi ở nguồn KCS ⇒ ghép `15` sẽ
//   biến nó thành mã KHÔNG có thật, in lên phiếu giao là quét không ra. `maTemNhan` chặn ca đó.
export const maHienTemGiao = (r, nguon) => maTemNhan(r.ma_tem, nguon === 'SUA' ? 17 : 15, null, r.la_tem_sua);

// Mã quét được của 1 tem — khai ĐỦ biến thể tiền tố để ô quét khớp exact ngay lượt đầu.
// ⚠⚠ CHỈ sinh biến thể cho TEM GỐC (dãy `15`). Tem 17 (sửa đạt) và tem 13 (gia công về) mang mã
//   RIÊNG do ERP cấp — bịa biến thể `15…` từ chúng là tạo ra mã của DÃY KHÁC, có thể va vào tem thật
//   của lô khác rồi đưa nhầm hàng đi giao. (Cùng luật với `TichGiaoPage.maQuetCuaTem`.)
export const maQuetCuaTem = (r) => {
  if (!r || !r.ma_tem) return [];
  const ma = String(r.ma_tem);
  if (r.la_tem_sua || laMaTemRieng(ma)) return [ma];
  return [...new Set([ma, ...[13, 15, 16, 17].map((p) => temCode(ma, p))].filter(Boolean))];
};

// TÁCH mỗi tem theo NGUỒN: KCS (15-) + Sửa (17-) — như màn OQC, KHÔNG gộp 1 dòng.
// `_key` = tem_id + nguồn; `con_src` = SL còn giao của đúng nguồn đó.
export const tachDongTheoNguon = (tems) => {
  const out = [];
  (tems || []).forEach((r) => {
    const kcs = Number(r.con_giao_kcs);
    const sua = Number(r.con_giao_sua);
    if (r.con_giao_kcs == null && r.con_giao_sua == null) { // backend cũ chưa tách → 1 dòng tổng
      out.push({ ...r, _key: `${r.tem_id}-KCS`, nguon: 'KCS', con_src: Number(r.con_giao) || 0, ma_tem_display: r.ma_tem });
      return;
    }
    if (kcs > 0) out.push({ ...r, _key: `${r.tem_id}-KCS`, nguon: 'KCS', con_src: kcs, ma_tem_display: maHienTemGiao(r, 'KCS'), la_sua: !!r.la_tem_sua });
    if (sua > 0) out.push({ ...r, _key: `${r.tem_id}-SUA`, nguon: 'SUA', con_src: sua, ma_tem_display: maHienTemGiao(r, 'SUA'), la_sua: true });
  });
  return out;
};
