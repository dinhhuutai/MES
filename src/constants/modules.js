// Cấu trúc 10 module + menu con. `perm` = quyền tối thiểu để thấy/ vào.
// ⚠ Thứ tự khai ở đây CHÍNH LÀ thứ tự ô trên Trang chủ và thứ tự module trong Sidebar.
// P0 hardcode khớp seed bảng `module`; P6 sẽ nạp động từ API /modules.
export const MODULES = [
  {
    ma: 'DON_HANG',
    ten: 'Đơn hàng',
    icon: 'package',
    base: '/don-hang',
    perm: 'ORDER_VIEW',
    mau: 'bg-blue-50 text-blue-600',
    children: [
      { ten: 'Danh sách phần in vải về', route: '/don-hang/phan-in', perm: 'ORDER_VIEW' },
      // Theo dõi PO (dời từ Dashboard 15/12/2026; route cũ `/dashboard/kpi-ready` chuyển hướng ở `App.js ROUTE_CU`).
      // ⚠ Quyền GIỮ `KPI_READY_VIEW` / `KPI_DON_HANG_MANAGE` (không đòi ORDER_VIEW) — vào module xét theo trang con.
      { ten: 'Theo dõi PO', route: '/don-hang/theo-doi-po', perm: ['KPI_READY_VIEW', 'KPI_DON_HANG_MANAGE'] },
      // Ghi nhận file phần in xuống Phòng KT (17/11/2026, mig 136) — quét: `FILE_KT_GHI_NHAN`; `ORDER_VIEW` chỉ xem. BE `/api/file-kt`.
      { ten: 'Ghi nhận file xuống KT', route: '/don-hang/ghi-nhan-file-kt', perm: ['FILE_KT_GHI_NHAN', 'ORDER_VIEW'] },
      { ten: 'Phần in chờ sửa thông tin', route: '/don-hang/cho-sua-thong-tin', perm: ['GN_SUA_THONG_TIN', 'ORDER_VIEW', 'READY_VIEW', 'READY_QC'] },
      // Lịch sử thao tác 1 phần in (16/11/2026) — BE `/api/lich-su-phan-in` gác cùng 2 quyền.
      { ten: 'Lịch sử phần in', route: '/don-hang/lich-su-phan-in', perm: ['ORDER_VIEW', 'PHAN_IN_ADMIN'] },
    ],
  },
  {
    ma: 'KY_THUAT',
    ten: 'Chuẩn bị kỹ thuật',
    icon: 'wrench',
    base: '/ky-thuat',
    perm: 'READY_VIEW',
    mau: 'bg-amber-50 text-amber-600',
    children: [
      { ten: 'Xác nhận READY', route: '/ky-thuat/ready', perm: 'READY_VIEW', siSo: 'KT_READY' },
      { ten: 'Hồ sơ kỹ thuật', route: '/ky-thuat/ho-so-ky-thuat', perm: 'READY_VIEW' },
      { ten: 'Gom set', route: '/ky-thuat/gom-set', perm: 'READY_GOMSET' },
      // Test Run - CNSP đã GỘP về màn Test Run QA (điểm 11) — bỏ menu.
    ],
  },
  {
    ma: 'KE_HOACH',
    ten: 'Kế hoạch',
    icon: 'calendar-days',
    base: '/ke-hoach',
    perm: 'RELEASE1',
    mau: 'bg-violet-50 text-violet-600',
    children: [
      { ten: 'Gom đợt vải', route: '/ke-hoach/tao-dot-san-xuat', perm: 'RELEASE1' },
      // 13/12/2026 — lịch tự xếp khu Máy; quyền mig 142 (mới mở cho IT + quản trị).
      { ten: 'Kế hoạch tự động', route: '/ke-hoach/ke-hoach-tu-dong', perm: 'KE_HOACH_TU_DONG' },
      { ten: 'Release 1', route: '/ke-hoach/release-1', perm: 'RELEASE1', siSo: 'KH_RELEASE1' },
      { ten: 'Release 2', route: '/ke-hoach/release-2', perm: 'RELEASE2', siSo: 'KH_RELEASE2' },
      { ten: 'Gia công', route: '/ke-hoach/gia-cong', perm: ['RELEASE1', 'RELEASE2'], siSo: 'KH_GIA_CONG' },
      // Tra cứu tem 13 "TH VỀ" của hàng gia công — xem thông tin tem mà không phải in lại.
      { ten: 'Danh sách tem gia công', route: '/ke-hoach/danh-sach-tem', perm: ['RELEASE1', 'RELEASE2'] },
      { ten: 'Kế hoạch tạm', route: '/ke-hoach/ke-hoach-tam', perm: ['RELEASE1', 'RELEASE2'], siSo: 'KH_TAM' },
      { ten: 'Lập kế hoạch lại', route: '/ke-hoach/lap-lai', perm: 'RELEASE2' },
      // Báo cáo điều phối nhà máy (16/12/2026) — khuôn tờ PKH OPEN – READY – RELEASE; xuất PDF / Word / Excel. BE `/api/bao-cao-dieu-phoi`.
      { ten: 'Báo cáo điều phối', route: '/ke-hoach/bao-cao-dieu-phoi', perm: ['RELEASE1', 'RELEASE2'] },
      { ten: 'Cài đặt', route: '/ke-hoach/cai-dat', perm: ['RELEASE1', 'RELEASE2'] },
    ],
  },
  {
    ma: 'SAN_XUAT',
    ten: 'Sản xuất',
    icon: 'factory',
    base: '/san-xuat',
    perm: 'PROD_MONITOR',
    mau: 'bg-emerald-50 text-emerald-600',
    children: [
      // ⚠ Theo dõi chuyền + Tình trạng xe phơi GỘP VÀO màn này (24/09/2026): 2 nút mở modal toàn màn hình
      //   ngay cạnh nút Bộ lọc. 2 route cũ chuyển hướng về đây (App.js `ROUTE_CU`).
      { ten: 'Xác nhận chạy', route: '/san-xuat/xac-nhan-chay', perm: 'PROD_RUN', siSo: 'SX_CHO_CHAY' },
      { ten: 'KCS', route: '/san-xuat/kcs', perm: 'KCS', siSo: 'SX_KCS' },
      { ten: 'Phân loại lỗi', route: '/san-xuat/phan-loai-loi', perm: ['PHAN_LOAI_LOI', 'KCS'] },
      { ten: 'Sửa', route: '/san-xuat/sua', perm: 'SUA', siSo: 'SX_SUA' },
      // Danh sách CHƯA finish (7 điều kiện) — chỗ duyệt "Chuyển finish". Danh sách ĐÃ finish ở module Finish (mig 140).
      // Sĩ số trạm Finish (vào = xác nhận chạy · ra = finish) — câu nặng ⇒ tải sau trang (`siSoTre` ms).
      { ten: 'Danh sách chưa finish', route: '/san-xuat/danh-sach-finish', perm: ['PROD_RUN', 'PROD_MONITOR', 'OQC'], siSo: 'FINISH', siSoTre: 2500 },
      // Báo cáo sản xuất ngày (02/10/2026) — theo tổ × nhóm chuyền + chi tiết phần in; cùng quyền API.
      { ten: 'Báo cáo sản xuất', route: '/san-xuat/bao-cao', perm: ['PROD_RUN', 'PROD_MONITOR'] },
      // Báo cáo bất thường dừng chuyền (02/10/2026) — từ các lần "Ngừng chuyền" ở RunPanel; cùng quyền API.
      { ten: 'Báo cáo dừng chuyền', route: '/san-xuat/bao-cao-dung-chuyen', perm: ['PROD_RUN', 'PROD_MONITOR'] },
      // Báo cáo CLSP (02/10/2026, tên cũ "Báo cáo kiểm hàng" — đổi 01/12/2026, người dùng) — khuôn tờ "Kết quả kiểm tra CLSP theo
      //   dây chuyền"; giữ route cũ. Tên "Báo cáo kiểm hàng" nay là báo cáo nhật ký kiểm hàng theo tờ ERP SX_NhatKyKiemHang.
      { ten: 'Báo cáo CLSP', route: '/san-xuat/bao-cao-kiem-hang', perm: ['PROD_RUN', 'PROD_MONITOR', 'KCS', 'PHAN_LOAI_LOI'] },
      // Báo cáo kiểm hàng (01/12/2026) — nhật ký kiểm hàng theo tem, khuôn tờ ERP SX_NhatKyKiemHang + số tổng theo khu chuyền /
      //   chuyền / khách hàng / ca / tổ / thợ in (như Báo cáo sản xuất).
      { ten: 'Báo cáo kiểm hàng', route: '/san-xuat/nhat-ky-kiem-hang', perm: ['PROD_RUN', 'PROD_MONITOR', 'KCS', 'PHAN_LOAI_LOI'] },
      // Báo cáo sửa hàng (09/10/2026) — khuôn tờ xưởng: kết quả sửa · kiểm hàng sửa · tồn sửa · nghẽn theo dây chuyền.
      { ten: 'Báo cáo sửa hàng', route: '/san-xuat/bao-cao-sua-hang', perm: ['PROD_RUN', 'PROD_MONITOR', 'SUA', 'KCS', 'PHAN_LOAI_LOI'] },
      // Báo cáo phân loại lỗi (11/10/2026) — khuôn tờ xưởng "Báo cáo PLL": mã lỗi × dây chuyền / chuyền / thợ in / khách hàng.
      { ten: 'Báo cáo phân loại lỗi', route: '/san-xuat/bao-cao-phan-loai-loi', perm: ['PROD_RUN', 'PROD_MONITOR', 'KCS', 'SUA', 'PHAN_LOAI_LOI'] },
      // Danh sách tem in + 4 danh mục GỘP THÀNH 1 TRANG có dải toggle (24/09/2026) — mỗi toggle hiện
      // theo đúng quyền của trang cũ; `perm` ở đây = HỢP các quyền đó. Đặt cuối module (màn tra cứu/cấu hình).
      { ten: 'Tem in & danh mục', route: '/san-xuat/danh-muc',
        perm: ['PROD_RUN', 'PROD_MONITOR', 'LOI_MANAGE', 'BIEN_PHAP_MANAGE', 'LY_DO_NGUNG_MANAGE', 'LY_DO_BO_SUNG_MANAGE'] },
    ],
  },
  {
    ma: 'CHAT_LUONG',
    ten: 'Chất lượng',
    icon: 'shield-check',
    base: '/chat-luong',
    perm: 'TESTRUN_QA',
    mau: 'bg-teal-50 text-teal-600',
    children: [
      { ten: 'QC chuẩn bị kỹ thuật', route: '/chat-luong/ready-qc', perm: 'READY_QC', siSo: 'CL_QC_READY' },
      { ten: 'Test Run - QA', route: '/chat-luong/test-run', perm: 'TESTRUN_QA', siSo: 'CL_TEST_RUN' },
      { ten: 'QC in line', route: '/chat-luong/qc-in-line', perm: 'QC_INLINE' },
      { ten: 'OQC', route: '/chat-luong/oqc', perm: 'OQC', siSo: 'CL_OQC' },
      { ten: 'Lịch sử QC trả về', route: '/chat-luong/qc-tra-ve', perm: 'QC_TRAVE_VIEW' },
      { ten: 'Danh mục lỗi', route: '/chat-luong/danh-muc-loi', perm: 'LOI_MANAGE' },
      { ten: 'Trường hợp giao đặc biệt', route: '/chat-luong/giao-dac-biet', perm: 'GIAODB_MANAGE' },
    ],
  },
  {
    ma: 'GIAO_HANG',
    ten: 'Giao hàng',
    icon: 'truck',
    base: '/giao-hang',
    perm: 'DELIVERY_VIEW',
    mau: 'bg-orange-50 text-orange-600',
    // Màn chính của tổ giao: tem đã được bán hàng tích (ở *Hệ thống → Chờ GN tích*) → chọn → IN PHIẾU
    // (in = xác nhận giao). Tab thứ 2 trong trang là danh sách phiếu đã lập, để in lại / xem chi tiết.
    // 16/12/2026: + Báo cáo tiến độ giao (đợt vải đúng hạn / trễ theo ngày · tuần · tháng).
    // 16/12/2026: + Báo cáo doanh thu (khuôn ERP) — tem đã tích chưa giao / đã giao, Doanh thu = SL × đơn giá phần in.
    children: [
      { ten: 'Danh sách tem giao', route: '/giao-hang', perm: 'DELIVERY_VIEW', siSo: 'GH_TEM' },
      // 22/12/2026: trang riêng Danh sách chưa DONE (mới vào = mọi ngày giao, tải theo lượt) — nút "Chưa DONE" ở màn tem giao vẫn giữ.
      { ten: 'Danh sách chưa DONE', route: '/giao-hang/chua-done', perm: 'DELIVERY_VIEW' },
      { ten: 'Báo cáo tiến độ giao', route: '/giao-hang/bao-cao-tien-do-giao', perm: 'DELIVERY_VIEW' },
      { ten: 'Báo cáo doanh thu', route: '/giao-hang/bao-cao-doanh-thu', perm: 'DELIVERY_VIEW' },
    ],
  },
  // ─── FINISH + DONE (mig 140) ─────────────────────────────────────────────
  // Danh sách ĐÃ finish / ĐÃ done tách khỏi Sản xuất / Giao hàng cho nhiều phòng ban xem. Sản xuất chỉ còn "Chưa finish"
  //   (duyệt Chuyển finish), Giao hàng chỉ còn "Chưa done" (Xác nhận DONE). Báo cáo tổng finish là trang ĐẦU module Finish.
  {
    ma: 'FINISH',
    ten: 'Finish',
    icon: 'flag',
    base: '/finish',
    perm: 'FINISH_VIEW',
    mau: 'bg-lime-50 text-lime-700',
    children: [
      { ten: 'Báo cáo tổng finish', route: '/finish/bao-cao-tong', perm: 'FINISH_VIEW' },
      { ten: 'Danh sách đã finish', route: '/finish/danh-sach', perm: 'FINISH_VIEW', siSo: 'FINISH', siSoTre: 2500 },
    ],
  },
  {
    ma: 'DONE',
    ten: 'Done',
    icon: 'badge-check',
    base: '/done',
    perm: 'DONE_VIEW',
    mau: 'bg-green-50 text-green-700',
    // 11/12/2026: "Bảng theo dõi DONE delivery tổng" là trang ĐẦU (mẫu Excel của người dùng, cùng khuôn Báo cáo tổng finish).
    children: [
      { ten: 'Bảng theo dõi DONE tổng', route: '/done/bao-cao-tong', perm: 'DONE_VIEW' },
      { ten: 'Danh sách đã DONE', route: '/done', perm: 'DONE_VIEW' },
    ],
  },
  // ─── KẾ TOÁN + CLOSED FINANCE (mig 145) ──────────────────────────────────
  // Kế toán có số tiền (rải nợ, nợ theo đơn / hóa đơn, số dư đầu). Closed Finance cho mọi phòng xem đơn đã thu đủ + DONE, KHÔNG có số tiền.
  //   Quyền gác lại ở BE `congno.routes.js`.
  {
    ma: 'TAI_CHINH',
    ten: 'Kế toán',
    icon: 'wallet',
    base: '/ke-toan',
    perm: ['FINANCE_VIEW', 'FINANCE_MANAGE'],
    mau: 'bg-yellow-50 text-yellow-700',
    children: [
      { ten: 'Rải nợ', route: '/ke-toan/rai-no', perm: ['FINANCE_VIEW', 'FINANCE_MANAGE'] },
      { ten: 'Nợ theo đơn hàng', route: '/ke-toan/no', perm: ['FINANCE_VIEW', 'FINANCE_MANAGE'] },
      { ten: 'Đồng bộ và số dư đầu', route: '/ke-toan/dong-bo', perm: ['FINANCE_VIEW', 'FINANCE_MANAGE'] },
    ],
  },
  {
    ma: 'CLOSED_FINANCE',
    ten: 'Closed Finance',
    icon: 'lock',
    base: '/closed-finance',
    perm: ['CLOSED_FINANCE_VIEW', 'FINANCE_VIEW', 'FINANCE_MANAGE'],
    mau: 'bg-cyan-50 text-cyan-700',
    children: [
      { ten: 'Danh sách Closed Finance', route: '/closed-finance', perm: ['CLOSED_FINANCE_VIEW', 'FINANCE_VIEW', 'FINANCE_MANAGE'] },
    ],
  },
  {
    ma: 'DASHBOARD',
    ten: 'Dashboard',
    icon: 'layout-dashboard',
    base: '/dashboard',
    mau: 'bg-sky-50 text-sky-600',
    children: [
      { ten: 'Tổng quan', route: '/dashboard' },
      { ten: 'Thời gian trạm', route: '/dashboard/thoi-gian-tram' },
      { ten: 'Lịch sử nghẽn', route: '/dashboard/lich-su-nghen' },
      { ten: 'Sơ đồ phần in', route: '/dashboard/tinh-trang-tram' },
    ],
  },
  {
    ma: 'BAO_CAO',
    ten: 'Báo cáo',
    icon: 'file-bar-chart',
    base: '/bao-cao',
    mau: 'bg-indigo-50 text-indigo-600',
    children: [
      { ten: 'Báo cáo của tôi', route: '/bao-cao', perm: 'BAOCAO_VIEW' },
      { ten: 'Báo cáo phòng ban', route: '/bao-cao/phong-ban', perm: 'BAOCAO_VIEW' },
    ],
  },
  // ─── YÊU CẦU & DUYỆT (mig 086) ────────────────────────────────────────────
  // ⚠⚠ MODULE RIÊNG, KHÔNG để trong "Hệ thống" (chốt 18/08/2026): đây là việc ĐIỀU HÀNH hằng ngày
  //   của Kế hoạch/Kỹ thuật, không phải màn cấu hình của quản trị viên. Để trong Hệ thống thì
  //   người duyệt phải đi vòng qua một module toàn màn quản trị mà họ không có quyền dùng.
  // ⚠ `perm` là MẢNG gồm CẢ 2 nhóm ⇒ module chỉ hiện cho người duyệt (`PA_IN_APPROVE`) và người
  //   gửi được yêu cầu (kỹ thuật/QC). Người ngoài 2 nhóm KHÔNG thấy ô module ở Trang chủ.
  //   Backend vẫn tự lọc: người gửi chỉ thấy yêu cầu CỦA CHÍNH MÌNH (`chi_cua_toi`).
  // ⚠ Thêm loại duyệt mới về sau mà nhóm gửi khác đi thì NHỚ nới danh sách này, nếu không họ
  //   không thấy module dù backend cho phép.
  {
    ma: 'DUYET',
    ten: 'Yêu cầu & Duyệt',
    icon: 'check-circle',
    base: '/duyet',
    perm: ['PA_IN_APPROVE', 'READY_KHUON', 'READY_FILM', 'READY_MUC', 'READY_QC'],
    mau: 'bg-amber-50 text-amber-600',
    children: [
      { ten: 'Duyệt yêu cầu', route: '/duyet', perm: ['PA_IN_APPROVE', 'READY_KHUON', 'READY_FILM', 'READY_MUC', 'READY_QC'] },
    ],
  },
  {
    ma: 'HE_THONG',
    ten: 'Hệ thống',
    icon: 'settings',
    base: '/he-thong',
    perm: 'USER_VIEW',
    mau: 'bg-slate-100 text-slate-600',
    children: [
      { ten: 'Người dùng', route: '/he-thong/nguoi-dung', perm: 'USER_VIEW' },
      { ten: 'Phòng ban & tổ', route: '/he-thong/phong-ban', perm: 'USER_VIEW' },
      { ten: 'Vai trò', route: '/he-thong/vai-tro', perm: 'ROLE_VIEW' },
      { ten: 'Permission', route: '/he-thong/permission', perm: 'PERM_VIEW' },
      { ten: 'Module', route: '/he-thong/module', perm: 'MODULE_VIEW' },
      { ten: 'Workflow version', route: '/he-thong/workflow-version', perm: 'WORKFLOW_VIEW' },
      { ten: 'Chuyền sản xuất', route: '/he-thong/chuyen', perm: 'WORKFLOW_VIEW' },
      { ten: 'Checkpoint & Checklist', route: '/he-thong/tram-checkpoint', perm: 'WORKFLOW_VIEW' },
      { ten: 'Điều kiện chuyển checkpoint', route: '/he-thong/dieu-kien', perm: 'WORKFLOW_VIEW' },
      { ten: 'Owner checkpoint/checklist', route: '/he-thong/owner', perm: 'WORKFLOW_VIEW' },
      // Phạm vi đơn hàng cho *Dashboard → KPI READY* (mig 093). Owner từng cột của trang đó lấy
      // luôn từ trang "Owner checkpoint/checklist" ngay trên — KHÔNG có bảng owner riêng.
      { ten: 'Chọn đơn hàng (KPI)', route: '/he-thong/kpi-don-hang', perm: 'KPI_DON_HANG_MANAGE' },
      { ten: 'Trạng thái', route: '/he-thong/trang-thai', perm: 'STATUS_VIEW' },
      // ⚠⚠ KHÓA quyền giao hàng/giao nhận khỏi module Hệ thống (30/09/2026, người dùng chốt):
      //   `DELIVERY_MANAGE` / `TICH_GIAO` KHÔNG còn mở trang nào ở đây ⇒ vai trò GH/GIAO_NHAN không thấy
      //   module Hệ thống. Tổ giao vẫn tích tem ngay ở màn Giao hàng (modal Tích tem); tab "Hủy phiếu giao"
      //   / "Hủy tích tem giao" chỉ còn cho người vào được trang này bằng quyền khác (vẫn cần DELIVERY_MANAGE
      //   / TICH_GIAO để thấy tab). Đừng thêm lại 2 quyền này vào `perm` các trang Hệ thống.
      // ⚠ KH/QA/SX (quyền công đoạn `permXem`) vào được nhưng CHỈ XEM (30/09/2026): muốn hủy phải có
      //   `HUY_XAC_NHAN` (mig 108, backend đòi thêm ở mọi lệnh hủy/mở theo công đoạn) hoặc quyền hủy riêng.
      { ten: 'Hủy lệnh xác nhận', route: '/he-thong/lich-su-trang-thai', perm: ['READY_CANCEL', 'LENH_CANCEL_ANY', 'HUY_XAC_NHAN'],
        permXem: ['RELEASE1', 'RELEASE2', 'TESTRUN_QA', 'PROD_RUN', 'KCS', 'SUA', 'OQC'] },
      // Chốt chặn "bán hàng tích tem" (mig 092). Tem chưa tích thì màn Giao hàng KHÔNG hiện.
      // Quyền trang = WORKFLOW_VIEW (quản trị); tổ giao tích ở màn Giao hàng. API `/giao-hang/tich/*` giữ nguyên.
      { ten: 'Chờ GN tích', route: '/he-thong/tich-giao', perm: 'WORKFLOW_VIEW' },
      // Chờ nhận sửa (mig 132, 14/11/2026) — chốt giữa Phân loại lỗi và màn Sửa, cùng kiểu Chờ GN tích. Tổ sửa (SUA) thao tác
      //   được (Nhận sửa · hủy lượt nhận); Phân loại lỗi / KCS chỉ xem.
      { ten: 'Chờ nhận sửa', route: '/he-thong/cho-nhan-sua', perm: ['WORKFLOW_VIEW', 'SUA'], permXem: ['PHAN_LOAI_LOI', 'KCS'] },
      // Hàng đợi tích tem (19/11/2026) — tem lưu quá 5 s ở bảng Tích tem KCS · Phân loại lỗi · Nhận sửa · Sửa, máy chủ chạy dần.
      //   Người của 4 màn vào được (bỏ mục của chính mình); quản trị bỏ mọi mục. BE `/api/hang-doi`.
      { ten: 'Hàng đợi tích tem', route: '/he-thong/hang-doi-tich-tem', perm: ['WORKFLOW_VIEW', 'KCS', 'PHAN_LOAI_LOI', 'SUA'] },
      // Mở điều kiện finish (18/11/2026) — CHỈ ADMIN: `FINISH_MO_DIEU_KIEN` không có trong bảng quyền ⇒ chỉ tài khoản '*' qua
      //   (BE route cùng mã). Mở cho phần in đã chạy hoàn tất ⇒ người dùng bấm được "Chuyển finish" ở Danh sách finish.
      { ten: 'Mở điều kiện finish', route: '/he-thong/mo-dieu-kien-finish', perm: 'FINISH_MO_DIEU_KIEN' },
      { ten: 'Đồng bộ ERP', route: '/he-thong/erp-sync', perm: 'ERP_SYNC' },
      { ten: 'Nhập tay đơn → đợt vải', route: '/he-thong/nhap-tay', perm: 'ERP_SYNC' },
      { ten: 'Cập nhật SL nhận vải / release', route: '/he-thong/cap-nhat-vai', perm: 'ERP_SYNC' },
      { ten: 'Mẫu form (tem/phiếu)', route: '/he-thong/mau-form', perm: 'WORKFLOW_VIEW' },
      // Thiết kế tem (mig 073) — quyền riêng TEM_DESIGN, lúc đầu chỉ admin (role ADMIN có '*').
      { ten: 'Thiết kế tem', route: '/he-thong/thiet-ke-tem', perm: 'TEM_DESIGN' },
      // Thiết kế phiếu giao (mig 094) — quyền riêng PHIEU_DESIGN. Khác thiết kế tem ở chỗ bố cục có
      // VÙNG LẶP DÒNG (bảng chi tiết lặp theo số tem) + chọn được khổ A4/A5.
      { ten: 'Thiết kế phiếu', route: '/he-thong/thiet-ke-phieu', perm: 'PHIEU_DESIGN' },
      // Quản trị phần in (mig 078) — trang GỠ RỐI: sửa dữ liệu gốc + đặt lại giai đoạn theo đợt vải.
      // Quyền riêng PHAN_IN_ADMIN, cấp hẹp (role ADMIN có '*' nên dùng được ngay).
      { ten: 'Quản trị phần in', route: '/he-thong/quan-tri-phan-in', perm: 'PHAN_IN_ADMIN' },
      // BTP khác kế hoạch (mig 120, 28/10/2026) — tìm phần in, bật cờ cho đợt in BTP 2 đầu ở 2 kế hoạch khác nhau
      // (quên tích lúc Release 1) ⇒ đợt quay về Release 1 lập kế hoạch đầu kia.
      { ten: 'BTP khác kế hoạch', route: '/he-thong/btp-khac-ke-hoach', perm: ['RELEASE1', 'RELEASE2', 'PHAN_IN_ADMIN'] },
      { ten: 'Hiển thị theo phương án in', route: '/he-thong/hien-thi-pain', perm: 'WORKFLOW_VIEW' },
      // Tính chất in (mig 123, 04/11/2026) — phân luồng + bỏ qua khi đồng bộ ERP.
      { ten: 'Tính chất in', route: '/he-thong/tinh-chat-in', perm: 'WORKFLOW_VIEW' },
      // Mig 126: danh mục kiếng (chọn khi in tem in kiếng) — cùng quyền cấu hình như Tính chất in.
      { ten: 'Danh mục kiếng', route: '/he-thong/danh-muc-kieng', perm: 'WORKFLOW_VIEW' },
      // Cài đặt API (mig 083) — bật/tắt 3 API ERP ngay trên giao diện, khỏi sửa .env + restart BE.
      { ten: 'Cài đặt API', route: '/he-thong/cai-dat-api', perm: 'WORKFLOW_VIEW' },
      // Cài đặt tính năng (mig 087) — bật/tắt LUẬT NGHIỆP VỤ (chặn Release 1 theo loại chuyền ·
      // duyệt đổi phương án in). Khác Cài đặt API: trang kia bật/tắt kết nối ERP (chuyện kỹ thuật).
      { ten: 'Cài đặt tính năng', route: '/he-thong/cai-dat-tinh-nang', perm: 'WORKFLOW_VIEW' },
      // Bật/tắt thông báo cho CẢ HỆ THỐNG (mig 085) — dùng chung quyền với Cài đặt API.
      { ten: 'Cài đặt thông báo', route: '/he-thong/cai-dat-thong-bao', perm: 'WORKFLOW_VIEW' },
      // Danh mục TỔ IN (mig 084) — mã tổ gửi thẳng lên ERP qua `@pToin` mỗi lần in tem.
      { ten: 'Danh mục tổ in', route: '/he-thong/to-in', perm: 'TO_IN_MANAGE' },
      // Khách hàng (mig 099) — địa chỉ + địa chỉ giao mặc định để in lên PHIẾU GIAO.
      // Backend vẫn cho `DELIVERY_MANAGE` ĐỌC (in phiếu giao lấy địa chỉ) nhưng trang không mở cho họ nữa.
      { ten: 'Khách hàng', route: '/he-thong/khach-hang', perm: 'KHACH_HANG_MANAGE' },
      { ten: 'Người dùng online', route: '/he-thong/online', perm: 'PRESENCE_VIEW' },
      // Phiên đăng nhập theo THIẾT BỊ (mig 081): xem 1 tài khoản đang đăng nhập ở những máy nào và
      // đăng xuất máy không dùng nữa. Xem chỉ cần PRESENCE_VIEW; đăng xuất người KHÁC cần PHIEN_MANAGE.
      { ten: 'Phiên đăng nhập', route: '/he-thong/phien-dang-nhap', perm: ['PRESENCE_VIEW', 'PHIEN_MANAGE'] },
      { ten: 'Nhật ký thao tác', route: '/he-thong/nhat-ky', perm: 'PRESENCE_VIEW' },
    ],
  },
];

