// Sheet "Nhật ký kiểm hàng (ERP)" ĐÚNG MẪU TỜ ERP (16/12/2026 — Excel trang Báo cáo KIỂM HÀNG, sheet ĐẦU, các sheet cũ giữ phía sau):
//   43 cột của tờ ERP (STT · Ngày · Công ty · Buyer … Drawer ID) + 2 cột vàng SLĐH · SL ĐÃ IN, tiêu đề 2 tầng gộp ô, dòng đánh
//   số cột 1…43, dòng tên trường ERP (KiemNhan, DaKiem…), 1 dòng / tem, DÒNG TỔNG cuối = công thức SUM.
// Dữ liệu = `GET /production/nhat-ky-kiem-hang` (1 dòng / tem — BE `utils/baoCaoNhatKyKiemHang.js`), CHỈ dòng có số ở các
//   cột của mẫu (tem chỉ còn tồn, không kiểm / nhận / phân loại trong kỳ ⇒ không lên — tờ ERP không có cột tồn).
// Cột MES chưa có dữ liệu để TRỐNG: RCS · Nặng · Nhẹ · Trở đầu · Lót giấy · Drawer ID. Buyer = khách (MES không tách buyer).
//   SLĐH / SL ĐÃ IN là số của PHẦN IN (lặp ở mọi tem cùng phần in) ⇒ dòng Tổng cộng MỖI PHẦN IN 1 LẦN (ghi số, không SUM).
//   SL ĐÃ IN = Σ SL tem in (chưa hủy, bỏ tem in kiếng không KCS) của phần in tới hết kỳ.

const VANG = 'FFFFFF00';
const den = { style: 'thin', color: { argb: 'FF000000' } };
const VIEN = { top: den, left: den, bottom: den, right: den };
const SO = '#,##0';
const PT = '0.00%';
const ngayVN = (iso) => (iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : '');
const ngayNgan = (iso) => (iso ? ngayVN(iso).slice(0, 5) : '');
const soHoacTrong = (v) => (Number(v) ? Number(v) : null);

