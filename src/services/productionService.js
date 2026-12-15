import client from './axiosClient';

// Xác nhận chạy + in tem
export const listProductionCandidates = (params) => client.get('/production/candidates', { params });
export const startProduction = (lenhId, chuyenId) => client.post(`/production/${lenhId}/start`, { chuyenId });
// Nhiều lệnh 1 lượt (modal Chờ chạy): items = [{ lenhId, chuyenId? }] ⇒ data { ok: [{lenhId, ma}], loi: [{lenhId, message}] }.
export const startProductionBatch = (items) => client.post('/production/start-batch', { items });
export const listChuyen = () => client.get('/catalog/chuyen');
export const getRun = (lenhId) => client.get(`/production/run/${lenhId}`);
// `meta` (mig 066) = { ngayCa, gioBd, gioKt, btpTruoc, btpCuoi } — ngày ca / giờ SX từ→đến / cờ BTP
// của LƯỢT IN, lưu vào từng tem (không in lên nhãn).
export const printTem = (phieuId, soLuong, meta) =>
  client.post(`/production/phieu/${phieuId}/tem`, { soLuong, ...(meta || {}) });
// In tem NHIỀU phần in 1 lượt (lệnh gom set): items = [{ dotVaiId, soLuong, soLuongHuy, soLuongThieu }]
export const printTemBatch = (phieuId, items, meta) =>
  client.post(`/production/phieu/${phieuId}/tem-batch`, { items, ...(meta || {}) });
export const reprintTem = (temId, lyDo) => client.post(`/production/tem/${temId}/in-lai`, { lyDo });
// Sửa SL in / giờ SX / mã ngày ca của tem (Danh sách tem in, 25/10/2026) — BE gửi lại ERP cùng IDMES.
export const suaTem = (temId, body) => client.put(`/production/tem/${temId}/sua`, body);
// Đợt vải BỔ SUNG của lệnh chứa tem + SL bổ sung do Công ty / Khách (hộp Sửa tem, 16/11/2026).
export const getTemBoSung = (temId) => client.get(`/production/tem/${temId}/bo-sung`);
// Gộp các lệnh cùng code phần + cùng chuyền thành 1 lệnh (25/10/2026) — trả { lenh_id, ma_lenh, gop[] }.
export const gopLenh = (lenhIds, lyDo = '') => client.post('/production/gop-lenh', { lenhIds, lyDo });
// Tách lệnh gom đợt khác nhà gia công — mỗi NGC 1 lệnh (27/10/2026). Trả { ma_lenh, nha_gia_cong, so_luong_release, tach[] }.
export const tachLenhNgc = (lenhId, lyDo = '') => client.post(`/production/lenh/${lenhId}/tach-ngc`, { lyDo });
// Tách 1 lệnh ra khỏi lệnh gộp (19/11/2026) — tab Hủy lệnh sản xuất.
export const dsGopCuaLenh = (lenhId) => client.get(`/production/lenh/${lenhId}/gop`);
export const tachLenhGop = (lenhId, { nguonId, lyDo, huyLuon }) => client.post(`/production/lenh/${lenhId}/tach-gop`, { nguonId, lyDo, huyLuon });
// dotVaiId (tùy chọn) → nhãn lấy đúng phần in của đợt vải đó (in tem lệnh gom set)
export const getTemLabel = (temId, dotVaiId) =>
  client.get(`/production/tem/${temId}/label`, { params: dotVaiId ? { dotVaiId } : undefined });
