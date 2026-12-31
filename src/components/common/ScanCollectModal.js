import { useEffect, useRef, useState, useCallback } from 'react';
import Modal from './Modal';
import Button from './Button';
import Icon from './Icon';
import { startCameraDecode, cameraErrorMessage, playVideo } from './cameraDecoder';
import { tachDsMa } from '../../utils/maPhanIn';

// So khớp mã: bỏ khoảng trắng + viết thường (khớp cả code phần có chữ lẫn barcode dãy số).
const normStr = (s) => String(s ?? '').trim().toLowerCase().replace(/\s+/g, '');
// Chuẩn hóa LỎNG: chỉ giữ chữ + số (bỏ - _ . / # …) — dùng ở lượt khớp cuối, vì QR trên phiếu giấy
// hay ghi code phần khác dấu phân cách với DB (vd "CP-000-006" ↔ "CP000006").
const looseStr = (s) => normStr(s).replace(/[^a-z0-9]/g, '');
const KIND_LABEL = { qr: 'QR', barcode: 'mã vạch' };
// Thiết bị cảm ứng (điện thoại/pad) → mặc định quét QR; máy tính → mặc định tích barcode.
const IS_TOUCH = typeof window !== 'undefined' && window.matchMedia
  ? window.matchMedia('(pointer: coarse)').matches : false;

// ⚠⚠ NGƯỠNG NHẬN DIỆN MÁY QUÉT (ms / ký tự). Đầu đọc keyboard-wedge "gõ" ~5–20ms/ký tự; người gõ
// nhanh nhất (~120 wpm) cũng còn ~100ms/ký tự ⇒ 60ms nằm giữa, an toàn cả 2 chiều. Dùng để TỰ CHỐT
// mã khi đầu đọc KHÔNG gửi Enter, mà không cướp mất phím của người đang gõ tay trong cùng ô.
const NGUONG_MAY_QUET = 60;
// Im lặng bao lâu thì coi là hết một mã (khớp 120ms của bộ bắt phím toàn cục bên dưới).
const CHOT_SAU_MS = 120;

// Bộ vạch cố định cho hình ảnh động "đang quét" (barcode + thanh dọc chạy qua lại).
const BARS = [3, 1, 2, 4, 1, 3, 1, 1, 2, 5, 1, 2, 3, 1, 4, 1, 2, 1, 3, 2, 1, 5, 1, 3, 1, 2, 4, 1, 2, 1, 3, 1, 2, 5, 1, 3, 1, 2, 1, 4];

function ScanViz({ gon = false }) {
  return (
    <div className={`relative flex items-center justify-center overflow-hidden rounded-card border border-line bg-white px-4 dark:bg-slate-900 ${
      gon ? 'h-9 w-48 shrink-0' : 'mx-auto h-28 w-full max-w-xs'}`}>
      <style>{'@keyframes sc_scan{0%{left:4%}50%{left:92%}100%{left:4%}}'}</style>
      <div className={`flex items-stretch ${gon ? 'h-5 gap-px' : 'h-16 gap-[2px]'}`}>
        {BARS.map((w, i) => (
          <span key={i} style={{ width: `${w}px` }} className="block bg-ink dark:bg-slate-200" />
        ))}
      </div>
      <span className={`pointer-events-none absolute w-[3px] ${gon ? 'inset-y-1' : 'top-2 bottom-2'} rounded bg-danger shadow-[0_0_8px_2px_rgba(239,68,68,0.6)]`}
        style={{ animation: 'sc_scan 1.6s ease-in-out infinite' }} />
    </div>
  );
}

/**
 * Quét/tích NHIỀU mã. Mặc định dùng CAMERA đa định dạng (đọc CẢ QR code phần lẫn mã vạch 1D).
 * Riêng READY (`usbBarcode`) trên máy tính giữ đầu đọc mã vạch USB (keyboard-wedge gõ dãy số + Enter).
 *
 * 2 chế độ:
 *  - COLLECT (mặc định): dồn vào danh sách "Đã chọn" rồi bấm Xác nhận cùng lúc. `rowAction` = nút phụ mỗi dòng (vd Trả về).
 *  - IMMEDIATE (`immediate`): mỗi lần quét XÁC NHẬN NGAY (`onScanAction`), ghi vào "Lịch sử phiên này" + nút Hủy (`onUndo`).
 *
 * Props chung: open, onClose, title, help, rows, getId, getCodes, getBarcodes, getPhanInBarcodes,
 *   khongGomSet (TẮT HẲN mở rộng gom set — bật ở READY: quét mã nào xác nhận đúng phần in đó), matchMultiple,
 *   primaryLabel, secondaryLabel, renderHeader (node trên cùng, vd checkbox chọn mục ở READY), disabledScan,
 *   usbBarcode (chỉ READY — bật đầu đọc mã vạch USB trên máy tính),
 *   canSelect (dòng khớp nhưng chưa đủ điều kiện → nêu lý do), onNotFound (quét trượt hẳn → tra thêm để nêu lý do).
 *   size ('md' mặc định — READY Kỹ thuật + QC READY dùng 'full' gần trọn màn hình, 26/11/2026; danh sách phiên cao hơn theo).
 * COLLECT: isSelected, onToggle, onConfirm, confirmLabel, rowAction={label,icon,onClick(row)}.
 * IMMEDIATE: onScanAction(row)->Promise, onUndo(row)->Promise, actionLabel(row),
 *   sessionColumns (khai cột → phiên quét hiện dạng BẢNG thay cho danh sách 2 dòng chữ).
 */
