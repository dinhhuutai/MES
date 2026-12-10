import DoneDeliveryModal from '../../delivery/components/DoneDeliveryModal';

// Module DONE › Danh sách đã DONE (mig 140) — chỉ phần in ĐÃ DONE DELIVERY, cho nhiều phòng ban xem (admin hủy xác nhận ở đây).
//   Chưa done + "Xác nhận DONE" ở màn Giao hàng (nút "Chưa DONE").
export default function DanhSachDonePage() {
  return <DoneDeliveryModal open trang chiCheDo="DONE" />;
}
