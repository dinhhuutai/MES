import TimeSelect from '../../../components/common/TimeSelect';
import { Input } from '../../../components/common/controls';
import { ngayLocalISO } from '../../../utils/format';

// NGỪNG CHUYỀN — NGÀY + GIỜ nhập tay (RunPanel + RunNhieuPanel dùng chung).
// Có ô NGÀY để hệ thống KHÔNG tự đoán "hôm qua / qua đêm" nữa: giờ ghép đúng ngày người dùng chọn,
// kết thúc TRƯỚC bắt đầu ⇒ báo ngay, không gửi (chỉ là ghi nhận — mốc nào cũng lưu được, 21/12/2026). Luật y hệt ở BE
//   (`production.service` `kiemMocNgung`).
// Giờ bỏ trống = bây giờ (bắt đầu / hoạt động lại) hoặc = chưa xong (kết thúc lúc tạo) ⇒ ngày đi kèm bị bỏ qua.

export const homNayISO = () => ngayLocalISO(new Date());

// Mốc giờ VN cố định (+07:00) — khớp cách BE ghép, không phụ thuộc múi giờ máy.
const moc = (ngay, gio) => (ngay && gio ? new Date(`${ngay}T${gio}:00+07:00`) : null);
const hienMoc = (d) => new Date(d).toLocaleString('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric', hour12: false,
});
const hienNgay = (iso) => (iso ? iso.split('-').reverse().join('/') : '');

// Trả câu lỗi ('' = hợp lệ).
//   · Lúc TẠO lần ngừng: { ngayBd, gioBd, ngayKt, gioKt }.
//   · Lúc HOẠT ĐỘNG LẠI: { ngayKt, gioKt, mocBd } — `mocBd` = tg_bd_ngung đã ghi.
export function loiMocNgung({ ngayBd, gioBd, ngayKt, gioKt, mocBd, coBatDau = true }) {
  const homNay = homNayISO();
  if (coBatDau && !ngayBd) return 'Chọn ngày bắt đầu';
  if (coBatDau && !gioBd && ngayBd !== homNay) return `Chọn giờ bắt đầu cho ngày ${hienNgay(ngayBd)} (giờ trống chỉ dùng cho hôm nay = bây giờ)`;
  if (!gioKt) {
    if (!coBatDau && ngayKt && ngayKt !== homNay) return `Chọn giờ hoạt động lại cho ngày ${hienNgay(ngayKt)} (giờ trống chỉ dùng cho hôm nay = bây giờ)`;
    return '';
  }
  if (!ngayKt) return coBatDau ? 'Chọn ngày kết thúc' : 'Chọn ngày hoạt động lại';
  const kt = moc(ngayKt, gioKt);
  const bd = coBatDau ? (moc(ngayBd, gioBd) || new Date()) : (mocBd ? new Date(mocBd) : null);
  if (bd && kt.getTime() < bd.getTime()) {
    const nhanKt = coBatDau ? 'kết thúc' : 'hoạt động lại';
    const nhanBd = coBatDau && !gioBd ? `${hienMoc(bd)} — giờ bắt đầu trống = bây giờ` : hienMoc(bd);
    return `Ngày giờ ${nhanKt} (${hienMoc(kt)}) đang TRƯỚC ngày giờ bắt đầu ngừng (${nhanBd}) — kiểm lại ngày / giờ`;
  }
  return '';
}

// 1 cột "Ngày … / Giờ …" (ngày trên, giờ dưới) — đặt 2 cột cạnh nhau cho Bắt đầu | Kết thúc.
export function MocNgayGio({ nhan, ngay, gio, onNgay, onGio, goiYGio }) {
  return (
    <div className="space-y-1.5">
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-ink-soft">Ngày {nhan}</span>
        <Input type="date" className="w-full" value={ngay} onChange={(e) => onNgay(e.target.value)} />
      </label>
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-ink-soft">Giờ {nhan}{goiYGio ? ` (${goiYGio})` : ''}</span>
        <TimeSelect value={gio} onChange={onGio} minuteStep={1} />
      </label>
    </div>
  );
}
