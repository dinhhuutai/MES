// Xuất Excel DANH SÁCH FINISH THEO ĐỢT VẢI (17/12/2026) — mẫu tờ xưởng "DANH SÁCH FINISH <KHU> <ngày>" người dùng gửi:
//   dòng 1 tiêu đề · dòng 2–3 MỤC TIÊU / KẾT QUẢ (TỔNG PO · TỔNG MÃ · PHẦN · SLĐH · SLNV — y bản theo phần in, cùng số khối tổng
//   của màn) · dòng 4–5 số tổng (TỔNG ĐƠN / MÃ / PHẦN RELEASE · SL RELEASE) · dòng 6–7 tiêu đề 2 tầng (PHẦN IN · HẠN HOÀN
//   THÀNH · DANH MỤC KIỂM TRA · ĐẠT; nút lọc ở tầng 2) · từ dòng 8 mỗi dòng 1 NHÓM ĐỢT (BE `utils/finishTheoDot.js`) + dòng TỔNG.
//   Người dùng chốt: ID = barcode đợt; LOẠI · Vải · Khuôn · Mực · Test · OQC · NHẬP KHO · KẾT QUẢ để TRỐNG (ghi tay).
//   · SL ĐÃ IN / SL ĐÃ GIAO = SL in / SL giao của các ĐỢT KHÁC cùng phần in (đã in / giao ở đợt trước) — 0 ghi "-" như mẫu.
//   · GIỜ BD / GIỜ KT = phiếu chạy sớm nhất / xong muộn nhất của nhóm đợt · Hạn hoàn thành = ngày SX của tem in cuối.
//   · Đạt = KCS đạt · Sửa đạt · Hủy = Tổng SL hủy (KCS / Phân loại lỗi + sửa hủy) · VH + VT + DM + DƯ = vải hư + vải thiếu +
//     DM + TEST + SL kiểm dư.
// Lazy import exceljs. Số ghi số `#,##0`, ngày ghi ngày thật.

const SO = '#,##0';
const so = (v) => Number(v) || 0;
const gach = (v) => (so(v) ? so(v) : '-');
const ngayExcel = (s) => {
  if (!s) return null;
  const [y, m, d] = String(s).slice(0, 10).split('-').map(Number);
  return y && m && d ? new Date(Date.UTC(y, m - 1, d)) : null;
};
const gio = (t) => (t ? new Date(t).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false }) : '');
const dmy = (iso) => String(iso || '').slice(0, 10).split('-').reverse().join('/');

