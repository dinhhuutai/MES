// ─────────────────────────────────────────────────────────────────────────────
// XUẤT EXCEL "DANH SÁCH KIỂM TRA CHẤT LƯỢNG ĐẦU RA QCO" — đúng khuôn tờ người dùng gửi (14/10/2026), cho sidebar
// "Đã hoàn thành" của màn OQC (1 dòng / lượt OQC đang lọc).
//   Dòng 1 tên công ty · dòng 2 tiêu đề (nền xanh lá, gộp ngang) · dòng 3 "Từ ngày … Đến ngày …" ·
//   dòng 5 nhóm cột (Hàng hóa · In · Kết quả kiểm bốc mẫu · Phân loại · Chi tiết lỗi · Thông tin hàng in) ·
//   dòng 6 tên cột · dòng 7 hàng tiêu đề có NÚT LỌC (như tờ mẫu) · dữ liệu từ dòng 8.
// Nghĩa cột (tự chốt — chờ người dùng xác nhận):
//   · Số CT  = IDMES lượt OQC đã gửi ERP (khóa `soctcu` bên ERP); lượt chưa gửi được ⇒ trống.
//   · Barcode = mã tem ĐÚNG NHƯ NHÃN (15/17/13) · Lô sản xuất = mã lô tem (mig 114; tem 17 lấy lô tem gốc).
//   · In = SL in của tem (tem 17 = SL lô sửa) · Kiểm = lô qua OQC của lượt (`sl_qua_giao`; lượt không đạt nằm lại ⇒ trống)
//     · Còn lại = In − Kiểm (khi > 0).
//   · Kết quả kiểm bốc mẫu: Số lượng = SL bốc mẫu · SL Đạt = mẫu đạt · SL lỗi = mẫu lỗi. "Kiểu" + "Phân loại (lỗi nặng ·
//     lỗi nhẹ · hủy)" MES CHƯA GHI NHẬN ở màn OQC ⇒ để trống (ghi tay được). "Chi tiết lỗi" = lỗi cho giao (lượt Không đạt).
//   · Đánh giá = Đạt / NG (mọi lượt Không đạt, kể cả giao ngoại lệ — 03/12/2026).
//   · Owner cho giao · Lỗi cho giao (tên lỗi) = 2 cột riêng của lượt Không đạt (02/12/2026).
//   · Thông tin hàng in: Tổ (tổ in phiếu) · Chuyền in (mã ERP) · Dây chuyền (MTD/Banin/RB/MT/LG/MEP) · Nhà gia công · Ngày in (ngày ca
//     tem) · Loại ca (đuôi mã ngày ca) · Chuyền trưởng · KCS (người kiểm KCS gần nhất của tem) · Thông tin OQC = "LẦN n" ·
//     CHO GIAO · ghi chú OQC · Ghi chú = TRỐNG để nhập tay (10/12/2026).
//   · Cột Mục = 1 (dòng lượt) / 2 (dòng lỗi của lượt NG) — xem `laNg` bên dưới.
// Lazy import exceljs để không phình bundle chính.
// ─────────────────────────────────────────────────────────────────────────────
import { taiExcelJs } from '../../../utils/excelJs';
import { chuanMaChuyen } from '../../../utils/maChuyen';
import { ngayLocalISO } from '../../../utils/format';

const so = (v) => (v == null || v === '' ? null : Number(v));
const soKhac0 = (v) => { const n = so(v); return n ? n : null; };
// Ngày (chuỗi ISO có giờ / Date / 'YYYY-MM-DD') ⇒ Date 00:00 UTC theo NGÀY giờ trình duyệt (exceljs ghi đúng ngày).
const ngayExcel = (v) => {
  if (!v) return null;
  const s = typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : ngayLocalISO(v);
  const [y, m, d] = String(s || '').split('-').map(Number);
  return y && m && d ? new Date(Date.UTC(y, m - 1, d)) : null;
};
const dmy = (s) => (s ? String(s).slice(0, 10).split('-').reverse().join('/') : '');
const loaiCa = (maNgayCa) => {
  const m = /^\d{6}(.+)$/.exec(String(maNgayCa || '').trim());
  return m ? m[1] : '';
};
// Không đạt (kể cả giao ngoại lệ) ⇒ chỉ "NG" (03/12/2026, người dùng: "cột đánh giá cái nào không đạt cho ra chữ NG thôi").
const danhGia = (r) => {
  if (r.ket_qua === 'DAT') return 'Đạt';
  return r.ket_qua ? 'NG' : '';
};
// Tem 17 (của Sửa hoặc KCS một phần) có SL in = 0, số lượng lô nằm ở `sl_kcs_dat`.
const slIn = (r) => (so(r.sl_in_tem) ? so(r.sl_in_tem) : so(r.sl_kcs_dat_tem));

