// Xuất Excel "BẢNG CHECKLIST RELEASE" — bám ĐÚNG mẫu giấy xưởng (06/10/2026): tiêu đề (ngày tô đỏ) + 2 dòng
// tiêu đề nhóm/cột nền xanh lá + bảng. Bộ cột dùng chung với bảng trên màn hình: `cotChecklistRelease.js`.
// Lazy import exceljs để không phình bundle chính.
//
// ⚠ SỐ DÒNG ĐẾM THEO ĐỢT SẢN XUẤT: lệnh gom set cũ ra nhiều dòng (1 dòng/phần in) nhưng các ô MỨC LỆNH
//   (`mucLenh` trong bộ cột) được **mergeCells** dọc trên các dòng của cùng 1 đợt ⇒ mở Excel ra giống hệt
//   bảng trên màn hình. Dùng chung `gopTheoLenh` với modal.
import { gopTheoLenh, demLenh } from './gopDongRelease';
import { COT_CHECKLIST, dongTieuDe, tieuDeChecklist, tongDoanhThuRelease, slReleaseDong } from './cotChecklistRelease';
import { taiExcelJs } from '../../../utils/excelJs';

const XANH = 'FFE2EFDA';   // nền tiêu đề như mẫu
const DO = 'FFFF0000';

export default async function exportReleaseListExcel(items, meta, { chip = '', fileName = 'checklist-release' } = {}) {
  const ExcelJS = await taiExcelJs();
  const wb = new ExcelJS.Workbook();
  // Cấu hình in lưu sẵn trong file (03/11/2026, người dùng: mỗi lần xuất phải chỉnh tay): A4 ngang · vừa mọi cột trên
  // 1 trang, cao tự chia trang (fitToHeight 0) · lề trên/dưới 0 như xưởng đang đặt, trái/phải 0,5 cm (đơn vị inch).
  // In 1 mặt / 2 mặt là cài đặt của MÁY IN trên từng máy tính — file Excel không ghi được.
  const ws = wb.addWorksheet('Checklist release', {
    pageSetup: {
      paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0,
      margins: { left: 0, right: 0, top: 0, bottom: 0, header: 0, footer: 0 },
    },
  });
  const cols = COT_CHECKLIST;
  const N = cols.length;
  ws.columns = cols.map((c) => ({ width: c.width }));

  const thin = { style: 'thin', color: { argb: 'FF000000' } };
  const border = { top: thin, left: thin, bottom: thin, right: thin };

  // Dòng 1 — tiêu đề, phần NGÀY tô đỏ (rich text) như mẫu.
  ws.mergeCells(1, 1, 1, N);
  const tieuDe = tieuDeChecklist(chip, meta?.ngay, meta?.mode);
  const t = ws.getCell(1, 1);
  t.value = { richText: [
    { text: tieuDe.truoc, font: { bold: true, size: 18, name: 'Times New Roman' } },
    { text: tieuDe.ngay, font: { bold: true, size: 18, name: 'Times New Roman', color: { argb: DO } } },
  ] };
  t.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(1).height = 30;

  // Dòng 2 — SỐ TỔNG của tập đang xuất (21/12/2026, người dùng: "thêm hàng này trên đầu"): giống dải số tổng trên modal
  //   (Tổng đơn · Tổng mã · Tổng phần · SL release · Tổng doanh thu · đợt SX · dòng phần in). `meta` = `metaXem` của modal (đã tính
  //   lại theo bộ lọc); doanh thu + đợt SX tính lại trên đúng `items`.
  const soVn = (v, le = false) => (Number(v) || 0).toLocaleString('vi-VN', le ? { maximumFractionDigits: 2 } : { maximumFractionDigits: 0 });
  const dt = tongDoanhThuRelease(items);
  const slRel = meta?.sl_release != null ? meta.sl_release : items.reduce((a, r) => a + slReleaseDong(r), 0);
  const tongCap = [
    ['Tổng đơn', soVn(meta?.tong_don)], ['Tổng mã', soVn(meta?.tong_ma)], ['Tổng phần', soVn(meta?.tong_phan)],
    ['SL release', soVn(slRel)], ['Tổng doanh thu', `${soVn(dt.tong_doanh_thu, true)}${dt.so_thieu_gia ? ` (${dt.so_thieu_gia} phần chưa có giá)` : ''}`],
  ];
  ws.mergeCells(2, 1, 2, N);
  const o2 = ws.getCell(2, 1);
  o2.value = { richText: [
    ...tongCap.flatMap(([ten, v], i) => [
      { text: `${i ? '     ' : ''}${ten} `, font: { name: 'Times New Roman', size: 12 } },
      { text: v, font: { name: 'Times New Roman', size: 12, bold: true } },
    ]),
    { text: `     ${soVn(demLenh(items))} đợt SX · ${soVn(items.length)} dòng phần in`, font: { name: 'Times New Roman', size: 12 } },
  ] };
  o2.alignment = { horizontal: 'left', vertical: 'middle' };
  ws.getRow(2).height = 22;

  // Dòng 3–4 — tiêu đề nhóm + tiêu đề cột.
  const { tren } = dongTieuDe(cols);
  const R1 = 3;
  const R2 = 4;
  const kieuTieuDe = (cell) => {
    cell.font = { bold: true, name: 'Times New Roman', size: 11 };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: XANH } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = border;
  };
  for (const h of tren) {
    const c1 = h.tuCot + 1;
    if (h.rowSpan === 2) {
      ws.getCell(R1, c1).value = h.nhan;
      ws.mergeCells(R1, c1, R2, c1);
    } else {
      ws.getCell(R1, c1).value = h.nhan;
      if (h.colSpan > 1) ws.mergeCells(R1, c1, R1, c1 + h.colSpan - 1);
      for (let k = 0; k < h.colSpan; k += 1) ws.getCell(R2, c1 + k).value = cols[h.tuCot + k].header;
    }
  }
  for (let c = 1; c <= N; c += 1) { kieuTieuDe(ws.getCell(R1, c)); kieuTieuDe(ws.getCell(R2, c)); }
  ws.getRow(R1).height = 22;
  ws.getRow(R2).height = 30;
  ws.autoFilter = { from: { row: R2, column: 1 }, to: { row: R2, column: N } };
  ws.views = [{ state: 'frozen', ySplit: R2 }];

  // Dữ liệu
  const ds = gopTheoLenh(items);
  const dongDau = [];
  for (const r of ds) {
    // Ô mức LỆNH chỉ ghi ở DÒNG ĐẦU của đợt SX; dòng sau để trống rồi merge lên.
    const row = ws.addRow(cols.map((c) => (c.mucLenh && !r._dau ? '' : c.value(r))));
    row.eachCell({ includeEmpty: true }, (cell, ci) => {
      const c = cols[ci - 1];
      cell.border = border;
      cell.font = { name: 'Times New Roman', size: 11, bold: ['tt', 'chuyen', 'khach', 'po', 'ten_hang', 'mau_vai', 'kich_vai', 'kich_phim', 'tinh_chat_in', 'sldh', 'slnv', 'sl_release', 'gio_bd', 'gio_kt'].includes(c?.key) };
      cell.alignment = { vertical: 'middle', horizontal: c?.num || ['gio_bd', 'gio_kt', 'han_ht', 'han_giao', 'kt_khuon', 'kt_muc', 'kt_test', 'tinh_chat_in'].includes(c?.key) ? 'center' : 'left', wrapText: true };
      // Doanh thu có thể lẻ (đơn giá 6062,5) — số nguyên thì không kéo đuôi thập phân.
      if (c?.num && typeof cell.value === 'number') cell.numFmt = c.gia && !Number.isInteger(cell.value) ? '#,##0.##' : '#,##0';
    });
    if (r._dau) dongDau.push({ r, rowNumber: row.number });
  }

  // Merge dọc các cột mức LỆNH cho đợt SX có >1 phần in (`_span` tính trên tập ĐANG XUẤT).
  const cotGop = cols.map((c, i) => (c.mucLenh ? i + 1 : null)).filter(Boolean);
  for (const { r, rowNumber } of dongDau) {
    if (r._span <= 1) continue;
    for (const col of cotGop) ws.mergeCells(rowNumber, col, rowNumber + r._span - 1, col);
  }

  // DÒNG TỔNG: Σ SL Release · Tổng doanh thu (Σ đơn giá × SL release từng dòng = Σ cột Doanh thu, 13/10/2026) —
  // tính trên đúng tập đang xuất, cùng hàm với dải số tổng trên màn hình.
  const iSl = cols.findIndex((c) => c.key === 'sl_release') + 1;
  const iDt = cols.findIndex((c) => c.key === 'doanh_thu') + 1;
  if (ds.length && iSl > 0 && iDt > 0) {
    const tong = tongDoanhThuRelease(ds);
    const slRelease = ds.reduce((a, r) => a + slReleaseDong(r), 0);
    const ghiChu = tong.so_thieu_gia ? `${tong.so_thieu_gia} phần chưa có giá` : '';
    const row = ws.addRow(cols.map(() => ''));
    row.getCell(1).value = `TỔNG CỘNG${ghiChu ? ` (${ghiChu})` : ''}`;
    if (iSl > 2) ws.mergeCells(row.number, 1, row.number, iSl - 1);
    row.getCell(iSl).value = slRelease;
    row.getCell(iDt).value = tong.tong_doanh_thu;
    row.eachCell({ includeEmpty: true }, (cell, ci) => {
      cell.border = border;
      cell.font = { name: 'Times New Roman', size: 11, bold: true };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: XANH } };
      cell.alignment = { vertical: 'middle', horizontal: ci === 1 ? 'right' : 'center' };
      if (typeof cell.value === 'number') cell.numFmt = Number.isInteger(cell.value) ? '#,##0' : '#,##0.##';
    });
  }

  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = `${fileName}-${(meta?.ngay || '').replace(/-/g, '')}.xlsx`;
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}