// Vải hủy / thiếu gắn 1 tem đại diện (mig 118) — số vẫn thuộc đợt vải của phần in.
export const getVaiTem = (temId) => client.get(`/production/tem/${temId}/vai`);
export const suaVaiTem = (temId, body) => client.put(`/production/tem/${temId}/vai`, body);
export const getTemLogs = (phieuId) => client.get(`/production/phieu/${phieuId}/tem-logs`);
// `phan` ('SL' | 'BS', 02/12/2026) = Chạy hoàn tất 1 PHẦN của lệnh lẫn số lượng + bổ sung. ⚠ CHỈ gửi khi BE đã có bản này
//   (`getRun().phan_sl_bs`) — BE cũ bỏ qua body ⇒ hoàn tất CẢ phiếu.
export const finishRun = (phieuId, phan = null) => client.post(`/production/phieu/${phieuId}/finish`, phan ? { phan } : {});
export const moLaiPhanChay = (phieuId, phan, lyDo) => client.post(`/production/phieu/${phieuId}/mo-lai-phan`, { phan, lyDo });
// `gioBd`/`gioKt` dạng 'HH:MM' (tùy chọn) — giờ ngừng / hoạt động lại nhập tay; bỏ trống = giờ hệ thống.
// `lyDoId` = lý do chọn từ danh mục (mig 076); `lyDo` = ghi chú thêm / lý do gõ tay.
// `gioKt` (tùy chọn): ghi LUÔN giờ kết thúc ngay lúc tạo — bản ghi vào thẳng "đã hoạt động lại".
// Bỏ trống ⇒ y như cũ: chuyền ở trạng thái đang ngừng, chờ bấm "Chuyền hoạt động lại".
// `ngayBd` / `ngayKt` ('YYYY-MM-DD') đi kèm giờ ⇒ BE ghép đúng ngày đó, không tự đoán qua đêm; kết thúc ≤ bắt đầu ⇒ 422.
export const stopLine = (phieuId, lyDo, gioBd, lyDoId, gioKt, ngayBd, ngayKt) =>
  client.post(`/production/phieu/${phieuId}/ngung`, { lyDo, gioBd, lyDoId, gioKt, ngayBd, ngayKt });

// Danh mục LÝ DO NGỪNG CHUYỀN (mig 076)
export const listLyDoNgung = (params) => client.get('/production/ly-do-ngung', { params });
export const createLyDoNgung = (body) => client.post('/production/ly-do-ngung', body);
export const updateLyDoNgung = (id, body) => client.patch(`/production/ly-do-ngung/${id}`, body);
export const toggleLyDoNgung = (id, active) => client.patch(`/production/ly-do-ngung/${id}/active`, { active });

// Danh mục TỔ IN (mig 084) — ô chọn ở khối Phân công + trang Hệ thống > Danh mục tổ in
// Báo cáo sản xuất ngày (02/10/2026) — 2 bảng (theo tổ · chi tiết phần in) trong 1 lượt gọi.
export const getBaoCaoSanXuat = (ngay) => client.get('/production/bao-cao-ngay', { params: { ngay } });
// Theo dõi chuyền in › Tổng nhà máy / Theo tổ (21/10/2026) — dữ liệu mức lệnh 1 ngày (`production/theoDoiTo.js`).
export const getTheoDoiTo = (ngay) => client.get('/production/theo-doi-to', { params: { ngay } });
// Báo cáo bất thường dừng chuyền — khoảng ngày SX (06:00 → 06:00), 'YYYY-MM-DD'.
export const getBaoCaoDungChuyen = (tuNgay, denNgay) =>
  client.get('/production/bao-cao-dung-chuyen', { params: { tuNgay, denNgay } });
// Báo cáo kết quả kiểm hàng (02/10/2026) — theo dây chuyền / chuyền / lượt KCS, khoảng ngày SX.
export const getBaoCaoKiemHang = (tuNgay, denNgay) =>
  client.get('/production/bao-cao-kiem-hang', { params: { tuNgay, denNgay } });
// Báo cáo kiểm hàng — nhật ký theo tem, khuôn tờ ERP SX_NhatKyKiemHang (01/12/2026), khoảng ngày SX.
export const getNhatKyKiemHang = (tuNgay, denNgay) =>
  client.get('/production/nhat-ky-kiem-hang', { params: { tuNgay, denNgay } });