export const findModuleByPath = (pathname) =>
  MODULES.find((m) => pathname === m.base || pathname.startsWith(m.base + '/')) || null;

// Quyền của 1 mục menu (chuỗi hoặc mảng) → mảng.
const permList = (p) => (Array.isArray(p) ? p : (p ? [p] : []));

// ─── QUYỀN "XEM MODULE HỆ THỐNG" (30/09/2026) ─────────────────────────────────────────────
// `HE_THONG_XEM` = vào ĐƯỢC mọi trang của module Hệ thống nhưng CHỈ XEM. Gắn tự động vào quyền của
// module + từng trang con ở đây ⇒ menu, route guard, Home Portal tự nhận, khỏi khai tay 30 trang.
// `permGoc` giữ quyền thật của trang: người có quyền thật vẫn thao tác bình thường, người chỉ vào được
// nhờ `HE_THONG_XEM` thì `useChiXem` trả true ⇒ mọi nút ghi tự khóa. Chốt chặn thật ở backend `rbac`.
// ⚠ Thêm trang mới vào module Hệ thống là TỰ có quyền này — không cần sửa gì thêm.
export const QUYEN_XEM_HE_THONG = 'HE_THONG_XEM';
// Quyền THỰC HIỆN hủy ở trang Hủy lệnh xác nhận (mig 108) — gương BE `middlewares/rbac.QUYEN_HUY_XAC_NHAN`.
export const QUYEN_HUY_XAC_NHAN = 'HUY_XAC_NHAN';
// `permXem` của 1 trang Hệ thống = quyền cho VÀO XEM trang đó (như `HE_THONG_XEM` nhưng chỉ trang ấy).

