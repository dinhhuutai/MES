import { useEffect, useMemo, useState } from 'react';
import Modal from '../../../components/common/Modal';
import Button from '../../../components/common/Button';
import { Input } from '../../../components/common/controls';
import { so, ngayVN } from './moHinh';

// CHỌN ĐỢT VẢI THÊM TAY VÀO "RELEASE NGÀY MAI" / "HOLD" (16/12/2026; 17/12 2 danh sách tự động, đây là dòng thêm tay) — điền sẵn PO · Mã hàng · Màu vải · Kích vải ·
//   Kích phim · SL; lý do / nguy cơ / owner người lập tự gõ. Chọn tối đa `conLai` dòng.
const boDau = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

export default function ChonDongModal({ open, onClose, ds = [], conLai = 3, tieuDe, onChon }) {
  const [tim, setTim] = useState('');
  const [chon, setChon] = useState([]);
  useEffect(() => { if (open) { setTim(''); setChon([]); } }, [open]);
  const loc = useMemo(() => {
    const q = boDau(tim.trim());
    return q ? ds.filter((d) => boDau([d.po, d.ma_hang, d.ma_phan, d.mau_vai, d.khach, d.nhom].join(' ')).includes(q)) : ds;
  }, [ds, tim]);
  const doi = (id) => setChon((cu) => (cu.includes(id) ? cu.filter((x) => x !== id) : (cu.length >= conLai ? cu : [...cu, id])));

  return (
    <Modal open={open} onClose={onClose} size="xl" lapDay title={tieuDe}
      footer={(
        <>
          <Button variant="ghost" chiXemOk onClick={onClose}>Đóng</Button>
          <Button disabled={!chon.length} onClick={() => onChon(chon.map((id) => ds.find((d) => d.dot_id === id)).filter(Boolean))}>
            Điền {chon.length} dòng
          </Button>
        </>
      )}>
      <div className="mb-2 flex flex-wrap items-center gap-3">
        <div className="w-full sm:w-72"><Input value={tim} onChange={(e) => setTim(e.target.value)} placeholder="Tìm PO, mã hàng, code phần…" /></div>
        <span className="text-xs text-ink-soft">Đã chọn {chon.length}/{conLai}</span>
      </div>
      <div className="min-h-0 flex-1 overflow-auto rounded-card border border-line">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="sticky top-0 bg-surface-muted text-left text-xs text-ink-soft">
            <tr>
              <th className="w-10 px-2 py-2" /><th className="px-2 py-2">PO</th><th className="px-2 py-2">Mã hàng</th>
              <th className="px-2 py-2">Code phần</th><th className="px-2 py-2">Màu vải</th><th className="px-2 py-2">Kích vải / phim</th>
              <th className="px-2 py-2 text-right">SL</th><th className="px-2 py-2">{ds.some((d) => d.nhom) ? 'Tình trạng' : 'Hạn giao'}</th>
            </tr>
          </thead>
          <tbody>
            {loc.map((d) => (
              <tr key={d.dot_id} onClick={() => doi(d.dot_id)} className={`cursor-pointer border-t border-line ${chon.includes(d.dot_id) ? 'bg-primary-wash' : 'hover:bg-surface-muted'}`}>
                <td className="px-2 py-1.5"><input type="checkbox" readOnly checked={chon.includes(d.dot_id)} /></td>
                <td className="px-2 py-1.5">{d.po}</td><td className="px-2 py-1.5">{d.ma_hang}</td>
                <td className="px-2 py-1.5 font-medium">{d.ma_phan}</td><td className="px-2 py-1.5">{d.mau_vai}</td>
                <td className="px-2 py-1.5">{d.kich_vai} · {d.kich_phim}</td>
                <td className="px-2 py-1.5 text-right">{so(d.sl)}</td>
                <td className="px-2 py-1.5 text-ink-soft">{d.nhom || ngayVN(d.han_giao_hang)}</td>
              </tr>
            ))}
            {!loc.length && <tr><td colSpan={8} className="px-2 py-6 text-center text-ink-soft">Không có dòng</td></tr>}
          </tbody>
        </table>
      </div>
    </Modal>
  );
}
