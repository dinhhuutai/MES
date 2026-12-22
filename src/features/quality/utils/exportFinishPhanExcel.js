// Xuất Excel DANH SÁCH FINISH THEO PHẦN IN (17/12/2026 — mẫu tờ "DANH SÁCH FINISH <ngày>" người dùng gửi; THAY bản theo đợt vải
//   và bản 1 dòng / phần in cũ ở Danh sách đã / chưa finish):
//   · Khối tổng: HẠNG MỤC · TỔNG PO · TỔNG MÃ · PHẦN · SLĐH · SLNV · SL FINISH · SL RELEASE — hàng MỤC TIÊU FINISH (khối mục tiêu
//     của màn) · KẾT QUẢ FINISH (hoặc CHƯA FINISH — các dòng xuất; SL FINISH = Σ nhập kho) · RELEASE (phần in đã có SL release).
//   · Bảng tiêu đề 3 tầng: Thông tin về Sản phẩm (+ SL VẢI NHẬN) · RELEASE · SẢN XUẤT (SỐ LƯỢNG IN · vải) · KCS (SLKĐ) · Sửa hàng ·
//     OQC - CLSP · NHẬP KHO · TRẠNG THÁI · OWNER / QA XÁC NHẬN (để trống — ký tay) · GHI CHÚ; dòng "Tổng cộng" cuối.
//   Số lấy từ BE `finish/finishTheoDot.js` (`tong` / `tong_sl` / `tong_bs` = cộng dòng đợt, `phan` = vải nhận · in BS.KH/CTY ·
//   vải dư cùng luật Theo dõi PO); NHẬP KHO = SL đạt đã GN tích tem ở Giao hàng (`sgiao`); GHI CHÚ = kiểu finish (`KIEU_FINISH`) —
//   chưa finish ⇒ điều kiện còn thiếu. Số 0 hiện "-" (định dạng ô, giá trị vẫn là số). Lazy import exceljs.
//   SHEET 2 "Mục tiêu finish" (21/12/2026, người dùng: "đưa danh sách mục tiêu vào sheet kế bên — giống bảng finish, tới cột nhập
//   kho rồi ngày giao"): các phần in MỤC TIÊU của ngày tiêu đề (BE `GET /finish/muc-tieu`), cùng bộ cột + cột NGÀY GIAO sau NHẬP KHO;
//   TRẠNG THÁI = FINISH / CHƯA FINISH của từng phần in.
//   22/12/2026 (người dùng gửi lại ảnh mẫu, "màn hình với Excel y như trong hình"): BỎ cột Nhà gia công — NGC ghi kèm ô Khách hàng
//   ("2J · NGC …"). Bảng Danh sách đã finish trên màn dùng CHÍNH `COT` / `dongPhanIn` / `tongKhoi` ở đây (`BangFinishMau`).
import { KIEU_FINISH } from './danhSachFinish';
import { taiExcelJs } from '../../../utils/excelJs';

const so = (v) => Number(v) || 0;
const SO = '#,##0;-#,##0;"-"';
const PT = '0.00%;-0.00%;"-"';

