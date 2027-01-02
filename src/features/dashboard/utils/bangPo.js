// ─────────────────────────────────────────────────────────────────────────────
// BẢNG THEO DÕI PO — danh mục cột + luật gộp, theo khuôn tờ xưởng. Thuần JS, dùng chung cho bảng (`BangTheoDoiPo`) và Excel
// (`exportTheoDoiPo`) ⇒ hai nơi không thể lệch nhau.
//
// Backend trả 1 dòng / PHẦN IN (nguồn số: `backend/src/modules/kpiready/theoDoiPo.js`). Mỗi DÒNG HIỂN THỊ = 1 tập phần in:
//   { ds, chiTiet, dots, ngay, dau, span, stt } — `chiTiet` = đúng 1 phần in · `dots` = các đợt vải của dòng (khi bật "Có đợt").
//   · Theo khách hàng : 1 dòng / đơn, gom theo khách; khách có ≥ 2 đơn thêm dòng cộng.
//   · Chi tiết        : 1 dòng / phần in.
//   · Có đợt          : tách dòng theo NGÀY VẢI VỀ (mức đơn) / từng đợt vải (mức phần in). Chỉ cột `dot: true` có số riêng theo
//                       đợt; tem không lưu đợt vải ⇒ mọi cột khác hợp nhất ô, KHÔNG lặp số ở dòng con (cộng sẽ thành đôi).
// Luật gộp theo `loai`: so = cộng · moc = đã qua / tổng · pt = tính lại từ tử, mẫu đã cộng (không trung bình %) ·
//   co = mọi phần in đạt mới là OK, chưa thì "NO - x/N" · ngay = ngày muộn nhất, chỉ khi mọi phần in đạt.
// ─────────────────────────────────────────────────────────────────────────────
import { ngayLocalISO, fmtNum } from '../../../utils/format';
import { DK_FINISH } from '../../quality/utils/danhSachFinish';

const VAI = 'SL VẢI NHẬN';
const IN = 'SỐ LƯỢNG IN';
const PO = 'Thông tin về PO';
const RR = 'READY - RELEASE - TEST RUN';
const SX = 'SẢN XUẤT';
const OQC = 'OQC - CLSP';
const CHUA_CO = 'MES chưa có bước xác nhận này';

