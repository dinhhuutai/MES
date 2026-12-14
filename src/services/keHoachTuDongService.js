import client from './axiosClient';

// Kế hoạch tự động — khu Máy (13/12/2026). Mốc giờ là giờ thật 'YYYY-MM-DDTHH:mm'.
export const layKeHoachTuDong = () => client.get('/ke-hoach-tu-dong');
export const luuCaiDatTuDong = (body) => client.put('/ke-hoach-tu-dong/cai-dat', body);
export const nhapDinhMucMay = (body) => client.put('/ke-hoach-tu-dong/dinh-muc', body);
export const layDinhMucErp = (hsktId) => client.post('/ke-hoach-tu-dong/lay-dinh-muc', { hsktId });
// SL release mỗi ngày của phần in × công đoạn; soLuong null = bỏ.
export const datSlNgay = (khoa, soLuong) => client.put('/ke-hoach-tu-dong/sl-ngay', { khoa, soLuong });
// Mã quét (code phần / tem / LSX / HSKT) → phần in + kế hoạch từng công đoạn.
export const traPhanInTuDong = (ma) => client.get('/ke-hoach-tu-dong/phan-in', { params: { ma } });
// 1 lần gọi = 1 phần in trên 1 máy trong 1 ca (body nhỏ — đường mạng xưởng rớt gói đầy cỡ).
export const xacNhanKhoi = (body) => client.post('/ke-hoach-tu-dong/xac-nhan', body);
// Kế hoạch đã xác nhận: loai 'LENH' (lệnh chưa chạy) | 'TAM' (kế hoạch tạm) — 1 lần gọi = 1 kế hoạch.
export const suaKeHoachTuDong = (loai, id, body) => client.put(`/ke-hoach-tu-dong/ke-hoach/${loai}/${id}`, body);
export const huyKeHoachTuDong = (loai, id, lyDo) => client.post(`/ke-hoach-tu-dong/ke-hoach/${loai}/${id}/huy`, { lyDo });
