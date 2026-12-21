// ─────────────────────────────────────────────────────────────────────────────
// XUẤT EXCEL "BÁO CÁO TIẾN ĐỘ GIAO" (16/12/2026) — sheet 1 tổng hợp theo kỳ đang chọn, sheet 2 chi tiết từng đợt vải.
// Lazy import exceljs để không phình bundle chính.
// ─────────────────────────────────────────────────────────────────────────────

import { KET_QUA, KY, gomKy, lyDoChuaXong, ngayVN, tiLe } from './tienDoGiao';
import { taiExcelJs } from '../../../utils/excelJs';

export const COT_CHI_TIET = [
  { k: 'ket_qua', ten: 'Kết quả', w: 18, val: (r) => KET_QUA[r.ket_qua]?.ten || r.ket_qua },
  { k: 'ngay_tinh', ten: 'Ngày tính', w: 12, val: (r) => ngayVN(r.ngay_tinh) },
  { k: 'han_giao', ten: 'Hạn giao', w: 12, val: (r) => ngayVN(r.han_giao) },
  { k: 'ngay_giao_cuoi', ten: 'Phiếu giao cuối', w: 14, val: (r) => ngayVN(r.ngay_giao_cuoi) },
  { k: 'so_ngay_tre', ten: 'Số ngày trễ', w: 10, so: true, val: (r) => (r.so_ngay_tre ? r.so_ngay_tre : null) },
  { k: 'ten_khach_hang', ten: 'Khách hàng', w: 22, val: (r) => r.ten_khach_hang },
  { k: 'ma_don_hang', ten: 'Đơn hàng', w: 16, val: (r) => r.ma_don_hang },
  { k: 'so_po', ten: 'PO', w: 14, val: (r) => r.so_po },
  { k: 'ma_hang', ten: 'Mã hàng', w: 18, val: (r) => r.ma_hang },
  { k: 'ma_phan', ten: 'Code phần', w: 24, val: (r) => r.ma_phan },
  { k: 'mau_vai', ten: 'Màu vải', w: 16, val: (r) => r.mau_vai },
  { k: 'kich_vai', ten: 'Kích vải', w: 10, val: (r) => r.kich_vai },
  { k: 'sl_vai', ten: 'SL vải', w: 9, so: true, val: (r) => (r.sl_vai == null ? null : Number(r.sl_vai)) },
  { k: 'sl_giao', ten: 'SL đã giao', w: 10, so: true, val: (r) => r.sl_giao },
  { k: 'so_phieu', ten: 'Số phiếu', w: 8, so: true, val: (r) => r.so_phieu },
  { k: 'ma_phieu', ten: 'Mã phiếu giao', w: 24, val: (r) => r.ma_phieu },
  { k: 'ghi_chu', ten: 'Ghi chú', w: 40, val: (r) => lyDoChuaXong(r) },
];

const thin = { style: 'thin', color: { argb: 'FF000000' } };
const border = { top: thin, left: thin, bottom: thin, right: thin };

function bang(ws, hdr, rows) {
  const h = ws.addRow(hdr);
  h.eachCell((c) => {
    c.font = { bold: true }; c.border = border;
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE8EEF8' } };
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  });
  rows.forEach((r) => ws.addRow(r).eachCell({ includeEmpty: true }, (c) => { c.border = border; }));
}

export default async function exportTienDoGiao(items, { ky, tuNgay, denNgay }) {
  const ExcelJS = await taiExcelJs();
  const wb = new ExcelJS.Workbook();
  const tenKy = KY.find((x) => x.v === ky)?.label || '';

  const ws = wb.addWorksheet('TongHop');
  ws.columns = [{ width: 24 }, { width: 12 }, { width: 12 }, { width: 10 }, { width: 14 }, { width: 14 }, { width: 14 }];
  ws.addRow(['BÁO CÁO TIẾN ĐỘ GIAO HÀNG']).font = { bold: true, size: 13 };
  ws.addRow([`Từ ${ngayVN(tuNgay)} đến ${ngayVN(denNgay)} · theo ${tenKy.toLowerCase()}`]);
  ws.addRow(['Đúng/Trễ theo ngày in phiếu giao cuối · Quá hạn chưa giao theo hạn giao · Tỉ lệ = Đúng / (Đúng + Trễ + Quá hạn)']);
  ws.addRow([]);
  const { tong, ky: ds } = gomKy(items, ky);
  const dong = (g, nhan) => {
    const tl = tiLe(g);
    return [nhan, g.DUNG + g.TRE, g.DUNG, g.TRE, g.QUA_HAN, tl == null ? null : Math.round(tl * 10) / 10,
      g.TRE ? Math.round((g.tongTre / g.TRE) * 10) / 10 : null];
  };
  bang(ws, [tenKy, 'Giao xong', 'Đúng hạn', 'Trễ', 'Quá hạn chưa giao', 'Tỉ lệ đúng hạn (%)', 'Trễ TB (ngày)'],
    [...ds.map((g) => dong(g, g.nhan)), dong(tong, 'TỔNG')]);
  ws.lastRow.font = { bold: true };

  const ws2 = wb.addWorksheet('ChiTiet', { views: [{ state: 'frozen', ySplit: 1 }] });
  ws2.columns = COT_CHI_TIET.map((c) => ({ width: c.w }));
  bang(ws2, COT_CHI_TIET.map((c) => c.ten), (items || []).map((r) => COT_CHI_TIET.map((c) => {
    const v = c.val(r);
    return v == null || v === '' ? null : v;
  })));

  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `bao-cao-tien-do-giao-${tuNgay.replace(/-/g, '')}-${denNgay.replace(/-/g, '')}.xlsx`;
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}
