import client from './axiosClient';

export const listKcsCandidates = (params) => client.get('/quality/kcs/candidates', { params });
// Excel "phiếu nhật ký kiểm phẩm chưa kiểm" (tồn KCS, khuôn ERP) — cùng bộ lọc danh sách + `gomDangPhoi` (1/0).
export const kcsTonChuaKiem = (params) => client.get('/quality/kcs/ton-chua-kiem', { params });
export const recordKcs = (temId, body) => client.post(`/quality/kcs/${temId}`, body);
export const gopTem = (body) => client.post('/quality/kcs/gop-tem', body);
export const getTemHanhTrinh = (temId) => client.get(`/quality/tem/${temId}/hanh-trinh`);
export const kcsHistory = (date, q) => client.get('/quality/kcs/history', { params: { date, q } });
export const kcsDone = (date, q) => client.get('/quality/kcs/done', { params: { date, q } });

export const listSuaCandidates = (params) => client.get('/quality/sua/candidates', { params });
export const recordSua = (temId, body) => client.post(`/quality/sua/${temId}`, body);
// NHẬN SỬA (mig 132): chờ nhận (Hệ thống › Chờ nhận sửa + hộp Nhận sửa) · nhận · lịch sử · hủy lượt nhận.
export const listChoNhanSua = (params) => client.get('/quality/sua/cho-nhan', { params });
export const nhanSua = (items, ghiChu) => client.post('/quality/sua/nhan', { items, ghiChu });
export const lichSuNhanSua = (params) => client.get('/quality/sua/nhan-lich-su', { params });
export const huyNhanSua = (id, lyDo) => client.post(`/quality/sua/nhan/${id}/huy`, { lyDo });
export const moLaiNhanSua = (id, lyDo) => client.post(`/quality/sua/nhan/${id}/mo-lai`, { lyDo });
export const suaHistory = (date, q) => client.get('/quality/sua/history', { params: { date, q } });
export const suaDone = (date, q) => client.get('/quality/sua/done', { params: { date, q } });
// Ghi NGƯỜI SỬA cho các lượt sửa được chọn, nhập ở modal In tem (mig 080).
// items: [{ suaId, nguoiSuaId?, nguoiSua }]
export const luuNguoiSua = (items) => client.post('/quality/sua/nguoi-sua', { items });
export const luuNguoiKiemKcs = (items) => client.post('/quality/kcs/nguoi-kiem', { items });
// Gửi LẠI sửa đạt (tem 17) sang ERP cho 1 lượt sửa bị trượt (proc MES_spr_MES2SK6).
export const guiLaiErpSua = (suaId) => client.post(`/quality/sua/luot/${suaId}/gui-lai-erp`);

export const listOqcCandidates = (params) => client.get('/quality/oqc/candidates', { params });
export const recordOqc = (temId, body) => client.post(`/quality/oqc/${temId}`, body);
export const returnOqcToKcs = (temId, body) => client.post(`/quality/oqc/${temId}/tra-ve`, body);
// Ghi nhận trả về cho 1 lượt OQC đã xác nhận (03/12/2026): { loaiLoiTraVeIds, soLanTraVe, lyDoTraVe }.
export const ghiNhanTraVeOqc = (oqcId, body) => client.post(`/quality/oqc/luot/${oqcId}/ghi-nhan-tra-ve`, body);
export const oqcHistory = (date, q) => client.get('/quality/oqc/history', { params: { date, q } });
// `den` (08/12/2026): ngày cuối của khoảng — sidebar Đã hoàn thành OQC chọn nhiều ngày (BE `lichSuTim` ≤ 62 ngày).
export const oqcDone = (date, q, den) => client.get('/quality/oqc/done', { params: { date, q, den } });
// Danh sách finish (03/10/2026): 1 dòng / (ngày OQC × phần in) + tập MỤC TIÊU (hạn giao = denNgay).
// `nguon` 'SX' (29/10/2026, Xác nhận chạy) = finish khi đã in + vải hư/thiếu ≥ SLNV; mặc định theo OQC cho qua giao.
// 18/11/2026: `nguon='SX'` = finish theo 7 điều kiện (BE `utils/dieuKienFinish.js`); `cheDo='CHUA'` = phần in chưa finish
//   (khoảng ngày = ngày chạy hoàn tất).
// `tatCa` (chỉ cheDo CHUA): bỏ khoảng ngày — mọi phần in đã xác nhận chạy mà chưa finish.
// `lo` / `stamp` (chỉ Chưa finish Tất cả, 22/12/2026): tải theo lượt (`finishPhanIn.danhSachChuaFinishLo`).
export const getOqcFinishList = (tuNgay, denNgay, heThong = false, nguon, cheDo, tatCa = false, { lo, stamp } = {}) =>
  client.get('/quality/oqc/finish-list', {
    params: { tuNgay, denNgay, heThong: heThong ? 1 : undefined, nguon: nguon || undefined, cheDo: cheDo || undefined,
      tatCa: tatCa ? 1 : undefined, lo, stamp },
  });
