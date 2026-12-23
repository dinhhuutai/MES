// ─────────────────────────────────────────────────────────────────────────────
// ĐỌC FILE "CHECK LIST SALE THLA" (23/12/2026) ⇒ số cho 3 nhóm OPEN của phòng Bán hàng ở mục 2.1 Báo cáo điều phối:
//   Chờ in mẫu · Chờ khách hàng duyệt mẫu · Chờ thông tin (cột TRẠNG THÁI của sheet ĐH).
// File Sale là nguồn DUY NHẤT của 3 nhóm này (MES không có khái niệm chờ mẫu / chờ thông tin khách) ⇒ đếm thẳng từ file, KHÔNG đối
//   chiếu đợt vải MES. Dòng lặp cùng CODE ĐƠN chỉ tính 1 lần (file xưởng hay chép trùng cả khối dòng).
// Đơn = số Đơn hàng · Mã = Đơn × Mã hàng · Phần = CODE ĐƠN · SL = Σ Số lượng ĐH; "Nhận xét" tách theo số ngày từ Ngày đơn hàng.
// Tìm cột theo TIÊU ĐỀ (dòng có đủ CODE ĐƠN + TRẠNG THÁI), không theo vị trí ⇒ file thêm / bớt cột vẫn đọc được.
// ─────────────────────────────────────────────────────────────────────────────
import { taiExcelJs } from '../../../utils/excelJs';
import { ngayLocalISO } from '../../../utils/format';

const boDau = (v) => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
  .toUpperCase().replace(/\s+/g, ' ').trim();

// Giá trị thật của ô exceljs (công thức ⇒ kết quả đã tính, chữ nhiều kiểu ⇒ ghép lại).
function gt(o) {
  const v = o ? o.value : null;
  if (v == null || v instanceof Date || typeof v !== 'object') return v;
  if (v.richText) return v.richText.map((x) => x.text).join('');
  if ('result' in v) return v.result;
  if ('text' in v) return v.text;
  return null;
}
const chu = (o) => String(gt(o) ?? '').replace(/\s+/g, ' ').trim();

const COT = {
  ngay: ['NGAY DON HANG'], code: ['CODE DON'], don: ['DON HANG'], ma: ['MA HANG'], mau: ['MAU VAI'], kich_vai: ['KICH VAI'],
  kich_phim: ['KICH FILM', 'KICH PHIM'], sl: ['SO LUONG DH', 'SO LUONG DON HANG'], ghi_chu: ['GHI CHU'], trang_thai: ['TRANG THAI'],
};
export const NHOM_SALE = ['CHO_IN_MAU', 'CHO_DUYET_MAU', 'CHO_THONG_TIN'];
function nhomCua(trangThai) {
  const t = boDau(trangThai);
  if (/^CHO IN MAU/.test(t)) return 'CHO_IN_MAU';
  if (/^CHO .*DUYET MAU/.test(t)) return 'CHO_DUYET_MAU';
  if (/^CHO THONG TIN/.test(t)) return 'CHO_THONG_TIN';
  return null;
}

// Dòng tiêu đề + vị trí cột của 1 sheet (dò 15 dòng đầu, lấy dòng khớp nhiều cột nhất); null = không phải sheet chi tiết.
function timCot(ws) {
  let tot = null;
  for (let i = 1; i <= Math.min(15, ws.rowCount); i += 1) {
    const cot = {};
    ws.getRow(i).eachCell((o, c) => {
      const t = boDau(chu(o));
      Object.entries(COT).forEach(([k, ds]) => { if (!cot[k] && ds.some((x) => t.startsWith(x))) cot[k] = c; });
    });
    const n = Object.keys(cot).length;
    if (cot.code && cot.trang_thai && cot.sl && (!tot || n >= tot.n)) tot = { dong: i, cot, n };
  }
  return tot;
}

