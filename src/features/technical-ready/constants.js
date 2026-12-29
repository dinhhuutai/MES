// ─── MỤC KỸ THUẬT READY THEO KHÁCH HÀNG + TÍNH CHẤT IN ───────────────────────
// Gương của `backend/src/utils/tech.js` (`ktCan`) — **sửa luật phải sửa CẢ HAI**, nếu không giao diện và
// backend hiểu khác nhau (BE chặn nhưng FE vẫn cho bấm, hoặc ngược lại).
//
// LUẬT (16/12/2026 — thay luật 14/08 "Khuôn kéo theo Film"; + 16/11/2026):
//   · Khách THƯỜNG           → **Khuôn + Film + Mực**, mỗi mục xác nhận RIÊNG (Khuôn không còn tự đặt Film).
//                               Giờ xác nhận Film ⇒ nhãn phim cũ / phim mới (BE `utils/phimCuMoi.js`).
//   · Khách HÀNG GIA CÔNG    → **ẨN cả Khuôn LẪN Film**, chỉ còn **Mực**.
//     (`KHUON_OPTIONAL_KH`)
//   · CÔNG ĐOẠN ÉP/LOGO (16/11/2026, mig 133) → KHÔNG có Film; Khuôn / Mực theo cấu hình của tính chất in
//     (`kt_yc` backend trả theo dòng: KHUON_MUC · KHUON · MUC · KHONG — KHONG = không qua KT). `kt_ep` = dòng ép/logo.
// Các hàm nhận DÒNG (có `ten_khach_hang`, `kt_yc`, `kt_ep`) hoặc chuỗi tên khách (luật cũ).
export const KHUON_OPTIONAL_KH = ['II', 'AD'];

const laGiaCong = (tenKhach) => KHUON_OPTIONAL_KH.includes(String(tenKhach || '').trim());
const tachDong = (x) => (x && typeof x === 'object'
  ? { ten: x.ten_khach_hang, yc: x.kt_yc || 'KHUON_MUC', ep: !!x.kt_ep }
  : { ten: x, yc: 'KHUON_MUC', ep: false });

// Hàng gia công (miễn cả Khuôn lẫn Film).
export const laHangGiaCong = laGiaCong;

export const khuonRequired = (x) => {
  const d = tachDong(x);
  return !laGiaCong(d.ten) && (d.yc === 'KHUON_MUC' || d.yc === 'KHUON');
};

export const mucRequired = (x) => {
  const { yc } = tachDong(x);
  return yc === 'KHUON_MUC' || yc === 'MUC';
};

// Có mục Film không (hiện + bắt buộc): cần Khuôn và KHÔNG phải công đoạn Ép/Logo.
export const filmHien = (x) => khuonRequired(x) && !tachDong(x).ep;

// Công đoạn Ép/Logo phải "Xác nhận HSKT" (mig 134 — BE `utils/tech.js ktHsktSql`, dòng trả `kt_hskt`; tính chất in bật +
//   công tắc tổng Cài đặt tính năng). Chuỗi tên khách (luật cũ) ⇒ không.
export const hsktRequired = (x) => !!(x && typeof x === 'object' && x.kt_hskt);

// Dòng CÒN PHẢI xác nhận mục `ma` không = công đoạn cần mục đó VÀ chưa xác nhận. Nguồn duy nhất cho "Xác nhận hàng loạt" + hỏi
//   lý do nghẽn (29/12/2026): mục đã xác nhận / không cần thì không hiện lại, không bị ghi thêm lượt nghẽn.
const CAN_MUC = {
  FILM: [filmHien, 'film_done'], KHUON: [khuonRequired, 'khuon_done'], MUC: [mucRequired, 'muc_done'], HSKT: [hsktRequired, 'hskt_done'],
};
export const conMuc = (r, ma) => !!CAN_MUC[ma] && CAN_MUC[ma][0](r) && !r[CAN_MUC[ma][1]];

// Số mục kỹ thuật PHẢI BẤM (dựng nhãn "x/N") — Film tính riêng (16/12/2026).
export const soMucKtCan = (x) => (khuonRequired(x) ? 1 : 0) + (filmHien(x) ? 1 : 0) + (mucRequired(x) ? 1 : 0)
  + (hsktRequired(x) ? 1 : 0);

// Nhãn yêu cầu KT của công đoạn Ép/Logo (trang Tính chất in + badge).
export const NHAN_KT_YC = {
  KHUON_MUC: 'Khuôn + Mực',
  KHUON: 'Chỉ Khuôn',
  MUC: 'Chỉ Mực',
  KHONG: 'Không qua KT',
};
