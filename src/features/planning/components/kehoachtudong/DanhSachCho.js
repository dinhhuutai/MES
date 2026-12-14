import { useState } from 'react';
import Icon from '../../../../components/common/Icon';
import Button from '../../../../components/common/Button';
import Badge from '../../../../components/common/Badge';
import NhieuNguoiSelect from '../../../../components/common/NhieuNguoiSelect';
import { fmtNum, fmtDate } from '../../../../utils/format';
import { gioPhut, ngayNgan, thuCua } from '../../utils/xepLich';
import { chuCum, tenKhoi } from './LichMay';
import NhapDinhMuc from './NhapDinhMuc';

// BTP tích theo TỪNG phần in × lần chia ⇒ ghép / tách kế hoạch không làm mất dấu tích.
export const khoaBtp = (k) => k.dong.map((g) => `${g._key}#${k.thuTu}`);
export const coBtp = (btp, k) => khoaBtp(k).every((x) => btp[x]);

const Trong = ({ children }) => <p className="px-4 py-10 text-center text-sm text-ink-soft">{children}</p>;

// Khối chờ xác nhận, gom theo CA × MÁY: thợ in gõ 1 lần cho cả ca của máy, BTP theo từng khối.
export function DsXacNhan({ nhom, users, tho, onTho, btp, onBtp, onChon, chonId, onXacNhan, onXacNhanNhieu, lyDoKhoa, dangGui }) {
  if (!nhom.length) return <Trong>Không có phần in nào chờ xác nhận</Trong>;
  return nhom.map((n) => {
    const duoc = n.khoi.filter((k) => !lyDoKhoa(k));
    return (
      <section key={n.khoa} className="border-b border-line px-3 py-2.5">
        <div className="mb-1.5 flex items-center gap-2">
          <span className="text-sm font-bold text-ink">{n.may}</span>
          <span className="flex-1 truncate text-xs text-ink-soft">{n.ca ? `${thuCua(n.ca.ngay)} ${ngayNgan(n.ca.ngay)} · ca ${n.ca.ma}` : 'Ngoài ca'}</span>
          <Button variant="secondary" disabled={!duoc.length || !!dangGui} onClick={() => onXacNhanNhieu(duoc)} className="!px-3 !py-1.5 !text-xs max-lg:!py-2.5 max-lg:!text-sm">
            {duoc.length > 1 ? `Xác nhận ${duoc.length}` : 'Xác nhận'}
          </Button>
        </div>
        <div className="mb-1.5 lg:[&_input]:!h-8 lg:[&_input]:!text-xs">
          <NhieuNguoiSelect value={tho[n.khoa] || ''} onChange={(v) => onTho(n.khoa, v)} options={users} placeholder="Thợ in" />
        </div>
        <div className="space-y-1">
          {n.khoi.map((k) => {
            const khoa = lyDoKhoa(k);
            return (
              <div key={k.id} className={`flex items-center gap-2 rounded-control border px-2 py-1.5 max-lg:px-3 max-lg:py-2.5 ${chonId === k.id ? 'border-primary bg-primary-wash' : 'border-line'}`}>
                <button type="button" onClick={() => onChon(k)} className="min-w-0 flex-1 text-left">
                  <span className="flex items-center gap-1.5">
                    <span className={`h-2 w-2 shrink-0 rounded-full ${k.viec.ready ? 'bg-primary' : 'border border-primary'}`} title={k.viec.ready ? 'Đã Ready' : 'Chờ Ready'} />
                    <span className="truncate text-xs font-semibold text-ink max-lg:text-sm">{tenKhoi(k)}{k.dong.length > 1 ? ` (${chuCum(k)})` : ''}</span>
                  </span>
                  <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px] tabular-nums text-ink-soft max-lg:text-xs">
                    <span className="whitespace-nowrap">{fmtNum(k.tongSl)}{k.viec.slNgay ? ' trong ngày' : ''} · {gioPhut(k.bd)}–{gioPhut(k.kt)}</span>
                    {k.viec.han && <span className={`whitespace-nowrap ${k.han === 'TRE' ? 'font-semibold text-danger' : k.han === 'SAT' ? 'font-semibold text-amber-600' : ''}`}>· giao {ngayNgan(k.viec.han)}</span>}
                    {k.canhBao.some((c) => c !== 'Trễ hạn giao') && <Icon name="alert-triangle" size={12} className="text-amber-500" />}
                  </span>
                </button>
                <label className="flex shrink-0 cursor-pointer flex-col items-center gap-0.5 px-1 text-[10px] font-semibold leading-none text-ink-soft" title="BTP khác KH">
                  <input type="checkbox" className="h-4 w-4 accent-primary max-lg:h-5 max-lg:w-5" checked={coBtp(btp, k)} disabled={!!khoa} onChange={(e) => onBtp(k, e.target.checked)} /> BTP
                </label>
                <Button icon="check" loading={dangGui === k.id} disabled={!!khoa || !!dangGui} title={khoa || 'Xác nhận'} aria-label={`Xác nhận ${tenKhoi(k)}`} onClick={() => onXacNhan(k)} className="!gap-0 !px-2 !py-2 max-lg:!px-3.5 max-lg:!py-3" />
              </div>
            );
          })}
        </div>
      </section>
    );
  });
}

