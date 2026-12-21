// Xuất Excel BÁO CÁO TỔNG FINISH (mig 140) — 6 sheet: 4 khối trên trang + "Finish theo mã" / "Finish theo đơn" (mẫu "BẢNG THEO DÕI FINISH TỔNG"):
//   "Theo tổ" · "Theo khách hàng" (theo tổ đang chọn) · "Tồn ở các trạm" (theo chiều đang xem) · "Chi tiết finish" (đúng
//   danh sách đang lọc, gồm 3 cột điều phối). Ghi SỐ THẬT + numFmt. `exceljs` LAZY import. Khuôn trình bày = exportBaoCaoSuaHang.
import { taiExcelJs } from '../../../utils/excelJs';
import {
  TRAM, NHOM_FINISH, COT_SO_CT, ngayDMY, canhBaoHan, hanUuTien, trangThaiFinish,
} from './baoCaoTongFinish';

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

// Cột bảng theo dõi = `nhom` (mặc định `NHOM_FINISH`, cùng trang): % ⇒ định dạng phần trăm, còn lại số. DÙNG CHUNG với Báo cáo
//   tổng DONE (11/12/2026, `exportBaoCaoTongDone` truyền `NHOM_DONE` / `TRAM_DONE`).
export function sheetTheoDoi(wb, ten, tieuDe, phuDe, nhanTrai, bang, nhom = NHOM_FINISH) {
  const nhomXls = nhom.map((g) => ({ ten: g.ten, con: g.con.map(([, nhan]) => nhan) }));
  const giaTri = (x) => nhom.flatMap((g) => g.con.map(([o]) => (g.k === 'pct' ? (x.pct[o] ?? '') : x[g.k][o])));
  const fmts = [null, ...nhom.flatMap((g) => g.con.map(() => (g.k === 'pct' ? PT : SO)))];
  const soCot = 1 + nhom.reduce((s, g) => s + g.con.length, 0);
  const ws = wb.addWorksheet(ten, { views: [{ state: 'frozen', xSplit: 1, ySplit: 5 }] });
  dauTrang(ws, soCot, tieuDe, phuDe);
  dau2Tang(ws, [nhanTrai], nhomXls);
  bang.rows.forEach((x) => dongSo(ws, [x.ten, ...giaTri(x)], { fmts }));
  dongSo(ws, ['Tổng', ...giaTri(bang.tong)], { dam: true, fmts });
  ws.getColumn(1).width = 22;
  for (let i = 2; i <= soCot; i += 1) ws.getColumn(i).width = 9;
}

export function sheetTon(wb, ten, tieuDe, phuDe, nhanTrai, bang, tram = TRAM) {
  const ws = wb.addWorksheet(ten, { views: [{ state: 'frozen', xSplit: 1, ySplit: 5 }] });
  dauTrang(ws, 1 + tram.length * 2, tieuDe, phuDe);
  dau2Tang(ws, [nhanTrai], tram.map((t) => ({ ten: t.ten, con: ['Số phần', t.nhanSl] })));
  const vals = (x) => tram.flatMap((t) => [x[t.k].phan, x[t.k].sl]);
  bang.rows.forEach((x) => dongSo(ws, [x.ten, ...vals(x)]));
  dongSo(ws, ['Tổng', ...vals(bang.tong)], { dam: true });
  ws.getColumn(1).width = 22;
  for (let i = 2; i <= 1 + tram.length * 2; i += 1) ws.getColumn(i).width = 10;
}

