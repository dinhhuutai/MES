// Xuất Excel trang Theo dõi PO — đúng khuôn tờ xưởng: tiêu đề 3 tầng gộp ô, dòng dữ liệu + dòng cộng như bảng trên trang.
// Cột / luật gộp lấy từ `bangPo` (không tính lại). Ghi số thật + numFmt; ô hợp nhất theo đợt gộp dọc nên cộng cột không bị đôi.
import { cotPo, dungTieuDe, giaTri, chuCo, mucPo, dongPo, dongTongPo } from './bangPo';
import { taiExcelJs } from '../../../utils/excelJs';

const den = { style: 'thin', color: { argb: 'FF000000' } };
const VIEN = { top: den, left: den, bottom: den, right: den };
const NGAY = 'dd/mm/yyyy';
const FONT = 'Calibri';
const ngayO = (iso) => (iso ? new Date(`${String(iso).slice(0, 10)}T00:00:00Z`) : null);
// Mốc giờ → giờ VN "thật" trong ô Excel (exceljs ghi theo UTC).
const gioO = (t) => (t ? new Date(new Date(t).getTime() + 7 * 3600e3) : null);

function ghiO(o, cot, dong) {
  const v = giaTri(cot, dong);
  switch (cot.loai) {
    case 'so': case 'dem': o.value = v; o.numFmt = '#,##0;-#,##0;"-"'; break; // 0 hiện "-" như màn hình
    case 'moc':
      if ('t' in v) { o.value = gioO(v.t); o.numFmt = 'dd/mm/yy hh:mm'; } else o.value = `${v.qua}/${v.tong}`;
      break;
    case 'pt': o.value = v === null ? null : v / 100; o.numFmt = '0.0%;-0.0%;"-"'; break;
    case 'co':
      o.value = chuCo(v);
      o.font = { ...o.font, bold: true, color: { argb: v.ok ? 'FF047857' : 'FFDC2626' } };
      break;
    case 'ngay': case 'dot': o.value = ngayO(v); o.numFmt = NGAY; break;
    case 'trong': break;
    default: o.value = v || null;
  }
}

// ⚠⚠ GỘP Ô NHANH: `ws.mergeCells` của exceljs dò MỌI ô đã gộp trước đó mỗi lần gọi ⇒ O(n²). Chi tiết + Có đợt
//   với cả nghìn phần in có hàng trăm nghìn lượt gộp (3.574 phần in = 51 s, 12k ≈ 10 phút — trình duyệt như treo).
//   Ô gộp ở đây do code dựng, KHÔNG BAO GIỜ chồng nhau ⇒ mỗi lượt cho exceljs thấy `_merges` rỗng rồi trả lại.
//   `_merges` là trường nội bộ: không có thì quay về cách thường (chậm nhưng đúng).
function gopNhanh(ws, ds) {
  const giu = ws._merges;
  if (!giu || typeof giu !== 'object') { ds.forEach((g) => ws.mergeCells(...g)); return; }
  try {
    ds.forEach((g) => {
      ws._merges = {};
      ws.mergeCells(...g);
      Object.assign(giu, ws._merges);
    });
  } finally {
    ws._merges = giu;
  }
}

