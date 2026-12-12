// ─────────────────────────────────────────────────────────────────────────────
// THÀNH PHẦN DÙNG CHUNG cho Báo cáo tổng FINISH (`pages/BaoCaoTongFinishPage`) và Báo cáo tổng DONE DELIVERY
//   (`pages/BaoCaoTongDonePage`) — 2 trang cùng khuôn (11/12/2026, người dùng: "Form giống nhau, cho bấm chọn tổ hay khách
//   hàng thì nó nhảy ra giống làm bên sản xuất, KCS; cần xem chi tiết thì bấm nó ra modal dữ liệu chi tiết"):
//   · `KhoiTheoDoi`  — 1 bảng theo dõi + nút trượt "Theo tổ / Theo khách hàng" (`ChonBang` của Báo cáo sản xuất); chế độ
//                      khách hàng có chip chọn tổ; bấm tên tổ ⇒ nhảy sang khách hàng của tổ đó.
//   · `BangTram`     — bảng phần tồn theo các cột (trạm / lý do).
//   · `ChiTietOModal`— bấm 1 số / thẻ ⇒ modal danh sách phần in của đúng ô đó (tìm · phân trang · Excel · bấm phần in xem đợt vải).
// ─────────────────────────────────────────────────────────────────────────────
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Modal from '../../../components/common/Modal';
import Icon from '../../../components/common/Icon';
import Button from '../../../components/common/Button';
import Pagination from '../../../components/common/Pagination';
import exportPanelExcel from '../../../components/common/exportPanelExcel';
import { fmtNum } from '../../../utils/format';
import { khopNhieu } from '../../../utils/timKiem';
import { ChonBang } from '../../production/components/BangBaoCaoSanXuat';
import useSocketReload from '../../../hooks/useSocketReload';
import DotVaiPhanIn from './DotVaiPhanIn';
import { moTaPhanIn } from '../utils/baoCaoTongFinish';

// TẢI LẠI NGẦM THƯA (11/12/2026 — "báo cáo finish bị xoay"): 2 báo cáo tổng NẶNG mà xưởng bắn sự kiện liên tục ⇒ trước đây cứ
//   2 s sau mỗi sự kiện là tải lại cả báo cáo (BE cũng phải tính lại) ⇒ trang tải mãi. Nay: sự kiện chỉ HẸN 1 lần tải ngầm, cách
//   lần tải trước ≥ `khoangMs` (mặc định 60 s); đang có hẹn thì bỏ qua. Trả `danhDau()` — gọi ở đầu mỗi lần tải (kể cả tải tay)
//   để tính khoảng cách.
export function useTaiLaiNgamThua(events, taiNgam, khoangMs = 60000) {
  const lanCuoi = useRef(0);
  const hen = useRef(null);
  const ref = useRef(taiNgam);
  ref.current = taiNgam;
  useEffect(() => () => clearTimeout(hen.current), []);
  useSocketReload(events, () => {
    if (hen.current) return;
    const cho = Math.max(0, lanCuoi.current + khoangMs - Date.now());
    hen.current = setTimeout(() => { hen.current = null; ref.current(); }, cho);
  }, 2000);
  return useCallback(() => { lanCuoi.current = Date.now(); }, []);
}

export const TAT_CA = '__ALL__';
export const soO = (v) => (Number(v) ? fmtNum(v) : '-');
export const ptO = (v) => (v == null ? '-' : `${v.toFixed(1)}%`);
export const TH = 'border-b border-l border-line px-2 py-1.5 text-center font-semibold text-ink whitespace-nowrap';
export const TD = 'border-b border-l border-line/60 px-2 py-1.5 text-right tabular-nums whitespace-nowrap';
// Ô số bấm được ⇒ mở modal chi tiết.
export const O_BAM = 'cursor-pointer underline-offset-2 hover:text-primary hover:underline';

export function OSo({ icon, nhan, giaTri, phu, tone = 'default', onClick }) {
  const mau = {
    default: 'text-ink', primary: 'text-primary', success: 'text-emerald-600 dark:text-emerald-400',
    warning: 'text-amber-600 dark:text-amber-400', danger: 'text-rose-600 dark:text-rose-400',
  }[tone];
  return (
    <div onClick={onClick} title={onClick ? 'Bấm để xem chi tiết' : undefined}
      className={`rounded-card border border-line bg-surface px-4 py-3 ${onClick ? 'cursor-pointer hover:border-primary/50' : ''}`}>
      <div className="flex items-center gap-1.5 text-xs font-medium text-ink-soft"><Icon name={icon} size={14} />{nhan}</div>
      <div className={`mt-1 text-xl font-bold tabular-nums ${mau}`}>{giaTri}</div>
      {phu ? <div className="mt-0.5 text-xs text-ink-soft">{phu}</div> : null}
    </div>
  );
}

