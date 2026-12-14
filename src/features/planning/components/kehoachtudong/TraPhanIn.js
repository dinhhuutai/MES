import Icon from '../../../../components/common/Icon';
import Button from '../../../../components/common/Button';
import Badge from '../../../../components/common/Badge';
import Spinner from '../../../../components/common/Spinner';
import PhuongAnInBadge from '../../../../components/common/PhuongAnInBadge';
import { fmtNum } from '../../../../utils/format';
import { gioPhut, khoaNgay, ngayKhoi, ngayNgan, thuCua } from '../../utils/xepLich';
import MoiNgay from './MoiNgay';

// ─────────────────────────────────────────────────────────────────────────────
// QUÉT 1 PHẦN IN (14/12/2026) — phần in đã có kế hoạch chưa, từng công đoạn: kế hoạch đã xác nhận + phần hệ thống xếp sẵn. Công đoạn chạy Máy thì sửa
//   ngay (gán SL mỗi ngày, bấm vào kế hoạch để đổi máy / giờ / SL, xác nhận); công đoạn khu khác chỉ để xem.
// `tra` = { ma, ds, chonId, dangTai, loi } — `ds` từ GET /ke-hoach-tu-dong/phan-in (BE `traPhanIn`).
// ─────────────────────────────────────────────────────────────────────────────

const TRANG_THAI = { RELEASE_1: 'Chờ Test Run', RELEASE_2: 'Chờ chạy', SAN_XUAT: 'Đang chạy', HOAN_TAT: 'Đã in xong', GIA_CONG: 'Gia công', KE_HOACH_TAM: 'Kế hoạch tạm' };
const TONE = { SAN_XUAT: 'success', HOAN_TAT: 'default', KE_HOACH_TAM: 'warning' };
const ngayGio = (bd, kt, ngay) => (bd ? `${thuCua(bd.slice(0, 10))} ${ngayNgan(bd.slice(0, 10))} · ${bd.slice(11)}${kt ? `–${kt.slice(11)}` : ''}` : ngay ? `${thuCua(ngay)} ${ngayNgan(ngay)}` : 'Chưa có ngày');

// Công đoạn đã có kế hoạch tới đâu.
function tinhTrang(c) {
  if (c.con <= 0 && c.sl_vai > 0) return ['success', 'Đã lên đủ kế hoạch'];
  if (c.ke_hoach.length) return ['warning', `Còn ${fmtNum(c.con)} chưa có kế hoạch`];
  return ['danger', 'Chưa có kế hoạch'];
}

const So = ({ ten, children, dam }) => (
  <div className="min-w-0 flex-1 px-1 py-1.5 text-center">
    <div className={`text-base font-bold tabular-nums ${dam ? 'text-primary' : 'text-ink'}`}>{children}</div>
    <div className="text-[11px] text-ink-soft">{ten}</div>
  </div>
);

function DongKeHoach({ r, moi, onMo }) {
  const O = onMo ? 'button' : 'div';
  return (
    <O {...(onMo ? { type: 'button', onClick: onMo } : {})} className={`flex w-full items-center gap-2.5 rounded-control border px-3 py-2 text-left ${moi ? 'border-dashed border-primary/50' : 'border-line'} ${onMo ? 'hover:bg-surface-muted' : ''}`}>
      <span className="w-12 shrink-0 truncate text-sm font-bold text-ink">{r.chuyen || '—'}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm text-ink">{r.khi}</span>
        <span className="block truncate text-xs text-ink-soft">{r.phu}</span>
      </span>
      <span className="shrink-0 text-right">
        <span className="block text-sm font-semibold tabular-nums text-ink">{r.da_in > 0 && r.da_in < r.sl ? `${fmtNum(r.da_in)} / ` : ''}{fmtNum(r.sl)}</span>
        {r.nhan && <Badge tone={r.tone}>{r.nhan}</Badge>}
      </span>
      {onMo && <Icon name="chevron-right" size={16} className="shrink-0 text-ink-soft" />}
    </O>
  );
}

