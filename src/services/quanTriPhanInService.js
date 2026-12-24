import client from './axiosClient';

// QUẢN TRỊ PHẦN IN (mig 078, quyền `PHAN_IN_ADMIN`) — xem/sửa mọi thứ của 1 phần in.
const P = '/quan-tri-phan-in';

export const traCuuPhanIn = (q) => client.get(`${P}/tra-cuu`, { params: { q } });
export const getQuanTriPhanIn = (phanInId) => client.get(`${P}/${phanInId}`);
export const suaPhanIn = (phanInId, patch) => client.patch(`${P}/${phanInId}`, patch);
export const suaDotVai = (dotVaiId, patch) => client.patch(`${P}/dot-vai/${dotVaiId}`, patch);
export const datGiaiDoan = (dotVaiId, body) => client.post(`${P}/dot-vai/${dotVaiId}/dat-giai-doan`, body);
export const huyDotVaiQt = (dotVaiIds, lyDo) => client.post(`${P}/dot-vai/huy`, { dotVaiIds, lyDo });
export const moDotVaiQt = (dotVaiIds) => client.post(`${P}/dot-vai/mo`, { dotVaiIds });
export const huyMucReady = (phanInId, muc) => client.post(`${P}/${phanInId}/huy-muc-ready`, { muc });
// 19/10/2026: khóa ERP (mig 116) · lùi lệnh về trạm bất kỳ (xemTruoc = chỉ dựng kế hoạch) · hủy lẻ · phân công · hủy/mở phần in.
export const datKhoaErp = (phanInId, khoa) => client.post(`${P}/${phanInId}/khoa-erp`, { khoa });
// Luồng sản xuất (mig 126): { luong, epTruoc, lyDo }.
export const datLuongSx = (phanInId, body) => client.post(`${P}/${phanInId}/luong-sx`, body);
// 11/11/2026: bỏ 1 công đoạn của phần in 2 công đoạn — { bo: 'IN'|'EP_UI', lyDo, doiPa, xemTruoc }.
export const boCongDoanQt = (phanInId, body) => client.post(`${P}/${phanInId}/bo-cong-doan`, body);
// Thêm 1 công đoạn + đặt công đoạn mới vào màn đích (19/11/2026) — body.xemTruoc = chỉ dựng kế hoạch.
export const themCongDoanQt = (phanInId, body) => client.post(`${P}/${phanInId}/them-cong-doan`, body);
// ERP lỗi không gửi đợt: tạo đợt vải tay (mọi luồng) + đặt vào màn (19/11/2026) — body.xemTruoc = chỉ đọc kế hoạch.
export const themDotVaiQt = (phanInId, body) => client.post(`${P}/${phanInId}/them-dot-vai`, body);
// 24/12/2026: sơ đồ các bước đã hủy + mở lại ({ lenhId, chon: [key], huyLenh: [id], lyDo }).
export const getLuongDaHuy = (phanInId) => client.get(`${P}/${phanInId}/luong-da-huy`);
export const moLaiLuongQt = (phanInId, body) => client.post(`${P}/${phanInId}/mo-lai-luong`, body, { timeout: 120000 });
export const luiVeTram = (phanInId, lenhId, body) => client.post(`${P}/${phanInId}/lenh/${lenhId}/lui-ve`, body);
// 02/12/2026: rút 1 đợt khỏi lệnh đang chạy ({ lyDo, huyDot }) · tách 1 kế hoạch đã gộp vào lệnh ra để hủy ({ lyDo }).
export const rutDotQt = (phanInId, lenhId, dotVaiId, body) => client.post(`${P}/${phanInId}/lenh/${lenhId}/rut-dot/${dotVaiId}`, body);
export const tachGopQt = (phanInId, lenhId, nguonId, body) => client.post(`${P}/${phanInId}/lenh/${lenhId}/tach-gop/${nguonId}`, body);
export const huyLeQt = (phanInId, body) => client.post(`${P}/${phanInId}/huy-le`, body);
export const luuPhanCongQt = (phanInId, phieuId, body) => client.post(`${P}/${phanInId}/phieu/${phieuId}/phan-cong`, body);
export const huyPhanInQt = (phanInId, lyDo) => client.post(`${P}/${phanInId}/huy`, { lyDo });
export const moPhanInQt = (phanInId) => client.post(`${P}/${phanInId}/mo`);
// 26/10/2026: sửa kế hoạch lệnh (cả lệnh đã chạy — BE `planning.replan` choDaChay) · kế hoạch tạm.
export const getKeHoachLenhQt = (phanInId, lenhId) => client.get(`${P}/${phanInId}/lenh/${lenhId}/ke-hoach`);
export const suaKeHoachLenhQt = (phanInId, lenhId, body) => client.put(`${P}/${phanInId}/lenh/${lenhId}/ke-hoach`, body);
export const suaKeHoachTamQt = (phanInId, ktId, body) => client.put(`${P}/${phanInId}/ke-hoach-tam/${ktId}`, body);