// [khóa, tiêu đề, nhóm tầng 1, độ rộng, cách lấy, kiểu]
const COT = [
  { k: 'stt', h: 'STT', w: 5 },
  { k: 'id', h: 'ID', w: 18, hong: true },
  { k: 'chuyen', h: 'CHUYỀN', w: 9 },
  { k: 'kh', h: 'KH', w: 9 },
  { k: 'po', h: 'PO', w: 16 },
  { k: 'ma', h: 'MÃ', w: 26 },
  { k: 'mau_vai', h: 'Màu vải', n: 'PHẦN IN', w: 16 },
  { k: 'kich_vai', h: 'Kích vải', n: 'PHẦN IN', w: 11 },
  { k: 'kich_phim', h: 'Kích phim', n: 'PHẦN IN', w: 11 },
  { k: 'sldh', h: 'SLĐH', w: 8, so: true },
  { k: 'slnv', h: 'SLNV', w: 8, so: true },
  { k: 'da_in', h: 'SL ĐÃ IN', w: 8, so: true },
  { k: 'da_giao', h: 'SL ĐÃ GIAO', w: 8, so: true },
  { k: 'release', h: 'SL RELEASE', w: 9, so: true },
  { k: 'gio_bd', h: 'GIỜ BD', n: 'HẠN HOÀN THÀNH', w: 8 },
  { k: 'gio_kt', h: 'GIỜ KT', n: 'HẠN HOÀN THÀNH', w: 8 },
  { k: 'han_ht', h: 'Hạn hoàn thành', n: 'HẠN HOÀN THÀNH', w: 12, ngay: true },
  { k: 'loai', h: 'LOẠI', w: 7 },
  { k: 'tho', h: 'THỢ IN', w: 20 },
  { k: 'trang_thai', h: 'TRẠNG THÁI', w: 11 },
  { k: 'vai', h: 'Vải', n: 'DANH MỤC KIỂM TRA', w: 7 },
  { k: 'khuon', h: 'Khuôn', n: 'DANH MỤC KIỂM TRA', w: 7 },
  { k: 'muc', h: 'Mực', n: 'DANH MỤC KIỂM TRA', w: 7 },
  { k: 'test', h: 'Test', n: 'DANH MỤC KIỂM TRA', w: 7 },
  { k: 'sl_in', h: 'SL IN', w: 8, so: true },
  { k: 'dat', h: 'Đạt', n: 'ĐẠT', w: 8, so: true },
  { k: 'sua_dat', h: 'Sửa đạt', n: 'ĐẠT', w: 8, so: true },
  { k: 'huy', h: 'Hủy', n: 'ĐẠT', w: 7, so: true },
  { k: 'vh', h: 'VH + VT + DM+ DƯ', n: 'ĐẠT', w: 10, so: true },
  { k: 'oqc', h: 'OQC', w: 7 },
  { k: 'nhap_kho', h: 'NHẬP KHO', w: 8 },
  { k: 'ket_qua', h: 'KẾT QUẢ', w: 9 },
  { k: 'ghi_chu', h: 'GHI CHÚ', w: 24 },
];
const SO_KEY = COT.filter((c) => c.so).map((c) => c.k);

// Dòng Excel của các nhóm đợt 1 phần in (`p` = kết quả BE theo đợt, `f` = dòng Danh sách finish của phần in).
// `locDot` (chip khu đang chọn) chỉ bỏ DÒNG; SL ĐÃ IN / ĐÃ GIAO vẫn tính trên mọi đợt của phần in.
function dongCuaPhanIn(p, f, locDot) {
  const ds = p.dot || [];
  const tongIn = ds.reduce((a, r) => a + so(r.sl_in), 0);
  const tongGiao = ds.reduce((a, r) => a + so(r.sl_giao), 0);
  return ds.filter((r) => !locDot || locDot(r)).map((r) => ({
    id: r.ma_dot, chuyen: r.chuyen || f?.ma_chuyen || '', kh: p.ten_khach_hang || '', po: p.ma_don_hang || '', ma: p.ma_hang || '',
    mau_vai: p.mau_vai || '', kich_vai: p.kich_vai || '', kich_phim: p.kich_phim || '',
    sldh: so(p.so_luong_don_hang), slnv: so(r.slnv), da_in: tongIn - so(r.sl_in), da_giao: tongGiao - so(r.sl_giao),
    release: so(r.sl_release), gio_bd: gio(r.tg_bd), gio_kt: gio(r.tg_kt), han_ht: r.ngay_in_xong,
    loai: '', tho: r.tho_in || '', trang_thai: f ? (f.finish === false ? 'CHƯA FINISH' : 'FINISH') : '',
    vai: '', khuon: '', muc: '', test: '',
    sl_in: so(r.sl_in), dat: so(r.sl_kcs_dat), sua_dat: so(r.sl_sua_dat), huy: so(r.tong_huy),
    vh: so(r.sl_hu) + so(r.sl_thieu) + so(r.dm_test) + so(r.sl_kiem_du),
    oqc: '', nhap_kho: '', ket_qua: '', ghi_chu: [r.ten_loai === 'Bổ sung' ? 'Đợt bổ sung' : '', f?.ghi_chu || ''].filter(Boolean).join(' · '),
    _phan: p.phan_in_id, _don: p.ma_don_hang, _ma: `${p.ma_don_hang}|${p.ma_hang}`,
  }));
}

