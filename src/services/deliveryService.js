import client from './axiosClient';

export const listTemSanSang = (params) => client.get('/giao-hang/tem-san-sang', { params });
// Danh sách tem chưa giao (GN đã tích, chưa giao) — modal màn Giao hàng thay "Tồn từ KCS" (16/12/2026). `tichTu`/`tichDen` = ngày tích.
export const listTemChuaGiao = (params) => client.get('/giao-hang/tem-chua-giao', { params });
// Báo cáo doanh thu (trang Giao hàng) — `cheDo` CHUA_GIAO | DA_GIAO, `tuNgay`/`denNgay` ⇒ { che_do, tu_ngay, den_ngay, items }.
export const getBaoCaoDoanhThu = (params) => client.get('/giao-hang/bao-cao-doanh-thu', { params });
// Báo cáo tiến độ giao (16/12/2026) — `tuNgay`/`denNgay` bắt buộc ⇒ { tu_ngay, den_ngay, hom_nay, items: đợt vải đã chấm }.
export const getBaoCaoTienDoGiao = (params) => client.get('/giao-hang/bao-cao-tien-do-giao', { params });
export const createGiaoHang = (body) => client.post('/giao-hang', body);
// Đơn hàng của các tem đang chọn ⇒ [{ id, ma_don_hang, khach_hang_id, ten_khach_hang, so_tem, tem_ids }] — ≥ 2 KHÁCH thì modal in hỏi
//   chọn khách đại diện (cùng khách khác đơn thì BE tự lấy đơn nhiều tem nhất).
export const donHangCuaTem = (temIds) => client.post('/giao-hang/don-hang-cua-tem', { temIds });
// Dữ liệu phiếu XEM TRƯỚC lúc lập (chưa ghi gì) — cùng dạng `getGiaoHang` ⇒ dựng tờ bằng chính đường in.
export const xemTruocPhieuGiao = (body) => client.post('/giao-hang/xem-truoc-phieu', body);
export const listGiaoHang = (params) => client.get('/giao-hang', { params });
// Người đã lập phiếu giao ⇒ [{ id, ho_ten, ten_dang_nhap, so_phieu }] — ô lọc "Người lập" tab Phiếu giao.
export const nguoiLapPhieuGiao = () => client.get('/giao-hang/nguoi-lap');
export const getGiaoHang = (id) => client.get(`/giao-hang/${id}`);
export const confirmGiao = (id) => client.post(`/giao-hang/${id}/confirm`);
// Gửi LẠI phiếu sang ERP khi lượt gửi ngầm lúc xác nhận giao bị trượt (ERP lỗi / API đang tắt).
// ⚠ Chỉ dùng được với phiếu ĐÃ xác nhận giao — backend trả 409 `CHUA_GIAO` nếu không.
// capSoMoi = true: hủy phiếu cũ bên ERP, cấp số CT mới rồi gửi; false: giữ số CT. ERP có thể mất 1–2 phút.
export const guiLaiErpPhieuGiao = (id, capSoMoi = false) => client.post(`/giao-hang/${id}/gui-lai-erp`, { capSoMoi }, { timeout: 180000 });
// Đổi "Giao hàng tại" của phiếu ĐÃ lập — modal hỏi trước khi IN LẠI; ghi đè vào phiếu (có audit).
// KLG hàng RCS khi IN LẠI (mig 102). dong: [{ id (giao_hang_tem.id), klg }].
export const datKlgPhieu = (id, dong) => client.patch(`/giao-hang/${id}/klg`, { dong });
export const datGiaoHangTai = (id, giaoHangTai) =>
  client.patch(`/giao-hang/${id}/giao-hang-tai`, { giaoHangTai });

// Sidebar Lịch sử / Đã hoàn thành của màn *Danh sách tem giao* (khuôn chung các màn xác nhận).
export const historyGiao = (date, q) => client.get('/giao-hang/history', { params: { date, q } });
export const doneGiao = (date) => client.get('/giao-hang/done', { params: { date } });

