// Sheet "Nhật ký kiểm hàng sửa" của Excel Báo cáo sửa hàng — đúng khuôn tờ ERP cùng tên: tiêu đề 3 tầng gộp ô, 1 dòng tiêu đề
//   lặp có AutoFilter, 1 dòng / tem (xác nhận sửa trong kỳ + tồn chưa xác nhận sửa). Luật số: backend `utils/nhatKyKiemHangSua.js`.
//   · Ô 0 để trống; % = công thức trên (Đạt + Hủy); ô "Nhận" nền vàng = tem chưa có kết quả kiểm sửa trong kỳ.
//   · Kiểm hàng sửa (16/12/2026): Nhận = nhận sửa TRONG kỳ, nhận từ trước kỳ còn tồn đầu kỳ ⇒ Tồn đầu (luật ở BE).
//   · RCS / Loại để trống (MES không có dữ liệu). Barcode = mã nhãn sửa 16, ghi dạng chữ để Excel không cắt số.

const VANG = 'FFFFFF00';
const den = { style: 'thin', color: { argb: 'FF000000' } };
const VIEN = { top: den, left: den, bottom: den, right: den };
const SO = '#,##0';
const NGAY = 'dd/mm/yyyy';

const ngayVN = (iso) => String(iso || '').split('-').reverse().join('/');
// Ngày thật của Excel (exceljs ghi theo UTC ⇒ dựng mốc 00:00 UTC, không lệch ngày).
const ngayO = (iso) => (iso ? new Date(`${iso}T00:00:00Z`) : null);
const soHoacTrong = (v) => (Number(v) ? Number(v) : null);
const nhan16 = (ma) => (ma ? `16${String(ma).slice(2)}` : '');
const gioVN = (t) => new Date(t).toLocaleTimeString('en-GB', { timeZone: 'Asia/Ho_Chi_Minh' });
const ngayGioVN = (t) => `${new Date(t).toLocaleDateString('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit' })} ${gioVN(t)}`;
const gioKiem = (ds, nhieuNgay) => (ds || []).map(nhieuNgay ? ngayGioVN : gioVN).join('  ');

// `h` = nhãn tầng tiêu đề · `l` = nhãn dòng lặp có lọc (khác `h` khi tờ ERP viết khác) · `so` = cột số cộng được.
const dsCot = (nhieuNgay) => [
  { k: 'stt', h: 'STT', w: 5 },
  { k: 'khach', h: 'Cty', w: 9, v: (r) => r.khach },
  { k: 'po', h: 'Đơn hàng', w: 14, v: (r) => r.po },
  { k: 'ma_hang', h: 'Mã hàng', w: 16, v: (r) => r.ma_hang },
  { k: 'mau_vai', h: 'Màu vải', w: 16, v: (r) => r.mau_vai },
  { k: 'kich_vai', h: 'Kích vải', w: 11, v: (r) => r.kich_vai },
  { k: 'kich_phim', h: 'Kích phim', w: 11, v: (r) => r.kich_phim },
  { k: 'tinh_chat_in', h: 'Tính chất in', w: 11, v: (r) => r.tinh_chat_in },
  { k: 'rcs', h: 'RCS', w: 7 },
  { k: 'sldh', h: 'SLDH', w: 8, fmt: SO, v: (r) => soHoacTrong(r.sldh) },
  { k: 'barcode', h: 'Barcode', w: 14, v: (r) => nhan16(r.ma_tem) },
  { k: 'ton_dau', h: 'Tồn đầu', w: 8, so: true },
  { k: 'phai_sua', h: 'Phải sửa', w: 8, so: true },
  { k: 'da_sua', h: 'Đã sửa', w: 8, so: true },
  { k: 'ton_cuoi_sua', h: 'Tồn cuối', w: 8, so: true },
  { k: 'kiem_ton_dau', h: 'Tồn đầu', w: 8, so: true },
  { k: 'nhan', h: 'Nhận', w: 8, so: true },
  { k: 'dat', h: 'SL', l: 'SL đạt', w: 8, so: true },
  { k: 'pt_dat', h: '%', l: '% Đạt', w: 8, pt: 'dat' },
  { k: 'huy', h: 'SL', l: 'SL hủy', w: 8, so: true },
  { k: 'pt_huy', h: '%', l: '% hủy', w: 8, pt: 'huy' },
  { k: 'ton_cuoi_kiem', h: 'Tồn cuối', w: 8, so: true },
  { k: 'nhan_vien_kiem', h: 'Nhân viên kiểm', w: 20, v: (r) => r.nhan_vien_kiem || '-' },
  { k: 'tg_kiem', h: 'Thời gian kiểm', w: nhieuNgay ? 16 : 11, v: (r) => gioKiem(r.tg_kiem, nhieuNgay) },
  { k: 'ngay_pll', h: 'Thời gian PL Lỗi', w: 12, fmt: NGAY, v: (r) => ngayO(r.ngay_pll) },
  { k: 'han_giao', h: 'Thời hạn giao', w: 12, fmt: NGAY, v: (r) => ngayO(r.han_giao) },
  { k: 'so_ngay_tre', h: 'Số ngày trễ', w: 8, v: (r) => r.so_ngay_tre },
  { k: 'barcode2', h: 'Barcode', w: 14, v: (r) => nhan16(r.ma_tem) },
  { k: 'ma_chuyen', h: 'Máy /bàn', w: 9, v: (r) => r.ma_chuyen },
  { k: 'ca', h: 'Ca', w: 7, v: (r) => r.ca || '-' },
  { k: 'ngc', h: 'Nhà GC', w: 9, v: (r) => r.ngc },
  { k: 'tho', h: 'Thợ', w: 12, v: (r) => r.ma_tho || r.tho_ds },
  { k: 'to', h: 'Tổ in', w: 7, vang: true, vangDau: true, v: (r) => r.to },
  { k: 'ghi_chu', h: 'Ghi chú', w: 16, v: (r) => r.ghi_chu },
  { k: 'tong_ton', h: 'Tổng tồn', w: 11, so: true, vang: true },
  { k: 'loai', h: 'Loại', w: 10, vang: true },
];