const TT = 'Thông tin về Sản phẩm'; const VN = 'SL VẢI NHẬN'; const SX = 'SẢN XUẤT'; const SLI = 'SỐ LƯỢNG IN';
const K = 'KCS'; const KD = 'SLKĐ'; const SH = 'Sửa hàng'; const O = 'OQC - CLSP';
// `p` = đường tiêu đề từ tầng trên xuống (1–3 tầng; ô lá gộp dọc tới tầng 3) · `w` độ rộng · `so` / `pt` kiểu số ·
//   `rem` độ rộng tối đa ô chữ trên bảng màn hình.
export const COT = [
  { k: 'stt', p: [TT, 'STT'], w: 5 },
  { k: 'kh', p: [TT, 'Khách hàng'], w: 11, rem: '6rem' },
  { k: 'don', p: [TT, 'Đơn hàng'], w: 15, rem: '8rem' },
  { k: 'ma', p: [TT, 'Mã hàng'], w: 18, rem: '10rem' },
  { k: 'mau', p: [TT, 'Màu vải'], w: 11, rem: '7rem' },
  { k: 'kv', p: [TT, 'Kích vải'], w: 9 },
  { k: 'kp', p: [TT, 'Kích phim'], w: 9 },
  { k: 'code', p: [TT, 'Code phần'], w: 17, rem: '9rem' },
  { k: 'sldh', p: [TT, 'SLĐH'], w: 8, so: true },
  { k: 'sl_nhan', p: [TT, VN, 'Tổng nhận'], w: 8, so: true },
  { k: 'sl_nhan_sl', p: [TT, VN, 'Nhận SL'], w: 8, so: true },
  { k: 'sl_nhan_bs', p: [TT, VN, 'Tổng nhận BS'], w: 8, so: true },
  { k: 'nbs_kh', p: [TT, VN, 'NBS KH'], w: 7, so: true },
  { k: 'nbs_cty', p: [TT, VN, 'NBS CTY'], w: 7, so: true },
  { k: 'release', p: ['RELEASE'], w: 9, so: true },
  { k: 'in_tong', p: [SX, SLI, 'Tổng SL in'], w: 8, so: true },
  { k: 'in_sl', p: [SX, SLI, 'In SL'], w: 8, so: true },
  { k: 'in_bs', p: [SX, SLI, 'In BS'], w: 7, so: true },
  { k: 'in_bs_kh', p: [SX, SLI, 'SL In BS.KH'], w: 7, so: true },
  { k: 'in_bs_cty', p: [SX, SLI, 'SL In BS.CTY'], w: 7, so: true },
  { k: 'vai_hu', p: [SX, 'Vải hư'], w: 7, so: true },
  { k: 'dm', p: [SX, 'DM'], w: 6, so: true },
  { k: 'vai_thieu', p: [SX, 'Vải thiếu'], w: 7, so: true },
  { k: 'vai_du', p: [SX, 'Vải dư'], w: 7, so: true },
  { k: 'kiem', p: [K, 'SL Kiểm'], w: 8, so: true },
  { k: 'kcs_dat', p: [K, 'SL Đạt'], w: 8, so: true },
  { k: 'kd', p: [K, KD, 'Tổng KĐ'], w: 7, so: true },
  { k: 'kd_sua', p: [K, KD, 'Sửa'], w: 7, so: true },
  { k: 'kd_huy', p: [K, KD, 'Hủy'], w: 7, so: true },
  { k: 'k_thieu', p: [K, 'SL thiếu'], w: 7, so: true },
  { k: 'k_du', p: [K, 'SL dư'], w: 7, so: true },
  { k: 'sua_dat', p: [SH, 'Sửa đạt'], w: 7, so: true },
  { k: 'sua_huy', p: [SH, 'Sửa hủy'], w: 7, so: true },
  { k: 'tong_dat', p: [O, 'Tổng đạt'], w: 8, so: true },
  { k: 'tong_huy', p: [O, 'Tổng Hủy'], w: 7, so: true },
  { k: 'pt_kiem', p: [O, '% đạt sau kiểm'], w: 9, pt: true },
  { k: 'pt_sua', p: [O, '% đạt sau sửa'], w: 9, pt: true },
  { k: 'nhap_kho', p: ['NHẬP KHO'], w: 9, so: true },
  { k: 'trang_thai', p: ['TRẠNG THÁI'], w: 11 },
  { k: 'owner', p: ['OWNER XÁC NHẬN'], w: 10 },
  { k: 'qa', p: ['QA XÁC NHẬN'], w: 10 },
  { k: 'ghi_chu', p: ['GHI CHÚ'], w: 42, rem: '16rem' },
];
// % là tỷ lệ, không cộng ở dòng tổng (tính lại từ tổng).
export const tyLe = (r) => {
  r.pt_kiem = r.kiem ? r.kcs_dat / r.kiem : null;
  r.pt_sua = r.kiem ? r.tong_dat / r.kiem : null;
  return r;
};

