// Xuất Excel BÁO CÁO TỔNG FINISH (mig 140) — 4 sheet đúng 4 khối trên trang:
//   "Theo tổ" · "Theo khách hàng" (theo tổ đang chọn) · "Tồn ở các trạm" (theo chiều đang xem) · "Chi tiết chưa finish" (đúng
//   danh sách đang lọc, gồm 3 cột điều phối). Ghi SỐ THẬT + numFmt. `exceljs` LAZY import. Khuôn trình bày = exportBaoCaoSuaHang.
import { TRAM, ngayDMY } from './baoCaoTongFinish';

const XANH = 'FF0058BE';
const vien = { style: 'thin', color: { argb: 'FFD0D5DD' } };
const VIEN = { top: vien, left: vien, bottom: vien, right: vien };
const SO = '#,##0';
const PT = '0.0"%"';

function oDau(cell, value) {
  cell.value = value;
  cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: XANH } };
  cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  cell.border = VIEN;
}

function dauTrang(ws, soCot, tieuDe, phuDe) {
  ws.mergeCells(ws.rowCount + 1, 1, ws.rowCount + 1, soCot);
  const t = ws.getCell(ws.rowCount, 1);
  t.value = tieuDe;
  t.font = { bold: true, size: 14, color: { argb: XANH } };
  t.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(ws.rowCount).height = 24;
  ws.mergeCells(ws.rowCount + 1, 1, ws.rowCount + 1, soCot);
  const s = ws.getCell(ws.rowCount, 1);
  s.value = phuDe;
  s.font = { italic: true, size: 10, color: { argb: 'FF6B7280' } };
  s.alignment = { horizontal: 'center' };
  ws.addRow([]);
}

// Tiêu đề 2 tầng: `trai` = nhãn cột trái (gộp 2 hàng) · `nhom` = [{ ten, con: [nhãn] }].
function dau2Tang(ws, trai, nhom) {
  const r1 = ws.rowCount + 1;
  const r2 = r1 + 1;
  let c = 1;
  trai.forEach((l) => { ws.mergeCells(r1, c, r2, c); oDau(ws.getCell(r1, c), l); c += 1; });
  nhom.forEach((g) => {
    if (g.con.length > 1) ws.mergeCells(r1, c, r1, c + g.con.length - 1);
    oDau(ws.getCell(r1, c), g.ten);
    g.con.forEach((l, i) => oDau(ws.getCell(r2, c + i), l));
    c += g.con.length;
  });
  ws.getRow(r1).height = 22;
  ws.getRow(r2).height = 30;
}

function dongSo(ws, vals, { dam = false, fmts = [] } = {}) {
  const r = ws.addRow(vals);
  r.eachCell({ includeEmpty: true }, (cell, j) => {
    cell.border = VIEN;
    const laSo = typeof vals[j - 1] === 'number';
    cell.alignment = { vertical: 'middle', horizontal: laSo ? 'right' : 'left', wrapText: !laSo };
    if (laSo) cell.numFmt = fmts[j - 1] || SO;
    if (dam) {
      cell.font = { bold: true };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
    }
  });
}

const NHOM_FINISH = [
  { ten: 'TỔNG', con: ['Số PO', 'Số mã hàng', 'Số phần', 'SL'] },
  { ten: 'ĐÃ FINISH', con: ['Số PO', 'Số mã hàng', 'Số phần', 'SL'] },
  { ten: 'CHƯA FINISH', con: ['Số PO', 'Số mã hàng', 'Số phần', 'SL'] },
  { ten: '% FINISH', con: ['% PO', '% mã hàng', '% số phần', '% SL'] },
  { ten: 'QUÁ HẠN', con: ['PO', 'Mã hàng', 'Phần', 'SL'] },
  { ten: 'ĐẾN HẠN HÔM NAY', con: ['PO', 'Mã hàng', 'Phần', 'SL'] },
];
const giaTriFinish = (x) => [
  x.tong.po, x.tong.ma, x.tong.phan, x.tong.sl, x.da.po, x.da.ma, x.da.phan, x.da.sl,
  x.chua.po, x.chua.ma, x.chua.phan, x.chua.sl,
  x.pct.po ?? '', x.pct.ma ?? '', x.pct.phan ?? '', x.pct.sl ?? '',
  x.qua_han.po, x.qua_han.ma, x.qua_han.phan, x.qua_han.sl, x.den_han.po, x.den_han.ma, x.den_han.phan, x.den_han.sl,
];
const FMT_FINISH = (soTrai) => [...Array(soTrai).fill(null), ...Array(12).fill(SO), ...Array(4).fill(PT), ...Array(8).fill(SO)];

