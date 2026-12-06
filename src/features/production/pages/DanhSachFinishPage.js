import FinishListModal from '../../quality/components/FinishListModal';

// Danh sách finish (7 điều kiện) — mục riêng ở sidebar module Sản xuất, nằm trên "Báo cáo sản xuất".
// Dùng lại đúng `FinishListModal` (chế độ SX) vẽ thẳng trong trang; nút ở Xác nhận chạy vẫn mở bản modal.
export default function DanhSachFinishPage() {
  return <FinishListModal open trang nguon="SX" />;
}
