// Chữ hiện của mục Cần xử lý (BE `soDuDau.canXuLy` trả mã loại).
export const LOAI_XU_LY = {
  LECH_131: { ten: 'Khách đã chốt lệch sổ 131', viec: 'Kiểm chứng từ mới sửa trên ERP rồi đồng bộ lại' },
  RAI_VUOT: { ten: 'Rải nhiều hơn tiền thu', viec: 'ERP đã giảm tiền chứng từ này: hủy lần rải rồi rải lại' },
  RAI_TREO: { ten: 'Đã rải nhưng ERP hủy hoặc mở khóa chứng từ', viec: 'Khóa lại chứng từ trên ERP, hoặc hủy lần rải' },
  THU_VUOT: { ten: 'Đơn thu nhiều hơn nợ', viec: 'ERP đã giảm tiền hóa đơn: hủy lần rải rồi rải lại' },
  KHONG_DON: { ten: 'Hóa đơn còn nợ không ghi đơn hàng', viec: 'Bổ sung đơn hàng cho hóa đơn trên ERP' },
  HD_KHAC_131: { ten: 'Tiền hóa đơn khác sổ 131', viec: 'Kiểm hóa đơn và sổ 131 trên ERP' },
};
export const THU_TU_XU_LY = Object.keys(LOAI_XU_LY);
