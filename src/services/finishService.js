import client from './axiosClient';

// Module Finish (mig 140) — BE `/api/finish`.
export const getBaoCaoTongFinish = (tuNgay, denNgay) => client.get('/finish/bao-cao-tong', { params: { tuNgay, denNgay } });
// Điều phối chưa finish: Nguyên nhân / điểm vướng · Owner · Hạn xử lý (lưu lịch sử, dòng mới nhất thắng).
export const luuDieuPhoiFinish = (phanInId, body) => client.put(`/finish/dieu-phoi/${phanInId}`, body);
export const lichSuDieuPhoiFinish = (phanInId) => client.get(`/finish/dieu-phoi/${phanInId}/lich-su`);
// Các đợt vải của 1 phần in (bấm phần in ở bảng chi tiết Báo cáo tổng finish).
export const getDotVaiPhanInFinish = (phanInId) => client.get(`/finish/phan-in/${phanInId}/dot-vai`);
// Báo cáo tổng DONE DELIVERY (11/12/2026 — trang đầu module DONE). Điều phối chưa DONE lưu qua `deliveryService.luuDieuPhoiDone`.
export const getBaoCaoTongDone = (tuNgay, denNgay) => client.get('/finish/done/bao-cao-tong', { params: { tuNgay, denNgay } });
// FINISH THEO ĐỢT VẢI (17/12/2026): chi tiết 1 phần in (modal ở Danh sách finish) · nhiều phần in (Excel "theo đợt").
export const getFinishTheoDot = (phanInId) => client.get(`/finish/phan-in/${phanInId}/theo-dot`);
export const postFinishTheoDot = (ids) => client.post('/finish/theo-dot', { ids });
