import client from './axiosClient';

// Hệ thống > Cài đặt API (mig 083): bật/tắt từng API ERP ngay trên giao diện.
// `list` trả `{ items: [{ ma, ten, mo_ta, canh_bao, url, bat, theo_mac_dinh, mac_dinh,
//                          ghi_chu, nguoi_sua, tg_sua }] }`.
//   · `theo_mac_dinh = true` ⇒ chưa ai đụng tới, đang chạy theo giá trị trong `.env` của máy chủ.
export const listCaiDatApi = () => client.get('/cai-dat-api');
export const saveCaiDatApi = (items) => client.put('/cai-dat-api', { items });

// Thử kết nối — CHỈ ping máy chủ ERP, KHÔNG gọi endpoint nghiệp vụ (gọi thật sẽ tiêu mã tem /
// ghi bản ghi rác / chạy proc nặng). Trả `{ ok, url, goc, http, ms, thong_diep }`.
export const thuKetNoiApi = (ma) => client.post(`/cai-dat-api/thu/${ma}`);

// Lịch sử gọi API (chỉ `ERP_BARCODE_TEM` và `ERP_GHI_IN_TEM`) — xem đã LẤY / GỬI những gì.
// Trả `{ items: [{ thoi_gian, thanh_cong, id_mes, ma_tem, url, loi, so_lan_thu, thoi_gian_ms,
//                  chi_tiet:{gui,nhan,...}, nguoi }], meta }`.
// ⚠ `id_mes` là khóa đối soát MES ↔ ERP — `search` tìm theo IDMES hoặc mã tem.
export const lichSuApi = (ma, params) => client.get(`/cai-dat-api/lich-su/${ma}`, { params });
// Gửi lại 1 dòng lịch sử sang ERP (5 API đẩy) — dùng lại IDMES cũ, phiếu giao phải có ID ERP.
// BE đợi ERP trả lời (phiếu giao / tích giao tới 120 giây / lần × 3 lần) ⇒ đè timeout 45 giây mặc định.
const CHO_ERP = { timeout: 8 * 60 * 1000 };
export const guiLaiApi = (ma, auditId) => client.post(`/cai-dat-api/lich-su/${ma}/${auditId}/gui-lai`, undefined, CHO_ERP);
// Sửa dữ liệu đã gửi rồi gửi lại (21/10/2026): GET trả `{ audit_id, kieu_ngay, truong: [{ truong, gia_tri,
//   kieu: 'so'|'ngay'|'chuoi', dai, khoa, guong, ma_tem, co_san }] }`; POST `{ gui: {trường: giá trị}, lyDo }`.
//   Lỗi 422 `DU_LIEU_SAI` có `details: [{ truong, loi }]`.
export const xemSuaGuiLaiApi = (ma, auditId) => client.get(`/cai-dat-api/lich-su/${ma}/${auditId}/sua-gui-lai`);
export const suaGuiLaiApi = (ma, auditId, gui, lyDo) =>
  client.post(`/cai-dat-api/lich-su/${ma}/${auditId}/sua-gui-lai`, { gui, lyDo }, CHO_ERP);