// ─── DANH MỤC SIDEBAR CỦA MODULE HỆ THỐNG (30/09/2026) ────────────────────────────────────
// 30 trang ⇒ Sidebar gom theo danh mục, bấm tiêu đề để mở/đóng (`components/layout/Sidebar.js`).
// Gán theo ROUTE ở đây cho 1 chỗ duy nhất; thứ tự trang TRONG danh mục = thứ tự khai ở `children`.
// ⚠ Thêm trang mới vào Hệ thống mà quên khai route vào đây ⇒ trang rơi vào danh mục "Khác" (vẫn hiện).
export const NHOM_HE_THONG = [
  { ma: 'NGUOI_DUNG', ten: 'Người dùng & phân quyền', icon: 'users', routes: [
    '/he-thong/nguoi-dung', '/he-thong/phong-ban', '/he-thong/vai-tro', '/he-thong/permission', '/he-thong/module',
    '/he-thong/online', '/he-thong/phien-dang-nhap', '/he-thong/nhat-ky'] },
  { ma: 'QUY_TRINH', ten: 'Quy trình & checkpoint', icon: 'git-branch', routes: [
    '/he-thong/workflow-version', '/he-thong/chuyen', '/he-thong/tram-checkpoint', '/he-thong/dieu-kien',
    '/he-thong/owner', '/he-thong/trang-thai', '/he-thong/hien-thi-pain', '/he-thong/tinh-chat-in', '/he-thong/danh-muc-kieng'] },
  { ma: 'DU_LIEU', ten: 'Dữ liệu & ERP', icon: 'database', routes: [
    '/he-thong/erp-sync', '/he-thong/nhap-tay', '/he-thong/cap-nhat-vai', '/he-thong/quan-tri-phan-in', '/he-thong/btp-khac-ke-hoach',
    '/he-thong/khach-hang', '/he-thong/kpi-don-hang'] },
  { ma: 'THAO_TAC', ten: 'Hủy / tích tem', icon: 'history', routes: [
    '/he-thong/lich-su-trang-thai', '/he-thong/tich-giao', '/he-thong/cho-nhan-sua', '/he-thong/hang-doi-tich-tem', '/he-thong/mo-dieu-kien-finish'] },
  { ma: 'MAU_IN', ten: 'Mẫu in & danh mục', icon: 'printer', routes: [
    '/he-thong/mau-form', '/he-thong/thiet-ke-tem', '/he-thong/thiet-ke-phieu', '/he-thong/to-in'] },
  { ma: 'CAI_DAT', ten: 'Cài đặt', icon: 'settings', routes: [
    '/he-thong/cai-dat-api', '/he-thong/cai-dat-tinh-nang', '/he-thong/cai-dat-thong-bao'] },
];