/**
 * @param {Array} theoDot  kết quả `POST /finish/theo-dot` (thứ tự = danh sách đang xem)
 * @param {Array} items    dòng Danh sách finish đang xem (ghi chú, trạng thái finish)
 * @param {object} o       { ngay: 'YYYY-MM-DD', khu: 'BÀN' | '' , fileName, locDot: (dòng đợt) => bool | null,
 *                          mucTieu, ketQua: { tong_po, tong_ma, phan, sldh, slnv } (khối tổng của màn — `danhSachFinish.tongHop`) }
 */
export default async function exportFinishDotExcel(theoDot, items, {
  ngay, khu = '', fileName = 'danh-sach-finish-theo-dot', locDot = null, mucTieu = null, ketQua = null,
} = {}) {
  const ExcelJS = (await import('exceljs')).default || (await import('exceljs'));
  const theoId = new Map((items || []).map((r) => [String(r.phan_in_id), r]));
  const rows = (theoDot || []).flatMap((p) => dongCuaPhanIn(p, theoId.get(String(p.phan_in_id)), locDot));
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Finish theo đợt', { views: [{ state: 'frozen', ySplit: 7 }] });
  ws.columns = COT.map((c) => ({ width: c.w }));
  const N = COT.length;
  const iCot = (k) => COT.findIndex((c) => c.k === k) + 1;
  const thin = { style: 'thin', color: { argb: 'FF000000' } };
  const border = { top: thin, left: thin, bottom: thin, right: thin };
  const giua = { horizontal: 'center', vertical: 'middle', wrapText: true };

  // Dòng 1 — tiêu đề.
  ws.mergeCells(1, 1, 1, N);
  const t = ws.getCell(1, 1);
  t.value = `DANH SÁCH FINISH${khu ? ` ${khu.toUpperCase()}` : ''} ${dmy(ngay)}`;
  t.font = { bold: true, size: 14 };
  t.alignment = giua;
  ws.getRow(1).height = 24;

  // Dòng 2–3 — MỤC TIÊU / KẾT QUẢ (y bản xuất theo phần in).
  const dongTong = (r, nhan, x) => {
    const v = x || {};
    ws.mergeCells(r, 1, r, 2);
    const vals = [[1, nhan], [3, 'TỔNG PO:'], [4, so(v.tong_po)], [5, 'TỔNG MÃ:'], [6, so(v.tong_ma)], [7, 'PHẦN:'], [8, so(v.phan)],
      [9, 'SLĐH:'], [10, so(v.sldh)], [11, 'SLNV:'], [12, so(v.slnv)]];
    for (const [c, gt] of vals) {
      const cell = ws.getCell(r, c);
      cell.value = gt;
      cell.font = { bold: true, size: 10 };
      cell.alignment = giua;
      if (typeof gt === 'number') cell.numFmt = SO;
    }
    for (let c = 1; c <= 12; c += 1) ws.getCell(r, c).border = border;
    ws.getRow(r).height = 22;
  };
  dongTong(2, 'MỤC TIÊU', mucTieu);
  dongTong(3, 'KẾT QUẢ', ketQua);

  // Dòng 4–5 — số tổng như mẫu (nhãn trên, số dưới).
  const tong = [
    ['TỔNG ĐƠN RELEASE', new Set(rows.map((r) => r._don)).size, iCot('po')],
    ['TỔNG MÃ RELEASE', new Set(rows.map((r) => r._ma)).size, iCot('ma')],
    ['TỔNG PHẦN RELEASE', new Set(rows.map((r) => r._phan)).size, iCot('mau_vai')],
    ['SL RELEASE', rows.reduce((a, r) => a + r.release, 0), iCot('kich_vai')],
  ];
  tong.forEach(([nhan, v, c]) => {
    const a = ws.getCell(4, c); a.value = nhan; a.font = { bold: true, size: 10 }; a.alignment = giua;
    const b = ws.getCell(5, c); b.value = v; b.numFmt = SO; b.font = { bold: true, size: 11 }; b.alignment = giua;
  });
  ws.getRow(4).height = 30;

  // Dòng 6–7 — tiêu đề 2 tầng: cột có nhóm ⇒ nhóm (gộp ngang) / tên cột; cột không nhóm ⇒ gộp dọc.
  const R1 = 6; const R2 = 7;
  const oTieuDe = (cell, v, c) => {
    cell.value = v;
    cell.font = { bold: true, size: 10, color: c && c.hong ? { argb: 'FFC00000' } : undefined };
    cell.alignment = giua;
    cell.border = border;
    if (c && c.hong) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF4CCCC' } };
  };
  for (let i = 0; i < N;) {
    const c = COT[i];
    if (c.n) {
      let j = i;
      while (j + 1 < N && COT[j + 1].n === c.n) j += 1;
      if (j > i) ws.mergeCells(R1, i + 1, R1, j + 1);
      oTieuDe(ws.getCell(R1, i + 1), c.n);
      for (let x = i; x <= j; x += 1) { oTieuDe(ws.getCell(R2, x + 1), COT[x].h, COT[x]); ws.getCell(R1, x + 1).border = border; }
      i = j + 1;
    } else {
      ws.mergeCells(R1, i + 1, R2, i + 1);
      oTieuDe(ws.getCell(R1, i + 1), c.h, c);
      i += 1;
    }
  }
  ws.getRow(R1).height = 22;
  ws.getRow(R2).height = 32;
  ws.autoFilter = { from: { row: R2, column: 1 }, to: { row: R2, column: N } };

  // Dữ liệu.
  rows.forEach((r, i) => {
    const dong = ws.addRow(COT.map((c) => {
      if (c.k === 'stt') return i + 1;
      if (c.ngay) return ngayExcel(r[c.k]);
      if (c.so) return ['da_in', 'da_giao', 'vh'].includes(c.k) ? gach(r[c.k]) : so(r[c.k]);
      return r[c.k] ?? '';
    }));
    dong.eachCell({ includeEmpty: true }, (o, j) => {
      const c = COT[j - 1];
      o.border = border;
      o.font = { size: 10 };
      if (c.so) { o.numFmt = SO; o.alignment = { horizontal: o.value === '-' ? 'center' : 'right', vertical: 'middle' }; }
      else if (c.ngay) { o.numFmt = 'd/m/yyyy'; o.alignment = { horizontal: 'center', vertical: 'middle' }; }
      else o.alignment = { vertical: 'middle', wrapText: true, horizontal: ['stt', 'chuyen', 'kh', 'gio_bd', 'gio_kt', 'trang_thai', 'loai'].includes(c.k) ? 'center' : 'left' };
    });
  });

  // Dòng TỔNG (SLĐH / SL ĐÃ IN / SL ĐÃ GIAO là số của phần in hoặc đợt khác ⇒ không cộng).
  const khongCong = new Set(['sldh', 'da_in', 'da_giao']);
  const dt = ws.addRow(COT.map((c) => {
    if (c.k === 'stt') return 'TỔNG';
    if (c.k === 'ma') return `${rows.length} dòng đợt`;
    if (c.so && !khongCong.has(c.k)) return rows.reduce((a, r) => a + so(r[c.k]), 0);
    return '';
  }));
  dt.eachCell({ includeEmpty: true }, (o, j) => {
    const c = COT[j - 1];
    o.border = border;
    o.font = { bold: true, size: 10 };
    o.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF2CC' } };
    if (SO_KEY.includes(c.k)) { o.numFmt = SO; o.alignment = { horizontal: 'right' }; }
  });

  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${fileName}-${ngay || ''}.xlsx`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