export function Khung({ icon, tieuDe, phai, children, khungRef }) {
  return (
    <div ref={khungRef} className="overflow-hidden rounded-card border border-line bg-surface">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
        <Icon name={icon} size={16} className="text-primary" />
        <h3 className="text-sm font-semibold text-ink">{tieuDe}</h3>
        <div className="ml-auto flex flex-wrap items-center gap-2">{phai}</div>
      </div>
      {children}
    </div>
  );
}

export function ChonNut({ ds, value, onChange }) {
  return (
    <div className="flex h-8 max-w-full items-center gap-1 overflow-x-auto rounded-control border border-line bg-surface-muted p-0.5">
      {ds.map((c) => (
        <button key={c.v} type="button" onClick={() => onChange(c.v)}
          className={`h-7 whitespace-nowrap rounded-[10px] px-3 text-xs font-medium transition-colors ${
            value === c.v ? 'bg-surface text-primary shadow-sm ring-1 ring-line' : 'text-ink-soft hover:text-ink'}`}>
          {c.label}
        </button>
      ))}
    </div>
  );
}

// ─── Bảng theo dõi (TỔNG / ĐÃ / CHƯA / % / các nhóm hạn) ─────────────────────────────
const nenNhom = (k) => ({
  tong: '', da: 'bg-emerald-50/60 dark:bg-emerald-950/20', chua: 'bg-amber-50/60 dark:bg-amber-950/20', pct: 'bg-primary-wash/40',
}[k] ?? (k.startsWith('qua_han') ? 'bg-rose-50/60 dark:bg-rose-950/20' : 'bg-orange-50/60 dark:bg-orange-950/20'));

function OTheoDoi({ x, nhom, onSo }) {
  return nhom.map((g) => g.con.map(([o]) => {
    const v = x[g.k][o];
    const do_ = (g.k.startsWith('qua_han') && v) ? 'font-semibold text-danger' : (g.k.startsWith('den_han') && v) ? 'font-semibold text-orange-600' : '';
    const bam = !!onSo && g.k !== 'pct' && Number(v) > 0;
    return (
      <td key={`${g.k}${o}`} className={`${TD} ${nenNhom(g.k)} ${do_} ${bam ? O_BAM : ''}`}
        onClick={bam ? () => onSo(g.k) : undefined} title={bam ? 'Bấm để xem chi tiết' : undefined}>
        {g.k === 'pct' ? ptO(v) : soO(v)}
      </td>
    );
  }));
}

