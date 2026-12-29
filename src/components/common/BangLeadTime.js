import { Fragment, useState } from 'react';
import Modal from './Modal';
import Icon from './Icon';

// ─────────────────────────────────────────────────────────────────────────────
// NÚT ? — "BẢNG TỔNG HỢP ĐỀ XUẤT LEAD TIME THEO TỪNG MỐC ĐƠN HÀNG V.1" (21/12/2026, người dùng yêu cầu: bảng y như file).
//   Nguồn: Google Sheet 1Q0VRsGFfe0guBiNVBf1wmKL2SxpjdXp3ASpbgV10lpY (tab gid 341968550) — CHÉP NGUYÊN VĂN, kể cả lỗi chính tả.
//   File đổi ⇒ chép lại mảng `NHOM` bên dưới (chỉ hiển thị; luật SLA thật ở BE `utils/slaTheoGio.js`).
//   Đặt ở: dải "Theo dõi" của mọi màn dòng chảy (`SiSoTram`) + Dashboard.
// ─────────────────────────────────────────────────────────────────────────────
// 3 dòng Kỹ thuật (29/12/2026, người dùng chốt): MES tính TỔNG giờ từ lúc lên READY theo film / khuôn cũ-mới × phương án in (BE `slaTheoGio` (8d)).
const KT_TONG = 'MES tính TỔNG giờ từ lúc lên READY (Bàn/RB · Máy):\n- Film cũ + khuôn cũ: 12h · 16h\n- Film cũ + khuôn mới: 16h · 22h\n- Film mới: 36h · 40h\nNgưng đếm từ 16:00 thứ 7 tới 07:30 thứ 2';
const NHOM = [
  { stt: 1, ma: 'PIPELINE', dong: [['', 'Pipeline', '—', 'Chưa cập nhật', '', '']] },
  { stt: 2, ma: 'OPEN', dong: [
    ['DC-18', 'Nhận PO gốc khách hàng nhập ERP', '0 ngày, 4 giờ, 0 phút', '24 giờ.', 'Từ lúc nhận mail gửi PO của khách hàng (tính thời gian hành chánh)', ''],
    ['', 'Cập nhật đơn hàng 10 bước trên ERP', '', '12 giờ', 'Từ lúc khách hàng gửi đầy đủ thông tin, đơn hàng 10 bước (tính thời gian hành chánh)', ''],
    ['DC-19', 'Tính lợi nhuận PO và mở đơn', '', '48 giờ', 'Lúc hoàn thành đơn hàng 10 bước (tính thời gian hành chánh)', ''],
    ['DC-20', 'Chuẩn bị File hồ sơ PO', '', '12 giờ', 'Tính từ lúc hoàn thành đơn hàng 10 bước và cập nhật ERP (tính giờ hành chánh)', ''],
  ] },
  { stt: 3, ma: 'READY', dong: [
    ['DC-21', 'HSKT', '', '24 giờ', '', ''],
    ['DC-22', 'Nhận vải', '', '2 giờ', 'Nhận + Nhập thông tin vải vào ERP: 2 giờ\n+ Xịt bụi = 5 giờ', ''],
    ['DC-23', 'IQC Vải', '', '4 giờ', 'Kể từ lúc vải được chuẩn bị và cập nhật vào ERP', ''],
    ['DC-24', 'Chuẩn bị File hồ sơ vải về', '', '2 giờ', 'Tính từ thời gian vải về (tính từ thời gian vải về)', ''],
    ['DC-27', 'HSKT, Phương án in', '', '4 giờ', 'Kể từ lúc thông tin phần in vào màn hình chuản bị HSKT, Phương án in', ''],
    ['DC-28', 'Kỹ thuật - Film', '0 ngày, 21 giờ, 0 phút', 'Film cũ: 4h\nFilm mới: 24h', 'Film mới xuất ngoài trong 24h không tính trễ', KT_TONG],
    ['DC-29', 'Kỹ thuật - Khuôn', '', 'Cũ: 4h\nMới: 8h', 'Tính cho 1 mã', KT_TONG],
    ['DC-30', 'Kỹ thuật - Mực', '', 'Bàn/RB: 4 giờ\nMáy: 8 giờ', '', KT_TONG],
    ['DC-31', 'Ready KT - QA', '', '1 giờ', 'Kể từ lúc thông tin phần in chuyển qua màn hình chuẩn bị Ready QA', ''],
  ] },
  { stt: 4, ma: 'RELEASE_1', dong: [
    ['DC-33', 'Release 1', '0 ngày, 4 giờ, 0 phút', '4 giờ: Trong giờ HC\n4 giờ + 1 đêm: ngoài giờ HC', 'Kể từ khi thông tin phần in có trong màn hình Rlease 0', ''],
  ] },
  { stt: 5, ma: 'TEST_RUN', dong: [
    ['DC-34', 'Test Run', '0 ngày, 4 giờ, 0 phút', '2 giờ', '2 giờ trước giờ kế hoạch sản xuất phần in đó', 'Giờ kế hoạch in được lập trong Release 1'],
  ] },
  { stt: 6, ma: 'RELEASE_2', dong: [
    ['DC-35', 'Release 2', '0 ngày, 4 giờ, 0 phút', '1 giờ', 'Kể từ lúc xác nhận Test Run đạt, thôn tin phần in thể hiện trong màn hình Releas 2', ''],
    ['DC-36', 'Xác nhận chạy in đại trà', '0 ngày, 8 giờ, 0 phút', 'Giờ bắt đầu in trên tem đầu tiên', '', 'Hạn xuất hiện cảnh báo'],
    ['', 'Cập nhật kết quả sản xuất vào Mes', '', '2 giờ', 'Từ giờ xác nhận chạy đại trà', ''],
    ['', 'Xác nhận đóng đợt sản xuất', '', '4 giờ', 'Sau giờ in đợt cuối cùng', ''],
    ['DC-37', 'Chờ khô', '0 ngày, 4 giờ, 0 phút', 'Tự động', 'Theo thời gian khô trên HSKT', 'Hạn xuất hiện cảnh báo'],
  ] },
  { stt: 7, ma: 'FINISH', dong: [
    ['DC-38', 'KCS / Kiểm', '0 ngày, 4 giờ, 0 phút', '12 giờ', 'từ giờ khô', 'Hạn xuất hiện cảnh báo'],
    ['', 'PLL', '', '8 giờ', 'Tính giờ hành chánh', ''],
    ['', 'Sửa', '0 ngày, 4 giờ, 0 phút', '8 giờ', 'Tính giờ hành chánh', 'Hạn xuất hiện cảnh báo'],
    ['DC-39', 'OQC', '0 ngày, 4 giờ, 0 phút', '4 giờ', 'Tính giờ hành chánh', 'Hạn xuất hiện cảnh báo'],
    ['DC-40', 'Hàng vào kho', '0 ngày, 4 giờ, 0 phút', '4 giờ', 'Tính giờ hành chánh', ''],
    ['DC-41', 'Chốt Finish', '0 ngày, 8 giờ, 0 phút', '8 giờ.', 'Tính giờ hành chánh', 'Mốc thời gian tính từ lúc Xác nhận FINISH đến lúc hoàn tất Xác nhận DONE DELIVERY'],
  ] },
  { stt: 8, ma: 'DONE DELIVERY', dong: [
    ['DC-42', 'Giao hàng', '', '12 giờ', 'Tính từ khi hàng nhập vào kho giao hàng (tính giờ hành chánh)', ''],
    ['DC-43', 'Đóng Done Delivery', '', 'Đóng tự động\nĐóng cần xác nhận: 8 giờ', '8 giờ kể từ lúc giao xong đợt cuối cùng',
      'Đóng tự động khi SL giao >= SLĐH\nĐóng xác nhận phải có xác nhận của khách hàng và CEO duyệt'],
  ] },
  { stt: 9, ma: 'CLOSED_FINANCE', dong: [
    ['DC-44', 'Chốt công nợ', '90 ngày, 0 giờ, 0 phút', 'Chốt sau thời gian 40 ngày kể từ ngày xác nhận Done delivery', '', ''],
    ['', 'Xuất hóa đơn', '', 'Từ ngày chốt công nợ đến ngày cuối cùng của tháng chốt công nợ', '', ''],
    ['', 'Thu tiền', '', 'Tính từ ngày cuối cùng của tháng xuất hóa đơn + thời hạn công nợ theo thỏa thuận từng khách hàng (Danh sách đính kèm)', '', ''],
    ['', 'Đóng Close Finace', '', 'Đóng tự động\nPhần cần xác nhận đóng: 4 giờ', '4 giờ kể từ lúc thu đủ tiền', 'Đóng tự động khi số tiền thu đủ theo số tiền trên hóa đơn'],
  ] },
  { stt: 10, ma: 'ORDER CLOSED', dong: [
    ['DC-45', 'Đóng đơn hàng', '', 'Tự động, sau khi đóng DONE DELIVERY và đóng CLOSE FINACE',
      'Vượt Lead time khi 1 trong 2 lead time của Done Delivery/Close Finace bị vượt', ''],
  ] },
];

