// Định dạng dùng chung của Theo dõi PO · modal KPI · Thời gian trạm. Cột + luật gộp của bảng Theo dõi PO: `bangPo.js`.

// Ô % rỗng hiện `0%`.
export const fmtPt = (v) => (v === null || v === undefined ? '0%' : `${Math.round(v * 10) / 10}%`);

const so = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

// Số phút → "2n 3g 15p" cho dễ đọc (lead time hay lên tới hàng nghìn phút).
export function fmtPhut(v) {
  const n = Math.max(0, Math.round(so(v)));
  if (!n) return '0p';
  const ngay = Math.floor(n / 1440);
  const gio = Math.floor((n % 1440) / 60);
  const phut = n % 60;
  return [ngay ? `${ngay}n` : '', gio ? `${gio}g` : '', phut || (!ngay && !gio) ? `${phut}p` : '']
    .filter(Boolean).join(' ');
}
