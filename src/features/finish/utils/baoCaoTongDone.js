// ─────────────────────────────────────────────────────────────────────────────
// GOM SỐ BÁO CÁO TỔNG DONE DELIVERY (11/12/2026 — mẫu "BẢNG THEO DÕI DONE DELIVERY TỔNG"). Dữ liệu 1 dòng / phần in từ BE
//   `delivery/baoCaoTongDone.js` (cùng dòng Báo cáo tổng finish + trường DONE). Dùng lại phép gom của Báo cáo tổng finish
//   (`utils/baoCaoTongFinish.js`) với "đã xong" = DONE và nhóm hạn DONE:
//   · PO / mã hàng "đã DONE" khi MỌI phần in của nó trong nhóm đã DONE · dòng Tổng đếm DISTINCT (phần in nhiều tổ đếm ở mọi tổ).
//   · Quá hạn / Đến hạn hôm nay = chưa DONE & hạn DONE delivery (= hạn finish, ngày khách yêu cầu giao) < / = hôm nay.
//   · Phần tồn chưa DONE (chỉ phần in chưa DONE, 1 phần in có thể ở nhiều cột): Chưa finish · Chưa giao khách hàng · Chờ ký
//     nhận / xác nhận.
// ─────────────────────────────────────────────────────────────────────────────
import { gomFinish, gomTonTram, khopLoai, tenLoai } from './baoCaoTongFinish';

export const daDone = (r) => !!r.done;

export const NHOM_HAN_DONE = [
  { k: 'qua_han', ten: 'QUÁ HẠN', khop: (r, h) => !!r.han_finish && r.han_finish < h },
  { k: 'den_han', ten: 'ĐẾN HẠN HÔM NAY', khop: (r, h) => r.han_finish === h },
];

const O_BON = [['po', 'Số PO'], ['ma', 'Số mã hàng'], ['phan', 'Số phần'], ['sl', 'SL']];
const O_HAI = [['phan', 'Số phần'], ['sl', 'SL']];
export const NHOM_DONE = [
  { k: 'tong', ten: 'TỔNG', con: O_BON },
  { k: 'da', ten: 'ĐÃ DONE DELIVERY', con: O_BON },
  { k: 'chua', ten: 'CHƯA DONE DELIVERY', con: O_BON },
  { k: 'pct', ten: '% DONE DELIVERY', con: [['po', '% PO'], ['ma', '% mã hàng'], ['phan', '% số phần'], ['sl', '% SL']] },
  ...NHOM_HAN_DONE.map((g) => ({ k: g.k, ten: g.ten, con: O_HAI })),
];

export const gomDone = (items, khoaFn, homNay, o = {}) => gomFinish(items, khoaFn, homNay, { ...o, da: daDone, han: NHOM_HAN_DONE });

// Phần tồn chưa DONE — thứ tự cột theo mẫu (+ "Chờ ký nhận / xác nhận" = lý do còn lại khi đã finish và giao hết).
export const TRAM_DONE = [
  { k: 'chua', ten: 'Chưa Done Delivery', nhanSl: 'SL', co: () => true, sl: (r) => r.sldh },
  { k: 'chua_finish', ten: 'Chưa Finish', nhanSl: 'SL', co: (r) => !r.finish, sl: (r) => r.sl_ton_chua_finish },
  { k: 'chua_giao', ten: 'Chưa giao khách hàng', nhanSl: 'SL', co: (r) => r.sl_ton_chua_giao > 0, sl: (r) => r.sl_ton_chua_giao },
  { k: 'cho_ky', ten: 'Chờ ký nhận / xác nhận', nhanSl: 'SL đã giao', co: (r) => !!r.cho_ky_xn, sl: (r) => r.sl_giao },
];
export const GIAI_THICH_TRAM_DONE = {
  chua: 'Phần in chưa DONE DELIVERY (SL = SLĐH)',
  chua_finish: 'Chưa đủ điều kiện finish (SL = SLĐH − SL đạt đã GN tích)',
  chua_giao: 'SL đạt đã qua OQC mà chưa nằm trên phiếu giao đã giao',
  cho_ky: 'Đã finish + giao hết, còn thiếu khách ký nhận và/hoặc TP Bán hàng xác nhận giao thiếu (SL = SL đã giao)',
};

export const gomTonDone = (items, khoaFn, o = {}) => gomTonTram(items, khoaFn, { ...o, tram: TRAM_DONE, chua: (r) => !r.done, theoTo: false });

const BO_DONE = { da: daDone, han: NHOM_HAN_DONE, tram: TRAM_DONE, nhom: NHOM_DONE, theoTo: false };
export const khopLoaiDone = (r, loai, homNay) => khopLoai(r, loai, homNay, null, BO_DONE);
export const tenLoaiDone = (loai) => tenLoai(loai, BO_DONE);

export const trangThaiDone = (r) => (!r.done ? 'Chưa DONE' : r.loai_done === 'XAC_NHAN' ? 'Đã DONE (TP BH xác nhận)' : 'Đã DONE');
