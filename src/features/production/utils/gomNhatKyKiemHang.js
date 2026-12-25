// ─────────────────────────────────────────────────────────────────────────────
// BÁO CÁO KIỂM HÀNG (nhật ký kiểm hàng theo tem, 01/12/2026) — gom SỐ TỔNG theo chiều xem.
// Dòng chi tiết = 1 tem (BE `utils/baoCaoNhatKyKiemHang.js`); trang tự gom từ dòng chi tiết (theo bộ chọn chuyền) ⇒ Σ các
// dòng của mọi bảng = dòng Tổng. %Sửa / %Hủy = Tổng sửa / Hủy ÷ Đã kiểm (như tờ ERP SX_NhatKyKiemHang).
// ─────────────────────────────────────────────────────────────────────────────
import { NHOM_DAY_CHUYEN, soTuNhien } from './gomBaoCao';

// Cột số — khóa khớp BE. `nhom`: 'K' (Số lượng hàng kiểm) | 'P' (Số lượng hàng phân loại lỗi).
export const COT_SO = [
  { k: 'ton_dau', l: 'Tồn đầu chưa kiểm', nhom: 'K' },
  { k: 'nhan', l: 'KCS nhận', nhom: 'K' },
  { k: 'da_kiem', l: 'Đã kiểm', nhom: 'K' },
  { k: 'dat', l: 'Kiểm đạt', nhom: 'K' },
  { k: 'khong_dat', l: 'Không đạt', nhom: 'K' },
  { k: 'du', l: 'SL dư', nhom: 'K' },
  { k: 'thieu', l: 'SL thiếu', nhom: 'K' },
  { k: 'mau', l: 'Mẫu', nhom: 'K' },
  { k: 'vai_hu', l: 'Vải hư', nhom: 'K' },
  { k: 'ton_cuoi', l: 'Tồn cuối chưa kiểm', nhom: 'K' },
  { k: 'pl_ton_dau', l: 'Tồn đầu', nhom: 'P' },
  { k: 'pl_nhan', l: 'Nhận', nhom: 'P' },
  { k: 'pl_sua', l: 'Tổng sửa', nhom: 'P' },
  { k: 'pl_huy', l: 'Hủy', nhom: 'P' },
  { k: 'pl_ton_cuoi', l: 'Tồn cuối', nhom: 'P' },
];
const KHOA_CONG = [...COT_SO.map((c) => c.k), 'he_thong', 'he_thong_hu', 'ht_pl'];

const tyLe = (tu, mau) => (mau > 0 ? tu / mau : null);
const chot = (x) => ({ ...x, ty_le_sua: tyLe(x.pl_sua, x.da_kiem), ty_le_huy: tyLe(x.pl_huy, x.da_kiem) });
const rong = () => Object.fromEntries(KHOA_CONG.map((k) => [k, 0]));
const cong = (a, r) => { KHOA_CONG.forEach((k) => { a[k] += Number(r[k]) || 0; }); };

export function tongNhatKy(rows) {
  const t = rong();
  (rows || []).forEach((r) => cong(t, r));
  return chot({ ...t, so_tem: (rows || []).length });
}

const THU_TU_CA = ['HC', 'C1', 'C2', 'C3', 'D1', 'D2'];
const viTriNhom = (k) => { const i = NHOM_DAY_CHUYEN.findIndex((n) => n.key === k); return i < 0 ? 99 : i; };
const viTriCa = (k) => { const i = THU_TU_CA.indexOf(k); return i < 0 ? 99 : i; };

// Chiều xem số tổng: khóa + nhãn của 1 dòng + thứ tự. `tienTo` = tiền tố khóa lọc nhật ký khi bấm 1 dòng.
export const CHIEU_NK = [
  { v: 'KHU', label: 'Khu chuyền', khoa: (r) => r.nhom || 'KHAC', ten: (r) => r.ten_nhom || r.nhom || 'Khác',
    xep: (a, b) => viTriNhom(a.key) - viTriNhom(b.key) },
  { v: 'CH', label: 'Chuyền', khoa: (r) => r.ma_chuyen || '—', ten: (r) => r.ma_chuyen || '— (không rõ chuyền)',
    xep: (a, b) => viTriNhom(a.nhom) - viTriNhom(b.nhom) || soTuNhien(a.key, b.key) },
  { v: 'KH', label: 'Khách hàng', khoa: (r) => r.khach || '(Chưa rõ khách)', ten: (r) => r.khach || '(Chưa rõ khách)' },
  { v: 'CA', label: 'Ca', khoa: (r) => r.ca || '—', ten: (r) => r.ca || '(Không rõ ca)',
    xep: (a, b) => viTriCa(a.key) - viTriCa(b.key) },
  { v: 'TO', label: 'Tổ', khoa: (r) => r.to || '—', ten: (r) => r.to || '(Không rõ tổ)' },
  { v: 'TH', label: 'Thợ in', khoa: (r) => r.tho || 'Chưa phân công', ten: (r) => r.tho || 'Chưa phân công' },
];

// Gom dòng chi tiết theo 1 chiều ⇒ [{ key, ten, nhom, …số, so_tem, ty_le_* }].
export function gomNhatKy(rows, chieu) {
  const m = new Map();
  (rows || []).forEach((r) => {
    const k = chieu.khoa(r);
    if (!m.has(k)) m.set(k, { ...rong(), key: k, ten: chieu.ten(r), nhom: r.nhom, so_tem: 0 });
    const x = m.get(k);
    cong(x, r);
    x.so_tem += 1;
  });
  return [...m.values()].map(chot).sort((a, b) => (chieu.xep ? chieu.xep(a, b) : 0) || soTuNhien(a.ten, b.ten));
}

// Lọc "Hiện" của bảng nhật ký.
export const LOC_HIEN = [
  { v: 'TAT_CA', label: 'Mọi tem', khop: () => true },
  { v: 'PHAT_SINH', label: 'Có phát sinh trong kỳ',
    khop: (r) => !!(r.nhan || r.da_kiem || r.pl_sua || r.pl_huy || r.he_thong || r.ht_pl) },
  { v: 'TON_KIEM', label: 'Còn tồn chưa kiểm', khop: (r) => (Number(r.ton_cuoi) || 0) !== 0 },
  { v: 'TON_PL', label: 'Còn tồn phân loại', khop: (r) => (Number(r.pl_ton_cuoi) || 0) !== 0 },
  // Tem từng bị OQC trả về (03/12/2026 — BE `so_lan_tra_ve`, cờ thật + ghi nhận).
  { v: 'TRA_VE', label: 'Có OQC trả về', khop: (r) => (Number(r.so_lan_tra_ve) || 0) > 0 },
];
