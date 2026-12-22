import { useMemo } from 'react';
import Spinner from '../../../components/common/Spinner';
import { fmtNum } from '../../../utils/format';
import { COT, KHOI_FINISH, dongPhanIn, tyLe } from '../../quality/utils/exportFinishPhanExcel';
import TieuDeMau from './TieuDeMau';

// ─────────────────────────────────────────────────────────────────────────────
// BẢNG DANH SÁCH ĐÃ FINISH THEO MẪU EXCEL (22/12/2026, người dùng gửi ảnh "DANH SÁCH FINISH 16/12/2026": "sửa lại form màn hình
//   với Excel y như trong hình"). Cột + số = ĐÚNG `exportFinishPhanExcel` (`COT` · `dongPhanIn`) ⇒ màn và Excel không thể lệch:
//   Thông tin về Sản phẩm (+ SL VẢI NHẬN) · RELEASE · SẢN XUẤT · KCS · Sửa hàng · OQC - CLSP · NHẬP KHO · TRẠNG THÁI · OWNER / QA
//   XÁC NHẬN (trống — ký tay) · GHI CHÚ; dòng Tổng cộng ở chân. Số theo phần (`theoPhan` — BE `/finish/theo-phan`) tải SAU danh
//   sách ⇒ đang tải thì ô số hiện "…" (SLĐH / NHẬP KHO có sẵn ở dòng danh sách).
// ─────────────────────────────────────────────────────────────────────────────

const COT_BANG = COT.filter((c) => c.k !== 'stt');
const I_SLDH = COT_BANG.findIndex((c) => c.k === 'sldh');
const CO_SAN = new Set(['sldh', 'nhap_kho']); // số có ngay ở dòng danh sách
const so = (v) => Number(v) || 0;
const soG = (v) => (Number(v) ? fmtNum(v) : '-');
const ptG = (v) => (v == null ? '-' : `${(v * 100).toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`);
const coChu = (s) => (s.length > 30 ? 'text-[11px] leading-tight' : s.length > 20 ? 'text-xs leading-tight' : '');
function OChu({ v, rong = '7rem' }) {
  const s = v == null || v === '' ? '' : String(v);
  return <div className={`whitespace-normal break-words ${coChu(s)}`} style={{ maxWidth: rong }}>{s}</div>;
}