// `so` = cột số cộng dòng Tổng · `pt` = cột tỷ lệ (công thức) · `vang` = cột thêm của người dùng (nền vàng).
const COT = [
  { h: 'STT', erp: 'STT', w: 5, stt: true },
  // Ngày kiểm; tem chỉ có KCS nhận (in trong kỳ, chưa kiểm) ⇒ ngày SX.
  { h: 'Ngày', erp: 'Ngày Kiểm', w: 8, v: (r) => ngayNgan(r.ngay_kiem || r.ngay_sx) },
  { h: 'Công ty', erp: 'Công ty', w: 9, v: (r) => r.khach || '' },
  { h: 'Buyer', erp: 'Buyer', w: 9, v: (r) => r.khach || '' },
  { h: 'Đơn hàng', erp: 'Đơn hàng', w: 16, v: (r) => r.po || '' },
  { h: 'Mã hàng', erp: 'Mã hàng', w: 18, v: (r) => r.ma_hang || '' },
  { h: 'Màu vải', erp: 'Màu vải', w: 14, v: (r) => r.mau_vai || '' },
  { h: 'Kích vải', erp: 'Kích vải', w: 11, v: (r) => r.kich_vai || '' },
  { h: 'Kích phim', erp: 'Kích phim', w: 11, v: (r) => r.kich_phim || '' },
  { h: 'Tính chất in', erp: 'Tính chất in', w: 8, v: (r) => r.tinh_chat_in || '' },
  { h: 'Độ in', erp: 'Độ in', w: 6, v: (r) => (r.do_in == null ? '' : r.do_in) },
  { h: 'RCS', erp: 'RCS', w: 6, v: () => '' },
  { h: 'Bar code', erp: 'Bar code', w: 14, v: (r) => r.ma_tem || '' },
  { h: 'KCS nhận', erp: 'KiemNhan', w: 9, k: 'nhan', so: true },
  { h: 'Đã kiểm', erp: 'DaKiem', w: 9, k: 'da_kiem', so: true },
  { h: 'Kiểm đạt', erp: 'KiemDat', w: 9, k: 'dat', so: true },
  { h: 'Không đạt', erp: 'Kiemkhongdat', w: 9, k: 'khong_dat', so: true },
  { h: 'SL Dư', erp: 'Kiemdu', w: 7, k: 'du', so: true },
  { h: 'SL Thiếu', erp: 'Kiemthieu', w: 8, k: 'thieu', so: true },
  { h: 'Mẫu', erp: 'Kiemmau', w: 7, k: 'mau', so: true },
  { h: 'Vải hư', erp: 'Kiemvaihu', w: 8, k: 'vai_hu', so: true },
  { h: 'Nhận', erp: 'PLNhan', w: 8, k: 'pl_nhan', so: true },
  { h: 'Nặng', erp: 'Plsuanang', w: 7, trong: true },
  { h: 'Nhẹ', erp: 'PLSuanhe', w: 7, trong: true },
  { h: 'Tổng sửa', erp: 'PLSuacong', w: 8, k: 'pl_sua', so: true },
  { h: 'Hủy', erp: 'PlHuy', w: 7, k: 'pl_huy', so: true },
  { h: '% Sửa', erp: 'TL Sửa', w: 8, pt: 'pl_sua' },
  { h: '% Hủy', erp: 'TL Hủy', w: 8, pt: 'pl_huy' },
  { h: 'Tổ', erp: 'Toin', w: 6, v: (r) => r.to || '' },
  { h: 'Ca trưởng', erp: 'Ca trưởng', w: 16, v: (r) => r.ca_truong || '' },
  { h: 'Chuyền trưởng', erp: 'Chuyền trưởng', w: 18, v: (r) => r.chuyen_truong || '' },
  { h: 'Bàn', erp: 'Banin', w: 7, v: (r) => r.ma_chuyen || '' },
  { h: 'Thợ', erp: 'tho', w: 20, v: (r) => r.tho_ds || '' },
  { h: 'Ca', erp: 'Ca', w: 10, v: (r) => r.ma_ngay_ca || '' },
  { h: 'Loại Ca', erp: 'Loại Ca', w: 7, v: (r) => r.ca || '' },
  { h: 'Trở đầu', erp: 'Trở đầu', w: 7, trong: true },
  { h: 'Lót giấy', erp: 'Lót giấy', w: 7, trong: true },
  { h: 'NV kiểm', erp: 'NV kiểm', w: 18, v: (r) => r.nv_kiem || '' },
  { h: 'Ghi chú', erp: 'Ghichu', w: 22, v: (r) => r.ghi_chu || '' },
  { h: 'Ds Lỗi', erp: 'Ds lỗi', w: 12, v: (r) => r.ds_loi || '' },
  { h: 'Ngày in', erp: 'Ngày in', w: 10, v: (r) => ngayVN(r.ngay_in) },
  { h: 'Giờ in', erp: 'Giờ in', w: 7, v: (r) => r.gio_in || '' },
  { h: 'NGC', erp: 'NGC', w: 8, v: (r) => r.ngc || '' },
  { h: 'Drawer ID', erp: 'Drawer ID', w: 9, trong: true },
  { h: 'SLĐH', erp: 'SLĐH', w: 9, k: 'sldh', vang: true },
  { h: 'SL ĐÃ IN', erp: 'SL ĐÃ IN', w: 10, k: 'sl_da_in', vang: true },
];
const SO_COT_ERP = 43; // cột đánh số 1…43 (không kể STT và 2 cột vàng)
const COT_HIEN = COT.filter((c) => c.so).map((c) => c.k);
const ky = (i) => { let n = i; let s = ''; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
const viTri = (k) => COT.findIndex((c) => c.k === k) + 1;

const oTieuDe = (cell, v, { vang = false, co = 9 } = {}) => {
  cell.value = v;
  cell.font = { bold: true, size: co };
  cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  cell.border = VIEN;
  if (vang) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: VANG } };
};

// Dòng có số ở các cột của mẫu (bỏ tem chỉ còn tồn).
export const dongCoSo = (r) => COT_HIEN.some((k) => Number(r[k]));

