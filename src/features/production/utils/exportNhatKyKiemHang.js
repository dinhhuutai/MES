// Xuất Excel BÁO CÁO KIỂM HÀNG — nhật ký kiểm hàng theo tem (01/12/2026), khuôn tờ ERP "SX_NhatKyKiemHang.xls":
//   · Sheet ĐẦU "Nhật ký kiểm hàng (ERP)" (16/12/2026): đúng mẫu tờ ERP 43 cột + SLĐH · SL ĐÃ IN — `sheetNhatKyErp.js`.
//   · Sheet "Nhật ký kiểm hàng": tiêu đề vàng 3 tầng gộp ô (Thông tin về sản phẩm · Số lượng hàng kiểm · Số lượng hàng phân
//     loại lỗi › Phải sửa: Nặng · Nhẹ · Tổng sửa) + dòng đánh số cột + 1 dòng / tem + dòng Tổng = công thức SUM, % Sửa / % Hủy =
//     công thức Tổng sửa / Hủy ÷ Đã kiểm (như tờ ERP). Nặng / Nhẹ để TRỐNG (người dùng chốt 01/12 — MES chưa ghi mức sửa). Cột
//     RCS của tờ ERP thay bằng Code phần; thêm cột Khu chuyền cuối.
//   · Mỗi chiều số tổng (Khu chuyền · Chuyền · Khách hàng · Ca · Tổ · Thợ in) 1 sheet.
// Ghi SỐ THẬT (ô 0 để trống như tờ ERP) + numFmt. `exceljs` LAZY import.
import { COT_SO, CHIEU_NK, gomNhatKy, tongNhatKy } from './gomNhatKyKiemHang';
import { themSheetNhatKyErp } from './sheetNhatKyErp';
import { taiExcelJs } from '../../../utils/excelJs';

const VANG = 'FFFFFF00';
const den = { style: 'thin', color: { argb: 'FF000000' } };
const VIEN = { top: den, left: den, bottom: den, right: den };
const SO = '#,##0';
const PT = '0.00%';
const ngayVN = (iso) => String(iso || '').split('-').reverse().join('/');
const soHoacTrong = (v) => (Number(v) ? Number(v) : null);

// Cột tờ nhật ký (thứ tự = tờ ERP; `so` = cột số, `pt` = cột tỷ lệ công thức).
const COT_TT = [
  { h: 'Ngày kiểm', w: 11, v: (r) => (r.ngay_kiem ? ngayVN(r.ngay_kiem) : '') },
  { h: 'Công ty', w: 12, v: (r) => r.khach || '' },
  { h: 'NGC', w: 10, v: (r) => r.ngc || '' },
  { h: 'Đơn hàng', w: 18, v: (r) => r.po || '' },
  { h: 'Mã hàng', w: 22, v: (r) => r.ma_hang || '' },
  { h: 'Màu vải', w: 16, v: (r) => r.mau_vai || '' },
  { h: 'Kích vải', w: 11, v: (r) => r.kich_vai || '' },
  { h: 'Kích phim', w: 11, v: (r) => r.kich_phim || '' },
  { h: 'Tính chất in', w: 10, v: (r) => r.tinh_chat_in || '' },
  { h: 'Code phần', w: 24, v: (r) => r.ma_phan || '' },
  { h: 'Bar code', w: 15, v: (r) => r.ma_tem || '' },
];
const COT_SAU = [
  { h: 'Ghi chú', w: 26, v: (r) => r.ghi_chu || '' },
  { h: 'Tổ', w: 7, v: (r) => r.to || '' },
  { h: 'Ca', w: 6, v: (r) => r.ca || '' },
  { h: 'Bàn (chuyền)', w: 11, v: (r) => r.ma_chuyen || '' },
  { h: 'Thợ', w: 26, v: (r) => r.tho_ds || '' },
  { h: 'Khu chuyền', w: 10, v: (r) => r.ten_nhom || '' },
];
const K = COT_SO.filter((c) => c.nhom === 'K');

const tieuDeO = (cell, giaTri, { co = 10 } = {}) => {
  cell.value = giaTri;
  cell.font = { bold: true, size: co };
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: VANG } };
  cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  cell.border = VIEN;
};

