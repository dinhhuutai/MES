import { chuanMaChuyen } from './maChuyen';

// KHU CHUYỀN BÀN — chia nhỏ loại chuyền `BAN` theo bố trí thật của xưởng (chốt 2026-08-03).
// Dùng chung cho toggle lọc ở "Theo dõi chuyền" (Sản xuất) và "Test Run - QA" (Kế hoạch)
// ⇒ sửa 1 chỗ, 2 màn cùng đổi.
//
// Khớp theo `ma_chuyen` (mã chuyền trong `chuyen_san_xuat`), KHÔNG khớp theo tên hiển thị vì tên
// có thể đổi. Chuyền Bàn không nằm trong khu nào (vd dữ liệu cũ M1A/M1B/C03 đã ngừng hoạt động)
// vẫn thuộc chip "Bàn" tổng nhưng không lọt khu nào — cố ý, để không bịa nhóm.
// ⚠⚠ KHU CÓ CẢ CHUYỀN ROBOT (chốt 2026-09-04, theo bố trí thật của xưởng): **Robot 1 (`MRB1`) nằm
// trong khu A**, **Robot 2 + 3 (`MRB2`/`MRB3`) nằm trong khu B** — ⚠ ĐÃ ĐỔI 26/10/2026: cả Robot 1–3 thuộc KHU A
// (người dùng chốt). ⇒ `KHU_BAN` KHÔNG còn là "chia nhỏ
// loại BAN" nữa mà là **CHIA THEO VỊ TRÍ MẶT BẰNG**, có thể chứa chuyền thuộc loại khác.
// ⚠ 3 chuyền robot vẫn giữ `loai_chuyen='ROBOT'` trong DB — chỉ có CHIP "Robot" bị bỏ khỏi dải lọc
//   (xem `LOAI_TABS`), còn dữ liệu/loại chuyền KHÔNG đụng tới.
// ⚠⚠ THÊM CHUYỀN ROBOT MỚI THÌ PHẢI THÊM VÀO ĐÂY: từ 2026-09-10 dải chip không còn chip "Robot" nên
//   chuyền robot nào không nằm trong khu nào sẽ **chỉ còn lọc được ở chip "Tất cả"** — không mất dòng,
//   nhưng không soi riêng được. (Đo prod 10/09: đúng 3 chuyền loại ROBOT, cả 3 đều đã có khu.)
// ⚠⚠ (09/10/2026) Mã viết theo MÃ ERP (`4A4B`, `10A`, `RB1` — người dùng gửi danh mục chuyền ERP) và mọi phép so đi
//   qua `chuanMaChuyen` (`utils/maChuyen.js`) ⇒ khớp cả mã cũ trên DB (`M4A-4B`, `M10A`, `MRB1`) lẫn mã mới sau khi
//   chạy script `database/scripts/doi_ma_chuyen_theo_erp.sql`.
export const KHU_BAN = [
  // ⚠ 26/10/2026 (người dùng: "robot 1 → 3 là của khu A"): CẢ 3 chuyền robot thuộc khu A; khu B chỉ còn bàn 10–14.
  { key: 'BAN_A', label: 'Bàn khu A', ma: ['4A4B', '5A5B', '6A6B', '7A7B', '8A8B', '9A9B', 'RB1', 'RB2', 'RB3'] },
  { key: 'BAN_B', label: 'Bàn khu B', ma: ['10A', '11A', '12A', '13A', '14A', '10B', '11B', '12B', '13B', '14B'] },
  { key: 'MAU', label: 'Mẫu', ma: ['3A3B'] },
  // ⚠ 21/12/2026 (người dùng: "1A1B cho vào toggle Bổ sung MTĐ"): bỏ chip "Canh hàng" — 1A1B + 2A2B cùng chip Bổ sung MTĐ
  //   ở MỌI màn có chip khu (nhãn khu Excel cũng vậy). Finish / DONE vẫn tính 2 bàn này vào Máy (`danhSachFinish.chuyenFinish`).
  { key: 'BO_SUNG_MTD', label: 'Bổ sung MTĐ', ma: ['1A1B', '2A2B'] },
];