// Báo cáo sửa hàng (09/10/2026) — kết quả sửa · kiểm hàng sửa · tồn sửa · nghẽn theo dây chuyền, khoảng ngày SX.
export const getBaoCaoSuaHang = (tuNgay, denNgay) =>
  client.get('/production/bao-cao-sua-hang', { params: { tuNgay, denNgay } });
// Nhật ký kiểm hàng sửa — 1 dòng / tem (xác nhận sửa trong kỳ + tồn chưa xác nhận sửa), cho tờ Excel cùng tên.
export const getNhatKyKiemHangSua = (tuNgay, denNgay) =>
  client.get('/production/nhat-ky-kiem-hang-sua', { params: { tuNgay, denNgay } });
// Báo cáo phân loại lỗi (11/10/2026) — mã lỗi × dây chuyền/chuyền/thợ in/khách hàng (sửa · hủy · % lỗi).
export const getBaoCaoPhanLoaiLoi = (tuNgay, denNgay) =>
  client.get('/production/bao-cao-phan-loai-loi', { params: { tuNgay, denNgay } });
export const listToIn = (params) => client.get('/production/to-in', { params });
export const createToIn = (body) => client.post('/production/to-in', body);
export const updateToIn = (id, body) => client.patch(`/production/to-in/${id}`, body);
export const toggleToIn = (id, active) => client.patch(`/production/to-in/${id}/active`, { active });

// Danh mục LÝ DO BỔ SUNG (mig 077) + ghi lý do cho 1 đợt vải
export const listLyDoBoSung = (params) => client.get('/production/ly-do-bo-sung', { params });
export const createLyDoBoSung = (body) => client.post('/production/ly-do-bo-sung', body);
export const updateLyDoBoSung = (id, body) => client.patch(`/production/ly-do-bo-sung/${id}`, body);
export const toggleLyDoBoSung = (id, active) => client.patch(`/production/ly-do-bo-sung/${id}/active`, { active });
export const luuLyDoBoSungDotVai = (dotVaiId, body) => client.post(`/production/dot-vai/${dotVaiId}/ly-do-bo-sung`, body);
// Ghi vải hủy (= vải hư) / vải THIẾU trong sản xuất — body.loai: 'HUY' | 'THIEU' (theo đợt vải/phần in)
export const addVaiHuy = (phieuId, body) => client.post(`/production/phieu/${phieuId}/vai-huy`, body);
// Phân công sản xuất: { caTruongId, chuyenTruong, items: [{ dotVaiId, thoIn, soLuongHuy, soLuongThieu }] }
export const savePhanCong = (phieuId, body) => client.post(`/production/phieu/${phieuId}/phan-cong`, body);
export const resumeLine = (phieuId, gioKt, ngayKt) => client.post(`/production/phieu/${phieuId}/hoat-dong-lai`, { gioKt, ngayKt });
// Hủy 1 lần ngừng chuyền (05/11/2026): sidebar Sản xuất dùng route `/lich-su`; trang Hủy lệnh xác nhận đòi thêm `HUY_XAC_NHAN`.
export const listNgungChoHuy = (params) => client.get('/production/huy-ngung/candidates', { params });
export const huyNgungChuyen = (ngungId, lyDo) => client.post(`/production/huy-ngung/${ngungId}`, { lyDo });
export const huyNgungTaiLichSu = (ngungId, lyDo) => client.post(`/production/huy-ngung/${ngungId}/lich-su`, { lyDo });

// Theo dõi chuyền
export const getMonitor = () => client.get('/production/monitor');

// Xe phơi
export const getXePhoi = () => client.get('/production/xe-phoi');
export const listTemChoPhoi = (params) => client.get('/production/tem-cho-phoi', { params });
export const addTemToXe = (body) => client.post('/production/xe-phoi/them-tem', body);
export const adjustPhoi = (temXeId, phut) => client.patch(`/production/tem-xe-phoi/${temXeId}`, { phut });

