// MẪU "DANH SÁCH DONE DELIVERY" (22/12/2026 — tờ mẫu người dùng gửi) — DÙNG CHUNG cho bảng Danh sách đã DONE và Excel:
//   · Khối tổng: HẠNG MỤC · SỐ PO · SỐ MÃ · SỐ PHẦN · SLĐH · SLNV · SL FINISH · SL GIAO × hàng MỤC TIÊU DONE DELIVERY (phần in có
//     đợt hạn giao = ngày cuối, như Mục tiêu finish) · KẾT QUẢ DONE DELIVERY (các dòng đang xem).
//   · Bảng: Thông tin về Sản phẩm (+ SL VẢI NHẬN Tổng nhận · Nhận SL · Tổng nhận BS · NBS KH · NBS CTY) · SL ĐẠT OQC - NHẬP KHO
//     (Tổng · SL · BS) · Trạng thái (FINISH) · SL ĐÃ GIAO CHO KHÁCH HÀNG (Tổng · SL · BS · Chênh lệch giao với SLĐH · % Giao/SLĐH)
//     · Trạng thái (DONE DELIVERY) · OWNER XÁC NHẬN (trống — ký tay) · XÁC NHẬN NGOẠI LỆ (người TP BH duyệt) · GHI CHÚ
//     ("DONE DELIVERY ĐỦ ĐIỀU KIỆN" / "DONE DELIVERY DUYỆT NGOẠI LỆ - SL GIAO <SLĐH" + ghi chú lúc duyệt).
//   Số theo mẫu do BE gắn ở `so_phan` (`doneDelivery.ganSoPhan` — cùng nguồn Excel finish); thiếu ⇒ 0 (hiện "-").
import { tongHop } from '../../quality/utils/danhSachFinish';
import { veSheet, taiXuong } from '../../quality/utils/exportFinishPhanExcel';
import { taiExcelJs } from '../../../utils/excelJs';

const so = (v) => Number(v) || 0;
const TT = 'Thông tin về Sản phẩm'; const VN = 'SL VẢI NHẬN'; const OQ = 'SL ĐẠT OQC - NHẬP KHO'; const GI = 'SL ĐÃ GIAO CHO KHÁCH HÀNG';

// `p` = đường tiêu đề (1–3 tầng) · `w` độ rộng Excel · `so` / `pt` kiểu số · `rem` độ rộng tối đa ô chữ trên bảng.
export const COT_DONE = [
  { k: 'stt', p: [TT, 'STT'], w: 5 },
  { k: 'kh', p: [TT, 'Khách hàng'], w: 10, rem: '6rem' },
  { k: 'don', p: [TT, 'Đơn hàng'], w: 15, rem: '8rem' },
  { k: 'ma', p: [TT, 'Mã hàng'], w: 20, rem: '11rem' },
  { k: 'mau', p: [TT, 'Màu vải'], w: 12, rem: '8rem' },
  { k: 'kv', p: [TT, 'Kích vải'], w: 9 },
  { k: 'kp', p: [TT, 'Kích phim'], w: 9 },
  { k: 'code', p: [TT, 'Code phần'], w: 18, rem: '10rem' },
  { k: 'sldh', p: [TT, 'SLĐH'], w: 8, so: true },
  { k: 'sl_nhan', p: [TT, VN, 'Tổng nhận'], w: 8, so: true },
  { k: 'sl_nhan_sl', p: [TT, VN, 'Nhận SL'], w: 8, so: true },
  { k: 'sl_nhan_bs', p: [TT, VN, 'Tổng nhận BS'], w: 8, so: true },
  { k: 'nbs_kh', p: [TT, VN, 'NBS KH'], w: 7, so: true },
  { k: 'nbs_cty', p: [TT, VN, 'NBS CTY'], w: 7, so: true },
  { k: 'nk', p: [OQ, 'Tổng'], w: 8, so: true },
  { k: 'nk_sl', p: [OQ, 'SL'], w: 8, so: true },
  { k: 'nk_bs', p: [OQ, 'BS'], w: 7, so: true },
  { k: 'trang_thai_finish', p: ['Trạng thái'], w: 10 },
  { k: 'g', p: [GI, 'Tổng'], w: 8, so: true },
  { k: 'g_sl', p: [GI, 'SL'], w: 8, so: true },
  { k: 'g_bs', p: [GI, 'BS'], w: 7, so: true },
  { k: 'cl', p: [GI, 'Chênh lệch giao với SLĐH'], w: 10, so: true },
  { k: 'pt', p: [GI, '% Giao/SLĐH'], w: 9, pt: true },
  { k: 'trang_thai_done', p: ['Trạng thái '], w: 14 },
  { k: 'owner', p: ['OWNER XÁC NHẬN'], w: 11 },
  { k: 'ngoai_le', p: ['XÁC NHẬN NGOẠI LỆ'], w: 13, rem: '8rem' },
  { k: 'ghi_chu', p: ['GHI CHÚ'], w: 46, rem: '16rem' },
];