// Chuyển finish (SL đạt < SLĐH, hoặc admin đã mở điều kiện) — lý do bắt buộc.
export const chuyenFinish = (phanInId, lyDo) => client.post(`/quality/finish/${phanInId}/chuyen`, { lyDo });
// Chờ bổ sung (đánh dấu / gỡ / ghi chú, nhiều phần in). `ghiChu` undefined ⇒ BE giữ ghi chú cũ. Chia lô 20 mã (~850 byte): mạng xưởng
//   treo khi thân POST ≥ 1.300 byte. Lô giữa gửi `conNua` ⇒ BE chỉ bắn socket ở lô cuối. Trả tổng {doi, giu_nguyen, bo_qua}.
export async function datChoBoSung(ids, cho, ghiChu) {
  const tong = { doi: 0, giu_nguyen: 0, bo_qua: [] };
  for (let i = 0; i < ids.length; i += 20) {
    const r = await client.post('/quality/finish/cho-bo-sung',
      { ids: ids.slice(i, i + 20), cho, ghiChu, conNua: i + 20 < ids.length || undefined });
    const d = r.data || {};
    tong.doi += d.doi || 0; tong.giu_nguyen += d.giu_nguyen || 0; tong.bo_qua.push(...(d.bo_qua || []));
  }
  return tong;
}
// Trang admin "Mở điều kiện finish": danh sách (khoảng ngày chạy hoàn tất, hoặc `q` = code phần / TDTHĐH) · mở / đóng · hủy chuyển.
export const dsMoDieuKienFinish = (params) => client.get('/quality/finish/mo-dieu-kien', { params });
export const moDieuKienFinish = (phanInId, mo, lyDo) => client.post(`/quality/finish/${phanInId}/mo-dieu-kien`, { mo, lyDo });
export const huyChuyenFinish = (phanInId, lyDo) => client.post(`/quality/finish/${phanInId}/huy-chuyen`, { lyDo });

// Hủy xác nhận KCS / Sửa / OQC (lỡ xác nhận lộn / nhập sai số) — trang Hủy lệnh xác nhận. Tham số: { date } hoặc { q } (mã tem /
//   code phần ≥ 3 ký tự, mọi ngày).
export const listCancelKcs = (params) => client.get('/quality/kcs/cancelable', { params });
export const cancelKcs = (id, lyDo) => client.post(`/quality/kcs/${id}/huy`, { lyDo });
export const listCancelSua = (params) => client.get('/quality/sua/cancelable', { params });
export const cancelSua = (id, lyDo) => client.post(`/quality/sua/${id}/huy`, { lyDo });
export const listCancelOqc = (params) => client.get('/quality/oqc/cancelable', { params });
export const cancelOqc = (id, lyDo) => client.post(`/quality/oqc/${id}/huy`, { lyDo });
// MỞ LẠI lượt đã hủy xác nhận KCS / Sửa (25/11/2026) — danh sách theo ngày HỦY hoặc ô tìm (mã tem / code phần, mọi ngày).
export const listMoLaiKcs = (date, search) => client.get('/quality/kcs/da-huy', { params: { date, search: search || undefined } });
export const moLaiKcs = (id, lyDo) => client.post(`/quality/kcs/${id}/mo-lai`, { lyDo });
export const listMoLaiSua = (date, search) => client.get('/quality/sua/da-huy', { params: { date, search: search || undefined } });
export const moLaiSua = (id, lyDo) => client.post(`/quality/sua/${id}/mo-lai`, { lyDo });