function sheetFinish(wb, ten, tieuDe, phuDe, nhanTrai, bang) {
  const ws = wb.addWorksheet(ten, { views: [{ state: 'frozen', xSplit: 1, ySplit: 5 }] });
  dauTrang(ws, 25, tieuDe, phuDe);
  dau2Tang(ws, [nhanTrai], NHOM_FINISH);
  bang.rows.forEach((x) => dongSo(ws, [x.ten, ...giaTriFinish(x)], { fmts: FMT_FINISH(1) }));
  dongSo(ws, ['Tổng', ...giaTriFinish(bang.tong)], { dam: true, fmts: FMT_FINISH(1) });
  ws.getColumn(1).width = 22;
  for (let i = 2; i <= 25; i += 1) ws.getColumn(i).width = 9;
}

function sheetTram(wb, phuDe, nhanTrai, bang) {
  const ws = wb.addWorksheet('Tồn ở các trạm', { views: [{ state: 'frozen', xSplit: 1, ySplit: 5 }] });
  dauTrang(ws, 1 + TRAM.length * 2, `PHẦN TỒN CHƯA FINISH Ở CÁC TRẠM — THEO ${nhanTrai.toUpperCase()}`, phuDe);
  dau2Tang(ws, [nhanTrai], TRAM.map((t) => ({ ten: t.ten, con: ['Số phần', t.nhanSl] })));
  const vals = (x) => TRAM.flatMap((t) => [x[t.k].phan, x[t.k].sl]);
  bang.rows.forEach((x) => dongSo(ws, [x.ten, ...vals(x)]));
  dongSo(ws, ['Tổng', ...vals(bang.tong)], { dam: true });
  ws.getColumn(1).width = 22;
  for (let i = 2; i <= 1 + TRAM.length * 2; i += 1) ws.getColumn(i).width = 10;
}