const soCua = (v) => (typeof v === 'number' ? v : Number(String(v ?? '').replace(/[^\d.-]/g, '')) || 0);
// Ngày trong Excel (exceljs trả Date theo UTC) hoặc chữ dd/mm/yyyy ⇒ 'YYYY-MM-DD'.
function ngayISO(v) {
  if (v instanceof Date && !Number.isNaN(v.getTime())) return `${v.getUTCFullYear()}-${String(v.getUTCMonth() + 1).padStart(2, '0')}-${String(v.getUTCDate()).padStart(2, '0')}`;
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/.exec(String(v ?? '').trim());
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  const n = /^(\d{4}-\d{2}-\d{2})/.exec(String(v ?? ''));
  return n ? n[1] : null;
}
const dem = (ds) => ({
  don: new Set(ds.map((d) => d.don)).size, ma: new Set(ds.map((d) => `${d.don}|${d.ma}`)).size, phan: ds.length,
  sl: ds.reduce((a, d) => a + d.sl, 0),
});

/** @returns {Promise<{ten_file, luc, bo_trung, nhom: {[ma]: {don, ma, phan, sl, theo_ngay}}}>} ném Error (tiếng Việt) khi file không đúng mẫu. */
export async function docFileSale(file, ngay) {
  const ExcelJS = await taiExcelJs();
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(await file.arrayBuffer(), {
      ignoreNodes: ['dataValidations', 'conditionalFormatting', 'hyperlinks', 'drawing', 'extLst', 'picture', 'tableParts'],
    });
  } catch (e) {
    throw new Error('Không mở được file — cần file Excel .xlsx (không đặt mật khẩu)');
  }
  // Nhiều sheet cùng dạng ⇒ ưu tiên sheet "ĐH", rồi sheet không ẩn.
  const ds = wb.worksheets.map((ws) => ({ ws, h: timCot(ws) })).filter((x) => x.h);
  const chon = ds.find((x) => boDau(x.ws.name) === 'DH') || ds.find((x) => x.ws.state === 'visible') || ds[0];
  if (!chon) throw new Error('Không thấy sheet có cột CODE ĐƠN + TRẠNG THÁI + Số lượng ĐH — chọn đúng file CHECK LIST SALE');
  const { ws, h: { dong, cot } } = chon;
  const theo = Object.fromEntries(NHOM_SALE.map((k) => [k, new Map()]));
  let boTrung = 0;
  ws.eachRow((r, i) => {
    if (i <= dong) return;
    const nhom = nhomCua(chu(r.getCell(cot.trang_thai)));
    if (!nhom) return;
    const o = (k) => (cot[k] ? chu(r.getCell(cot[k])) : '');
    const code = o('code');
    if (!code && !o('don')) return;
    const khoa = code || ['don', 'ma', 'mau', 'kich_vai', 'kich_phim'].map(o).join('|');
    if (theo[nhom].has(khoa)) { boTrung += 1; return; }
    theo[nhom].set(khoa, { don: o('don'), ma: o('ma'), sl: soCua(gt(r.getCell(cot.sl))), ghi_chu: o('ghi_chu'), ngay: cot.ngay ? ngayISO(gt(r.getCell(cot.ngay))) : null });
  });
  const moc = Date.parse(`${ngay}T00:00:00Z`);
  const nhom = Object.fromEntries(NHOM_SALE.map((k) => {
    const rows = [...theo[k].values()];
    const ngayMap = new Map();
    rows.forEach((d) => {
      const n = d.ngay ? Math.round((moc - Date.parse(`${d.ngay}T00:00:00Z`)) / 86400000) : null;
      if (!ngayMap.has(n)) ngayMap.set(n, []);
      ngayMap.get(n).push(d);
    });
    const theoNgay = [...ngayMap.entries()].sort((a, b) => (b[0] ?? -1) - (a[0] ?? -1)).map(([n, x]) => ({
      so_ngay: n, ...dem(x), nguyen_nhan: [...new Set(x.map((d) => d.ghi_chu).filter(Boolean))].join('; ').slice(0, 300),
    }));
    return [k, { ...dem(rows), theo_ngay: theoNgay }];
  }));
  return { ten_file: String(file.name || '').slice(0, 120), luc: ngayLocalISO(new Date()), bo_trung: boTrung, nhom };
}
