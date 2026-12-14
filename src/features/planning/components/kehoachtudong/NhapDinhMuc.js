import { useState } from 'react';
import Button from '../../../../components/common/Button';
import { Input } from '../../../../components/common/controls';
import { fmtNum } from '../../../../utils/format';

// Nhập định mức của 1 HSKT: chạy máy nào · mấy vòng tháo · mấy vải trên 1 mâm ⇒ SP / giờ (gương BE `utils/dinhMucMay.tinhSpGio`).
export const spGio = (m, vong, vai) => (m.mam > 0 && m.phut_vong > 0 && vong > 0 && vai > 0 ? Math.floor((m.mam * vai * 60) / m.phut_vong / vong) : 0);
export const tenNhomMay = (n) => (n.length > 1 ? `${n[0]}–${n[n.length - 1]}` : n[0]);

export default function NhapDinhMuc({ may, nhomMay, banDau, onLuu, onHuy, dangLuu }) {
  const [chon, setChon] = useState(() => (banDau && banDau.may) || []);
  const [vong, setVong] = useState((banDau && banDau.vong) || '');
  const [vai, setVai] = useState((banDau && banDau.vai) || '');
  const coMay = new Set(may.map((m) => m.ma));
  const nhom = nhomMay.map((n) => n.filter((m) => coMay.has(m))).filter((n) => n.length);
  const doi = (n) => setChon((c) => (n.every((m) => c.includes(m)) ? c.filter((m) => !n.includes(m)) : [...new Set([...c, ...n])]));
  const ketQua = nhom.filter((n) => n.some((m) => chon.includes(m)))
    .map((n) => ({ n, sp: spGio(may.find((m) => m.ma === n[0]), Number(vong), Number(vai)) })).filter((x) => x.sp > 0);
  return (
    <div className="rounded-control border border-line bg-surface-muted/50 p-2.5">
      <div className="flex flex-wrap gap-1.5">
        {nhom.map((n) => {
          const on = n.every((m) => chon.includes(m));
          return (
            <button key={n[0]} type="button" onClick={() => doi(n)}
              className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${on ? 'border-primary bg-primary text-white' : 'border-line bg-surface text-ink-soft hover:border-primary'}`}>
              {tenNhomMay(n)}
            </button>
          );
        })}
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <label className="text-xs text-ink-soft">Vòng tháo
          <Input type="number" min="1" inputMode="numeric" value={vong} onChange={(e) => setVong(e.target.value)} className="mt-0.5 !h-9 !px-2.5 tabular-nums" />
        </label>
        <label className="text-xs text-ink-soft">Vải / mâm
          <Input type="number" min="1" inputMode="numeric" value={vai} onChange={(e) => setVai(e.target.value)} className="mt-0.5 !h-9 !px-2.5 tabular-nums" />
        </label>
      </div>
      <div className="mt-2 flex items-center justify-between gap-2">
        <span className="min-w-0 text-xs text-ink">{ketQua.map((x) => `${tenNhomMay(x.n)}: ${fmtNum(x.sp)}/giờ`).join(' · ')}</span>
        <span className="flex shrink-0 gap-1.5">
          {onHuy && <Button chiXemOk variant="ghost" onClick={onHuy} className="!px-3 !py-1.5">Hủy</Button>}
          <Button disabled={!ketQua.length} loading={dangLuu} onClick={() => onLuu({ may: chon, vong: Number(vong), vai: Number(vai) })} className="!px-3 !py-1.5">Lưu</Button>
        </span>
      </div>
    </div>
  );
}
