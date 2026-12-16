// ─────────────────────────────────────────────────────────────────────────────
// BÁO CÁO TIẾN ĐỘ GIAO (16/12/2026) — gom kỳ + tỉ lệ. Số từng đợt vải chấm ở BE `delivery/baoCaoTienDoGiao.js`:
//   ket_qua DUNG | TRE | QUA_HAN | KHONG_HAN, `ngay_tinh` = ngày phiếu giao cuối (đã giao xong) hoặc hạn giao (quá hạn chưa giao).
// Tỉ lệ đúng hạn = Đúng / (Đúng + Trễ + Quá hạn chưa giao) — đợt không có hạn giao không tính.
// ─────────────────────────────────────────────────────────────────────────────

export const KY = [
  { v: 'NGAY', label: 'Ngày' },
  { v: 'TUAN', label: 'Tuần' },
  { v: 'THANG', label: 'Tháng' },
];

export const KET_QUA = {
  DUNG: { ten: 'Đúng hạn', mau: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300' },
  TRE: { ten: 'Trễ', mau: 'bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300' },
  QUA_HAN: { ten: 'Quá hạn chưa giao', mau: 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300' },
  KHONG_HAN: { ten: 'Không có hạn', mau: 'bg-surface-muted text-ink-soft' },
};

const pad = (n) => String(n).padStart(2, '0');
const tuISO = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const raISO = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const dm = (s) => `${s.slice(8, 10)}/${s.slice(5, 7)}`;
export const ngayVN = (s) => (s ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : '');

// Khóa + nhãn kỳ của 1 ngày 'YYYY-MM-DD'. Tuần = thứ 2 → chủ nhật.
export function kyCua(ngay, ky) {
  if (ky === 'THANG') return { k: ngay.slice(0, 7), nhan: `Tháng ${ngay.slice(5, 7)}/${ngay.slice(0, 4)}` };
  if (ky === 'TUAN') {
    const d = tuISO(ngay);
    const lui = (d.getUTCDay() + 6) % 7;
    const t2 = new Date(d.getTime() - lui * 86400000);
    const cn = new Date(t2.getTime() + 6 * 86400000);
    const a = raISO(t2);
    return { k: a, nhan: `Tuần ${dm(a)} – ${dm(raISO(cn))}` };
  }
  return { k: ngay, nhan: ngayVN(ngay) };
}

export const tiLe = (g) => {
  const mau = g.DUNG + g.TRE + g.QUA_HAN;
  return mau ? (g.DUNG / mau) * 100 : null;
};

const rong = () => ({ DUNG: 0, TRE: 0, QUA_HAN: 0, KHONG_HAN: 0, tongTre: 0 });
const cong = (g, r) => {
  g[r.ket_qua] += 1;
  if (r.ket_qua === 'TRE') g.tongTre += Number(r.so_ngay_tre) || 0;
};

// ⇒ { tong, ky: [{ k, nhan, DUNG, TRE, QUA_HAN, KHONG_HAN, tongTre }] } (kỳ tăng dần).
export function gomKy(items, ky) {
  const tong = rong();
  const m = new Map();
  (items || []).forEach((r) => {
    cong(tong, r);
    const { k, nhan } = kyCua(r.ngay_tinh, ky);
    if (!m.has(k)) m.set(k, { k, nhan, ...rong() });
    cong(m.get(k), r);
  });
  return { tong, ky: [...m.values()].sort((a, b) => (a.k < b.k ? -1 : 1)) };
}

// Vì sao đợt quá hạn chưa tính là giao xong (đọc nhanh "kẹt ở đâu").
export function lyDoChuaXong(r) {
  if (r.ket_qua !== 'QUA_HAN') return '';
  const p = [];
  if (!r.so_lenh) p.push('Chưa release');
  else if (r.lenh_chua_xong) p.push(`${r.lenh_chua_xong} lệnh chưa chạy xong`);
  if (r.con_cho_giao > 0) p.push(`Còn ${r.con_cho_giao.toLocaleString('vi-VN')} pcs trong luồng chờ giao`);
  if (!r.so_phieu) p.push('Chưa có phiếu giao');
  else p.push('Đã giao một phần');
  return p.join(' · ');
}
