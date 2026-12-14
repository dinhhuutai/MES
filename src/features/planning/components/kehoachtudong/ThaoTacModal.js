import { useEffect, useMemo, useState } from 'react';
import Icon from '../../../../components/common/Icon';
import Button from '../../../../components/common/Button';
import Modal from '../../../../components/common/Modal';
import { Input } from '../../../../components/common/controls';
import { fmtNum } from '../../../../utils/format';
import { khop } from '../../../../utils/timKiem';
import { gioPhut, ngayCua, ngayNgan, thuCua, tinhLich } from '../../utils/xepLich';
import { CACH, chenhLech, loiMay, tenChung, thaoTac, timLai, timMon } from '../../utils/thaoTacLich';
import { keHoachCu } from './ChiTietKhoi';

// Các hộp hỏi của trang Kế hoạch tự động: chọn cách xếp khi thả phần in này lên phần in kia · chọn phần in để đổi / ghép · lưu thay đổi · hủy kế hoạch.

const luc = (bd, kt) => `${thuCua(ngayCua(bd))} ${ngayNgan(ngayCua(bd))} ${gioPhut(bd)}–${gioPhut(kt)}`;
const noiO = (x) => (x && x.may ? `${x.may} · ${luc(x.bd, x.kt)}` : 'Chưa có chỗ');

const TEN_CACH = { CHUNG: 'Chạy chung', CHEN: 'Chèn vào, dời các phần sau', DOI: 'Đổi chỗ cho nhau', THAY: 'Thay thế' };
// Hình minh họa: xanh = phần in đang cầm, xám = phần in tại chỗ. [trái %, rộng %, hàng, màu]
const HINH = {
  CHUNG: [[8, 44, 0, 1], [8, 34, 1, 0]],
  CHEN: [[8, 28, 0, 1], [40, 28, 0, 0], [72, 22, 0, 2]],
  DOI: [[8, 32, 0, 1], [58, 32, 0, 0]],
  THAY: [[8, 34, 0, 1], [58, 34, 1, 0]],
};
const MAU = ['bg-slate-400', 'bg-primary', 'bg-slate-300'];
const Hinh = ({ cach }) => (
  <span className="relative block h-9 w-20 shrink-0 rounded bg-surface-muted" aria-hidden="true">
    {HINH[cach].map(([l, w, h, m]) => <span key={`${l}-${h}`} className={`absolute h-3 rounded-sm ${MAU[m]}`} style={{ left: `${l}%`, width: `${w}%`, top: h ? 20 : HINH[cach].some((x) => x[2]) ? 4 : 12 }} />)}
    {cach === 'DOI' && <Icon name="shuffle" size={11} className="absolute left-[44%] top-[13px] text-ink-soft" />}
  </span>
);

// `hoi` = { nguon, dich }. Mỗi cách tính thử luôn lịch sau khi làm để hiện kết quả trước khi chọn.
export function CachXepModal({ hoi, duLieu, dsViec, kq, sua, onChon, onDong }) {
  const ds = useMemo(() => {
    const S = timMon(kq, hoi.nguon); const T = timMon(kq, hoi.dich);
    return { S, T, cach: CACH.map((cach) => {
      const r = thaoTac({ duLieu, dsViec, kq }, sua, { cach, ...hoi });
      if (r.loi) return { cach, loi: r.loi };
      const moi = tinhLich(duLieu, dsViec, r.sua);
      return { cach, S: timLai(kq, moi, hoi.nguon), T: timLai(kq, moi, hoi.dich), ...chenhLech(kq, moi, sua, r.sua) };
    }) };
  }, [hoi, duLieu, dsViec, kq, sua]);
  if (!ds.S || !ds.T) return null;
  const dong = (ten, cu, moi) => (
    <span className="flex items-baseline gap-1.5 text-xs text-ink-soft">
      <span className="min-w-0 truncate font-medium text-ink">{ten}</span>
      <span className="shrink-0 tabular-nums">{moi ? (noiO(moi) === noiO(cu) ? 'giữ chỗ' : noiO(moi)) : 'chưa có chỗ'}</span>
    </span>
  );
  return (
    <Modal open onClose={onDong} size="md" title="Xếp hai phần in này thế nào?">
      <div className="mb-3 grid grid-cols-2 gap-2 text-sm">
        {[[ds.S, 'bg-primary'], [ds.T, 'bg-slate-400']].map(([x, mau]) => (
          <div key={mau} className="min-w-0 rounded-control border border-line px-3 py-2">
            <span className="flex items-center gap-1.5"><span className={`h-2.5 w-2.5 shrink-0 rounded-sm ${mau}`} /><span className="truncate font-semibold text-ink" title={x.ten}>{x.ten}</span></span>
            <span className="block text-xs text-ink-soft">{noiO(x)}</span>
          </div>
        ))}
      </div>
      <div className="space-y-2">
        {ds.cach.map((c) => (
          <button key={c.cach} type="button" data-cach={c.cach} disabled={!!c.loi} onClick={() => onChon(c.cach)}
            className="flex w-full items-center gap-3 rounded-control border border-line px-3 py-2.5 text-left transition hover:border-primary hover:bg-primary-wash disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-line disabled:hover:bg-transparent">
            <Hinh cach={c.cach} />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-ink">{TEN_CACH[c.cach]}</span>
              {c.loi ? <span className="block text-xs text-ink-soft">{c.loi}</span> : (
                <>
                  {dong(ds.S.ten, ds.S, c.S)}
                  {dong(ds.T.ten, ds.T, c.T)}
                  {(c.doi > 0 || c.tre > 0) && (
                    <span className="mt-0.5 flex flex-wrap gap-x-3 text-xs font-medium">
                      {c.doi > 0 && <span className="text-amber-700">{c.doi} kế hoạch đã xác nhận đổi giờ</span>}
                      {c.tre > 0 && <span className="text-danger">Thêm {c.tre} trễ hạn giao</span>}
                    </span>
                  )}
                </>
              )}
            </span>
            {!c.loi && <Icon name="chevron-right" size={16} className="shrink-0 text-ink-soft" />}
          </button>
        ))}
      </div>
    </Modal>
  );
}

