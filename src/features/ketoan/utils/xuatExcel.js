import { taiExcelJs } from '../../../utils/excelJs';

// Xuất 1 bảng ra Excel: `cot` = [{ ten, rong, so?, lay(r) }] · `tong` = { [chỉ số cột]: số } (dòng Tổng cuối bảng, tùy chọn).
export default async function xuatExcel({ tenFile, tieuDe, cot, dong, tong }) {
  const ExcelJS = await taiExcelJs();
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Sheet1', { views: [{ state: 'frozen', ySplit: 2 }], pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '2:2' } });
  const vien = { style: 'thin', color: { argb: 'FFBFBFBF' } };
  const o = { top: vien, left: vien, bottom: vien, right: vien };
  ws.mergeCells(1, 1, 1, cot.length);
  ws.getCell(1, 1).value = tieuDe;
  ws.getCell(1, 1).font = { bold: true, size: 14 };
  ws.getRow(1).height = 24;
  cot.forEach((c, i) => {
    ws.getColumn(i + 1).width = c.rong;
    const h = ws.getCell(2, i + 1);
    Object.assign(h, { value: c.ten, font: { bold: true }, border: o, alignment: { horizontal: 'center', vertical: 'middle', wrapText: true }, fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDCE6F7' } } });
  });
  const ghi = (r, gia, dam) => gia.forEach((v, i) => {
    const x = ws.getCell(r, i + 1);
    x.value = v == null ? '' : v;
    x.border = o;
    x.alignment = { vertical: 'middle', wrapText: !cot[i].so };
    if (cot[i].so) x.numFmt = '#,##0';
    if (dam) x.font = { bold: true };
  });
  dong.forEach((r, n) => ghi(n + 3, cot.map((c) => c.lay(r))));
  if (tong) ghi(dong.length + 3, cot.map((c, i) => (i === 0 ? 'Tổng' : tong[i])), true);
  ws.autoFilter = { from: { row: 2, column: 1 }, to: { row: Math.max(2, dong.length + 2), column: cot.length } };
  const url = URL.createObjectURL(new Blob([await wb.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${tenFile}.xlsx`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