// `khoi` / `nhom` = tầng tiêu đề 1 / 2 · `cao: 2` = khối chiếm cả 2 tầng trên · `owner` = mã cột trong `data.cot` để lấy người phụ
// trách (tooltip) · `che` = chỉ hiện ở chế độ DON / CHI_TIET / DOT.
const COT = [
  { ma: 'khach', ten: 'Khách hàng', khoi: PO, loai: 'chu', khoa: 'ten_khach_hang', w: 90 },
  { ma: 'don', ten: 'Đơn hàng', khoi: PO, loai: 'chu', khoa: 'ma_don_hang', w: 124 },
  { ma: 'tong_ma_hang', ten: 'Tổng mã hàng', khoi: PO, loai: 'dem', khoa: 'ma_hang', w: 62, che: 'DON' },
  { ma: 'tong_phan_in', ten: 'Tổng phần in', khoi: PO, loai: 'dem', khoa: 'phan_in_id', w: 62, che: 'DON' },
  { ma: 'ma_hang', ten: 'Mã hàng', khoi: PO, loai: 'chu', khoa: 'ma_hang', w: 130, che: 'CHI_TIET' },
  { ma: 'mau_vai', ten: 'Màu vải', khoi: PO, loai: 'chu', khoa: 'mau_vai', w: 110, che: 'CHI_TIET' },
  { ma: 'kich_vai', ten: 'Kích vải', khoi: PO, loai: 'chu', khoa: 'kich_vai', w: 84, che: 'CHI_TIET' },
  { ma: 'kich_phim', ten: 'Kích phim', khoi: PO, loai: 'chu', khoa: 'kich_phim', w: 84, che: 'CHI_TIET' },
  { ma: 'ma_phan', ten: 'Code phần', khoi: PO, loai: 'chu', khoa: 'ma_phan', w: 200, che: 'CHI_TIET' },
  { ma: 'sldh', ten: 'SLĐH', khoi: PO, loai: 'so', khoa: 'so_luong_don_hang', w: 66 },
  { ma: 'dot_vai', ten: 'Đợt vải', khoi: PO, loai: 'dot', dot: true, w: 112, che: 'DOT', gc: 'Ngày vải về của đợt' },
  { ma: 'sl_nhan', ten: 'Tổng nhận', khoi: PO, nhom: VAI, loai: 'so', dot: true, w: 64 },
  { ma: 'sl_nhan_sl', ten: 'Nhận SL', khoi: PO, nhom: VAI, loai: 'so', dot: true, w: 62, gc: 'Vải nhận của đợt số lượng' },
  { ma: 'sl_nhan_bs', ten: 'Tổng nhận BS', khoi: PO, nhom: VAI, loai: 'so', dot: true, w: 62, gc: 'Vải nhận của đợt bổ sung' },
  { ma: 'nbs_kh', ten: 'NBS KH', khoi: PO, nhom: VAI, loai: 'so', dot: true, w: 56, gc: 'Nhận bổ sung do khách hàng (theo khai ở đợt vải)' },
  { ma: 'nbs_cty', ten: 'NBS CTY', khoi: PO, nhom: VAI, loai: 'so', dot: true, w: 56, gc: 'Nhận bổ sung do công ty (theo khai ở đợt vải)' },

  { ma: 'vai', ten: 'IQC vải về', khoi: RR, loai: 'moc', khoa: 'moc_vai', dot: true, w: 58, owner: 'vai' },
  { ma: 'hskt', ten: 'HSKT', khoi: RR, loai: 'moc', khoa: 'moc_hskt', w: 56, owner: 'hskt' },
  { ma: 'film', ten: 'Film', khoi: RR, loai: 'moc', khoa: 'moc_film', w: 56, owner: 'film' },
  { ma: 'khuon', ten: 'Khuôn', khoi: RR, loai: 'moc', khoa: 'moc_khuon', w: 56, owner: 'khuon' },
  { ma: 'muc', ten: 'Mực', khoi: RR, loai: 'moc', khoa: 'moc_muc', w: 56, owner: 'muc' },
  { ma: 'qa_ready', ten: 'QA ready', khoi: RR, loai: 'moc', khoa: 'moc_qa_ready', w: 56, owner: 'qa_ready' },
  { ma: 'release_1', ten: 'Release 1', khoi: RR, loai: 'moc', khoa: 'moc_release_1', dot: true, w: 62, owner: 'release_1' },
  { ma: 'test_run', ten: 'Test run', khoi: RR, loai: 'moc', khoa: 'moc_test_run', dot: true, w: 56, owner: 'test_run' },
  { ma: 'release_2', ten: 'Release 2', khoi: RR, loai: 'moc', khoa: 'moc_release_2', dot: true, w: 62, owner: 'release_2' },

  { ma: 'sl_in', ten: 'Tổng SL in', khoi: SX, nhom: IN, loai: 'so', w: 64, owner: 'sl_in' },
  { ma: 'sl_in_sl', ten: 'In SL', khoi: SX, nhom: IN, loai: 'so', w: 60 },
  { ma: 'sl_in_bs', ten: 'In BS', khoi: SX, nhom: IN, loai: 'so', w: 56, gc: 'In của vải bổ sung' },
  { ma: 'sl_in_bs_kh', ten: 'SL In BS.KH', khoi: SX, nhom: IN, loai: 'so', w: 58, gc: 'Bổ sung do khách hàng, khai trên tem' },
  { ma: 'sl_in_bs_cty', ten: 'SL In BS.CTY', khoi: SX, nhom: IN, loai: 'so', w: 60, gc: 'Bổ sung do công ty, khai trên tem' },
  { ma: 'vai_hu', ten: 'Vải hư', khoi: SX, loai: 'so', w: 50, xau: true },
  { ma: 'dm', ten: 'DM', khoi: SX, loai: 'so', w: 46, gc: 'DM + TEST nhập ở Danh sách release của Sản xuất' },
  { ma: 'vai_thieu', ten: 'Vải thiếu', khoi: SX, loai: 'so', w: 52, xau: true },
  { ma: 'vai_du', ten: 'Vải dư', khoi: SX, loai: 'so', w: 52,
    gc: 'Vải của đợt đã release − SL in − vải hư − vải thiếu − DM, chỉ tính phần in đã chạy hoàn tất' },

  { ma: 'sl_kiem', ten: 'SL Kiểm', khoi: 'KCS', loai: 'so', w: 62, owner: 'sl_kiem' },
  { ma: 'sl_kiem_dat', ten: 'SL Đạt', khoi: 'KCS', loai: 'so', w: 62, owner: 'sl_kiem_dat' },
  { ma: 'sl_kd', ten: 'Tổng KĐ', khoi: 'KCS', nhom: 'SLKĐ', loai: 'so', w: 54, gc: 'Không đạt = Sửa + Hủy' },
  { ma: 'sl_sua', ten: 'Sửa', khoi: 'KCS', nhom: 'SLKĐ', loai: 'so', w: 50, owner: 'sl_sua' },
  { ma: 'sl_huy', ten: 'Hủy', khoi: 'KCS', nhom: 'SLKĐ', loai: 'so', w: 50, xau: true, owner: 'sl_huy' },
  { ma: 'sl_thieu', ten: 'SL thiếu', khoi: 'KCS', loai: 'so', w: 54, xau: true, gc: 'KCS đếm thiếu so với tem' },
  { ma: 'sl_du', ten: 'SL dư', khoi: 'KCS', loai: 'so', w: 50, gc: 'KCS đếm dư so với tem' },

  { ma: 'sl_sua_dat', ten: 'Sửa đạt', khoi: 'Sửa hàng', loai: 'so', w: 54, owner: 'sl_sua_dat' },
  { ma: 'sl_sua_huy', ten: 'Sửa hủy', khoi: 'Sửa hàng', loai: 'so', w: 54, xau: true, owner: 'sl_sua_huy' },

  { ma: 'tong_dat', ten: 'Tổng đạt', khoi: OQC, loai: 'so', w: 62, owner: 'tong_dat', gc: 'SL đạt ở KCS + Sửa đạt' },
  { ma: 'tong_huy', ten: 'Tổng Hủy', khoi: OQC, loai: 'so', w: 54, xau: true, owner: 'tong_huy', gc: 'Hủy ở KCS + Sửa hủy' },
  { ma: 'pt_dat', ten: '% đạt sau kiểm', khoi: OQC, loai: 'pt', tu: 'sl_kiem_dat', mau: 'sl_in', w: 62, owner: 'pt_dat', gc: 'SL đạt ở KCS / Tổng SL in' },
  { ma: 'pt_dat_sau_sua', ten: '% đạt sau sửa', khoi: OQC, loai: 'pt', tu: 'tong_dat', mau: 'sl_in', w: 62, owner: 'pt_dat_sau_sua', gc: 'Tổng đạt / Tổng SL in' },

  { ma: 'sl_vao_kho', ten: 'SL vào kho', khoi: 'GIAO HÀNG', loai: 'so', w: 62, gc: 'Đã qua OQC và đã tích ở Giao hàng' },
  { ma: 'sl_giao', ten: 'SL giao KH', khoi: 'GIAO HÀNG', loai: 'so', w: 62, owner: 'sl_giao' },

  { ma: 'finish', ten: 'NO -/OK', khoi: 'FINISH', cao: 2, loai: 'co', w: 84, owner: 'finish', gc: 'Đủ 7 điều kiện finish (hoặc Chuyển finish)' },
  { ma: 'ngay_finish', ten: 'Ngày', khoi: 'FINISH', cao: 2, loai: 'ngay', co: 'finish', w: 82 },
  { ma: 'done', ten: 'NO -/OK', khoi: 'DONE DELIVERY', cao: 2, loai: 'co', w: 84, owner: 'done_delivery', gc: 'Đã finish, đủ phiếu giao, đủ SLĐH (hoặc TP Bán hàng duyệt ngoại lệ)' },
  { ma: 'ngay_done', ten: 'Ngày', khoi: 'DONE DELIVERY', cao: 2, loai: 'ngay', co: 'done', w: 82 },
  { ma: 'close_fin', ten: 'NO -/OK', khoi: 'CLOSE FINANCE', cao: 2, loai: 'co', w: 84, gc: 'Đơn hàng đã thu đủ tiền và DONE DELIVERY hết phần in' },
  { ma: 'ngay_close_fin', ten: 'Ngày', khoi: 'CLOSE FINANCE', cao: 2, loai: 'ngay', co: 'close_fin', w: 82 },
  { ma: 'order_closed', ten: 'NO -/OK', khoi: 'ORDER CLOSED', cao: 2, loai: 'trong', w: 70, gc: CHUA_CO },
  { ma: 'ngay_order_closed', ten: 'Ngày', khoi: 'ORDER CLOSED', cao: 2, loai: 'trong', w: 70, gc: CHUA_CO },
  { ma: 'ghi_chu', ten: 'GHI CHÚ', loai: 'ghi_chu', w: 260 },
];

