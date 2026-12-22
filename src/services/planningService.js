import client from './axiosClient';

export const listChuyen = () => client.get('/catalog/chuyen');

// Cài đặt ca theo tuần
export const listCaTuan = () => client.get('/planning/ca-tuan');
export const saveCaTuan = (body) => client.post('/planning/ca-tuan', body);

// Release 1
export const listRelease1Candidates = (params) => client.get('/planning/release1/candidates', { params });
export const createRelease1 = (body) => client.post('/planning/release1', body);
// Gợi ý giờ BĐ / KT + định mức cho Release 1 khu Máy (22/12/2026) — { chuyenId, ngay, soLuong, dotVaiIds, dinhMuc?, them? }.
export const goiYGioRelease1 = (body) => client.post('/planning/release1/goi-y-gio', body);
// Trả đợt vải ở Release 1 ngược về Kỹ thuật (mở lại READY).
export const release1TraVeKyThuat = (body) => client.post('/planning/release1/tra-ve-ky-thuat', body);
// Tạo đợt sản xuất (gộp/tách nhiều đợt vải + SL từng đợt) — màn "Tạo đợt sản xuất"
export const createDotSanXuat = (body) => client.post('/planning/dot-san-xuat', body);
export const release1History = (date, q) => client.get('/planning/release1/history', { params: { date, q } });
// Danh sách release theo ngày kế hoạch (modal/report + Excel/In)
// mode: 'KE_HOACH' (mặc định — theo ngày kế hoạch) | 'RELEASE' (theo ngày bấm Release 1)
export const getReleaseList = (date, mode) => client.get('/planning/release-list', { params: { date, mode } });
export const release1Done = (date) => client.get('/planning/release1/done', { params: { date } });
export const listReleaseSets = (params) => client.get('/planning/release1/sets', { params });
export const releaseSet = (setId, body) => client.post(`/planning/release1/set/${setId}`, body);

// Gộp số lượng đợt vải
export const listGopCandidates = (params) => client.get('/planning/gop/candidates', { params });
export const gopDotVai = (body) => client.post('/planning/gop', body);
export const gopHistory = (date) => client.get('/planning/gop/history', { params: { date } });

// Test Run
export const listTestRunCandidates = (params) => client.get('/planning/test-run/candidates', { params });
export const getLenhDetail = (id) => client.get(`/planning/lenh/${id}`);
export const recordTestRun = (id, body) => client.post(`/planning/test-run/${id}/run`, body);
export const confirmCNSP = (id) => client.post(`/planning/test-run/${id}/confirm-cnsp`);
export const confirmQA = (id, payload = {}) => client.post(`/planning/test-run/${id}/confirm-qa`, payload);
export const cancelCNSP = (id) => client.post(`/planning/test-run/${id}/cancel-cnsp`);
export const cancelQA = (id) => client.post(`/planning/test-run/${id}/cancel-qa`);
// Test Run QC trả về Release 1 (hủy lệnh + lý do)
// Test không đạt → trả về KỸ THUẬT (READY) theo mục rớt: body {checklists:['KHUON'|'FILM'|'MUC'], lyDo}.
// Lệnh GIỮ NGUYÊN → QC xác nhận READY xong là tự quay lại Test Run (không qua Release 1).
export const returnTestRunToReady = (id, body) => client.post(`/planning/test-run/${id}/tra-ve-ky-thuat`, body);
export const release2TraVeKyThuat = (id, body) => client.post(`/planning/release2/${id}/tra-ve-ky-thuat`, body);
// Test Run trả về KẾ HOẠCH (giữ lệnh) — body { lyDo } (07/10/2026).
export const testRunTraVeKeHoach = (id, body) => client.post(`/planning/test-run/${id}/tra-ve-ke-hoach`, body);
// Màn Release 1: lệnh bị Test Run trả về (1 dòng / lệnh × đợt) + xác nhận lại { chuyenId, ngayKeHoach, tgBdKh, tgKtKh, thoIn }.
export const listRelease1TestRunTraVe = () => client.get('/planning/release1/test-run-tra-ve');
export const xacNhanLaiRelease1 = (lenhId, body) => client.post(`/planning/release1/test-run-tra-ve/${lenhId}/xac-nhan`, body);
export const listOwnerChoIn = () => client.get('/planning/test-run/owner-cho-in');
export const skipTestRun = (id, lyDo) => client.post(`/planning/test-run/${id}/skip`, { lyDo });
export const confirmCNSPBatch = (lenhIds) => client.post('/planning/test-run/cnsp-confirm-batch', { lenhIds });
export const confirmQABatch = (lenhIds, payload = {}) => client.post('/planning/test-run/qa-confirm-batch', { lenhIds, ...payload });
export const testRunHistory = (date, q) => client.get('/planning/test-run/history', { params: { date, q } });
// `q` (02/12/2026): không ngày + từ khóa ≥ 3 ký tự ⇒ backend tìm MỌI NGÀY theo mã lệnh / code phần (DonePanel `timMoiNgay`).
export const testCnspDone = (date, q) => client.get('/planning/test-run/cnsp-done', { params: { date, q } });
export const testQaDone = (date, q) => client.get('/planning/test-run/qa-done', { params: { date, q } });