{
  const ht = MODULES.find((m) => m.ma === 'HE_THONG');
  if (ht) {
    ht.perm = [...permList(ht.perm), QUYEN_XEM_HE_THONG];
    ht.nhom = NHOM_HE_THONG;
    ht.children.forEach((c) => {
      c.permGoc = permList(c.perm);
      c.perm = [...c.permGoc, ...permList(c.permXem), QUYEN_XEM_HE_THONG];
      c.nhom = (NHOM_HE_THONG.find((n) => n.routes.includes(c.route)) || {}).ma || 'KHAC';
    });
  }
}

// Trang Hệ thống đang mở có phải CHỈ XEM với người này không (vào được nhờ `HE_THONG_XEM` hoặc `permXem`
// của trang mà thiếu quyền thật).
export function chiXemHeThong(pathname, perms = []) {
  if (perms.includes('*')) return false;
  const ht = MODULES.find((m) => m.ma === 'HE_THONG');
  if (!ht || !(pathname === ht.base || pathname.startsWith(`${ht.base}/`))) return false;
  const trang = ht.children.find((c) => pathname === c.route || pathname.startsWith(`${c.route}/`));
  const vaoXem = perms.includes(QUYEN_XEM_HE_THONG) || permList(trang?.permXem).some((p) => perms.includes(p));
  if (!vaoXem) return false;
  const goc = trang ? trang.permGoc : [];
  return !goc.some((p) => perms.includes(p));
}