const COT_STT = { ma: 'stt', ten: 'STT', khoi: PO, loai: 'stt', w: 40 };

export const cotPo = (cheDo, coDot) => [COT_STT, ...COT.filter((c) => !c.che || c.che === cheDo || (c.che === 'DOT' && coDot))];

// Ô tiêu đề 3 tầng: [{ ten, cot (chỉ ô cột), r, c, rs, cs }] — r / c từ 0.
export function dungTieuDe(cols) {
  const out = [];
  const doan = (tu, den, khoa) => {
    const ds = [];
    for (let i = tu; i < den; i += 1) {
      const k = cols[i][khoa] || null;
      const cuoi = ds[ds.length - 1];
      if (cuoi && k && cuoi.k === k) cuoi.n += 1; else ds.push({ k, i, n: 1 });
    }
    return ds;
  };
  doan(0, cols.length, 'khoi').forEach((g) => {
    if (!g.k) { out.push({ ten: cols[g.i].ten, cot: cols[g.i], r: 0, c: g.i, rs: 3, cs: 1 }); return; }
    const cao = cols[g.i].cao || 1;
    out.push({ ten: g.k, r: 0, c: g.i, rs: cao, cs: g.n });
    doan(g.i, g.i + g.n, 'nhom').forEach((h) => {
      if (h.k) out.push({ ten: h.k, r: 1, c: h.i, rs: 1, cs: h.n });
      for (let i = h.i; i < h.i + h.n; i += 1) {
        const r = h.k ? 2 : cao;
        out.push({ ten: cols[i].ten, cot: cols[i], r, c: i, rs: 3 - r, cs: 1 });
      }
    });
  });
  return out;
}