// Release 2
export const listRelease2Candidates = (params) => client.get('/planning/release2/candidates', { params });
export const approveRelease2 = (id) => client.post(`/planning/release2/${id}`);
export const approveRelease2Batch = (lenhIds) => client.post('/planning/release2/batch', { lenhIds });

// Lập kế hoạch lại + lịch sử kế hoạch (Release 2 + lập lại)
export const listReplanCandidates = (params) => client.get('/planning/replan/candidates', { params });
// Lọc + phân trang ở server (30/09/2026): mọi ID khớp bộ lọc ("Chọn tất cả N lệnh") · danh sách gọn cho modal quét.
export const listReplanIds = (params) => client.get('/planning/replan/ids', { params });
export const listReplanMaQuet = (params) => client.get('/planning/replan/ma-quet', { params });
export const replan = (id, body) => client.post(`/planning/replan/${id}`, body);
// Chi tiết kế hoạch hiện tại + danh sách đợt vải kèm SL release (để panel đổ sẵn mọi ô).
export const getReplanDetail = (id) => client.get(`/planning/replan/${id}`);
// Sửa kế hoạch 1 lệnh từ sidebar Danh sách release (28/10/2026) — cả lệnh đã chạy, lý do bắt buộc, BE báo ERP hủy cũ + gửi mới.
export const suaKeHoachTuDsRelease = (lenhId, body) => client.put(`/planning/release-list/lenh/${lenhId}/ke-hoach`, body);
// Hủy kế hoạch đã gộp vào lệnh đang chạy, GIỮ sản xuất (02/12/2026) — `lenhId` = lệnh NGUỒN (dòng kế hoạch gốc).
export const huyKeHoachGop = (lenhId, lyDo) => client.post(`/planning/release-list/lenh/${lenhId}/huy-ke-hoach-gop`, { lyDo });
// Kế hoạch gốc của lệnh đã gộp (06/12/2026): xem / sửa ngày · giờ · chuyền · thợ in · định mức (không SL, không ERP).
export const getKeHoachGoc = (lenhId) => client.get(`/planning/release-list/lenh/${lenhId}/ke-hoach-goc`);
export const suaKeHoachGoc = (lenhId, body) => client.put(`/planning/release-list/lenh/${lenhId}/ke-hoach-goc`, body);
// Hủy kế hoạch dòng thường (lệnh chưa vào sản xuất ⇒ về Release 1, báo ERP hủy kế hoạch). Chỉ khi chưa qua ngày KH.
export const huyKeHoachDsRelease = (lenhId, lyDo) => client.post(`/planning/release-list/lenh/${lenhId}/huy-ke-hoach`, { lyDo });
export const replanBatch = (body) => client.post('/planning/replan/batch', body);
export const planHistory = (date, q) => client.get('/planning/plan-history', { params: { date, q } });

// Gia công: Kế hoạch nhận lại hàng gia công → chuyển OQC
export const listGiaCong = (params) => client.get('/planning/gia-cong', { params });
// Hàng gia công có thể về NHIỀU LẦN: `soLuong` = SL của lần nhận này; bỏ trống = nhận nốt phần còn lại.
export const giaCongToOqc = (lenhId, soLuong) =>
  client.post(`/planning/gia-cong/${lenhId}/chuyen-oqc`, soLuong == null ? {} : { so_luong: soLuong });
// Nhận hàng gia công theo TỪNG CODE PHẦN (tối đa 2/lượt — tờ tem 2 khung). Mỗi phần tử:
// `{ dot_vai_ve_id, so_luong }`. Trả về `data.tems = [{ tem_id, ma_tem, ma_phan, so_luong }]` để IN.
export const giaCongNhanTheoPhan = (lenhId, items) =>
  client.post(`/planning/gia-cong/${lenhId}/chuyen-oqc`, { items });
export const giaCongHistory = (date, q) => client.get('/planning/gia-cong/history', { params: { date, q } });
// Hàng bị OQC trả về → Kế hoạch mang trả lại nhà gia công (tắt badge, ghi người + giờ).
export const giaCongTraLai = (lenhId, ghiChu) =>
  client.post(`/planning/gia-cong/${lenhId}/tra-lai`, { ghiChu });
