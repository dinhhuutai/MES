import { taiExcelJs } from '../../../utils/excelJs';

// ĐỌC FILE "Mẫu số dư công nợ đầu 2027" ⇒ thân gửi `POST /tai-chinh/so-du-dau` (thứ tự ô ở BE `soDuDau.docBody`). Chỉ đọc ô người điền,
//   không đọc cột công thức (Còn nợ, Kiểm tra…). Kiểm từng dòng nằm ở máy chủ.
const hai = (n) => String(n).padStart(2, '0');

const giaTri = (o) => {
  let v = o.value;
  if (v && typeof v === 'object' && !(v instanceof Date)) {
    if (v.richText) v = v.richText.map((x) => x.text).join('');
    else if ('result' in v) v = v.result;
    else if ('text' in v) v = v.text;
    else v = '';
  }
  return v == null ? '' : v;
};
// Ngày trong Excel là số, exceljs trả Date theo UTC ⇒ đọc bằng getUTC*. Chữ thì nhận ngày/tháng/năm.
const ngay = (v) => {
  if (v instanceof Date) return `${v.getUTCFullYear()}-${hai(v.getUTCMonth() + 1)}-${hai(v.getUTCDate())}`;
  const m = String(v).trim().match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  return m ? `${m[3]}-${hai(m[2])}-${hai(m[1])}` : String(v).trim();
};
const chu = (v) => (v instanceof Date ? ngay(v) : String(v).trim());
// Số gõ dạng chữ "62.400.000" / "62,400,000" ⇒ số. Không đọc được ⇒ gửi 'sai' để máy chủ báo đúng dòng.
const so = (v) => {
  if (v === '' || typeof v === 'number') return v;
  const s = String(v).trim();
  const n = /^\d{1,3}([.,]\d{3})+$/.test(s) ? Number(s.replace(/[.,]/g, '')) : Number(s.replace(',', '.'));
  return Number.isNaN(n) ? 'sai' : n;
};

export default async function docFileSoDu(file) {
  const ExcelJS = await taiExcelJs();
  const wb = new ExcelJS.Workbook();
  try { await wb.xlsx.load(await file.arrayBuffer()); } catch { throw new Error('Không đọc được file, mở bằng Excel lưu lại dạng .xlsx rồi chọn lại'); }
  // Dòng tính là có dữ liệu khi 1 trong các cột `nhap` có chữ (cột chọn sẵn Đơn vị / Loại nợ không tính).
  const doc = (ten, nhap, them = []) => {
    const ws = wb.worksheets.find((x) => x.name.normalize('NFC').trim() === ten);
    if (!ws) throw new Error(`File không có tab "${ten}"`);
    if (!/mã khách/i.test(chu(giaTri(ws.getCell('A1'))).normalize('NFC'))) throw new Error(`Tab "${ten}" không đúng mẫu: ô A1 phải là Mã khách`);
    const ra = [];
    ws.eachRow((row, d) => {
      if (d === 1) return;
      const o = Object.fromEntries([...nhap, ...them].map((c) => [c, giaTri(row.getCell(c))]));
      if (nhap.some((c) => String(o[c]).trim() !== '')) ra.push({ d, ...o });
    });
    return ra;
  };
  return {
    khach: doc('Khách hàng', ['A'], ['B', 'G']).map((r) => [r.d, chu(r.A), so(r.G), so(r.B)]),
    no: doc('Hóa đơn còn nợ', ['A', 'B', 'C', 'D', 'E', 'H'], ['I', 'J', 'K'])
      .map((r) => [r.d, chu(r.A), chu(r.B), chu(r.C), so(r.D), so(r.E), ngay(r.H), chu(r.I), chu(r.J), chu(r.K)]),
    ung: doc('Tiền ứng trước', ['A', 'B', 'C', 'D', 'E'], ['G']).map((r) => [r.d, chu(r.A), ngay(r.B), chu(r.C), so(r.D), chu(r.E), chu(r.G)]),
  };
}
