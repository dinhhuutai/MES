// CHI TIẾT FINISH THEO ĐỢT VẢI của 1 phần in (17/12/2026) — mở khi bấm 1 dòng ở Danh sách đã finish.
// Dữ liệu BE `GET /api/finish/phan-in/:id/theo-dot` (luật dựng dòng + định nghĩa số: BE `utils/finishTheoDot.js`):
//   1 dòng / nhóm đợt (đợt cùng loại chung 1 lệnh gộp 1 dòng) · dòng Tổng đợt Số lượng · Tổng đợt Bổ sung · Tổng phần in.
//   SLĐH và SL giao CÙNG MÀU để so nhanh. 4 cột chi tiết kiểm (hư · thiếu · dư · mẫu) ẩn sau mũi tên, bấm mới bung ra.
import { Fragment, useEffect, useState } from 'react';
import Modal from '../../../components/common/Modal';
import Spinner from '../../../components/common/Spinner';
import Icon from '../../../components/common/Icon';
import { fmtNum } from '../../../utils/format';
import { getFinishTheoDot } from '../../../services/finishService';
import { ngayDMY } from '../utils/baoCaoTongFinish';

// Màu nhóm cột: SLĐH ↔ SL giao cùng màu; chi tiết kiểm / sửa – hủy tô nền nhạt theo nhóm.
const SO_SANH_TD = 'bg-violet-100 text-violet-900 dark:bg-violet-900/40 dark:text-violet-200';
const KIEM = 'bg-amber-50/70 dark:bg-amber-950/20';
const SUA = 'bg-rose-50/60 dark:bg-rose-950/20';

const NHOM = [
  { k: 'vai', ten: 'Vải', cot: [
    { k: 'slnv', ten: 'SLNV', gt: 'Vải nhận của đợt (đợt đã gộp / hủy không tính)' },
    { k: 'sl_thieu', ten: 'SL thiếu', gt: 'Vải thiếu ghi lúc in tem' },
    { k: 'sl_hu', ten: 'SL hư', gt: 'Vải hư ghi lúc in tem' },
  ] },
  { k: 'kiem', ten: 'In / Kiểm', cot: [
    { k: 'sl_in', ten: 'SL IN', gt: 'SL tem gốc đi KCS (bỏ tem công đoạn không KCS)' },
    { k: 'sl_kiem', ten: 'SL kiểm', gt: 'Lượt KCS: đạt + hư + hủy' },
  ] },
  { k: 'ct', ten: 'Chi tiết kiểm', an: true, nen: KIEM, cot: [
    { k: 'sl_kiem_hu', ten: 'SL kiểm hủy (hư)', gt: 'Lượt KCS: hư + hủy tại KCS' },
    { k: 'sl_kiem_thieu', ten: 'SL kiểm thiếu', gt: 'Lượt KCS: chênh lệch âm (thiếu so với tem)' },
    { k: 'sl_kiem_du', ten: 'SL kiểm dư', gt: 'Lượt KCS: chênh lệch dương (dư so với tem)' },
    { k: 'sl_mau', ten: 'SL mẫu', gt: 'Lượt KCS: SL lấy mẫu' },
  ] },
  { k: 'sua', ten: 'Sửa / Hủy', nen: SUA, cot: [
    { k: 'sl_sua', ten: 'SL sửa', gt: 'Hàng hư đã phân loại đi sửa' },
    { k: 'sl_sua_dat', ten: 'SL sửa đạt' },
    { k: 'sl_sua_huy', ten: 'SL sửa hủy' },
    { k: 'tong_huy', ten: 'Tổng SL hủy', gt: 'Hủy tại KCS / Phân loại lỗi + sửa hủy (vải hư / thiếu ở cột riêng)' },
  ] },
  { k: 'oqc', ten: 'OQC / Giao', cot: [
    { k: 'boc', ten: 'Bốc mẫu đạt / bốc', gt: 'Lượt OQC: SL bốc mẫu đạt / SL bốc mẫu' },
  ] },
];

function OSo({ v, dam }) {
  const n = Number(v) || 0;
  return <span className={`${n ? '' : 'text-ink-soft/60'} ${dam ? 'font-semibold' : ''}`}>{n ? fmtNum(n) : '-'}</span>;
}

