import { useEffect, useMemo, useRef, useState } from 'react';
import Modal from '../../../components/common/Modal';
import Button from '../../../components/common/Button';
import Badge from '../../../components/common/Badge';
import Icon from '../../../components/common/Icon';
import { listTemSanSang, themTemPhieuGiao } from '../../../services/deliveryService';
import { fmtNum } from '../../../utils/format';
import { maQuetCuaTem, tachDongTheoNguon } from '../utils/dongTemGiao';

// THÊM TEM VÀO PHIẾU GIAO ĐÃ LẬP (15/12/2026) — nút "+" ở panel Phiếu giao, ngược với "Bỏ tem".
// Nguồn = tem CHỜ GIAO (đã GN tích, còn giao — cùng danh sách màn Giao hàng, tách dòng theo nguồn KCS/Sửa), trừ dòng đã có
//   trong phiếu. Thêm bằng 2 cách: TÍCH ô ở bảng, hoặc QUÉT / NHẬP mã tem (Enter ⇒ tự tích dòng khớp). SL mặc định = còn giao.
// BE (`themTemVaoPhieu`) kiểm lại mọi điều kiện sau khi khóa; phiếu đã giao ⇒ cộng sổ cái + gửi lại phiếu sang ERP.
const chuan = (s) => String(s || '').trim().toLowerCase();
const timKhop = (r, q) => !q || [r.ma_tem, r.ma_tem_display, r.khach_list, r.don_list, r.phan_list, r.ma_hang, r.mau_vai]
  .some((v) => chuan(v).includes(q));