// Chọn phần in để đổi / ghép với `dich` (dùng trên điện thoại hoặc khi phần kia ở xa trên lịch).
export function ChonPhanInModal({ dich, kq, onChon, onDong }) {
  const [q, setQ] = useState('');
  const T = timMon(kq, dich);
  const ds = useMemo(() => {
    const out = [];
    const cua = new Set(dich.loai === 'BAN' ? dich.ids : []); const viecT = T && T.viec ? T.viec.id : null;
    kq.khoi.filter((k) => k.thuTu === 0 && !k.viec.giuCho && k.viecId !== viecT && !cua.has(k.chung)).forEach((k) => out.push({ id: { loai: 'KHOI', id: k.id }, dong: k.dong, may: k.may, bd: k.bd, kt: k.kt, sl: k.viec.tongSl, loai: k.viec.ready ? 'Đã Ready' : 'Chờ Ready' }));
    [...kq.deLai, ...kq.chuaXep.filter((c) => !c.coKhoi).map((c) => c.viec)].filter((v) => v.id !== viecT && !v.giuCho)
      .forEach((v) => out.push({ id: { loai: 'VIEC', id: v.id }, dong: v.dong, sl: v.tongSl, loai: 'Để lại' }));
    kq.may.forEach((m) => m.khoang.filter((k) => k.ids && k.doi && !k.ids.some((i) => cua.has(i))).forEach((k) => {
      const rows = m.ban.filter((r) => k.ids.includes(r.id));
      out.push({ id: { loai: 'BAN', ids: k.ids }, dong: rows, may: m.ma, bd: k.bd, kt: k.kt, sl: rows.reduce((s, r) => s + r.sl, 0), loai: 'Đã lên kế hoạch' });
    }));
    // Phần in không chạy được trên máy này: để cuối danh sách, không chọn được.
    return out.map((x) => ({ ...x, loi: T ? loiMay(kq, timMon(kq, x.id), T.may) : '' })).sort((a, b) => Number(!!a.loi) - Number(!!b.loi) || (a.bd ?? Infinity) - (b.bd ?? Infinity));
  }, [kq, dich, T]);
  if (!T) return null;
  const loc = ds.filter((x) => !q.trim() || khop([...x.dong.flatMap((g) => [g.ma_phan, g.ma_hang, g.ten_khach_hang, g.mau_vai, g.ma_lenh]), x.may].filter(Boolean).join(' '), q));
  return (
    <Modal open onClose={onDong} size="md" title={<span className="block truncate">Đổi / ghép với {T.ten}</span>}>
      <div className="relative mb-2">
        <Icon name="search" size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Code phần, mã hàng, khách, máy…" className="!h-9 !pl-9" />
      </div>
      <div className="max-h-[56dvh] divide-y divide-line overflow-y-auto rounded-control border border-line">
        {!loc.length && <p className="px-4 py-8 text-center text-sm text-ink-soft">Không có phần in nào</p>}
        {loc.map((x) => (
          <button key={x.id.id || x.id.ids.join()} type="button" disabled={!!x.loi} onClick={() => onChon(x.id)} className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-primary-wash disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-ink">{tenChung(x.dong)}</span>
              <span className="block truncate text-xs text-ink-soft">{x.loi ? `${T.may} chưa có định mức` : [x.may ? `${x.may} · ${luc(x.bd, x.kt)}` : 'Chưa có chỗ', x.loai, x.dong[0].ten_khach_hang].filter(Boolean).join(' · ')}</span>
            </span>
            <span className="shrink-0 text-sm font-semibold tabular-nums text-ink">{fmtNum(x.sl)}</span>
          </button>
        ))}
      </div>
    </Modal>
  );
}

