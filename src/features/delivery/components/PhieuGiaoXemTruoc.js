import { useEffect, useRef, useState } from 'react';
import Spinner from '../../../components/common/Spinner';
import { htmlPhieuGiaoXem } from '../utils/printPhieuGiao';

// ─────────────────────────────────────────────────────────────────────────────
// XEM TRƯỚC PHIẾU GIAO ĐÚNG NHƯ LÚC IN — modal *In phiếu giao* (lập mới + in lại).
//
// ⚠⚠ DỰNG BẰNG CHÍNH ĐƯỜNG IN (`htmlPhieuGiaoXem` → mẫu đã gắn / bố cục cứng), như `TemInPreview` của tem:
//   viết bộ dựng riêng cho màn xem là sớm muộn "xem một kiểu, in một kiểu".
// ⚠⚠ <iframe srcDoc>, KHÔNG nhúng thẳng: Tailwind preflight của app đè bố cục phiếu; vòng thu chữ của mẫu chỉ đo đúng
//   trong tài liệu riêng.
// Tờ dựng ở kích thước THẬT (mm) rồi `transform: scale` cho vừa bề ngang khung ⇒ chữ co theo khung, kết quả thu chữ không
//   đổi. Chiều cao = đo tài liệu sau khi nạp (phiếu nhiều tờ thì dài ra, khung ngoài tự cuộn).
// `gh` = dữ liệu phiếu dạng `getGiaoHang` (lập mới: `xemTruocPhieuGiao`). Đổi liên tục (gõ ô Giao hàng tại / KLG) ⇒ chờ
//   ngớt tay mới dựng lại.
// ─────────────────────────────────────────────────────────────────────────────

const PX_MM = 96 / 25.4;
const CHO_GO_MS = 350;

export default function PhieuGiaoXemTruoc({ gh, gop, nguoiIn }) {
  const [ket, setKet] = useState(null); // { html, theoMau, rongMm, caoMm }
  const [loi, setLoi] = useState(null);
  const [dangDung, setDangDung] = useState(true);
  const [rongKhung, setRongKhung] = useState(0);
  const [caoTo, setCaoTo] = useState(0); // px ở tỉ lệ 1
  const khung = useRef(null);
  const ifr = useRef(null);

  useEffect(() => {
    if (!gh) return undefined;
    let huy = false;
    setDangDung(true);
    const hen = setTimeout(() => {
      htmlPhieuGiaoXem(gh, { gop, nguoiIn })
        .then((k) => { if (!huy) { setCaoTo(0); setKet(k); setLoi(null); } })
        .catch((e) => { if (!huy) setLoi(e.message || 'Không dựng được bản xem trước'); })
        .finally(() => { if (!huy) setDangDung(false); });
    }, CHO_GO_MS);
    return () => { huy = true; clearTimeout(hen); };
  }, [gh, gop, nguoiIn]);

  useEffect(() => {
    const o = khung.current;
    if (!o || typeof ResizeObserver === 'undefined') return undefined;
    const q = new ResizeObserver(() => setRongKhung(o.clientWidth));
    q.observe(o);
    return () => q.disconnect();
  }, []);

  // Đo chiều cao tài liệu: lúc nạp + sau khi mẫu chạy vòng thu chữ / ảnh QR xong.
  const doCao = () => {
    const d = ifr.current && ifr.current.contentDocument;
    if (d && d.documentElement) setCaoTo(Math.max(d.documentElement.scrollHeight, d.body ? d.body.scrollHeight : 0));
  };
  const onLoad = () => { doCao(); setTimeout(doCao, 250); };

  const rongPx = ket ? ket.rongMm * PX_MM : 794;
  const tiLe = rongKhung > 0 ? Math.min(1.4, (rongKhung - 2) / rongPx) : 0;
  const cao = Math.max(caoTo, ket ? ket.caoMm * PX_MM : 0);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="mb-1.5 flex shrink-0 items-center justify-between gap-2 text-xs text-ink-soft">
        <span className="font-medium text-ink">Xem trước phiếu</span>
        {ket && <span>{ket.theoMau ? 'Theo mẫu ở Hệ thống → Thiết kế phiếu' : 'Bố cục mặc định (chưa gắn mẫu)'}</span>}
      </div>
      <div ref={khung} className="relative min-h-0 flex-1 overflow-y-auto overflow-x-hidden rounded-control bg-surface-muted p-px">
        {loi ? (
          <div className="m-3 rounded-control border border-danger/40 bg-danger/5 p-3 text-sm text-danger">{loi}</div>
        ) : (
          <div className="relative mx-auto bg-white shadow-sm ring-1 ring-line" style={{ width: rongPx * tiLe, height: cao * tiLe }}>
            {dangDung && (
              <div className="absolute inset-0 z-10 flex items-start justify-center bg-white/70 pt-16"><Spinner size={22} /></div>
            )}
            {ket && tiLe > 0 && (
              <iframe ref={ifr} title="Xem trước phiếu giao" srcDoc={ket.html} scrolling="no" onLoad={onLoad}
                style={{ width: `${ket.rongMm}mm`, height: cao, border: 0, transform: `scale(${tiLe})`, transformOrigin: 'top left' }} />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
