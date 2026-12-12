import { useCallback, useMemo, useState } from 'react';
import Modal from '../../../components/common/Modal';
import Button from '../../../components/common/Button';
import ChonNhieu from '../../../components/common/ChonNhieu';
import { Textarea } from '../../../components/common/controls';
import { fmtNum } from '../../../utils/format';

// ─────────────────────────────────────────────────────────────────────────────
// PO CẦN THEO DÕI (Báo cáo tổng finish — 11/12/2026; mã hàng theo PO 12/12/2026): người xem tự lập danh sách PO, rồi (tùy chọn)
//   tích MÃ HÀNG trong từng PO đã chọn ⇒ bật "Chỉ PO theo dõi" thì cả trang (thẻ tóm tắt, bảng theo dõi, tồn trạm, chi tiết điều
//   phối, modal, Excel) chỉ còn phần in thuộc: PO có trong danh sách VÀ (PO đó không tích mã nào ⇒ mọi mã · có tích ⇒ chỉ các
//   mã đã tích). Mã hàng chỉ chọn được SAU khi chọn PO, và chỉ hiện mã của PO đó (1 mã hàng có thể ở nhiều PO — chọn theo từng PO).
//   Danh sách lưu ở TRÌNH DUYỆT (localStorage, theo `khoa`) — mỗi người / máy 1 danh sách, không ghi DB.
//   So khớp theo mã (bỏ khoảng trắng 2 đầu, gộp khoảng trắng giữa, không phân biệt hoa / thường); PO / mã chưa có trong kỳ vẫn giữ.
// ─────────────────────────────────────────────────────────────────────────────

export const chuanPo = (s) => String(s ?? '').trim().replace(/\s+/g, ' ').toUpperCase();

// ma: { PO: [mã hàng] } — chỉ giữ khóa là PO đang có trong `ds`, bỏ mảng rỗng.
const gonMa = (ma, ds) => {
  const co = new Set(ds);
  return Object.fromEntries(Object.entries(ma || {})
    .map(([po, m]) => [chuanPo(po), [...new Set((Array.isArray(m) ? m : []).map(chuanPo).filter(Boolean))]])
    .filter(([po, m]) => co.has(po) && m.length));
};
const docLs = (k) => {
  try {
    const v = JSON.parse(localStorage.getItem(k) || 'null');
    if (!v || !Array.isArray(v.ds)) return { ds: [], bat: false, ma: {} };
    const ds = v.ds.map(chuanPo).filter(Boolean);
    return { ds, bat: !!v.bat, ma: gonMa(v.ma, ds) };
  } catch { return { ds: [], bat: false, ma: {} }; }
};
const ghiLs = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* trình duyệt chặn lưu trữ */ } };

// { ds: [PO], ma: {PO: [mã]}, soMa, bat, setDs, setMa(po, [mã]), setBat, loc(items) } — `bat` chỉ có hiệu lực khi có PO.
export function usePoTheoDoi(khoa) {
  const [st, setSt] = useState(() => docLs(khoa));
  const doi = useCallback((f) => setSt((cu) => { const moi = f(cu); ghiLs(khoa, moi); return moi; }), [khoa]);
  const setDs = useCallback((ds) => doi((cu) => {
    const moi = [...new Set(ds.map(chuanPo).filter(Boolean))];
    return { ds: moi, bat: moi.length ? (cu.ds.length ? cu.bat : true) : false, ma: gonMa(cu.ma, moi) };
  }), [doi]);
  const setMa = useCallback((po, ds) => doi((cu) => ({ ...cu, ma: gonMa({ ...cu.ma, [chuanPo(po)]: ds }, cu.ds) })), [doi]);
  const setBat = useCallback((bat) => doi((cu) => ({ ...cu, bat: !!bat && cu.ds.length > 0 })), [doi]);
  const dangLoc = st.bat && st.ds.length > 0;
  const tap = useMemo(() => new Set(st.ds), [st.ds]);
  const tapMa = useMemo(() => new Map(Object.entries(st.ma).map(([po, m]) => [po, new Set(m)])), [st.ma]);
  const loc = useCallback((items) => (dangLoc ? items.filter((r) => {
    const po = chuanPo(r.ma_don_hang);
    if (!tap.has(po)) return false;
    const m = tapMa.get(po);
    return !m || m.has(chuanPo(r.ma_hang));
  }) : items), [dangLoc, tap, tapMa]);
  const soMa = Object.values(st.ma).reduce((s, m) => s + m.length, 0);
  return { ds: st.ds, ma: st.ma, soMa, bat: dangLoc, setDs, setMa, setBat, loc };
}

// PO có trong dữ liệu kỳ đang xem: mã ⇒ { ma, kh (các khách), phan (số phần in), mh: Map(mã hàng ⇒ số phần in) }.
export function dsPoTrongKy(items) {
  const m = new Map();
  items.forEach((r) => {
    const ma = chuanPo(r.ma_don_hang);
    if (!ma) return;
    if (!m.has(ma)) m.set(ma, { ma, kh: new Set(), phan: 0, mh: new Map() });
    const x = m.get(ma);
    if (r.ten_khach_hang) x.kh.add(r.ten_khach_hang);
    x.phan += 1;
    const mh = chuanPo(r.ma_hang);
    if (mh) x.mh.set(mh, (x.mh.get(mh) || 0) + 1);
  });
  return [...m.values()].map((x) => ({ ...x, kh: [...x.kh].join(', ') })).sort((a, b) => a.ma.localeCompare(b.ma, 'vi'));
}

