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
import { ChonChuyen, OGio, MauKichVai } from './SuaKeHoachNhieuModal';
import { laChuyenGiaCong } from '../utils/chuyenGiaCong';
import { gomDotCungCodePhan, dotIdsCuaDong } from '../utils/gomDotRelease1';
import { mkTs } from '../../system/components/QuanTriToanCanh';

// RELEASE 1 NHIỀU PHẦN IN (21/12/2026, người dùng: "xác nhận nhiều phần in thì modal gần full màn hình giống Sửa kế hoạch nhiều lệnh —
//   mỗi dòng theo hàng ngang, có SL release, thêm 1 dòng nhập chung cho toàn bộ").
// 1 DÒNG = 1 lệnh sẽ tạo: các đợt đã chọn gom theo đúng khóa BE (`gomDotCungCodePhan` — cùng phần in · cùng tình trạng Ready · cùng
//   nhà gia công · cùng công đoạn). Mỗi dòng gọi CHÍNH API release của sidebar 1 phần in (`createRelease1`, đợt chưa Ready ⇒ BE lưu Kế
//   hoạch tạm), LẦN LƯỢT từng dòng (dòng in trước dòng ép ủi), lỗi dòng nào báo dòng đó, dòng đã xong khóa lại.
// SL release: để nguyên = phần còn lại (gửi null như release gộp cũ); sửa ⇒ gửi đúng số (BE kiểm trần, BTP khác KH được số đầu × SL vải).
// HÀNG "NHẬP CHUNG": đổi ô nào ⇒ ô đó của mọi dòng chưa xong đổi theo; xóa trắng ô chung ⇒ ô đó của từng dòng về mặc định.
const COT = ['chuyenId', 'ngay', 'gioBd', 'gioKt', 'thoIn', 'dinhMuc'];
const conCua = (g) => Number(g.con_release ?? g.so_luong_vai_ve) || 0;