export default function ThemTemPhieuModal({ open, onClose, gh, onDaThem, show }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [chon, setChon] = useState({});           // _key → { row, qty }
  const [tim, setTim] = useState('');
  const [cungKhach, setCungKhach] = useState(true); // chỉ hiện tem cùng khách với phiếu
  const [ma, setMa] = useState('');
  const [bao, setBao] = useState(null);           // { ok, text } — kết quả lượt quét gần nhất
  const oQuet = useRef(null);
  const khachPhieu = gh?.ten_khach_hang || '';
  const ghId = gh?.id;
  // Dòng (tem × nguồn) đã nằm trong phiếu ⇒ không cho thêm lần nữa (đổi SL = Bỏ tem rồi thêm lại).
  const khoaDaCo = useMemo(() => new Set((gh?.tems || []).map((t) => `${t.tem_id}-${t.nguon === 'SUA' ? 'SUA' : 'KCS'}`)), [gh]);

  useEffect(() => {
    if (!open) return undefined;
    let huy = false;
    setChon({}); setTim(''); setMa(''); setBao(null); setCungKhach(!!khachPhieu);
    setLoading(true);
    listTemSanSang({})
      .then((r) => { if (!huy) setRows(tachDongTheoNguon(r.data || [])); })
      .catch((e) => { if (!huy) { setRows([]); show?.(e.message || 'Không tải được tem chờ giao', 'error'); } })
      .finally(() => { if (!huy) setLoading(false); });
    setTimeout(() => oQuet.current?.focus(), 50);
    return () => { huy = true; };
  }, [open, ghId, khachPhieu, show]);

  const ungVien = useMemo(() => rows.filter((r) => !khoaDaCo.has(r._key)), [rows, khoaDaCo]);
  const q = chuan(tim);
  const hien = useMemo(() => ungVien.filter((r) => (!cungKhach || !khachPhieu || chuan(r.khach_list).includes(chuan(khachPhieu)))
    && timKhop(r, q)), [ungVien, cungKhach, khachPhieu, q]);
  const dsChon = Object.values(chon);
  const tongSl = dsChon.reduce((s, x) => s + (Number(x.qty) || 0), 0);

  const doiChon = (r) => setChon((s) => {
    const n = { ...s };
    if (n[r._key]) delete n[r._key]; else n[r._key] = { row: r, qty: Number(r.con_src) || 0 };
    return n;
  });
  const datSl = (key, v) => setChon((s) => (s[key] ? { ...s, [key]: { ...s[key], qty: v } } : s));
  const tichHet = hien.length > 0 && hien.every((r) => chon[r._key]);
  const doiTichHet = () => setChon((s) => {
    const n = { ...s };
    if (tichHet) hien.forEach((r) => { delete n[r._key]; });
    else hien.forEach((r) => { if (!n[r._key]) n[r._key] = { row: r, qty: Number(r.con_src) || 0 }; });
    return n;
  });

  // QUÉT / NHẬP mã: khớp mọi biến thể nhãn (13/15/16/17) của tem chờ giao. Mã đầu 17 ưu tiên dòng nguồn Sửa.
  const quet = (e) => {
    e.preventDefault();
    const code = chuan(ma);
    setMa('');
    if (!code) return;
    const khop = ungVien.filter((r) => maQuetCuaTem(r).some((c) => chuan(c) === code) || chuan(r.ma_tem_display) === code);
    if (!khop.length) {
      const daCo = rows.some((r) => khoaDaCo.has(r._key) && maQuetCuaTem(r).some((c) => chuan(c) === code));
      setBao({ ok: false, text: daCo ? `Tem ${ma.trim()} đã có trong phiếu này`
        : `Không thấy tem ${ma.trim()} trong danh sách chờ giao (chưa GN tích / chưa OQC đạt / đã giao hết)` });
      return;
    }
    const r = khop.find((x) => chuan(x.ma_tem_display) === code) || khop.find((x) => (code.startsWith('17') ? x.nguon === 'SUA' : x.nguon === 'KCS')) || khop[0];
    if (chon[r._key]) { setBao({ ok: true, text: `Tem ${r.ma_tem_display} đã tích rồi` }); return; }
    setChon((s) => ({ ...s, [r._key]: { row: r, qty: Number(r.con_src) || 0 } }));
    const khacKhach = khachPhieu && !chuan(r.khach_list).includes(chuan(khachPhieu));
    setBao({ ok: true, text: `Đã tích ${r.ma_tem_display} · còn giao ${fmtNum(r.con_src)}${khacKhach ? ` · ⚠ khách ${r.khach_list || '?'} khác khách phiếu` : ''}` });
  };

  const loiSl = dsChon.find((x) => !(Number(x.qty) > 0) || Number(x.qty) > Number(x.row.con_src));
  const doThem = async () => {
    if (!dsChon.length) return;
    if (loiSl) { show?.(`SL thêm của tem ${loiSl.row.ma_tem_display} phải từ 1 đến ${fmtNum(loiSl.row.con_src)}`, 'error'); return; }
    setBusy(true);
    try {
      const r = await themTemPhieuGiao(ghId, dsChon.map((x) => ({ temId: x.row.tem_id, nguon: x.row.nguon, soLuong: Number(x.qty) })));
      onDaThem?.(r.data || {}, dsChon.length);
    } catch (e) {
      show?.(e.message || 'Không thêm được tem', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} size="xl" chiDongBangNut
      title={`Thêm tem vào phiếu ${gh?.ma_phieu_giao || ''}`}
      footer={(
        <>
          <span className="mr-auto text-sm text-ink-soft">Đã chọn <b className="text-ink">{dsChon.length}</b> tem · SL <b className="text-ink">{fmtNum(tongSl)}</b></span>
          <Button chiXemOk variant="ghost" onClick={onClose}>Đóng</Button>
          <Button icon="plus" loading={busy} disabled={!dsChon.length} onClick={doThem}>Thêm {dsChon.length || ''} tem</Button>
        </>
      )}>
      <div className="space-y-3">
        <div className="rounded-control bg-surface-muted px-3 py-2 text-xs text-ink-soft">
          Tem chờ giao (đã GN tích, còn giao). Tích ô ở bảng hoặc quét / nhập mã tem.
          {gh?.trang_thai === 'DA_GIAO' && <> Phiếu <b className="text-ink">đã giao</b> ⇒ tem thêm vào tính <b>đã giao ngay</b> và phiếu được <b>gửi lại ERP</b>.</>}
        </div>
        <form onSubmit={quet} className="flex items-center gap-2">
          <Icon name="scan" size={16} className="shrink-0 text-ink-soft" />
          <input ref={oQuet} value={ma} onChange={(e) => setMa(e.target.value)} autoComplete="off"
            placeholder="Quét đầu đọc / nhập mã tem rồi Enter (nhãn 13/15/16/17 đều được)"
            className="min-w-0 flex-1 rounded-control border border-line bg-surface px-3 py-2 text-base text-ink outline-none focus:border-primary md:text-sm" />
          <Button type="submit" variant="secondary" disabled={!ma.trim()}>Tích</Button>
        </form>
        {bao && (
          <div className={`flex items-center gap-1.5 text-xs ${bao.ok ? 'text-success' : 'text-danger'}`}>
            <Icon name={bao.ok ? 'check' : 'x'} size={13} />{bao.text}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <input value={tim} onChange={(e) => setTim(e.target.value)} placeholder="Lọc: mã tem · khách · đơn · code phần · mã hàng"
            className="min-w-[16rem] flex-1 rounded-control border border-line bg-surface px-3 py-1.5 text-base text-ink outline-none focus:border-primary md:text-sm" />
          {khachPhieu && (
            <label className="flex cursor-pointer items-center gap-1.5 text-sm text-ink">
              <input type="checkbox" className="h-4 w-4 accent-primary" checked={cungKhach} onChange={(e) => setCungKhach(e.target.checked)} />
              Chỉ khách {khachPhieu}
            </label>
          )}
        </div>
        <div className="max-h-[50vh] overflow-auto rounded-control border border-line">
          <table className="w-full text-sm">
            <thead className="sticky top-0 z-10 bg-surface-muted text-left text-[11px] font-bold uppercase tracking-wide text-ink-soft">
              <tr>
                <th className="w-8 px-2.5 py-2">
                  <input type="checkbox" className="h-4 w-4 cursor-pointer accent-primary" aria-label="Tích tất cả dòng đang hiện"
                    checked={tichHet} onChange={doiTichHet} disabled={!hien.length} />
                </th>
                <th className="px-2.5 py-2">Mã tem</th>
                <th className="px-2.5 py-2">Khách · Đơn</th>
                <th className="px-2.5 py-2">Code phần</th>
                <th className="px-2.5 py-2">Mã hàng · Màu</th>
                <th className="px-2.5 py-2 text-right">Còn giao</th>
                <th className="w-28 px-2.5 py-2 text-right">SL thêm</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {loading ? (
                <tr><td colSpan={7} className="px-3 py-8 text-center text-ink-soft">Đang tải...</td></tr>
              ) : hien.length === 0 ? (
                <tr><td colSpan={7} className="px-3 py-8 text-center text-ink-soft">
                  {ungVien.length ? 'Không có tem khớp bộ lọc' : 'Không còn tem chờ giao nào để thêm'}
                </td></tr>
              ) : hien.map((r) => {
                const c = chon[r._key];
                return (
                  <tr key={r._key} onClick={() => doiChon(r)} className={`cursor-pointer ${c ? 'bg-primary/5' : 'hover:bg-surface-muted/60'}`}>
                    <td className="px-2.5 py-2" onClick={(e) => e.stopPropagation()}>
                      <input type="checkbox" className="h-4 w-4 cursor-pointer accent-primary" checked={!!c} onChange={() => doiChon(r)} />
                    </td>
                    <td className="whitespace-nowrap px-2.5 py-2">
                      <span className="font-medium text-ink">{r.ma_tem_display}</span>{' '}
                      <Badge tone={r.nguon === 'SUA' || r.la_sua ? 'warning' : 'info'}>{r.nguon === 'SUA' || r.la_sua ? 'Sửa' : 'KCS'}</Badge>
                    </td>
                    <td className="px-2.5 py-2 leading-tight">
                      <div className="text-ink">{r.khach_list || '—'}</div>
                      <div className="text-xs text-ink-soft">{r.don_list || ''}</div>
                    </td>
                    <td className="break-words px-2.5 py-2 text-xs text-ink">{r.phan_list || '—'}</td>
                    <td className="px-2.5 py-2 text-xs text-ink-soft">{[r.ma_hang, r.mau_vai].filter(Boolean).join(' · ') || '—'}</td>
                    <td className="px-2.5 py-2 text-right tabular-nums font-medium text-primary">{fmtNum(r.con_src)}</td>
                    <td className="px-2.5 py-2 text-right" onClick={(e) => e.stopPropagation()}>
                      {c ? (
                        <input type="number" min="1" max={r.con_src} value={c.qty} onChange={(e) => datSl(r._key, e.target.value)}
                          className="h-7 w-24 rounded-input border border-line bg-surface px-2 text-right text-base tabular-nums outline-none focus:border-primary md:text-xs" />
                      ) : <span className="text-ink-soft">—</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </Modal>
  );
}