// Tra nhanh: mã chuyền CHUẨN → key khu.
const MA_TO_KHU = {};
KHU_BAN.forEach((k) => k.ma.forEach((m) => { MA_TO_KHU[chuanMaChuyen(m)] = k.key; }));

export const khuCuaChuyen = (maChuyen) => MA_TO_KHU[chuanMaChuyen(maChuyen)] || null;

// NHÃN KHU CHUYỀN cho 1 dòng Excel (02/12/2026, người dùng: "Excel KCS thêm cột khu chuyền kế cột Máy/Bàn để lọc theo MTD hay khu
//   bàn hoặc khu bàn A, B cho nhanh"): chuyền thuộc khu mặt bằng (`KHU_BAN`, gồm cả robot khu A) ⇒ tên khu; không thì theo LOẠI
//   chuyền — Máy = "MTD" (cùng tên nhóm Báo cáo sản xuất `utils/baoCaoSanXuat NHOM_THEO_LOAI`), Bàn ngoài khu = "Bàn (khác)".
const NHAN_LOAI_KHU = { MAY: 'MTD', MAY_TRON: 'Máy tròn', BAN: 'Bàn (khác)', ROBOT: 'Robot', EP: 'Ép', LOGO: 'Logo', GIA_CONG: 'Gia công' };
export const nhanKhuChuyen = (maChuyen, maLoaiChuyen) => {
  const k = khuCuaChuyen(maChuyen);
  if (k) return (KHU_BAN.find((x) => x.key === k) || {}).label || '';
  return NHAN_LOAI_KHU[String(maLoaiChuyen || '').toUpperCase()] || (maLoaiChuyen || '');
};

// Hàng có thuộc chip khu đang chọn không (khớp theo ma_chuyen của hàng).
export const thuocKhu = (maChuyen, khuKey) => !!khuKey && khuCuaChuyen(maChuyen) === khuKey;

// ─── DẢI CHIP LỌC THEO LOẠI CHUYỀN + KHU BÀN ────────────────────────────────
// Dùng chung 3 màn: "Theo dõi chuyền" · "Test Run - QA" · "Xác nhận chạy" (2 bảng Đang/Chờ chạy).
// ⚠ Trước đây mỗi màn tự khai 1 bản giống hệt nhau; khi thêm màn thứ 3 thì gom về đây — sửa 1 chỗ,
// mọi màn cùng đổi. Giữ chip "Bàn" TỔNG để vẫn xem được toàn bộ Bàn; 5 chip khu nằm ngay sau nó.
//
// ⚠⚠ ĐÃ BỎ CHIP "ROBOT" (chốt 2026-09-10, người dùng yêu cầu): từ 04/09 cả 3 chuyền robot đã được
//   xếp vào khu (từ 26/10/2026 cả 3 → khu A) nên chip Robot chỉ còn là **bản trùng lặp
//   của phần robot trong 2 chip khu** — bấm vào ra đúng những dòng vốn đã đếm ở khu A + khu B.
//   Bỏ đi cũng làm Σ các chip bớt vênh so với chip "Tất cả" (xem ghi chú ở `demChip`).
// ⚠ KHÔNG đụng `loai_chuyen='ROBOT'` trong DB và KHÔNG đụng `hopChipChuyen`/`locSiSoTheoChip` — chúng
//   vẫn hiểu giá trị `'ROBOT'`, chỉ là không còn chip nào phát ra giá trị đó nữa.
// ⚠ CHIP 1 CHUYỀN RIÊNG (26/10/2026, người dùng: "RB1→RB3 là của khu A, thêm 1 toggle cho Robot 1; chỗ nào có toggle
//   theo khu chuyền thì sửa như vậy"): chip `CHUYEN:<mã ERP>` lọc đúng 1 chuyền (so qua `chuanMaChuyen` — khớp cả
//   `MRB1`). Chuyền đó VẪN nằm trong chip khu của nó (Robot 1 vẫn thuộc Bàn khu A) — giống chip "Bàn" tổng chồng lên
//   các chip khu. Thêm chuyền tách riêng = thêm vào đây; mọi màn dùng dải chip này tự có.
export const CHUYEN_RIENG = [{ ma: 'RB1', label: 'Robot 1' }];
export const LOAI_TABS = [
  { v: '', label: 'Tất cả' },
  { v: 'BAN', label: 'Bàn' },
  ...KHU_BAN.map((k) => ({ v: `KHU:${k.key}`, label: k.label, khu: k.key })),
  ...CHUYEN_RIENG.map((c) => ({ v: `CHUYEN:${c.ma}`, label: c.label, chuyen: c.ma })),
  { v: 'MAY', label: 'Máy' },
  // Máy tròn (mig 110, 02/10/2026) — loại chuyền mới, nhóm "MT" của Báo cáo sản xuất.
  { v: 'MAY_TRON', label: 'Máy tròn' },
  { v: 'EP', label: 'Ép' },
  { v: 'LOGO', label: 'Logo' },
  { v: 'GIA_CONG', label: 'Gia công' },
];