// DANH SÁCH TEM ĐÃ IN (04/09/2026) — trang *Sản xuất › Danh sách tem in*: xem thông tin tem mà
// KHÔNG phải in ra giấy. Backend nhận: search · ngayTu · ngayDen · khach · don · maHang · codePhan ·
// maTem · chuyen (+ page/limit). Chỉ trả tem SẢN XUẤT (lệnh KHÔNG trên chuyền loại `GIA_CONG`) —
// `laGiaCong` do ROUTE quyết, client không tự chọn được.
export const listTemDaIn = (params) => client.get('/production/tem/danh-sach', { params });

// Hủy lệnh in tem (tem chưa kiểm) — trang Hủy lệnh xác nhận
export const listCancelableTem = (params) => client.get('/production/huy-tem/candidates', { params });
export const cancelPrintTem = (temId, lyDo) => client.post(`/production/huy-tem/${temId}`, { lyDo });

// Đóng lệnh sản xuất (= Chạy hoàn tất) — trang Hủy lệnh xác nhận
export const listCloseCandidates = () => client.get('/production/dong-lenh/candidates');
export const closeProduction = (phieuId, lyDo) => client.post(`/production/dong-lenh/${phieuId}`, { lyDo });

// Mở lại lệnh sản xuất (đã đóng/hoàn tất trong 2 ngày) — trang Đóng lệnh sản xuất
export const listReopenCandidates = () => client.get('/production/mo-lai/candidates');
export const reopenProduction = (phieuId) => client.post(`/production/mo-lai/${phieuId}`);
// Lịch sử Chạy hoàn tất ở màn Xác nhận chạy (28/10/2026) — lọc server; mở lại lý do bắt buộc.
export const lichSuHoanTat = (params) => client.get('/production/lich-su-hoan-tat', { params });
export const moLaiTuLichSu = (phieuId, lyDo) => client.post(`/production/lich-su-hoan-tat/${phieuId}/mo-lai`, { lyDo });

// Ngừng lệnh chạy (ngừng phần in để in hàng gấp) → lệnh về chờ chạy — màn Xác nhận chạy
export const pauseLenhChay = (phieuId) => client.post(`/production/phieu/${phieuId}/ngung-lenh`);
// Đổi chuyền của lượt chạy (máy hỏng / dồn tải) — đổi CẢ phiếu lẫn lệnh, giữ nguyên tem đã in.
export const doiChuyen = (phieuId, body) => client.post(`/production/phieu/${phieuId}/doi-chuyen`, body);
// Trả về Kỹ thuật từ màn Xác nhận chạy (chờ chạy / đang chạy) → hủy lệnh + phần in quay lại READY.
// ⚠ Theo LỆNH, không phải phiếu — bảng "Chờ chạy" chưa có phiếu SX nào.
export const traVeKyThuatSanXuat = (lenhId, lyDo) =>
  client.post(`/production/lenh/${lenhId}/tra-ve-ky-thuat`, { lyDo });
// Trả về Kế hoạch khi ĐANG CHẠY (22/10/2026): items = [{ lenhId, soLuong }] (số vải trả về) ⇒ data { ok, loi }.
export const traVeKeHoachSx = (body) => client.post('/production/tra-ve-ke-hoach', body);
// Vượt sản xuất: cộng SL vượt vào release + trừ đợt vải chưa release cùng phần in
export const vuotSanXuat = (phieuId, soLuong) => client.post(`/production/phieu/${phieuId}/vuot-san-xuat`, { soLuong });

// Hủy lệnh đang chạy (bấm nhầm Xác nhận chạy) → về chờ chạy — trang Hủy lệnh xác nhận
export const listUndoStartCandidates = () => client.get('/production/huy-chay/candidates');
export const undoStartProduction = (phieuId) => client.post(`/production/huy-chay/${phieuId}`);