export default function ScanCollectModal({
  open, onClose, title = 'Quét / tích mã', help,
  rows = [], getId = (r) => r.id,
  getCodes = (r) => [r.ma_phan], getBarcodes,
  // Mã vạch của CHÍNH PHẦN IN (ERP `BarcodePTHDH` → `phan_in.barcode`) — TƯƠNG ĐƯƠNG code phần. Quét mã
  // vạch thì THỬ MÃ NÀY TRƯỚC, không có mới sang mã HSKT (mã HSKT ở mức HỒ SƠ nên có thể trỏ tới nhiều
  // phần in). Mặc định đọc `r.barcode_phan_in` — hàng nào không có thì bỏ qua.
  // ⚠⚠ MỘT PHẦN IN CÓ THỂ CÓ NHIỀU MÃ (chuỗi ngăn bằng dấu phẩy — ERP gửi danh sách, và MES gộp dồn mã
  //   của các lần sync trước) ⇒ **PHẢI `tachDsMa`**, trả nguyên chuỗi thì quét từng mã sẽ không bao giờ
  //   khớp (đúng lỗi người dùng báo 20/08/2026). Luật gương ở `backend/src/utils/maPhanIn.js`.
  getPhanInBarcodes = (r) => (r ? tachDsMa(r.barcode_phan_in) : []),
  // ⚠⚠ TẮT HẲN GOM SET cho cả màn (chốt 2026-08-07 — mở rộng từ `barcodePhanInRieng` vốn chỉ chặn ở cột
  // mã vạch phần in). Bật ở màn READY: READY quét là **XÁC NHẬN NGAY**, mà 3 mục Khuôn/Film/Mực xác nhận
  // ĐỘC LẬP theo TỪNG phần in ⇒ kéo theo cả set = xác nhận hộ những phần in người ta chưa hề quét.
  // Chặn ĐỦ 2 đường "các phần cùng set đi theo":
  //   (1) `withGomSet` — quét code phần / TDTHĐH / barcode đợt vải rồi bung ra cả nhóm cùng `hskt_inset`;
  //   (2) `forceMulti` của mã HSKT — mã ở mức HỒ SƠ, mà "danh sách phần in của HSKT CHÍNH LÀ nhóm gom set"
  //       ⇒ ở READY nó KHÔNG chỉ đích danh phần in nào; thay vì đoán bừa 1 dòng thì báo rõ cho người quét.
  // ⚠ CÁC MÀN KHÁC KHÔNG BẬT (QC READY · Release 1/2 · Test Run · Kế hoạch tạm · Tạo đợt SX): release gom
  // set là all-or-nothing, chọn lẻ 1 thành viên sẽ PHÁ set.
  khongGomSet = false,
  // Barcode HSKT: quét trúng → chọn TẤT CẢ phần in/đợt cùng HSKT (dù matchMultiple=false). Mặc định đọc r.barcode_hskt.
  getHsktBarcodes = (r) => (r && r.barcode_hskt ? [r.barcode_hskt] : []),
  // NHÓM GOM SET (ERP): `hskt_inset` ≠ 0 ⇒ phần in CÙNG HSKT là một nhóm gom set. Quét TRÚNG bất kỳ
  // mã nào của nhóm (code phần / barcode đợt / barcode HSKT) ⇒ chọn–xác nhận CẢ NHÓM.
  getGomSetKey = (r) => (r && r.barcode_hskt && r.hskt_inset != null && Number(r.hskt_inset) !== 0
    ? `HSKT#${r.barcode_hskt}` : null),
  matchMultiple = false,
  // Dòng có được CHỌN không: trả `true`, hoặc CHUỖI LÝ DO để báo cho người quét.
  // ⚠ Vì sao cần: các màn có điều kiện chọn (QC READY đòi đủ mục KT · Test Run đòi chưa QA & không chờ
  // kỹ thuật · Kế hoạch tạm đòi đã Ready) trước đây truyền TẬP CON đã lọc vào `rows` ⇒ quét phần in
  // ĐANG HIỆN trên bảng nhưng chưa đủ điều kiện thì báo "Không thấy" — người dùng tưởng máy quét hỏng.
  // Nay truyền ĐỦ rows + `canSelect` để nói rõ TẠI SAO không chọn được.
  canSelect,
  // Quét trượt HẲN (không dòng nào khớp) → tra tiếp toàn hệ thống để NÓI RÕ vì sao.
  // ⚠ Vì sao cần: danh sách chỉ chứa đối tượng CÒN ở trạm này; xác nhận xong là nó biến mất, nên người
  // đến sau quét chỉ thấy "Không thấy" và tưởng máy quét hỏng (ca thật 06/08/2026 ở QC READY:
  // SLGLOVIS-2604-008-A010-F03-C01 đã QC lúc 14:22, người quét lúc 14:48 đi tìm nguyên nhân ở gom set).
  // Trả chuỗi mô tả để hiện thêm 1 dòng, hoặc null/undefined nếu không có gì để nói.
  onNotFound,
  isSelected, onToggle,
  primaryLabel = (r) => r.ma_phan, secondaryLabel,
  onConfirm, confirmLabel = 'Xác nhận',
  rowAction,
  renderHeader, disabledScan = false,
  immediate = false, onScanAction, onUndo, actionLabel,
  usbBarcode = false,
  // Bề rộng modal. Mặc định 'md' = hành vi cũ của MỌI màn; chỉ READY truyền 'xl' vì nó hiện phiên quét
  // dạng BẢNG nhiều cột. ⚠ Đừng đổi mặc định — component này dùng chung 9 màn.
  size = 'md',
  // IMMEDIATE: khai cột để hiện phiên quét dạng BẢNG thay cho danh sách 2 dòng chữ.
  // Mảng `{ key, header, className, render(row) }`; KHÔNG truyền ⇒ giữ nguyên danh sách như cũ.
  sessionColumns,
  // Neo modal cách mép trên bao nhiêu px (null = canh giữa như cũ). Chỉ READY dùng — modal đó cao
  // và dài dần ra theo số mã đã quét, canh giữa thì mỗi lần quét cả hộp lại nhích lên.
  canhTren = null,
  // ⚠ 2 prop dưới MẶC ĐỊNH TẮT ⇒ 9 màn đang dùng KHÔNG đổi hành vi. Chỉ bật ở màn *Tích tem giao hàng*
  //   (người dùng chốt: quét được thì có hiệu ứng, quét trượt thì chữ đỏ ~5 giây rồi TỰ MẤT).
  // `logTuTatMs`: mỗi dòng feedback tự biến mất sau N ms. Vì sao không bật cho mọi màn: ở READY dòng
  //   log là bằng chứng "đã xác nhận mã nào" trong cả phiên quét, tự xóa đi là mất dấu.
  logTuTatMs = 0,
  // `nhayKhiQuet`: nháy viền vùng quét XANH khi trúng / ĐỎ khi trượt — người đứng quét liên tục nhìn
  //   máy chứ không đọc chữ, cần tín hiệu thấy được từ xa.
  nhayKhiQuet = false,
  // ⚠ Ép CHẾ ĐỘ MẶC ĐỊNH khi mở modal ('qr' | 'barcode'). Không truyền ⇒ suy theo thiết bị như cũ
  //   (điện thoại → QR · máy tính có `usbBarcode` → mã vạch). Người dùng vẫn bấm đổi được.
  cheDoMacDinh = null,
  // ⚠ TỰ ĐẶT CON TRỎ vào ô nhập/đầu đọc khi mở modal, và ĐẶT LẠI sau mỗi lần quét — chỉ có nghĩa ở
  //   chế độ đầu đọc USB (máy tính). Kèm theo: mã gõ ở TỐC ĐỘ MÁY QUÉT thì TỰ CHỐT sau 120ms im
  //   lặng, khỏi cần đầu đọc gửi Enter (xem `NGUONG_MAY_QUET`).
  tuFocusONhap = false,
  // ⚠ Xếp danh sách "Đã chọn" theo THỨ TỰ QUÉT, mới nhất LÊN ĐẦU + đánh dấu dòng vừa quét.
  //   Mặc định TẮT ⇒ 9 màn kia giữ nguyên thứ tự theo bảng. Bật ở 2 modal tích tem: người quét cần
  //   THẤY tem vừa quét "lên"; xếp theo bảng thì nó chìm giữa danh sách dài, tưởng quét trượt.
  thuTuQuet = false,
  // ⚠ IMMEDIATE + `sessionColumns` (bảng phiên quét) — 4 prop dưới MẶC ĐỊNH TẮT (26/11/2026, READY Kỹ thuật: "modal tích mã cho
  //   thêm bấm chuột phải + ô checkbox từng dòng để bấm nút xác nhận Chờ ký tên, nút nằm kế bên Đã xác nhận phiên này"):
  //   · `sessionChon`: thêm cột ô tích (+ ô tích tất cả) ở bảng phiên quét.
  //   · `sessionNut({ chon, boChon })`: vẽ node cạnh tiêu đề "Đã xác nhận phiên này" — `chon` = các mục phiên đang tích
  //     ([{ id, row, label }]); `boChon()` bỏ tích hết.
  //   · `onSessionContextMenu(entries, event)`: chuột phải 1 dòng — dòng nằm trong các dòng đang tích (≥2) ⇒ `entries` = mọi
  //     dòng đang tích, không thì chỉ dòng đó. Hàm tự `preventDefault()` nếu thay menu trình duyệt.
  //   · `sessionPhu`: node vẽ BÊN TRONG modal (vd menu chuột phải — vẽ ngoài panel thì bấm vào là Headless UI đóng modal).
  sessionChon = false, sessionNut, onSessionContextMenu, sessionPhu,
  // Bấm ra ngoài / Esc KHÔNG đóng modal (chỉ nút X, nút Đóng) — bật ở 2 modal tích tem giao để lỡ tay không mất tem đã quét.
  chiDongBangNut = false,
  // NGĂN THỨ HAI của modal: `{ nhanQuet, nhan, node }` ⇒ đầu modal có 2 nút chuyển (phần quét / `node`). Đang ở ngăn phụ thì
  //   KHÔNG quét (tắt camera + bộ bắt phím) và ẩn nút Xác nhận; tem đã quét vẫn giữ. Không truyền ⇒ modal như cũ.
  nganPhu = null,
  // GỌN (31/12/2026, READY Kỹ thuật — nhường chỗ cho bảng phiên quét): từ `md` mục xác nhận + chọn loại mã + hình đang quét
  //   chung 1 hàng, ô nhập thấp, bảng phiên chữ 11px và cao hơn. Mặc định TẮT ⇒ các màn khác giữ nguyên; điện thoại như cũ.
  gon = false,
}) {
  // ⚠⚠ 2 CHẾ ĐỘ TÁCH RIÊNG (chốt 2026-07-30) — 'qr' | 'barcode'. Trước đây camera quét CHUNG QR + 1D
  // trong cùng một vòng nên **QR rất khó "qua"** (thực tế iPhone quét mãi không ra QR, còn reader 1D
  // đọc bừa ra rác từ đường kẻ bảng của phiếu). Mỗi chế độ chỉ 1 nhóm reader ⇒ nhanh & chắc hơn nhiều.
  //   · 'qr'      → CAMERA chỉ đọc QR (code phần / mã tem)
  //   · 'barcode' → đầu đọc USB (READY trên máy tính) HOẶC camera chỉ đọc mã vạch 1D (HSKT / đợt vải)
  const [modeSel, setModeSel] = useState(null); // null = theo mặc định của thiết bị/màn hình
  // Mặc định: `cheDoMacDinh` (nếu màn ép) → không thì điện thoại/pad → QR, máy tính có đầu đọc → mã vạch.
  const autoMode = cheDoMacDinh || (!IS_TOUCH && usbBarcode ? 'barcode' : 'qr');
  const mode = modeSel || autoMode;
  // Đầu đọc mã vạch USB (keyboard-wedge) chỉ dùng trên MÁY TÍNH ở màn có `usbBarcode`; còn lại
  // 'barcode' = camera 1D (điện thoại/pad luôn rơi vào nhánh camera vì IS_TOUCH).
  // ⚠ KHÔNG đòi `hasBarcode` nữa (bỏ 09/09/2026): `usbBarcode` đã là lời khai TƯỜNG MINH của màn
  //   "máy tính ở đây dùng đầu đọc". Màn *Tích tem giao hàng* khớp bằng chính MÃ TEM (`getCodes`) nên
  //   không có `getBarcodes` — đòi thêm điều kiện đó thì nó không bao giờ vào được chế độ đầu đọc.
  //   ⚠ READY vốn truyền CẢ HAI prop nên bỏ điều kiện này KHÔNG đổi hành vi màn đó.
  const usbMode = mode === 'barcode' && usbBarcode && !IS_TOUCH;
  const [moNganPhu, setMoNganPhu] = useState(false);
  const oNganPhu = !!nganPhu && moNganPhu;
  const camMode = !usbMode; // luôn có camera, trừ khi đang dùng đầu đọc USB
  const [log, setLog] = useState([]);       // feedback tạm (không tìm thấy / lỗi)
  const [session, setSession] = useState([]); // immediate: đã xác nhận phiên này (có nút Hủy)
  const [chonPhien, setChonPhien] = useState(() => new Set()); // id mục phiên đang tích (`sessionChon`)
  const [manual, setManual] = useState('');  // ô nhập tay / đầu đọc USB (mọi màn)
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  const [slow, setSlow] = useState(false); // quá lâu chưa có hình → gợi ý người dùng

  // ⚠ CALLBACK REF (không dùng useRef): Modal chạy trên Headless UI Portal — lần render ĐẦU sau khi mở,
  // portal chưa có DOM target nên children CHƯA mount ⇒ ref còn null lúc effect chạy ⇒ trước đây ZXing
  // tự tạo <video> ẩn và khung hình đen vĩnh viễn. Dùng state để effect chạy LẠI khi thẻ video vào DOM.
  const [videoEl, setVideoEl] = useState(null);
  const stopRef = useRef(null); // hàm dừng camera ZXing
  const recentRef = useRef(new Map()); // code → ts (chống lặp)
  const notFoundRef = useRef(new Map()); // code → lý do đã tra (tránh gọi API lặp khi camera quét liên tục)
  // `khongGomSet`: mã vừa quét trỏ tới NHIỀU phần in (mã HSKT của nhóm gom set) → số dòng nó khớp,
  // để processScan báo rõ thay vì hiện "Không thấy" (mã CÓ trong danh sách, chỉ là không đích danh).
  const moHoRef = useRef(0);
  const bufRef = useRef({ s: '', t: 0, timer: null }); // buffer bắt phím đầu đọc mã vạch
  const idRef = useRef(0);
  // Giữ props mới nhất cho vòng lặp camera (effect chỉ chạy lại theo open/mode).
  const stateRef = useRef({});
  stateRef.current = { rows, getCodes, getBarcodes, getPhanInBarcodes, khongGomSet, getHsktBarcodes, getGomSetKey, matchMultiple, canSelect, onNotFound, isSelected, onToggle, immediate, onScanAction, actionLabel, primaryLabel, disabledScan, getId };
  // Thứ tự quét: id dòng → số đếm tăng dần (càng lớn càng mới). Chỉ dùng khi `thuTuQuet`.
  // ⚠ Là REF nên đổi giá trị KHÔNG tự vẽ lại — an toàn vì mỗi lần quét đều kéo theo `setLog`/`onToggle`
  //   nên component vẽ lại ngay sau đó, lúc đó đọc ref là ra số mới nhất.
  const thuTuRef = useRef(new Map());
  const demQuetRef = useRef(0);

  useEffect(() => {
    if (open) {
      setLog([]); setSession([]); setManual(''); setChonPhien(new Set()); setMoNganPhu(false);
      recentRef.current = new Map();
      notFoundRef.current = new Map(); // mở lại modal = tra lại (danh sách đã tải mới)
      thuTuRef.current = new Map(); demQuetRef.current = 0; // phiên quét mới → xếp lại từ đầu
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Nháy vùng quét (opt-in) — 'ok' | 'loi' | ''. Tự tắt sau 700ms.
  const [nhay, setNhay] = useState('');
  const nhayTimer = useRef(null);
  const logTimers = useRef([]);
  useEffect(() => () => { // dọn mọi hẹn giờ khi gỡ component (đóng modal giữa chừng)
    if (nhayTimer.current) clearTimeout(nhayTimer.current);
    logTimers.current.forEach(clearTimeout);
    logTimers.current = [];
  }, []);

  const pushLog = useCallback((text, okFlag) => {
    idRef.current += 1;
    const id = idRef.current;
    setLog((l) => [{ id, text, ok: okFlag }, ...l].slice(0, 6));
    // ⚠ Hẹn giờ phải GOM LẠI để dọn khi đóng modal — bỏ mặc thì setState chạy trên component đã gỡ.
    if (logTuTatMs > 0) {
      const t = setTimeout(() => setLog((l) => l.filter((x) => x.id !== id)), logTuTatMs);
      logTimers.current.push(t);
    }
    if (nhayKhiQuet) {
      setNhay(okFlag ? 'ok' : 'loi');
      if (nhayTimer.current) clearTimeout(nhayTimer.current);
      nhayTimer.current = setTimeout(() => setNhay(''), 700);
    }
  }, [logTuTatMs, nhayKhiQuet]);

  // Mở rộng kết quả quét sang CẢ NHÓM GOM SET: quét 1 code phần (hoặc barcode HSKT/đợt vải) của phần in
  // có gom set ⇒ mọi phần in cùng nhóm cũng hiện lên / được xác nhận theo.
  const withGomSet = useCallback((matched) => {
    const s = stateRef.current;
    if (s.khongGomSet) return matched; // READY: quét mã nào xác nhận đúng phần in đó
    if (typeof s.getGomSetKey !== 'function' || !matched.length) return matched;
    const keys = new Set(matched.map((r) => s.getGomSetKey(r)).filter(Boolean));
    if (!keys.size) return matched;
    const seenIds = new Set(matched.map((r) => getId(r)));
    const extra = s.rows.filter((r) => !seenIds.has(getId(r)) && keys.has(s.getGomSetKey(r)));
    return extra.length ? [...matched, ...extra] : matched;
  }, [getId]);

  const matchRows = useCallback((raw, kind) => {
    const s = stateRef.current;
    const c = normStr(raw);
    if (!c) return [];
    // Thứ tự tra cột theo LOẠI MÃ quét được:
    //  • 'qr'      → QR = CODE PHẦN (ưu tiên code phần)
    //  • 'barcode' → mã vạch 1D: thử BARCODE PHẦN IN trước (ERP BarcodePTHDH — 1 mã ↔ 1 phần in, chắc
    //                nhất), KHÔNG khớp mới sang BARCODE HSKT (mức hồ sơ, có thể trỏ nhiều phần in),
    //                rồi barcode đợt vải (đầu đọc USB ở READY)
    //  • 'camera'/khác (nhập tay, không rõ loại) → thử lần lượt cả bốn
    // getHsktBarcodes (forceMulti): trúng barcode HSKT → CHỌN CẢ NHÓM phần in cùng HSKT (dù matchMultiple=false).
    // ⚠ `khongGomSet` (READY) TẮT luôn forceMulti: mã HSKT ở mức HỒ SƠ, không chỉ đích danh phần in nào ⇒
    //   thà báo rõ "mã này thuộc N phần in" còn hơn đoán bừa 1 dòng rồi xác nhận nhầm (xem `processScan`).
    const hsktMulti = !s.khongGomSet;
    const getterList = kind === 'barcode'
      ? [[s.getPhanInBarcodes, false], [s.getHsktBarcodes, hsktMulti], [s.getBarcodes, false], [s.getCodes, false]]
      : kind === 'qr'
        ? [[s.getCodes, false], [s.getPhanInBarcodes, false], [s.getHsktBarcodes, hsktMulti], [s.getBarcodes, false]]
        : [[s.getCodes, false], [s.getPhanInBarcodes, false], [s.getBarcodes, false], [s.getHsktBarcodes, hsktMulti]];
    const list = getterList.filter(([g]) => typeof g === 'function');
    const lc = looseStr(raw);
    // 3 LƯỢT (mỗi lượt quét HẾT các cột theo thứ tự ưu tiên trên, rồi mới xuống lượt sau) —
    // để một cột ưu tiên khớp "lỏng" không cướp mất cột sau khớp chính xác:
    //  1. 'exact'      : bằng nhau (kể cả sau khi bỏ dấu phân cách)
    //  2. 'rowHasScan' : giá trị trong DB CHỨA mã vừa quét (gõ tay thiếu, quét được phần đầu)
    //  3. 'scanHasRow' : mã vừa quét CHỨA giá trị trong DB — ⚠ CA CHÍNH của lỗi "quét QR code phần
    //     không ra": QR trên phiếu giấy thường mang THÊM dữ liệu quanh code phần (tiền tố/hậu tố/
    //     URL/nhiều trường ghép), payload DÀI HƠN code phần nên 2 lượt trên đều trượt.
    const test = (mode) => {
      for (const [getters, forceMulti] of list) {
        let best = 0;
        let pool = [];
        for (const r of s.rows) {
          let score = 0;
          for (const v of (getters(r) || [])) {
            if (!v) continue;
            const nv = normStr(v);
            const lv = looseStr(v);
            if (!nv) continue;
            const hit = mode === 'exact'
              ? (nv === c || (!!lv && lv === lc))
              : mode === 'rowHasScan'
                ? nv.includes(c)
                // Chặn khớp rác: chỉ nhận giá trị đủ dài (≥4) mới cho phép "mã quét chứa giá trị DB".
                : nv.length >= 4 && (c.includes(nv) || (lv.length >= 4 && lc.includes(lv)));
            if (hit && nv.length > score) score = nv.length;
          }
          if (!score) continue;
          // Giữ các dòng khớp bằng giá trị DÀI NHẤT (khớp cụ thể nhất) → giảm khớp nhầm ở lượt 3.
          if (score > best) { best = score; pool = [r]; } else if (score === best) pool.push(r);
        }
        if (pool.length) {
          // READY: mã chỉ tới NHIỀU phần in (mã HSKT của nhóm gom set) → KHÔNG đoán bừa 1 dòng.
          // Báo lại để người quét dùng QR code phần / mã vạch TDTHĐH của đúng phần in cần xác nhận.
          if (s.khongGomSet && !s.matchMultiple && pool.length > 1) {
            moHoRef.current = pool.length;
            return []; // mảng rỗng vẫn TRUTHY ⇒ dừng luôn, không rơi xuống lượt khớp lỏng hơn
          }
          return withGomSet((s.matchMultiple || forceMulti) ? pool : [pool[0]]);
        }
      }
      return null;
    };
    return test('exact') || test('rowHasScan') || test('scanHasRow') || [];
  }, [withGomSet]);

  const doImmediate = useCallback(async (row) => {
    const s = stateRef.current;
    try {
      await s.onScanAction(row);
      idRef.current += 1;
      const id = idRef.current;
      const label = (s.actionLabel && s.actionLabel(row)) || s.primaryLabel(row);
      setSession((ss) => [{ id, row, label }, ...ss]);
    } catch (e) {
      pushLog(`✗ ${s.primaryLabel(row)}: ${e.message || 'Lỗi'}`, false);
    }
  }, [pushLog]);

  // Xử lý 1 mã vừa quét/nhập (dùng cho cả camera lẫn barcode).
  const processScan = useCallback((raw, kind) => {
    const s = stateRef.current;
    const c = normStr(raw);
    if (!c) return;
    if (s.disabledScan) { pushLog('Chọn mục cần xác nhận trước', false); return; }
    const now = Date.now();
    const last = recentRef.current.get(c);
    if (last && now - last < 1500) return; // chống lặp cùng mã
    recentRef.current.set(c, now);
    moHoRef.current = 0;
    let matched = matchRows(raw, kind);
    // Mã CÓ trong danh sách nhưng trỏ tới nhiều phần in (mã HSKT ở READY) — nói rõ, đừng để im lặng.
    if (!matched.length && moHoRef.current > 1) {
      pushLog(`Mã này thuộc ${moHoRef.current} phần in (gom set) — quét QR code phần hoặc mã vạch TDTHĐH của đúng phần in cần xác nhận`, false);
      return;
    }
    // Khớp được nhưng dòng KHÔNG đủ điều kiện chọn → nêu RÕ lý do (đừng để im lặng như "không thấy").
    if (matched.length && typeof s.canSelect === 'function') {
      const blocked = [];
      const okRows = [];
      matched.forEach((r) => {
        const v = s.canSelect(r);
        if (v === true) okRows.push(r);
        else blocked.push(`${s.primaryLabel(r)}: ${typeof v === 'string' && v ? v : 'chưa đủ điều kiện chọn'}`);
      });
      blocked.slice(0, 3).forEach((m) => pushLog(`✗ ${m}`, false));
      matched = okRows;
      if (!matched.length) return;
    }
    if (!matched.length) {
      // Hiện RÕ loại mã + nguyên văn payload đọc được: nếu quét QR mà dòng này KHÔNG hiện thì camera
      // chưa đọc được QR; hiện mà báo "không thấy" thì payload khác dữ liệu trong danh sách.
      const k = KIND_LABEL[kind];
      pushLog(`Không thấy${k ? ` (${k})` : ''} "${String(raw).trim()}"`, false);
      // Tra tiếp toàn hệ thống (best-effort, không chặn luồng quét): mã có tồn tại nhưng đối tượng đã
      // rời trạm này thì nói rõ nó đang ở đâu, thay vì để người quét đoán mò.
      // ⚠ Nhớ kết quả theo mã: camera quét LIÊN TỤC, cứ 1.5s (hàng rào chống lặp) lại gọi lại 1 lần
      // nếu cứ để tờ phiếu trước ống kính ⇒ không cache sẽ bắn request liên hồi.
      if (typeof s.onNotFound === 'function') {
        const cached = notFoundRef.current.get(c);
        if (cached !== undefined) { if (cached) pushLog(`Lý do: ${cached}`, false); return; }
        Promise.resolve(s.onNotFound(String(raw).trim(), kind))
          .then((msg) => {
            notFoundRef.current.set(c, msg || null);
            if (msg) pushLog(`Lý do: ${msg}`, false);
          })
          .catch(() => { /* lỗi mạng khi tra thêm: giữ nguyên thông báo "Không thấy", KHÔNG cache */ });
      }
      return;
    }
    if (s.immediate) { matched.forEach((row) => doImmediate(row)); return; }
    // ⚠ CHỈ thêm, KHÔNG bỏ chọn: quét lại tem đã có trong danh sách thì để yên (nếu gọi `onToggle`
    //   vô điều kiện thì lần quét thứ hai sẽ GỠ tem ra — người quét tưởng máy nuốt mất tem).
    matched.forEach((row) => {
      if (!s.isSelected(row)) s.onToggle(row);
      demQuetRef.current += 1;
      thuTuRef.current.set(String(s.getId(row)), demQuetRef.current); // quét lại ⇒ đẩy lên đầu
    });
    pushLog(`＋ ${s.primaryLabel(matched[0])}${matched.length > 1 ? ` (${matched.length} dòng)` : ''}`, true);
  }, [matchRows, doImmediate, pushLog]);

  // ---- Camera đa định dạng (QR + mã vạch 1D, liên tục) ----
  const stopCam = useCallback(() => {
    if (stopRef.current) { stopRef.current(); stopRef.current = null; }
    setReady(false);
  }, []);

  useEffect(() => {
    if (!open || !camMode || !videoEl) { stopCam(); return undefined; }
    let cancelled = false;
    setError('');
    setReady(false);
    setSlow(false);
    const slowTimer = setTimeout(() => { if (!cancelled) setSlow(true); }, 6000);

    (async () => {
      try {
        // Chỉ quét đúng loại mã đang chọn ('qr' | 'barcode') — xem ghi chú ở cameraDecoder.
        const stopFn = await startCameraDecode(videoEl, (text, kieu) => processScan(text, kieu || mode), mode);
        if (cancelled) { stopFn(); return; }
        stopRef.current = stopFn;
        videoEl.onplaying = () => setReady(true);
        if (!videoEl.paused && videoEl.readyState >= 2) setReady(true); // đã chạy trước khi kịp gắn
        // iOS chặn autoplay (hay gặp trong PWA) → mời bấm vào khung để phát (bấm = user-gesture thật).
        if (stopFn.autoplayBlocked) setSlow(true);
      } catch (e) {
        if (!cancelled) setError(cameraErrorMessage(e));
      }
    })();

    return () => { cancelled = true; clearTimeout(slowTimer); stopCam(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, mode, camMode, videoEl]);

  // BẮT PHÍM đầu đọc mã vạch toàn cục (không cần ô nhập): buffer ký tự, xử lý khi Enter hoặc khi ngừng gõ 120ms.
  // Bỏ qua khi đang gõ trong 1 field (INPUT/TEXTAREA/SELECT — vd ô "Người test") để không nuốt phím.
  useEffect(() => {
    if (!open || !usbMode || oNganPhu) return undefined;
    const b = bufRef.current; // object ổn định (không reassign) — dùng chung cho flush/onKey/cleanup
    const flush = () => {
      const code = b.s; b.s = '';
      if (b.timer) { clearTimeout(b.timer); b.timer = null; }
      if (code && code.length >= 2) processScan(code, 'barcode');
    };
    const TEXT_TYPES = ['text', 'number', 'search', 'tel', 'url', 'email', 'password'];
    const onKey = (e) => {
      const t = e.target || {};
      const tag = (t.tagName || '').toUpperCase();
      // Bỏ qua khi đang gõ trong field NHẬP CHỮ (để ô "Người test"... tự nhập); checkbox/nút thì KHÔNG chặn.
      if (tag === 'TEXTAREA' || tag === 'SELECT' || t.isContentEditable) return;
      if (tag === 'INPUT' && TEXT_TYPES.includes((t.type || 'text').toLowerCase())) return;
      const now = Date.now();
      if (now - b.t > 500) b.s = ''; // gap lớn → bắt đầu mã mới
      b.t = now;
      if (e.key === 'Enter') { e.preventDefault(); flush(); return; }
      if (e.key && e.key.length === 1) {
        b.s += e.key;
        if (b.timer) clearTimeout(b.timer);
        b.timer = setTimeout(flush, 120); // đầu đọc không gửi Enter → tự chốt sau khi ngừng gõ
      }
    };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); if (b.timer) clearTimeout(b.timer); };
  }, [open, usbMode, oNganPhu, processScan]);

  // ─── TỰ ĐẶT CON TRỎ VÀO Ô NHẬP (opt-in `tuFocusONhap`, chỉ ở chế độ đầu đọc USB) ───────────────
  // ⚠ CALLBACK REF chứ không `useRef`: Modal chạy trên Headless UI Portal nên lần render đầu sau khi
  //   mở, children CHƯA vào DOM ⇒ ref còn null lúc effect chạy (cùng cái bẫy đã ghi ở thẻ <video>).
  const [nhapEl, setNhapEl] = useState(null);
  const tuFocus = tuFocusONhap && usbMode;
  const datConTro = useCallback(() => {
    if (!tuFocus || !nhapEl) return;
    try { nhapEl.focus({ preventScroll: true }); } catch (_) { nhapEl.focus(); }
  }, [tuFocus, nhapEl]);
  useEffect(() => { if (open) datConTro(); }, [open, datConTro]);

  // TỰ CHỐT mã khi đầu đọc KHÔNG gửi Enter: gõ ở tốc độ máy quét rồi im lặng `CHOT_SAU_MS` ⇒ xử lý.
  // ⚠ Đọc `el.value` (DOM) chứ không đọc state `manual`: hàm trong setTimeout giữ closure CŨ, lấy
  //   state sẽ ra chuỗi thiếu ký tự cuối.
  const goRef = useRef({ t0: 0, last: 0, n: 0, timer: null });
  useEffect(() => () => { if (goRef.current.timer) clearTimeout(goRef.current.timer); }, []);
  const huyChotTuDong = () => {
    const g = goRef.current;
    if (g.timer) { clearTimeout(g.timer); g.timer = null; }
    g.n = 0;
  };
  const onPhimNhap = (e) => {
    if (!tuFocus) return;
    const g = goRef.current;
    if (e.key === 'Enter') { huyChotTuDong(); return; } // form submit lo nốt
    if (!e.key || e.key.length !== 1) return;
    const now = Date.now();
    if (now - g.last > 500) { g.t0 = now; g.n = 0; } // ngắt quãng dài → coi là mã mới
    g.last = now; g.n += 1;
    if (g.timer) clearTimeout(g.timer);
    g.timer = setTimeout(() => {
      g.timer = null;
      const val = String((nhapEl && nhapEl.value) || '').trim();
      // Chỉ tự chốt khi CHUỖI ĐƯỢC GÕ Ở TỐC ĐỘ MÁY QUÉT — người gõ tay vẫn phải bấm Enter.
      const msMoiKyTu = g.n > 1 ? (g.last - g.t0) / (g.n - 1) : Infinity;
      g.n = 0;
      if (val.length >= 2 && msMoiKyTu < NGUONG_MAY_QUET) {
        processScan(val, 'barcode');
        setManual('');
        datConTro();
      }
    }, CHOT_SAU_MS);
  };

  const undoEntry = async (entry) => {
    try {
      if (onUndo) await onUndo(entry.row);
      setSession((ss) => ss.filter((x) => x.id !== entry.id));
      setChonPhien((s) => { if (!s.has(entry.id)) return s; const n = new Set(s); n.delete(entry.id); return n; });
    } catch (e) { pushLog(`✗ Hủy lỗi: ${e.message || ''}`, false); }
  };
  // Ô tích bảng phiên quét (`sessionChon`).
  const dsChonPhien = session.filter((e) => chonPhien.has(e.id));
  const tichHetPhien = session.length > 0 && session.every((e) => chonPhien.has(e.id));
  const doiChonPhien = (id) => setChonPhien((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const boChonPhien = () => setChonPhien(new Set());
  const moMenuPhien = onSessionContextMenu ? (entry, ev) => {
    const ds = chonPhien.size > 1 && chonPhien.has(entry.id) ? dsChonPhien : [entry];
    onSessionContextMenu(ds, ev);
  } : undefined;

  const handleClose = () => { stopCam(); onClose(); };

  const selectedRows = immediate ? [] : rows.filter((r) => isSelected(r));
  // Thứ tự HIỂN THỊ: mới quét lên đầu (chỉ khi `thuTuQuet`). Dòng chọn bằng tay (chưa có số thứ tự)
  // giữ nguyên thứ tự cũ và nằm dưới — `Array.sort` của JS ổn định nên không xáo trộn.
  // ⚠ Đếm/`onConfirm`/"Bỏ hết" vẫn dùng `selectedRows` — đây THUẦN là thứ tự vẽ.
  const dsHienThi = thuTuQuet
    ? [...selectedRows].sort((a, b) => (thuTuRef.current.get(String(getId(b))) || 0)
      - (thuTuRef.current.get(String(getId(a))) || 0))
    : selectedRows;

  // CHỌN LOẠI MÃ — hiện ở MỌI màn quét. Mỗi chế độ chỉ dò 1 nhóm reader (xem ghi chú ở đầu component + cameraDecoder):
  //   quét chung QR + 1D làm QR rất khó "qua".
  const nutLoaiMa = (
    <div className={`flex gap-2 ${gon ? 'md:w-64 md:shrink-0' : ''}`}>
      {[
        { v: 'qr', label: 'QR', icon: 'scan-line' },
        { v: 'barcode', label: 'Mã vạch', icon: 'barcode' },
      ].map((o) => (
        <button key={o.v} type="button" onClick={() => setModeSel(o.v)}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-control border px-3 py-1.5 text-sm font-medium transition-colors ${gon ? 'md:text-xs' : ''} ${
            mode === o.v ? 'border-primary bg-primary-wash/50 text-primary' : 'border-line text-ink-soft hover:text-ink'
          }`}>
          <Icon name={o.icon} size={14} />{o.label}
        </button>
      ))}
    </div>
  );
  const oBang = gon ? 'px-2.5 py-2 md:px-1.5 md:py-1' : 'px-2.5 py-2'; // đệm ô bảng phiên quét

  return (
    <Modal open={open} onClose={handleClose} title={title} size={size} gon={gon} canhTren={canhTren} chiDongBangNut={chiDongBangNut}
      footer={(
        <>
          <Button variant="ghost" chiXemOk onClick={handleClose}>Đóng</Button>
          {!immediate && onConfirm && !oNganPhu && (
            <Button onClick={onConfirm} disabled={selectedRows.length === 0} icon="check">
              {confirmLabel} ({selectedRows.length})
            </Button>
          )}
        </>
      )}
    >
      {nganPhu && (
        <div className="mb-3 flex gap-1 rounded-control bg-surface-muted p-1">
          {[[false, nganPhu.nhanQuet || 'Quét mã'], [true, nganPhu.nhan]].map(([v, nhan]) => (
            <button key={String(v)} type="button" aria-pressed={oNganPhu === v} onClick={() => setMoNganPhu(v)}
              className={`flex-1 rounded-[10px] px-3 py-2 text-sm font-semibold transition ${
                oNganPhu === v ? 'bg-surface text-primary shadow-card' : 'text-ink-soft hover:text-ink'}`}>{nhan}</button>
          ))}
        </div>
      )}
      {oNganPhu ? nganPhu.node : (
      <div className={gon ? 'space-y-3 md:space-y-2' : 'space-y-3'}>
        {help && <p className="rounded-control bg-surface-muted px-3 py-2 text-xs text-ink-soft">{help}</p>}
        {gon ? (
          <div className="space-y-3 md:flex md:items-stretch md:gap-2 md:space-y-0">
            <div className="min-w-0 md:flex-1">{renderHeader}</div>
            {nutLoaiMa}
            {usbMode && <ScanViz gon />}
          </div>
        ) : <>{renderHeader}{nutLoaiMa}</>}

        {/* Vùng quét — bọc thêm 1 lớp để NHÁY xanh/đỏ báo trúng-trượt (opt-in `nhayKhiQuet`).
            ⚠ `nhayKhiQuet=false` ⇒ class rỗng, DOM y hệt trước ⇒ 9 màn kia không đổi gì. */}
        <div className={`rounded-card transition-all duration-200 ${
          nhay === 'ok' ? 'ring-4 ring-success/60 bg-success/5'
            : nhay === 'loi' ? 'ring-4 ring-danger/60 bg-danger/5' : ''
        }`}>
        {/* ĐẦU ĐỌC USB (chỉ READY trên máy tính): không có camera, bắt phím tự động → tự xác nhận. */}
        {usbMode && !gon && <ScanViz />}

        {/* CAMERA — chỉ đọc đúng loại mã đang chọn (QR hoặc mã vạch 1D) */}
        {camMode && (
          error ? (
            <div className="rounded-control border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">{error}</div>
          ) : (
            <div className="space-y-1">
              {/* BẤM vào khung = user-gesture thật → iOS cho phát video khi autoplay bị chặn (PWA). */}
              <div className="relative mx-auto aspect-square w-full max-w-xs overflow-hidden rounded-card bg-black"
                onClick={() => playVideo(videoEl).then((ok) => { if (ok) { setReady(true); setSlow(false); } })}>
                {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
                <video ref={setVideoEl} className="h-full w-full object-cover" muted playsInline autoPlay />
                <div className="pointer-events-none absolute inset-6 rounded-lg border-2 border-white/80" />
              </div>
              <p className="text-center text-xs text-ink-soft">
                {ready
                  ? (mode === 'qr'
                    ? 'Đang quét QR (code phần) — chỉ đọc QR, bấm "Mã vạch" nếu cần quét mã vạch'
                    : khongGomSet
                      ? 'Đang quét MÃ VẠCH (TDTHĐH của phần in) — chỉ đúng phần in đó'
                      : 'Đang quét MÃ VẠCH (HSKT / đợt vải) — chọn cả nhóm gom set')
                  : slow
                    ? 'Chưa thấy hình? BẤM vào khung để bật camera (iOS chặn tự phát), hoặc kiểm tra quyền camera.'
                    : 'Đang mở camera...'}
              </p>
            </div>
          )
        )}
        </div>

        {/* Ô NHẬP TAY / ĐẦU ĐỌC USB — LUÔN có ở mọi màn, mọi chế độ.
            Lý do: chỉ màn READY (usbBarcode) mới bắt phím đầu đọc toàn cục, còn các màn khác dùng camera —
            máy tính không có camera thì trước đây KHÔNG quét được mã vạch HSKT. Ô này nhận cả đầu đọc USB
            (gõ xong tự Enter) lẫn gõ tay, cho mọi loại mã: code phần · barcode phần in · barcode đợt vải · barcode HSKT. */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            huyChotTuDong(); // Enter tới trước → bỏ hẹn giờ tự chốt để không xử lý mã 2 lần
            // ⚠ Ở chế độ đầu đọc thì đây CHẮC CHẮN là mã vạch ⇒ báo đúng loại để `matchRows` tra
            //   cột theo thứ tự của mã vạch. Ngoài chế độ đó giữ 'camera' = thử lần lượt mọi cột.
            processScan(manual, usbMode ? 'barcode' : 'camera');
            setManual('');
            datConTro(); // quét xong đặt lại con trỏ để quét tem kế tiếp, khỏi bấm chuột
          }}
          className="flex items-center gap-2"
        >
          <Icon name="scan" size={16} className="shrink-0 text-ink-soft" />
          {/* ⚠ `text-base` (16px) là BẮT BUỘC, KHÔNG hạ xuống text-sm: iOS Safari TỰ PHÓNG TO cả trang
              khi focus input có font-size < 16px, và vì viewport không đặt `maximum-scale` nên nó
              KHÔNG tự thu lại ⇒ đang mở camera quét mà bấm vào ô này là giao diện phóng to kẹt luôn
              (lỗi đã gặp thật trên PWA iPhone). Cách chuẩn là để font ≥ 16px, không phải chặn zoom. */}
          <input
            ref={setNhapEl}
            value={manual}
            onChange={(e) => setManual(e.target.value)}
            onKeyDown={onPhimNhap}
            placeholder="Quét đầu đọc / nhập mã: code phần · barcode phần in · barcode HSKT · barcode đợt vải"
            className={`min-w-0 flex-1 rounded-control border bg-surface px-3 py-2 text-base md:text-sm text-ink outline-none focus:border-primary ${gon ? 'md:!py-1.5 md:!text-xs' : ''} ${
              tuFocus ? 'border-primary ring-2 ring-primary/25' : 'border-line'
            }`}
          />
          <Button type="submit" variant="secondary" disabled={!manual.trim()} className={gon ? 'md:!px-3 md:!py-1.5 md:!text-xs' : ''}>Thêm</Button>
        </form>

        {/* Feedback tạm */}
        {log.length > 0 && (
          <div className="space-y-1">
            {log.map((l) => (
              <div key={l.id} className={`flex items-center gap-1.5 text-xs ${l.ok ? 'text-success' : 'text-danger'}`}>
                <Icon name={l.ok ? 'check' : 'x'} size={13} />{l.text}
              </div>
            ))}
          </div>
        )}

        {/* IMMEDIATE: lịch sử đã xác nhận phiên này (+ Hủy) */}
        {immediate ? (
          <div className="rounded-control border border-line">
            <div className={`flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-line bg-surface-muted px-3 py-2 ${gon ? 'md:py-1' : ''}`}>
              <span className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Đã xác nhận phiên này ({session.length})</span>
              {sessionNut && sessionNut({ chon: dsChonPhien, boChon: boChonPhien })}
            </div>
            {session.length === 0 ? (
              <p className="px-3 py-4 text-center text-xs text-ink-soft">Chưa xác nhận mã nào — quét/tích để xác nhận ngay.</p>
            ) : sessionColumns ? (
              /* Dạng BẢNG (READY): nhiều cột thông tin + ô đổi phương án in ngay tại dòng.
                 ⚠ `e.row` là ẢNH CHỤP lúc quét — cell nào cần sống theo dữ liệu mới phải tự giữ state
                 (xem `PhuongAnInCell`), vì khối này không được cha làm mới. */
              <div className={`${size === 'full' ? 'max-h-[55vh]' : 'max-h-[22rem]'} ${gon ? 'md:!max-h-[calc(100vh-18.5rem)]' : ''} overflow-auto`}>
                <table className={`w-full ${gon ? 'bang-gon-nhat text-sm md:text-[11px] md:leading-tight min-[1800px]:text-xs min-[1800px]:leading-tight' : 'text-sm'}`}>
                  <thead className="sticky top-0 z-10 bg-surface-muted">
                    <tr>
                      {sessionChon && (
                        <th className={`w-8 ${oBang}`}>
                          <input type="checkbox" className="h-4 w-4 cursor-pointer accent-primary" aria-label="Tích tất cả dòng phiên quét"
                            checked={tichHetPhien} onChange={() => setChonPhien(tichHetPhien ? new Set() : new Set(session.map((e) => e.id)))} />
                        </th>
                      )}
                      {sessionColumns.map((c) => (
                        <th key={c.key} className={`whitespace-nowrap text-[11px] tracking-wide ${gon ? 'md:whitespace-normal md:text-[10px] md:leading-tight md:tracking-normal' : ''} ${oBang} text-left font-bold uppercase text-ink-soft ${c.headerClassName || ''}`}>
                          {c.header}
                        </th>
                      ))}
                      <th className={oBang} />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {session.map((e) => (
                      <tr key={e.id} onContextMenu={moMenuPhien ? (ev) => moMenuPhien(e, ev) : undefined}
                        className={chonPhien.has(e.id) ? 'bg-primary/5' : ''}>
                        {sessionChon && (
                          <td className={oBang}>
                            <input type="checkbox" className="h-4 w-4 cursor-pointer accent-primary" aria-label="Tích dòng"
                              checked={chonPhien.has(e.id)} onChange={() => doiChonPhien(e.id)} />
                          </td>
                        )}
                        {sessionColumns.map((c) => (
                          <td key={c.key} className={`${oBang} text-ink ${c.className || ''}`}>
                            {c.render ? c.render(e.row, e) : (e.row?.[c.key] ?? '—')}
                          </td>
                        ))}
                        <td className={`${oBang} text-right`}>
                          <button type="button" onClick={() => undoEntry(e)}
                            className="shrink-0 rounded-control px-2 py-1 text-xs font-medium text-danger hover:bg-surface-muted">Hủy</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <ul className="max-h-56 divide-y divide-line overflow-auto">
                {session.map((e) => (
                  <li key={e.id} className="flex items-center justify-between gap-2 px-3 py-2">
                    <div className="min-w-0 leading-tight">
                      <div className="truncate text-sm font-medium text-ink">{e.label}</div>
                      {secondaryLabel && <div className="truncate text-xs text-ink-soft">{secondaryLabel(e.row)}</div>}
                    </div>
                    <button type="button" onClick={() => undoEntry(e)}
                      className="shrink-0 rounded-control px-2 py-1 text-xs font-medium text-danger hover:bg-surface-muted">Hủy</button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : (
          /* COLLECT: danh sách đã chọn */
          <div className="rounded-control border border-line">
            <div className="flex items-center justify-between border-b border-line bg-surface-muted px-3 py-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Đã chọn ({selectedRows.length})</span>
              {selectedRows.length > 0 && (
                <button type="button" onClick={() => { selectedRows.forEach((r) => onToggle(r)); datConTro(); }}
                  className="text-xs font-medium text-danger hover:underline">Bỏ hết</button>
              )}
            </div>
            {selectedRows.length === 0 ? (
              <p className="px-3 py-4 text-center text-xs text-ink-soft">Chưa có mã nào — quét/tích để thêm.</p>
            ) : (
              <ul className={`${size === 'full' ? 'max-h-[50vh]' : 'max-h-56'} divide-y divide-line overflow-auto`}>
                {dsHienThi.map((r) => {
                  // Dòng VỪA QUÉT (số thứ tự lớn nhất) — tô nhẹ + gắn nhãn để người quét thấy ngay
                  // "tem đã lên", khỏi phải dò trong danh sách dài.
                  const moiQuet = thuTuQuet && demQuetRef.current > 0
                    && thuTuRef.current.get(String(getId(r))) === demQuetRef.current;
                  return (
                  <li key={getId(r)} className={`flex items-center justify-between gap-2 px-3 py-2 ${
                    moiQuet ? 'bg-success/10' : ''}`}>
                    <div className="min-w-0 leading-tight">
                      <div className="truncate text-sm font-medium text-ink">
                        {primaryLabel(r)}
                        {moiQuet && <span className="ml-2 rounded-full bg-success/15 px-2 py-0.5 text-[10px] font-semibold text-success">vừa quét</span>}
                      </div>
                      {secondaryLabel && <div className="truncate text-xs text-ink-soft">{secondaryLabel(r)}</div>}
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      {rowAction && (
                        <button type="button" onClick={() => rowAction.onClick(r)}
                          className="rounded-control border border-line px-2 py-1 text-xs font-medium text-ink-soft hover:bg-surface-muted hover:text-danger">
                          {rowAction.icon && <Icon name={rowAction.icon} size={12} className="mr-1 inline" />}{rowAction.label}
                        </button>
                      )}
                      {/* Bỏ 1 dòng quét nhầm; xong trả con trỏ về ô nhập để quét tiếp. */}
                      <button type="button" onClick={() => { onToggle(r); datConTro(); }}
                        aria-label={`Bỏ ${primaryLabel(r)} khỏi danh sách`} title="Bỏ khỏi danh sách"
                        className="rounded-control p-1 text-ink-soft hover:bg-surface-muted hover:text-danger">
                        <Icon name="trash-2" size={15} />
                      </button>
                    </div>
                  </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
        {sessionPhu}
      </div>
      )}
    </Modal>
  );
}
