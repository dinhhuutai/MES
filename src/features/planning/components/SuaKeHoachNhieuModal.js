import { useEffect, useMemo, useState } from 'react';
import Modal from '../../../components/common/Modal';
import Button from '../../../components/common/Button';
import Spinner from '../../../components/common/Spinner';
import Icon from '../../../components/common/Icon';
import TimeSelect from '../../../components/common/TimeSelect';
import NgayInput from '../../../components/common/NgayInput';
import NhieuNguoiSelect from '../../../components/common/NhieuNguoiSelect';
import { Input, Select, Textarea } from '../../../components/common/controls';
import { getReplanDetail, suaKeHoachTuDsRelease, listChuyen } from '../../../services/planningService';
import { listUserOptions } from '../../../services/userService';
import { fmtNum } from '../../../utils/format';
import { chuanDinhMuc } from './DinhMucField';
import { laChuyenGiaCong } from '../utils/chuyenGiaCong';
import { ngayStr, gioStr, mkTs } from '../../system/components/QuanTriToanCanh';

// SỬA KẾ HOẠCH NHIỀU LỆNH CÙNG LÚC (17/12/2026, người dùng: "modal danh sách release cho mỗi dòng thêm ô checkbox để chọn và sửa kế
//   hoạch cùng lúc nhiều phần, modal gần full màn hình, mỗi dòng theo hàng ngang, có ô nhập 1 lần cho nhiều dòng theo ô tổng").
// Đơn vị sửa = LỆNH (kế hoạch nằm ở lệnh — lệnh gom set nhiều phần in vẫn 1 dòng). Mỗi dòng gọi CHÍNH API sửa kế hoạch của sidebar
//   (`suaKeHoachTuDsRelease` ⇒ BE `replan` choDaChay: chặn / trần SL / báo ERP hủy cũ + gửi mới y như sửa từng lệnh), lần lượt từng
//   lệnh — không gộp ERP, lỗi dòng nào báo dòng đó, dòng đã lưu khóa lại. Chỉ gửi lệnh CÓ đổi; trong lệnh chỉ gửi thợ in / định mức /
//   SL khi đổi (không gửi = giữ). SL release sửa được khi lệnh có 1 đợt vải (nhiều đợt ⇒ sửa từng đợt ở sidebar). 1 lý do chung.
// HÀNG "NHẬP CHUNG" (đầu bảng): đổi ô nào ⇒ ô đó của MỌI dòng chưa lưu đổi theo; sau đó vẫn sửa riêng từng dòng được. Xóa trắng ô
//   chung ⇒ ô đó của từng dòng về lại giá trị đang lưu (muốn xóa thợ in / định mức của 1 lệnh thì xóa ở chính dòng đó).
const COT = ['chuyenId', 'ngay', 'gioBd', 'gioKt', 'thoIn', 'dinhMuc'];
const CHUNG_TRONG = { chuyenId: '', ngay: '', gioBd: '', gioKt: '', thoIn: '', dinhMuc: '' };
const SONG_SONG = 4; // số lệnh tải chi tiết cùng lúc
const TEN_TT = { RELEASE_1: 'Test Run', RELEASE_2: 'Chờ chạy', SAN_XUAT: 'Sản xuất', HOAN_TAT: 'Hoàn tất', GIA_CONG: 'Gia công' };