export default async function exportTheoDoiPo({ rows, cheDo, coDot, moTa = '' }) {
  const ExcelJS = await taiExcelJs();
  const wb = new ExcelJS.Workbook();
  const chiTiet = cheDo === 'CHI_TIET';
  const cols = cotPo(cheDo, coDot);
  const muc = mucPo(rows, cheDo);
  const dongs = [...dongPo(muc, { cheDo, coDot, tatCa: rows }), dongTongPo(rows)];
  const n = cols.length;
  const iDon = cols.findIndex((c) => c.ma === 'don') + 1;
  const ws = wb.addWorksheet('Theo dõi PO', {
    views: [{ state: 'frozen', xSplit: iDon, ySplit: 5 }],
    pageSetup: { paperSize: 8, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '3:5' },
  });
  ws.columns = cols.map((c) => ({ width: Math.max(5, Math.round((c.loai === 'moc' && chiTiet ? 96 : c.w) / 6.6)) }));

  const giua = Math.min(n, 24);
  ws.mergeCells(1, 1, 1, giua);
  const t = ws.getCell(1, 1);
  t.value = 'Theo dõi PO';
  t.font = { name: FONT, bold: true, size: 14, color: { argb: 'FF0058BE' } };
  t.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(1).height = 24;
  ws.mergeCells(2, 1, 2, giua);
  const p = ws.getCell(2, 1);
  p.value = [
    chiTiet ? 'Chi tiết (1 dòng / phần in)' : 'Theo khách hàng (1 dòng / đơn)', coDot && 'tách theo đợt vải',
    `${new Set(rows.map((r) => r.don_hang_id)).size} đơn hàng`, `${rows.length} phần in`, moTa,
    `xuất lúc ${new Date().toLocaleString('vi-VN')}`,
  ].filter(Boolean).join(' · ');
  p.font = { name: FONT, italic: true, size: 10, color: { argb: 'FF6B7280' } };
  p.alignment = { horizontal: 'center' };

  dungTieuDe(cols).forEach((h) => {
    const r1 = 3 + h.r; const c1 = 1 + h.c; const r2 = r1 + h.rs - 1; const c2 = c1 + h.cs - 1;
    if (r1 !== r2 || c1 !== c2) ws.mergeCells(r1, c1, r2, c2);
    const o = ws.getCell(r1, c1);
    o.value = h.ten;
    o.font = { name: FONT, bold: true, size: 10 };
    o.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    for (let r = r1; r <= r2; r += 1) for (let c = c1; c <= c2; c += 1) ws.getCell(r, c).border = VIEN;
  });
  [[3, 18], [4, 18], [5, 42]].forEach(([r, h]) => { ws.getRow(r).height = h; });

  // Gộp ô SAU khi ghi hết dòng: exceljs cho ô con dùng chung style với ô đầu ⇒ gộp trước là định dạng ô đầu bị ghi đè.
  const gop = [];
  dongs.forEach((d, i) => {
    const so = 6 + i;
    const dam = !!(d.tong || d.congKhach);
    cols.forEach((c, j) => {
      const o = ws.getCell(so, j + 1);
      o.border = VIEN;
      o.font = { name: FONT, size: 10, bold: dam };
      o.alignment = {
        vertical: 'middle', wrapText: c.loai === 'ghi_chu' || c.loai === 'chu',
        horizontal: c.loai === 'so' || c.loai === 'dem' ? 'right' : c.loai === 'chu' || c.loai === 'ghi_chu' ? 'left' : 'center',
      };
      if (dam) {
        o.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: d.tong ? 'FFDCE7F7' : 'FFF1F5FB' } };
        if (c.ma === 'khach') o.value = d.tong ? 'Tổng cộng' : `Cộng ${d.khach}`;
        else if (!['chu', 'dot', 'ghi_chu', 'stt'].includes(c.loai)) ghiO(o, c, d);
        return;
      }
      if (c.ma === 'khach' && !chiTiet) { if (d.dauKhach) ghiO(o, c, d); return; }
      if ((d.dots && c.dot) || d.dau) ghiO(o, c, d);
    });
    // Gộp dọc: ô Khách theo khối đơn của khách · mọi ô không tách theo đợt của khối đợt.
    if (d.dauKhach && d.spanKhach > 1) gop.push([so, 2, so + d.spanKhach - 1, 2]);
    if (d.dau && d.span > 1) {
      cols.forEach((c, j) => {
        if (c.dot || (c.ma === 'khach' && !chiTiet)) return;
        gop.push([so, j + 1, so + d.span - 1, j + 1]);
      });
    }
  });
  gopNhanh(ws, gop);

  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `theo-doi-po-${chiTiet ? 'chi-tiet' : 'theo-khach'}${coDot ? '-co-dot' : ''}.xlsx`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
