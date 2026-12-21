// ─────────────────────────────────────────────────────────────────────────────
// XUẤT EXCEL "BÁO CÁO DOANH THU" (16/12/2026) — đúng khuôn tờ ERP người dùng gửi: dòng 1 tên công ty · dòng 3 "Từ ngày … Đến ngày …"
//   · dòng 4 "BÁO CÁO DOANH THU" · tiêu đề 3 hàng (nhóm cột · tên cột · mã trường) · dữ liệu · dòng TỔNG. Bộ cột ở `baoCaoDoanhThu.js`.
// Lazy import exceljs để không phình bundle chính.
// ─────────────────────────────────────────────────────────────────────────────

import { COT_DT, COT_VANG, hangNhom, tongDoanhThu } from './baoCaoDoanhThu';
import { taiExcelJs } from '../../../utils/excelJs';

const THANG = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// 'YYYY-MM-DD' ⇒ "01 Dec 2026 00:00:00" như tờ mẫu.
const ngayMau = (iso) => {
  const [y, m, d] = String(iso || '').split('-').map(Number);
  return y && m && d ? `${String(d).padStart(2, '0')} ${THANG[m - 1]} ${y} 00:00:00` : '';
};

/**
 * @param {Array} rows   dòng đang hiện (sau ô tìm)
 * @param {{cheDo: string, tuNgay?: string, denNgay?: string}} opts
 */
export default async function exportBaoCaoDoanhThu(rows, { cheDo, tuNgay = '', denNgay = '' } = {}) {
  const ExcelJS = await taiExcelJs();
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('BaoCaoDoanhThu', { views: [{ state: 'frozen', ySplit: 8 }] });
  ws.columns = COT_DT.map((c) => ({ width: c.w }));
  const n = COT_DT.length;

  ws.getCell(1, 1).value = 'CÔNG TY TNHH THUẬN HƯNG LONG AN';
  ws.getCell(1, 1).font = { bold: true, size: 12 };
  const khoang = tuNgay || denNgay
    ? `Từ ngày  ${ngayMau(tuNgay) || '…'} Đến ngày ${ngayMau(denNgay) || '…'}`
    : 'Tất cả ngày tích';
  ws.mergeCells(3, 1, 3, n);
  ws.getCell(3, 1).value = `${khoang}   (${cheDo === 'DA_GIAO' ? 'ĐÃ GIAO — theo ngày giao' : 'CHƯA GIAO — tem đã tích, theo ngày tích'})`;
  ws.getCell(3, 1).alignment = { horizontal: 'center' };
  ws.getCell(4, 1).value = 'BÁO CÁO DOANH THU';
  ws.getCell(4, 1).font = { bold: true, size: 12 };

  const thin = { style: 'thin', color: { argb: 'FF000000' } };
  const border = { top: thin, left: thin, bottom: thin, right: thin };
  const VANG = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFF00' } };
  const R1 = 6; const R2 = 7; const R3 = 8;

  // Hàng 6–7: nhóm cột + tên cột (cột không nhóm gộp dọc 2 hàng). Hàng 8: mã trường.
  let col = 1;
  hangNhom().forEach((h) => {
    if (h.nhom) {
      if (h.span > 1) ws.mergeCells(R1, col, R1, col + h.span - 1);
      ws.getCell(R1, col).value = h.ten;
    } else {
      ws.mergeCells(R1, col, R2, col);
      ws.getCell(R1, col).value = h.ten;
    }
    col += h.span;
  });
  COT_DT.forEach((c, i) => {
    if (c.nhom) ws.getCell(R2, i + 1).value = c.ten;
    ws.getCell(R3, i + 1).value = c.ma;
  });
  [R1, R2, R3].forEach((r) => {
    for (let i = 1; i <= n; i += 1) {
      const cell = ws.getCell(r, i);
      cell.border = border;
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      cell.font = { bold: r === R3 };
      const c = COT_DT[i - 1];
      if (COT_VANG.has(c.k) || (c.nhom === 'Đối chiếu xuất HĐ' && r === R1)) cell.fill = VANG;
    }
  });
  ws.getRow(R1).height = 18;
  ws.getRow(R2).height = 30;

  (rows || []).forEach((r) => {
    const row = ws.addRow(COT_DT.map((c) => {
      const v = c.val(r, cheDo);
      return v == null || v === '' ? null : v;
    }));
    row.eachCell({ includeEmpty: true }, (cell, ci) => {
      const c = COT_DT[ci - 1];
      if (!c) return;
      cell.border = border;
      if (c.so) { cell.numFmt = '#,##0'; cell.alignment = { horizontal: 'right' }; }
    });
  });

  const tong = tongDoanhThu(rows, cheDo);
  const rowTong = ws.addRow(COT_DT.map((c, i) => (i === 0 ? 'Tổng' : (c.so ? tong[c.k] : null))));
  rowTong.eachCell({ includeEmpty: true }, (cell, ci) => {
    const c = COT_DT[ci - 1];
    if (!c) return;
    cell.border = border;
    cell.font = { bold: true };
    if (c.so) { cell.numFmt = '#,##0;-#,##0;"-"'; cell.alignment = { horizontal: 'right' }; }
  });

  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const duoi = [tuNgay, denNgay].filter(Boolean).map((x) => x.replace(/-/g, '')).join('-');
  a.download = `bao-cao-doanh-thu-${cheDo === 'DA_GIAO' ? 'da-giao' : 'chua-giao'}${duoi ? `-${duoi}` : ''}.xlsx`;
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}
