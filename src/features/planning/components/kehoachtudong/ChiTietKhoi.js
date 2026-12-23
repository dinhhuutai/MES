import { useEffect, useState } from 'react';
import Icon from '../../../../components/common/Icon';
import Button from '../../../../components/common/Button';
import Badge from '../../../../components/common/Badge';
import TimeSelect from '../../../../components/common/TimeSelect';
import NhieuNguoiSelect from '../../../../components/common/NhieuNguoiSelect';
import { Input, Select } from '../../../../components/common/controls';
import { fmtNum, fmtDate } from '../../../../utils/format';
import { conToiKhoi, gioPhut, khoaNgay, ngayCua, phut, thuCua, ngayNgan } from '../../utils/xepLich';
import { tenChung } from '../../utils/thaoTacLich';
import NhapDinhMuc from './NhapDinhMuc';
import MoiNgay from './MoiNgay';
import { NHAN_BAN } from './LichMay';

const NGUON = { TAY: 'nhập tay', ERP: 'từ ERP', LICH_SU: 'theo kế hoạch trước', KE_HOACH: 'theo kế hoạch tạm' };
export const doDai = (p) => [p >= 60 && `${Math.floor(p / 60)} giờ`, p % 60 > 0 && `${Math.round(p % 60)} phút`].filter(Boolean).join(' ');

// Ô SL: gõ xong (rời ô / Enter) mới tính lại lịch — tính theo từng phím thì khối nhảy liên tục.
export function OSoLuong({ value, max, onDoi, disabled }) {
  const [v, setV] = useState(String(value));
  useEffect(() => { setV(String(value)); }, [value]);
  const chot = () => { const n = Math.round(Number(v)); if (n > 0 && n !== value) onDoi(Math.min(n, max)); else setV(String(value)); };
  return (
    <Input type="number" min="1" max={max} inputMode="numeric" value={v} disabled={disabled} onChange={(e) => setV(e.target.value)} onFocus={(e) => e.target.select()} onBlur={chot}
      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} className="!h-9 !px-2.5 text-right font-semibold tabular-nums" />
  );
}

const NutNho = ({ children, onClick, nguy }) => <button type="button" onClick={onClick} className={`text-xs font-medium hover:underline ${nguy ? 'text-danger' : 'text-primary'}`}>{children}</button>;
const duoiMa = (ma) => ma.split('-').slice(3).join('-') || ma;

const Dong = ({ ten, children }) => (
  <div className="flex items-start justify-between gap-3 py-1 text-sm">
    <span className="shrink-0 text-ink-soft">{ten}</span>
    <span className="min-w-0 text-right text-ink">{children}</span>
  </div>
);