const so = (v) => Number(v) || 0;
const coSo = (v) => v !== null && v !== undefined;
export const ngayVN = (iso) => (iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : '');

// Ghi chú mức đơn: đếm phần in theo điều kiện còn thiếu.
const TEN_DK = Object.fromEntries(DK_FINISH.map((d) => [d.ma, d.ten]));
const TEN_DONE = { HET_GIAO: 'đủ phiếu giao', SL_GIAO: 'SL giao đủ SLĐH' };
function ghiChuGop(ds) {
  const dem = (khoa, ten) => {
    const m = new Map();
    ds.forEach((r) => (r[khoa] || []).forEach((k) => m.set(k, (m.get(k) || 0) + 1)));
    return [...m.entries()].map(([k, n]) => `${ten[k] || k} (${fmtNum(n)})`).join(', ');
  };
  const p = [];
  const chuaF = ds.filter((r) => !r.finish).length;
  const chuaD = ds.filter((r) => r.finish && !r.done).length;
  if (chuaF) p.push(`${fmtNum(chuaF)} phần chưa finish, thiếu: ${dem('thieu_finish', TEN_DK)}`);
  if (chuaD) p.push(`${fmtNum(chuaD)} phần chưa DONE, thiếu: ${dem('thieu_done', TEN_DONE)}`);
  return p.join(' · ');
}

// Giá trị 1 ô của 1 dòng hiển thị:
//   so → số|null · moc → { t } (1 phần in / 1 đợt) hoặc { qua, tong } · pt → %|null · co → { ok, qua, tong, le } · ngay → ISO|null
export function giaTri(cot, dong) {
  const { ds } = dong;
  const nguon = cot.dot && dong.dots ? dong.dots : ds;
  const k = cot.khoa || cot.ma;
  switch (cot.loai) {
    case 'stt': return dong.stt;
    case 'chu': return (ds[0] && ds[0][k]) || null;
    case 'dem': return new Set(ds.map((r) => r[k]).filter(Boolean)).size;
    case 'dot': return dong.ngay || null;
    case 'so': {
      const co = nguon.filter((x) => coSo(x[k]));
      return co.length ? co.reduce((a, x) => a + so(x[k]), 0) : null;
    }
    case 'moc':
      return dong.chiTiet && nguon.length === 1 ? { t: nguon[0][k] || null }
        : { qua: nguon.filter((x) => x[k]).length, tong: nguon.length };
    case 'pt': {
      const mau = ds.reduce((a, r) => a + so(r[cot.mau]), 0);
      return mau > 0 ? (ds.reduce((a, r) => a + so(r[cot.tu]), 0) / mau) * 100 : null;
    }
    case 'co': {
      const qua = ds.filter((r) => r[k]).length;
      return { ok: ds.length > 0 && qua === ds.length, qua, tong: ds.length, le: !!dong.chiTiet };
    }
    case 'ngay': return ds.length && ds.every((r) => r[cot.co]) ? ds.map((r) => r[k]).filter(Boolean).sort().pop() || null : null;
    case 'ghi_chu': return dong.chiTiet ? (ds[0].ghi_chu_po || '') : ghiChuGop(ds);
    default: return null;
  }
}