export function themSheetNhatKyErp(wb, rows, { tu, den: denNgay, moTa = '' }) {
  const ds = (rows || []).filter(dongCoSo).sort((a, b) => String(a.ngay_kiem || '').localeCompare(String(b.ngay_kiem || ''))
    || String(a.to || '').localeCompare(String(b.to || ''), 'vi', { numeric: true })
    || String(a.ma_chuyen || '').localeCompare(String(b.ma_chuyen || ''), 'vi', { numeric: true })
    || String(a.ma_tem || '').localeCompare(String(b.ma_tem || '')));
  const n = COT.length;
  const ws = wb.addWorksheet('Nhật ký kiểm hàng (ERP)', { views: [{ state: 'frozen', xSplit: 0, ySplit: 7 }] });
  ws.columns = COT.map((c) => ({ width: c.w }));

  // ── Đầu trang: tên công ty (A1:C3) · tiêu đề (D1:…3) ──
  ws.mergeCells(1, 1, 3, 3);
  oTieuDe(ws.getCell(1, 1), 'CÔNG TY TNHH\nTHUẬN HƯNG LONG AN', { co: 11 });
  ws.mergeCells(1, 4, 3, n);
  oTieuDe(ws.getCell(1, 4), `NHẬT KÝ KIỂM HÀNG TỪ NGÀY ${ngayVN(tu)} ĐẾN NGÀY ${ngayVN(denNgay)}${moTa ? `\n${moTa}` : ''}`, { co: 14 });
  [1, 2, 3].forEach((i) => { ws.getRow(i).height = 18; });

  // ── Tiêu đề 2 tầng (dòng 4–5): nhóm gộp ô, cột lẻ gộp dọc ──
  const NHOM = [
    { tu: 2, den: 12, ten: 'Thông tin về sản phẩm' },
    { tu: 13, den: 21, ten: 'Số lượng hàng kiểm' },
    { tu: 23, den: 25, ten: 'Phải Sửa' },
  ];
  const trongNhom = (c) => NHOM.find((g) => c >= g.tu && c <= g.den);
  NHOM.forEach((g) => { ws.mergeCells(4, g.tu, 4, g.den); oTieuDe(ws.getCell(4, g.tu), g.ten, { co: 10 }); });
  COT.forEach((c, i) => {
    const cot = i + 1;
    if (trongNhom(cot)) { oTieuDe(ws.getCell(5, cot), c.h, { vang: c.vang }); return; }
    ws.mergeCells(4, cot, 5, cot);
    oTieuDe(ws.getCell(4, cot), c.h, { vang: c.vang });
  });
  ws.getRow(4).height = 18;
  ws.getRow(5).height = 30;
  // Dòng 6: đánh số cột 1…43 · dòng 7: tên trường ERP.
  COT.forEach((c, i) => {
    const so = i >= 1 && i <= SO_COT_ERP ? i : '';
    oTieuDe(ws.getCell(6, i + 1), so, { vang: c.vang });
    oTieuDe(ws.getCell(7, i + 1), c.erp, { vang: c.vang });
  });
  ws.getRow(7).height = 26;

  // ── Dữ liệu ──
  const dau = 8;
  const cotDaKiem = ky(viTri('da_kiem'));
  ds.forEach((r, j) => {
    const dong = dau + j;
    COT.forEach((c, i) => {
      const o = ws.getCell(dong, i + 1);
      if (c.stt) o.value = j + 1;
      else if (c.pt) {
        const t = `${ky(viTri(c.pt))}${dong}`;
        o.value = { formula: `IF(${cotDaKiem}${dong}=0,"",${t}/${cotDaKiem}${dong})` };
        o.numFmt = PT;
      } else if (c.k) { o.value = soHoacTrong(r[c.k]); o.numFmt = SO; }
      else if (!c.trong) o.value = c.v(r);
      o.border = VIEN;
      o.font = { size: 9 };
      if (c.k || c.pt || c.stt) o.alignment = { horizontal: 'right' };
    });
  });

  // ── Dòng TỔNG ──
  const cuoi = dau + ds.length;
  const het = cuoi - 1;
  // SLĐH / SL ĐÃ IN: mỗi phần in 1 lần (số lặp ở mọi tem cùng phần in).
  const theoPhan = new Map();
  ds.forEach((r) => { const k = r.phan_in_id || `tem:${r.ma_tem}`; if (!theoPhan.has(k)) theoPhan.set(k, r); });
  const tongPhan = (k) => [...theoPhan.values()].reduce((s, r) => s + (Number(r[k]) || 0), 0);
  ws.mergeCells(cuoi, 1, cuoi, 13);
  COT.forEach((c, i) => {
    const o = ws.getCell(cuoi, i + 1);
    if (i === 0) o.value = `TỔNG (${ds.length} tem)`;
    else if (c.so) { o.value = ds.length ? { formula: `SUM(${ky(i + 1)}${dau}:${ky(i + 1)}${het})` } : 0; o.numFmt = SO; }
    else if (c.pt) {
      o.value = { formula: `IF(${cotDaKiem}${cuoi}=0,"",${ky(viTri(c.pt))}${cuoi}/${cotDaKiem}${cuoi})` };
      o.numFmt = PT;
    } else if (c.vang) { o.value = tongPhan(c.k); o.numFmt = SO; }
    o.font = { bold: true, size: 10 };
    o.border = VIEN;
    o.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: c.vang ? VANG : 'FFFFF2CC' } };
    o.alignment = { horizontal: i === 0 ? 'center' : 'right', vertical: 'middle' };
  });
  ws.getRow(cuoi).height = 20;
  return ws;
}