// Xem lại rồi lưu các kế hoạch đã xác nhận vừa dời / sửa. `rows` = các dòng đang có bản nháp.
export function LuuThayDoiModal({ rows, onLuu, onDong }) {
  const [lyDo, setLyDo] = useState('');
  return (
    <Modal open onClose={onDong} size="md" title={`Lưu ${rows.length} kế hoạch đã đổi`}
      footer={<><Button chiXemOk variant="ghost" onClick={onDong}>Đóng</Button><Button icon="save" onClick={() => onLuu(lyDo.trim())}>Lưu</Button></>}>
      <div className="max-h-[50dvh] divide-y divide-line overflow-y-auto">
        {rows.map((r) => {
          const doiCho = r.goc.may !== r.may || r.goc.bd !== `${ngayCua(r.bdKh)}T${gioPhut(r.bdKh)}` || r.goc.kt !== `${ngayCua(r.ktKh)}T${gioPhut(r.ktKh)}`;
          return (
            <div key={r.id} className="py-2 text-sm">
              <div className="flex items-baseline justify-between gap-2"><span className="truncate font-semibold text-ink">{r.ma_phan}</span><span className="shrink-0 text-xs text-ink-soft">{r.ma_lenh || 'Kế hoạch tạm'}</span></div>
              {doiCho && <div className="text-xs tabular-nums text-ink-soft">{keHoachCu(r)} <Icon name="arrow-right" size={12} className="inline" /> <b className="text-ink">{r.may} · {luc(r.bdKh, r.ktKh)}</b></div>}
              {r.goc.sl !== r.sl && <div className="text-xs tabular-nums text-ink-soft">SL {fmtNum(r.goc.sl)} <Icon name="arrow-right" size={12} className="inline" /> <b className="text-ink">{fmtNum(r.sl)}</b></div>}
              {(r.goc.tho_in || '') !== (r.tho_in || '') && <div className="text-xs text-ink-soft">Thợ in: <b className="text-ink">{r.tho_in || 'bỏ trống'}</b></div>}
            </div>
          );
        })}
      </div>
      <label className="mt-3 block text-xs text-ink-soft">Lý do (không bắt buộc)
        <Input value={lyDo} onChange={(e) => setLyDo(e.target.value)} className="mt-0.5 !h-9" />
      </label>
    </Modal>
  );
}

// Hủy 1 kế hoạch đã xác nhận. `coSau` = trên máy còn kế hoạch đứng sau nó để dời lên.
export function HuyKeHoachModal({ row, coSau, dangGui, onHuy, onDong }) {
  const [lyDo, setLyDo] = useState(''); const [keo, setKeo] = useState(true);
  useEffect(() => { setLyDo(''); setKeo(true); }, [row.id]);
  return (
    <Modal open onClose={onDong} size="sm" title="Hủy kế hoạch"
      footer={<><Button chiXemOk variant="ghost" onClick={onDong}>Đóng</Button><Button variant="danger" loading={dangGui} disabled={!lyDo.trim()} onClick={() => onHuy(lyDo.trim(), coSau && keo)}>Hủy kế hoạch</Button></>}>
      <p className="text-sm font-semibold text-ink">{row.ma_phan}</p>
      <p className="mb-3 text-xs text-ink-soft">{[row.ma_lenh || 'Kế hoạch tạm', row.may, luc(row.bd, row.kt), `SL ${fmtNum(row.sl)}`].join(' · ')}</p>
      <label className="block text-xs text-ink-soft">Lý do
        <Input autoFocus value={lyDo} onChange={(e) => setLyDo(e.target.value)} className="mt-0.5 !h-9" />
      </label>
      {coSau && (
        <label className="mt-3 flex items-center gap-2 text-sm text-ink">
          <input type="checkbox" className="h-4 w-4 accent-primary" checked={keo} onChange={(e) => setKeo(e.target.checked)} /> Dời các kế hoạch sau lên
        </label>
      )}
    </Modal>
  );
}