const ptGiao = (r) => { r.pt = r.sldh ? r.g / r.sldh : null; return r; };

export const ghiChuDoneMau = (r) => {
  if (r.loai_done !== 'XAC_NHAN') return 'DONE DELIVERY ĐỦ ĐIỀU KIỆN';
  const g = r.xac_nhan_done?.ghi_chu;
  return `DONE DELIVERY DUYỆT NGOẠI LỆ - SL GIAO <SLĐH${g ? `: ${g}` : ''}`;
};

// 1 dòng theo mẫu của 1 phần in ĐÃ DONE (dòng `danhSachDoneLo`).
export function dongDone(r) {
  const p = r.so_phan || {};
  const sldh = so(r.so_luong_don_hang);
  const g = so(r.sl_giao);
  return ptGiao({
    kh: r.ten_khach_hang || '', don: r.ma_don_hang || '', ma: r.ma_hang || '', mau: r.mau_vai || '', kv: r.kich_vai || '',
    kp: r.kich_phim || '', code: r.ma_phan || '', sldh,
    sl_nhan: so(p.sl_nhan), sl_nhan_sl: so(p.sl_nhan_sl), sl_nhan_bs: so(p.sl_nhan_bs), nbs_kh: so(p.nbs_kh), nbs_cty: so(p.nbs_cty),
    nk: so(p.nhap_kho), nk_sl: so(p.nhap_kho_sl), nk_bs: so(p.nhap_kho_bs),
    trang_thai_finish: r.finish ? 'FINISH' : 'CHƯA FINISH',
    g, g_sl: p.giao_sl != null ? so(p.giao_sl) : g, g_bs: so(p.giao_bs), cl: g - sldh,
    trang_thai_done: r.done ? 'DONE DELIVERY' : 'CHƯA DONE',
    owner: '', ngoai_le: r.loai_done === 'XAC_NHAN' ? (r.xac_nhan_done?.nguoi || '') : '',
    ghi_chu: ghiChuDoneMau(r),
  });
}

// Khối tổng: PO / mã / phần / SLĐH / SLNV đếm không trùng (như khối tổng finish) + SL FINISH (Σ nhập kho) · SL GIAO.
export const KHOI_DONE = [['HẠNG MỤC', null], ['SỐ PO', 'tong_po'], ['SỐ MÃ', 'tong_ma'], ['SỐ PHẦN', 'phan'], ['SLĐH', 'sldh'],
  ['SLNV', 'slnv'], ['SL FINISH', 'sl_finish'], ['SL GIAO', 'sl_giao']];
export function tongDone(items) {
  const dong = (items || []).map(dongDone);
  return { ...tongHop(items), sl_finish: dong.reduce((a, r) => a + r.nk, 0), sl_giao: dong.reduce((a, r) => a + r.g, 0) };
}

// Dòng "Tổng cộng" (bảng + Excel): cộng mọi cột số, % tính lại từ tổng.
export function dongTongCong(rows) {
  const t = {};
  COT_DONE.filter((c) => c.so).forEach((c) => { t[c.k] = rows.reduce((a, r) => a + so(r[c.k]), 0); });
  return ptGiao(t);
}

/**
 * @param {Array}  items     dòng Đã DONE đang xem (thứ tự giữ nguyên)
 * @param {object} o         { tieuDe, mucTieu (tongHop của tập mục tiêu), fileName, ngay }
 */
export async function exportDoneDeliveryExcel(items, { tieuDe, mucTieu = null, fileName = 'danh-sach-done-delivery', ngay = '' } = {}) {
  const ExcelJS = await taiExcelJs();
  const rows = (items || []).map(dongDone);
  const wb = new ExcelJS.Workbook();
  veSheet(wb, 'Danh sách DONE delivery', COT_DONE, rows, tieuDe, [
    ['MỤC TIÊU DONE DELIVERY', mucTieu ? { ...mucTieu, sl_finish: null, sl_giao: null } : null],
    ['KẾT QUẢ DONE DELIVERY', tongDone(items)],
  ], { khoi: KHOI_DONE, tyLeTong: ptGiao });
  await taiXuong(wb, `${fileName}${ngay ? `-${ngay}` : ''}.xlsx`);
}