export const COT_CHI_TIET = [
  { h: 'KHÁCH HÀNG', w: 14, v: (r) => r.ten_khach_hang || '' },
  { h: 'PO', w: 14, v: (r) => r.ma_don_hang || '' },
  { h: 'Mã hàng', w: 18, v: (r) => r.ma_hang || '' },
  { h: 'Code phần', w: 24, v: (r) => r.ma_phan || '' },
  { h: 'Màu vải', w: 14, v: (r) => r.mau_vai || '' },
  { h: 'Kích vải', w: 10, v: (r) => r.kich_vai || '' },
  { h: 'Kích film', w: 10, v: (r) => r.kich_phim || '' },
  { h: 'Màu mực', w: 12, v: (r) => r.mau_in || '' },
  { h: 'Tổ', w: 6, v: (r) => r.to_ten || r.to || '' },
  { h: 'Khu', w: 12, v: (r) => r.khu || '' },
  { h: 'Hạn Finish', w: 11, v: (r) => ngayDMY(r.han_finish) },
  { h: 'Ngày cuối kiểm xong', w: 11, v: (r) => ngayDMY(r.ngay_kiem_cuoi) },
  { h: 'Hạn hoàn tất', w: 11, v: (r) => ngayDMY(r.han_hoan_tat) },
  { h: 'Chưa Ready', w: 9, so: true, v: (r) => r.sl_ready },
  { h: 'Chưa Release 1', w: 9, so: true, v: (r) => r.sl_r1 },
  { h: 'Chưa Test Run', w: 9, so: true, v: (r) => r.sl_test },
  { h: 'Chưa Release 2', w: 9, so: true, v: (r) => r.sl_r2 },
  { h: 'SLĐH', w: 9, so: true, v: (r) => r.sldh },
  { h: 'SL nhận vải', w: 9, so: true, v: (r) => r.slnv },
  { h: 'SL tồn in', w: 9, so: true, v: (r) => r.ton_in },
  { h: 'SL tồn kiểm', w: 9, so: true, v: (r) => r.sl_cho_kho + r.sl_cho_kiem },
  { h: 'SL tồn sửa', w: 9, so: true, v: (r) => r.sl_sua },
  { h: 'SL tồn OQC', w: 9, so: true, v: (r) => r.sl_oqc },
  { h: 'SL chờ vào kho', w: 9, so: true, v: (r) => r.sl_vao_kho },
  { h: 'SL thiếu SLĐH', w: 9, so: true, v: (r) => r.sl_thieu_sldh },
  { h: 'Duyệt thiếu SL ĐH', w: 11, v: (r) => (r.cho_duyet_thieu ? 'Chờ duyệt' : '') },
  { h: 'Điều kiện còn thiếu', w: 30, v: (r) => r.ghi_chu_thieu || '' },
  { h: 'Nguyên nhân / điểm vướng', w: 30, v: (r) => r.dieu_phoi?.nguyen_nhan || '' },
  { h: 'Owner', w: 14, v: (r) => r.dieu_phoi?.owner || '' },
  { h: 'Hạn xử lý', w: 11, v: (r) => ngayDMY(r.dieu_phoi?.han_xu_ly) },
];

function sheetChiTiet(wb, phuDe, rows) {
  const ws = wb.addWorksheet('Chi tiết chưa finish', { views: [{ state: 'frozen', xSplit: 4, ySplit: 4 }] });
  dauTrang(ws, COT_CHI_TIET.length, 'CHI TIẾT CHƯA FINISH — DANH SÁCH ĐIỀU PHỐI', phuDe);
  const r = ws.addRow(COT_CHI_TIET.map((c) => c.h));
  r.height = 32;
  r.eachCell((cell, j) => oDau(cell, COT_CHI_TIET[j - 1].h));
  rows.forEach((x) => dongSo(ws, COT_CHI_TIET.map((c) => (c.so ? Number(c.v(x)) || 0 : c.v(x)))));
  COT_CHI_TIET.forEach((c, i) => { ws.getColumn(i + 1).width = c.w; });
  ws.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4, column: COT_CHI_TIET.length } };
}

export default async function exportBaoCaoTongFinish({ tu, den, theoTo, theoKh, tenToKh, tram, nhanTram, chiTiet, moTaLoc }) {
  const ExcelJS = (await import('exceljs')).default || (await import('exceljs'));
  const wb = new ExcelJS.Workbook();
  const khoang = tu === den ? `Hạn giao ${ngayDMY(tu)}` : `Hạn giao ${ngayDMY(tu)} → ${ngayDMY(den)}`;
  sheetFinish(wb, 'Theo tổ', 'BẢNG THEO DÕI FINISH TỔNG — THEO TỔ', khoang, 'Tổ', theoTo);
  sheetFinish(wb, 'Theo khách hàng', `BẢNG THEO DÕI FINISH THEO KHÁCH HÀNG — ${tenToKh}`, khoang, 'Khách hàng', theoKh);
  sheetTram(wb, khoang, nhanTram, tram);
  sheetChiTiet(wb, [khoang, moTaLoc].filter(Boolean).join(' · '), chiTiet);
  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `bao-cao-tong-finish-${tu}${den !== tu ? `_${den}` : ''}.xlsx`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