// 1 dòng Excel của 1 phần in: `f` = dòng Danh sách finish, `p` = số theo phần (BE) — thiếu `p` thì chỉ còn số của danh sách.
export function dongPhanIn(f, p) {
  const t = p?.tong || {}; const ph = p?.phan || {};
  const r = {
    kh: [f.ten_khach_hang, f.nha_gia_cong ? `NGC ${f.nha_gia_cong}` : ''].filter(Boolean).join(' · '), don: f.ma_don_hang || '', ma: f.ma_hang || '', mau: f.mau_vai || '', kv: f.kich_vai || '',
    kp: f.kich_phim || '', code: f.ma_phan || '', sldh: so(f.so_luong_don_hang),
    sl_nhan: so(ph.sl_nhan), sl_nhan_sl: so(ph.sl_nhan_sl), sl_nhan_bs: so(ph.sl_nhan_bs), nbs_kh: so(ph.nbs_kh), nbs_cty: so(ph.nbs_cty),
    release: so(t.sl_release),
    in_tong: so(t.sl_in), in_sl: so(p?.tong_sl?.sl_in), in_bs: so(p?.tong_bs?.sl_in), in_bs_kh: so(ph.sl_in_bs_kh), in_bs_cty: so(ph.sl_in_bs_cty),
    vai_hu: so(t.sl_hu), dm: so(t.dm_test), vai_thieu: so(t.sl_thieu),
    vai_du: ph.vai_du == null ? null : so(ph.vai_du), // null = phần in 2 công đoạn (1 lá vải in 2 lần) — không tính
    kiem: so(t.sl_kiem), kcs_dat: so(t.sl_kcs_dat), kd: so(t.sl_kiem_hu), kd_sua: so(t.sl_sua), kd_huy: so(t.sl_huy_kcs),
    k_thieu: so(t.sl_kiem_thieu), k_du: so(t.sl_kiem_du), sua_dat: so(t.sl_sua_dat), sua_huy: so(t.sl_sua_huy),
    tong_dat: so(t.sl_kcs_dat) + so(t.sl_sua_dat), tong_huy: so(t.tong_huy),
    nhap_kho: so(f.sgiao),
    ngay_giao: f.han_giao_hang ? String(f.han_giao_hang).slice(0, 10).split('-').reverse().join('/') : '',
    trang_thai: f.finish === false ? 'CHƯA FINISH' : 'FINISH',
    owner: '', qa: '',
    ghi_chu: f.finish === false ? (f.ghi_chu || '') : (KIEU_FINISH[f.kieu_finish] || ''),
    _po: f.ma_don_hang || '', _ma: `${f.ma_don_hang || ''}|${f.ma_hang || ''}`, _phan: f.phan_in_id, _slnv: so(f.slnv),
  };
  return tyLe(r);
}

// Cột NGÀY GIAO (sheet Mục tiêu) chèn ngay sau NHẬP KHO.
const COT_MUC_TIEU = (() => {
  const i = COT.findIndex((c) => c.k === 'nhap_kho') + 1;
  return [...COT.slice(0, i), { k: 'ngay_giao', p: ['NGÀY GIAO'], w: 11 }, ...COT.slice(i)];
})();

const thin = { style: 'thin', color: { argb: 'FF000000' } };
const border = { top: thin, left: thin, bottom: thin, right: thin };
const giua = { horizontal: 'center', vertical: 'middle', wrapText: true };

// Khối tổng của 1 tập dòng (đếm phần in 1 lần).
export const tong = (ds) => {
  const pin = new Map(ds.map((r) => [r._phan, r]));
  return {
    tong_po: new Set(ds.map((r) => r._po).filter(Boolean)).size,
    tong_ma: new Set(ds.map((r) => r._ma)).size,
    phan: pin.size,
    sldh: [...pin.values()].reduce((a, r) => a + r.sldh, 0),
    slnv: [...pin.values()].reduce((a, r) => a + r._slnv, 0),
    sl_finish: ds.reduce((a, r) => a + r.nhap_kho, 0),
    sl_release: ds.reduce((a, r) => a + r.release, 0),
  };
};

// Vẽ 1 sheet: tiêu đề · khối tổng (`dongKhoi` = [[nhãn, số]]) · tiêu đề 3 tầng · dòng · Tổng cộng.
//   `khoi` = cột khối tổng [[nhãn, khóa]] · `tyLeTong` = tính lại cột % của dòng Tổng cộng (22/12/2026 — dùng chung mẫu DONE DELIVERY).
export const KHOI_FINISH = [['HẠNG MỤC', null], ['TỔNG PO', 'tong_po'], ['TỔNG MÃ', 'tong_ma'], ['PHẦN', 'phan'], ['SLĐH', 'sldh'],
  ['SLNV', 'slnv'], ['SL FINISH', 'sl_finish'], ['SL RELEASE', 'sl_release']];
