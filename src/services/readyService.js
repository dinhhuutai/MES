import client from './axiosClient';

// ⚠ READY THEO CÔNG ĐOẠN (14/11/2026): `giaiDoan` = bộ checklist — 'EP_UI' = công đoạn Ép/Logo của phần in 2 công đoạn,
//   bỏ trống / 'IN' = bộ gốc (như cũ). Mọi lời gọi thao tác trên DÒNG READY phải gửi `giaiDoan` của dòng đó.
const gdP = (gd) => (gd === 'EP_UI' ? { giaiDoan: 'EP_UI' } : {});

export const getReadyConfig = () => client.get('/ready/config');
export const listReadyCandidates = (params) => client.get('/ready/candidates', { params });
export const listReadyQcCandidates = (params) => client.get('/ready/qc-candidates', { params });
// Đếm số phần in CHƯA xác nhận từng mục (KHUON/FILM/MUC) toàn hệ thống → { khuon, film, muc }.
export const getReadyItemCounts = () => client.get('/ready/item-counts');
// Tra cứu mã vừa quét khi KHÔNG khớp dòng nào ở READY/QC READY → { tim_thay, ma_phan, ly_do, mo_ta }.
// Chỉ để hiện LÝ DO cho người quét (đã QC xong / đã release / đã hủy) — không dùng cho nghiệp vụ.
export const traCuuMaQuet = (code) => client.get('/ready/tra-cuu', { params: { code } });
// `dotVaiIds` (tùy chọn, mig 098): thao tác/xem theo 1 DÒNG LOẠI ĐỢT VẢI của phần in chờ ≥2 loại.
export const getReadyDetail = (id, dotVaiIds, gd) => client.get(`/ready/${id}`,
  { params: { ...(dotVaiIds && dotVaiIds.length ? { dotVaiIds: dotVaiIds.join(',') } : {}), ...gdP(gd) } });
// Xác nhận 1 mục kỹ thuật: ma ∈ KHUON|FILM|MUC|HSKT; value cho KHUON/FILM/MUC.
export const confirmReadyItem = (id, ma, value, dotVaiIds, gd) =>
  client.post(`/ready/${id}/confirm/${ma}`, { value, dotVaiIds, ...gdP(gd) });
// Xác nhận nhiều mục cùng lúc: items = [{ ma, value }].
export const confirmReadyItemsBatch = (id, items, dotVaiIds, gd) =>
  client.post(`/ready/${id}/confirm-batch`, { items, dotVaiIds, ...gdP(gd) });
// Bulk 1 mục cho nhiều phần in (theo mã hàng): { phanInIds, ma, value }.
export const confirmReadyBulk = (payload) => client.post('/ready/confirm-bulk', payload);
// `dotVaiIds` = QC xác nhận THEO ĐỢT VẢI (21/09/2026); bỏ trống = mức phần in như cũ.
export const confirmReadyQC = (id, dotVaiIds, gd) =>
  client.post(`/ready/${id}/confirm-qc`, { dotVaiIds: dotVaiIds || [], ...gdP(gd) });
// QC trả về Ready kỹ thuật: { checklists: ['FILM',...], lyDo }.
export const returnReadyToTech = (id, body) => client.post(`/ready/${id}/tra-ve`, body);
// Hủy xác nhận 1 mục (Admin/READY_CANCEL): ma ∈ KHUON|FILM|MUC|HSKT|QC_XAC_NHAN.
// `dotVaiId` (09/10/2026): hủy lượt xác nhận THEO ĐỢT VẢI (dòng `ready_xac_nhan_dot`) — bỏ trống = mức phần in.
export const cancelReadyItem = (id, ma, dotVaiId = null) => client.post(`/ready/${id}/huy`, { ma, ...(dotVaiId ? { dotVaiId } : {}) });
// Bỏ tích 1 mục kỹ thuật ngay trong luồng Quét/tích (quyền tech, khi tích lộn): ma ∈ KHUON|FILM|MUC.
export const uncheckReadyItem = (id, ma, dotVaiIds, gd) => client.post(`/ready/${id}/uncheck/${ma}`, { dotVaiIds, ...gdP(gd) });
// Lịch sử trạng thái (xác nhận READY đang hiệu lực) theo ngày — cho trang Hệ thống.
export const listConfirmHistory = (params) => client.get('/ready/lich-su-xac-nhan', { params });

// "Mở READY" (admin): phần in đi tắt READY (đợt mới tự vào Release 1) → ép quay lại READY.
export const listReopenReadyCandidates = (params) => client.get('/ready/reopen/candidates', { params });
export const reopenReady = (phanInId) => client.post(`/ready/reopen/${phanInId}`);
// QC xác nhận hàng loạt nhiều phần in.
// items: [{ id, dot_vai_ids }] — mỗi DÒNG (đợt vải) 1 phần tử.
export const confirmReadyQcBatch = (items) =>
  client.post('/ready/qc-confirm-batch', { items });
// Lịch sử theo ngày. scope: 'tech' | 'qc'.
export const readyHistory = (date, scope, q) => client.get('/ready/history', { params: { date, scope, q } });
// Danh sách phần in đã hoàn thành checkpoint READY theo ngày. scope: 'tech' | 'qc'.
// `den` = ngày cuối khi xem khoảng ngày (≤ 62 ngày).
export const readyDone = (date, scope, den) => client.get('/ready/done', { params: { date, scope, den } });

// ── Ghi chú phần in + phần in BẤT THƯỜNG (mig 103, 24/09/2026) ──
export const getGhiChuPhanIn = (phanInId) => client.get(`/ready/${phanInId}/ghi-chu`);
export const themGhiChuPhanIn = (phanInId, noiDung) => client.post(`/ready/${phanInId}/ghi-chu`, { noiDung });
export const listBatThuong = (lichSu = false) => client.get('/ready/bat-thuong', { params: lichSu ? { lichSu: 1 } : {} });
// Nhận file BH (11/11/2026): đưa đợt vải vào (`nhan: true`) / hủy khỏi (`false`) danh sách đã nhận hồ sơ cứng từ Bán hàng.
export const datNhanFileBh = (dotVaiIds, nhan) => client.post('/ready/nhan-file', { dotVaiIds, nhan });
// Chờ ký tên (26/11/2026): đánh dấu (`dang: true`) / bỏ (`false`) đợt vải đang chờ ký tên hồ sơ. `nguon` 'KT' | 'QC' (ghi vết).
export const datChoKyTen = (dotVaiIds, dang, nguon) => client.post('/ready/cho-ky-ten', { dotVaiIds, dang, nguon });
export const danhDauBatThuong = (phanInIds, noiDung) => client.post('/ready/bat-thuong', { phanInIds, noiDung });
export const goBatThuong = (phanInIds) => client.post('/ready/bat-thuong/go', { phanInIds });