// Chi tiết 1 KHỐI đề xuất: sửa máy / giờ / SL (cái này đổi thì cái kia tự đổi), BTP, thợ in, xác nhận.
//   `chungVoi` = tên kế hoạch đã xác nhận mà khối này chạy chung; `onTach(id việc)` tách 1 phần in khỏi nhóm đã ghép.
export default function ChiTietKhoi({ khoi, kq, duLieu, users, tho, onTho, btp, onBtp, onDat, onTuDong, onDeLai, onXacNhan, onGhep, onTach, chungVoi, dangGui, lyDoKhoa, onLuuDinhMuc, onLayErp, dangLuuDm, onSlNgay, dangLuuSl, chiXem, onDong }) {
  const [suaDm, setSuaDm] = useState(false);
  useEffect(() => { setSuaDm(false); }, [khoi.id]);
  const { viec } = khoi; const khoa = !!viec.giuCho;
  const con = conToiKhoi(kq, khoi);
  const dmMay = viec.dm[khoi.may] || {};
  const dongCo = viec.dong.filter((g) => con[g._key] > 0); // nhóm ghép: phần in đã xong ở khối trước thì không hiện lại
  const dmRieng = viec.thanhVien && new Set(viec.thanhVien.map((v) => v.dm[khoi.may].sp_gio)).size > 1;
  const du = viec.dong.reduce((s, g) => s + Math.max(0, con[g._key] - (khoi.sl[g._key] || 0)), 0);
  const mayChay = duLieu.may.filter((m) => viec.dm[m.ma]);
  // SL mỗi ngày: set in chung gán 1 số cho cả set; các phần in ghép tay thì mỗi phần 1 số.
  const oNgay = (viec.thanhVien || [viec]).map((v) => ({ id: v.id, khoa: [...new Set(v.dong.map(khoaNgay))], value: v.slNgay ? Math.max(...Object.values(v.slNgay)) : null,
    ten: viec.thanhVien ? `Mỗi ngày · ${duoiMa(v.dong[0].ma_phan)}` : v.dong.length > 1 ? `SL mỗi ngày (cả set ${v.dong.length})` : 'SL mỗi ngày' }));
  const doiGioBd = (ngay, gio) => { if (ngay && gio) onDat({ bd: phut(`${ngay}T${gio}`) }); };
  const doiGioKt = (gio) => {
    if (!gio) return;
    let kt = phut(`${ngayCua(khoi.bd)}T${gio}`);
    if (kt <= khoi.bd) kt += 1440;
    onDat({ kt });
  };
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-start gap-2 border-b border-line px-4 py-3">
        <div className="min-w-0 flex-1">
          <div className="break-words text-sm font-bold text-ink">{khoi.dong.map((g) => g.ma_phan).join(', ')}</div>
          <div className="mt-0.5 truncate text-xs text-ink-soft">{[viec.khach, viec.ma_hang].filter(Boolean).join(' · ')}</div>
        </div>
        <button type="button" onClick={onDong} aria-label="Đóng" className="rounded p-1 text-ink-soft hover:bg-surface-muted"><Icon name="x" size={18} /></button>
      </div>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3">
        <div className="flex flex-wrap gap-1.5">
          <Badge tone={viec.ready ? 'success' : 'info'} className={viec.ready ? '' : '!bg-violet-50 !text-violet-700'}>{viec.ready ? 'Đã Ready' : 'Chờ Ready'}</Badge>
          {viec.han && <Badge tone={khoi.han === 'TRE' ? 'danger' : khoi.han === 'SAT' ? 'warning' : 'default'}>Giao {fmtDate(viec.han)}</Badge>}
          {viec.thanhVien && <Badge tone="info">Chạy chung {khoi.dong.length} phần in</Badge>}
          {khoi.ghim && <Badge>Đã sửa tay</Badge>}
        </div>
        {chungVoi && <p className="flex items-center justify-between gap-2 text-xs text-ink-soft"><span className="min-w-0">Chạy chung với <b className="text-ink">{chungVoi}</b></span><NutNho onClick={onTuDong}>Tách ra</NutNho></p>}
        {khoi.canhBao.filter((c) => c !== 'Trễ hạn giao').map((c) => (
          <p key={c} className="flex items-center gap-1.5 text-xs font-medium text-amber-600"><Icon name="alert-triangle" size={14} /> {c}</p>
        ))}

        <div className="grid grid-cols-[84px_1fr] gap-2">
          <label className="text-xs text-ink-soft">Máy
            <Select value={khoi.may} disabled={khoa} onChange={(e) => onDat({ may: e.target.value })} className="mt-0.5 !h-9 !px-2 font-semibold">
              {mayChay.map((m) => <option key={m.ma} value={m.ma}>{m.ma}</option>)}
            </Select>
          </label>
          <label className="text-xs text-ink-soft">Ngày in
            <Input type="date" value={ngayCua(khoi.bd)} disabled={khoa} onChange={(e) => doiGioBd(e.target.value, gioPhut(khoi.bd))} className="mt-0.5 !h-9" />
          </label>
        </div>
        <div className={`grid grid-cols-2 gap-2 ${khoa ? 'pointer-events-none opacity-60' : ''}`}>
          <div className="text-xs text-ink-soft">Bắt đầu<div className="mt-0.5 [&_select]:!h-9"><TimeSelect value={gioPhut(khoi.bd)} onChange={(g) => doiGioBd(ngayCua(khoi.bd), g)} /></div></div>
          <div className="text-xs text-ink-soft">Kết thúc<div className="mt-0.5 [&_select]:!h-9"><TimeSelect value={gioPhut(khoi.kt)} onChange={doiGioKt} /></div></div>
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between text-xs text-ink-soft"><span>SL release</span><span>Còn lại</span></div>
          {dongCo.map((g) => {
            const tv = viec.thanhVien && viec.thanhVien.find((v) => v.dong[0] === g);
            return (
              <div key={g._key} className="mb-1.5">
                {viec.thanhVien && <div className="flex items-baseline justify-between gap-2 text-xs"><span className="min-w-0 truncate text-ink" title={g.ma_phan}>{g.ma_phan}</span>{tv && <NutNho onClick={() => onTach(tv.id)}>Tách ra</NutNho>}</div>}
                <div className="flex items-center gap-2">
                  {viec.dong.length > 1 && !viec.thanhVien && <span className="min-w-0 flex-1 truncate text-xs text-ink" title={g.ma_phan}>{duoiMa(g.ma_phan)}</span>}
                  <span className={viec.dong.length > 1 && !viec.thanhVien ? 'w-24' : 'flex-1'}>
                    <OSoLuong value={khoi.sl[g._key] || 0} max={con[g._key]} disabled={khoa} onDoi={(n) => onDat({ sl: { ...khoi.sl, [g._key]: n } })} />
                  </span>
                  <span className="w-16 text-right text-sm tabular-nums text-ink-soft">{fmtNum(con[g._key])}</span>
                </div>
              </div>
            );
          })}
          {du > 0 && <p className="text-xs text-ink-soft">Dư <b className="tabular-nums text-ink">{fmtNum(du)}</b> tự xếp {viec.slNgay ? 'các ngày sau' : 'ca sau'}</p>}
        </div>
        <div className="space-y-1.5">{oNgay.map((o, i) => <MoiNgay key={o.id} ten={o.ten} khoa={o.khoa} value={o.value} tienDo={i === 0 ? kq.theoNgay[viec.id] : null} onLuu={onSlNgay} disabled={chiXem} dangLuu={dangLuuSl} />)}</div>

        <div className="divide-y divide-line rounded-control border border-line px-3 py-1">
          <Dong ten="Thời gian in">{doDai(khoi.kt - khoi.bd)}</Dong>
          <Dong ten="Định mức">
            {dmRieng ? viec.thanhVien.map((v) => <span key={v.id} className="block text-xs"><span className="text-ink-soft">{duoiMa(v.dong[0].ma_phan)}</span> <b className="tabular-nums">{fmtNum(v.dm[khoi.may].sp_gio)}</b> SP/giờ</span>)
              : <><b className="tabular-nums">{fmtNum(khoi.spGio)}</b> SP/giờ {NGUON[khoi.nguonDm] && <span className="text-xs text-ink-soft">({NGUON[khoi.nguonDm]})</span>}</>}
            {dmMay.vong && <span className="block text-xs text-ink-soft">{dmMay.vong} vòng tháo · {dmMay.vai} vải/mâm</span>}
            {!khoa && viec.hskt_id && !suaDm && <button type="button" onClick={() => setSuaDm(true)} className="text-xs font-medium text-primary hover:underline">Sửa</button>}
          </Dong>
          {!viec.thanhVien && <Dong ten="Vải">{[viec.dong[0].mau_vai, viec.dong[0].kich_vai].filter(Boolean).join(' · ')}</Dong>}
          {!viec.thanhVien && <Dong ten="Mực · phim">{[viec.dong[0].mau_in, viec.dong[0].kich_phim].filter(Boolean).join(' · ')}</Dong>}
          {viec.barcode_hskt && <Dong ten="HSKT">{viec.barcode_hskt}{viec.dong.length > 1 && !viec.thanhVien ? ` · set ${viec.dong.length}` : ''}</Dong>}
        </div>
        {suaDm && (
          <div>
            <NhapDinhMuc may={duLieu.may} nhomMay={duLieu.nhom_may} dangLuu={dangLuuDm} onHuy={() => setSuaDm(false)}
              banDau={{ may: mayChay.map((m) => m.ma), vong: dmMay.vong, vai: dmMay.vai }}
              onLuu={(b) => onLuuDinhMuc(viec.hskt_id, b).then((ok) => ok && setSuaDm(false))} />
            {duLieu.erp_bat && <button type="button" onClick={() => onLayErp(viec.hskt_id)} className="mt-1.5 text-xs font-medium text-primary hover:underline">Lấy lại từ ERP</button>}
          </div>
        )}

        {!khoa && (
          <>
            <div>
              <div className="mb-1 text-xs text-ink-soft">Thợ in{khoi.ca ? ` — cả ca ${khoi.ca.ma} ${ngayNgan(khoi.ca.ngay)} của ${khoi.may}` : ''}</div>
              <NhieuNguoiSelect value={tho} onChange={onTho} options={users} placeholder="Tên hoặc MSNV" />
            </div>
            <label className="flex items-center gap-2 text-sm font-medium text-ink">
              <input type="checkbox" className="h-4 w-4 accent-primary" checked={btp} onChange={(e) => onBtp(e.target.checked)} /> BTP khác KH
            </label>
          </>
        )}
      </div>

      {khoa ? <p className="border-t border-line px-4 py-3 text-xs text-ink-soft">Phần dư của kế hoạch tạm — xác nhận được khi đợt Ready và kế hoạch tạm đã thành lệnh.</p> : (
        <div className="border-t border-line px-4 py-3">
          <div className="flex gap-2">
            <Button icon="check" className="flex-1 !px-3" loading={dangGui} disabled={!!lyDoKhoa} title={lyDoKhoa || ''} onClick={onXacNhan}>Xác nhận</Button>
            <Button variant="secondary" icon="shuffle" className="!px-3" disabled={dangGui} onClick={onGhep}>Đổi / ghép</Button>
          </div>
          {lyDoKhoa && <p className="mt-1.5 text-xs text-ink-soft">{lyDoKhoa}</p>}
          <div className="mt-2 flex justify-between text-xs font-medium">
            <button type="button" onClick={onDeLai} className="text-ink-soft hover:text-danger">Chưa xếp phần in này</button>
            {khoi.ghim && <button type="button" onClick={onTuDong} className="text-primary hover:underline">Về tự xếp</button>}
          </div>
        </div>
      )}
    </div>
  );
}