export default function FinishTheoDotModal({ phanIn, onClose }) {
  const [data, setData] = useState(null);
  const [loi, setLoi] = useState('');
  const [moCt, setMoCt] = useState(false);
  const id = phanIn?.phan_in_id;

  useEffect(() => {
    if (!id) return undefined;
    let huy = false;
    setData(null); setLoi('');
    getFinishTheoDot(id)
      .then((r) => { if (!huy) setData(r.data || null); })
      .catch((e) => { if (!huy) setLoi(e.message || 'Không tải được chi tiết theo đợt'); });
    return () => { huy = true; };
  }, [id]);

  const nhomHien = NHOM.filter((g) => !g.an || moCt);
  const th = 'border-b border-line px-2 py-1.5 text-[11px] font-semibold text-ink-soft';
  const td = 'border-b border-line/60 px-2 py-1.5 align-top whitespace-nowrap';

  const oSo = (r, c, dam) => {
    if (c.k === 'boc') {
      return (
        <span className={dam ? 'font-semibold' : ''}>
          <OSo v={r.boc_mau_dat} /><span className="text-ink-soft"> / </span><OSo v={r.boc_mau} />
        </span>
      );
    }
    return <OSo v={r[c.k]} dam={dam} />;
  };

  // 1 dòng đợt / dòng tổng — `tong` = dòng tổng (chữ đậm, nền).
  const dong = (r, { tong = null, key } = {}) => (
    <tr key={key} className={tong ? 'bg-surface-muted/70 font-semibold' : 'hover:bg-surface-muted/40'}>
      {tong ? (
        <td colSpan={6} className={`${td} text-ink`}>{tong}</td>
      ) : (
        <>
          <td className={td}>
            <div className="max-w-[15rem] whitespace-normal break-words text-xs font-medium text-ink" title={r.dots.map((d) => `${d.barcode} · ${d.sl_vai}`).join('\n')}>
              {r.ma_dot}
            </div>
            {r.chet && <div className="text-[10px] text-ink-soft">Đợt đã gộp / hủy</div>}
          </td>
          <td className={td}>
            <span className={`rounded-full px-2 py-px text-[11px] font-semibold ${r.loai === 'BS'
              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
              : 'bg-sky-100 text-sky-800 dark:bg-sky-950/50 dark:text-sky-300'}`}>{r.ten_loai}</span>
          </td>
          <td className={`${td} tabular-nums text-xs`}>{ngayDMY(r.ngay_vai_ve) || '—'}</td>
          <td className={`${td} tabular-nums text-xs`}>{ngayDMY(r.han_giao_hang) || '—'}</td>
          <td className={td}><div className="max-w-[9rem] whitespace-normal text-xs">{r.lenh.join(', ') || '—'}</div></td>
          <td className={td}><div className="max-w-[7rem] whitespace-normal text-xs">{r.chuyen || '—'}</div></td>
        </>
      )}
      <td className={`${td} text-right tabular-nums ${SO_SANH_TD}`}><OSo v={r.sldh} dam /></td>
      {nhomHien.map((g) => (
        <Fragment key={g.k}>
          {g.cot.map((c) => (
            <td key={c.k} className={`${td} text-right tabular-nums ${g.nen || ''}`}>{oSo(r, c, !!tong)}</td>
          ))}
          {g.k === 'kiem' && !moCt && <td className={`${td} ${KIEM}`} />}
        </Fragment>
      ))}
      <td className={`${td} text-right tabular-nums ${SO_SANH_TD}`}><OSo v={r.sl_giao} dam /></td>
    </tr>
  );

  const ds = data?.dot || [];
  const sl = ds.filter((r) => r.loai === 'SL');
  const bs = ds.filter((r) => r.loai === 'BS');
  const p = data || phanIn || {};

  return (
    <Modal open={!!phanIn} onClose={onClose} size="full" title={(
      <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
        <span>Chi tiết finish theo đợt vải</span>
        <span className="text-sm font-normal text-ink-soft">
          {p.ma_phan} · {p.ten_khach_hang} · {p.ma_don_hang} · {p.ma_hang}
        </span>
      </span>
    )}>
      <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-soft">
        <span>{[p.mau_vai, p.kich_vai, p.kich_phim].filter(Boolean).join(' · ')}</span>
        <span className={`rounded-full px-2 py-px font-semibold ${SO_SANH_TD}`}>SLĐH {fmtNum(p.so_luong_don_hang)}</span>
        {data && <span className={`rounded-full px-2 py-px font-semibold ${SO_SANH_TD}`}>SL giao {fmtNum(data.tong.sl_giao)}</span>}
        <span>Đợt cùng loại chung 1 lệnh gộp 1 dòng · lệnh lẫn Số lượng + Bổ sung tách theo SL bổ sung ghi trên tem</span>
      </div>
      {loi ? <div className="py-6 text-center text-sm text-danger">{loi}</div>
        : !data ? <div className="flex justify-center py-10"><Spinner /></div>
          : !ds.length ? <div className="py-6 text-center text-sm text-ink-soft">Phần in chưa có đợt vải nào</div> : (
            <div className="overflow-auto rounded-control border border-line">
              <table className="w-full min-w-max border-separate border-spacing-0 text-sm">
                <thead className="sticky top-0 z-10 bg-surface-muted">
                  <tr>
                    <th rowSpan={2} className={`${th} text-left`}>Đợt vải</th>
                    <th rowSpan={2} className={`${th} text-left`}>Loại</th>
                    <th rowSpan={2} className={`${th} text-left`}>Ngày vải về</th>
                    <th rowSpan={2} className={`${th} text-left`}>Hạn giao</th>
                    <th rowSpan={2} className={`${th} text-left`}>Lệnh</th>
                    <th rowSpan={2} className={`${th} text-left`}>Chuyền in</th>
                    <th rowSpan={2} className={`${th} text-right ${SO_SANH_TD}`} title="SL đơn hàng của phần in (lặp ở mọi đợt)">SLĐH</th>
                    {nhomHien.map((g) => (
                      <Fragment key={g.k}>
                        <th colSpan={g.cot.length} className={`${th} text-center ${g.nen || ''}`}>
                          {g.k === 'ct' ? (
                            <button type="button" onClick={() => setMoCt(false)} title="Thu gọn chi tiết kiểm"
                              className="inline-flex items-center gap-1 rounded px-1 text-amber-800 hover:bg-amber-100 dark:text-amber-300">
                              {g.ten} <Icon name="chevron-left" size={12} />
                            </button>
                          ) : g.ten}
                        </th>
                        {g.k === 'kiem' && !moCt && (
                          <th rowSpan={2} className={`${th} ${KIEM} px-1`}>
                            <button type="button" onClick={() => setMoCt(true)}
                              title="Xem SL kiểm hủy (hư) · kiểm thiếu · kiểm dư · mẫu"
                              className="inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-amber-800 hover:bg-amber-100 dark:text-amber-300">
                              <Icon name="chevron-right" size={14} /><span className="text-[10px]">Chi tiết</span>
                            </button>
                          </th>
                        )}
                      </Fragment>
                    ))}
                    <th rowSpan={2} className={`${th} text-right ${SO_SANH_TD}`} title="SL qua OQC của tem đã GN tích giao">SL giao</th>
                  </tr>
                  <tr>
                    {nhomHien.flatMap((g) => g.cot.map((c) => (
                      <th key={c.k} title={c.gt} className={`${th} text-right ${g.nen || ''} ${c.gt ? 'cursor-help' : ''}`}>
                        <div className="min-w-[3.5rem] max-w-[6.5rem] whitespace-normal leading-tight">{c.ten}</div>
                      </th>
                    )))}
                  </tr>
                </thead>
                <tbody>
                  {sl.map((r) => dong(r, { key: r.khoa }))}
                  {sl.length > 0 && bs.length > 0 && dong(data.tong_sl, { tong: `Tổng đợt Số lượng (${sl.length})`, key: 't-sl' })}
                  {bs.map((r) => dong(r, { key: r.khoa }))}
                  {bs.length > 0 && sl.length > 0 && dong(data.tong_bs, { tong: `Tổng đợt Bổ sung (${bs.length})`, key: 't-bs' })}
                  {dong(data.tong, { tong: `Tổng phần in (${ds.length} dòng đợt)`, key: 't' })}
                </tbody>
              </table>
            </div>
          )}
    </Modal>
  );
}