// LƯỢT NG (Không đạt = luôn cho giao ngoại lệ) ⇒ 2 DÒNG như tờ QCO cũ (10/12/2026):
//   · Mục 1 = dòng lượt: SL lỗi mẫu xếp mặc định vào "SL lỗi nhẹ", Đánh giá NG, thông tin cho giao (owner · lỗi · lý do);
//     ô "SL lỗi" + Chi tiết lỗi để trống.
//   · Mục 2 = dòng lỗi: lặp thông tin nhận diện (hàng hóa · barcode · lô · người kiểm · thông tin hàng in), CHỈ ghi
//     "SL lỗi" + Chi tiết lỗi; mọi ô số lượng khác trống (cộng cột không bị đếm 2 lần).
//   Lượt Đạt = 1 dòng Mục 1. Dòng Mục 2: cột có `v2(r, loi)` dùng `v2`, cột `chiDong1` trống, cột khác lặp như Mục 1.
const laNg = (r) => !!r.ket_qua && r.ket_qua !== 'DAT';
// Các DÒNG LỖI (Mục 2) của lượt NG — MỖI LỖI 1 DÒNG (10/12/2026, người dùng: "code có 3 lỗi … tách ra thành 3 dòng lỗi"):
//   · Có SL từng lỗi (`ds_loi_cho_giao[i].sl_loi`, nhập ở OQC từ 10/12) ⇒ mỗi lỗi 1 dòng, SL = SL của lỗi đó.
//   · 1 lỗi, chưa nhập SL ⇒ 1 dòng, SL = SL lỗi cho giao (09/12) → mẫu lỗi.
//   · Lượt cũ nhiều lỗi chưa có SL từng lỗi ⇒ 1 dòng gộp mã / tên ("L01, L05"), SL = mẫu lỗi (như trước).
// Trả [{ ma, ten, sl }] — `v2(r, loi)` của cột đọc phần tử này.
const dongLoi = (r) => {
  const ds = Array.isArray(r.ds_loi_cho_giao) ? r.ds_loi_cho_giao.filter(Boolean) : [];
  if (ds.length && ds.some((l) => l.sl_loi != null && l.sl_loi !== '')) {
    return ds.map((l) => ({ ma: l.ma_loi || '', ten: l.ten_loi || '', sl: soKhac0(l.sl_loi) }));
  }
  const sl = ds.length <= 1 ? (soKhac0(r.sl_loi_cho_giao) ?? soKhac0(r.sl_mau_loi)) : soKhac0(r.sl_mau_loi);
  return [{ ma: r.ma_loi_cho_giao || '', ten: r.ten_loi_cho_giao || '', sl }];
};
// Nhóm cột (dòng 5) — `n` = số cột của nhóm; nhóm 1 cột thì tiêu đề gộp DỌC 2 dòng 5–6.
const COT = [
  { h: 'Mục', w: 5, v: () => 1, v2: () => 2, so: true },
  { h: 'Số CT', w: 12, v: (r) => (r.id_mes ? String(r.id_mes) : '') },
  { h: 'Ngày', w: 11, v: (r) => ngayExcel(r.tg), ngay: true },
  { h: 'Khách hàng', w: 8, v: (r) => r.ten_khach_hang },
  { h: 'Đơn hàng', w: 16, v: (r) => r.ma_don_hang },
  { h: 'Mã hàng', w: 20, v: (r) => r.ma_hang, nhom: 'Hàng hóa' },
  { h: 'Màu vải', w: 14, v: (r) => r.mau_vai, nhom: 'Hàng hóa' },
  { h: 'Kích vải', w: 10, v: (r) => r.kich_vai, nhom: 'Hàng hóa' },
  { h: 'Kích phim', w: 12, v: (r) => r.kich_phim, nhom: 'Hàng hóa' },
  { h: 'Màu in', w: 12, v: (r) => r.mau_in, nhom: 'Hàng hóa' },
  { h: 'Độ in', w: 6, v: (r) => r.do_in, nhom: 'Hàng hóa' },
  { h: 'TCI', w: 6, v: (r) => r.tinh_chat_in, nhom: 'Hàng hóa' },
  { h: 'Barcode', w: 14, v: (r, i, ma) => ma(r) },
  { h: 'Lô sản xuất', w: 14, v: (r) => r.ma_lo },
  { h: 'SLĐH', w: 8, v: (r) => so(r.so_luong_don_hang), so: true, chiDong1: true },
  { h: 'In', w: 7, v: (r) => slIn(r), so: true, nhom: 'In', chiDong1: true },
  { h: 'Kiểm', w: 7, v: (r) => soKhac0(r.sl_qua_giao), so: true, nhom: 'In', chiDong1: true },
  { h: 'Còn lại', w: 7, v: (r) => { const a = slIn(r); const b = soKhac0(r.sl_qua_giao); return a != null && b != null && a - b > 0 ? a - b : null; }, so: true, nhom: 'In', chiDong1: true },
  { h: 'Kiểu', w: 6, v: () => '', nhom: 'Kết quả kiểm bốc mẫu' },
  { h: 'Số lượng', w: 8, v: (r) => so(r.so_luong_kiem), so: true, nhom: 'Kết quả kiểm bốc mẫu', chiDong1: true },
  { h: 'SL Đạt', w: 7, v: (r) => so(r.so_luong ?? r.sl_mau_dat), so: true, nhom: 'Kết quả kiểm bốc mẫu', chiDong1: true },
  // Lượt NG: SL lỗi chỉ ở dòng Mục 2; lượt Đạt (mẫu lỗi = 0) ⇒ trống.
  { h: 'SL lỗi', w: 7, v: (r) => (laNg(r) ? null : soKhac0(r.sl_mau_loi)), v2: (r, loi) => loi.sl, so: true, nhom: 'Kết quả kiểm bốc mẫu' },
  { h: 'SL lỗi nặng', w: 7, v: () => null, so: true, nhom: 'Phân loại', chiDong1: true },
  // Lỗi của lượt NG (đã cho giao) MẶC ĐỊNH là lỗi nhẹ (10/12/2026) — ghi tay sang "lỗi nặng" nếu cần.
  { h: 'SL lỗi nhẹ', w: 7, v: (r) => (laNg(r) ? soKhac0(r.sl_mau_loi) : null), so: true, nhom: 'Phân loại', chiDong1: true },
  { h: 'SL hủy', w: 7, v: () => null, so: true, nhom: 'Phân loại', chiDong1: true },
  { h: 'Đánh giá', w: 10, v: (r) => danhGia(r), nhom: 'Phân loại', chiDong1: true },
  // Chi tiết lỗi = LỖI CHO GIAO chọn ở Danh mục lỗi khi Không đạt (01/12/2026) — CHỈ ở dòng Mục 2, mỗi lỗi 1 dòng (`dongLoi`).
  { h: 'Mã lỗi', w: 8, v: () => '', v2: (r, loi) => loi.ma, nhom: 'Chi tiết lỗi' },
  { h: 'Tên lỗi', w: 12, v: () => '', v2: (r, loi) => loi.ten, nhom: 'Chi tiết lỗi' },
  { h: 'Số lượng', w: 8, v: () => null, v2: (r, loi) => loi.sl, so: true, nhom: 'Chi tiết lỗi' },
  // Owner + lỗi cho giao của lượt Không đạt — CỘT RIÊNG (02/12/2026), ở dòng Mục 1. Lỗi = TÊN lỗi (nhiều lỗi nối ", "),
  //   thiếu tên ⇒ mã. Lượt Đạt / lượt cũ ⇒ trống.
  { h: 'Owner cho giao', w: 18, v: (r) => r.owner_cho_giao || '', chiDong1: true },
  { h: 'Lỗi cho giao', w: 22, v: (r) => r.ten_loi_cho_giao || r.ma_loi_cho_giao || '', chiDong1: true },
  // SL lỗi cho giao (09/12/2026) — nhập ở OQC Không đạt, không bắt buộc; trống ⇒ ô trống.
  { h: 'SL lỗi cho giao', w: 10, v: (r) => (r.sl_loi_cho_giao == null || r.sl_loi_cho_giao === '' ? null : Number(r.sl_loi_cho_giao)), so: true, chiDong1: true },
  { h: 'Nhân viên kiểm', w: 20, v: (r) => r.nguoi_kiem || r.nguoi }, // người kiểm nhập lúc xác nhận (01/12/2026), lượt cũ = người bấm
  { h: 'Tổ', w: 6, v: (r) => r.ma_to, nhom: 'Thông tin hàng in' },
  { h: 'Chuyền in', w: 8, v: (r) => (r.ma_chuyen ? chuanMaChuyen(r.ma_chuyen) : ''), nhom: 'Thông tin hàng in' },
  { h: 'Dây chuyền', w: 8, v: (r) => r.day_chuyen, nhom: 'Thông tin hàng in' },
  // Nhà gia công của lệnh (gộp mọi đợt của lệnh — BE `TEM_INFO_LATERAL`), lệnh in tại xưởng ⇒ trống.
  { h: 'Nhà gia công', w: 16, v: (r) => r.nha_gia_cong, nhom: 'Thông tin hàng in' },
  { h: 'Ngày in', w: 11, v: (r) => ngayExcel(r.ngay_ca || r.ngay_in_tem), ngay: true, nhom: 'Thông tin hàng in' },
  { h: 'Loại ca', w: 6, v: (r) => loaiCa(r.ma_ngay_ca), nhom: 'Thông tin hàng in' },
  { h: 'Chuyền trưởng', w: 16, v: (r) => r.chuyen_truong, nhom: 'Thông tin hàng in' },
  { h: 'KCS', w: 16, v: (r) => r.nguoi_kcs, nhom: 'Thông tin hàng in' },
  // "Thông tin OQC" (trước 10/12/2026 tên "Ghi chú") = "LẦN n" · ĐÃ TRẢ VỀ · GỬI KH KIỂM TRA · CHO GIAO (lý do) · ghi chú OQC
  //   — không giờ OQC (giờ ở cột Ngày), không tên lỗi (đã có cột riêng). Chỉ ở dòng Mục 1.
  {
    h: 'Thông tin OQC', w: 28, nhom: 'Thông tin hàng in', chiDong1: true,
    // + "ĐÃ TRẢ VỀ n LẦN" (03/12/2026 — tem từng bị OQC trả về KCS / Sửa trước lượt này, BE `so_lan_tra_ve`).
    v: (r) => [Number(r.lan_kiem_cua_phan) > 0 ? `LẦN ${r.lan_kiem_cua_phan}` : '',
      Number(r.so_lan_tra_ve) > 0 ? `ĐÃ TRẢ VỀ ${r.so_lan_tra_ve} LẦN${r.ly_do_tra_ve ? ` (${r.ly_do_tra_ve})` : ''}` : '',
      r.gui_kh_kiem_tra ? 'GỬI KH KIỂM TRA' : '',
      laNg(r) ? `CHO GIAO${r.ly_do_cho_giao ? `: ${r.ly_do_cho_giao}` : ''}` : '',
      r.ghi_chu_oqc || ''].filter(Boolean).join(' · '),
  },
  // Ghi chú = GHI CHÚ LỖI CHO GIAO nhập ở form OQC Không đạt (10/12/2026, BE `ghi_chu_loi_cho_giao`), chỉ dòng Mục 1;
  //   không nhập ⇒ trống để ghi tay trên file.
  { h: 'Ghi chú', w: 24, v: (r) => r.ghi_chu_loi_cho_giao || '', nhom: 'Thông tin hàng in', chiDong1: true },
];
export const SO_COT_OQC = COT.length;