const khiNao = (bd, kt) => `${thuCua(ngayCua(bd))} ${ngayNgan(ngayCua(bd))} ${gioPhut(bd)} → ${gioPhut(kt)}`;
export const keHoachCu = (r) => (r.goc ? `${r.goc.may} ${r.goc.bd ? khiNao(phut(r.goc.bd), phut(r.goc.kt)) : ngayNgan(r.goc.ngay)}` : '');

// 1 thanh "đã lên máy": `rows` = các kế hoạch cùng giờ. Chưa chạy thì sửa máy / giờ / SL / thợ, tách, hủy — sửa là NHÁP tới khi bấm Lưu.
export function ChiTietBan({ rows, kq, users, cumNhieu, onDat, onSua, onTach, onHuy, onGhep, onLuu, onBo, dangGui, khoaHuy, chiXem, onDong }) {
  const r0 = rows[0]; const doi = rows.every((r) => r.doi) && !chiXem; const nhap = rows.some((r) => r.goc);
  const bd = Math.min(...rows.map((r) => r.bd)); const kt = Math.max(...rows.map((r) => r.kt));
  const mayChay = kq.may.filter((m) => rows.every((r) => m.ma === r.may || !Object.keys(r.dm || {}).length || r.dm[m.ma] > 0));
  const doiGioBd = (ngay, gio) => { if (ngay && gio) onDat({ bd: phut(`${ngay}T${gio}`), dung: true }); };
  const doiGioKt = (gio) => { if (!gio) return; let x = phut(`${ngayCua(bd)}T${gio}`); if (x <= bd) x += 1440; onDat({ kt: x }); };
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-start gap-2 border-b border-line px-4 py-3">
        <div className="min-w-0 flex-1">
          <div className="break-words text-sm font-bold text-ink">{rows.length === 1 ? r0.ma_phan : tenChung(rows)}</div>
          <div className="mt-0.5 text-xs text-ink-soft">{r0.may} · {NHAN_BAN[r0.tt]}{rows.length > 1 ? ` · ${rows.length} lệnh` : ''}</div>
        </div>
        <button type="button" onClick={onDong} aria-label="Đóng" className="rounded p-1 text-ink-soft hover:bg-surface-muted"><Icon name="x" size={18} /></button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {doi && (
          <div className="space-y-2 border-b border-line px-4 py-3">
            {nhap && <Badge tone="warning">Chưa lưu</Badge>}
            <div className="grid grid-cols-[84px_1fr] gap-2">
              <label className="text-xs text-ink-soft">Máy
                <Select value={r0.may} onChange={(e) => onDat({ may: e.target.value })} className="mt-0.5 !h-9 !px-2 font-semibold">
                  {mayChay.map((m) => <option key={m.ma} value={m.ma}>{m.ma}</option>)}
                </Select>
              </label>
              <label className="text-xs text-ink-soft">Ngày in
                <Input type="date" value={ngayCua(bd)} onChange={(e) => doiGioBd(e.target.value, gioPhut(bd))} className="mt-0.5 !h-9" />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="text-xs text-ink-soft">Bắt đầu<div className="mt-0.5 [&_select]:!h-9"><TimeSelect value={gioPhut(bd)} onChange={(g) => doiGioBd(ngayCua(bd), g)} /></div></div>
              <div className="text-xs text-ink-soft">Kết thúc<div className="mt-0.5 [&_select]:!h-9"><TimeSelect value={gioPhut(kt)} onChange={doiGioKt} /></div></div>
            </div>
          </div>
        )}
        <div className="divide-y divide-line">
          {rows.map((r) => (
            <div key={r.id} className="space-y-1 px-4 py-2.5 text-sm">
              <div className="flex items-baseline justify-between gap-2">
                <span className="truncate font-semibold text-ink" title={r.ma_phan}>{r.ma_phan}</span>
                {!doi && <span className="shrink-0 tabular-nums text-ink">{r.da_in > 0 ? `${fmtNum(r.da_in)} / ` : ''}{fmtNum(r.sl)}</span>}
              </div>
              <div className="text-xs text-ink-soft">{[r.ma_lenh, r.ten_khach_hang, r.mau_vai, r.han_giao_hang && `giao ${fmtDate(r.han_giao_hang)}`].filter(Boolean).join(' · ')}</div>
              {(!doi || rows.length > 1) && <div className="text-xs text-ink-soft">{khiNao(r.bd, r.kt)}{r.sp_gio ? ` · ${fmtNum(r.sp_gio)} SP/giờ` : ''}</div>}
              {r.tt === 'DANG_CHAY' && r.doan.map((d) => (
                <div key={`${d.loai}|${d.bd}`} className={`text-xs ${d.chuyen ? 'font-semibold text-emerald-700' : 'text-ink-soft'}`}>
                  {d.ca ? `Ca ${d.ca.ma} ${ngayNgan(d.ca.ngay)}: ` : ''}{d.loai === 'DA_IN' ? `đã in ${fmtNum(d.sl)}` : `${d.chuyen ? 'chuyển ca' : 'còn in'} ${fmtNum(d.sl)}`} · {gioPhut(d.bd)}–{gioPhut(d.kt)}
                </div>
              ))}
              {r.tt === 'DANG_CHAY' && r.vai_mat > 0 && <div className="text-xs text-ink-soft">Vải hư / thiếu {fmtNum(r.vai_mat)} (không in lại)</div>}
              {r.goc ? <div className="text-xs text-amber-700">Đang lưu: {keHoachCu(r)}{r.goc.sl !== r.sl ? ` · SL ${fmtNum(r.goc.sl)}` : ''}</div>
                : r.lui && r.bdKh != null && <div className="text-xs text-ink-soft">Kế hoạch {ngayNgan(ngayCua(r.bdKh))} {gioPhut(r.bdKh)}</div>}
              {doi ? (
                <>
                  <div className="flex items-center gap-2 pt-1">
                    <span className="w-10 shrink-0 text-xs text-ink-soft">SL</span>
                    <span className="flex-1"><OSoLuong value={r.sl} max={r.sl_max || r.sl} onDoi={(n) => onSua(r.id, { sl: n })} /></span>
                    <span className="w-16 text-right text-xs tabular-nums text-ink-soft">/ {fmtNum(r.sl_max || r.sl)}</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="w-10 shrink-0 pt-2 text-xs text-ink-soft">Thợ in</span>
                    <span className="min-w-0 flex-1"><NhieuNguoiSelect value={r.tho_in || ''} onChange={(v) => onSua(r.id, { tho: v })} options={users} placeholder="Tên hoặc MSNV" /></span>
                  </div>
                  <div className="flex justify-between pt-0.5">
                    <button type="button" disabled={!!khoaHuy(r)} title={khoaHuy(r)} onClick={() => onHuy(r)} className="text-xs font-medium text-danger hover:underline disabled:cursor-not-allowed disabled:text-ink-soft disabled:no-underline">Hủy kế hoạch</button>
                    {cumNhieu && <NutNho onClick={() => onTach(r.id)}>Tách ra</NutNho>}
                  </div>
                </>
              ) : r.tho_in && <div className="text-xs text-ink-soft">Thợ in: {r.tho_in}</div>}
            </div>
          ))}
        </div>
      </div>
      {doi && (
        <div className="flex gap-2 border-t border-line px-4 py-3">
          {nhap && <Button icon="save" className="flex-1 !px-3" loading={dangGui} onClick={onLuu}>Lưu</Button>}
          {nhap && <Button variant="ghost" className="!px-3" disabled={dangGui} onClick={onBo}>Bỏ thay đổi</Button>}
          {!nhap && <Button variant="secondary" icon="shuffle" className="flex-1" disabled={dangGui} onClick={onGhep}>Đổi / ghép với phần in khác</Button>}
        </div>
      )}
    </div>
  );
}