// Cột sheet chi tiết = thứ tự mẫu "CHI TIẾT CHƯA FINISH – DANH SÁCH ĐIỀU PHỐI" (Phần in tách code phần + 4 thuộc tính).
// `v(r, homNay)`; `so: true` ⇒ ghi số.
const COT_CHI_TIET = [
  { h: 'KHÁCH HÀNG', w: 14, v: (r) => r.ten_khach_hang || '' },
  { h: 'PO', w: 14, v: (r) => r.ma_don_hang || '' },
  { h: 'Mã hàng', w: 18, v: (r) => r.ma_hang || '' },
  { h: 'Code phần', w: 24, v: (r) => r.ma_phan || '' },
  { h: 'Màu vải', w: 14, v: (r) => r.mau_vai || '' },
  { h: 'Kích vải', w: 10, v: (r) => r.kich_vai || '' },
  { h: 'Kích film', w: 10, v: (r) => r.kich_phim || '' },
  { h: 'Màu mực', w: 12, v: (r) => r.mau_in || '' },
  { h: 'Tổ', w: 7, v: (r) => r.to_ten || r.to || '' },
  { h: 'Khu', w: 12, v: (r) => r.khu || '' },
  { h: 'Chuyền', w: 9, v: (r) => r.ma_chuyen || '' },
  { h: 'Hạn Finish', w: 11, v: (r) => ngayDMY(r.han_finish) },
  { h: 'Ngày cuối kiểm xong', w: 11, v: (r) => ngayDMY(r.ngay_kiem_cuoi) },
  { h: 'Hạn hoàn tất', w: 11, v: (r) => ngayDMY(r.han_hoan_tat) },
  ...COT_SO_CT.map(([k, h]) => ({ h, w: 9, so: true, v: (r) => r[k] })),
  { h: 'Duyệt thiếu SL ĐH', w: 11, v: (r) => (r.cho_duyet_thieu ? 'Chờ duyệt' : '') },
  { h: 'SL vải chờ về', w: 9, so: true, v: (r) => (r.cho_vai ? r.sl_cho_vai : 0) },
  { h: 'Thiếu dữ liệu', w: 10, v: (r) => (r.thieu_du_lieu ? 'Thiếu SLĐH' : '') },
  { h: 'Điều kiện còn thiếu', w: 30, v: (r) => r.ghi_chu_thieu || '' },
  { h: 'Nguyên nhân / điểm vướng', w: 30, v: (r) => r.dieu_phoi?.nguyen_nhan || '' },
  { h: 'Owner', w: 14, v: (r) => r.dieu_phoi?.owner || '' },
  { h: 'Hạn xử lý', w: 11, v: (r) => ngayDMY(r.dieu_phoi?.han_xu_ly) },
  { h: 'SL giao qua kho', w: 10, so: true, v: (r) => r.sl_giao_kho },
  { h: 'Hạn ưu tiên xử lý', w: 11, v: (r) => ngayDMY(hanUuTien(r)) },
  { h: 'Cảnh báo hạn FINISH', w: 15, v: (r, h) => canhBaoHan(r.han_finish, h, r.finish)?.text || '' },
  { h: 'Cảnh báo hạn hoàn tất', w: 15, v: (r, h) => canhBaoHan(r.han_hoan_tat, h, r.finish)?.text || '' },
  { h: 'SL dư', w: 8, so: true, v: (r) => r.sl_du },
  { h: 'Trạng thái FINISH', w: 18, v: (r) => trangThaiFinish(r) },
  { h: 'Ngày finish', w: 11, v: (r) => ngayDMY(r.ngay_finish) },
];

// Sheet danh sách: `cot` = [{ h, w, so?, v(r, homNay) }].
export function sheetBang(wb, ten, tieuDe, phuDe, cot, rows, homNay) {
  const ws = wb.addWorksheet(ten, { views: [{ state: 'frozen', xSplit: 4, ySplit: 4 }] });
  dauTrang(ws, cot.length, tieuDe, phuDe);
  const r = ws.addRow(cot.map((c) => c.h));
  r.height = 32;
  r.eachCell((cell, j) => oDau(cell, cot[j - 1].h));
  rows.forEach((x) => dongSo(ws, cot.map((c) => (c.so ? Number(c.v(x, homNay)) || 0 : c.v(x, homNay)))));
  cot.forEach((c, i) => { ws.getColumn(i + 1).width = c.w; });
  ws.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4, column: cot.length } };
}

