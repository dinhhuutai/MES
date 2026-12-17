import { fmtNum } from '../../../utils/format';
import { klgSo } from '../utils/printPhieuGiao';

// ─────────────────────────────────────────────────────────────────────────────
// NHẬP KÝ / KLG (kg / pcs) HÀNG RCS trong modal In phiếu giao — DÙNG CHUNG cho mọi đường in (trang Giao hàng: lập mới + in lại;
//   khung chi tiết phiếu `GiaoHangPanel`: in lại). Cột "Ký" trên mẫu phiếu = trường `klg`.
//   · Ô CHUNG (17/12/2026, người dùng: "ô ký đó nhập 1 lần cho nhiều dòng"): gõ 1 lần ⇒ điền MỌI dòng RCS; mọi dòng cùng số ⇒ ô
//     hiện số đó, khác nhau ⇒ trống + gợi ý "Nhiều giá trị".
//   · Bảng từng dòng: xem Tổng TL (KG) = SL × KLG, sửa riêng dòng khác số.
// `dong` = [{ key, ma, maHang, sl }] · `klgMap` = { [key]: chuỗi đang gõ } · `setKlgMap` = setState.
// ─────────────────────────────────────────────────────────────────────────────
export default function KlgRcsNhap({ dong, klgMap, setKlgMap }) {
  if (!dong || !dong.length) return null;
  const ds = [...new Set(dong.map((d) => String(klgMap[d.key] ?? '').trim()))];
  const chung = ds.length === 1 ? ds[0] : '';
  const datChung = (v) => setKlgMap((m) => ({ ...m, ...Object.fromEntries(dong.map((d) => [d.key, v])) }));
  return (
    <div className="mt-3">
      <div className="mb-1 text-sm font-medium text-ink">Hàng RCS — Ký / KLG (kg / pcs)</div>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <input inputMode="decimal" value={chung} onChange={(e) => datChung(e.target.value)}
          placeholder={ds.length > 1 ? 'Nhiều giá trị' : '0.000'}
          className="h-9 w-32 rounded-input border border-line bg-surface px-2 text-right text-base outline-none focus:border-primary md:text-sm" />
        <span className="text-xs text-ink-soft">
          Nhập 1 lần cho cả {fmtNum(dong.length)} dòng RCS — dòng nào khác số thì sửa riêng ở bảng dưới.
        </span>
      </div>
      <p className="mb-2 text-xs text-ink-soft">Phiếu sẽ có thêm cột <b>KLG</b> và <b>Tổng TL (KG)</b> = SL × KLG. Bỏ trống thì ô để trống.</p>
      <div className="max-h-64 overflow-auto rounded-control border border-line">
        <table className="w-full text-sm">
          <thead className="bg-surface-muted text-xs text-ink-soft">
            <tr><th className="px-2 py-1 text-left">Mã tem</th><th className="px-2 py-1 text-left">Mã hàng</th>
              <th className="px-2 py-1 text-right">SL</th><th className="px-2 py-1 text-right">KLG</th>
              <th className="px-2 py-1 text-right">Tổng TL (KG)</th></tr>
          </thead>
          <tbody>
            {dong.map((d) => {
              const k = klgSo(klgMap[d.key]);
              return (
                <tr key={d.key} className="border-t border-line">
                  <td className="px-2 py-1 font-mono text-xs">{d.ma}</td>
                  <td className="px-2 py-1">{d.maHang}</td>
                  <td className="px-2 py-1 text-right">{fmtNum(d.sl)}</td>
                  <td className="px-2 py-1 text-right">
                    <input inputMode="decimal" value={klgMap[d.key] ?? ''} placeholder="0.000"
                      onChange={(e) => setKlgMap((m) => ({ ...m, [d.key]: e.target.value }))}
                      className="h-8 w-24 rounded-input border border-line bg-surface px-2 text-right text-base outline-none focus:border-primary md:text-sm" />
                  </td>
                  <td className="px-2 py-1 text-right">
                    {k != null ? (Math.round(d.sl * k * 1000) / 1000).toLocaleString('vi-VN') : '—'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
