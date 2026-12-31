// Xuất Excel BÁO CÁO KẾT QUẢ KIỂM HÀNG (02/10/2026) — 2 sheet:
//   · "Theo dây chuyền": khuôn tờ ERP "KẾT QUẢ CHẤT LƯỢNG SẢN PHẨM" (Dây chuyền · SL kiểm · SL đạt · %Đạt ·
//     SL chưa đạt · %Chưa đạt · SL sửa · %Sửa · SL hủy · %Hủy; chưa đạt = sửa + hủy) + các chuyền thụt lề + Tổng.
//   · "Chi tiết": 1 dòng / 1 lượt KCS (đúng danh sách đang lọc trên trang).
// SỐ IN ĐẬM ở mọi sheet; sheet tổng hợp chữ số to hơn + dòng Tổng nền vàng như tờ ERP (31/12/2026, `CO_TO`).
// Ghi SỐ THẬT + numFmt (cộng/lọc tiếp được). `exceljs` LAZY import. Khuôn trình bày = `exportBaoCaoDungChuyen`.
import { taiExcelJs } from '../../../utils/excelJs';

const XANH = 'FF0058BE';
const vien = { style: 'thin', color: { argb: 'FFD0D5DD' } };
const VIEN = { top: vien, left: vien, bottom: vien, right: vien };
const PT = '0.00%';
const SO = '#,##0';
const VANG = 'FFFFFF00'; // nền dòng Tổng
const CO_TO = 13;        // cỡ chữ sheet tổng hợp (sheet Chi tiết giữ 11)

const ngayVN = (iso) => String(iso || '').split('-').reverse().join('/');
const gioVN = (t) => (t ? new Date(t).toLocaleString('vi-VN') : '');

function tieuDeBang(ws, cols, co = 11) {
  const r = ws.addRow(cols.map((c) => c.header));
  r.height = co * 2;
  r.eachCell((cell) => {
    cell.font = { bold: true, size: co, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: XANH } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = VIEN;
  });
}

function dong(ws, cols, x, { dam = false, nen = null, thut = false, co = 11 } = {}) {
  const r = ws.addRow(cols.map((c) => c.value(x)));
  if (co > 11) r.height = co + 7;
  r.eachCell({ includeEmpty: true }, (cell, j) => {
    const c = cols[j - 1];
    cell.border = VIEN;
    cell.alignment = { vertical: 'middle', horizontal: c.num ? 'right' : 'left', indent: thut && j === 1 ? 2 : 0 };
    if (c.fmt) cell.numFmt = c.fmt;
    cell.font = { bold: dam || !!c.num, size: co, color: { argb: c.num ? 'FF000000' : 'FF111827' } };
    if (nen) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: nen } };
  });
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

const COT_SO = [
  { header: 'SL kiểm', width: 14, num: true, fmt: SO, value: (x) => x.sl_kiem },
  { header: 'SL đạt', width: 14, num: true, fmt: SO, value: (x) => x.sl_dat },
  { header: '%Đạt', width: 13, num: true, fmt: PT, value: (x) => x.ty_le_dat },
  // Chưa đạt = sửa + hủy (như tờ ERP: SL KĐ = SL sửa + SL hủy).
  { header: 'SL chưa đạt', width: 16, num: true, fmt: SO, value: (x) => (Number(x.sl_sua) || 0) + (Number(x.sl_huy) || 0) },
  { header: '%Chưa đạt', width: 14, num: true, fmt: PT, value: (x) => x.ty_le_khong_dat },
  { header: 'SL sửa', width: 13, num: true, fmt: SO, value: (x) => x.sl_sua },
  { header: '%Sửa', width: 12, num: true, fmt: PT, value: (x) => x.ty_le_sua },
  { header: 'SL hủy', width: 12, num: true, fmt: SO, value: (x) => x.sl_huy },
  { header: '%Hủy', width: 12.5, num: true, fmt: PT, value: (x) => x.ty_le_huy },
];