// Chạy đặc biệt (bỏ Test Run) — cùng danh sách Test Run, chạy thẳng đợt còn RELEASE_1
export const listChayDacBietCandidates = (params) => client.get('/production/chay-dac-biet/candidates', { params });
export const chayDacBiet = (lenhId, body) => client.post(`/production/chay-dac-biet/${lenhId}`, body);

// Chờ khô
export const listDrying = (params) => client.get('/production/drying', { params });
export const confirmDry = (temId, body = {}) => client.post(`/production/drying/${temId}/confirm`, body);
// Báo cáo tem KCS kiểm trước giờ phơi xong dự kiến (27/10/2026).
export const listKiemTruocKho = (params) => client.get('/production/kiem-truoc-kho', { params });
// Phơi lại 1 tem (từ KCS)
export const redryTem = (temId, phut) => client.post(`/production/tem/${temId}/phoi-lai`, { phut });
// Hủy ngay tại "Tem đã in" của màn Xác nhận chạy (14/10/2026) — lý do bắt buộc; backend hủy tem rồi báo ERP hủy theo IDMES.
export const huyTemTaiLichSu = (temId, lyDo) => client.post(`/production/huy-tem/${temId}/lich-su`, { lyDo });
// MỞ LẠI TEM IN ĐÃ HỦY (14/10/2026) — lý do bắt buộc. Trang Hủy lệnh xác nhận (đòi thêm HUY_XAC_NHAN) · "Tem đã in" (PROD_RUN).
export const listReopenableTem = (params) => client.get('/production/mo-lai-tem/candidates', { params });
export const moLaiTem = (temId, lyDo) => client.post(`/production/mo-lai-tem/${temId}`, { lyDo });
export const moLaiTemTaiLichSu = (temId, lyDo) => client.post(`/production/mo-lai-tem/${temId}/lich-su`, { lyDo });
// KHÓA / MỞ KHÓA TAY THEO TỪNG TEM (18/11/2026) — chỉ admin. `khoa` true = khóa, false = mở khóa.
export const datKhoaTem = (temIds, khoa, lyDo) => client.post('/production/khoa-tem', { temIds, khoa, lyDo });
// HỦY LẠI ERP (26/11/2026) — chỉ admin: báo ERP hủy lại phiếu in tem SF0 của tem ĐÃ hủy (không đổi gì ở MES). `lyDo` tùy chọn.
export const huyLaiErpTem = (temId, lyDo) => client.post(`/production/huy-tem/${temId}/huy-lai-erp`, { lyDo });
// Mở lại tem đã ẩn khỏi KCS (phần in 2 công đoạn — đợt đã kiểm ở công đoạn kia). Chỉ admin; lý do bắt buộc.
export const moLaiKcsCongDoan = (temId, lyDo) => client.post(`/production/tem/${temId}/mo-lai-kcs`, { lyDo });
// Danh sách release CỦA SẢN XUẤT (26/10/2026, nút ở Xác nhận chạy).
// Theo khoảng NGÀY IN TEM (26/10/2026).
// `ca` (25/11/2026) = mảng mã ca của tem (HC · C1 · C2 · C3 · D1 · D2); rỗng = mọi ca.
const thamSoCa = (ca) => (ca && ca.length ? { ca: ca.join(',') } : {});
export const getDsReleaseSx = (tuNgay, denNgay, ca) => client.get('/production/ds-release', { params: { tuNgay, denNgay, ...thamSoCa(ca) } });
export const getNhatKyIn = (tuNgay, denNgay, ca) => client.get('/production/ds-release/nhat-ky-in', { params: { tuNgay, denNgay, ...thamSoCa(ca) } });
export const luuDongDsReleaseSx = (body) => client.put('/production/ds-release/dong', body);
export const getChuyenThemDsRelease = (khu) => client.get('/production/ds-release/chuyen-them', { params: { khu } });
export const luuChuyenThemDsRelease = (khu, maChuyen) => client.put('/production/ds-release/chuyen-them', { khu, maChuyen });