// Chọn chuyền gọn cho 1 ô bảng — nhóm theo loại chuyền (`optgroup`). Dùng chung modal Release 1 nhiều phần in.
// `loai` (mã loại chuyền, vd MAY) = chỉ liệt kê chuyền loại đó (vẫn giữ chuyền đang chọn) — nút loại chuyền ở Release 1 nhiều phần in.
export function ChonChuyen({ chuyen, value, onChange, trong, disabled, loai = '' }) {
  const nhom = useMemo(() => {
    const m = new Map();
    (chuyen || []).filter((c) => !loai || c.ma_loai_chuyen === loai || String(c.id) === String(value)).forEach((c) => {
      const k = c.loai_chuyen || 'Khác';
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(c);
    });
    return [...m.entries()];
  }, [chuyen, loai, value]);
  return (
    <Select value={value || ''} disabled={disabled} onChange={(e) => onChange(e.target.value)} className="!h-9 min-w-[9rem] !px-2">
      <option value="">{trong}</option>
      {nhom.map(([loai, ds]) => (
        <optgroup key={loai} label={loai}>
          {ds.map((c) => <option key={c.id} value={c.id}>{c.ma_chuyen}{c.ten_chuyen && c.ten_chuyen !== c.ma_chuyen ? ` · ${c.ten_chuyen}` : ''}</option>)}
        </optgroup>
      ))}
    </Select>
  );
}

const fDetail = (d) => {
  const dots = d.dot_vai || [];
  return {
    chuyenId: d.chuyen_id || '', ngay: ngayStr(d.ngay_ke_hoach), gioBd: gioStr(d.tg_bd_kh), gioKt: gioStr(d.tg_kt_kh),
    thoIn: d.tho_in_kh || '', dinhMuc: d.dinh_muc_kh == null ? '' : String(d.dinh_muc_kh),
    sl: dots.length === 1 ? String(dots[0].so_luong ?? '') : '',
  };
};

// Các ô đã đổi so với lúc tải.
const oDoi = (r) => (r.f && r.goc ? [...COT, 'sl'].filter((k) => String(r.f[k] ?? '') !== String(r.goc[k] ?? '')) : []);

// Lỗi nhập của 1 dòng (chặn trước khi gửi; BE vẫn kiểm lại).
function loiDong(r, chuyen) {
  if (!r.f) return '';
  if (!r.f.ngay) return 'Chọn ngày kế hoạch';
  const dots = r.d?.dot_vai || [];
  if (dots.length === 1 && String(r.f.sl) !== String(r.goc.sl)) {
    const n = Number(r.f.sl);
    if (r.f.sl === '' || !Number.isInteger(n) || n <= 0) return 'SL release phải là số nguyên > 0';
    if (n > Number(dots[0].toi_da)) return `SL release tối đa ${fmtNum(dots[0].toi_da)}`;
  }
  if (r.daChay && r.f.chuyenId !== r.goc.chuyenId && laChuyenGiaCong(chuyen, r.f.chuyenId)) {
    return 'Lệnh đã chạy — không đổi sang chuyền gia công';
  }
  return '';
}

// Ô giờ trong bảng ngang (2 modal nhiều dòng): 2 select giờ / phút cố định bề rộng — không thì cột bị bảng co lại, chữ giờ bị che.
export function OGio(props) {
  return <div className="w-max [&_select]:!w-[5rem] [&_select]:shrink-0"><TimeSelect minuteStep={5} {...props} /></div>;
}

// Ô "Phần in · Màu vải · Kích vải" (2 modal nhiều dòng): code phần (+ công đoạn), dưới là màu vải · kích vải — gom không trùng
//   (lệnh / dòng nhiều đợt cùng phần in lặp lại). Bề rộng cố định ⇒ code phần không bị bảng bóp xuống từng chữ.
export function PhanInO({ rows, cd }) {
  const ds = (k) => [...new Set((rows || []).map((x) => x?.[k]).filter(Boolean))].join(', ');
  const vai = [ds('mau_vai'), ds('kich_vai')].filter(Boolean).join(' · ');
  return (
    <div className="w-52 whitespace-normal break-words text-xs">
      <div className="font-medium text-ink">{ds('ma_phan') || '—'}{cd ? <span className="ml-1 text-orange-700 dark:text-orange-300">· {cd}</span> : null}</div>
      {vai && <div className="text-ink-soft">{vai}</div>}
    </div>
  );
}

const O_NGAY = 'h-9 w-full rounded-input border border-line px-2 text-sm focus:border-primary focus:outline-none';