function loiDong(r) {
  if (!r.f.chuyenId) return 'Chọn chuyền';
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
  const dangGui = useRef(false); // chốt bấm đúp (như `Release1Page dangGui`) — `dang` chỉ khóa nút sau khi vẽ lại

  useEffect(() => {
    if (!open) return;
    const goc0 = { chuyenId: '', ngay: ngayMacDinh || '', gioBd: '', gioKt: '', thoIn: '', dinhMuc: '', btp: false };
    const ds = gomDotCungCodePhan((chon || []).filter((r) => !epChoLapSau(r)))
      .sort((a, b) => Number(laEp(a)) - Number(laEp(b)))
      .map((g) => {
        const goc = { ...goc0, sl: String(conCua(g)) };
        return { key: g._key, g, ep: laEp(g), f: goc, goc, kq: null };
      });
    setDong(ds);
    setChung({ ...goc0, ngay: '' });
  }, [open, chon, ngayMacDinh]);

  const sua = (r) => !r.kq?.ok;
  const datO = (key, k, v) => setDong((x) => x.map((r) => (r.key === key && sua(r) ? { ...r, f: { ...r.f, [k]: v }, kq: null } : r)));
  const datChung = (k, v) => {
    setChung((c) => ({ ...c, [k]: v }));
    setDong((x) => x.map((r) => (sua(r) ? { ...r, f: { ...r.f, [k]: (v === '' ? r.goc[k] : v) }, kq: null } : r)));
  };
  const boDong = (key) => setDong((x) => x.filter((r) => r.key !== key));

  const conLai = dong.filter(sua);
  const loiNhap = conLai.map((r) => [r, loiDong(r)]).filter(([, l]) => l);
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

  const th = 'border border-line/70 px-2 py-2 text-left text-xs font-semibold text-ink-soft whitespace-nowrap';
  const td = 'border-x border-line/40 px-2 py-1.5 align-top';
  const gon = '[&_select]:!h-9 [&_input]:!h-9';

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
      <p className="shrink-0 pb-2 text-xs text-ink-soft">
        Mỗi dòng = 1 lệnh (các đợt cùng code phần gom chung). Hàng <b className="text-ink">Nhập chung</b>: đổi ô nào thì ô đó của mọi dòng
        đổi theo — sau đó vẫn sửa riêng từng dòng (xóa trắng ô chung = về mặc định). SL release để nguyên = release phần còn lại.
        Đợt chưa Ready lưu <b className="text-ink">Kế hoạch tạm</b>; chuyền gia công vào thẳng Kế hoạch › Gia công.
      </p>
      <div className="min-h-0 flex-1 overflow-auto rounded-control border border-line">
        <table className={`w-full min-w-[1620px] border-collapse text-sm ${gon}`}>
          <thead className="sticky top-0 z-10 bg-surface">
            <tr className="bg-surface-muted">
              <th className={th}>#</th>
              <th className={th}>Phần in</th>
              <th className={th}>Màu vải · Kích vải</th>
              <th className={th}>Khách · Đơn · NGC</th>
              <th className={`${th} text-right`}>Còn release</th>
              <th className={`${th} text-right`}>SL release</th>
              <th className={th}>Chuyền</th>
              <th className={th}>Ngày KH</th>
              <th className={th}>Giờ BĐ</th>
              <th className={th}>Giờ KT</th>
              <th className={th}>Thợ in</th>
              <th className={th}>Định mức</th>
              <th className={th} title="BTP khác kế hoạch — thêm 1 đầu tấm vải">BTP</th>
              <th className={th}>Kết quả</th>
              <th className={th} aria-label="Bỏ dòng" />
            </tr>
            <tr className="bg-primary-wash/60">
              <td className={`${td} text-xs font-semibold text-primary`} colSpan={6}>Nhập chung — áp cho mọi dòng</td>
              <td className={td}><ChonChuyen chuyen={chuyen} value={chung.chuyenId} trong="— chọn chung —" onChange={(v) => datChung('chuyenId', v)} /></td>
              <td className={td}>
                <NgayInput value={chung.ngay} onChange={(e) => datChung('ngay', e.target.value)}
                  className="h-9 w-[8.5rem] rounded-input border border-line px-2 text-sm focus:border-primary focus:outline-none" />
              </td>
              <td className={td}><OGio value={chung.gioBd} onChange={(v) => datChung('gioBd', v)} /></td>
              <td className={td}><OGio value={chung.gioKt} onChange={(v) => datChung('gioKt', v)} /></td>
              <td className={`${td} min-w-[14rem]`}>
                <NhieuNguoiSelect value={chung.thoIn} onChange={(v) => datChung('thoIn', v)} options={users} placeholder="Thợ in chung..." />
              </td>
              <td className={td}>
                <Input inputMode="numeric" value={chung.dinhMuc} placeholder="SP/giờ" className="w-24"
                  onChange={(e) => datChung('dinhMuc', e.target.value.replace(/\D/g, '').slice(0, 7))} />
              </td>
              <td className={`${td} text-center`}>
                <input type="checkbox" className="mt-2.5 h-4 w-4 accent-primary" checked={!!chung.btp}
                  onChange={(e) => {
                    const v = e.target.checked;
                    setChung((c) => ({ ...c, btp: v }));
                    setDong((x) => x.map((r) => (sua(r) && !r.ep ? { ...r, f: { ...r.f, btp: v }, kq: null } : r)));
                  }} />
              </td>
              <td className={td} colSpan={2} />
            </tr>
          </thead>
          <tbody>
            {dong.length === 0 ? (
              <tr><td colSpan={15} className="px-3 py-8 text-center text-ink-soft">Chưa chọn đợt vải nào.</td></tr>
            ) : dong.map((r, i) => {
              const g = r.g;
              const dots = g._dots || [g];
              const khoa = !sua(r) || dang;
              const loi = sua(r) ? loiDong(r) : '';
              const doi = COT.concat(['sl']).filter((k) => String(r.f[k] ?? '') !== String(r.goc[k] ?? ''));
              const vien = (k) => (doi.includes(k) ? 'rounded-input ring-2 ring-amber-300' : '');
              const cd = nhanCongDoan(g.luong_sx, g.giai_doan, g.phuong_an_in);
              const gc = laChuyenGiaCong(chuyen, r.f.chuyenId);
              return (
                <tr key={r.key} className={`border-t border-line/60 ${r.kq?.ok ? 'bg-emerald-50/60 dark:bg-emerald-950/20' : ''}`}>
                  <td className={`${td} tabular-nums text-ink-soft`}>{i + 1}</td>
                  <td className={td}>
                    <div className="max-w-[15rem] whitespace-normal break-words text-xs">
                      <div className="font-medium text-ink">{g.ma_phan}{cd ? <span className="ml-1 text-orange-700 dark:text-orange-300">· {cd}</span> : null}</div>
                      {(dots.length > 1 || !g.qc_done) && (
                        <div className="text-ink-soft">{[dots.length > 1 ? `${dots.length} đợt` : '', !g.qc_done ? 'chờ Ready ⇒ KH tạm' : ''].filter(Boolean).join(' · ')}</div>
                      )}
                    </div>
                  </td>
                  <td className={td}><MauKichVai rows={dots} /></td>
                  <td className={td}>
                    <div className="max-w-[12rem] whitespace-normal break-words text-xs">
                      <div className="text-ink">{[g.ten_khach_hang, g.ma_don_hang].filter(Boolean).join(' · ')}</div>
                      {g.nha_gia_cong && <div className="text-ink-soft">NGC {g.nha_gia_cong}</div>}
                    </div>
                  </td>
                  <td className={`${td} text-right tabular-nums text-ink-soft`}>{fmtNum(conCua(g))}</td>
                  <td className={`${td} text-right`}>
                    <div className={vien('sl')}>
                      <Input type="number" min={1} value={r.f.sl} disabled={khoa} className="w-24 text-right"
                        onChange={(e) => datO(r.key, 'sl', e.target.value)} />
                    </div>
                  </td>
                  <td className={td}><div className={vien('chuyenId')}><ChonChuyen chuyen={chuyen} value={r.f.chuyenId} trong="— chọn —" disabled={khoa} onChange={(v) => datO(r.key, 'chuyenId', v)} /></div></td>
                  <td className={td}>
                    <div className={vien('ngay')}>
                      <NgayInput value={r.f.ngay} disabled={khoa} onChange={(e) => datO(r.key, 'ngay', e.target.value)}
                        className="h-9 w-[8.5rem] rounded-input border border-line px-2 text-sm focus:border-primary focus:outline-none" />
                    </div>
                  </td>
                  <td className={td}><div className={vien('gioBd')}><OGio value={r.f.gioBd} onChange={(v) => !khoa && datO(r.key, 'gioBd', v)} /></div></td>
                  <td className={td}><div className={vien('gioKt')}><OGio value={r.f.gioKt} onChange={(v) => !khoa && datO(r.key, 'gioKt', v)} /></div></td>
                  <td className={`${td} min-w-[14rem]`}>
                    <div className={vien('thoIn')}>
                      <NhieuNguoiSelect value={r.f.thoIn} onChange={(v) => !khoa && datO(r.key, 'thoIn', v)} options={users} placeholder="Thợ in..." />
                    </div>
                  </td>
                  <td className={td}>
                    <div className={vien('dinhMuc')}>
                      <Input inputMode="numeric" value={r.f.dinhMuc} disabled={khoa} placeholder="SP/giờ" className="w-24"
                        onChange={(e) => datO(r.key, 'dinhMuc', e.target.value.replace(/\D/g, '').slice(0, 7))} />
                    </div>
                  </td>
                  <td className={`${td} text-center`}>
                    {!r.ep && (
                      <input type="checkbox" className="mt-2.5 h-4 w-4 accent-primary" checked={!!r.f.btp} disabled={khoa}
                        onChange={(e) => datO(r.key, 'btp', e.target.checked)} />
                    )}
                  </td>
                  <td className={`${td} min-w-[11rem] max-w-[18rem] whitespace-normal text-xs`}>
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