const TRANG_THAI_DO = new Set(['FINISH', 'DONE DELIVERY']);
export function veSheet(wb, tenSheet, cot, rows, tieuDe, dongKhoi, { khoi = KHOI_FINISH, tyLeTong = tyLe } = {}) {
  const ws = wb.addWorksheet(tenSheet);
  ws.columns = cot.map((c) => ({ width: c.w }));
  const N = cot.length;
  const iCotS = (k) => cot.findIndex((c) => c.k === k) + 1;

  // Dòng 1 — tiêu đề.
  const t = ws.getCell(1, 1);
  t.value = tieuDe;
  t.font = { bold: true, size: 16 };
  ws.getRow(1).height = 26;

  // Dòng 3–6 — khối tổng (mỗi mục gộp 2 cột cho dễ đọc).
  const KHOI = khoi;
  const R0 = 3; const rCuoi = R0 + dongKhoi.length;
  const C0 = 2; // khối bắt đầu ở cột B
  KHOI.forEach(([nhan, k], j) => {
    const c = C0 + j * 2;
    ws.mergeCells(R0, c, R0, c + 1);
    const h = ws.getCell(R0, c);
    h.value = nhan; h.font = { bold: true, size: 10 }; h.alignment = giua;
    dongKhoi.forEach(([ten, v], i) => {
      const r = R0 + 1 + i;
      ws.mergeCells(r, c, r, c + 1);
      const o = ws.getCell(r, c);
      if (!k) { o.value = ten; o.font = { size: 10 }; o.alignment = { vertical: 'middle' }; } else {
        const x = v ? v[k] : null;
        o.value = x == null ? null : so(x);
        o.numFmt = SO; o.font = { bold: true, size: 12 }; o.alignment = giua;
      }
    });
    for (let r = R0; r <= rCuoi; r += 1) for (let x = c; x <= c + 1; x += 1) ws.getCell(r, x).border = border;
  });
  for (let r = R0; r <= rCuoi; r += 1) ws.getRow(r).height = 20;

  // Tiêu đề 3 tầng (sau khối tổng 1 dòng trống). Gộp ngang các cột liền nhau cùng nhóm ở tầng 1 / 2; ô lá gộp dọc tới tầng 3.
  const R = [rCuoi + 2, rCuoi + 3, rCuoi + 4];
  const oTieuDe = (r, c, v) => {
    const o = ws.getCell(r, c);
    o.value = v; o.font = { bold: true, size: 10 }; o.alignment = giua;
  };
  for (let tang = 0; tang < 3; tang += 1) {
    for (let i = 0; i < N;) {
      const c = cot[i];
      if (c.p.length - 1 === tang) {
        if (tang < 2) ws.mergeCells(R[tang], i + 1, R[2], i + 1);
        oTieuDe(R[tang], i + 1, c.p[tang]);
        i += 1;
      } else if (c.p.length - 1 > tang) {
        let j = i;
        const cung = (x) => x.p.length - 1 > tang && x.p.slice(0, tang + 1).join('|') === c.p.slice(0, tang + 1).join('|');
        while (j + 1 < N && cung(cot[j + 1])) j += 1;
        if (j > i) ws.mergeCells(R[tang], i + 1, R[tang], j + 1);
        oTieuDe(R[tang], i + 1, c.p[tang]);
        i = j + 1;
      } else i += 1;
    }
  }
  R.forEach((r) => { for (let c = 1; c <= N; c += 1) ws.getCell(r, c).border = border; });
  ws.getRow(R[0]).height = 20; ws.getRow(R[1]).height = 20; ws.getRow(R[2]).height = 34;
  ws.views = [{ state: 'frozen', xSplit: iCotS('code'), ySplit: R[2] }];

  // Dữ liệu.
  const trai = new Set(['kh', 'don', 'ma', 'mau', 'code', 'ghi_chu']);
  const veDong = (dong, dam) => dong.eachCell({ includeEmpty: true }, (o, j) => {
    const c = cot[j - 1];
    o.border = border;
    o.font = { size: 10, bold: !!dam };
    if (c.so) { o.numFmt = SO; o.alignment = { horizontal: 'right', vertical: 'middle' }; } else if (c.pt) {
      o.numFmt = PT; o.alignment = { horizontal: 'right', vertical: 'middle' };
    } else o.alignment = { vertical: 'middle', wrapText: true, horizontal: trai.has(c.k) ? 'left' : 'center' };
    if (c.k.startsWith('trang_thai') && o.value) {
      o.font = { size: 10, bold: true, color: { argb: TRANG_THAI_DO.has(o.value) ? 'FFFF0000' : 'FFC65911' } };
    }
  });
  rows.forEach((r, i) => {
    veDong(ws.addRow(cot.map((c) => (c.k === 'stt' ? i + 1 : (r[c.k] ?? (c.so || c.pt ? null : ''))))));
  });

  // Dòng "Tổng cộng": cộng mọi cột số (vải dư bỏ dòng null), % tính lại từ tổng.
  const t2 = {};
  cot.filter((c) => c.so).forEach((c) => { t2[c.k] = rows.reduce((a, r) => a + so(r[c.k]), 0); });
  tyLeTong(t2);
  const dt = ws.addRow(cot.map((c) => (c.so || c.pt ? t2[c.k] : '')));
  ws.mergeCells(dt.number, 1, dt.number, iCotS('code'));
  dt.getCell(1).value = 'Tổng cộng';
  veDong(dt, true);
  dt.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
  return ws;
}