const chuDam = (co = 10) => ({ name: 'Times New Roman', bold: true, size: co });
function tieuDe(o, v, { co = 10, vang = false } = {}) {
  o.value = v;
  o.font = chuDam(co);
  o.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  if (vang) o.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: VANG } };
}

export default function sheetNhatKyKiemHangSua(wb, { tu, den: denNgay, rows = [], moTaLoc = '' }) {
  const cot = dsCot(tu !== denNgay);
  const n = cot.length;
  const c = (k) => cot.findIndex((x) => x.k === k) + 1;
  const ws = wb.addWorksheet('Nhật ký kiểm hàng sửa', {
    views: [{ state: 'frozen', xSplit: 4, ySplit: 5 }],
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '2:5' },
  });
  ws.columns = cot.map((x) => ({ width: x.w }));
  const chu = (so) => ws.getColumn(so).letter;
  const gop = (r1, c1, r2, c2, v, opt) => {
    if (r1 !== r2 || c1 !== c2) ws.mergeCells(r1, c1, r2, c2);
    tieuDe(ws.getCell(r1, c1), v, opt);
    for (let r = r1; r <= r2; r += 1) for (let j = c1; j <= c2; j += 1) ws.getCell(r, j).border = VIEN;
  };

  // Dòng 1: tên công ty · tiêu đề · ngày cuối kỳ (trên cột Tổng tồn).
  gop(1, 1, 1, c('ma_hang'), 'CÔNG TY TNHH\nTHUẬN HƯNG LONG AN', { co: 13 });
  gop(1, c('mau_vai'), 1, c('ghi_chu'), `NHẬT KÝ KIỂM HÀNG SỬA TỪ NGÀY ${ngayVN(tu)} ĐẾN NGÀY ${ngayVN(denNgay)}`, { co: 20 });
  const oNgay = ws.getCell(1, c('tong_ton'));
  tieuDe(oNgay, ngayO(denNgay));
  oNgay.numFmt = NGAY;
  ws.getRow(1).height = 58;

  // Dòng 2–4: tiêu đề 3 tầng. Cột không thuộc khối nào gộp dọc cả 3 tầng.
  const KHOI = [
    ['khach', 'sldh', 'Thông tin về sản phẩm'], ['ton_dau', 'ton_cuoi_sua', 'Kết quả sửa hàng'],
    ['kiem_ton_dau', 'ton_cuoi_kiem', 'Kết quả kiểm hàng sửa'],
  ];
  const trongKhoi = new Set();
  KHOI.forEach(([a, b, ten]) => {
    gop(2, c(a), 2, c(b), ten, { co: 11 });
    for (let j = c(a); j <= c(b); j += 1) trongKhoi.add(j);
  });
  gop(3, c('dat'), 3, c('pt_dat'), 'Đạt', { co: 11 });
  gop(3, c('huy'), 3, c('pt_huy'), 'Hủy', { co: 11 });
  const haiTang = new Set(['dat', 'pt_dat', 'huy', 'pt_huy']);
  cot.forEach((x, i) => {
    const j = i + 1;
    if (haiTang.has(x.k)) gop(4, j, 4, j, x.h);
    else gop(trongKhoi.has(j) ? 3 : 2, j, 4, j, x.h, { vang: x.vangDau });
    // Dòng 5: tiêu đề lặp có AutoFilter.
    gop(5, j, 5, j, x.l || x.h, { vang: x.vang });
  });
  [[2, 20], [3, 20], [4, 20], [5, 30]].forEach(([r, h]) => { ws.getRow(r).height = h; });

  const dau = 6;
  rows.forEach((r, i) => {
    const so = dau + i;
    const dong = ws.getRow(so);
    cot.forEach((x, j) => {
      const o = dong.getCell(j + 1);
      o.border = VIEN;
      o.font = { name: 'Times New Roman', size: 10 };
      o.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      if (x.k === 'stt') o.value = i + 1;
      else if (x.pt) {
        if (r.dat + r.huy > 0 && r[x.pt] > 0) {
          const D = `${chu(c('dat'))}${so}`; const H = `${chu(c('huy'))}${so}`;
          o.value = { formula: `${x.pt === 'dat' ? D : H}/(N(${D})+N(${H}))`, result: r[x.pt] / (r.dat + r.huy) };
        }
        o.numFmt = '0%';
      } else if (x.so) { o.value = soHoacTrong(r[x.k]); o.numFmt = SO; }
      else if (x.v) {
        const v = x.v(r);
        o.value = v == null || v === '' ? null : v;
        if (x.fmt) o.numFmt = x.fmt;
      }
      if (x.k === 'nhan' && r.nhan > 0 && r.dat + r.huy === 0) o.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: VANG } };
    });
  });
  const cuoi = dau + rows.length - 1;
  ws.autoFilter = { from: { row: 5, column: 1 }, to: { row: Math.max(5, cuoi), column: n } };

  // Dòng Tổng = SUBTOTAL (lọc cột nào thì tổng chạy theo phần đang hiện).
  if (rows.length) {
    const rt = cuoi + 1;
    ws.mergeCells(rt, 1, rt, c('barcode'));
    cot.forEach((x, j) => {
      const o = ws.getCell(rt, j + 1);
      o.border = VIEN;
      o.font = chuDam();
      o.alignment = { horizontal: 'center', vertical: 'middle' };
      if (x.so) {
        o.value = { formula: `SUBTOTAL(109,${chu(j + 1)}${dau}:${chu(j + 1)}${cuoi})`, result: rows.reduce((a, r) => a + (Number(r[x.k]) || 0), 0) };
        o.numFmt = SO;
      }
    });
    ws.getCell(rt, 1).value = 'Tổng';
  }
  const gc = ws.getCell(Math.max(5, cuoi) + 3, 1);
  gc.value = `${rows.length} tem: có xác nhận sửa trong kỳ (ngày SX 06:00 → 06:00) hoặc còn tồn chưa xác nhận sửa tới hết kỳ`
    + `${moTaLoc ? ` · lọc: ${moTaLoc}` : ''}. Kết quả sửa hàng (như màn Báo cáo sửa hàng): Phải sửa = phân loại lỗi trong kỳ, Đã sửa = xác nhận sửa trong kỳ, Tồn cuối = chưa xác nhận sửa (chờ nhận + đang sửa) · Kết quả kiểm: Nhận = nhận sửa trong kỳ, Tồn đầu = nhận từ trước kỳ còn tồn đầu kỳ, Tồn cuối = đã nhận sửa, chưa xác nhận`
    + ' · Tổng tồn = Tồn cuối sửa · Thời hạn giao = ngày phân loại lỗi + 2 ngày.';
  gc.font = { name: 'Times New Roman', italic: true, size: 9 };
}
