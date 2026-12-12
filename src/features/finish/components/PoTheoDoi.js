import { useCallback, useMemo, useState } from 'react';
import Modal from '../../../components/common/Modal';
import Button from '../../../components/common/Button';
import ChonNhieu from '../../../components/common/ChonNhieu';
import { Textarea } from '../../../components/common/controls';
import { fmtNum } from '../../../utils/format';

// ─────────────────────────────────────────────────────────────────────────────
// PO / MÃ HÀNG CẦN THEO DÕI (Báo cáo tổng finish — PO 11/12/2026, mã hàng 12/12/2026): người xem tự lập danh sách ⇒ bật
//   "Chỉ PO theo dõi" / "Chỉ mã theo dõi" thì cả trang (thẻ tóm tắt, bảng theo dõi, tồn trạm, chi tiết điều phối, modal, Excel)
//   chỉ còn phần in của các PO / mã đó. Bật cả 2 ⇒ phải khớp CẢ HAI (2 bộ lọc nối tiếp).
//   Danh sách lưu ở TRÌNH DUYỆT (localStorage, theo `khoa`) — mỗi người / máy 1 danh sách, không ghi DB.
//   So khớp theo mã (bỏ khoảng trắng 2 đầu, gộp khoảng trắng giữa, không phân biệt hoa / thường); mã chưa có trong kỳ vẫn giữ.
//   ⚠ Mã hàng CÓ khoảng trắng ("TRAVERSE 18S") ⇒ dán nhiều mã hàng chỉ tách theo xuống dòng / dấu phẩy / chấm phẩy;
//   1 mã hàng có thể thuộc nhiều PO ⇒ theo dõi mã = mọi PO có mã đó.
// ─────────────────────────────────────────────────────────────────────────────

export const chuanPo = (s) => String(s ?? '').trim().replace(/\s+/g, ' ').toUpperCase();

const layPo = (r) => r.ma_don_hang;
const layMa = (r) => r.ma_hang;
const LOAI = {
  PO: {
    lay: layPo, ten: 'PO', tieuDe: 'PO cần theo dõi', tach: /[\s,;]+/,
    goiY: 'Gõ mã PO / tên khách để tìm…', danNhan: 'Hoặc dán nhiều PO (mỗi dòng 1 PO, hoặc cách nhau dấu phẩy)', mau: 'PO001\nPO002',
  },
  MA: {
    lay: layMa, ten: 'mã hàng', tieuDe: 'Mã hàng cần theo dõi', tach: /[\r\n,;]+/,
    goiY: 'Gõ mã hàng / PO / tên khách để tìm…', danNhan: 'Hoặc dán nhiều mã hàng (mỗi dòng 1 mã, hoặc cách nhau dấu phẩy)',
    mau: 'TRAVERSE 18S\nCOMPASS 40 RF V2',
  },
};

const docLs = (k) => {
  try {
    const v = JSON.parse(localStorage.getItem(k) || 'null');
    return v && Array.isArray(v.ds) ? { ds: v.ds.map(chuanPo).filter(Boolean), bat: !!v.bat } : { ds: [], bat: false };
  } catch { return { ds: [], bat: false }; }
};
const ghiLs = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* trình duyệt chặn lưu trữ */ } };

// { ds: [mã], bat, setDs, setBat, loc(items) } — `bat` chỉ có hiệu lực khi danh sách có mã. `loai` = 'PO' | 'MA'.
export function useTheoDoi(khoa, loai = 'PO') {
  const lay = LOAI[loai].lay;
  const [st, setSt] = useState(() => docLs(khoa));
  const doi = useCallback((f) => setSt((cu) => { const moi = f(cu); ghiLs(khoa, moi); return moi; }), [khoa]);
  const setDs = useCallback((ds) => doi((cu) => {
    const moi = [...new Set(ds.map(chuanPo).filter(Boolean))];
    return { ds: moi, bat: moi.length ? (cu.ds.length ? cu.bat : true) : false };
  }), [doi]);
  const setBat = useCallback((bat) => doi((cu) => ({ ...cu, bat: !!bat && cu.ds.length > 0 })), [doi]);
  const dangLoc = st.bat && st.ds.length > 0;
  const tap = useMemo(() => new Set(st.ds), [st.ds]);
  const loc = useCallback((items) => (dangLoc ? items.filter((r) => tap.has(chuanPo(lay(r)))) : items), [dangLoc, tap, lay]);
  return { ds: st.ds, bat: dangLoc, setDs, setBat, loc };
}
export const usePoTheoDoi = (khoa) => useTheoDoi(khoa, 'PO');