// CÓ ĐƯỢC VÀO MODULE KHÔNG = có quyền cấp module **HOẶC** vào được ÍT NHẤT 1 trang con.
// ⚠ Trước đây Home Portal chỉ xét `m.perm` cấp module, nên vd module "Hệ thống" đòi `USER_VIEW`:
// người chỉ được cấp 1 quyền lẻ (vd `LENH_CANCEL_ANY` để hủy lệnh) KHÔNG thấy module đâu mà vào,
// mà cấp thêm `USER_VIEW` thì lại mở luôn trang Người dùng — thừa quyền. Xét theo trang con thì
// chỉ cần cấp đúng quyền của trang đó: module hiện ra, và Sidebar vốn đã lọc nên CHỈ thấy trang ấy.
// Trang con ĐẦU TIÊN người dùng vào được (đích khi bấm ô module ở Home Portal).
export const trangDauTien = (m, can) => {
  const c = (m?.children || []).find((x) => {
    const cp = permList(x.perm);
    return cp.length === 0 || can(...cp);
  });
  return c ? c.route : (m?.children?.[0]?.route || m?.base);
};

export const coTheVaoModule = (m, can) => {
  if (!m) return false;
  const mp = permList(m.perm);
  if (mp.length && can(...mp)) return true;
  const children = m.children || [];
  // Module không khai quyền và không có trang con nào khai quyền → ai cũng vào được (giữ như cũ).
  if (!mp.length && children.every((c) => permList(c.perm).length === 0)) return true;
  return children.some((c) => {
    const cp = permList(c.perm);
    return cp.length === 0 ? false : can(...cp);
  });
};
