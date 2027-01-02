import { ngayLocalISO } from '../../../utils/format';

// Nhãn dùng chung của module Kế toán + Closed Finance. Luật tính ở BE `modules/congno/luat.js`, `raiNo.js`, `closed.js`.
export const NGUONG = 1000;
export const TT_NO = {
  CHUA_CHOT: { nhan: 'Chưa chốt số dư đầu', tone: 'danger' },
  CHUA: { nhan: 'Chưa thu', tone: 'default' },
  PHAN: { nhan: 'Thu một phần', tone: 'warning' },
  CHO: { nhan: 'Thu đủ, chờ giao xong', tone: 'info' },
  CLOSED: { nhan: 'CLOSED FINANCE', tone: 'success' },
  DU: { nhan: 'Đã thu đủ', tone: 'success' },
  CON_NO: { nhan: 'Còn nợ', tone: 'warning' },
  CHUA_HD: { nhan: 'Chưa có hóa đơn', tone: 'default' },
};
export const KHOP = {
  CHAC: { nhan: 'Khớp chắc chắn', tone: 'success' },
  LECH: { nhan: 'Có số hóa đơn, lệch tiền', tone: 'warning' },
  TRONG: { nhan: 'Không ghi hóa đơn', tone: 'default' },
  KHOA: { nhan: 'Chưa chốt số dư đầu', tone: 'danger' },
};
export const LOAI_THU = { BAO_CO: 'Báo có', PHIEU_THU: 'Phiếu thu', KE_TOAN: 'Phiếu kế toán', UNG_TRUOC: 'Ứng trước' };
export const KHONG_DON = 'Không ghi đơn trên ERP';

export const tien = (n) => Math.round(Number(n) || 0).toLocaleString('vi-VN');
export const docTien = (s) => Number(String(s).replace(/\D/g, '')) || 0;
export const ngay = (s) => (s ? String(s).slice(0, 10).split('-').reverse().join('/') : '');
export const homNay = () => ngayLocalISO(new Date());
export const treHan = (han) => !!han && han < homNay();
export const tenDon = (d) => (d === '-' ? KHONG_DON : d);
