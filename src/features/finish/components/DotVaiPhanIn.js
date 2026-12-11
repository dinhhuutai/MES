// Bảng ĐỢT VẢI của 1 phần in — mở ngay dưới dòng khi bấm "Phần in" ở bảng chi tiết Báo cáo tổng finish.
// Dữ liệu BE `GET /api/finish/phan-in/:id/dot-vai` (`modules/finish/baoCaoTongFinish.dotVaiPhanIn`): mỗi đợt + giai đoạn hiện tại
//   + các lệnh của đợt (SL release của đợt · đã in cả lệnh · chuyền kế hoạch · phiếu mới nhất: tổ / chuyền thực tế / giờ chạy).
import { useEffect, useState } from 'react';
import Spinner from '../../../components/common/Spinner';
import { fmtNum, fmtDateTime } from '../../../utils/format';
import { getDotVaiPhanInFinish } from '../../../services/finishService';
import { ngayDMY } from '../utils/baoCaoTongFinish';

const TT_LENH = {
  RELEASE_1: 'Release 1', RELEASE_2: 'Release 2', SAN_XUAT: 'Sản xuất', HOAN_TAT: 'Hoàn tất', GIA_CONG: 'Gia công',
};
const TT_PHIEU = { DANG_CHAY: 'Đang chạy', HOAN_TAT: 'Chạy hoàn tất' };
const CONG_DOAN = { IN: 'In', EP_UI: 'Ép ủi' };

export default function DotVaiPhanIn({ phanInId }) {
  const [ds, setDs] = useState(null);
  const [loi, setLoi] = useState('');
  useEffect(() => {
    let huy = false;
    setDs(null); setLoi('');
    getDotVaiPhanInFinish(phanInId)
      .then((r) => { if (!huy) setDs(r.data || []); })
      .catch((e) => { if (!huy) setLoi(e.message || 'Không tải được đợt vải'); });
    return () => { huy = true; };
  }, [phanInId]);

  if (loi) return <div className="px-4 py-3 text-xs text-danger">{loi}</div>;
  if (!ds) return <div className="flex justify-center py-4"><Spinner size={20} /></div>;
  if (!ds.length) return <div className="px-4 py-3 text-xs text-ink-soft">Phần in chưa có đợt vải nào</div>;

  const th = 'border-b border-line px-2 py-1 text-left font-semibold text-ink-soft whitespace-nowrap';
  const td = 'border-b border-line/50 px-2 py-1 align-top whitespace-nowrap';
  return (
    <div className="px-3 py-2">
      <div className="mb-1 text-xs font-semibold text-ink">Đợt vải về ({ds.length})</div>
      <table className="min-w-max border-separate border-spacing-0 rounded-control border border-line bg-surface text-[11px]">
        <thead className="bg-surface-muted">
          <tr>
            {['Barcode đợt', 'Loại', 'Ngày vải về', 'Hạn giao', 'SL vải', 'Đang ở', 'Lệnh', 'Công đoạn', 'TT lệnh', 'SL release',
              'Đã in (lệnh)', 'Chuyền KH', 'Ngày KH', 'Tổ', 'Chuyền in', 'Phiếu', 'Bắt đầu chạy', 'Chạy hoàn tất'].map((h) => (
              <th key={h} className={th}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ds.map((d) => {
            const lenh = d.lenh?.length ? d.lenh : [null];
            const chet = d.trang_thai === 'DA_HUY' || d.trang_thai === 'DA_GOP';
            return lenh.map((l, i) => (
              <tr key={`${d.id}-${i}`} className={chet ? 'text-ink-soft line-through' : ''}>
                {i === 0 && (
                  <>
                    <td rowSpan={lenh.length} className={`${td} font-medium text-ink`} title={d.ma_dot_vai}>{d.barcode || d.ma_dot_vai}</td>
                    <td rowSpan={lenh.length} className={td}>{d.ten_loai || '—'}</td>
                    <td rowSpan={lenh.length} className={`${td} tabular-nums`}>{ngayDMY(d.ngay_vai_ve) || '—'}</td>
                    <td rowSpan={lenh.length} className={`${td} tabular-nums`}>{ngayDMY(d.han_giao_hang) || '—'}</td>
                    <td rowSpan={lenh.length} className={`${td} text-right tabular-nums`}>{fmtNum(d.so_luong_vai_ve)}</td>
                    <td rowSpan={lenh.length} className={`${td} font-semibold text-primary`}>
                      {chet ? (d.trang_thai === 'DA_HUY' ? 'Đã hủy' : 'Đã gộp') : (d.ten_giai_doan || '—')}
                    </td>
                  </>
                )}
                {l ? (
                  <>
                    <td className={`${td} font-medium`}>{l.ma_lenh}</td>
                    <td className={td}>{CONG_DOAN[l.giai_doan] || l.giai_doan || '—'}</td>
                    <td className={td}>{TT_LENH[l.trang_thai] || l.trang_thai}</td>
                    <td className={`${td} text-right tabular-nums`}>{fmtNum(l.sl_release)}</td>
                    <td className={`${td} text-right tabular-nums`}>{fmtNum(l.da_in)}</td>
                    <td className={td}>{l.chuyen_kh || '—'}</td>
                    <td className={`${td} tabular-nums`}>{ngayDMY(l.ngay_kh) || '—'}</td>
                    <td className={td}>{l.to_in || '—'}</td>
                    <td className={td}>{l.chuyen_tt || '—'}</td>
                    <td className={td}>{TT_PHIEU[l.phieu_tt] || (l.phieu_tt ? l.phieu_tt : 'Chưa chạy')}</td>
                    <td className={`${td} tabular-nums`}>{l.tg_bd ? fmtDateTime(l.tg_bd) : '—'}</td>
                    <td className={`${td} tabular-nums`}>{l.tg_kt ? fmtDateTime(l.tg_kt) : '—'}</td>
                  </>
                ) : (
                  <td colSpan={12} className={`${td} italic text-ink-soft`}>Chưa có lệnh sản xuất</td>
                )}
              </tr>
            ));
          })}
        </tbody>
      </table>
    </div>
  );
}
