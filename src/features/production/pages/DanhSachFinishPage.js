import FinishListModal from '../../quality/components/FinishListModal';

// Danh sách CHƯA finish (7 điều kiện) — mục ở sidebar module Sản xuất: chỗ duyệt "Chuyển finish". Danh sách ĐÃ finish ở
// module Finish (mig 140, `features/finish`). Dùng lại `FinishListModal` (chế độ SX) vẽ thẳng trong trang.
export default function DanhSachFinishPage() {
  return <FinishListModal open trang nguon="SX" chiCheDo="CHUA" />;
}