// 3 hàng khối tổng của tờ Danh sách finish (Excel + bảng trên màn): MỤC TIÊU (khối mục tiêu của màn) · KẾT QUẢ (các dòng) ·
//   RELEASE (dòng đã có SL release). `rows` = dòng `dongPhanIn`.
export const khoiFinish = (rows, mucTieu, nhanKetQua = 'KẾT QUẢ FINISH') => [
  ['MỤC TIÊU FINISH', mucTieu ? { ...mucTieu, sl_finish: null, sl_release: null } : null],
  [nhanKetQua, tong(rows)],
  ['RELEASE', { ...tong(rows.filter((r) => r.release > 0)), sl_finish: null }],
];

/**
 * @param {Array} items    dòng Danh sách finish đang xem (thứ tự giữ nguyên)
 * @param {Array} theoPhan kết quả BE theo phần (`GET /finish/theo-phan` hoặc `POST /finish/theo-dot {gon}`)
 * @param {object} o       { tieuDe, mucTieu: { tong_po, tong_ma, phan, sldh, slnv }, nhanKetQua, fileName, ngay,
 *                           mucTieuDs: { items, theoPhan, tieuDe } — có thì thêm sheet "Mục tiêu finish" }
 */
export default async function exportFinishPhanExcel(items, theoPhan, {
  tieuDe = 'DANH SÁCH FINISH', mucTieu = null, nhanKetQua = 'KẾT QUẢ FINISH', fileName = 'danh-sach-finish', ngay = '', mucTieuDs = null,
} = {}) {
  const ExcelJS = await taiExcelJs();
  const theoId = new Map((theoPhan || []).map((p) => [String(p.phan_in_id), p]));
  const rows = (items || []).map((f) => dongPhanIn(f, theoId.get(String(f.phan_in_id))));

  const wb = new ExcelJS.Workbook();
  veSheet(wb, 'Danh sách finish', COT, rows, tieuDe, khoiFinish(rows, mucTieu, nhanKetQua));

  if (mucTieuDs) {
    const idMt = new Map((mucTieuDs.theoPhan || []).map((p) => [String(p.phan_in_id), p]));
    const mt = (mucTieuDs.items || []).map((f) => dongPhanIn(f, idMt.get(String(f.phan_in_id))));
    const daF = mt.filter((r) => r.trang_thai === 'FINISH');
    veSheet(wb, 'Mục tiêu finish', COT_MUC_TIEU, mt, mucTieuDs.tieuDe || 'MỤC TIÊU FINISH', [
      ['MỤC TIÊU FINISH', { ...tong(mt), sl_finish: null }],
      ['ĐÃ FINISH', tong(daF)],
      ['CHƯA FINISH', { ...tong(mt.filter((r) => r.trang_thai !== 'FINISH')), sl_finish: null }],
    ]);
  }

  await taiXuong(wb, `${fileName}${ngay ? `-${ngay}` : ''}.xlsx`);
}

export async function taiXuong(wb, ten) {
  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = ten;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