// `kq` = lịch đang hiện. `onMoKhoi(khối)` / `onMoBan(id)` mở chi tiết để sửa.
function CongDoan({ c, kq, lyDoKhoa, onMoKhoi, onMoBan, onXacNhan, onSlNgay, onXepLai, onNhapDinhMuc, dangLuuSl, dangGui, chiXem }) {
  const [tone, chu] = tinhTrang(c);
  const tren = new Map(kq.may.flatMap((m) => m.ban).map((r) => [r.id, r]));
  const xong = c.ke_hoach.filter((r) => r.trang_thai === 'HOAN_TAT'); const con = c.ke_hoach.filter((r) => r.trang_thai !== 'HOAN_TAT');
  const cua = (v) => v.dong.some((g) => khoaNgay(g) === c.khoa);
  const khoi = c.khu_may ? kq.khoi.filter((k) => !k.viec.giuCho && k.dong.some((g) => khoaNgay(g) === c.khoa)).sort((a, b) => a.bd - b.bd) : [];
  const slKhoi = (k) => k.dong.filter((g) => khoaNgay(g) === c.khoa).reduce((s, g) => s + k.sl[g._key], 0);
  const boRa = c.khu_may ? kq.deLai.find(cua) : null; const thieuDm = c.khu_may && kq.chuaDinhMuc.some(cua);
  const viec = khoi[0] ? khoi[0].viec : null;
  const khoaSet = viec && !viec.thanhVien && viec.dong.length > 1 ? [...new Set(viec.dong.map(khoaNgay))] : [c.khoa];
  const duoc = khoi.filter((k) => !lyDoKhoa(k));
  return (
    <section className="rounded-card border border-line bg-surface p-3">
      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        <span className="text-sm font-bold text-ink">{c.ten}</span>
        <PhuongAnInBadge value={c.phuong_an_in} />
        <span className="ml-auto"><Badge tone={tone}>{chu}</Badge></span>
      </div>
      <div className="mb-2 flex divide-x divide-line rounded-control bg-surface-muted">
        <So ten="SL vải">{fmtNum(c.sl_vai)}</So>
        <So ten="Đã có kế hoạch">{fmtNum(c.da_release + c.sl_tam)}</So>
        <So ten="Còn lại" dam={c.con > 0}>{fmtNum(c.con)}</So>
      </div>

      {c.khu_may && (c.con > 0 || c.sl_ngay) && (
        <div className="mb-2"><MoiNgay ten={khoaSet.length > 1 ? `SL mỗi ngày (cả set ${khoaSet.length})` : 'SL mỗi ngày'} khoa={khoaSet} value={c.sl_ngay} tienDo={viec && kq.theoNgay[viec.id]}
          onLuu={onSlNgay} disabled={chiXem} dangLuu={dangLuuSl} /></div>
      )}

      {con.length > 0 && (
        <div className="space-y-1.5">
          {con.map((r) => {
            const b = tren.get(r.id);
            return <DongKeHoach key={r.id} onMo={b ? () => onMoBan(r.id) : null}
              r={{ chuyen: r.chuyen, khi: ngayGio(r.bd, r.kt, r.ngay), phu: [r.ma_lenh, r.tho_in].filter(Boolean).join(' · ') || 'Chưa có thợ in', sl: r.sl, da_in: r.da_in, nhan: TRANG_THAI[r.trang_thai] || r.trang_thai, tone: TONE[r.trang_thai] || 'info' }} />;
          })}
        </div>
      )}
      {xong.length > 0 && <p className="mt-1.5 text-xs text-ink-soft">Đã in xong {xong.length} kế hoạch, {fmtNum(xong.reduce((s, r) => s + r.sl, 0))} tấm</p>}

      {khoi.length > 0 && (
        <div className="mt-3">
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-ink-soft">Xếp sẵn, chờ xác nhận</span>
            {duoc.length > 1 && <Button variant="secondary" disabled={dangGui} onClick={() => onXacNhan(duoc)} className="!px-3 !py-1.5 !text-xs">Xác nhận cả {duoc.length}</Button>}
          </div>
          <div className="space-y-1.5">
            {khoi.map((k) => {
              const khoa = lyDoKhoa(k);
              return (
                <div key={k.id} className="flex items-center gap-1.5">
                  <span className="min-w-0 flex-1"><DongKeHoach moi onMo={() => onMoKhoi(k)}
                    r={{ chuyen: k.may, khi: `${thuCua(ngayKhoi(k))} ${ngayNgan(ngayKhoi(k))}`, phu: [`${gioPhut(k.bd)}–${gioPhut(k.kt)}`, k.canhBao[0] || (k.ca && `Ca ${k.ca.ma}`)].filter(Boolean).join(' · '), sl: slKhoi(k) }} /></span>
                  <Button icon="check" disabled={!!khoa || dangGui} title={khoa || 'Xác nhận'} aria-label="Xác nhận" onClick={() => onXacNhan([k])} className="!gap-0 !px-3 !py-3.5" />
                </div>
              );
            })}
          </div>
        </div>
      )}

      {thieuDm && <p className="mt-2 flex items-center justify-between gap-2 text-sm text-amber-700">Chưa có định mức nên chưa xếp được <Button variant="secondary" className="!px-3 !py-1.5 !text-xs" onClick={onNhapDinhMuc}>Nhập định mức</Button></p>}
      {boRa && <p className="mt-2 flex items-center justify-between gap-2 text-sm text-ink-soft">Đang để lại, chưa xếp <Button chiXemOk variant="secondary" className="!px-3 !py-1.5 !text-xs" onClick={() => onXepLai(boRa.id)}>Xếp lại</Button></p>}
      {c.chua_vao > 0 && <p className="mt-2 text-xs text-ink-soft">{fmtNum(c.chua_vao)} tấm chưa chuyển qua READY nên chưa xếp được</p>}
      {!c.khu_may && <p className="mt-2 text-xs text-ink-soft">Không chạy máy — chỉ xem, lập kế hoạch ở Release 1</p>}
    </section>
  );
}

