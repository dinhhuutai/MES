import client from './axiosClient';

// Module Finish (mig 140) — BE `/api/finish`.
export const getBaoCaoTongFinish = (tuNgay, denNgay) => client.get('/finish/bao-cao-tong', { params: { tuNgay, denNgay } });
// Điều phối chưa finish: Nguyên nhân / điểm vướng · Owner · Hạn xử lý (lưu lịch sử, dòng mới nhất thắng).
export const luuDieuPhoiFinish = (phanInId, body) => client.put(`/finish/dieu-phoi/${phanInId}`, body);
export const lichSuDieuPhoiFinish = (phanInId) => client.get(`/finish/dieu-phoi/${phanInId}/lich-su`);