export async function luuFile(wb, tenFile) {
  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = tenFile;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

// Cột sheet "Theo mã" / "Theo đơn" (17/12/2026 — nhóm của `gomCap`): `nhan` = 'finish' | 'DONE' · `nhanSl` · `nhanHan` ·
//   `hanHt` = có Hạn hoàn tất. Dùng chung với Bảng theo dõi DONE tổng.
export function cotCap(cap, { nhan, nhanSl, nhanHan, hanHt }) {
  const pt = (g) => (g.so_phan ? Math.round((g.so_phan_xong / g.so_phan) * 1000) / 10 : 0);
  return [
    { h: 'KHÁCH HÀNG', w: 16, v: (g) => g.ten_khach_hang || '' },
    { h: 'PO', w: 16, v: (g) => g.ma_don_hang || '' },
    ...(cap === 'DON'
      ? [{ h: 'Số mã hàng', w: 9, so: true, v: (g) => g.so_ma }, { h: `Mã đã ${nhan}`, w: 9, so: true, v: (g) => g.so_ma_xong }]
      : [{ h: 'Mã hàng', w: 20, v: (g) => g.ma_hang || '' }]),
    { h: 'Số phần', w: 8, so: true, v: (g) => g.so_phan },
    { h: `Phần đã ${nhan}`, w: 9, so: true, v: (g) => g.so_phan_xong },
    { h: `Phần chưa ${nhan}`, w: 9, so: true, v: (g) => g.so_phan - g.so_phan_xong },
    { h: '% phần', w: 8, so: true, v: pt },
    { h: 'SLĐH', w: 10, so: true, v: (g) => g.sldh },
    { h: nhanSl, w: 11, so: true, v: (g) => g.sl },
    { h: nhanHan, w: 11, v: (g) => ngayDMY(g.han) },
    { h: 'Cảnh báo hạn', w: 15, v: (g, h) => canhBaoHan(g.han, h, g.xong)?.text || '' },
    ...(hanHt ? [
      { h: 'Hạn hoàn tất', w: 11, v: (g) => ngayDMY(g.han_ht) },
      { h: 'Cảnh báo hạn hoàn tất', w: 15, v: (g, h) => canhBaoHan(g.han_ht, h, g.xong)?.text || '' },
    ] : []),
    { h: `Ngày ${nhan}`, w: 11, v: (g) => ngayDMY(g.ngay_xong) },
    { h: 'Trạng thái', w: 14, v: (g) => (g.xong ? `Đã ${nhan}` : `Chưa ${nhan}`) },
    { h: 'Phần còn vướng', w: 40, v: (g) => g.vuong.join(', ') },
  ];
}
const CAP_FINISH = { nhan: 'finish', nhanSl: 'SL giao qua kho', nhanHan: 'Hạn finish', hanHt: true };

export default async function exportBaoCaoTongFinish({
  tu, den, homNay, cheDo, theoTo, theoKh, tenToKh, tram, nhanTram, chiTiet, theoMa = [], theoDon = [], moTaLoc,
}) {
  const ExcelJS = await taiExcelJs();
  const wb = new ExcelJS.Workbook();
  const ky = tu === den ? ngayDMY(tu) : `${ngayDMY(tu)} → ${ngayDMY(den)}`;
  const khoang = cheDo === 'trong_ky' ? `Theo ngày chọn: hạn finish trong ${ky}`
    : `Cộng dồn: tồn chưa finish hạn đến ${ngayDMY(den)} + đã finish trong ${ky}`;
  sheetTheoDoi(wb, 'Theo tổ', 'BẢNG THEO DÕI FINISH TỔNG — THEO TỔ', khoang, 'Tổ', theoTo);
  sheetTheoDoi(wb, 'Theo khách hàng', `BẢNG THEO DÕI FINISH THEO KHÁCH HÀNG — ${tenToKh}`, khoang, 'Khách hàng', theoKh);
  sheetTon(wb, 'Tồn ở các trạm', `PHẦN TỒN CHƯA FINISH Ở CÁC TRẠM — THEO ${nhanTram.toUpperCase()}`, khoang, nhanTram, tram);
  sheetBang(wb, 'Chi tiết finish', 'CHI TIẾT FINISH — DANH SÁCH ĐIỀU PHỐI', [khoang, moTaLoc].filter(Boolean).join(' · '),
    COT_CHI_TIET, chiTiet, homNay);
  const phuCap = [khoang, moTaLoc].filter(Boolean).join(' · ');
  sheetBang(wb, 'Finish theo mã', 'FINISH THEO MÃ HÀNG — mã finish khi mọi phần in của mã finish', phuCap,
    cotCap('MA', CAP_FINISH), theoMa, homNay);
  sheetBang(wb, 'Finish theo đơn', 'FINISH THEO ĐƠN — đơn finish khi mọi mã hàng của đơn finish', phuCap,
    cotCap('DON', CAP_FINISH), theoDon, homNay);
  await luuFile(wb, `bao-cao-tong-finish${cheDo === 'trong_ky' ? '-theo-ngay' : ''}-${tu}${den !== tu ? `_${den}` : ''}.xlsx`);
}