function sheetNhatKy(wb, rows, { tu, den: denNgay, moTa }) {
  const ws = wb.addWorksheet('Nhật ký kiểm hàng', { views: [{ state: 'frozen', xSplit: 0, ySplit: 6 }] });
  // Bố cục cột: A STT · thông tin (11) · K (10) · P: Tồn đầu, Nhận, Nặng, Nhẹ, Tổng sửa, Hủy, Tồn cuối, %Sửa, %Hủy · sau (6).
  const cot = [
    { h: 'STT', w: 6, loai: 'stt' },
    ...COT_TT.map((c) => ({ ...c, loai: 'tt' })),
    ...K.map((c) => ({ h: c.l, w: 11, k: c.k, loai: 'so' })),
    { h: 'Tồn đầu', w: 10, k: 'pl_ton_dau', loai: 'so' },
    { h: 'Nhận', w: 10, k: 'pl_nhan', loai: 'so' },
    { h: 'Nặng', w: 8, loai: 'trong' },
    { h: 'Nhẹ', w: 8, loai: 'trong' },
    { h: 'Tổng sửa', w: 10, k: 'pl_sua', loai: 'so' },
    { h: 'Hủy', w: 9, k: 'pl_huy', loai: 'so' },
    { h: 'Tồn cuối', w: 10, k: 'pl_ton_cuoi', loai: 'so' },
    { h: '% Sửa', w: 9, loai: 'pt', tu: 'pl_sua' },
    { h: '% Hủy', w: 9, loai: 'pt', tu: 'pl_huy' },
    ...COT_SAU.map((c) => ({ ...c, loai: 'tt' })),
  ];
  ws.columns = cot.map((c) => ({ width: c.w }));
  const n = cot.length;
  const viTri = (pred) => cot.findIndex(pred) + 1; // cột 1-based
  const cK0 = viTri((c) => c.k === 'ton_dau');
  const cK1 = viTri((c) => c.k === 'ton_cuoi');
  const cP0 = viTri((c) => c.k === 'pl_ton_dau');
  const cP1 = viTri((c) => c.h === '% Hủy');
  const cNang = viTri((c) => c.h === 'Nặng');
  const cDaKiem = viTri((c) => c.k === 'da_kiem');
  const chu = (c) => ws.getColumn(c).letter;

  // Dòng 1–2: tên công ty + tiêu đề · phụ đề.
  ws.mergeCells(1, 1, 1, 5);
  const ct = ws.getCell(1, 1);
  ct.value = 'CÔNG TY TNHH THUẬN HƯNG LONG AN';
  ct.font = { bold: true, size: 11 };
  ct.alignment = { vertical: 'middle', wrapText: true };
  ws.mergeCells(1, 6, 1, cK1);
  const td = ws.getCell(1, 6);
  td.value = `NHẬT KÝ KIỂM HÀNG TỪ NGÀY ${ngayVN(tu)} ĐẾN NGÀY ${ngayVN(denNgay)}`;
  td.font = { bold: true, size: 14 };
  td.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(1).height = 30;
  ws.mergeCells(2, 6, 2, cK1);
  const pd = ws.getCell(2, 6);
  pd.value = `Ngày SX 06:00 → 06:00 · ${rows.length} tem${moTa ? ` · ${moTa}` : ''} · xuất lúc ${new Date().toLocaleString('vi-VN')}`;
  pd.font = { italic: true, size: 9, color: { argb: 'FF6B7280' } };
  pd.alignment = { horizontal: 'center' };

  // Dòng 3–5: tiêu đề 3 tầng.
  const R3 = 3; const R4 = 4; const R5 = 5;
  const gop = (r1, c1, r2, c2, giaTri, co) => {
    if (r1 !== r2 || c1 !== c2) ws.mergeCells(r1, c1, r2, c2);
    tieuDeO(ws.getCell(r1, c1), giaTri, { co });
    for (let r = r1; r <= r2; r += 1) for (let c = c1; c <= c2; c += 1) ws.getCell(r, c).border = VIEN;
  };
  gop(R3, 1, R5, 1, 'STT');
  gop(R3, 2, R3, 1 + COT_TT.length, 'Thông tin về sản phẩm', 11);
  COT_TT.forEach((c, i) => gop(R4, 2 + i, R5, 2 + i, c.h));
  gop(R3, cK0, R3, cK1, 'Số lượng hàng kiểm', 11);
  K.forEach((c, i) => gop(R4, cK0 + i, R5, cK0 + i, c.l));
  gop(R3, cP0, R3, cP1, 'Số lượng hàng phân loại lỗi', 11);
  gop(R4, cP0, R5, cP0, 'Tồn đầu');
  gop(R4, cP0 + 1, R5, cP0 + 1, 'Nhận');
  gop(R4, cNang, R4, cNang + 2, 'Phải Sửa');
  tieuDeO(ws.getCell(R5, cNang), 'Nặng');
  tieuDeO(ws.getCell(R5, cNang + 1), 'Nhẹ');
  tieuDeO(ws.getCell(R5, cNang + 2), 'Tổng sửa');
  ['Hủy', 'Tồn cuối', '% Sửa', '% Hủy'].forEach((h, i) => gop(R4, cNang + 3 + i, R5, cNang + 3 + i, h));
  COT_SAU.forEach((c, i) => gop(R3, cP1 + 1 + i, R5, cP1 + 1 + i, c.h));
  ws.getRow(R4).height = 30;
  ws.getRow(R5).height = 30;
  // Dòng 6: số thứ tự cột (như tờ ERP).
  const r6 = ws.getRow(6);
  for (let c = 2; c <= n; c += 1) {
    const o = r6.getCell(c);
    o.value = c - 1;
    o.font = { italic: true, size: 9 };
    o.alignment = { horizontal: 'center' };
    o.border = VIEN;
  }

  // Dữ liệu.
  const dau = 7;
  rows.forEach((r, i) => {
    const so = dau + i;
    const dong = ws.getRow(so);
    cot.forEach((c, j) => {
      const o = dong.getCell(j + 1);
      o.border = VIEN;
      if (c.loai === 'stt') { o.value = i + 1; o.alignment = { horizontal: 'center' }; }
      else if (c.loai === 'tt') o.value = c.v(r);
      else if (c.loai === 'so') { o.value = soHoacTrong(r[c.k]); o.numFmt = SO; }
      else if (c.loai === 'pt') {
        const tuCot = chu(viTri((x) => x.k === c.tu));
        o.value = { formula: `IF(${chu(cDaKiem)}${so}>0,${tuCot}${so}/${chu(cDaKiem)}${so},"")` };
        o.numFmt = PT;
      }
    });
  });

  // Dòng Tổng = công thức.
  const cuoi = dau + rows.length - 1;
  const rt = dau + rows.length;
  ws.mergeCells(rt, 1, rt, 1 + COT_TT.length);
  const tg = ws.getCell(rt, 1);
  tg.value = 'Tổng';
  tg.font = { bold: true };
  tg.alignment = { horizontal: 'center' };
  cot.forEach((c, j) => {
    const col = j + 1;
    const o = ws.getCell(rt, col);
    o.border = VIEN;
    o.font = { bold: true };
    o.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF2CC' } };
    if (c.loai === 'so' || c.loai === 'trong') {
      o.value = rows.length ? { formula: `SUM(${chu(col)}${dau}:${chu(col)}${cuoi})` } : 0;
      o.numFmt = SO;
    } else if (c.loai === 'pt') {
      const tuCot = chu(viTri((x) => x.k === c.tu));
      o.value = { formula: `IF(${chu(cDaKiem)}${rt}>0,${tuCot}${rt}/${chu(cDaKiem)}${rt},"")` };
      o.numFmt = PT;
    }
  });
  ws.getCell(rt + 2, 1).value = 'Tồn cuối chưa kiểm = Tồn đầu + KCS nhận − Đã kiểm + Dư − Thiếu − Mẫu · KCS nhận = SL in tem trong kỳ (không gồm tem công đoạn không đi KCS: in kiếng, BTP trước) · '
    + 'Vải hư = vải hủy lúc in tem · Phân loại: Tổng sửa / Hủy = phần phân loại trong kỳ (Nặng / Nhẹ chưa ghi trên MES) · '
    + 'Lượt "hệ thống tự chạy đến giao" không tính đã kiểm (ghi ở cột Ghi chú).';
  ws.getCell(rt + 2, 1).font = { italic: true, size: 9, color: { argb: 'FF6B7280' } };
}

