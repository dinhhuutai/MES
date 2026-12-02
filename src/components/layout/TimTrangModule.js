import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Icon from '../common/Icon';
import usePermissions from '../../hooks/usePermissions';
import { khopTungTu } from '../../utils/timKiem';

// Ô TÌM TRANG trong 1 module (02/12/2026, người dùng: "vào module Hệ thống ở header thêm input nhập tên trang để tìm theo trang —
//   nhiều trang quá rồi, lướt lên xuống tìm lâu" — rồi: "thanh tìm kiếm trang nằm ở header luôn, giống sơ đồ phần in"). Module có
//   khai `nhom` (hiện chỉ Hệ thống): máy tính ⇒ GIỮA `Topbar` (cạnh chỗ nút Sơ đồ dòng chảy, `kieu="header"`); điện thoại (header
//   chật) ⇒ hàng đầu `ModuleLayout` (`phimTat={false}` — 1 bản giữ phím tắt).
//   Chỉ liệt kê trang người dùng VÀO ĐƯỢC (cùng luật lọc quyền của `Sidebar`); gõ không dấu, khớp TỪNG TỪ (`khopTungTu`) trên tên
//   trang + tên danh mục; ↑ ↓ chọn, Enter mở, Esc đóng. Phím tắt "/" đặt con trỏ vào ô (khi không đang gõ ở ô khác).
export default function TimTrangModule({ module, kieu = '', phimTat = true }) {
  const { can } = usePermissions();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [mo, setMo] = useState(false);
  const [chon, setChon] = useState(0);
  const oRef = useRef(null);
  const khungRef = useRef(null);

  const trang = useMemo(() => {
    const tenNhom = new Map((module?.nhom || []).map((n) => [n.ma, n.ten]));
    return (module?.children || [])
      .filter((c) => !c.perm || (Array.isArray(c.perm) ? can(...c.perm) : can(c.perm)))
      .map((c) => ({ ...c, tenNhom: tenNhom.get(c.nhom) || '' }));
  }, [module, can]);
  const kq = useMemo(() => {
    const tu = q.trim();
    if (!tu) return trang;
    return trang.filter((c) => khopTungTu(`${c.ten} ${c.tenNhom}`, tu));
  }, [trang, q]);
  useEffect(() => { setChon(0); }, [q]);

  // Bấm ra ngoài ⇒ đóng danh sách.
  useEffect(() => {
    if (!mo) return undefined;
    const dong = (e) => { if (khungRef.current && !khungRef.current.contains(e.target)) setMo(false); };
    document.addEventListener('mousedown', dong);
    return () => document.removeEventListener('mousedown', dong);
  }, [mo]);
  // Phím "/" ⇒ con trỏ vào ô tìm (bỏ qua khi đang gõ ở ô nhập khác).
  useEffect(() => {
    if (!phimTat) return undefined;
    const phim = (e) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      e.preventDefault();
      if (oRef.current) { oRef.current.focus(); setMo(true); }
    };
    document.addEventListener('keydown', phim);
    return () => document.removeEventListener('keydown', phim);
  }, [phimTat]);

  const moTrang = (c) => {
    if (!c) return;
    setQ(''); setMo(false);
    if (oRef.current) oRef.current.blur();
    navigate(c.route);
  };
  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setMo(true); setChon((i) => Math.min(i + 1, Math.max(0, kq.length - 1))); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setChon((i) => Math.max(i - 1, 0)); }
    else if (e.key === 'Enter') { e.preventDefault(); moTrang(kq[chon]); }
    else if (e.key === 'Escape') { setMo(false); if (oRef.current) oRef.current.blur(); }
  };

  if (trang.length < 2) return null;
  const header = kieu === 'header';
  return (
    <div ref={khungRef} className={`relative ${header ? 'w-56 lg:w-80 xl:w-96' : 'w-full md:w-72'}`}>
      <Icon name="search" size={15} className={`pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 ${header ? 'text-primary' : 'text-ink-soft'}`} />
      <input ref={oRef} value={q} onChange={(e) => { setQ(e.target.value); setMo(true); }} onFocus={() => setMo(true)} onKeyDown={onKeyDown}
        placeholder={`Tìm trang trong ${module?.ten || 'module'}… (phím /)`} aria-label="Tìm trang"
        className={header
          ? 'h-9 w-full rounded-full bg-primary-wash pl-9 pr-3 text-sm text-ink outline-none ring-1 ring-primary/20 placeholder:text-primary/70 focus:bg-surface focus:ring-2 focus:ring-primary/40'
          : 'h-9 w-full rounded-input border border-line bg-surface pl-9 pr-3 text-base outline-none focus:border-primary focus:ring-4 focus:ring-primary/10 md:text-sm'} />
      {mo && (
        <div className="absolute left-0 right-0 top-full z-40 mt-1 max-h-80 overflow-y-auto rounded-card border border-line bg-surface py-1 shadow-lg">
          {kq.length === 0 ? (
            <div className="px-3 py-2 text-sm text-ink-soft">Không có trang nào khớp "{q.trim()}"</div>
          ) : kq.map((c, i) => (
            <button key={c.route} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => moTrang(c)}
              onMouseEnter={() => setChon(i)}
              className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm ${i === chon ? 'bg-primary-wash text-primary' : 'text-ink hover:bg-surface-muted'}`}>
              <span className="truncate font-medium">{c.ten}</span>
              {c.tenNhom && <span className="shrink-0 text-xs text-ink-soft">{c.tenNhom}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
