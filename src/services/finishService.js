import client from './axiosClient';

// Module Finish (mig 140) — BE `/api/finish`.
// `lo` (17/12/2026, tùy chọn) = { lo, coLo, stamp } ⇒ BE trả THEO LƯỢT (tải dần — `features/finish/utils/taiTheoLo`).
export const getBaoCaoTongFinish = (tuNgay, denNgay, lo = null) => client.get('/finish/bao-cao-tong', { params: { tuNgay, denNgay, ...(lo || {}) } });
// Điều phối chưa finish: Nguyên nhân / điểm vướng · Owner · Hạn xử lý (lưu lịch sử, dòng mới nhất thắng).
export const luuDieuPhoiFinish = (phanInId, body) => client.put(`/finish/dieu-phoi/${phanInId}`, body);
export const lichSuDieuPhoiFinish = (phanInId) => client.get(`/finish/dieu-phoi/${phanInId}/lich-su`);
// Các đợt vải của 1 phần in (bấm phần in ở bảng chi tiết Báo cáo tổng finish).
export const getDotVaiPhanInFinish = (phanInId) => client.get(`/finish/phan-in/${phanInId}/dot-vai`);
// Báo cáo tổng DONE DELIVERY (11/12/2026 — trang đầu module DONE). Điều phối chưa DONE lưu qua `deliveryService.luuDieuPhoiDone`.
export const getBaoCaoTongDone = (tuNgay, denNgay, lo = null) => client.get('/finish/done/bao-cao-tong', { params: { tuNgay, denNgay, ...(lo || {}) } });
// FINISH THEO ĐỢT VẢI (17/12/2026): chi tiết 1 phần in (modal ở Danh sách finish) · nhiều phần in (Excel "theo đợt").
export const getFinishTheoDot = (phanInId) => client.get(`/finish/phan-in/${phanInId}/theo-dot`);
export const postFinishTheoDot = (ids) => client.post('/finish/theo-dot', { ids });
// Excel Danh sách finish THEO PHẦN (17/12/2026): cùng API, `gon` = bỏ dòng đợt — chỉ `tong` / `tong_sl` / `tong_bs` / `phan`.
export const postFinishTheoPhan = (ids) => client.post('/finish/theo-dot', { ids, gon: true });
// Cả danh sách (GET tham số như `getOqcFinishList` — tránh POST thân lớn trên mạng xưởng).
export const getFinishTheoPhan = (params) => client.get('/finish/theo-phan', { params });
// Mục tiêu finish của 1 ngày (dòng như danh sách + số theo phần) — sheet "Mục tiêu finish" của Excel (21/12/2026).
export const getFinishMucTieu = (ngay) => client.get('/finish/muc-tieu', { params: { ngay } });
// Nghẽn chưa xử lý của Báo cáo sửa hàng hôm nay `{ so_phan, so_luong, items }` — nút "Sửa trễ hạn (N)".
export const getSuaTreHan = () => client.get('/finish/sua-tre-han');