function sheetTong(wb, rows, chieu, { tu, den: denNgay, moTa }) {
  const ds = gomNhatKy(rows, chieu);
  const tong = tongNhatKy(rows);
  const ws = wb.addWorksheet(`Theo ${chieu.label}`.slice(0, 31), { views: [{ state: 'frozen', ySplit: 4 }] });
  const cot = [
    { h: chieu.label, w: 26, v: (x) => x.ten },
    { h: 'Số tem', w: 8, v: (x) => x.so_tem, fmt: SO },
    ...COT_SO.map((c) => ({ h: c.l, w: 11, v: (x) => soHoacTrong(x[c.k]), fmt: SO, nhom: c.nhom })),
    { h: '% Sửa', w: 9, v: (x) => x.ty_le_sua, fmt: PT, nhom: 'P' },
    { h: '% Hủy', w: 9, v: (x) => x.ty_le_huy, fmt: PT, nhom: 'P' },
  ];
  ws.columns = cot.map((c) => ({ width: c.w }));
  ws.mergeCells(1, 1, 1, cot.length);
  const td = ws.getCell(1, 1);
  td.value = `KIỂM HÀNG THEO ${chieu.label.toUpperCase()} TỪ NGÀY ${ngayVN(tu)} ĐẾN NGÀY ${ngayVN(denNgay)}`;
  td.font = { bold: true, size: 13 };
  td.alignment = { horizontal: 'center' };
  ws.mergeCells(2, 1, 2, cot.length);
  ws.getCell(2, 1).value = `Ngày SX 06:00 → 06:00${moTa ? ` · ${moTa}` : ''} · xuất lúc ${new Date().toLocaleString('vi-VN')}`;
  ws.getCell(2, 1).font = { italic: true, size: 9, color: { argb: 'FF6B7280' } };
  ws.getCell(2, 1).alignment = { horizontal: 'center' };
  // Tiêu đề 2 tầng: nhóm (dòng 3) · tên cột (dòng 4); 2 cột đầu gộp dọc.
  const kDau = 3; const kCuoi = 2 + COT_SO.filter((c) => c.nhom === 'K').length;
  const pDau = kCuoi + 1; const pCuoi = cot.length;
  [[1, 1], [2, 2]].forEach(([c]) => { ws.mergeCells(3, c, 4, c); tieuDeO(ws.getCell(3, c), cot[c - 1].h); });
  ws.mergeCells(3, kDau, 3, kCuoi); tieuDeO(ws.getCell(3, kDau), 'Số lượng hàng kiểm', { co: 11 });
  ws.mergeCells(3, pDau, 3, pCuoi); tieuDeO(ws.getCell(3, pDau), 'Số lượng hàng phân loại lỗi', { co: 11 });
  for (let c = 3; c <= cot.length; c += 1) tieuDeO(ws.getCell(4, c), cot[c - 1].h);
  ws.getRow(4).height = 30;
  const ghi = (x, { dam = false } = {}) => {
    const r = ws.addRow(cot.map((c) => c.v(x)));
    r.eachCell({ includeEmpty: true }, (o, j) => {
      const c = cot[j - 1];
      o.border = VIEN;
      if (c.fmt) o.numFmt = c.fmt;
      if (dam) {
        o.font = { bold: true };
        o.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF2CC' } };
      }
    });
  };
  ds.forEach((x) => ghi(x));
  ghi({ ...tong, ten: 'Tổng' }, { dam: true });
}

export default async function exportNhatKyKiemHang({ tu, den: denNgay, rows, moTa = '' }) {
  const ExcelJS = await taiExcelJs();
  const wb = new ExcelJS.Workbook();
  const ds = rows || [];
  themSheetNhatKyErp(wb, ds, { tu, den: denNgay, moTa }); // sheet ĐẦU: đúng mẫu tờ ERP (43 cột + SLĐH · SL ĐÃ IN)
  sheetNhatKy(wb, ds, { tu, den: denNgay, moTa });
  CHIEU_NK.forEach((c) => sheetTong(wb, ds, c, { tu, den: denNgay, moTa }));
  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `nhat-ky-kiem-hang-${tu}${denNgay !== tu ? `_${denNgay}` : ''}.xlsx`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