// Mã có trong dữ liệu kỳ đang xem: mã ⇒ { ma, kh (các khách), po (các PO — chỉ với mã hàng), phan (số phần in) }.
export function dsTrongKy(items, loai = 'PO') {
  const lay = LOAI[loai].lay;
  const m = new Map();
  items.forEach((r) => {
    const ma = chuanPo(lay(r));
    if (!ma) return;
    if (!m.has(ma)) m.set(ma, { ma, kh: new Set(), po: new Set(), phan: 0 });
    const x = m.get(ma);
    if (r.ten_khach_hang) x.kh.add(r.ten_khach_hang);
    if (loai === 'MA' && r.ma_don_hang) x.po.add(r.ma_don_hang);
    x.phan += 1;
  });
  const gon = (s, n) => { const a = [...s]; return a.length > n ? `${a.slice(0, n).join(', ')} +${a.length - n}` : a.join(', '); };
  return [...m.values()].map((x) => ({ ...x, kh: [...x.kh].join(', '), po: gon(x.po, 3) }))
    .sort((a, b) => a.ma.localeCompare(b.ma, 'vi'));
}
export const dsPoTrongKy = (items) => dsTrongKy(items, 'PO');

const nhan = (o) => [o.ma, o.po && `PO ${o.po}`, o.kh].filter(Boolean).join(' · ');
const giaTri = (o) => o.ma;

export function TheoDoiModal({ loai = 'PO', open, onClose, ds, onChange, items }) {
  const L = LOAI[loai];
  const [dan, setDan] = useState('');
  const tuyChon = useMemo(() => dsTrongKy(items || [], loai), [items, loai]);
  const coTrongKy = useMemo(() => new Set(tuyChon.map((o) => o.ma)), [tuyChon]);
  const khongCo = ds.filter((m) => !coTrongKy.has(m));
  const themDan = () => {
    const moi = dan.split(L.tach).map(chuanPo).filter(Boolean);
    if (moi.length) onChange([...ds, ...moi]);
    setDan('');
  };
  return (
    <Modal open={open} onClose={onClose} size="md" title={L.tieuDe}
      footer={(
        <div className="flex w-full items-center justify-between gap-2">
          <Button chiXemOk variant="ghost" icon="trash" disabled={!ds.length} onClick={() => onChange([])}>Xóa hết</Button>
          <Button chiXemOk onClick={onClose}>Xong</Button>
        </div>
      )}>
      <div className="space-y-4">
        <div>
          <div className="mb-1.5 text-xs font-semibold text-ink">Chọn {L.ten} ({fmtNum(ds.length)} đã chọn)</div>
          <ChonNhieu value={ds} onChange={onChange} options={tuyChon} getValue={giaTri} getLabel={nhan} placeholder={L.goiY} />
        </div>
        <div>
          <div className="mb-1.5 text-xs font-semibold text-ink">{L.danNhan}</div>
          <Textarea rows={3} value={dan} onChange={(e) => setDan(e.target.value)} placeholder={L.mau} />
          <div className="mt-2 flex justify-end">
            <Button chiXemOk variant="secondary" icon="plus" disabled={!dan.trim()} onClick={themDan}>Thêm vào danh sách</Button>
          </div>
        </div>
        {khongCo.length > 0 && (
          <div className="rounded-input bg-amber-50 px-3 py-2 text-xs text-amber-800 ring-1 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:ring-amber-900">
            {fmtNum(khongCo.length)} {L.ten} không có phần in nào trong kỳ đang xem (vẫn giữ trong danh sách): {khongCo.join(', ')}
          </div>
        )}
        <div className="text-[11px] text-ink-soft">Danh sách lưu trên trình duyệt này — mở lại trang vẫn còn.</div>
      </div>
    </Modal>
  );
}
export const PoTheoDoiModal = (p) => <TheoDoiModal loai="PO" {...p} />;