export const chuCo = (v) => (v.ok ? 'OK' : (v.le ? 'NO' : `NO - ${fmtNum(v.qua)}/${fmtNum(v.tong)}`));

const gomTheo = (rows, khoa) => {
  const m = new Map();
  rows.forEach((r) => { const k = r[khoa]; if (!m.has(k)) m.set(k, []); m.get(k).push(r); });
  return [...m.values()];
};

// Mục gốc để phân trang (không cắt ngang khối đợt): 1 đơn hoặc 1 phần in. Giữ thứ tự backend (khách → đơn → mã hàng → code phần).
export const mucPo = (rows, cheDo) => (cheDo === 'DON' ? gomTheo(rows, 'don_hang_id') : rows.map((r) => [r]));

// Bung các mục thành dòng hiển thị. `tatCa` = mọi phần in đang lọc (dòng cộng khách tính trên đủ đơn của khách, không theo trang).
export function dongPo(muc, { cheDo, coDot, batDau = 0, tatCa = [] }) {
  const chiTiet = cheDo === 'CHI_TIET';
  const out = [];
  muc.forEach((ds, i) => {
    const goc = { ds, chiTiet, stt: batDau + i + 1, id: chiTiet ? ds[0].phan_in_id : ds[0].don_hang_id };
    const dots = coDot ? ds.flatMap((r) => r.dot_vai_list || []) : [];
    let khoi;
    if (!dots.length) khoi = [{ ...goc, dau: true, span: 1 }];
    else {
      const ngay = (d) => ngayLocalISO(d.ngay_vai_ve) || '';
      const nhom = chiTiet ? dots.map((d) => [ngay(d), [d]]) : [...dots.reduce((m, d) => {
        const k = ngay(d); if (!m.has(k)) m.set(k, []); m.get(k).push(d); return m;
      }, new Map()).entries()];
      nhom.sort((a, b) => (a[0] ? 0 : 1) - (b[0] ? 0 : 1) || a[0].localeCompare(b[0]));
      khoi = nhom.map(([n, d], j) => ({ ...goc, dots: d, ngay: n || null, dau: j === 0, span: nhom.length }));
    }
    out.push(...khoi);
  });
  if (chiTiet) return out;
  // Theo khách hàng: ô Khách hợp nhất các đơn liền nhau; khách có ≥ 2 đơn ⇒ thêm dòng cộng khách.
  const soDon = new Map(gomTheo(tatCa, 'ten_khach_hang').map((ds) => [ds[0].ten_khach_hang, ds]));
  const kq = [];
  let dauKhach = null;
  out.forEach((d, i) => {
    const khach = d.ds[0].ten_khach_hang;
    if (!dauKhach || dauKhach.khach !== khach) { dauKhach = { ...d, khach, dauKhach: true, spanKhach: 0 }; kq.push(dauKhach); }
    else kq.push({ ...d, khach });
    dauKhach.spanKhach += 1;
    const tiep = out[i + 1];
    if (!tiep || tiep.ds[0].ten_khach_hang !== khach) {
      const ca = soDon.get(khach) || [];
      if (new Set(ca.map((r) => r.don_hang_id)).size > 1) kq.push({ congKhach: true, id: `cong-${khach}`, khach, ds: ca, dau: true, span: 1 });
    }
  });
  return kq;
}

export const dongTongPo = (rows) => ({ tong: true, id: 'tong', ds: rows, dau: true, span: 1 });
