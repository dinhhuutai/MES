import { useCallback, useMemo, useState } from 'react';
import Modal from '../../../components/common/Modal';
import Button from '../../../components/common/Button';
import ChonNhieu from '../../../components/common/ChonNhieu';
import { Textarea } from '../../../components/common/controls';
import { fmtNum } from '../../../utils/format';

// ─────────────────────────────────────────────────────────────────────────────
// PO CẦN THEO DÕI (11/12/2026 — Báo cáo tổng finish): người xem tự lập danh sách PO (mã đơn hàng) ⇒ bật "Chỉ PO theo dõi" thì
//   cả trang (thẻ tóm tắt, bảng theo dõi, tồn trạm, chi tiết điều phối, modal, Excel) chỉ còn phần in của các PO đó.
//   Danh sách lưu ở TRÌNH DUYỆT (localStorage, theo `khoa`) — mỗi người / máy 1 danh sách, không ghi DB.
//   So khớp theo mã PO (bỏ khoảng trắng 2 đầu, không phân biệt hoa / thường); PO chưa có trong kỳ vẫn giữ trong danh sách.
// ─────────────────────────────────────────────────────────────────────────────

export const chuanPo = (s) => String(s ?? '').trim().toUpperCase();

const docLs = (k) => {
  try {
    const v = JSON.parse(localStorage.getItem(k) || 'null');
    return v && Array.isArray(v.ds) ? { ds: v.ds.map(chuanPo).filter(Boolean), bat: !!v.bat } : { ds: [], bat: false };
  } catch { return { ds: [], bat: false }; }
};
const ghiLs = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* trình duyệt chặn lưu trữ */ } };

// { ds: [mã PO], bat, setDs, setBat, loc(items) } — `bat` chỉ có hiệu lực khi danh sách có PO.
export function usePoTheoDoi(khoa) {
  const [st, setSt] = useState(() => docLs(khoa));
  const doi = useCallback((f) => setSt((cu) => { const moi = f(cu); ghiLs(khoa, moi); return moi; }), [khoa]);
  const setDs = useCallback((ds) => doi((cu) => {
    const moi = [...new Set(ds.map(chuanPo).filter(Boolean))];
    return { ds: moi, bat: moi.length ? (cu.ds.length ? cu.bat : true) : false };
  }), [doi]);
  const setBat = useCallback((bat) => doi((cu) => ({ ...cu, bat: !!bat && cu.ds.length > 0 })), [doi]);
  const dangLoc = st.bat && st.ds.length > 0;
  const tap = useMemo(() => new Set(st.ds), [st.ds]);
  const loc = useCallback((items) => (dangLoc ? items.filter((r) => tap.has(chuanPo(r.ma_don_hang))) : items), [dangLoc, tap]);
  return { ds: st.ds, bat: dangLoc, setDs, setBat, loc };
}

// PO có trong dữ liệu kỳ đang xem: mã ⇒ { ma, kh (các khách), phan (số phần in) }.
export function dsPoTrongKy(items) {
  const m = new Map();
  items.forEach((r) => {
    const ma = chuanPo(r.ma_don_hang);
    if (!ma) return;
    if (!m.has(ma)) m.set(ma, { ma, kh: new Set(), phan: 0 });
    const x = m.get(ma);
    if (r.ten_khach_hang) x.kh.add(r.ten_khach_hang);
    x.phan += 1;
  });
  return [...m.values()].map((x) => ({ ...x, kh: [...x.kh].join(', ') })).sort((a, b) => a.ma.localeCompare(b.ma, 'vi'));
}

const nhanPo = (o) => (o.kh ? `${o.ma} · ${o.kh}` : o.ma);
const giaTriPo = (o) => o.ma;

export function PoTheoDoiModal({ open, onClose, ds, onChange, items }) {
  const [dan, setDan] = useState('');
  const tuyChon = useMemo(() => dsPoTrongKy(items || []), [items]);
  const coTrongKy = useMemo(() => new Set(tuyChon.map((o) => o.ma)), [tuyChon]);
  const khongCo = ds.filter((m) => !coTrongKy.has(m));
  const themDan = () => {
    const moi = dan.split(/[\s,;]+/).map(chuanPo).filter(Boolean);
    if (moi.length) onChange([...ds, ...moi]);
    setDan('');
  };
  return (
    <Modal open={open} onClose={onClose} size="md" title="PO cần theo dõi"
      footer={(
        <div className="flex w-full items-center justify-between gap-2">
          <Button chiXemOk variant="ghost" icon="trash" disabled={!ds.length} onClick={() => onChange([])}>Xóa hết</Button>
          <Button chiXemOk onClick={onClose}>Xong</Button>
        </div>
      )}>
      <div className="space-y-4">
        <div>
          <div className="mb-1.5 text-xs font-semibold text-ink">Chọn PO ({fmtNum(ds.length)} đã chọn)</div>
          <ChonNhieu value={ds} onChange={onChange} options={tuyChon} getValue={giaTriPo} getLabel={nhanPo}
            placeholder="Gõ mã PO / tên khách để tìm…" />
        </div>
        <div>
          <div className="mb-1.5 text-xs font-semibold text-ink">Hoặc dán nhiều PO (mỗi dòng 1 PO, hoặc cách nhau dấu phẩy)</div>
          <Textarea rows={3} value={dan} onChange={(e) => setDan(e.target.value)} placeholder="PO001&#10;PO002" />
          <div className="mt-2 flex justify-end">
            <Button chiXemOk variant="secondary" icon="plus" disabled={!dan.trim()} onClick={themDan}>Thêm vào danh sách</Button>
          </div>
        </div>
        {khongCo.length > 0 && (
          <div className="rounded-input bg-amber-50 px-3 py-2 text-xs text-amber-800 ring-1 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:ring-amber-900">
            {fmtNum(khongCo.length)} PO không có phần in nào trong kỳ đang xem (vẫn giữ trong danh sách): {khongCo.join(', ')}
          </div>
        )}
        <div className="text-[11px] text-ink-soft">Danh sách lưu trên trình duyệt này — mở lại trang vẫn còn.</div>
      </div>
    </Modal>
  );
}