// Class bảng ngang của 2 modal: ô nhập cao 9 (trừ checkbox).
export const GON_BANG = '[&_select]:!h-9 [&_input:not([type=checkbox])]:!h-9';

/**
 * @param {Array} lenhs [{ lenh_id, ma_lenh_san_xuat, lenh_trang_thai, rows: [dòng Danh sách release của lệnh] }]
 * @param {Function} onDone (ids lệnh đã lưu) — nơi gọi tải lại danh sách.
 */
export default function SuaKeHoachNhieuModal({ open, onClose, lenhs, show, onDone }) {
  const [dong, setDong] = useState([]);
  const [chuyen, setChuyen] = useState([]);
  const [users, setUsers] = useState([]);
  const [chung, setChung] = useState(CHUNG_TRONG);
  const [lyDo, setLyDo] = useState('');
  const [dang, setDang] = useState(false);

  // Danh mục chuyền / người — tải 1 lần.
  useEffect(() => {
    if (!open) return;
    if (!chuyen.length) listChuyen().then((r) => setChuyen(r.data || [])).catch(() => setChuyen([]));
    if (!users.length) listUserOptions({ limit: 500 }).then((r) => setUsers(r.data || [])).catch(() => {});
  }, [open, chuyen.length, users.length]);

  // Mở modal ⇒ dựng dòng từ lệnh đã chọn rồi tải kế hoạch hiện tại của từng lệnh (`GET /replan/:id`, song song có giới hạn).
  useEffect(() => {
    if (!open) return undefined;
    let song = true;
    const ds = (lenhs || []).map((l) => ({
      id: l.lenh_id, ma: l.ma_lenh_san_xuat, tt: l.lenh_trang_thai, rows: l.rows || [],
      tai: true, loiTai: '', d: null, f: null, goc: null, daChay: false, kq: null,
    }));
    setDong(ds); setChung(CHUNG_TRONG); setLyDo('');
    const hang = ds.map((r) => r.id);
    const chay = async () => {
      while (song && hang.length) {
        const id = hang.shift();
        try {
          // eslint-disable-next-line no-await-in-loop
          const d = (await getReplanDetail(id)).data || {};
          if (!song) return;
          const f = fDetail(d);
          setDong((x) => x.map((r) => (r.id === id ? {
            ...r, tai: false, d, f, goc: f, tt: d.trang_thai || r.tt, daChay: !!d.co_phieu && d.trang_thai !== 'GIA_CONG',
          } : r)));
        } catch (e) {
          if (!song) return;
          setDong((x) => x.map((r) => (r.id === id ? { ...r, tai: false, loiTai: e.message || 'Không tải được kế hoạch' } : r)));
        }
      }
    };
    for (let i = 0; i < SONG_SONG; i += 1) chay();
    return () => { song = false; };
  }, [open, lenhs]);

  const sua = (r) => !r.tai && !r.loiTai && !r.kq?.ok && !!r.f;
  const datO = (id, k, v) => setDong((x) => x.map((r) => (r.id === id && sua(r) ? { ...r, f: { ...r.f, [k]: v }, kq: null } : r)));
  // Ô NHẬP CHUNG ⇒ áp cho mọi dòng còn sửa được; xóa trắng ô chung = trả ô đó của từng dòng về giá trị đang lưu.
  const datChung = (k, v) => {
    setChung((c) => ({ ...c, [k]: v }));
    setDong((x) => x.map((r) => (sua(r) ? { ...r, f: { ...r.f, [k]: v === '' ? r.goc[k] : v }, kq: null } : r)));
  };
  const boDong = (id) => setDong((x) => x.filter((r) => r.id !== id));

  const canLuu = dong.filter((r) => sua(r) && oDoi(r).length > 0);
  const loiNhap = canLuu.map((r) => [r, loiDong(r, chuyen)]).filter(([, l]) => l);
  const dangTai = dong.some((r) => r.tai);

  const luu = async () => {
    if (!lyDo.trim()) { show('Nhập lý do sửa kế hoạch', 'error'); return; }
    if (loiNhap.length) { show(`${loiNhap.length} dòng nhập chưa đúng — xem ô báo đỏ`, 'error'); return; }
    setDang(true);
    const ok = []; let hong = 0;
    for (const r of canLuu) {
      const doi = oDoi(r);
      const body = {
        ngayKeHoach: r.f.ngay, lyDo: lyDo.trim(), chuyenId: r.f.chuyenId || null,
        tgBdKh: mkTs(r.f.ngay, r.f.gioBd), tgKtKh: mkTs(r.f.ngay, r.f.gioKt),
        ...(doi.includes('thoIn') ? { thoIn: r.f.thoIn } : {}),
        ...(doi.includes('dinhMuc') ? { dinhMuc: chuanDinhMuc(r.f.dinhMuc) } : {}),
        ...(doi.includes('sl') && (r.d?.dot_vai || []).length === 1 ? { slRelease: { [r.d.dot_vai[0].dot_vai_id]: Number(r.f.sl) } } : {}),
      };
      setDong((x) => x.map((y) => (y.id === r.id ? { ...y, kq: { dang: true } } : y)));
      try {
        // eslint-disable-next-line no-await-in-loop
        await suaKeHoachTuDsRelease(r.id, body);
        ok.push(r.id);
        setDong((x) => x.map((y) => (y.id === r.id ? { ...y, kq: { ok: true } } : y)));
      } catch (e) {
        hong += 1;
        setDong((x) => x.map((y) => (y.id === r.id ? { ...y, kq: { ok: false, msg: e.message || 'Lưu thất bại' } } : y)));
      }
    }
    setDang(false);
    if (ok.length) onDone(ok);
    if (hong) show(`Đã sửa ${ok.length} lệnh — ${hong} lệnh lỗi (xem cột Kết quả)`, 'error');
    else { show(`Đã sửa kế hoạch ${ok.length} lệnh — đang báo ERP`); onClose(); }
  };

  const th = 'border border-line/70 px-2 py-2 text-left text-xs font-semibold text-ink-soft whitespace-nowrap';
  const td = 'border-x border-line/40 px-2 py-1.5 align-top';
  const soDoi = canLuu.length;

  return (
    <Modal open={open} onClose={() => (dang ? null : onClose())} size="full" lapDay
      title={`Sửa kế hoạch ${dong.length} lệnh`}
      footer={(
        <>
          <Button chiXemOk variant="secondary" onClick={onClose} disabled={dang}>Đóng</Button>
          <Button onClick={luu} loading={dang} disabled={dang || dangTai || !soDoi || !lyDo.trim()}>
            Lưu kế hoạch {soDoi ? `(${soDoi} lệnh đổi)` : ''}
          </Button>
        </>
      )}>
      <div className="shrink-0 space-y-2 pb-2">
        <p className="text-xs text-ink-soft">
          Hàng <b className="text-ink">Nhập chung</b> đầu bảng: đổi ô nào thì ô đó của mọi dòng đổi theo — sau đó vẫn sửa riêng từng dòng
          (xóa trắng ô chung = trả về như cũ).
          Chỉ lệnh có thay đổi mới được lưu; lưu từng lệnh, mỗi lệnh hệ thống hủy kế hoạch cũ bên ERP rồi gửi kế hoạch mới.
          Lệnh đã chạy chỉ đổi thông tin kế hoạch (SL release không dưới SL đã in).
        </p>
        <div className="flex flex-wrap items-start gap-2">
          <label className="w-full text-sm font-medium text-ink sm:w-auto sm:pt-2">Lý do <span className="text-danger">*</span></label>
          <Textarea rows={1} value={lyDo} onChange={(e) => setLyDo(e.target.value)} placeholder="vd: dời kế hoạch theo điều độ ngày..."
            className="min-w-[16rem] flex-1" />
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-auto rounded-control border border-line">
        <table className={`w-full border-collapse text-sm ${GON_BANG}`}>
          <thead className="sticky top-0 z-10 bg-surface">
            <tr className="bg-surface-muted">
              <th className={th}>#</th>
              <th className={th}>Lệnh</th>
              <th className={th}>Khách · Đơn</th>
              <th className={th}>Phần in · Màu vải · Kích vải</th>
              <th className={th}>Chuyền · Ngày KH</th>
              <th className={th}>Giờ BĐ</th>
              <th className={th}>Giờ KT</th>
              <th className={th}>SL release</th>
              <th className={th}>Thợ in KH</th>
              <th className={th}>Định mức</th>
              <th className={th}>Kết quả</th>
              <th className={th} aria-label="Bỏ dòng" />
            </tr>
            <tr className="bg-primary-wash/60">
              <td className={`${td} text-xs font-semibold text-primary`} colSpan={4}>
                Nhập chung — áp cho mọi dòng
              </td>
              <td className={td}>
                <div className="w-44 space-y-1.5">
                  <ChonChuyen chuyen={chuyen} value={chung.chuyenId} trong="— không đổi —" onChange={(v) => datChung('chuyenId', v)} />
                  <NgayInput value={chung.ngay} onChange={(e) => datChung('ngay', e.target.value)} className={O_NGAY} />
                </div>
              </td>
              <td className={td}><OGio value={chung.gioBd} onChange={(v) => datChung('gioBd', v)} /></td>
              <td className={td}><OGio value={chung.gioKt} onChange={(v) => datChung('gioKt', v)} /></td>
              <td className={`${td} text-xs text-ink-soft`}>—</td>
              <td className={td}>
                <div className="w-56"><NhieuNguoiSelect value={chung.thoIn} onChange={(v) => datChung('thoIn', v)} options={users} placeholder="Thợ in chung..." /></div>
              </td>
              <td className={td}>
                <div className="w-28">
                  <Input inputMode="numeric" value={chung.dinhMuc} placeholder="SP/giờ"
                    onChange={(e) => datChung('dinhMuc', e.target.value.replace(/\D/g, '').slice(0, 7))} />
                </div>
              </td>
              <td className={td} colSpan={2} />
            </tr>
          </thead>
          <tbody>
            {dong.length === 0 ? (
              <tr><td colSpan={12} className="px-3 py-8 text-center text-ink-soft">Chưa chọn lệnh nào.</td></tr>
            ) : dong.map((r, i) => {
              const doi = oDoi(r);
              const loi = sua(r) && doi.length ? loiDong(r, chuyen) : '';
              const dots = r.d?.dot_vai || [];
              const khoa = !sua(r) || dang;
              const vien = (k) => (doi.includes(k) ? 'rounded-input ring-2 ring-amber-300' : '');
              const dsChuyen = r.daChay ? chuyen.filter((c) => c.id === r.goc?.chuyenId || !laChuyenGiaCong(chuyen, c.id)) : chuyen;
              const dau = r.rows[0] || {};
              return (
                <tr key={r.id} className={`border-t border-line/60 ${r.kq?.ok ? 'bg-emerald-50/60 dark:bg-emerald-950/20' : ''}`}>
                  <td className={`${td} text-ink-soft tabular-nums`}>{i + 1}</td>
                  <td className={`${td} whitespace-nowrap`}>
                    <div className="font-medium text-ink">{r.ma || '—'}</div>
                    <div className="text-[11px] text-ink-soft">{TEN_TT[r.tt] || r.tt || ''}{r.daChay ? ' · đã chạy' : ''}</div>
                  </td>
                  <td className={td}>
                    <div className="w-40 whitespace-normal break-words text-xs text-ink">
                      {[dau.ten_khach_hang, dau.ma_don_hang].filter(Boolean).join(' · ') || '—'}
                    </div>
                  </td>
                  <td className={td}><PhanInO rows={r.rows} /></td>
                  {r.tai || r.loiTai ? (
                    <td className={td} colSpan={6}>
                      {r.tai ? <span className="inline-flex items-center gap-2 text-xs text-ink-soft"><Spinner size={14} />Đang tải kế hoạch…</span>
                        : <span className="text-xs text-danger">{r.loiTai}</span>}
                    </td>
                  ) : (
                    <>
                      <td className={td}>
                        <div className="w-44 space-y-1.5">
                          <div className={vien('chuyenId')}><ChonChuyen chuyen={dsChuyen} value={r.f.chuyenId} trong="— chọn —" disabled={khoa} onChange={(v) => datO(r.id, 'chuyenId', v)} /></div>
                          <div className={vien('ngay')}>
                            <NgayInput value={r.f.ngay} disabled={khoa} onChange={(e) => datO(r.id, 'ngay', e.target.value)} className={O_NGAY} />
                          </div>
                        </div>
                      </td>
                      <td className={td}><div className={vien('gioBd')}><OGio value={r.f.gioBd} onChange={(v) => !khoa && datO(r.id, 'gioBd', v)} /></div></td>
                      <td className={td}><div className={vien('gioKt')}><OGio value={r.f.gioKt} onChange={(v) => !khoa && datO(r.id, 'gioKt', v)} /></div></td>
                      <td className={td}>
                        {dots.length === 1 ? (
                          <div className={`w-28 ${vien('sl')}`}>
                            <Input type="number" min={1} max={dots[0].toi_da} value={r.f.sl} disabled={khoa} className="text-right"
                              title={`Tối đa ${fmtNum(dots[0].toi_da)} (vải về ${fmtNum(dots[0].so_luong_vai_ve)}${Number(dots[0].da_release_khac) > 0 ? `, lệnh khác giữ ${fmtNum(dots[0].da_release_khac)}` : ''})`}
                              onChange={(e) => datO(r.id, 'sl', e.target.value)} />
                          </div>
                        ) : (
                          <span className="text-xs text-ink-soft" title="Lệnh nhiều đợt vải — sửa SL từng đợt ở sidebar (bấm dòng ở Danh sách release)">
                            {fmtNum(dots.reduce((a, d) => a + (Number(d.so_luong) || 0), 0))} · {dots.length} đợt
                          </span>
                        )}
                      </td>
                      <td className={td}>
                        <div className={`w-56 ${vien('thoIn')}`}>
                          <NhieuNguoiSelect value={r.f.thoIn} onChange={(v) => !khoa && datO(r.id, 'thoIn', v)} options={users} placeholder="Thợ in..." />
                        </div>
                      </td>
                      <td className={td}>
                        <div className={`w-28 ${vien('dinhMuc')}`}>
                          <Input inputMode="numeric" value={r.f.dinhMuc} disabled={khoa} placeholder="SP/giờ"
                            onChange={(e) => datO(r.id, 'dinhMuc', e.target.value.replace(/\D/g, '').slice(0, 7))} />
                        </div>
                      </td>
                    </>
                  )}
                  <td className={`${td} min-w-[10rem] max-w-[16rem] whitespace-normal text-xs`}>
                    {r.kq?.dang ? <span className="inline-flex items-center gap-1.5 text-ink-soft"><Spinner size={12} />Đang lưu…</span>
                      : r.kq?.ok ? <span className="font-semibold text-success">Đã lưu</span>
                        : r.kq && !r.kq.ok ? <span className="text-danger">{r.kq.msg}</span>
                          : loi ? <span className="text-danger">{loi}</span>
                            : doi.length ? <span className="text-amber-700 dark:text-amber-300">Có thay đổi</span>
                              : <span className="text-ink-soft">Không đổi</span>}
                  </td>
                  <td className={td}>
                    {!dang && !r.kq?.ok && (
                      <button type="button" onClick={() => boDong(r.id)} title="Bỏ lệnh này khỏi danh sách sửa"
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
