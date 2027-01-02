import { useCallback, useEffect, useState } from 'react';
import Button from '../../../components/common/Button';
import useSocketReload from '../../../hooks/useSocketReload';
import usePermissions from '../../../hooks/usePermissions';
import { fmtDateTime } from '../../../utils/format';
import { chayDongBo, getDongBo } from '../../../services/congNoService';

// Nút "Đồng bộ" + giờ lấy số liệu ERP gần nhất, dùng chung mọi trang Kế toán. Bấm xong trả ngay; chạy xong máy chủ bắn `finance:updated`.
//   Đang chạy thì hỏi lại mỗi 10 giây phòng khi mất kết nối socket.
export default function NutDongBo({ show, onDoi }) {
  const { can } = usePermissions();
  const [tt, setTt] = useState(null);
  const [gui, setGui] = useState(false);

  const tai = useCallback(async () => {
    try {
      const { data } = await getDongBo();
      setTt(data);
      if (onDoi) onDoi(data);
      return data;
    } catch (e) { show(e.message || 'Lỗi tải trạng thái đồng bộ', 'error'); return null; }
  }, [show, onDoi]);
  useEffect(() => { tai(); }, [tai]);
  useSocketReload(['finance:updated'], tai, 300);

  const chay = !!(tt && tt.dang_chay);
  useEffect(() => {
    if (!chay) return undefined;
    const t = setInterval(async () => {
      const d = await tai();
      const lan = d && !d.dang_chay && d.lich_su.find((x) => x.loai !== 'SO_DU_DAU');
      if (lan) show(lan.trang_thai === 'DAT' ? 'Đồng bộ xong' : `Đồng bộ lỗi: ${lan.loi || ''}`, lan.trang_thai === 'DAT' ? 'success' : 'error');
    }, 10000);
    return () => clearInterval(t);
  }, [chay, tai, show]);

  const bam = async () => {
    setGui(true);
    try {
      const { data } = await chayDongBo();
      show(data.moi_chay ? 'Đang lấy số liệu từ ERP' : 'Đang có lần đồng bộ chạy dở');
      await tai();
    } catch (e) { show(e.message || 'Không đồng bộ được', 'error'); } finally { setGui(false); }
  };

  return (
    <>
      <span className="whitespace-nowrap text-xs text-ink-soft">ERP {tt && tt.lan_dat ? fmtDateTime(tt.lan_dat) : 'chưa đồng bộ'}</span>
      {can('FINANCE_MANAGE') && (
        <Button icon="rotate-cw" onClick={bam} loading={gui || chay}>{chay ? 'Đang đồng bộ…' : 'Đồng bộ'}</Button>
      )}
    </>
  );
}
