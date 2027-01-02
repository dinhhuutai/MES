import { useRef, useState } from 'react';
import Modal from '../../../components/common/Modal';
import Button from '../../../components/common/Button';
import { fmtNum } from '../../../utils/format';
import { nhapSoDuDau } from '../../../services/congNoService';
import docFileSoDu from '../utils/docFileSoDu';
import { tien } from '../utils/nhanNo';

// NHẬP SỐ DƯ ĐẦU TỪ FILE EXCEL MẪU: chọn file ⇒ xem tổng ⇒ Lưu. Sai 1 dòng ⇒ máy chủ trả danh sách dòng sai, không lưu gì.
//   Nhập lại được tới khi chốt; khách đã chốt thì bỏ qua.
const so = (v) => (typeof v === 'number' ? v : 0);

export default function NhapSoDuModal({ open, onClose, show, onXong }) {
  const o = useRef(null);
  const [file, setFile] = useState(null); // { ten, body }
  const [loi, setLoi] = useState([]);
  const [kq, setKq] = useState(null);
  const [chay, setChay] = useState(false);
  const [pt, setPt] = useState(0);

  const dong = () => { if (chay) return; setFile(null); setLoi([]); setKq(null); onClose(); };
  const chon = async (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    setLoi([]); setKq(null); setFile(null);
    try { setFile({ ten: f.name, body: await docFileSoDu(f) }); } catch (er) { setLoi([er.message || 'Không đọc được file']); }
  };
  const luu = async () => {
    setChay(true); setLoi([]); setPt(0);
    try {
      const { data } = await nhapSoDuDau(file.body, setPt);
      setKq(data);
      setFile(null);
      show(`Đã lưu số dư đầu của ${data.khach} khách`);
      onXong();
    } catch (er) {
      setLoi([er.message || 'Không lưu được', ...(Array.isArray(er.details) ? er.details : [])]);
    } finally { setChay(false); }
  };
  const b = file && file.body;

  return (
    <Modal open={open} onClose={dong} title="Nhập số dư đầu từ Excel" size="lg"
      footer={(
        <>
          <Button variant="ghost" chiXemOk onClick={dong} disabled={chay}>Đóng</Button>
          <Button variant="secondary" icon="file-spreadsheet" onClick={() => o.current.click()} disabled={chay}>Chọn file</Button>
          <Button onClick={luu} loading={chay} disabled={!b}>{chay ? `Đang lưu ${pt}%` : 'Lưu'}</Button>
        </>
      )}>
      <input ref={o} type="file" accept=".xlsx" onChange={chon} className="hidden" aria-label="File số dư đầu" />
      <div className="space-y-3 text-sm">
        {!b && !kq && !loi.length && <div className="py-8 text-center text-ink-soft">Chưa chọn file</div>}
        {b && (
          <div className="rounded-control border border-line p-3">
            <b className="break-words">{file.ten}</b>
            <ul className="mt-2 space-y-1">
              <li>Hóa đơn còn nợ: <b>{fmtNum(b.no.length)}</b> dòng, còn nợ <b className="tabular-nums">{tien(b.no.reduce((a, r) => a + so(r[4]) - so(r[5]), 0))}</b></li>
              <li>Tiền ứng trước: <b>{fmtNum(b.ung.length)}</b> dòng, <b className="tabular-nums">{tien(b.ung.reduce((a, r) => a + so(r[4]), 0))}</b></li>
              <li>Khách hàng: <b>{fmtNum(b.khach.length)}</b></li>
            </ul>
          </div>
        )}
        {kq && (
          <div className="rounded-control bg-emerald-50 p-3 text-emerald-800">
            Đã lưu {fmtNum(kq.khach)} khách, {fmtNum(kq.hoa_don)} dòng hóa đơn, {fmtNum(kq.ung_truoc)} dòng ứng trước.
            {kq.da_chot.length > 0 && <div>Bỏ qua khách đã chốt: {kq.da_chot.join(', ')}</div>}
          </div>
        )}
        {kq && kq.canh_bao.length > 0 && (
          <div className="rounded-control bg-amber-50 p-3 text-amber-800"><b>Cần xem lại {kq.canh_bao.length} chỗ</b>
            <ul className="mt-1 max-h-60 list-disc overflow-y-auto pl-5">{kq.canh_bao.map((x) => <li key={x}>{x}</li>)}</ul>
          </div>
        )}
        {loi.length > 0 && (
          <div className="rounded-control bg-rose-50 p-3 text-rose-700" role="alert"><b>{loi[0]}</b>
            {loi.length > 1 && <ul className="mt-1 max-h-72 list-disc overflow-y-auto pl-5">{loi.slice(1).map((x) => <li key={x}>{x}</li>)}</ul>}
          </div>
        )}
      </div>
    </Modal>
  );
}