// Tóm tắt danh sách cho dải báo / Excel: "PO1 (MH A, MH B) · PO2".
export const moTaDanhSach = (ds, ma) => ds.map((po) => (ma[po]?.length ? `${po} (${ma[po].join(', ')})` : po)).join(' · ');

const MAP_RONG = new Map();
const nhanPo = (o) => (o.kh ? `${o.ma} · ${o.kh}` : o.ma);
const giaTriPo = (o) => o.ma;

// Mã hàng của 1 PO đã chọn: tích = chỉ theo dõi các mã đó; không tích mã nào = mọi mã của PO.
function MaCuaPo({ po, kh, mh, chon, onChange }) {
  const dsMa = useMemo(() => {
    const m = new Map(mh);
    chon.forEach((x) => { if (!m.has(x)) m.set(x, 0); }); // mã đã tích nhưng không còn trong kỳ — vẫn hiện để bỏ được
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], 'vi'));
  }, [mh, chon]);
  const tap = new Set(chon);
  const bat = (ma) => onChange(tap.has(ma) ? chon.filter((x) => x !== ma) : [...chon, ma]);
  return (
    <div className="rounded-input border border-line px-3 py-2">
      <div className="mb-1.5 flex items-center gap-2 text-xs">
        <b className="font-semibold text-ink">{po}</b>
        {kh && <span className="truncate text-ink-soft">{kh}</span>}
        <span className="ml-auto shrink-0 text-ink-soft">{chon.length ? `${fmtNum(chon.length)} / ${fmtNum(dsMa.length)} mã` : 'mọi mã'}</span>
        {chon.length > 0 && <button type="button" onClick={() => onChange([])} className="shrink-0 font-medium text-primary hover:underline">Bỏ tích</button>}
      </div>
      {dsMa.length === 0 ? (
        <div className="text-[11px] italic text-ink-soft">PO không có phần in nào trong kỳ đang xem</div>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {dsMa.map(([ma, n]) => (
            <label key={ma} className={`flex cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1 text-xs ring-1 ${tap.has(ma)
              ? 'bg-primary-wash text-primary ring-primary/40' : 'text-ink ring-line hover:bg-surface-muted'}`}>
              <input type="checkbox" checked={tap.has(ma)} onChange={() => bat(ma)} className="h-3.5 w-3.5" />
              {ma}
              <span className="text-[10px] text-ink-soft">{n ? fmtNum(n) : 'ngoài kỳ'}</span>
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

export function PoTheoDoiModal({ open, onClose, td, items }) {
  const { ds, ma, setDs, setMa } = td;
  const [dan, setDan] = useState('');
  const tuyChon = useMemo(() => dsPoTrongKy(items || []), [items]);
  const theoMa = useMemo(() => new Map(tuyChon.map((o) => [o.ma, o])), [tuyChon]);
  const khongCo = ds.filter((m) => !theoMa.has(m));
  const themDan = () => {
    const moi = dan.split(/[\s,;]+/).map(chuanPo).filter(Boolean);
    if (moi.length) setDs([...ds, ...moi]);
    setDan('');
  };
  return (
    <Modal open={open} onClose={onClose} size="lg" title="PO / mã hàng cần theo dõi"
      footer={(
        <div className="flex w-full items-center justify-between gap-2">
          <Button chiXemOk variant="ghost" icon="trash" disabled={!ds.length} onClick={() => setDs([])}>Xóa hết</Button>
          <Button chiXemOk onClick={onClose}>Xong</Button>
        </div>
      )}>
      <div className="space-y-4">
        <div>
          <div className="mb-1.5 text-xs font-semibold text-ink">1. Chọn PO ({fmtNum(ds.length)} đã chọn)</div>
          <ChonNhieu value={ds} onChange={setDs} options={tuyChon} getValue={giaTriPo} getLabel={nhanPo}
            placeholder="Gõ mã PO / tên khách để tìm…" />
          <div className="mt-2 flex items-start gap-2">
            <Textarea rows={2} value={dan} onChange={(e) => setDan(e.target.value)} placeholder="Hoặc dán nhiều PO (mỗi dòng 1 PO, hoặc cách nhau dấu phẩy)" />
            <Button chiXemOk variant="secondary" icon="plus" disabled={!dan.trim()} onClick={themDan}>Thêm</Button>
          </div>
        </div>
        {khongCo.length > 0 && (
          <div className="rounded-input bg-amber-50 px-3 py-2 text-xs text-amber-800 ring-1 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:ring-amber-900">
            {fmtNum(khongCo.length)} PO không có phần in nào trong kỳ đang xem (vẫn giữ trong danh sách): {khongCo.join(', ')}
          </div>
        )}
        <div>
          <div className="mb-1.5 text-xs font-semibold text-ink">
            2. Mã hàng trong từng PO <span className="font-normal text-ink-soft">(tùy chọn — không tích mã nào = theo dõi mọi mã của PO đó)</span>
          </div>
          {ds.length === 0 ? (
            <div className="rounded-input bg-surface-muted px-3 py-3 text-center text-xs text-ink-soft">Chọn PO ở trên trước — mã hàng của PO sẽ hiện ở đây</div>
          ) : (
            <div className="max-h-[40vh] space-y-2 overflow-y-auto pr-1">
              {ds.map((po) => (
                <MaCuaPo key={po} po={po} kh={theoMa.get(po)?.kh} mh={theoMa.get(po)?.mh || MAP_RONG}
                  chon={ma[po] || []} onChange={(m) => setMa(po, m)} />
              ))}
            </div>
          )}
        </div>
        <div className="text-[11px] text-ink-soft">Danh sách lưu trên trình duyệt này — mở lại trang vẫn còn.</div>
      </div>
    </Modal>
  );
}