export default function TraPhanIn({ tra, onQuet, onChonPhanIn, onDong, onTaiLai, ...chung }) {
  const { ds, chonId, ma, loi, dangTai } = tra;
  const p = ds && (ds.length === 1 ? ds[0] : ds.find((x) => x.phan_in_id === chonId));
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-start gap-2 border-b border-line px-4 py-3">
        {p && ds.length > 1 && <button type="button" onClick={() => onChonPhanIn(null)} aria-label="Danh sách" className="-ml-1 rounded p-1 text-ink-soft hover:bg-surface-muted"><Icon name="chevron-left" size={18} /></button>}
        <div className="min-w-0 flex-1">
          <div className="break-words text-sm font-bold text-ink">{p ? p.ma_phan : ma}</div>
          {p && <div className="mt-0.5 text-xs text-ink-soft">{[p.ten_khach_hang, p.ma_hang, p.mau_vai, p.mau_in && `mực ${p.mau_in}`, p.kich_phim].filter(Boolean).join(' · ')}</div>}
        </div>
        <button type="button" onClick={onDong} aria-label="Đóng" className="rounded p-1 text-ink-soft hover:bg-surface-muted"><Icon name="x" size={18} /></button>
      </div>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-surface-muted/40 px-3 py-3">
        {!ds && dangTai && <div className="flex justify-center py-12 text-primary"><Spinner size={24} /></div>}
        {loi && <div className="py-8 text-center text-sm text-ink-soft"><p className="mb-3">{loi}</p><Button chiXemOk variant="secondary" onClick={onTaiLai}>Thử lại</Button></div>}
        {ds && !loi && !ds.length && <p className="py-12 text-center text-sm text-ink-soft">Không tìm thấy phần in của mã này</p>}
        {ds && !p && ds.length > 1 && ds.map((x) => (
          <button key={x.phan_in_id} type="button" onClick={() => onChonPhanIn(x.phan_in_id)} className="block w-full rounded-card border border-line bg-surface p-3 text-left hover:border-primary">
            <span className="block break-words text-sm font-semibold text-ink">{x.ma_phan}</span>
            <span className="block text-xs text-ink-soft">{[x.ten_khach_hang, x.mau_vai, x.mau_in && `mực ${x.mau_in}`].filter(Boolean).join(' · ')}</span>
            <span className="mt-1.5 flex flex-wrap gap-1.5">{x.cong_doan.map((c) => { const [t, chu] = tinhTrang(c); return <Badge key={c.khoa} tone={t}>{c.ten}: {chu}</Badge>; })}</span>
          </button>
        ))}
        {p && !p.cong_doan.length && <p className="py-12 text-center text-sm text-ink-soft">Phần in này chưa có vải về</p>}
        {p && p.cong_doan.map((c) => <CongDoan key={c.khoa} c={c} {...chung} />)}
      </div>
      <div className="border-t border-line px-4 py-3"><Button chiXemOk icon="scan-line" className="w-full" onClick={onQuet}>Quét phần khác</Button></div>
    </div>
  );
}