/**
 * @param {Array} rows   dòng "Đã hoàn thành" của màn OQC (đang lọc)
 * @param {{tuNgay: string, denNgay?: string, maTem: (r) => string}} o  `maTem` = hàm hiện mã tem như nhãn (của trang)
 */
export default async function exportDanhSachOqc(rows, { tuNgay, denNgay, maTem }, fileName = 'danh-sach-kiem-tra-oqc') {
  const ExcelJS = await taiExcelJs();
  const ma = maTem || ((r) => r.ma || '');
  // Tờ mẫu xếp theo thời gian tăng dần (panel đang mới → cũ).
  const ds = [...(rows || [])].sort((a, b) => new Date(a.tg) - new Date(b.tg));
  const N = COT.length;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('QCO', { views: [{ state: 'frozen', ySplit: 7, xSplit: 0 }] });
  ws.columns = COT.map((c) => ({ width: c.w }));
  const thin = { style: 'thin', color: { argb: 'FF808080' } };
  const border = { top: thin, left: thin, bottom: thin, right: thin };
  const giua = { horizontal: 'center', vertical: 'middle', wrapText: true };

  ws.getCell(1, 1).value = 'CÔNG TY TNHH THUẬN HƯNG LONG AN';
  ws.getCell(1, 1).font = { bold: true, size: 11 };
  ws.mergeCells(2, 1, 2, N);
  ws.getCell(2, 1).value = 'DANH SÁCH KIỂM TRA CHẤT LƯỢNG ĐẦU RA QCO';
  ws.getCell(2, 1).font = { bold: true, size: 14, color: { argb: 'FFC00000' } };
  ws.getCell(2, 1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF92D050' } };
  ws.getCell(2, 1).alignment = giua;
  ws.getRow(2).height = 26;
  ws.mergeCells(3, 1, 3, N);
  ws.getCell(3, 1).value = `Từ ngày ${dmy(tuNgay)} Đến ngày ${dmy(denNgay || tuNgay)}`;
  ws.getCell(3, 1).alignment = giua;

  // Dòng 5–6: nhóm cột + tên cột. Cột không nhóm gộp dọc 5–6.
  let i = 0;
  while (i < N) {
    const c = COT[i];
    if (!c.nhom) {
      ws.mergeCells(5, i + 1, 6, i + 1);
      ws.getCell(5, i + 1).value = c.h;
      i += 1;
    } else {
      let j = i;
      while (j + 1 < N && COT[j + 1].nhom === c.nhom) j += 1;
      if (j > i) ws.mergeCells(5, i + 1, 5, j + 1);
      ws.getCell(5, i + 1).value = c.nhom;
      for (let k = i; k <= j; k += 1) ws.getCell(6, k + 1).value = COT[k].h;
      i = j + 1;
    }
  }
  for (let r = 5; r <= 7; r += 1) {
    for (let c = 1; c <= N; c += 1) {
      const cell = ws.getCell(r, c);
      cell.font = { bold: true, size: 9 };
      cell.alignment = giua;
      cell.border = border;
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: r === 7 ? 'FFFFFFFF' : 'FFF2F2F2' } };
    }
  }
  ws.getRow(5).height = 18;
  ws.getRow(6).height = 30;
  // Dòng 7: hàng tiêu đề có nút lọc (như tờ mẫu — tên cột lặp lại).
  COT.forEach((c, k) => { ws.getCell(7, k + 1).value = c.h; });
  ws.autoFilter = { from: { row: 7, column: 1 }, to: { row: 7, column: N } };

  // Lượt NG ⇒ dòng Mục 1 + dòng Mục 2 (dòng lỗi), cả 2 tô vàng như tờ QCO cũ.
  const vang = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFF00' } };
  // `loi` = 1 phần tử của `dongLoi(r)` ⇒ dòng Mục 2; null ⇒ dòng Mục 1.
  const ghiDong = (r, idx, loi) => {
    const row = ws.addRow(COT.map((c) => {
      let v;
      if (loi && c.chiDong1) v = null;
      else if (loi && c.v2) v = c.v2(r, loi);
      else v = c.v(r, idx, ma);
      if (c.ngay) return v || null;
      if (c.so) return v == null || v === '' ? null : Number(v);
      return v == null ? '' : String(v);
    }));
    const ng = laNg(r);
    row.eachCell({ includeEmpty: true }, (cell, col) => {
      const c = COT[col - 1];
      if (!c) return;
      cell.border = border;
      cell.font = { size: 9 };
      cell.alignment = { vertical: 'middle', horizontal: c.so || c.ngay ? 'right' : 'left', wrapText: !c.so && !c.ngay };
      if (c.ngay) cell.numFmt = 'dd/mm/yyyy';
      if (c.so) cell.numFmt = '#,##0';
      if (ng) cell.fill = vang;
    });
  };
  ds.forEach((r, idx) => {
    ghiDong(r, idx, null);
    if (laNg(r)) dongLoi(r).forEach((loi) => ghiDong(r, idx, loi));
  });

  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const ngayFile = [tuNgay, denNgay && denNgay !== tuNgay ? denNgay : ''].filter(Boolean).map((d) => String(d).replace(/-/g, '')).join('-');
  a.href = url; a.download = `${fileName}-${ngayFile}.xlsx`;
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}
