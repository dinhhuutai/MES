import { useEffect, useState } from 'react';
import { Input } from '../../../../components/common/controls';
import { fmtNum } from '../../../../utils/format';
import { ngayNgan, thuCua } from '../../utils/xepLich';

// Ô "SL MỖI NGÀY" của phần in × công đoạn (14/12/2026): gõ 100 ⇒ lịch tự xếp mỗi ngày đúng 100 tới khi hết SL. Lưu ngay khi rời ô / Enter.
//   `khoa` = [khoa_ngay, …] (set in chung ⇒ gán cho cả set) · `tienDo` = kq.theoNgay[id việc] (ngày dự kiến xong).
export default function MoiNgay({ ten = 'SL mỗi ngày', khoa, value, tienDo, onLuu, disabled, dangLuu }) {
  const [v, setV] = useState(value ? String(value) : '');
  useEffect(() => { setV(value ? String(value) : ''); }, [value, khoa.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const chot = () => {
    const n = Math.round(Number(v));
    if (v.trim() === '') { if (value) onLuu(khoa, null); } else if (n > 0 && n !== value) onLuu(khoa, n); else setV(value ? String(value) : '');
  };
  return (
    <div className={`rounded-control border px-3 py-2 ${value ? 'border-primary/40 bg-primary-wash/50' : 'border-line'}`}>
      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1 text-sm font-medium text-ink">{ten}</span>
        {value > 0 && !disabled && <button type="button" disabled={dangLuu} onClick={() => onLuu(khoa, null)} className="px-1 py-1 text-xs font-medium text-ink-soft hover:text-danger">Bỏ</button>}
        <Input type="number" min="1" inputMode="numeric" enterKeyHint="done" value={v} disabled={disabled || dangLuu} placeholder="Chưa gán" aria-label={ten}
          onChange={(e) => setV(e.target.value)} onBlur={chot} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
          className="!h-10 !w-28 bg-surface !px-2.5 text-right font-semibold tabular-nums lg:!h-9" />
      </div>
      {value > 0 && tienDo && (
        <p className={`mt-1 text-xs ${tienDo.tre ? 'font-medium text-danger' : 'text-ink-soft'}`}>
          {fmtNum(value)} mỗi ngày · xong {thuCua(tienDo.xong)} {ngayNgan(tienDo.xong)}{tienDo.tre ? ' — trễ hạn giao' : ''}
        </p>
      )}
    </div>
  );
}
