import DoneDeliveryModal from '../components/DoneDeliveryModal';

// Giao hàng › Danh sách chưa DONE (22/12/2026) — trang riêng của nút "Chưa DONE" ở màn tem giao (nút vẫn giữ). Mới vào = MỌI NGÀY
//   giao (như Danh sách chưa finish), tải theo lượt; Duyệt ngoại lệ (TP Bán hàng) + điều phối như modal.
export default function ChuaDonePage() {
  return <DoneDeliveryModal open trang chiCheDo="CHUA" />;
}