// Hủy tem gia công (tab ở trang "Hủy lệnh xác nhận") — SL quay lại phần chờ nhận của lệnh.
export const giaCongTemCancelable = (params) => client.get('/planning/gia-cong/tem/cancelable', { params });
export const huyGiaCongTem = (temId, lyDo) => client.post(`/planning/gia-cong/tem/${temId}/huy`, { lyDo });
// DANH SÁCH TEM GIA CÔNG ĐÃ IN (04/09/2026) — trang *Kế hoạch › Danh sách tem gia công*: xem thông
// tin tem 13 ("TH VỀ") mà không phải in. ⚠ Route nằm ở module planning (quyền RELEASE1/RELEASE2)
// nhưng dùng CHUNG truy vấn `listTemDaIn` với trang tem của Sản xuất — chỉ khác `laGiaCong=true`.
export const listTemGiaCongDaIn = (params) => client.get('/planning/gia-cong/tem/danh-sach', { params });

// Kế hoạch tạm (lập kế hoạch sớm cho phần in chưa Ready)
export const listKeHoachTam = (params) => client.get('/planning/ke-hoach-tam', { params });
// Gom set chưa đủ Ready: lưu kế hoạch tạm cho CẢ SET (không tạo lệnh) — release chung khi cả set Ready.
export const keHoachTamSet = (setId, body) => client.post(`/planning/ke-hoach-tam/set/${setId}`, body);
export const confirmKeHoachTam = (id) => client.post(`/planning/ke-hoach-tam/${id}/xac-nhan`);
export const updateKeHoachTam = (id, body) => client.patch(`/planning/ke-hoach-tam/${id}`, body);
export const deleteKeHoachTam = (id) => client.delete(`/planning/ke-hoach-tam/${id}`);
// Lịch sử thao tác (lập/sửa/xóa/xác nhận) + Đã hoàn thành (đã xác nhận Release 1) — theo ngày.
export const keHoachTamHistory = (date, q) => client.get('/planning/ke-hoach-tam/history', { params: { date, q } });
export const keHoachTamDone = (date) => client.get('/planning/ke-hoach-tam/done', { params: { date } });
// Danh sach ke hoach tam: MOI dot vai TUNG di qua ke hoach tam + tinh trang (da release 1 that su /
// chua release vi chua Ready). Nguon `audit_log` — xem `planning.repository.keHoachTamTheoDoi`.
export const keHoachTamTheoDoi = (params) => client.get('/planning/ke-hoach-tam/danh-sach', { params });
// Tab "Hủy kế hoạch tạm" ở *Hủy lệnh xác nhận* (19/10/2026) — lý do bắt buộc.
export const listKeHoachTamHuy = (params) => client.get('/planning/ke-hoach-tam/huy/candidates', { params });
export const huyKeHoachTam = (id, lyDo) => client.post(`/planning/ke-hoach-tam/${id}/huy`, { lyDo });

// Hủy lệnh / hoàn tác release
export const listCancelableLenh = (params) => client.get('/planning/huy-lenh/candidates', { params });
export const cancelLenh = (lenhId, body) => client.post(`/planning/huy-lenh/${lenhId}`, body);
// Lượt test của lệnh (chưa gỡ) — chọn lượt GIỮ khi hoàn tác về Test Run.
export const listLanTestChoHuy = (lenhId) => client.get(`/planning/huy-lenh/${lenhId}/lan-test`);
// Tab "Hủy test run" (02/10/2026): mọi lượt test hủy được + gỡ 1 lượt (lý do bắt buộc).
export const listLanTestCancelable = (params) => client.get('/planning/huy-lan-test/candidates', { params });
export const huyLanTest = (testRunId, body) => client.post(`/planning/huy-lan-test/${testRunId}`, body);
export const release2Done = (date) => client.get('/planning/release2/done', { params: { date } });
export const replanDone = (date) => client.get('/planning/replan/done', { params: { date } });
// Hủy tem gia công ngay tại "Lịch sử chuyển" (14/10/2026) — chỉ cần quyền công đoạn, lý do bắt buộc, báo ERP hủy theo IDMES.
export const huyGiaCongTemLichSu = (temId, lyDo) => client.post(`/planning/gia-cong/tem/${temId}/huy-lich-su`, { lyDo });

// BTP khác kế hoạch (mig 120, 28/10/2026) — trang Hệ thống: tìm phần in, bật/tắt cờ theo đợt vải (lý do bắt buộc).
export const timBtpKhacKh = (q) => client.get('/planning/btp-khac-kh', { params: { q } });
export const datBtpKhacKh = (dotVaiId, { bat, lyDo }) => client.put(`/planning/btp-khac-kh/${dotVaiId}`, { bat: !!bat, lyDo });