export function BangTheoDoi({ nhan, bang, nhom, onChon, chon, onSo, goiYChon }) {
  const soCot = nhom.reduce((s, g) => s + g.con.length, 0);
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-max border-separate border-spacing-0 text-xs">
        <thead className="bg-surface-muted">
          <tr>
            <th rowSpan={2} className="sticky left-0 z-10 min-w-[140px] border-b border-line bg-surface-muted px-3 py-1.5 text-left font-semibold text-ink">{nhan}</th>
            {nhom.map((g) => <th key={g.k} colSpan={g.con.length} className={`${TH} ${nenNhom(g.k)}`}>{g.ten}</th>)}
          </tr>
          <tr>
            {nhom.map((g) => g.con.map(([o, c]) => <th key={`${g.k}${o}`} className={`${TH} ${nenNhom(g.k)} font-medium text-ink-soft`}>{c}</th>))}
          </tr>
        </thead>
        <tbody>
          {bang.rows.length === 0 && (
            <tr><td colSpan={1 + soCot} className="px-4 py-8 text-center text-sm text-ink-soft">Không có phần in nào trong kỳ này</td></tr>
          )}
          {bang.rows.map((x) => (
            <tr key={x.key} className={chon === x.key ? 'bg-primary-wash' : 'hover:bg-surface-muted/60'}>
              <td onClick={onChon ? () => onChon(x.key) : undefined} title={onChon ? `${x.ten} — ${goiYChon || 'bấm để chọn'}` : x.ten}
                className={`sticky left-0 z-10 max-w-[220px] truncate border-b border-line/60 bg-surface px-3 py-1.5 font-medium text-ink ${onChon ? 'cursor-pointer hover:text-primary' : ''}`}>
                {x.ten}
                {onChon && <Icon name="chevron-right" size={12} className="ml-1 inline text-ink-soft" />}
              </td>
              <OTheoDoi x={x} nhom={nhom} onSo={onSo ? (loai) => onSo(x.key, loai) : undefined} />
            </tr>
          ))}
        </tbody>
        {bang.rows.length > 0 && (
          <tfoot className="bg-surface-muted font-bold text-ink">
            <tr>
              <td className="sticky left-0 z-10 border-t-2 border-line bg-surface-muted px-3 py-2">Tổng</td>
              <OTheoDoi x={bang.tong} nhom={nhom} onSo={onSo ? (loai) => onSo(null, loai) : undefined} />
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}

export const CHIEU = [{ v: 'TO', label: 'Theo tổ', icon: 'layout' }, { v: 'KH', label: 'Theo khách hàng', icon: 'users' }];
const THU_TU_CHIEU = { TO: 0, KH: 1 };

// 1 khung theo dõi, chọn chiều Tổ / Khách hàng (nút trượt như Báo cáo sản xuất). Trạng thái chiều + tổ nằm ở trang (Excel cần).
//   `onSo({ to, kh, loai })` — bấm 1 số.
export function KhoiTheoDoi({ icon, tieuDe, nhom, chieu, onChieu, toKh, onToKh, chonTo, theoTo, theoKh, onSo }) {
  const [huong, setHuong] = useState('phai');
  const doiChieu = (v) => {
    if (v === chieu) return;
    setHuong(THU_TU_CHIEU[v] > THU_TU_CHIEU[chieu] ? 'phai' : 'trai');
    onChieu(v);
  };
  const tenTo = chonTo.find((c) => c.v === toKh)?.label;
  return (
    <Khung icon={icon} tieuDe={chieu === 'KH' ? `${tieuDe} — theo khách hàng${toKh !== TAT_CA && tenTo ? ` (tổ ${tenTo})` : ''}` : `${tieuDe} — theo tổ`}
      phai={(
        <>
          {chieu === 'KH'
            ? <ChonNut ds={chonTo} value={toKh} onChange={onToKh} />
            : <span className="text-xs text-ink-soft">Bấm tên tổ để xem khách hàng của tổ · bấm số để xem chi tiết</span>}
          <ChonBang ds={CHIEU} value={chieu} onChange={doiChieu} />
        </>
      )}>
      <div key={chieu} className={`motion-reduce:animate-none ${huong === 'phai' ? 'animate-vao-tu-phai' : 'animate-vao-tu-trai'}`}>
        {chieu === 'TO' ? (
          <BangTheoDoi nhan="Tổ" bang={theoTo} nhom={nhom} goiYChon="bấm để xem theo khách hàng của tổ"
            onChon={(k) => { onToKh(k); doiChieu('KH'); }}
            onSo={(k, loai) => onSo({ to: k, loai })} />
        ) : (
          <BangTheoDoi nhan="Khách hàng" bang={theoKh} nhom={nhom}
            onSo={(k, loai) => onSo({ to: toKh === TAT_CA ? null : toKh, kh: k, loai })} />
        )}
      </div>
    </Khung>
  );
}

// ─── Bảng phần tồn (các cột trạm / lý do — mỗi cột Số phần + SL) ───────────────────────
function OTram({ x, tram, onSo }) {
  return tram.map((t, i) => {
    const nen = i % 2 ? 'bg-surface-muted/40' : '';
    const bam = !!onSo && x[t.k].phan > 0;
    const props = bam ? { onClick: () => onSo(t.k), title: 'Bấm để xem chi tiết' } : {};
    return [
      <td key={`${t.k}p`} className={`${TD} ${nen} ${i === 0 ? 'font-semibold' : ''} ${bam ? O_BAM : ''}`} {...props}>{soO(x[t.k].phan)}</td>,
      <td key={`${t.k}s`} className={`${TD} ${nen} ${bam ? O_BAM : ''}`} {...props}>{soO(x[t.k].sl)}</td>,
    ];
  });
}

export function BangTram({ nhan, bang, tram, giaiThich = {}, onSo, rong = 'Không có phần in nào còn tồn' }) {
  return (
    <div className="max-h-[60vh] overflow-auto">
      <table className="w-full min-w-max border-separate border-spacing-0 text-xs">
        <thead className="sticky top-0 z-20 bg-surface-muted">
          <tr>
            <th rowSpan={2} className="sticky left-0 z-10 min-w-[140px] border-b border-line bg-surface-muted px-3 py-1.5 text-left font-semibold text-ink">{nhan}</th>
            {tram.map((t, i) => (
              <th key={t.k} colSpan={2} title={giaiThich[t.k]}
                className={`${TH} ${giaiThich[t.k] ? 'cursor-help' : ''} ${i % 2 ? 'bg-surface-muted/40' : ''}`}>{t.ten}</th>
            ))}
          </tr>
          <tr>
            {tram.map((t, i) => [
              <th key={`${t.k}p`} className={`${TH} font-medium text-ink-soft ${i % 2 ? 'bg-surface-muted/40' : ''}`}>Số phần</th>,
              <th key={`${t.k}s`} className={`${TH} font-medium text-ink-soft ${i % 2 ? 'bg-surface-muted/40' : ''}`}>{t.nhanSl}</th>,
            ])}
          </tr>
        </thead>
        <tbody>
          {bang.rows.length === 0 && (
            <tr><td colSpan={1 + tram.length * 2} className="px-4 py-8 text-center text-sm text-ink-soft">{rong}</td></tr>
          )}
          {bang.rows.map((x) => (
            <tr key={x.key} className="hover:bg-surface-muted/60">
              <td className="sticky left-0 z-10 max-w-[220px] truncate border-b border-line/60 bg-surface px-3 py-1.5 font-medium text-ink" title={x.ten}>{x.ten}</td>
              <OTram x={x} tram={tram} onSo={onSo ? (loai) => onSo(x.key, loai) : undefined} />
            </tr>
          ))}
        </tbody>
        {bang.rows.length > 0 && (
          <tfoot className="bg-surface-muted font-bold text-ink">
            <tr>
              <td className="sticky left-0 z-10 border-t-2 border-line bg-surface-muted px-3 py-2">Tổng</td>
              <OTram x={bang.tong} tram={tram} onSo={onSo ? (loai) => onSo(null, loai) : undefined} />
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}

// ─── Modal chi tiết 1 ô ─────────────────────────────────────────────────────────────
// `o` = { tieuDe, moTa?, rows } | null. `cot` = [{ k, l, so?, title?, v(r, ctx) → node, x(r, ctx) → giá trị Excel, w? }]
//   (`ctx` = { o } — cột phụ thuộc ô đang xem, vd SL của trạm). Cột "Phần in" có sẵn: bấm ⇒ bảng đợt vải ngay dưới dòng.
const MOI_TRANG_CT = 50;
export function ChiTietOModal({ o, onClose, cot, tenFile = 'chi-tiet' }) {
  const [tim, setTim] = useState('');
  const [trang, setTrang] = useState(1);
  const [mo, setMo] = useState(null);
  const [dangXuat, setDangXuat] = useState(false);
  useEffect(() => { setTim(''); setTrang(1); setMo(null); }, [o]);
  const ctx = useMemo(() => ({ o }), [o]);
  const rows = useMemo(() => (o?.rows || []).filter((r) => khopNhieu([r.ten_khach_hang, r.ma_don_hang, r.ma_hang, r.ma_phan,
    r.mau_vai, r.kich_vai, r.kich_phim, r.mau_in, r.barcode, r.ma_chuyen, r.to_ten, r.dieu_phoi?.nguyen_nhan, r.dieu_phoi?.owner], tim)),
  [o, tim]);
  const tongSl = rows.reduce((s, r) => s + (Number(r.sldh) || 0), 0);
  const soTrang = Math.max(1, Math.ceil(rows.length / MOI_TRANG_CT));
  const trangHopLe = Math.min(trang, soTrang);
  const dong = rows.slice((trangHopLe - 1) * MOI_TRANG_CT, trangHopLe * MOI_TRANG_CT);
  useEffect(() => { setTrang(1); }, [tim]);

  const xuat = async () => {
    setDangXuat(true);
    try {
      await exportPanelExcel({
        title: o.tieuDe, subtitle: o.moTa || '', fileName: tenFile,
        cols: [
          { header: 'Khách hàng', width: 18, value: (r) => r.ten_khach_hang || '' },
          { header: 'PO', width: 16, value: (r) => r.ma_don_hang || '' },
          { header: 'Mã hàng', width: 20, value: (r) => r.ma_hang || '' },
          { header: 'Code phần', width: 26, value: (r) => r.ma_phan || '' },
          { header: 'Màu vải · kích vải · kích film · màu mực', width: 34, value: (r) => moTaPhanIn(r) },
          ...cot.map((c) => ({ header: c.l, width: c.w || 14, num: !!c.so, value: (r) => (c.x ? c.x(r, ctx) : '') })),
        ],
        rows,
      });
    } finally { setDangXuat(false); }
  };

  const th = 'border-b border-l border-line px-2 py-1.5 text-left text-xs font-semibold text-ink whitespace-nowrap';
  const td = 'border-b border-l border-line/60 px-2 py-1.5 align-top';
  const soCot = 5 + cot.length;
  return (
    <Modal open={!!o} onClose={onClose} size="full" title={o ? o.tieuDe : ''}>
      {o && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full max-w-sm">
              <Icon name="search" size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft" />
              <input value={tim} onChange={(e) => setTim(e.target.value)} placeholder="Tìm khách, PO, mã hàng, code phần, màu, chuyền…"
                className="h-9 w-full rounded-input border border-line bg-surface pl-9 pr-3 text-sm outline-none focus:border-primary" />
            </div>
            <span className="text-xs text-ink-soft">
              <b className="text-ink">{fmtNum(rows.length)}</b> phần in · SLĐH <b className="text-ink">{fmtNum(tongSl)}</b>
              {o.moTa ? ` · ${o.moTa}` : ''}
            </span>
            <div className="ml-auto">
              <Button chiXemOk variant="secondary" icon="download" onClick={xuat} loading={dangXuat} disabled={!rows.length}>Excel</Button>
            </div>
          </div>
          <div className="max-h-[65vh] overflow-auto rounded-card border border-line">
            <table className="w-full min-w-max border-separate border-spacing-0 text-xs">
              <thead className="sticky top-0 z-10 bg-surface-muted">
                <tr>
                  <th className={th}>STT</th><th className={th}>Khách hàng</th><th className={th}>PO</th><th className={th}>Mã hàng</th>
                  <th className={th} title="Bấm để xem từng đợt vải về">Phần in</th>
                  {cot.map((c) => (
                    <th key={c.k} title={c.title} className={`${th} ${c.so ? 'text-right' : ''} ${c.title ? 'cursor-help' : ''}`}>{c.l}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {dong.length === 0 ? (
                  <tr><td colSpan={soCot} className="px-4 py-8 text-center text-sm text-ink-soft">{tim ? 'Không có dòng nào khớp' : 'Không có phần in nào'}</td></tr>
                ) : dong.map((r, i) => (
                  <Fragment key={r.phan_in_id}>
                    <tr className={mo === r.phan_in_id ? 'bg-primary-wash/30' : 'hover:bg-surface-muted/50'}>
                      <td className={`${td} text-center text-ink-soft`}>{(trangHopLe - 1) * MOI_TRANG_CT + i + 1}</td>
                      <td className={`${td} max-w-[9rem] break-words`}>{r.ten_khach_hang || '—'}</td>
                      <td className={`${td} whitespace-nowrap`}>{r.ma_don_hang || '—'}</td>
                      <td className={`${td} max-w-[10rem] break-words`}>{r.ma_hang || '—'}</td>
                      <td className={`${td} min-w-[14rem] cursor-pointer`} title="Bấm để xem từng đợt vải về"
                        onClick={() => setMo((v) => (v === r.phan_in_id ? null : r.phan_in_id))}>
                        <div className="flex items-start gap-1">
                          <Icon name={mo === r.phan_in_id ? 'chevron-down' : 'chevron-right'} size={14} className="mt-0.5 shrink-0 text-primary" />
                          <div>
                            <div className="font-medium text-ink hover:text-primary">{r.ma_phan}</div>
                            <div className="text-[11px] leading-tight text-ink-soft">{moTaPhanIn(r) || '—'}</div>
                          </div>
                        </div>
                      </td>
                      {cot.map((c) => (
                        <td key={c.k} className={`${td} ${c.so ? 'text-right tabular-nums' : ''} ${c.cls || 'whitespace-nowrap'}`}>{c.v(r, ctx)}</td>
                      ))}
                    </tr>
                    {mo === r.phan_in_id && (
                      <tr>
                        <td colSpan={soCot} className="border-b border-line bg-surface-muted/40 p-0">
                          <div className="sticky left-0 max-w-[calc(96vw-3rem)] overflow-x-auto"><DotVaiPhanIn phanInId={r.phan_in_id} /></div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={trangHopLe} totalPages={soTrang} total={rows.length} onPage={setTrang} />
        </div>
      )}
    </Modal>
  );
}
