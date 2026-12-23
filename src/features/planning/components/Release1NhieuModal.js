import { useEffect, useMemo, useRef, useState } from 'react';
import Modal from '../../../components/common/Modal';
import Button from '../../../components/common/Button';
import Spinner from '../../../components/common/Spinner';
import Icon from '../../../components/common/Icon';
import NgayInput from '../../../components/common/NgayInput';
import NhieuNguoiSelect from '../../../components/common/NhieuNguoiSelect';
import { Input } from '../../../components/common/controls';
import { createRelease1 } from '../../../services/planningService';
import { fmtNum } from '../../../utils/format';
import { laEp, nhanCongDoan, epChoLapSau } from '../../../utils/luongSanXuat';
import { chuanDinhMuc } from './DinhMucField';
import { ChonChuyen, OGio, PhanInO } from './SuaKeHoachNhieuModal';
import { laChuyenGiaCong, timChuyen } from '../utils/chuyenGiaCong';
import { gomDotCungCodePhan, dotIdsCuaDong } from '../utils/gomDotRelease1';
import { mkTs } from '../../system/components/QuanTriToanCanh';
import { laChuyenMay, goiYMotDong, moTaGoiY } from '../utils/goiYGioRelease1';

// RELEASE 1 NHIỀU PHẦN IN (21/12/2026, người dùng: "xác nhận nhiều phần in thì modal gần full màn hình giống Sửa kế hoạch nhiều lệnh —
//   mỗi dòng theo hàng ngang, có SL release, thêm 1 dòng nhập chung cho toàn bộ").
// 1 DÒNG = 1 lệnh sẽ tạo: các đợt đã chọn gom theo đúng khóa BE (`gomDotCungCodePhan` — cùng phần in · cùng tình trạng Ready · cùng
//   nhà gia công · cùng công đoạn). Mỗi dòng gọi CHÍNH API release của sidebar 1 phần in (`createRelease1`, đợt chưa Ready ⇒ BE lưu Kế
//   hoạch tạm), LẦN LƯỢT từng dòng (dòng in trước dòng ép ủi), lỗi dòng nào báo dòng đó, dòng đã xong khóa lại.
// SL release: để nguyên = phần còn lại (gửi null như release gộp cũ); sửa ⇒ gửi đúng số (BE kiểm trần, BTP khác KH được số đầu × SL vải).
// HÀNG "NHẬP CHUNG": đổi ô nào ⇒ ô đó của mọi dòng chưa xong đổi theo; xóa trắng ô chung ⇒ ô đó của từng dòng về mặc định.
// TỰ XẾP GIỜ KHU MÁY (22/12/2026 — `utils/goiYGioRelease1`): dòng đủ chuyền Máy + ngày + SL ⇒ hệ thống điền giờ BĐ / KT + định mức vào ô
//   trống sớm nhất của máy, LẦN LƯỢT từ trên xuống — dòng dưới cùng máy cùng ngày xếp sau các dòng trên (gửi khối giờ của dòng trên
//   làm "bận"). Ô sửa tay (`tay.gio` / `tay.dm`, kể cả qua Nhập chung) giữ nguyên; xóa trắng ô chung ⇒ về tự động.
const COT = ['chuyenId', 'ngay', 'gioBd', 'gioKt', 'thoIn', 'dinhMuc'];
const O_NGAY = 'h-8 w-full rounded-input border border-line px-2 text-xs focus:border-primary focus:outline-none';
// Bảng GỌN (22/12/2026 — người dùng: "nội dung modal nhỏ lại"): ô nhập cao 8, chữ xs.
const GON_NHO = '[&_select]:!h-8 [&_select]:!py-0 [&_select]:!text-xs [&_input:not([type=checkbox])]:!h-8 [&_input:not([type=checkbox])]:!text-xs';
const conCua = (g) => Number(g.con_release ?? g.so_luong_vai_ve) || 0;

function loiDong(r, chuyen) {
  if (!r.f.chuyenId) return 'Chọn chuyền';
  // Chuyền khu Máy bắt buộc giờ BĐ + KT (BE `batBuocGioMay`, 422 THIEU_GIO_MAY).
  if (laChuyenMay(chuyen, r.f.chuyenId) && (!r.f.gioBd || !r.f.gioKt)) return 'Chuyền Máy phải có giờ BĐ + KT';
  if (String(r.f.sl) !== String(r.goc.sl)) {
    const n = Number(r.f.sl);
    if (r.f.sl === '' || !Number.isInteger(n) || n <= 0) return 'SL release phải là số nguyên > 0';
  }
  return '';
}