// ─── CHẾ ĐỘ "TÁCH ROBOT RIÊNG" (chốt 2026-09-14, CHỈ màn Test Run - QA) ─────────────
// Có chip "Robot" riêng và 3 chuyền robot KHÔNG còn nằm trong chip Bàn khu A/B. Các màn khác giữ
// nguyên `LOAI_TABS` (robot nằm trong khu). Bật bằng `{ tachRobot: true }` ở 3 helper bên dưới.
// ⚠ Nhận diện robot bằng loại chuyền `ROBOT` HOẶC mã trong `MA_CHUYEN_ROBOT` (sĩ số chỉ biết mã chuyền).
export const MA_CHUYEN_ROBOT = ['RB1', 'RB2', 'RB3'];
const laChuyenRobot = (row) => row?.ma_loai_chuyen === 'ROBOT'
  || MA_CHUYEN_ROBOT.includes(chuanMaChuyen(row?.ma_chuyen));

// ⚠ 28/10/2026 (người dùng: "bỏ toggle Robot 1 ở Test Run"): màn này đã có chip "Robot" tổng ⇒ BỎ chip chuyền riêng
//   (`CHUYEN:…`). Các màn khác vẫn có chip Robot 1.
const TABS_KHONG_CHUYEN_RIENG = LOAI_TABS.filter((t) => !t.v.startsWith('CHUYEN:'));
export const LOAI_TABS_TACH_ROBOT = [
  ...TABS_KHONG_CHUYEN_RIENG.slice(0, TABS_KHONG_CHUYEN_RIENG.findIndex((t) => t.v === 'MAY') + 1),
  { v: 'ROBOT', label: 'Robot' },
  ...TABS_KHONG_CHUYEN_RIENG.slice(TABS_KHONG_CHUYEN_RIENG.findIndex((t) => t.v === 'MAY') + 1),
];

// 1 hàng có khớp chip đang chọn không: chip khu lọc theo `ma_chuyen`, còn lại theo `ma_loai_chuyen`.
export const hopChipChuyen = (row, v, { tachRobot = false } = {}) => {
  if (!v) return true;
  if (v.startsWith('CHUYEN:')) return chuanMaChuyen(row.ma_chuyen) === v.slice(7);
  if (v.startsWith('KHU:')) return thuocKhu(row.ma_chuyen, v.slice(4)) && !(tachRobot && laChuyenRobot(row));
  return row.ma_loai_chuyen === v;
};

