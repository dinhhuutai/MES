import { useCallback, useEffect, useState } from 'react';
import Badge from '../../../components/common/Badge';
import HuyLyDoModal from '../../../components/common/HuyLyDoModal';
import Spinner from '../../../components/common/Spinner';
import useSocketReload from '../../../hooks/useSocketReload';
import usePermissions from '../../../hooks/usePermissions';
import useChiXem from '../../../hooks/useChiXem';
import { fmtDateTime } from '../../../utils/format';
import { BANG_TRANG } from '../../../utils/bangTrang';
import { getDaRai, huyRai } from '../../../services/congNoService';
import { NGUONG, tenDon, tien } from '../utils/nhanNo';

// LỊCH SỬ RẢI NỢ: 1 lần rải = 1 khối dòng (ô chung gộp). Hủy cả lần rải, lý do bắt buộc; lần đã hủy giữ lại.
const O = 'px-2 py-1.5 lg:px-3 align-top';
const dsDon = (l) => [...new Set(l.dong.filter((d) => d.closed && d.so_tien > NGUONG).map((d) => d.don_erp))];

export default function BangDaRai({ range, tim, show, onDoi, onSo }) {
  const { can } = usePermissions();
  const chiXem = useChiXem();
  const [ds, setDs] = useState(null);
  const [huy, setHuy] = useState(null);

  const tai = useCallback(async () => {
    try {
      const { data } = await getDaRai({ tuNgay: range.from, denNgay: range.to, search: tim });
      setDs(data);
      if (onSo) onSo(data.length);
    } catch (e) { show(e.message || 'Lỗi tải lịch sử rải', 'error'); setDs((c) => c || []); }
  }, [range.from, range.to, tim, show, onSo]);
  useEffect(() => { const t = setTimeout(tai, 300); return () => clearTimeout(t); }, [tai]);
  useSocketReload(['finance:updated'], tai, 500);

  const xacNhanHuy = async (l, lyDo) => {
    try {
      const { data } = await huyRai(l.lan_rai, lyDo);
      show(`Đã hủy lần rải${data.mo_lai.length ? `, mở lại ${data.mo_lai.length} đơn CLOSED FINANCE` : ''}`);
      setHuy(null);
      tai();
      onDoi();
    } catch (e) { show(e.message || 'Không hủy được', 'error'); throw e; }
  };

  if (!ds) return <div className="flex justify-center py-20"><Spinner size={36} /></div>;
  return (
    <>
      <div className={`${BANG_TRANG} overflow-auto rounded-card border border-line bg-surface`}>
        <table className="w-full min-w-[60rem] border-collapse text-[13px]">
          <thead className="sticky top-0 z-10 bg-surface-muted text-left text-[11px] font-semibold uppercase text-ink-soft">
            <tr><th className={O}>Lúc rải</th><th className={O}>Khách</th><th className={O}>Khoản thu</th><th className={O}>Đơn hàng</th><th className={O}>Hóa đơn</th>
              <th className={`${O} text-right`}>Số tiền</th><th className={O}>Người rải</th><th className={O}>Trạng thái</th><th className={O} aria-label="Thao tác" /></tr>
          </thead>
          <tbody>
            {ds.flatMap((l) => l.dong.map((d, i) => {
              const n = l.dong.length;
              const mo = l.huy_luc ? 'text-ink-soft line-through' : '';
              return (
                <tr key={`${l.lan_rai}|${d.so_hoa_don}|${d.don_erp}`} className={i === 0 ? 'border-t border-line' : ''}>
                  {i === 0 && <td rowSpan={n} className={`${O} whitespace-nowrap`}>{fmtDateTime(l.rai_luc)}</td>}
                  {i === 0 && <td rowSpan={n} className={`${O} font-semibold`}>{l.khach}</td>}
                  {i === 0 && <td rowSpan={n} className={O}>{l.so_ct}<div className="text-xs text-ink-soft">{l.dien_giai}</div></td>}
                  <td className={`${O} ${mo}`}>{tenDon(d.don_erp)} <span className="text-xs text-ink-soft">{d.po}</span></td>
                  <td className={`${O} ${mo}`}>{d.so_hoa_don}</td>
                  <td className={`${O} text-right tabular-nums ${mo}`}>{tien(d.so_tien)}</td>
                  {i === 0 && <td rowSpan={n} className={O}>{l.nguoi_rai}<div className="text-xs text-ink-soft">{l.cach === 'GOI_Y' ? 'Theo gợi ý' : 'Tự chọn'}</div></td>}
                  {i === 0 && (
                    <td rowSpan={n} className={O}>
                      {l.huy_luc ? <><Badge tone="danger">Đã hủy</Badge><div className="mt-0.5 text-xs text-ink-soft">{l.nguoi_huy}, {fmtDateTime(l.huy_luc)}: {l.ly_do_huy}</div></>
                        : l.dong.every((x) => x.dang_tinh) ? <Badge tone="success">Đang tính</Badge> : <Badge tone="warning">ERP hủy chứng từ, tạm không tính</Badge>}
                    </td>
                  )}
                  {i === 0 && (
                    <td rowSpan={n} className={`${O} text-right`}>
                      {!l.huy_luc && can('FINANCE_MANAGE') && !chiXem && (
                        <button type="button" onClick={() => setHuy(l)} className="whitespace-nowrap rounded-full border border-danger/40 px-3 py-1 text-xs font-medium text-danger hover:bg-rose-50">Hủy lần rải</button>
                      )}
                    </td>
                  )}
                </tr>
              );
            }))}
            {!ds.length && <tr><td colSpan={9} className="py-12 text-center text-ink-soft">Không có lần rải nào</td></tr>}
          </tbody>
        </table>
      </div>
      <HuyLyDoModal muc={huy} onClose={() => setHuy(null)} onXacNhan={xacNhanHuy} tieuDe="Hủy lần rải nợ" nhanNut="Hủy lần rải" ghiChuErp="" goiY="Vì sao hủy (vd: chọn nhầm đơn)..."
        moTa={(l) => <>{l.khach} · {l.so_ct} · <b>{tien(l.tong)}</b> · {l.dong.length} đơn</>}
        hauQua={huy && dsDon(huy).length ? `Mở lại đơn đang CLOSED FINANCE: ${dsDon(huy).join(', ')}.` : ''} />
    </>
  );
}
