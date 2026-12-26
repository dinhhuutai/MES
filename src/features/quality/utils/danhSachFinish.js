// DANH SÁCH FINISH (màn OQC, 03/10/2026) — phần dùng chung giữa modal và file Excel.
// Luật từng cột ở backend `utils/danhSachFinish.js` (dòng đã có sẵn số); ở đây chỉ: bộ lọc, chip chuyền,
// khối tổng MỤC TIÊU / KẾT QUẢ (tính trên tập ĐANG XEM để khớp bảng khi lọc).
import { hopChipChuyen, demChip, LOAI_TABS, nhanKhuChuyen } from '../../../utils/khuChuyen';
import { chuanMaChuyen } from '../../../utils/maChuyen';

// BÀN TÍNH VÀO MÁY Ở FINISH / DONE (17/12/2026, người dùng: "chuyển bàn 1A1B với 2A2B sang cho bên máy"): 2 bàn Canh hàng (1A1B) và
//   Bổ sung MTĐ (2A2B) đếm vào chip "Máy" (khu MTD) — dữ liệu chuyền KHÔNG đổi (vẫn loại BAN), chỉ cách xếp nhóm ở các màn Finish / DONE.
//   Bỏ 2 chip khu riêng của chúng ở các màn này. Các màn khác (Theo dõi chuyền, Test Run, DS release…) giữ nguyên `LOAI_TABS`.
export const MA_BAN_TINH_MAY = ['1A1B', '2A2B'];
const laBanTinhMay = (ma) => !!ma && MA_BAN_TINH_MAY.includes(chuanMaChuyen(ma));
export const chuyenFinish = (c) => (c && laBanTinhMay(c.ma_chuyen) ? { ...c, ma_loai_chuyen: 'MAY' } : c);
export const FINISH_TABS = LOAI_TABS.filter((t) => t.v !== 'KHU:BO_SUNG_MTD');
// Nhãn khu (cột Khu / Excel) — 1A1B, 2A2B ghi như Máy ("MTD").
export const nhanKhuFinish = (maChuyen, maLoai) => (laBanTinhMay(maChuyen) ? nhanKhuChuyen(null, 'MAY') : nhanKhuChuyen(maChuyen, maLoai));

// Bộ lọc từng trường — áp cho CẢ dòng finish LẪN tập mục tiêu (cùng tên cột).
export const FILTER_FIELDS = [
  { key: 'chuyen', label: 'Máy / bàn', col: 'ma_chuyen' },
  { key: 'khach', label: 'Cty (khách)', col: 'ten_khach_hang' },
  { key: 'don', label: 'Đơn hàng', col: 'ma_don_hang' },
  { key: 'maHang', label: 'Mã hàng', col: 'ma_hang' },
  { key: 'codePhan', label: 'Code phần', col: 'ma_phan' },
  { key: 'mauVai', label: 'Màu vải', col: 'mau_vai' },
  { key: 'kichVai', label: 'Kích vải', col: 'kich_vai' },
  { key: 'kichPhim', label: 'Kích film', col: 'kich_phim' },
  { key: 'barcode', label: 'Barcode', col: 'barcode' },
  { key: 'ngc', label: 'Nhà gia công', col: 'nha_gia_cong' },
];
export const oTimCols = (r) => [
  r.ma_chuyen, r.ten_khach_hang, r.ma_don_hang, r.ma_hang, r.ma_phan, r.mau_vai, r.kich_vai, r.kich_phim, r.barcode, r.nha_gia_cong,
];

// 1 dòng có thể ứng NHIỀU chuyền (phần in OQC trong ngày từ nhiều lệnh) ⇒ `r.chuyen` = mảng {ma_chuyen, ma_loai_chuyen};
// khớp chip khi BẤT KỲ chuyền nào khớp (cùng luật `hopChipChuyen` của Danh sách release / Theo dõi chuyền).
export const khopChip = (r, chip) => !chip || (r.chuyen || []).some((c) => hopChipChuyen(chuyenFinish(c), chip));
// Chip cho 1 dòng ĐỢT (Excel theo đợt) — cùng luật.
export const khopChipDot = (d, chip) => !chip || (d.chuyen_ds || []).some((c) => hopChipChuyen(chuyenFinish(c), chip));
// Số trên chip: đếm DÒNG (khử trùng theo chỉ số dòng — 1 dòng 2 chuyền cùng loại vẫn tính 1).
export const demChipFinish = (rows) => demChip(
  rows.flatMap((r, i) => ((r.chuyen || []).length ? r.chuyen : [{}]).map((c) => ({ ...chuyenFinish(c), _i: i }))),
  (x) => [x._i],
);

// Khối tổng (khuôn tờ giấy): TỔNG PO · TỔNG MÃ · PHẦN · SLĐH · SLNV — đếm KHÔNG TRÙNG theo phần in (1 phần in
// finish nhiều ngày vẫn tính 1; SLĐH/SLNV cộng 1 lần mỗi phần in).
export function tongHop(rows) {
  const po = new Set(); const ma = new Set(); const pin = new Map();
  for (const r of rows || []) {
    if (r.ma_don_hang) po.add(r.ma_don_hang);
    if (r.ma_hang) ma.add(`${r.ma_don_hang || ''}|${r.ma_hang}`);
    if (r.phan_in_id && !pin.has(r.phan_in_id)) pin.set(r.phan_in_id, r);
  }
  let sldh = 0; let slnv = 0;
  for (const r of pin.values()) { sldh += Number(r.so_luong_don_hang) || 0; slnv += Number(r.slnv) || 0; }
  return { tong_po: po.size, tong_ma: ma.size, phan: pin.size, sldh, slnv };
}

