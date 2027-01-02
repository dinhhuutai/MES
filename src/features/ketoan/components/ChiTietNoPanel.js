import { useEffect, useState } from 'react';
import Badge from '../../../components/common/Badge';
import SidePanel from '../../../components/common/SidePanel';
import Spinner from '../../../components/common/Spinner';
import { fmtDateTime } from '../../../utils/format';
import { getNoChiTiet } from '../../../services/congNoService';
import { TT_NO, ngay, tenDon, tien } from '../utils/nhanNo';

// CHI TIẾT NỢ của 1 đơn hàng (các hóa đơn) hoặc 1 hóa đơn (các đơn hàng) + lịch sử thu, kể cả lần rải đã hủy.
const O = 'px-2 py-1.5 align-top';
const SO = `${O} text-right tabular-nums whitespace-nowrap`;

export default function ChiTietNoPanel({ muc, nhom, onClose, show }) {
  const [ct, setCt] = useState(null);
  const id = muc && muc.id;
  useEffect(() => {
    if (!id) return undefined;
    let con = true;
    setCt(null);
    getNoChiTiet(nhom, id).then((r) => con && setCt(r.data)).catch((e) => { if (con) { show(e.message || 'Lỗi tải chi tiết', 'error'); setCt({ dong: [], lich_su: [] }); } });
    return () => { con = false; };
  }, [id, nhom, show]);
  if (!muc) return null;
  const laDon = nhom === 'DON';
  const truoc = ct ? ct.dong.reduce((a, d) => a + d.thu_truoc, 0) : 0;

  return (
    <SidePanel open onClose={onClose} width="max-w-2xl" title={laDon ? muc.id : `Hóa đơn ${muc.so}`}
      subtitle={[muc.khach, laDon ? muc.po : `${ngay(muc.ngay)} · ${muc.don_vi || ''}`].filter(Boolean).join(' · ')}>
      {!ct ? <div className="flex justify-center py-16"><Spinner size={36} /></div> : (
        <div className="space-y-5 text-[13px]">
          <Badge tone={TT_NO[muc.tt].tone}>{TT_NO[muc.tt].nhan}</Badge>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead className="bg-surface-muted text-left text-[11px] font-semibold uppercase text-ink-soft">
                <tr><th className={O}>{laDon ? 'Hóa đơn' : 'Đơn hàng'}</th><th className={O}>Hạn thu</th><th className={SO}>Phải thu</th><th className={SO}>Đã thu</th><th className={SO}>Còn nợ</th></tr>
              </thead>
              <tbody>
                {ct.dong.map((d) => (
                  <tr key={`${d.hoa_don_id}|${d.don_erp}`} className="border-t border-line/60">
                    <td className={O}>{laDon ? d.so : tenDon(d.don_erp)} <span className="text-xs text-ink-soft">{laDon ? `${ngay(d.ngay)} · ${d.don_vi || ''}` : d.po}</span></td>
                    <td className={O}>{ngay(d.han) || <span className="text-ink-soft">Chưa khai</span>}</td>
                    <td className={SO}>{tien(d.phai)}</td><td className={SO}>{tien(d.thu)}</td><td className={`${SO} font-semibold`}>{tien(d.con)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div>
            <h3 className="mb-1.5 text-sm font-semibold text-ink">Lịch sử thu</h3>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <tbody>
                  {ct.lich_su.map((l) => (
                    <tr key={l.id} className="border-t border-line/60">
                      <td className={`${O} whitespace-nowrap`}>{fmtDateTime(l.rai_luc)}</td>
                      <td className={O}>{l.so_ct}<div className="text-xs text-ink-soft">{laDon ? `HĐ ${l.so_hoa_don}` : tenDon(l.don_erp)}</div></td>
                      <td className={`${SO} ${l.huy_luc ? 'text-ink-soft line-through' : ''}`}>{tien(l.so_tien)}</td>
                      <td className={O}>{l.nguoi_rai}{l.huy_luc && <div className="text-xs text-danger">Đã hủy: {l.ly_do_huy}</div>}{!l.huy_luc && !l.dang_tinh && <div className="text-xs text-amber-700">ERP hủy chứng từ, tạm không tính</div>}</td>
                    </tr>
                  ))}
                  {truoc > 0 && <tr className="border-t border-line/60"><td className={O} colSpan={2}>Đã thu đến hết 31/12/2026</td><td className={SO}>{tien(truoc)}</td><td className={O}>Theo số dư đầu</td></tr>}
                  {!ct.lich_su.length && !truoc && <tr><td className="py-4 text-ink-soft">Chưa thu lần nào</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </SidePanel>
  );
}
