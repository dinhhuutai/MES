import client from './axiosClient';

// Lý do nghẽn (mig 106) — backend `/api/ly-do-nghen`.
// `maTrang` rỗng = mọi màn (Dashboard). Trả `{ items, co_bang }`, mới nhất trước.
export const listLyDoNghen = (params) => client.get('/ly-do-nghen', { params });
// body: { maTrang, lyDo, hanhDong: 'XAC_NHAN'|'GHI_TAY', items: [{ phan_in_id, dot_vai_ve_id, lenh_san_xuat_id, tem_id, ma, tg_bat_dau_nghen, so_phut_nghen, sla_phut }] }
export const ghiLyDoNghen = (body, config) => client.post('/ly-do-nghen', body, config);
// Lịch sử nghẽn ĐÃ XÁC NHẬN của 1 màn theo NGÀY BẮT ĐẦU NGHẼN: params { maTrang, tuNgay, denNgay } (YYYY-MM-DD).
export const lichSuNghen = (params) => client.get('/ly-do-nghen/lich-su', { params });
// Lý do đã nhập HÔM NAY của nhóm code phần (3 đoạn đầu): params { maTrang, tien: 'DK-2610-004,SL-2607-006' }.
export const goiYLyDoNghen = (params) => client.get('/ly-do-nghen/goi-y', { params });
