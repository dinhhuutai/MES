// Xuất Excel BẢNG THEO DÕI DONE DELIVERY TỔNG (11/12/2026) — 6 sheet: các khối trên trang + "DONE theo mã" / "DONE theo đơn" (mẫu của người dùng):
//   "Theo tổ" · "Theo khách hàng" (theo tổ đang chọn) · "Tồn chưa DONE" (theo chiều đang xem) · "Chi tiết chưa DONE" (đúng danh
//   sách đang lọc). Dùng lại khuôn sheet của Báo cáo tổng finish (`exportBaoCaoTongFinish`). `exceljs` LAZY import.
import { sheetTheoDoi, sheetTon, sheetBang, luuFile, cotCap } from './exportBaoCaoTongFinish';
import { ngayDMY, canhBaoHan } from './baoCaoTongFinish';
import { NHOM_DONE, TRAM_DONE, trangThaiDone } from './baoCaoTongDone';
import { taiExcelJs } from '../../../utils/excelJs';

// Cột sheet chi tiết = thứ tự mẫu "CHI TIẾT – DANH SÁCH ĐIỀU PHỐI" (Phần in tách code phần + 4 thuộc tính) + trạng thái DONE.
export const COT_CHI_TIET_DONE = [
  { h: 'KHÁCH HÀNG', w: 14, v: (r) => r.ten_khach_hang || '' },
  { h: 'PO', w: 14, v: (r) => r.ma_don_hang || '' },
  { h: 'Mã hàng', w: 18, v: (r) => r.ma_hang || '' },
  { h: 'Code phần', w: 24, v: (r) => r.ma_phan || '' },
  { h: 'Màu vải', w: 14, v: (r) => r.mau_vai || '' },
  { h: 'Kích vải', w: 10, v: (r) => r.kich_vai || '' },
  { h: 'Kích film', w: 10, v: (r) => r.kich_phim || '' },
  { h: 'Màu mực', w: 12, v: (r) => r.mau_in || '' },
  { h: 'Tổ', w: 7, v: (r) => r.to_ten || '' },
  { h: 'Khu', w: 12, v: (r) => r.khu || '' },
  { h: 'Chuyền', w: 9, v: (r) => r.ma_chuyen || '' },
  { h: 'Hạn Done Delivery', w: 11, v: (r) => ngayDMY(r.han_finish) },
  { h: 'SLĐH', w: 9, so: true, v: (r) => r.sldh },
  { h: 'SL tồn chưa Finish', w: 10, so: true, v: (r) => r.sl_ton_chua_finish },
  { h: 'SL tồn chưa giao khách', w: 10, so: true, v: (r) => r.sl_ton_chua_giao },
  { h: 'SL đã giao', w: 9, so: true, v: (r) => r.sl_giao },
  { h: 'Điều kiện còn thiếu', w: 34, v: (r) => r.ghi_chu_done || '' },
  { h: 'Nguyên nhân / điểm vướng', w: 30, v: (r) => r.dieu_phoi?.nguyen_nhan || '' },
  { h: 'Owner', w: 14, v: (r) => r.dieu_phoi?.owner || '' },
  { h: 'Hạn xử lý', w: 11, v: (r) => ngayDMY(r.dieu_phoi?.han_xu_ly) },
  { h: 'Bằng chứng / ghi chú', w: 30, v: (r) => r.dieu_phoi?.ghi_chu || '' },
  { h: 'Cảnh báo hạn', w: 15, v: (r, h) => canhBaoHan(r.han_finish, h, r.done)?.text || '' },
  { h: 'Trạng thái DONE', w: 18, v: (r) => trangThaiDone(r) },
  { h: 'Ngày DONE', w: 11, v: (r) => ngayDMY(r.ngay_done) },
];

const CAP_DONE = { nhan: 'DONE', nhanSl: 'SL đã giao', nhanHan: 'Hạn Done Delivery', hanHt: false };

export default async function exportBaoCaoTongDone({
  tu, den, homNay, cheDo, theoTo, theoKh, tenToKh, ton, nhanTon, chiTiet, theoMa = [], theoDon = [], moTaLoc,
}) {
  const ExcelJS = await taiExcelJs();
  const wb = new ExcelJS.Workbook();
  const ky = tu === den ? ngayDMY(tu) : `${ngayDMY(tu)} → ${ngayDMY(den)}`;
  const khoang = cheDo === 'trong_ky' ? `Theo ngày chọn: hạn DONE delivery trong ${ky}`
    : `Cộng dồn: tồn chưa DONE hạn đến ${ngayDMY(den)} + đã DONE trong ${ky}`;
  sheetTheoDoi(wb, 'Theo tổ', 'BẢNG THEO DÕI DONE DELIVERY TỔNG — THEO TỔ', khoang, 'Tổ', theoTo, NHOM_DONE);
  sheetTheoDoi(wb, 'Theo khách hàng', `BẢNG THEO DÕI DONE DELIVERY THEO KHÁCH HÀNG — ${tenToKh}`, khoang, 'Khách hàng', theoKh, NHOM_DONE);
  sheetTon(wb, 'Tồn chưa DONE', `PHẦN TỒN CHƯA DONE DELIVERY — THEO ${nhanTon.toUpperCase()}`, khoang, nhanTon, ton, TRAM_DONE);
  sheetBang(wb, 'Chi tiết', 'CHI TIẾT DONE DELIVERY — DANH SÁCH ĐIỀU PHỐI', [khoang, moTaLoc].filter(Boolean).join(' · '),
    COT_CHI_TIET_DONE, chiTiet, homNay);
  const phuCap = [khoang, moTaLoc].filter(Boolean).join(' · ');
  sheetBang(wb, 'DONE theo mã', 'DONE DELIVERY THEO MÃ HÀNG — mã DONE khi mọi phần in của mã DONE', phuCap,
    cotCap('MA', CAP_DONE), theoMa, homNay);
  sheetBang(wb, 'DONE theo đơn', 'DONE DELIVERY THEO ĐƠN — đơn DONE khi mọi mã hàng của đơn DONE', phuCap,
    cotCap('DON', CAP_DONE), theoDon, homNay);
  await luuFile(wb, `bao-cao-tong-done${cheDo === 'trong_ky' ? '-theo-ngay' : ''}-${tu}${den !== tu ? `_${den}` : ''}.xlsx`);
}