const O = 'border border-line px-2 py-1.5 align-top';
const Chu = ({ v }) => <span className="whitespace-pre-line">{v}</span>;

function BangLeadTime() {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[980px] border-collapse text-sm text-ink">
        <thead>
          <tr className="bg-surface-muted text-xs font-bold text-ink">
            <th className={`${O} w-12 text-center`}>STT</th>
            <th className={`${O} w-32 text-left`}>Mã checkpoint</th>
            <th className={`${O} w-16 text-left`}>DC</th>
            <th className={`${O} w-56 text-left`}>Tên checkpoint</th>
            <th className={`${O} w-36 text-left`}>Lead time đang để mặc định</th>
            <th className={`${O} w-48 text-left`}>Thời hạn đề xuất<div className="font-normal">(áp dụng theo code phần)</div></th>
            <th className={`${O} text-left`}>Nhận xét</th>
            <th className={`${O} w-56 text-left`}>Ghi chú</th>
          </tr>
        </thead>
        <tbody>
          {NHOM.map((g) => (
            <Fragment key={g.stt}>
              {g.dong.map((d, i) => (
                <tr key={`${g.stt}-${d[1]}`} className={i === 0 ? 'border-t-2 border-line' : ''}>
                  {i === 0 && <td rowSpan={g.dong.length} className={`${O} text-center font-semibold tabular-nums`}>{g.stt}</td>}
                  {i === 0 && <td rowSpan={g.dong.length} className={`${O} font-bold text-primary`}>{g.ma}</td>}
                  <td className={`${O} whitespace-nowrap tabular-nums text-ink-soft`}>{d[0]}</td>
                  <td className={`${O} font-medium`}>{d[1]}</td>
                  <td className={`${O} text-ink-soft`}><Chu v={d[2]} /></td>
                  <td className={`${O} font-semibold`}><Chu v={d[3]} /></td>
                  <td className={O}><Chu v={d[4]} /></td>
                  <td className={`${O} text-ink-soft`}><Chu v={d[5]} /></td>
                </tr>
              ))}
            </Fragment>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-ink-soft">
        Giờ hành chánh trên MES: 07:30–16:30, nghỉ trưa 11:20–12:30, Chủ nhật và ngày lễ không tính
        (sửa ở Hệ thống › Checkpoint &amp; Checklist).
      </p>
    </div>
  );
}

// `nho` = nút cỡ nhỏ cho dải "Theo dõi" (cao ~28px).
export default function NutLeadTime({ nho = false }) {
  const [mo, setMo] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setMo(true)} aria-label="Bảng lead time theo từng mốc"
        title="Bảng tổng hợp lead time theo từng mốc đơn hàng (V.1)"
        className="inline-flex shrink-0 items-center justify-center rounded-full p-0.5 text-ink-soft transition hover:bg-surface-muted hover:text-primary">
        <Icon name="help-circle" size={nho ? 15 : 20} />
      </button>
      <Modal open={mo} onClose={() => setMo(false)} size="full" title="Bảng tổng hợp đề xuất lead time theo từng mốc đơn hàng V.1">
        <BangLeadTime />
      </Modal>
    </>
  );
}
