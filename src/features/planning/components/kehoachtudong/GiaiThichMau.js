import { useState } from 'react';
import Modal from '../../../../components/common/Modal';
import Icon from '../../../../components/common/Icon';

// Bảng màu lịch Kế hoạch tự động + nút ? giải thích từng màu. NGUỒN DUY NHẤT của màu và nghĩa: đổi cách tính trạng thái ở
//   `utils/xepLich.js` (`tinhBan` / `chiaDoan` / `trangThaiHan`) thì sửa chữ ở đây theo.
export const MAU = {
  READY: 'bg-primary text-white',
  CHO_READY: 'bg-fuchsia-700 text-white',
  TAM: 'bg-fuchsia-300 text-fuchsia-950',
  DANG_CHAY: 'bg-green-700 text-white',
  CHUYEN_CA: 'bg-orange-700 text-white',
  CHO: 'bg-slate-600 text-white',
  CHUA_LUU: 'bg-yellow-300 text-slate-900',
  DA_IN: 'bg-slate-300 text-slate-800',
};
export const VIEN = 'border border-black/30'; // tách 2 thanh cùng màu đứng sát nhau
export const SOC = (mau) => `repeating-linear-gradient(135deg, ${mau} 0 5px, transparent 5px 10px)`;

const NHOM = [
  ['Hệ thống đề xuất, chưa xác nhận', [
    ['Đã Ready', MAU.READY, 'Đợt vải đã chuẩn bị xong, QC đã xác nhận. Máy và giờ là do hệ thống xếp thử.', 'Kiểm tra máy, giờ, số lượng rồi bấm Xác nhận: thành lệnh sản xuất.'],
    ['Chờ Ready', MAU.CHO_READY, 'Kỹ thuật hoặc QC chưa xác nhận xong khuôn, film, mực.', 'Đốc thúc READY. Muốn giữ chỗ trước thì bấm Xác nhận: thành kế hoạch tạm.'],
  ]],
  ['Kế hoạch đã xác nhận', [
    ['Kế hoạch tạm', MAU.TAM, 'Đã giữ máy và giờ nhưng chưa thành lệnh sản xuất. Phần số lượng còn lại của đợt cũng hiện màu này để giữ chỗ.', 'Khi đợt đã Ready, vào màn Kế hoạch tạm xác nhận Release 1.'],
    ['Đã lên kế hoạch', MAU.CHO, 'Đã có lệnh sản xuất, chưa in tem nào.', 'Chờ tới giờ chạy. Vẫn kéo đổi giờ, đổi máy được.'],
    ['Đang chạy', MAU.DANG_CHAY, 'Đã bắt đầu in. Số trên thanh là số lượng còn phải in trong ca này.', 'Không dời được. In xong thì bấm Chạy hoàn tất.'],
    ['Chuyển ca', MAU.CHUYEN_CA, 'Phần chưa in kịp, dự kiến sang ca sau. Tính theo số lượng trên tem đã in. Ví dụ: lệnh 1.000, in được 600 thì 400 chuyển ca.', 'Báo ca sau in tiếp. Các kế hoạch phía sau tự lùi giờ trên lịch.'],
    ['Đã in', MAU.DA_IN, 'Lệnh đã in xong hoặc đã Chạy hoàn tất, và phần đã in ở ca trước của lệnh đang chạy.', 'Không cần làm gì.'],
    ['Chưa lưu', MAU.CHUA_LUU, 'Kế hoạch vừa được dời hoặc sửa trên lịch, mới là bản nháp trên máy của bạn.', 'Bấm Lưu để ghi vào MES và báo ERP, hoặc bỏ thay đổi. Chưa lưu thì máy đó chưa Xác nhận được phần khác.'],
  ]],
  ['Dấu hiệu khác', [
    ['Dọn máy', null, 'Thời gian dọn máy, chuẩn bị giữa hai phần in. Hai phần in nối tiếp được thì không có.', 'Đổi số phút ở nút Cài đặt.'],
    ['Trễ hạn giao', 'bg-danger', 'Vạch đỏ ở mép trái: in xong sau ngày giao.', 'Kéo lên sớm hơn hoặc đổi máy.'],
    ['Xong đúng ngày giao', 'bg-warning', 'Vạch vàng ở mép trái: in xong ngay trong ngày giao, rất sát.', 'Ưu tiên chạy trước nếu được.'],
  ]],
];

function OMau({ ten, mau }) {
  if (!mau) return <span className="inline-flex items-center gap-2 font-semibold"><span className="h-6 w-10 shrink-0 rounded" style={{ backgroundImage: SOC('rgb(245 158 11 / 0.45)') }} />{ten}</span>;
  if (!mau.includes('text-')) return <span className="inline-flex items-center gap-2 font-semibold"><span className={`h-6 w-2 shrink-0 ${mau}`} />{ten}</span>;
  return <span className={`inline-block whitespace-nowrap rounded-lg px-2.5 py-1 font-bold ${VIEN} ${mau}`}>{ten}</span>;
}

// `children` = nội dung nút (bỏ trống ⇒ chỉ dấu ?).
export default function GiaiThichMau({ className = '', children }) {
  const [mo, setMo] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setMo(true)} className={className} title="Giải thích màu trên lịch" aria-label="Giải thích màu trên lịch">
        <Icon name="help-circle" size={17} className="shrink-0" />{children}
      </button>
      <Modal open={mo} onClose={() => setMo(false)} title="Màu trên lịch nghĩa là gì" size="xl">
        <div className="space-y-5 text-sm text-ink">
          {NHOM.map(([tieuDe, ds]) => (
            <section key={tieuDe}>
              <h3 className="mb-1 font-bold">{tieuDe}</h3>
              <div className="divide-y divide-line border-y border-line">
                {ds.map(([ten, mau, nghia, lam]) => (
                  <div key={ten} className="grid gap-x-4 gap-y-1 py-2.5 sm:grid-cols-[170px_1fr_1fr]">
                    <div><OMau ten={ten} mau={mau} /></div>
                    <p>{nghia}</p>
                    <p className="text-ink-soft"><b className="font-semibold text-ink">Cần làm: </b>{lam}</p>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      </Modal>
    </>
  );
}