// Xóa mềm TEM SỬA (nhãn 16-) — tab "Hủy tem sửa" / "Mở lại tem sửa"
export const listTemSuaCancelable = (search) => client.get('/quality/sua/tem-sua/cancelable', { params: { search } });
export const listTemSuaDeleted = (search) => client.get('/quality/sua/tem-sua/deleted', { params: { search } });
export const huyTemSua = (temIds, lyDo) => client.post('/quality/sua/tem-sua/huy', { temIds, lyDo });
export const moTemSua = (temIds, lyDo) => client.post('/quality/sua/tem-sua/mo', { temIds, lyDo });

// Lịch sử QC trả về (toggle READY/TEST_RUN/OQC)
export const qcTraVeHistory = (loai, date) => client.get('/quality/qc-tra-ve', { params: { loai, date } });

// QC in-line (kiểm tại chuyền)
export const listInlineCandidates = (params) => client.get('/quality/inline/candidates', { params });
export const listInlineLoaiLoi = () => client.get('/quality/inline/loai-loi');
export const recordInline = (phieuId, body) => client.post(`/quality/inline/${phieuId}`, body);
export const inlineHistory = (date, q) => client.get('/quality/inline/history', { params: { date, q } });
export const inlineDone = (date) => client.get('/quality/inline/done', { params: { date } });

// Danh mục lỗi
export const listLoaiLoi = (params) => client.get('/quality/loai-loi', { params });
// Danh mục lỗi ĐANG DÙNG cho ô "Lỗi cho giao" của OQC (quyền OQC).
export const listOqcLoaiLoi = () => client.get('/quality/oqc/loai-loi');
export const createLoaiLoi = (body) => client.post('/quality/loai-loi', body);
export const updateLoaiLoi = (id, body) => client.patch(`/quality/loai-loi/${id}`, body);
export const toggleLoaiLoi = (id, active) => client.patch(`/quality/loai-loi/${id}/active`, { active });

// Danh mục trường hợp giao đặc biệt (OQC)
export const listGiaoDacBietActive = () => client.get('/quality/giao-dac-biet');
export const listGiaoDacBiet = (params) => client.get('/quality/giao-dac-biet/all', { params });
export const createGiaoDacBiet = (body) => client.post('/quality/giao-dac-biet', body);
export const updateGiaoDacBiet = (id, body) => client.patch(`/quality/giao-dac-biet/${id}`, body);
export const toggleGiaoDacBiet = (id, active) => client.patch(`/quality/giao-dac-biet/${id}/active`, { active });

// Danh sách TRẢ VỀ theo loại (modal "Danh sách trả về" ở từng màn). `loai` = chuỗi ngăn bằng dấu phẩy,
// vd 'READY,RELEASE1,TEST_RUN_KT'. tuNgay/denNgay = khoảng NGÀY TRẢ VỀ (để trống = mọi ngày).
export const listTraVe = (params) => client.get('/quality/tra-ve/danh-sach', { params });
// Hủy ngay tại panel "Lịch sử" của màn KCS / Sửa / OQC (14/10/2026) — lý do bắt buộc; backend đảo sổ cái
// rồi báo ERP hủy chứng từ theo IDMES của lượt đó.
export const huyKcsLichSu = (id, lyDo) => client.post(`/quality/kcs/${id}/huy-lich-su`, { lyDo });
export const huySuaLichSu = (id, lyDo) => client.post(`/quality/sua/${id}/huy-lich-su`, { lyDo });
export const huyOqcLichSu = (id, lyDo) => client.post(`/quality/oqc/${id}/huy-lich-su`, { lyDo });

// DỌN TEM ĐẾN GIAO — KHÔNG GỬI ERP (03/12/2026, chỉ admin; tab ở *Hủy lệnh xác nhận*).
// Xem trước nhận NHIỀU mã (ngăn khoảng trắng / dấu phẩy); dọn gửi TỪNG họ tem 1 request (body nhỏ — mạng xưởng).
export const xemDonDenGiao = (ma) => client.get('/quality/don-den-giao', { params: { ma } });
export const donDenGiao = (temGocId, lyDo) => client.post('/quality/don-den-giao', { temGocId, lyDo });
export const listLuotDonDenGiao = (params) => client.get('/quality/don-den-giao/luot', { params });
export const hoanTacDonDenGiao = (nguon, lyDo) => client.post('/quality/don-den-giao/hoan-tac', { nguon, lyDo });
