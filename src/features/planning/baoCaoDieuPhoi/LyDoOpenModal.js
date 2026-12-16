import { useEffect, useMemo, useState } from 'react';
import Modal from '../../../components/common/Modal';
import Button from '../../../components/common/Button';
import { Field, Select, Input } from '../../../components/common/controls';
import { so } from './moHinh';

// ─────────────────────────────────────────────────────────────────────────────
// GẮN LÝ DO OPEN CHO ĐỢT VẢI (16/12/2026) — mục 2.1 Báo cáo điều phối. Kế hoạch chọn lý do MES không tự biết (Chờ in mẫu /
//   khách duyệt mẫu / thông tin / khác) cho các đợt đang OPEN; lý do gắn tay THẮNG nhóm tự tính (thiếu Film/Khuôn/Mực, chờ QC).
//   Lý do trống = bỏ ⇒ đợt về nhóm tự tính. Đợt rời OPEN thì lý do tự hết tác dụng. BE `PUT /bao-cao-dieu-phoi/ly-do-open`.
// ─────────────────────────────────────────────────────────────────────────────
const boDau = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

export default function LyDoOpenModal({ open, onClose, dsOpen = [], lyDoDs = [], onLuu, dangLuu }) {
  const [tim, setTim] = useState('');
  const [chon, setChon] = useState(() => new Set());
  const [lyDo, setLyDo] = useState('');
  const [ghiChu, setGhiChu] = useState('');
  useEffect(() => { if (open) { setChon(new Set()); setTim(''); setLyDo(''); setGhiChu(''); } }, [open]);

  const tenLyDo = useMemo(() => new Map(lyDoDs.map((l) => [l.ma, l.ten])), [lyDoDs]);
  const loc = useMemo(() => {
    const q = boDau(tim.trim());
    if (!q) return dsOpen;
    return dsOpen.filter((d) => boDau([d.po, d.ma_hang, d.ma_phan, d.mau_vai, d.ma_dot, d.khach, d.nhom_tu_dong, tenLyDo.get(d.ly_do), d.ghi_chu].join(' ')).includes(q));
  }, [dsOpen, tim, tenLyDo]);
  const hetChon = loc.length > 0 && loc.every((d) => chon.has(d.dot_id));
  const doiTatCa = () => setChon((cu) => {
    const m = new Set(cu);
    loc.forEach((d) => (hetChon ? m.delete(d.dot_id) : m.add(d.dot_id)));
    return m;
  });
  const doi1 = (id) => setChon((cu) => { const m = new Set(cu); if (m.has(id)) m.delete(id); else m.add(id); return m; });
  const thieuGhiChu = lyDo === 'KHAC' && !ghiChu.trim();

  return (
    <Modal open={open} onClose={onClose} size="full" title={`Gắn lý do OPEN cho đợt vải (${so(dsOpen.length)} đợt đang OPEN)`} lapDay
      footer={(
        <>
          <Button variant="ghost" chiXemOk onClick={onClose}>Đóng</Button>
          <Button loading={dangLuu} disabled={!chon.size || thieuGhiChu}
            onClick={() => onLuu({ dotVaiIds: [...chon], lyDo, ghiChu: ghiChu.trim() })}>
            {lyDo ? `Gắn lý do cho ${so(chon.size)} đợt` : `Bỏ lý do ${so(chon.size)} đợt`}
          </Button>
        </>
      )}>
      <div className="mb-3 grid gap-3 sm:grid-cols-[14rem_1fr_16rem]">
        <Field label="Lý do">
          <Select value={lyDo} onChange={(e) => setLyDo(e.target.value)}>
            <option value="">— Bỏ lý do (về nhóm tự tính) —</option>
            {lyDoDs.map((l) => <option key={l.ma} value={l.ma}>{l.ten} | {l.ten_kr}</option>)}
          </Select>
        </Field>
        <Field label={`Nguyên nhân cụ thể${lyDo === 'KHAC' ? ' (bắt buộc)' : ' (tùy chọn)'}`}>
          <Input value={ghiChu} maxLength={300} disabled={!lyDo} onChange={(e) => setGhiChu(e.target.value)}
            placeholder="Vd: Vải về trễ - chờ in mẫu" />
        </Field>
        <Field label="Tìm">
          <Input value={tim} onChange={(e) => setTim(e.target.value)} placeholder="PO, mã hàng, code phần…" />
        </Field>
      </div>
      <div className="min-h-0 flex-1 overflow-auto rounded-card border border-line">
        <table className="w-full min-w-[900px] text-sm">
          <thead className="sticky top-0 z-10 bg-surface-muted text-left text-xs text-ink-soft">
            <tr>
              <th className="w-10 px-2 py-2"><input type="checkbox" checked={hetChon} onChange={doiTatCa} /></th>
              <th className="px-2 py-2">PO</th><th className="px-2 py-2">Mã hàng</th><th className="px-2 py-2">Code phần</th>
              <th className="px-2 py-2">Màu vải</th><th className="px-2 py-2 text-right">SL vải</th><th className="px-2 py-2 text-right">Ngày tồn</th>
              <th className="px-2 py-2">Nhóm tự tính</th><th className="px-2 py-2">Lý do đang gắn</th>
            </tr>
          </thead>
          <tbody>
            {loc.map((d) => (
              <tr key={d.dot_id} onClick={() => doi1(d.dot_id)} className={`cursor-pointer border-t border-line ${chon.has(d.dot_id) ? 'bg-primary-wash' : 'hover:bg-surface-muted'}`}>
                <td className="px-2 py-1.5"><input type="checkbox" checked={chon.has(d.dot_id)} onChange={() => doi1(d.dot_id)} onClick={(e) => e.stopPropagation()} /></td>
                <td className="px-2 py-1.5">{d.po}</td><td className="px-2 py-1.5">{d.ma_hang}</td>
                <td className="px-2 py-1.5 font-medium">{d.ma_phan}<div className="text-[11px] text-ink-soft">{d.ma_dot}</div></td>
                <td className="px-2 py-1.5">{d.mau_vai}</td>
                <td className="px-2 py-1.5 text-right">{so(d.sl)}</td>
                <td className="px-2 py-1.5 text-right">{d.so_ngay == null ? '—' : so(d.so_ngay)}</td>
                <td className="px-2 py-1.5 text-ink-soft">{d.nhom_tu_dong}</td>
                <td className="px-2 py-1.5">
                  {d.ly_do ? (
                    <span className="inline-flex flex-col">
                      <span className="font-medium text-amber-700">{tenLyDo.get(d.ly_do) || d.ly_do}</span>
                      {d.ghi_chu && <span className="text-[11px] text-ink-soft">{d.ghi_chu}</span>}
                    </span>
                  ) : <span className="text-ink-soft">—</span>}
                </td>
              </tr>
            ))}
            {!loc.length && <tr><td colSpan={9} className="px-2 py-6 text-center text-ink-soft">Không có đợt vải OPEN</td></tr>}
          </tbody>
        </table>
      </div>
    </Modal>
  );
}