/**
 * @param {Array} chon      các đợt đã tích (dòng đợt Release 1)
 * @param {Array} chuyen    danh mục chuyền · @param {Array} users tài khoản cho ô thợ in
 * @param {Function} truocKhiGui async (dsDot) ⇒ false = dừng (hỏi lý do nghẽn)
 * @param {Function} moTaKq (res, ep) ⇒ chữ kết quả 1 dòng · @param {Function} onDone (keys đợt đã release) ⇒ nơi gọi tải lại
 */
export default function Release1NhieuModal({ open, onClose, chon, chuyen, users, ngayMacDinh, truocKhiGui, moTaKq, show, onDone }) {
  const [dong, setDong] = useState([]);
  const [chung, setChung] = useState({ chuyenId: '', ngay: '', gioBd: '', gioKt: '', thoIn: '', dinhMuc: '', btp: false });
  const [dang, setDang] = useState(false);
  // Nút loại chuyền (22/12/2026): lọc danh sách ở MỌI ô Chuyền của modal cho chọn nhanh (chuyền đang chọn vẫn giữ). Mặc định Tất cả.
  const loaiChuyen = useMemo(() => {
    const m = new Map();
    (chuyen || []).forEach((c) => { if (c.ma_loai_chuyen && !m.has(c.ma_loai_chuyen)) m.set(c.ma_loai_chuyen, c.loai_chuyen || c.ma_loai_chuyen); });
    return [...m.entries()].map(([ma, ten]) => ({ ma, ten }));
  }, [chuyen]);
  const [loai, setLoai] = useState('');
  const dangGui = useRef(false); // chốt bấm đúp (như `Release1Page dangGui`) — `dang` chỉ khóa nút sau khi vẽ lại

  useEffect(() => {
    if (!open) return;
    const goc0 = { chuyenId: '', ngay: ngayMacDinh || '', gioBd: '', gioKt: '', thoIn: '', dinhMuc: '', btp: false };
    const ds = gomDotCungCodePhan((chon || []).filter((r) => !epChoLapSau(r)))
      .sort((a, b) => Number(laEp(a)) - Number(laEp(b)))
      .map((g) => {
        const goc = { ...goc0, sl: String(conCua(g)) };
        return { key: g._key, g, ep: laEp(g), f: goc, goc, kq: null, tay: { gio: false, dm: false }, tu: { gio: false, dm: false }, goiY: null };
      });
    setDong(ds);
    setChung({ ...goc0, ngay: '' });
  }, [open, chon, ngayMacDinh]);

  const sua = (r) => !r.kq?.ok;
  // Ô giờ / định mức sửa tay ⇒ cờ `tay` (không tự ghi đè nữa); định mức xóa trắng ⇒ về tự động.
  const tayMoi = (tay, k, v) => (k === 'gioBd' || k === 'gioKt' ? { ...tay, gio: true }
    : k === 'dinhMuc' ? { ...tay, dm: v !== '' } : tay);
  const datO = (key, k, v) => setDong((x) => x.map((r) => (r.key === key && sua(r)
    ? { ...r, f: { ...r.f, [k]: v }, kq: null, tay: tayMoi(r.tay, k, v) } : r)));
  const datChung = (k, v) => {
    setChung((c) => ({ ...c, [k]: v }));
    setDong((x) => x.map((r) => {
      if (!sua(r)) return r;
      const tay = k === 'gioBd' || k === 'gioKt' ? { ...r.tay, gio: v !== '' } : tayMoi(r.tay, k, v);
      return { ...r, f: { ...r.f, [k]: (v === '' ? r.goc[k] : v) }, kq: null, tay };
    }));
  };

  // Tự xếp giờ: chạy lại (chậm 500 ms) khi chuyền / ngày / SL / ô sửa tay của dòng nào đổi. `luotXep` = lượt mới nhất (lượt cũ dừng).
  const luotXep = useRef(0);
  const khoaXep = JSON.stringify(dong.map((r) => [r.key, r.f.chuyenId, r.f.ngay, r.f.sl, r.tay.gio ? `${r.f.gioBd}-${r.f.gioKt}` : '',
    r.tay.dm ? r.f.dinhMuc : '', !!r.kq?.ok]));
  useEffect(() => {
    if (!open) return undefined;
    const lan = ++luotXep.current;
    const t = setTimeout(async () => {
      const ds = dong.map((r) => ({ ...r, f: { ...r.f } }));
      for (let i = 0; i < ds.length; i += 1) {
        const r = ds[i];
        if (!sua(r)) continue;
        const may = laChuyenMay(chuyen, r.f.chuyenId);
        const them = may ? ds.slice(0, i).filter((y) => y.f.chuyenId === r.f.chuyenId && y.f.ngay === r.f.ngay && y.f.gioBd && y.f.gioKt)
          .map((y) => ({ bd: `${y.f.ngay}T${y.f.gioBd}`, kt: `${y.f.ngay}T${y.f.gioKt}`, phan_in_id: y.g.phan_in_id,
            kich_vai: y.g.kich_vai, kich_phim: y.g.kich_phim, mau_in: y.g.mau_in })) : [];
        // Dòng ở MÁY KHÁC (phía trên + dòng đã gõ giờ tay) ⇒ BE đếm số máy chạy cùng lúc. Chuỗi ngắn: mạng xưởng rớt gói lớn.
        const khac = may ? ds.filter((y, j) => j !== i && (j < i || y.tay.gio) && y.f.chuyenId !== r.f.chuyenId && laChuyenMay(chuyen, y.f.chuyenId)
          && y.f.ngay && y.f.gioBd && y.f.gioKt).map((y) => `${timChuyen(chuyen, y.f.chuyenId).ma_chuyen} ${y.f.ngay}T${y.f.gioBd} ${y.f.gioKt}`) : [];
        // eslint-disable-next-line no-await-in-loop
        const g = may ? await goiYMotDong({ chuyenId: r.f.chuyenId, ngay: r.f.ngay, sl: r.f.sl, dotVaiIds: dotIdsCuaDong(r.g),
          dinhMuc: r.tay.dm ? r.f.dinhMuc : null, them, khac }) : null;
        if (lan !== luotXep.current) return;
        // Không phải Máy / thiếu dữ liệu ⇒ gỡ giá trị hệ thống đã điền; ô sửa tay giữ nguyên.
        const gio = !r.tay.gio && (g || r.tu.gio);
        const dm = !r.tay.dm && (g || r.tu.dm);
        const f = {
          ...r.f,
          ...(gio ? { gioBd: g?.gio_bd || '', gioKt: g?.gio_kt || '' } : {}),
          ...(dm ? { dinhMuc: g?.dinh_muc ? String(g.dinh_muc) : '' } : {}),
        };
        const tu = { gio: gio ? !!g?.gio_bd : r.tu.gio, dm: dm ? !!g?.dinh_muc : r.tu.dm };
        ds[i] = { ...r, f, tu, goiY: g };
        setDong((x) => x.map((y) => (y.key === r.key && sua(y)
          ? { ...y, f: { ...y.f, gioBd: f.gioBd, gioKt: f.gioKt, dinhMuc: f.dinhMuc }, tu, goiY: g } : y)));
      }
    }, 500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, khoaXep, chuyen]);
  const boDong = (key) => setDong((x) => x.filter((r) => r.key !== key));

  const conLai = dong.filter(sua);
  const loiNhap = conLai.map((r) => [r, loiDong(r, chuyen)]).filter(([, l]) => l);
  const tongSl = useMemo(() => dong.reduce((a, r) => a + (Number(r.f.sl) || 0), 0), [dong]);
  const soDot = dong.reduce((a, r) => a + (r.g._dots || [r.g]).length, 0);

  const luu = async () => {
    if (dangGui.current) return;
    dangGui.current = true;
    try { await luuLoi(); } finally { dangGui.current = false; }
  };
  const luuLoi = async () => {
    if (loiNhap.length) { show(`${loiNhap.length} dòng nhập chưa đúng — xem cột Kết quả`, 'error'); return; }
    if (!(await truocKhiGui(conLai.flatMap((r) => r.g._dots || [r.g])))) return;
    setDang(true);
    const ok = []; let hong = 0;
    for (const r of conLai) {
      const ids = dotIdsCuaDong(r.g);
      const doiSl = String(r.f.sl) !== String(r.goc.sl);
      setDong((x) => x.map((y) => (y.key === r.key ? { ...y, kq: { dang: true } } : y)));
      try {
        // eslint-disable-next-line no-await-in-loop
        const res = await createRelease1({
          ...(r.ep ? { dotVaiIdsEp: ids } : { dotVaiIds: ids }),
          chuyenId: r.f.chuyenId,
          soLuongRelease: doiSl ? Number(r.f.sl) : null,
          ngayKeHoach: r.f.ngay || null,
          tgBdKh: mkTs(r.f.ngay, r.f.gioBd), tgKtKh: mkTs(r.f.ngay, r.f.gioKt),
          thoIn: r.f.thoIn || null,
          dinhMuc: chuanDinhMuc(r.f.dinhMuc),
          btpKhacKh: !r.ep && !!r.f.btp,
        });
        ok.push(...(r.g._dots || [r.g]));
        setDong((x) => x.map((y) => (y.key === r.key ? { ...y, kq: { ok: true, msg: moTaKq(res, r.ep) } } : y)));
      } catch (e) {
        hong += 1;
        setDong((x) => x.map((y) => (y.key === r.key ? { ...y, kq: { ok: false, msg: e.message || 'Release thất bại' } } : y)));
      }
    }
    setDang(false);
    if (ok.length) onDone(ok);
    if (hong) show(`Đã release ${conLai.length - hong} dòng — ${hong} dòng lỗi (xem cột Kết quả)`, 'error');
    else { show(`Đã release ${conLai.length} dòng (${ok.length} đợt vải)`); onClose(); }
  };

  const th = 'border border-line/70 px-1.5 py-1.5 text-left text-[11px] font-semibold text-ink-soft whitespace-nowrap';
  const td = 'border-x border-line/40 px-1.5 py-1 align-top';

  return (
    <Modal open={open} onClose={() => (dang ? null : onClose())} size="full" lapDay
      title={`Release 1 — ${dong.length} dòng · ${soDot} đợt vải · SL release ${fmtNum(tongSl)}`}
      footer={(
        <>
          <Button chiXemOk variant="secondary" onClick={onClose} disabled={dang}>Đóng</Button>
          <Button onClick={luu} loading={dang} disabled={dang || !conLai.length}>
            Xác nhận Release {conLai.length ? `(${conLai.length} dòng)` : ''}
          </Button>
        </>
      )}>
      <div className="flex shrink-0 flex-wrap items-center gap-1.5 pb-2 text-xs">
        <span className="text-ink-soft">Loại chuyền:</span>
        {[{ ma: '', ten: 'Tất cả' }, ...loaiChuyen].map((l) => (
          <button key={l.ma || 'all'} type="button" onClick={() => setLoai(l.ma)}
            className={`rounded-full px-2.5 py-0.5 font-semibold ring-1 transition ${loai === l.ma
              ? 'bg-primary text-white ring-primary' : 'bg-surface text-ink-soft ring-line hover:bg-surface-muted'}`}>
            {l.ten}
          </button>
        ))}
        <span className="text-ink-soft">— ô Chuyền chỉ liệt kê chuyền loại đã chọn</span>
      </div>
      <p className="shrink-0 pb-2 text-[11px] leading-snug text-ink-soft">
        Mỗi dòng = 1 lệnh (các đợt cùng code phần gom chung). Hàng <b className="text-ink">Nhập chung</b>: đổi ô nào thì ô đó của mọi dòng
        đổi theo — sau đó vẫn sửa riêng từng dòng (xóa trắng ô chung = về mặc định). SL release để nguyên = release phần còn lại.
        Đợt chưa Ready lưu <b className="text-ink">Kế hoạch tạm</b>; chuyền gia công vào thẳng Kế hoạch › Gia công.
      </p>
      <div className="min-h-0 flex-1 overflow-auto rounded-control border border-line">
        <table className={`w-full border-collapse text-xs ${GON_NHO}`}>
          <thead className="sticky top-0 z-10 bg-surface">
            <tr className="bg-surface-muted">
              <th className={th}>#</th>
              <th className={th}>Khách · Đơn · NGC</th>
              <th className={th}>Phần in · Màu vải · Kích vải</th>
              <th className={th}>SL release</th>
              <th className={th}>Chuyền · Ngày KH</th>
              <th className={th}>Giờ BĐ</th>
              <th className={th}>Giờ KT</th>
              <th className={th}>Thợ in</th>
              <th className={th} title="BTP khác kế hoạch — thêm 1 đầu tấm vải">Định mức · BTP</th>
              <th className={th}>Kết quả</th>
              <th className={th} aria-label="Bỏ dòng" />
            </tr>
            <tr className="bg-primary-wash/60">
              <td className={`${td} text-xs font-semibold text-primary`} colSpan={4}>Nhập chung — áp cho mọi dòng</td>
              <td className={td}>
                <div className="w-40 space-y-1">
                  <ChonChuyen chuyen={chuyen} loai={loai} value={chung.chuyenId} trong="— chọn chung —" onChange={(v) => datChung('chuyenId', v)} />
                  <NgayInput value={chung.ngay} onChange={(e) => datChung('ngay', e.target.value)} className={O_NGAY} />
                </div>
              </td>
              <td className={td}><OGio value={chung.gioBd} onChange={(v) => datChung('gioBd', v)} /></td>
              <td className={td}><OGio value={chung.gioKt} onChange={(v) => datChung('gioKt', v)} /></td>
              <td className={td}>
                <div className="w-48"><NhieuNguoiSelect value={chung.thoIn} onChange={(v) => datChung('thoIn', v)} options={users} placeholder="Thợ in chung..." /></div>
              </td>
              <td className={td}>
                <div className="w-24 space-y-1">
                  <Input inputMode="numeric" value={chung.dinhMuc} placeholder="SP/giờ"
                    onChange={(e) => datChung('dinhMuc', e.target.value.replace(/\D/g, '').slice(0, 7))} />
                  <label className="flex items-center gap-1.5 text-xs text-ink-soft">
                    <input type="checkbox" className="h-4 w-4 accent-primary" checked={!!chung.btp}
                      onChange={(e) => {
                        const v = e.target.checked;
                        setChung((c) => ({ ...c, btp: v }));
                        setDong((x) => x.map((r) => (sua(r) && !r.ep ? { ...r, f: { ...r.f, btp: v }, kq: null } : r)));
                      }} />
                    BTP khác KH
                  </label>
                </div>
              </td>
              <td className={td} colSpan={2} />
            </tr>
          </thead>
          <tbody>
            {dong.length === 0 ? (
              <tr><td colSpan={11} className="px-3 py-8 text-center text-ink-soft">Chưa chọn đợt vải nào.</td></tr>
            ) : dong.map((r, i) => {
              const g = r.g;
              const dots = g._dots || [g];
              const khoa = !sua(r) || dang;
              const loi = sua(r) ? loiDong(r, chuyen) : '';
              const doi = COT.concat(['sl']).filter((k) => String(r.f[k] ?? '') !== String(r.goc[k] ?? ''));
              const vien = (k) => (doi.includes(k) ? 'rounded-input ring-2 ring-amber-300' : '');
              const cd = nhanCongDoan(g.luong_sx, g.giai_doan, g.phuong_an_in);
              const gc = laChuyenGiaCong(chuyen, r.f.chuyenId);
              return (
                <tr key={r.key} className={`border-t border-line/60 ${r.kq?.ok ? 'bg-emerald-50/60 dark:bg-emerald-950/20' : ''}`}>
                  <td className={`${td} tabular-nums text-ink-soft`}>{i + 1}</td>
                  <td className={td}>
                    <div className="w-36 whitespace-normal break-words text-[11px] leading-tight">
                      <div className="text-ink">{[g.ten_khach_hang, g.ma_don_hang].filter(Boolean).join(' · ')}</div>
                      {g.nha_gia_cong && <div className="text-ink-soft">NGC {g.nha_gia_cong}</div>}
                    </div>
                  </td>
                  <td className={td}><PhanInO rows={dots} cd={cd} /></td>
                  <td className={td}>
                    <div className="w-24 space-y-1">
                      <div className="text-xs text-ink-soft">Còn <b className="tabular-nums text-ink">{fmtNum(conCua(g))}</b></div>
                      <div className={vien('sl')}>
                        <Input type="number" min={1} value={r.f.sl} disabled={khoa} className="text-right"
                          onChange={(e) => datO(r.key, 'sl', e.target.value)} />
                      </div>
                    </div>
                  </td>
                  <td className={td}>
                    <div className="w-40 space-y-1">
                      <div className={vien('chuyenId')}><ChonChuyen chuyen={chuyen} loai={loai} value={r.f.chuyenId} trong="— chọn —" disabled={khoa} onChange={(v) => datO(r.key, 'chuyenId', v)} /></div>
                      <div className={vien('ngay')}>
                        <NgayInput value={r.f.ngay} disabled={khoa} onChange={(e) => datO(r.key, 'ngay', e.target.value)} className={O_NGAY} />
                      </div>
                    </div>
                  </td>
                  <td className={td} colSpan={1}>
                    <div className={vien('gioBd')}><OGio value={r.f.gioBd} onChange={(v) => !khoa && datO(r.key, 'gioBd', v)} /></div>
                    {r.goiY && !r.kq?.ok && (
                      <div className={`mt-1 w-44 whitespace-normal text-[10px] leading-tight ${r.goiY.ly_do ? 'text-amber-700 dark:text-amber-300' : 'text-ink-soft'}`}>
                        {moTaGoiY(r.goiY)}
                        {r.tay.gio && !khoa && (
                          <button type="button" className="ml-1 font-semibold text-primary hover:underline"
                            onClick={() => setDong((x) => x.map((y) => (y.key === r.key ? { ...y, tay: { ...y.tay, gio: false } } : y)))}>
                            Xếp lại tự động
                          </button>
                        )}
                      </div>
                    )}
                  </td>
                  <td className={td}><div className={vien('gioKt')}><OGio value={r.f.gioKt} onChange={(v) => !khoa && datO(r.key, 'gioKt', v)} /></div></td>
                  <td className={td}>
                    <div className={`w-48 ${vien('thoIn')}`}>
                      <NhieuNguoiSelect value={r.f.thoIn} onChange={(v) => !khoa && datO(r.key, 'thoIn', v)} options={users} placeholder="Thợ in..." />
                    </div>
                  </td>
                  <td className={td}>
                    <div className="w-24 space-y-1">
                      <div className={vien('dinhMuc')}>
                        <Input inputMode="numeric" value={r.f.dinhMuc} disabled={khoa} placeholder="SP/giờ"
                          onChange={(e) => datO(r.key, 'dinhMuc', e.target.value.replace(/\D/g, '').slice(0, 7))} />
                      </div>
                      {!r.ep && (
                        <label className="flex items-center gap-1.5 text-xs text-ink-soft">
                          <input type="checkbox" className="h-4 w-4 accent-primary" checked={!!r.f.btp} disabled={khoa}
                            onChange={(e) => datO(r.key, 'btp', e.target.checked)} />
                          BTP khác KH
                        </label>
                      )}
                    </div>
                  </td>
                  <td className={`${td} min-w-[10rem] max-w-[16rem] whitespace-normal text-xs`}>
                    {r.kq?.dang ? <span className="inline-flex items-center gap-1.5 text-ink-soft"><Spinner size={12} />Đang release…</span>
                      : r.kq?.ok ? <span className="font-semibold text-success">{r.kq.msg || 'Đã release'}</span>
                        : r.kq && !r.kq.ok ? <span className="text-danger">{r.kq.msg}</span>
                          : loi ? <span className="text-danger">{loi}</span>
                            : gc ? <span className="text-amber-700 dark:text-amber-300">Vào Kế hoạch › Gia công</span>
                              : <span className="text-ink-soft">Sẵn sàng</span>}
                  </td>
                  <td className={td}>
                    {!dang && !r.kq?.ok && (
                      <button type="button" onClick={() => boDong(r.key)} title="Bỏ dòng này (không release)"
                        className="rounded p-1 text-ink-soft hover:bg-surface-muted hover:text-danger">
                        <Icon name="x" size={14} />
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Modal>
  );
}
