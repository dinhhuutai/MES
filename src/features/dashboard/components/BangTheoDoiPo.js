import { Fragment, useMemo } from 'react';
import { fmtNum, fmtDateTime } from '../../../utils/format';
import { fmtPt } from '../utils/kpiReadyTable';
import { dungTieuDe, giaTri, chuCo, ngayVN } from '../utils/bangPo';

// Bảng Theo dõi PO theo khuôn tờ xưởng (tiêu đề 3 tầng). Cột + luật gộp: `utils/bangPo.js`; ở đây chỉ vẽ.
// ⚠ `border-separate` + viền phải/dưới từng ô: `border-collapse` làm mất viền của ô dính khi cuộn.

const O = 'border-b border-r border-line px-1.5 py-1 text-xs';
const TH = 'border-b border-r border-line bg-surface-muted px-1 py-1 text-center text-[11px] font-semibold leading-tight text-ink';
// 3 cột đầu dính trái từ màn md trở lên (điện thoại không đủ bề ngang).
const DINH = { stt: 'md:sticky md:left-0', khach: 'md:sticky md:left-[40px]', don: 'md:sticky md:left-[130px]' };
const MO = <span className="text-ink-soft/60">—</span>;
// Số 0 (kể cả % = 0) hiện "-" cho bảng dễ nhìn — Excel cũng vậy (định dạng ô, giá trị vẫn là số 0).
const SO_KHONG = <span className="text-ink-soft/60">-</span>;