// KHỐI TỔNG như tờ giấy: HẠNG MỤC × TỔNG PO · TỔNG MÃ · PHẦN · SLĐH · SLNV · SL FINISH · SL RELEASE (`khoiFinish`).
export function KhoiTongMau({ dong, giaiThich = {} }) {
  const th = 'border border-line px-3 py-1 text-[11px] font-bold text-ink whitespace-nowrap text-center';
  return (
    <table className="border-collapse text-xs">
      <thead className="bg-surface-muted">
        <tr>{KHOI_FINISH.map(([nhan]) => <th key={nhan} className={th}>{nhan}</th>)}</tr>
      </thead>
      <tbody>
        {dong.map(([ten, v]) => (
          <tr key={ten}>
            {KHOI_FINISH.map(([nhan, k]) => (k ? (
              <td key={nhan} className="border border-line px-3 py-0.5 text-center text-sm font-bold tabular-nums text-ink">
                {v && v[k] != null ? fmtNum(v[k]) : ''}
              </td>
            ) : (
              <td key={nhan} title={giaiThich[ten]} className={`border border-line px-2 py-0.5 whitespace-nowrap text-ink ${giaiThich[ten] ? 'cursor-help' : ''}`}>{ten}</td>
            )))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/**
 * @param {Array}  items     dòng Danh sách finish đang xem (đủ — để cộng Tổng cộng)
 * @param {Array}  dongVe    các dòng đang vẽ (hiện dần) — đầu của `items`
 * @param {Map|null} theoPhan phan_in_id → số theo phần · null = đang tải
 * @param {node}   trong     nội dung 1 dòng khi không có dòng / đang tải danh sách (null = có dòng)
 * @param {Function} veTrangThai (r) ⇒ phần phụ dưới chữ FINISH (ngày finish, chốt finish…)
 * @param {Function} onXem  bấm 1 dòng
 */
export default function BangFinishMau({ items, dongVe, theoPhan, trong, veTrangThai, onXem }) {
  const dangSo = !theoPhan;
  const dong = useMemo(() => dongVe.map((f) => dongPhanIn(f, theoPhan?.get(String(f.phan_in_id)))), [dongVe, theoPhan]);
  const tongCong = useMemo(() => {
    const rows = items.map((f) => dongPhanIn(f, theoPhan?.get(String(f.phan_in_id))));
    const t = {};
    COT.filter((c) => c.so).forEach((c) => { t[c.k] = rows.reduce((a, r) => a + so(r[c.k]), 0); });
    return tyLe(t);
  }, [items, theoPhan]);

  const th = 'px-2 py-1.5 text-xs font-semibold text-ink-soft';
  const td = 'px-2 py-1 align-top whitespace-nowrap border-r border-line/40';
  const tdR = `${td} text-right tabular-nums`;
  const cho = <span className="text-ink-soft">…</span>;
  const o = (c, x, f) => {
    if (c.pt) return <td key={c.k} className={tdR}>{dangSo ? cho : ptG(x[c.k])}</td>;
    if (c.so) {
      return (
        <td key={c.k} className={`${tdR} ${c.k === 'nhap_kho' ? 'font-semibold text-primary' : ''}`}>
          {dangSo && !CO_SAN.has(c.k) ? cho : soG(x[c.k])}
        </td>
      );
    }
    if (c.k === 'trang_thai') {
      return (
        <td key={c.k} className={`${td} text-center`}>
          <div className={`text-xs font-bold ${x.trang_thai === 'FINISH' ? 'text-danger' : 'text-warning'}`}>{x.trang_thai}</div>
          {veTrangThai?.(f)}
        </td>
      );
    }
    if (c.k === 'ghi_chu') {
      const tay = f.chuyen_finish;
      return (
        <td key={c.k} className={td}>
          <OChu v={x.ghi_chu} rong={c.rem} />
          {tay && <OChu v={`${tay.nguoi ? `${tay.nguoi}: ` : ''}${tay.ly_do || ''}`} rong={c.rem} />}
        </td>
      );
    }
    if (c.k === 'owner' || c.k === 'qa') return <td key={c.k} className={td} />;
    return <td key={c.k} className={td}><OChu v={x[c.k]} rong={c.rem} /></td>;
  };

  return (
    <table className="w-full text-sm">
      <TieuDeMau cot={COT_BANG} cotDau={['STT']} th={th} />
      <tbody>
        {trong || dongVe.map((f, i) => (
          <tr key={f.phan_in_id} onClick={onXem ? () => onXem(f) : undefined}
            title={onXem ? 'Bấm để xem chi tiết finish theo đợt vải' : undefined}
            className={`border-t border-line/60 hover:bg-surface-muted/50 ${onXem ? 'cursor-pointer' : ''}`}>
            <td className={`${td} text-center text-ink-soft`}>{i + 1}</td>
            {COT_BANG.map((c) => o(c, dong[i], f))}
          </tr>
        ))}
      </tbody>
      {!trong && items.length > 0 && (
        <tfoot className="sticky bottom-0 z-10 bg-surface-muted">
          <tr className="border-t-2 border-line font-semibold">
            <td colSpan={1 + I_SLDH} className={`${td} text-center`}>
              Tổng cộng ({fmtNum(items.length)} phần){dangSo && <Spinner size={12} className="ml-2 inline-block" />}
            </td>
            {COT_BANG.slice(I_SLDH).map((c) => (c.pt ? <td key={c.k} className={tdR}>{dangSo ? cho : ptG(tongCong[c.k])}</td>
              : c.so ? <td key={c.k} className={tdR}>{dangSo && !CO_SAN.has(c.k) ? cho : soG(tongCong[c.k])}</td>
                : <td key={c.k} className={td} />))}
          </tr>
        </tfoot>
      )}
    </table>
  );
}