// Chip đang chọn → bộ lọc gửi cho dải "Theo dõi" (sĩ số). Cùng luật với `hopChipChuyen` ở trên,
// chỉ khác là diễn đạt cho SQL thay vì cho 1 hàng đã tải sẵn:
//   chip khu  → `maChuyen`   = danh sách mã chuyền của khu (backend khớp NGUYÊN TOKEN)
//   chip loại → `loaiChuyen` = mã loại (`MAY` · `BAN` · `ROBOT` …)
// ⚠ TUYỆT ĐỐI KHÔNG gửi chip khu dưới dạng `loaiChuyen='KHU:BAN_A'` — backend không hiểu tiền tố
//   đó, sẽ khớp rỗng và dải số ra 0 trong khi bảng vẫn đầy hàng.
export const locSiSoTheoChip = (v, { tachRobot = false } = {}) => {
  if (!v) return {};
  if (v.startsWith('CHUYEN:')) return { maChuyen: v.slice(7) };
  if (v.startsWith('KHU:')) {
    const khu = KHU_BAN.find((k) => k.key === v.slice(4));
    if (!khu) return {};
    const ma = tachRobot ? khu.ma.filter((m) => !MA_CHUYEN_ROBOT.includes(m)) : khu.ma;
    return { maChuyen: ma.join(',') };
  }
  return { loaiChuyen: v };
};

// Nhãn chip (cho phụ đề Excel / câu "không có hàng nào thuộc loại …").
export const nhanChip = (v) => ([...LOAI_TABS_TACH_ROBOT, ...LOAI_TABS].find((t) => t.v === v) || {}).label || '';

// Đếm cho từng chip (kể cả chip khu) → hiện số nhỏ trên mỗi chip.
//
// ⚠⚠ `layKhoa(row)` = mảng KHÓA ĐỊNH DANH của hàng, dùng để đếm **KHÔNG TRÙNG**. Mặc định mỗi hàng
//   là một khóa riêng ⇒ *Theo dõi chuyền* và *Xác nhận chạy* vẫn đếm HÀNG y như cũ.
//   Màn *Test Run - QA* truyền `(r) => codesCuaLenh(r)` để đếm theo PHẦN IN.
//
// ⚠⚠ PHẢI KHỬ TRÙNG, KHÔNG CỘNG DỒN (sửa 19/08/2026 — người dùng bắt được): bản đầu cộng
//   `dsPhanIn(r).length` nên chip "Tất cả" ra **885** trong khi chỉ có **797 phần in khác nhau** —
//   68 phần in được release NHIỀU LẦN (nhiều lệnh) bị đếm lặp. 885 là số DÒNG bảng vẽ ra, không phải
//   số phần in, nên không bao giờ khớp dải "Theo dõi" (vốn đếm phần in).
//
// ⚠ HỆ QUẢ ĐÃ BIẾT: một phần in trải 2 loại chuyền sẽ được đếm ở CẢ HAI chip ⇒ **Σ các chip có thể
//   lớn hơn chip "Tất cả"**. Đây là bản chất (giống ghi chú ở modal *Danh sách release*), đừng "sửa
//   cho tổng khớp" bằng cách bỏ khử trùng — làm vậy là quay lại đúng lỗi trên.
export const demChip = (rows, layKhoa = null, { tachRobot = false } = {}) => {
  const set = {};
  const them = (chip, khoa) => {
    if (!set[chip]) set[chip] = new Set();
    khoa.forEach((k) => set[chip].add(k));
  };
  (rows || []).forEach((x, i) => {
    const khoa = layKhoa ? (layKhoa(x) || []) : [i];
    if (!khoa.length) return;
    them('', khoa);
    if (x.ma_loai_chuyen) them(x.ma_loai_chuyen, khoa);
    const k = khuCuaChuyen(x.ma_chuyen);
    if (k && !(tachRobot && laChuyenRobot(x))) them(`KHU:${k}`, khoa);
    const ma = chuanMaChuyen(x.ma_chuyen);
    if (CHUYEN_RIENG.some((c) => c.ma === ma)) them(`CHUYEN:${ma}`, khoa);
  });
  return Object.fromEntries(Object.entries(set).map(([k, v]) => [k, v.size]));
};