// HSKT chưa có định mức: nhập ngay tại dòng.
export function DsChuaDinhMuc({ viec, duLieu, onLuu, dangLuu }) {
  const [mo, setMo] = useState(null);
  const nhom = [...viec.reduce((m, v) => { const k = v.hskt_id || v.id; if (!m.has(k)) m.set(k, []); m.get(k).push(v); return m; }, new Map()).entries()];
  return (
    <>
      {!duLieu.erp_bat && nhom.length > 0 && <p className="border-b border-line bg-amber-50 px-4 py-2 text-xs text-amber-700">Chưa nối lấy định mức từ ERP — nhập tay bên dưới.</p>}
      {!nhom.length && <Trong>Mọi phần in đều có định mức</Trong>}
      {nhom.map(([k, ds]) => {
        const dong = ds.flatMap((v) => v.dong); const han = dong.map((g) => g.han_giao_hang).filter(Boolean).sort()[0];
        return (
          <div key={k} className="border-b border-line px-4 py-2.5">
            <button type="button" disabled={!ds[0].hskt_id} onClick={() => setMo(mo === k ? null : k)} className="flex w-full items-start gap-2 text-left">
              <span className="min-w-0 flex-1">
                <span className="block break-words text-xs font-semibold text-ink">{[...new Set(dong.map((g) => g.ma_phan))].join(', ')}</span>
                <span className="block text-[11px] text-ink-soft">{[ds[0].khach, `${fmtNum(dong.reduce((s, g) => s + Number(g.con_release), 0))} tấm`, han && `giao ${fmtDate(han)}`, ds[0].barcode_hskt ? `HSKT ${ds[0].barcode_hskt}` : 'chưa có HSKT'].filter(Boolean).join(' · ')}</span>
              </span>
              {ds[0].hskt_id && <Icon name={mo === k ? 'chevron-up' : 'chevron-down'} size={16} className="mt-0.5 shrink-0 text-ink-soft" />}
            </button>
            {mo === k && <div className="mt-2"><NhapDinhMuc may={duLieu.may} nhomMay={duLieu.nhom_may} dangLuu={dangLuu} onLuu={(b) => onLuu(ds[0].hskt_id, b)} /></div>}
          </div>
        );
      })}
    </>
  );
}

// Phần in người dùng để lại + phần in lịch không còn chỗ.
export function DsDeLai({ deLai, chuaXep, onXepLai }) {
  if (!deLai.length && !chuaXep.length) return <Trong>Không có phần in nào để lại</Trong>;
  const dong = (v, phai) => (
    <div key={v.id} className="flex items-center gap-2 border-b border-line px-4 py-2.5">
      <span className="min-w-0 flex-1">
        <span className="block truncate text-xs font-semibold text-ink">{v.dong.map((g) => g.ma_phan).join(', ')}</span>
        <span className="block text-[11px] text-ink-soft">{[v.khach, `${fmtNum(v.tongSl)} tấm`, v.han && `giao ${fmtDate(v.han)}`].filter(Boolean).join(' · ')}</span>
      </span>
      {phai}
    </div>
  );
  return (
    <>
      {chuaXep.map((x) => dong(x.viec, <Badge tone="warning">Còn {fmtNum(x.con)} chưa có chỗ</Badge>))}
      {deLai.map((v) => dong(v, <Button chiXemOk variant="secondary" onClick={() => onXepLai(v.id)} className="!px-3 !py-1.5 !text-xs">Xếp lại</Button>))}
    </>
  );
}