// Hủy phiếu giao (tab ở *Hệ thống → Hủy lệnh xác nhận*) — đảo sổ cái đã giao, tem quay lại màn Giao.
export const listPhieuGiaoCancelable = (params) => client.get('/giao-hang/huy/cancelable', { params });
export const huyPhieuGiao = (id, lyDo) => client.post(`/giao-hang/${id}/huy`, { lyDo });
// Bỏ 1 tem (dòng `giao_hang_tem.id`) khỏi phiếu — BE trừ sổ cái + gửi lại phiếu sang ERP; còn 1 tem ⇒ hủy cả phiếu.
export const boTemPhieuGiao = (id, dongId, lyDo) => client.post(`/giao-hang/${id}/tem/${dongId}/bo`, { lyDo });
// Thêm tem (đã GN tích, còn giao) vào phiếu đã lập — items [{ temId, nguon, soLuong }]. Phiếu đã giao ⇒ BE cộng sổ cái + gửi lại ERP
//   (kết quả ở `erp`: { ok, loi }).
export const themTemPhieuGiao = (id, items) => client.post(`/giao-hang/${id}/tem`, { items });

// DONE DELIVERY theo phần in (19/11/2026): `cheDo` DONE | CHUA · xác nhận DONE (SL giao < SLĐH) · admin hủy xác nhận.
// `tatCa` (chỉ CHUA): mọi ngày giao · `lo` / `stamp`: tải theo lượt (22/12/2026 — `doneDelivery.danhSachDoneLo`).
export const getDoneDelivery = (tuNgay, denNgay, cheDo, heThong = false, { tatCa = false, lo, stamp } = {}) =>
  client.get('/giao-hang/done-delivery', {
    params: { tuNgay: tatCa ? undefined : tuNgay, denNgay: tatCa ? undefined : denNgay, cheDo, heThong: heThong ? 1 : undefined,
      tatCa: tatCa ? 1 : undefined, lo, stamp },
  });
export const xacNhanDoneDelivery = (phanInId, ghiChu) => client.post(`/giao-hang/done-delivery/${phanInId}/xac-nhan`, { ghiChu });
export const huyXacNhanDoneDelivery = (phanInId, lyDo) => client.post(`/giao-hang/done-delivery/${phanInId}/huy-xac-nhan`, { lyDo });
// Khách ký nhận (tích nhiều + tra theo phiếu giao / đơn / mã hàng / code phần) · điều phối chưa DONE (10/12/2026, mig 141).
export const kyNhanDoneDelivery = (phanInIds, ghiChu) => client.post('/giao-hang/done-delivery/ky-nhan', { phanInIds, ghiChu });
export const huyKyNhanDoneDelivery = (phanInId, lyDo) => client.post(`/giao-hang/done-delivery/${phanInId}/huy-ky-nhan`, { lyDo });
export const traCuuKyNhanDone = (ma) => client.get('/giao-hang/done-delivery/ky-nhan/tra-cuu', { params: { ma } });
export const luuDieuPhoiDone = (phanInId, f) => client.put(`/giao-hang/done-delivery/${phanInId}/dieu-phoi`, f);
export const lichSuDieuPhoiDone = (phanInId) => client.get(`/giao-hang/done-delivery/${phanInId}/dieu-phoi`);

// ─── Chốt chặn "bán hàng tích tem" (mig 092) — trang ở module Hệ thống ───────────────────────
// `daTich=1` ⇒ tab "Đã tích" (để bỏ tích khi bấm nhầm). Trả `{ items, co_cot }` — `co_cot=false`
// nghĩa là môi trường CHƯA chạy mig 092, FE hiện banner thay vì bảng trống khó hiểu.
export const listTemChoTich = (params) => client.get('/giao-hang/tich/cho', { params });
export const tichTemGiao = (temIds) => client.post('/giao-hang/tich', { temIds });
export const boTichTemGiao = (temIds) => client.post('/giao-hang/tich/bo', { temIds });
export const traCuuTemTich = (code) => client.get('/giao-hang/tich/tra-cuu', { params: { code } });