// 7 ĐIỀU KIỆN FINISH (18/11/2026) — gương nhãn BE `utils/dieuKienFinish.js DK_FINISH` (luật chấm ở BE, dòng trả sẵn `dk`,
//   `thieu`, `finish`, `loai_finish`, `duoc_chuyen`, `mo_dieu_kien`).
export const DK_FINISH = [
  { ma: 'CHAY', ten: 'Chạy hoàn tất', gon: 'Chạy' },
  { ma: 'KIEM', ten: 'Kiểm xong', gon: 'Kiểm' },
  { ma: 'PHAN_LOAI', ten: 'Phân loại lỗi xong', gon: 'PL lỗi' },
  { ma: 'SUA', ten: 'Sửa xong', gon: 'Sửa' },
  { ma: 'OQC', ten: 'Qua OQC', gon: 'OQC' },
  { ma: 'TICH', ten: 'Đã tích giao', gon: 'Tích' },
  { ma: 'SL', ten: 'SL đạt ≥ SLĐH', gon: 'SL' },
];

// LỌC "CHỐT FINISH" của Danh sách chưa finish — 2 nhóm riêng để xưởng xem rồi bấm Chuyển finish. So `sgiao` = Σ SL qua
//   OQC của tem đã tích giao (cùng số với điều kiện SL) với SLĐH. Đọc `dk` BE trả sẵn, không chấm lại điều kiện.
//   · THIEU_SL  — đủ 6 điều kiện đầu (in · kiểm · phân loại lỗi · sửa · OQC · tích giao) mà SL < SLĐH.
//   · SUA_DU_SL — in xong · kiểm xong · PHÂN LOẠI LỖI / SỬA CHƯA XONG mà SL ≥ SLĐH (17/12/2026: bấm Chuyển finish được — BE
//     `dieuKienFinish.danhGiaFinish` `SUA_DU_SL`).
const SAU_DK_DAU = ['CHAY', 'KIEM', 'PHAN_LOAI', 'SUA', 'OQC', 'TICH'];
export const LOC_CHOT = [
  { ma: 'THIEU_SL', ten: 'Xong hết, SL < SLĐH', giaiThich: 'In xong · kiểm xong · phân loại lỗi xong · sửa xong · qua OQC · đã tích giao mà SL đạt (Sgiao) < SLĐH',
    khop: (r) => !r.finish && !!r.dk && SAU_DK_DAU.every((m) => r.dk[m])
      && Number(r.so_luong_don_hang) > 0 && (Number(r.sgiao) || 0) < Number(r.so_luong_don_hang) },
  { ma: 'SUA_DU_SL', ten: 'Sửa chưa xong, SL ≥ SLĐH', giaiThich: 'In xong · kiểm xong · phân loại lỗi / sửa CHƯA xong mà SL đạt (Sgiao) đã ≥ SLĐH',
    khop: (r) => !r.finish && !!r.dk && r.dk.CHAY && r.dk.KIEM && (!r.dk.PHAN_LOAI || !r.dk.SUA)
      && Number(r.so_luong_don_hang) > 0 && (Number(r.sgiao) || 0) >= Number(r.so_luong_don_hang) },
];
// KIỂU FINISH (BE `dieuKienFinish.kieu_finish`) ⇒ cột Ghi chú Excel Danh sách finish (chữ người dùng chốt 17/12/2026).
export const KIEU_FINISH = {
  DU_DIEU_KIEN: 'FINISH ĐỦ ĐIỀU KIỆN',
  NGOAI_LE_THIEU_SL: 'FINISH DUYỆT NGOẠI LỆ - SL VÀO KHO <SLĐH',
  NGOAI_LE_SUA_DU_SL: 'FINISH DUYỆT NGOẠI LỆ - SL VÀO KHO > SLĐH, chưa sửa xong',
};
// CHỜ BỔ SUNG (26/12/2026) — `r.cho_bo_sung` {tg, nguoi, ghi_chu} | null do BE trả; chữ cho cột Ghi chú Excel.
export const chuChoBoSung = (r) => (r.cho_bo_sung ? `CHỜ BỔ SUNG${r.cho_bo_sung.ghi_chu ? `: ${r.cho_bo_sung.ghi_chu}` : ''}` : '');
export const khopLocChot = (r, ma) => !ma || !!LOC_CHOT.find((x) => x.ma === ma)?.khop(r);

export const fmtDMY =(s) => { if (!s) return ''; const [y, m, d] = String(s).slice(0, 10).split('-'); return d ? `${d}/${m}/${y}` : ''; };

// Xếp dòng danh sách finish / DONE — gương BE `sapXep` (`finishPhanIn` / `doneDelivery`): ngày → khách → đơn → mã hàng → code
//   phần. Dùng khi ghép các lượt tải theo lượt (mỗi lượt BE chỉ xếp trong lượt).
const KHOA_XEP = ['ngay', 'ten_khach_hang', 'ma_don_hang', 'ma_hang', 'ma_phan'];
export function sapXepDongFinish(a, b) {
  for (let i = 0; i < KHOA_XEP.length; i += 1) {
    const c = String(a[KHOA_XEP[i]] || '').localeCompare(String(b[KHOA_XEP[i]] || ''), 'vi');
    if (c) return c;
  }
  return 0;
}
