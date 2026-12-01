// Nút "?" ở tiêu đề modal Danh sách finish / DONE DELIVERY ⇒ mở bảng CƠ CHẾ · LUẬT · NGƯỜI CHỊU TRÁCH NHIỆM (bảng quy định của
//   công ty, chép nguyên văn — chỉ để đọc). Luật MES thật sự chấm: `backend/src/utils/dieuKienFinish.js` (finish) ·
//   `backend/src/modules/delivery/doneDelivery.js` (DONE). Đổi quy định thì sửa `CO_CHE` dưới đây.
import { useState } from 'react';
import Modal from '../../../components/common/Modal';
import Icon from '../../../components/common/Icon';

const CO_CHE = {
  FINISH: {
    tieuDe: 'FINISH — Cơ chế · Luật · Người chịu trách nhiệm',
    noiDung: 'FINISH',
    dieuKien: [
      { ten: 'IN XONG', luat: 'SL nhận − SL in − Vải hư − Duyệt mẫu − Vải thiếu + Vải dư = 0' },
      { ten: 'KIỂM XONG', luat: 'SL in − SL kiểm − SL thiếu + SL dư − SL mẫu = 0' },
      { ten: 'SỬA XONG', luat: 'SL sửa − SL sửa đạt − SL hủy = 0' },
      { ten: 'HÀNG QUA KHO', luat: 'SL đạt ≥ SLĐH' },
    ],
    ketLuan: 'FINISH khi: IN XONG + KIỂM XONG + SỬA XONG + SL giao qua kho ≥ SLĐH',
    ngoaiLe: 'Trường hợp FINISH < SLĐH thì phải có xác nhận của Trưởng phòng Bán hàng là đã thông qua khách hàng và được CEO duyệt.',
    trachNhiem: [
      'TP. Sản xuất chịu trách nhiệm chính',
      'Trưởng QA xác nhận chất lượng',
      'TP. Bán hàng xác nhận số lượng nhận',
      'TP. Kế hoạch theo dõi điều phối',
    ],
    nguoiXacNhan: ['MTĐ: Mr. Hiếu', 'Bàn In/RB: Mss. Linda', 'Phần đúng nguyên tắc công thức: tự động'],
  },
  DONE: {
    tieuDe: 'DONE DELIVERY — Cơ chế · Luật · Người chịu trách nhiệm',
    noiDung: 'DONE DELIVERY',
    dieuKien: [
      { ten: 'Đã Finish', luat: 'Theo quy luật Finish' },
      { ten: 'Đã giao xong', luat: 'SL xuất kho = SL Finish, có phiếu giao hàng' },
      { ten: 'Có xác nhận nhận hàng đầy đủ của khách hàng', luat: 'Các phiếu giao hàng có đầy đủ chữ ký xác nhận của khách hàng' },
    ],
    ketLuan: 'DONE DELIVERY khi: ĐÃ FINISH + ĐÃ GIAO HÀNG + KHÁCH HÀNG ĐÃ KÝ NHẬN HÀNG ĐẦY ĐỦ',
    ngoaiLe: 'Trường hợp số lượng DONE DELIVERY < SLĐH thì phải có xác nhận của Trưởng phòng Bán hàng là đã thông qua khách hàng và được CEO duyệt.',
    trachNhiem: [
      'Trưởng phòng BH chịu trách nhiệm chính',
      'Trưởng QA xác nhận chất lượng',
      'TP. Sản xuất xác nhận Finish',
      'TP. Kế hoạch theo dõi điều phối',
    ],
    nguoiXacNhan: ['Nhân viên bán hàng', 'Phần đúng nguyên tắc công thức: tự động'],
  },
};

const o = 'border border-line px-3 py-2 align-middle';

function BangCoChe({ c, ten }) {
  const n = c.dieuKien.length;
  const dsGach = (ds) => (
    <ul className="space-y-1.5">
      {ds.map((x) => <li key={x} className="flex gap-1.5"><span className="text-ink-soft">•</span><span>{x}</span></li>)}
    </ul>
  );
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[760px] border-collapse text-sm text-ink">
        <thead>
          <tr className="bg-surface-muted text-xs font-bold uppercase tracking-wide text-ink">
            <th className={`${o} w-28 text-center`}>Nội dung</th>
            <th className={`${o} text-left`} colSpan={2}>Gồm {n} điều kiện / cơ chế</th>
            <th className={`${o} text-left`}>Quy luật</th>
            <th className={`${o} w-56 text-left`}>Trách nhiệm</th>
            <th className={`${o} w-52 text-left`}>Người xác nhận {ten} trên MES</th>
          </tr>
        </thead>
        <tbody>
          {c.dieuKien.map((d, i) => (
            <tr key={d.ten}>
              {i === 0 && <td rowSpan={n} className={`${o} text-center font-bold`}>{c.noiDung}</td>}
              <td className={`${o} w-10 text-center font-semibold tabular-nums text-ink-soft`}>{i + 1}</td>
              <td className={`${o} font-semibold`}>{d.ten}</td>
              <td className={`${o} tabular-nums`}>{d.luat}</td>
              {i === 0 && <td rowSpan={n + 1} className={`${o} align-top`}>{dsGach(c.trachNhiem)}</td>}
              {i === 0 && <td rowSpan={n + 1} className={`${o} align-top font-medium`}>{dsGach(c.nguoiXacNhan)}</td>}
            </tr>
          ))}
          <tr>
            <td colSpan={4} className={`${o} bg-amber-50 dark:bg-amber-950/30`}>
              <div className="font-bold">{c.ketLuan}</div>
              <div className="mt-1 text-amber-900 dark:text-amber-200">{c.ngoaiLe}</div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

// `loai` = 'FINISH' | 'DONE'.
export default function NutCoChe({ loai }) {
  const [mo, setMo] = useState(false);
  const c = CO_CHE[loai];
  if (!c) return null;
  const ten = loai === 'DONE' ? 'DONE' : 'FINISH';
  return (
    <>
      <button type="button" onClick={() => setMo(true)} aria-label={`Cơ chế ${c.noiDung}`}
        title={`Cơ chế · luật · người chịu trách nhiệm ${c.noiDung}`}
        className="inline-flex shrink-0 items-center justify-center rounded-full p-1 text-ink-soft transition hover:bg-surface-muted hover:text-primary">
        <Icon name="help-circle" size={20} />
      </button>
      <Modal open={mo} onClose={() => setMo(false)} size="xl" title={c.tieuDe}>
        <BangCoChe c={c} ten={ten} />
      </Modal>
    </>
  );
}