// `bangChieu` (11/10/2026, tùy chọn) = bảng tổng hợp theo chiều đang xem trên trang ⇒ thêm 1 sheet "Theo <chiều>":
//   { ten: 'Khách hàng' | 'Thợ in' | 'Chuyền' | 'Chi tiết phần in', laChiTietPhan, rows, tong }.
export default async function exportBaoCaoKiemHang(data, { chiTiet, moTaLoc = '', bangChieu = null } = {}) {
  const ExcelJS = await taiExcelJs();
  const wb = new ExcelJS.Workbook();
  const khoang = data.tu_ngay === data.den_ngay
    ? `Ngày SX ${ngayVN(data.tu_ngay)}` : `Ngày SX ${ngayVN(data.tu_ngay)} → ${ngayVN(data.den_ngay)}`;
  const phuDe = `${khoang} (06:00 → 06:00) · xuất lúc ${new Date().toLocaleString('vi-VN')}`;

  // ── Sheet 1: Theo dây chuyền ──────────────────────────────────────────────
  const cot1 = [{ header: 'Dây chuyền', width: 30, value: (x) => x.ten }, ...COT_SO];
  const ws1 = wb.addWorksheet('Theo dây chuyền');
  ws1.columns = cot1.map((c) => ({ width: c.width }));
  dauTrang(ws1, cot1.length, 'KẾT QUẢ KIỂM TRA CLSP THEO DÂY CHUYỀN', phuDe);
  tieuDeBang(ws1, cot1, CO_TO);
  (data.theo_day_chuyen || []).forEach((d) => {
    dong(ws1, cot1, d, { dam: true, nen: 'FFE3ECF9', co: CO_TO });
    (d.chuyen || []).forEach((c) => dong(ws1, cot1, { ...c, ten: `${c.ma_chuyen || '—'}${c.ten_chuyen && c.ten_chuyen !== c.ma_chuyen ? ` · ${c.ten_chuyen}` : ''}` }, { thut: true, co: CO_TO }));
  });
  dong(ws1, cot1, { ...data.tong, ten: 'Tổng' }, { dam: true, nen: VANG, co: CO_TO + 1 });
  ws1.addRow([]);
  ws1.addRow([`SL kiểm = đạt + chưa đạt · SL chưa đạt = sửa + hủy · % = SL / SL kiểm · Sửa/hủy theo phiếu Phân loại lỗi`
    + `${data.chua_phan_loai ? ` (${data.chua_phan_loai} lượt có hàng hư CHƯA phân loại — đang tính là sửa)` : ''}`])
    .getCell(1).font = { italic: true, size: 10, color: { argb: 'FF6B7280' } };

  // ── Sheet theo CHIỀU đang xem (Chuyền / Khách hàng / Thợ in / Chi tiết phần in) ──
  if (bangChieu && Array.isArray(bangChieu.rows)) {
    const chu = (header, key, width = 18) => ({ header, width, value: (x) => x[key] || '' });
    const cotC = bangChieu.laChiTietPhan
      ? [chu('Chuyền', 'ma_chuyen', 12), chu('Khách hàng', 'khach', 14), chu('PO', 'po'), chu('Mã hàng', 'ma_hang', 20),
        chu('Màu vải', 'mau_vai', 16), chu('Kích vải', 'kich_vai', 12), chu('Kích phim', 'kich_phim', 12),
        chu('Code phần', 'ma_phan', 26), chu('Thợ in', 'tho_ds', 26), ...COT_SO]
      : [{ header: bangChieu.ten, width: 34, value: (x) => x.ten }, ...COT_SO];
    const wsC = wb.addWorksheet(`Theo ${bangChieu.ten}`.slice(0, 31));
    wsC.columns = cotC.map((c) => ({ width: c.width }));
    dauTrang(wsC, cotC.length, `KẾT QUẢ KIỂM TRA CLSP THEO ${bangChieu.ten.toUpperCase()}`, `${phuDe}${moTaLoc ? ` · lọc: ${moTaLoc}` : ''}`);
    const coC = bangChieu.laChiTietPhan ? 11 : CO_TO; // chi tiết phần in 18 cột — giữ cỡ 11
    tieuDeBang(wsC, cotC, coC);
    wsC.views = [{ state: 'frozen', ySplit: wsC.rowCount }];
    bangChieu.rows.forEach((x, i) => dong(wsC, cotC, x, { nen: i % 2 ? 'FFF8F9FB' : null, co: coC }));
    if (bangChieu.tong) dong(wsC, cotC, { ...bangChieu.tong, ten: 'Tổng', ma_chuyen: 'Tổng' }, { dam: true, nen: VANG, co: coC + 1 });
  }

  // ── Sheet 2: Chi tiết ──────────────────────────────────────────────────────
  const rows = chiTiet || data.chi_tiet || [];
  const cot2 = [
    { header: 'STT', width: 6, value: (x) => x._i },
    { header: 'Ngày SX', width: 12, value: (x) => ngayVN(x.ngay_sx) },
    { header: 'Lúc kiểm', width: 20, value: (x) => gioVN(x.tg_kiem) },
    { header: 'Dây chuyền', width: 11, value: (x) => x.ten_nhom || '' },
    { header: 'Chuyền', width: 12, value: (x) => x.ma_chuyen || '' },
    { header: 'Mã lệnh', width: 14, value: (x) => x.ma_lenh_san_xuat || '' },
    { header: 'Code phần', width: 26, value: (x) => x.ma_phan || '' },
    { header: 'Khách hàng', width: 14, value: (x) => x.khach || '' },
    { header: 'Đơn hàng', width: 18, value: (x) => x.po || '' },
    { header: 'Mã hàng', width: 18, value: (x) => x.ma_hang || '' },
    { header: 'Màu vải', width: 16, value: (x) => x.mau_vai || '' },
    { header: 'Kích vải', width: 12, value: (x) => x.kich_vai || '' },
    { header: 'Kích phim', width: 12, value: (x) => x.kich_phim || '' },
    { header: 'Mã tem', width: 16, value: (x) => x.ma_tem || '' },
    { header: 'Thợ in', width: 26, value: (x) => x.tho_ds || '' },
    { header: 'SL kiểm', width: 10, num: true, fmt: SO, value: (x) => x.sl_kiem },
    { header: 'SL đạt', width: 10, num: true, fmt: SO, value: (x) => x.sl_dat },
    { header: 'SL sửa', width: 10, num: true, fmt: SO, value: (x) => x.sl_sua },
    { header: 'SL hủy', width: 10, num: true, fmt: SO, value: (x) => x.sl_huy },
    { header: 'Chưa phân loại', width: 14, value: (x) => (x.chua_phan_loai ? 'Chưa phân loại' : '') },
    { header: 'Người kiểm', width: 20, value: (x) => x.nguoi_kiem || '' },
    // OQC trả về (03/12/2026): "Kiểm lại" = lượt sau lần trả về đầu; số lần + lỗi gần nhất của tem.
    { header: 'OQC trả về', width: 40, value: (x) => (x.so_lan_tra_ve > 0
      ? `${x.kiem_lai ? 'Kiểm lại · ' : ''}${x.so_lan_tra_ve} lần${x.loi_tra_ve ? ` — ${x.loi_tra_ve}` : ''}` : '') },
  ];
  const ws2 = wb.addWorksheet('Chi tiết');
  ws2.columns = cot2.map((c) => ({ width: c.width }));
  dauTrang(ws2, cot2.length, 'KẾT QUẢ KIỂM HÀNG — CHI TIẾT LƯỢT KCS', `${rows.length} lượt · ${phuDe}${moTaLoc ? ` · lọc: ${moTaLoc}` : ''}`);
  tieuDeBang(ws2, cot2);
  ws2.views = [{ state: 'frozen', ySplit: ws2.rowCount }];
  rows.forEach((x, i) => dong(ws2, cot2, { ...x, _i: i + 1 }, { nen: i % 2 ? 'FFF8F9FB' : null }));

  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `bao-cao-clsp-${data.tu_ngay}${data.den_ngay !== data.tu_ngay ? `_${data.den_ngay}` : ''}.xlsx`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
