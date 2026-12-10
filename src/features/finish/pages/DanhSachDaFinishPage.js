import FinishListModal from '../../quality/components/FinishListModal';

// Module Finish › Danh sách đã finish (mig 140) — chỉ phần in ĐÃ finish (7 điều kiện), cho nhiều phòng ban xem.
//   Chưa finish + "Chuyển finish" ở Sản xuất › Danh sách chưa finish.
export default function DanhSachDaFinishPage() {
  return <FinishListModal open trang nguon="SX" chiCheDo="FINISH" />;
}