function OGiaTri({ cot, dong }) {
  const v = giaTri(cot, dong);
  switch (cot.loai) {
    case 'so':
      if (v === null) return MO;
      if (!v) return SO_KHONG;
      return <span className={cot.xau ? 'font-medium text-rose-600 dark:text-rose-400' : ''}>{fmtNum(v)}</span>;
    case 'moc': {
      if ('t' in v) return v.t ? <span className="text-emerald-600 dark:text-emerald-400" title={fmtDateTime(v.t)}>✓</span> : MO;
      const tone = !v.qua ? 'text-ink-soft' : v.qua === v.tong ? 'text-emerald-600 dark:text-emerald-400' : 'font-medium text-amber-600 dark:text-amber-400';
      return <span className={tone}>{fmtNum(v.qua)}/{fmtNum(v.tong)}</span>;
    }
    case 'pt': return v === null ? MO : !v ? SO_KHONG : fmtPt(v);
    case 'co': return (
      <span className={`whitespace-nowrap font-semibold ${v.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>{chuCo(v)}</span>
    );
    case 'ngay': case 'dot': return v ? ngayVN(v) : MO;
    case 'trong': return MO;
    case 'ghi_chu': return v ? <div className="line-clamp-2 whitespace-normal text-ink-soft" title={v}>{v}</div> : null;
    case 'dem': return v ? fmtNum(v) : SO_KHONG;
    default: return v === null || v === undefined || v === '' ? MO : v;
  }
}

// Chữ của ô dòng TỔNG (cùng cách `OGiaTri` vẽ) — chỉ để đo bề ngang cột.
function chuoiTong(cot, dong) {
  const v = giaTri(cot, dong);
  if (v === null || v === undefined) return '';
  switch (cot.loai) {
    case 'so': case 'dem': return fmtNum(v);
    case 'moc': return 't' in v ? '' : `${fmtNum(v.qua)}/${fmtNum(v.tong)}`;
    case 'pt': return fmtPt(v);
    case 'co': return chuCo(v);
    default: return '';
  }
}
// ~7 px / ký tự chữ 12px + 14 px đệm. Số dài (lấy toàn bộ đơn) không xuống dòng được ⇒ nới cột thay vì để tràn đè ô bên.
const rongCanCho = (chu) => Math.ceil(chu.length * 7 + 14);

const canLe = (c) => {
  if (c.loai === 'so' || c.loai === 'dem') return 'text-right tabular-nums';
  if (c.loai === 'chu' || c.loai === 'ghi_chu') return 'text-left';
  return 'text-center tabular-nums';
};

export default function BangTheoDoiPo({ cols, dongs, tong, owner, onChonDon, trong }) {
  const tieuDe = useMemo(() => dungTieuDe(cols), [cols]);
  // Bề ngang thật của từng cột = max(khai ở `bangPo`, đủ chứa số ở dòng tổng).
  const ws = useMemo(() => cols.map((c) => (tong && !['stt', 'khach', 'don'].includes(c.ma)
    ? Math.max(c.w, rongCanCho(chuoiTong(c, tong))) : c.w)), [cols, tong]);
  const rong = ws.reduce((a, w) => a + w, 0);

  const oDong = (d, c) => {
    const nenDam = d.tong || d.congKhach;
    const nen = d.tong ? 'bg-surface-muted' : d.congKhach ? 'bg-primary-wash' : 'bg-surface';
    const dinh = DINH[c.ma] ? `${DINH[c.ma]} z-10 ${nen}` : nen;
    if (nenDam) {
      if (c.ma === 'stt') return <td key={c.ma} className={`${O} ${dinh}`} />;
      if (c.ma === 'khach') {
        return (
          <td key={c.ma} colSpan={2} className={`${O} ${dinh} text-left`}>
            {d.tong ? `Tổng ${fmtNum(new Set(d.ds.map((r) => r.don_hang_id)).size)} đơn · ${fmtNum(d.ds.length)} phần in` : `Cộng ${d.khach}`}
          </td>
        );
      }
      if (c.ma === 'don') return null;
      if (c.loai === 'chu' || c.loai === 'dot' || c.loai === 'ghi_chu') return <td key={c.ma} className={`${O} ${nen}`} />;
      return <td key={c.ma} className={`${O} ${nen} ${canLe(c)}`}><OGiaTri cot={c} dong={d} /></td>;
    }
    // Ô Khách hàng (chế độ Theo khách hàng) hợp nhất mọi đơn liền nhau của khách.
    if (c.ma === 'khach' && !d.chiTiet) {
      if (!d.dauKhach) return null;
      return <td key={c.ma} rowSpan={d.spanKhach} className={`${O} ${dinh} text-center align-middle font-medium`}><OGiaTri cot={c} dong={d} /></td>;
    }
    const tach = !!(d.dots && c.dot);
    if (!tach && !d.dau) return null;
    const dot = tach && d.dots.length === 1 ? d.dots[0] : null;
    return (
      <td key={c.ma} rowSpan={!tach && d.span > 1 ? d.span : undefined}
        title={c.ma === 'dot_vai' && dot ? [dot.ten_loai_dot, dot.ma_dot_vai].filter(Boolean).join(' · ') : undefined}
        className={`${O} ${dinh} ${canLe(c)} ${c.loai === 'chu' && c.ma !== 'don' ? 'break-words' : ''}`}>
        {c.ma === 'don' && !d.chiTiet ? (
          <button type="button" onClick={() => onChonDon(d.ds[0].don_hang_id)} title="Xem chi tiết từng phần in của đơn"
            className="break-all text-left font-medium text-primary hover:underline">{d.ds[0].ma_don_hang}</button>
        ) : <OGiaTri cot={c} dong={d} />}
        {c.ma === 'dot_vai' && dot && dot.ma_loai_dot === 'BO_SUNG' && (
          <span className="ml-1 rounded-full bg-amber-100 px-1.5 text-[10px] font-medium text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">BS</span>
        )}
      </td>
    );
  };

  return (
    <div className="card overflow-hidden">
      <div className="overflow-auto" style={{ maxHeight: 'calc(100vh - 14rem)' }}>
        <table className="table-fixed border-separate border-spacing-0 text-left text-ink" style={{ width: rong, minWidth: '100%' }}>
          <colgroup>{cols.map((c, i) => <col key={c.ma} style={{ width: ws[i] }} />)}</colgroup>
          <thead className="sticky top-0 z-20">
            {[0, 1, 2].map((hang) => (
              <tr key={hang}>
                {tieuDe.filter((o) => o.r === hang).map((o) => {
                  const ten = o.cot && o.cot.owner ? owner[o.cot.owner] : null;
                  const goiY = o.cot ? [o.cot.gc, ten && `Phụ trách: ${ten}`].filter(Boolean).join('\n') : '';
                  return (
                    <th key={`${o.r}-${o.c}`} rowSpan={o.rs} colSpan={o.cs} title={goiY || undefined}
                      className={`${TH} ${o.cot && DINH[o.cot.ma] ? `${DINH[o.cot.ma]} z-30` : ''} ${o.cot ? '' : 'text-primary'}`}>
                      {o.ten}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {dongs.map((d, i) => (
              <tr key={`${d.id}-${i}`} className={d.congKhach ? 'font-semibold' : ''}>
                {cols.map((c) => <Fragment key={c.ma}>{oDong(d, c)}</Fragment>)}
              </tr>
            ))}
            {!dongs.length && (
              <tr><td colSpan={cols.length} className="px-3 py-10 text-sm text-ink-soft"><div className="sticky left-3 inline-block">{trong}</div></td></tr>
            )}
          </tbody>
          {dongs.length > 0 && (
            <tfoot className="sticky bottom-0 z-20">
              <tr className="font-semibold">{cols.map((c) => <Fragment key={c.ma}>{oDong(tong, c)}</Fragment>)}</tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
}
