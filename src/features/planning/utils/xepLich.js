// ─────────────────────────────────────────────────────────────────────────────
// KẾ HOẠCH TỰ ĐỘNG — THUẬT TOÁN XẾP LỊCH KHU MÁY (13/12/2026). Hàm thuần, không phụ thuộc React ⇒ kéo thả tính lại ngay tại chỗ.
//
// VÀO: `duLieu` = GET /ke-hoach-tu-dong · `dsViec` = đợt đã gom cùng code phần · `sua` = phần người dùng đã sửa (chưa ghi gì xuống DB):
//   { ghim: khối đặt tay, nhom: các phần in ghép chạy chung, nhap: bản nháp của kế hoạch ĐÃ xác nhận }. Gọi qua `tinhLich`;
//   các thao tác kéo / ghép / chèn / đổi chỗ ở `thaoTacLich.js`.
// RA : { may: [{ ma, ca, ban, khoi, don, … }], khoi, chuaDinhMuc, chuaXep, deLai }. Mọi mốc là PHÚT (xem `phut` / `gioChuoi`).
//
// LUẬT:
//  1. Giờ in = SL ÷ (định mức SP/giờ × hệ số tốc độ của máy). Set in chung 1 HSKT (inset ≠ 0) = 1 KHỐI: các code phần chạy
//     song song, giờ = code phần lâu nhất; xác nhận ra mỗi code phần 1 lệnh.
//     Người dùng ghép tay nhiều phần in (`nhom`) ⇒ y như set: chung máy, chung giờ, mỗi phần in theo định mức của nó.
//  2. Thứ tự xếp: kế hoạch đã xác nhận ⇒ khối GHIM theo thứ tự giờ (vướng việc trước thì tự lùi, không bao giờ chồng) ⇒ hạn giao sớm ⇒ đã Ready ⇒ cùng mã hàng ⇒ cùng phim ⇒ SL lớn. Đợt chưa Ready không xếp vào ca đang chạy.
//  3. Máy: trong các máy HSKT cho chạy, chọn máy XONG SỚM NHẤT (bằng nhau ⇒ máy bắt đầu sớm ⇒ số máy nhỏ).
//  4. Mỗi khối nằm gọn trong 1 CA (trừ `nghi_ca` phút cuối ca). Không đủ giờ ⇒ giảm SL cho vừa ca, phần dư thành khối của ca sau cùng máy.
//     Đuôi ≤ `LAN_GIO` phút được lấn vào phần nghỉ cuối ca; mẩu < `KHOI_MIN` phút không tách.
//  5. Giữa 2 phần in: `nghi_phan_in` phút · cùng phim khác màu: `nghi_cung_phim` · cùng phần in / cùng set: 0.
//  6. Lệnh đã lên máy giữ giờ người lập gõ; SL còn lại ÷ định mức dài hơn ⇒ kéo dài, lệnh sau lùi theo. Lệnh trễ chưa chạy ⇒ nối
//     ngay sau lệnh đang chạy. Các lệnh người lập đặt trùng giờ ⇒ coi là chạy song song (chung kế hoạch).
//  7. Phần in có gán SL MỖI NGÀY (`sl_ngay` trên dòng): mỗi ngày kế hoạch (ngày của CA) chỉ xếp đúng số đó, trừ phần đã có kế hoạch trong
//     ngày, lặp tới khi hết SL. Xếp SAU khối ghim, TRƯỚC các phần in khác; ngày nào không đủ chỗ thì dồn về các ngày sau. Ưu tiên máy đang / đã in
//     phần đó. SL người dùng gõ tay thắng số gán của ngày đó.
// ─────────────────────────────────────────────────────────────────────────────

export const KHOI_MIN = 60;
export const LAN_GIO = 30;
const KHOI_MIN_CHEN = 240; // chỉ chen phần dở vào giữa 2 việc khác khi khe đủ dài (chen là tốn thêm 1 lần dọn máy)
const LAM_TRON = 5;
const NGAY = 1440;

export function phut(chuoi) {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(String(chuoi || ''));
  return m ? Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)) / 60000) : null;
}
const p2 = (n) => String(n).padStart(2, '0');
export function gioChuoi(p) {
  const t = new Date(Math.round(p) * 60000);
  return `${t.getUTCFullYear()}-${p2(t.getUTCMonth() + 1)}-${p2(t.getUTCDate())}T${p2(t.getUTCHours())}:${p2(t.getUTCMinutes())}`;
}
export const gioPhut = (p) => gioChuoi(p).slice(11);
export const ngayCua = (p) => gioChuoi(p).slice(0, 10);
export const ngayNgan = (ngay) => `${ngay.slice(8, 10)}/${ngay.slice(5, 7)}`;
const THU = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
export const thuCua = (ngay) => THU[new Date(phut(ngay) * 60000).getUTCDay()];

export const lenTron = (p) => Math.ceil(p / LAM_TRON) * LAM_TRON;
export const khoaPhim = (maPhan) => String(maPhan || '').replace(/-C\d+$/i, ''); // gương BE `utils/dinhMucMay.js`

// ----- CA CỦA TỪNG MÁY -----
export const khoaCa = (c) => `${c.ngay}|${c.ma}`;
export function caDangMo(c, may, caiDat) {
  const doi = caiDat.ca_doi || {};
  const v = doi[`${khoaCa(c)}|${may}`] || doi[`${khoaCa(c)}|*`];
  if (v) return v === 'CHAY';
  return !(caiDat.nghi_chu_nhat && thuCua(c.ngay) === 'CN');
}
function caTheoMay(duLieu, may) {
  return duLieu.ca.map((c) => {
    const bd = phut(c.bd); const kt = phut(c.kt);
    return { ...c, khoa: khoaCa(c), bd, kt, ktSx: Math.max(bd, kt - (duLieu.cai_dat.nghi_ca || 0)), mo: caDangMo(c, may, duLieu.cai_dat) };
  });
}

// Hệ số tốc độ: 'DINH_MUC' ⇒ 1; 'THUC_TE' ⇒ tỉ lệ thật của máy (máy chưa đủ số liệu ⇒ trung bình các máy).
export function heSoMay(duLieu) {
  const that = duLieu.may.map((m) => m.toc_do_that).filter((x) => x > 0);
  const tb = that.length ? that.reduce((s, x) => s + x, 0) / that.length : 1;
  return Object.fromEntries(duLieu.may.map((m) => [m.ma,
    duLieu.cai_dat.toc_do === 'THUC_TE' ? Math.min(1.2, Math.max(0.3, m.toc_do_that || tb)) : 1]));
}

// Làm `can` phút kể từ `tu`, chỉ tính trong ca đang mở → { bd, kt }.
function lamTrongCa(tu, can, dsCa) {
  let con = can; let bd = null;
  for (const c of dsCa) {
    if (!c.mo || c.ktSx <= tu) continue;
    const s = Math.max(tu, c.bd);
    if (bd == null) bd = s;
    if (con <= c.ktSx - s) return { bd, kt: s + con };
    con -= c.ktSx - s;
  }
  const cuoi = Math.max(tu, dsCa.length ? dsCa[dsCa.length - 1].kt : tu);
  return { bd: bd == null ? cuoi : bd, kt: cuoi + con };
}

// Nghỉ giữa việc `a` (trước) và `b` (sau): mỗi việc = { pin: Set, phim: Set, nhom }.
function nghiGiua(a, b, caiDat) {
  if (!a || !b) return 0;
  if (a.nhom && a.nhom === b.nhom) return 0;
  if ([...b.pin].some((x) => a.pin.has(x))) return 0;
  if ([...b.phim].some((x) => a.phim.has(x))) return caiDat.nghi_cung_phim;
  return caiDat.nghi_phan_in;
}
export const dauViec = (ds, nhom) => ({ pin: new Set(ds.map((r) => r.phan_in_id)), phim: new Set(ds.map((r) => khoaPhim(r.ma_phan))), nhom: nhom || null });

// Chèn khoảng bận, giữ thứ tự theo giờ.
function themBan(ds, x) { ds.push(x); ds.sort((a, b) => a.bd - b.bd || a.kt - b.kt); }

// ----- LỆNH ĐÃ LÊN MÁY -----
// Kế hoạch đã xác nhận còn SỬA / DỜI / HỦY được: kế hoạch tạm, hoặc lệnh chưa xác nhận chạy.
export const banDoiDuoc = (r) => r.trang_thai === 'KE_HOACH_TAM' || (['RELEASE_1', 'RELEASE_2'].includes(r.trang_thai) && !(r.da_in > 0));
// Chồng bản nháp `nhap` = { [id]: { may, bd, kt, sl?, tho? } } (phút) lên dữ liệu máy chủ; `goc` = kế hoạch đang lưu.
export function apNhap(ban, nhap) {
  if (!nhap || !Object.keys(nhap).length) return ban;
  return ban.map((r) => {
    const n = nhap[r.id];
    if (!n || !banDoiDuoc(r)) return r;
    return { ...r, may: n.may, bd: gioChuoi(n.bd), kt: gioChuoi(n.kt), ngay: ngayCua(n.bd), sl: n.sl ?? r.sl, tho_in: n.tho ?? r.tho_in,
      sp_gio: n.may === r.may ? r.sp_gio : ((r.dm || {})[n.may] || null), goc: r };
  });
}
function tinhBan(rows, dsCa, heSo, bayGio, caiDat) {
  const xong = []; const chay = []; const cho = [];
  rows.forEach((r) => {
    const con = Math.max(0, r.sl - r.da_in);
    const x = { ...r, con, bdKh: phut(r.bd), ktKh: phut(r.kt), doi: banDoiDuoc(r) };
    x.go = Math.max(0, (x.ktKh ?? 0) - (x.bdKh ?? 0)); // số phút người lập gõ
    if (r.trang_thai === 'HOAN_TAT' || (con === 0 && r.da_in > 0)) xong.push(x);
    else if (r.trang_thai === 'SAN_XUAT' && r.da_in > 0) chay.push(x);
    else cho.push(x);
  });
  const phutCan = (x) => (x.sp_gio > 0 ? Math.ceil((x.con / (x.sp_gio * heSo)) * 60) : 0);
  const out = []; const khoang = [];

  xong.forEach((x) => {
    const bd = Math.min(phut(x.tem_dau) ?? x.bdKh ?? bayGio, bayGio);
    const kt = Math.min(Math.max(phut(x.tem_cuoi) ?? x.ktKh ?? bd, bd), bayGio);
    out.push({ ...x, tt: 'XONG', bd, kt });
    themBan(khoang, { bd, kt, viec: dauViec([x]), ids: [x.id], tt: 'XONG' });
  });

  let conTro = bayGio; let truoc = khoang.length ? khoang[khoang.length - 1] : null;
  if (chay.length) {
    let kt = bayGio;
    const bd = Math.min(...chay.map((x) => phut(x.tem_dau) ?? bayGio));
    chay.forEach((x) => {
      const r = lamTrongCa(bayGio, phutCan(x), dsCa);
      kt = Math.max(kt, r.kt);
      out.push({ ...x, tt: 'DANG_CHAY', bd: Math.min(phut(x.tem_dau) ?? bayGio, bayGio), kt: r.kt });
    });
    truoc = { bd, kt, viec: dauViec(chay), ids: chay.map((x) => x.id), tt: 'DANG_CHAY' };
    themBan(khoang, truoc);
    conTro = kt;
  }

  // Gom các lệnh người lập đặt CHỒNG giờ nhau (chạy song song) thành 1 cụm rồi xếp cụm theo giờ kế hoạch.
  const ds = cho.map((x) => ({ ...x, bdKh: x.bdKh ?? phut(x.ngay) })).sort((a, b) => a.bdKh - b.bdKh || a.ktKh - b.ktKh);
  const cum = [];
  ds.forEach((x) => {
    const c = cum[cum.length - 1];
    if (c && (x.bdKh === c.bd || x.bdKh < c.ktMin)) { c.ds.push(x); c.ktMin = Math.min(c.ktMin, x.ktKh ?? x.bdKh); } else {
      cum.push({ bd: x.bdKh, ktMin: x.ktKh ?? x.bdKh, ds: [x] });
    }
  });
  cum.forEach((c) => {
    const viec = dauViec(c.ds);
    const tre = c.bd < conTro;
    const tu = tre ? Math.max(conTro, truoc ? truoc.kt + nghiGiua(truoc.viec, viec, caiDat) : 0) : c.bd; // việc trước xong lâu rồi ⇒ khỏi chờ dọn thêm
    let bdCum = Infinity; let ktCum = -Infinity;
    c.ds.forEach((x) => {
      const { go } = x; const can = phutCan(x);
      const r = !tre && go >= can ? { bd: x.bdKh, kt: x.ktKh } : lamTrongCa(tre ? tu : x.bdKh, Math.max(can, tre ? Math.min(go, NGAY) : 0, 15), dsCa);
      bdCum = Math.min(bdCum, r.bd); ktCum = Math.max(ktCum, r.kt);
      out.push({ ...x, tt: x.trang_thai === 'KE_HOACH_TAM' ? 'TAM' : 'CHO', bd: r.bd, kt: r.kt, lui: r.bd - x.bdKh > 5 });
    });
    truoc = { bd: bdCum, kt: ktCum, viec, ids: c.ds.map((x) => x.id), tt: 'CHO', doi: c.ds.every((x) => x.doi) };
    themBan(khoang, truoc);
    conTro = Math.max(conTro, ktCum);
  });
  return { ban: out, khoang };
}

// ----- SL MỖI NGÀY -----
export const khoaNgay = (g) => g.khoa_ngay || g.phan_in_id; // phần in × công đoạn (BE tính)
export const ngayKhoi = (k) => (k.ca ? k.ca.ngay : ngayCua(k.bd));
// Dòng của set in chung chưa gán số mà dòng khác đã gán ⇒ theo số lớn nhất (cùng khuôn, in cùng lượt). Không dòng nào gán ⇒ null.
function slNgayCua(dong) {
  const co = dong.map((g) => Number(g.sl_ngay) || 0).filter((n) => n > 0);
  return co.length ? Object.fromEntries(dong.map((g) => [g._key, Number(g.sl_ngay) > 0 ? Number(g.sl_ngay) : Math.max(...co)])) : null;
}
// Phần `con` được xếp trong ngày `ngay` (`dung` = { 'khóa|ngày': SL đã có kế hoạch }); dòng không gán số thì không giới hạn.
const catNgay = (v, con, dung, ngay) => Object.fromEntries(v.dong.map((g) => {
  const q = v.slNgay[g._key];
  return [g._key, q ? Math.max(0, Math.min(con[g._key], q - (dung[`${khoaNgay(g)}|${ngay}`] || 0))) : con[g._key]];
}));
const congDung = (dung, dong, ngay, sl) => dong.forEach((g) => { const k = `${khoaNgay(g)}|${ngay}`; dung[k] = (dung[k] || 0) + (sl[g._key] || 0); });

// ----- VIỆC CHỜ XẾP -----
// `dong` = các dòng đã gom cùng code phần (`gomDotCungCodePhan`). Set in chung 1 HSKT ⇒ 1 việc nhiều dòng.
export function taoViec(dong) {
  const nhom = new Map();
  dong.forEach((g) => {
    if (!(Number(g.con_release) > 0)) return;
    const set = Number(g.hskt_inset) !== 0 && g.hskt_id;
    const k = set ? `H:${g.hskt_id}|${g.qc_done ? 'R' : 'C'}` : g._key;
    if (!nhom.has(k)) nhom.set(k, []);
    nhom.get(k).push(g);
  });
  return [...nhom.entries()].map(([id, ds]) => {
    const han = ds.map((g) => g.han_giao_hang).filter(Boolean).sort()[0] || null;
    return {
      id, dong: ds, ready: ds.every((g) => g.qc_done), han, dm: ds[0].dm || {}, hskt_id: ds[0].hskt_id, barcode_hskt: ds[0].barcode_hskt,
      ma_hang: ds[0].ma_hang, khach: ds[0].ten_khach_hang, tongSl: ds.reduce((s, g) => s + Number(g.con_release), 0),
      dau: dauViec(ds, ds[0].hskt_id && ds.length > 1 ? ds[0].hskt_id : null), slNgay: slNgayCua(ds),
    };
  });
}

// Các phần in người dùng kéo vào CHUNG 1 kế hoạch (`nhom` = { [mã nhóm]: [id việc, …] }) ⇒ gộp thành 1 việc nhiều dòng, như set.
export function gopNhom(dsViec, nhom = {}) {
  const theoId = new Map(dsViec.map((v) => [v.id, v])); const trong = new Set(); const moi = [];
  Object.entries(nhom).forEach(([id, ids]) => {
    const tv = ids.map((i) => theoId.get(i)).filter((v) => v && !trong.has(v.id));
    if (tv.length < 2) return;
    tv.forEach((v) => trong.add(v.id));
    const dong = tv.flatMap((v) => v.dong); const chu = (k) => [...new Set(tv.map((v) => v[k]).filter(Boolean))].join(', ');
    const dm = {};
    Object.keys(tv[0].dm).forEach((ma) => {
      const ds = tv.map((v) => v.dm[ma]);
      if (ds.every((d) => d && d.sp_gio > 0)) dm[ma] = { sp_gio: Math.min(...ds.map((d) => d.sp_gio)), nguon: ds.every((d) => d.nguon === ds[0].nguon) ? ds[0].nguon : null };
    });
    moi.push({
      id, thanhVien: tv, dong, ready: tv.every((v) => v.ready), han: tv.map((v) => v.han).filter(Boolean).sort()[0] || null, dm,
      dmDong: Object.fromEntries(tv.flatMap((v) => v.dong.map((g) => [g._key, v.dm]))), hskt_id: null, barcode_hskt: chu('barcode_hskt'),
      ma_hang: chu('ma_hang'), khach: chu('khach'), tongSl: tv.reduce((s, v) => s + v.tongSl, 0), dau: dauViec(dong, id),
      slNgay: tv.some((v) => v.slNgay) ? Object.assign({}, ...tv.map((v) => v.slNgay || {})) : null,
    });
  });
  return trong.size ? [...moi, ...dsViec.filter((v) => !trong.has(v.id))] : dsViec;
}

// Tốc độ từng dòng của 1 việc trên 1 máy → { [khóa dòng]: SP/giờ }; có dòng chưa có định mức ⇒ null (máy này không chạy được cả nhóm).
function spViec(v, ma, heSo) {
  const out = {};
  for (const g of v.dong) {
    const d = (v.dmDong ? v.dmDong[g._key] : v.dm)[ma];
    if (!d || !(d.sp_gio > 0)) return null;
    out[g._key] = d.sp_gio * heSo;
  }
  return out;
}
export const slMax = (con) => Math.max(0, ...Object.values(con));
// Số phút in của 1 khối = dòng lâu nhất (các dòng chạy song song).
export const phutKhoi = (slMap, sp) => (sp ? Math.max(LAM_TRON, lenTron(Math.max(0, ...Object.entries(slMap).map(([k, n]) => (n > 0 ? Math.ceil((n / sp[k]) * 60) : 0))))) : 0);
// SL làm được trong `p` phút, tròn chục xuống; làm hết được phần còn lại thì lấy đủ số lẻ.
export function slTrongPhut(con, p, sp) {
  return Object.fromEntries(Object.entries(con).map(([k, v]) => {
    const duoc = Math.floor((sp[k] * p) / 60 + 1e-6);
    return [k, v <= duoc ? v : Math.min(v, duoc >= 100 ? Math.floor(duoc / 10) * 10 : duoc)];
  }));
}
const congSl = (a, b) => Object.fromEntries(Object.keys(a).map((k) => [k, a[k] + (b[k] || 0)]));
const truSl = (con, sl) => Object.fromEntries(Object.entries(con).map(([k, v]) => [k, Math.max(0, v - (sl[k] || 0))]));

// Lùi `s` tới khi không còn nằm trong việc nào và đã đủ giờ dọn máy sau việc đứng trước.
const doiMotLuot = (khoang, s, dau, caiDat) => khoang.reduce((m, k) => (k.bd <= s ? Math.max(m, lenTron(k.kt + nghiGiua(k.viec, dau, caiDat))) : m), s);
export function thoatBan(khoang, tu, dau, caiDat) {
  let s = tu; let moi = doiMotLuot(khoang, s, dau, caiDat);
  while (moi !== s) { s = moi; moi = doiMotLuot(khoang, s, dau, caiDat); }
  return s;
}
// Khoảng [bd, kt] có chạm việc nào không (tính cả giờ dọn máy hai phía).
export const vuongViec = (khoang, bd, kt, dau, caiDat) => khoang.some((k) => k.bd - nghiGiua(dau, k.viec, caiDat) < kt && k.kt + nghiGiua(k.viec, dau, caiDat) > bd);
const viecSauMoc = (khoang, s) => khoang.find((k) => k.bd > s); // `khoang` xếp theo giờ bắt đầu

const dauKhoi = (viec, sl) => dauViec(viec.dong.filter((g) => sl[g._key] > 0), viec.dau.nhom);
// Xếp phần SL `con` của 1 việc lên 1 máy, từ phút `tu` → { khoi: [{ bd, kt, sl, ca }], con, xong }.
export function thuXep({ viec, con, sp, dsCa, khoang, tu, caiDat, minChen = KHOI_MIN_CHEN }) {
  const tam = khoang.slice(); const khoi = []; let conLai = con;
  for (const c of dsCa) {
    if (!c.mo || c.ktSx <= tu) continue;
    let s = lenTron(Math.max(c.bd, tu));
    while (s < c.ktSx && slMax(conLai) > 0) {
      const dau = dauKhoi(viec, conLai);
      s = thoatBan(tam, s, dau, caiDat);
      if (s >= c.ktSx) break;
      const sau = viecSauMoc(tam, s);
      const hanSau = sau ? sau.bd - nghiGiua(dau, sau.viec, caiDat) : Infinity;
      const can = phutKhoi(conLai, sp);
      const het = Math.min(c.ktSx, hanSau);
      const duLan = Math.min(c.kt, hanSau);
      if (s + can <= het || (s + can <= duLan && s + can - c.ktSx <= LAN_GIO)) {
        const k = { bd: s, kt: s + can, sl: conLai, ca: c };
        khoi.push(k); themBan(tam, { bd: k.bd, kt: k.kt, viec: dau });
        conLai = truSl(conLai, conLai);
        break;
      }
      const dai = Math.floor((het - s) / LAM_TRON) * LAM_TRON;
      const toiThieu = hanSau < c.ktSx ? minChen : KHOI_MIN;
      const sl = dai >= toiThieu ? slTrongPhut(conLai, dai, sp) : null;
      if (sl && slMax(sl) > 0) {
        const k = { bd: s, kt: s + phutKhoi(sl, sp), sl, ca: c };
        khoi.push(k); themBan(tam, { bd: k.bd, kt: k.kt, viec: dau });
        conLai = truSl(conLai, sl);
      }
      if (!sau || sau.bd >= c.ktSx) break;
      s = Math.max(s + LAM_TRON, sau.kt); // nhảy qua việc kế tiếp, tìm khe sau nó trong cùng ca
    }
    if (slMax(conLai) <= 0) break;
  }
  return { khoi, con: conLai, xong: slMax(conLai) <= 0 };
}

// Trạng thái hạn giao của mốc xong `kt`: 'TRE' = sau ngày hạn giao · 'SAT' = đúng ngày hạn giao.
export function trangThaiHan(kt, han) {
  if (!han) return null;
  const h = phut(String(han).slice(0, 10));
  if (kt > h + NGAY) return 'TRE';
  return kt > h ? 'SAT' : null;
}

// Xếp phần của ĐÚNG 1 NGÀY (ngày đầu tiên còn chỗ) lên máy `m`.
function xepMotNgay({ v, con, sp, m, tu, caiDat, dung, minChen }) {
  for (const ngay of new Set(m.ca.map((c) => c.ngay))) {
    const cat = catNgay(v, con, dung, ngay);
    const kq = slMax(cat) > 0 ? thuXep({ viec: v, con: cat, sp, dsCa: m.ca.filter((c) => c.ngay === ngay), khoang: m.khoang, tu, caiDat, minChen }) : null;
    if (kq && kq.khoi.length) return kq.khoi;
  }
  return [];
}

const soMay = (ma) => Number(String(ma).replace(/\D/g, '')) || 999;

// `ghim` = { [viecId]: { bo: true } | { khoi: [chỗ đặt, …] } }. 1 chỗ đặt = { may, bd, … } + một trong hai:
//   · `sl: { [khóa dòng]: n }` = SL người dùng gõ; phần dư tự xếp từ ca kế tiếp cùng máy · `het: true` = chạy hết phần còn lại, nối các ca liền nhau
//     (việc có SL mỗi ngày ⇒ đúng phần của 1 ngày, các ngày sau tự xếp tiếp cùng máy).
//   `bd` là giờ sớm nhất: vướng việc khác thì lùi. `stt` = thứ tự khi trùng giờ. `chung` = id kế hoạch đã xác nhận mà nó chạy chung (đi theo giờ của kế hoạch đó).
export function xepLich(duLieu, dsViec, ghim = {}) {
  const caiDat = duLieu.cai_dat;
  const bayGio = phut(duLieu.bay_gio);
  const heSo = heSoMay(duLieu);
  const may = duLieu.may.map((m) => {
    const ca = caTheoMay(duLieu, m.ma);
    const { ban, khoang } = tinhBan(duLieu.ban.filter((r) => r.may === m.ma), ca, heSo[m.ma], bayGio, caiDat);
    return { ...m, ca, ban, khoang, heSo: heSo[m.ma], khoi: [], don: [] };
  });
  const theoMa = Object.fromEntries(may.map((m) => [m.ma, m]));
  const spCua = (v, ma) => spViec(v, ma, heSo[ma]);
  const caHienTai = (m) => m.ca.find((c) => c.bd <= bayGio && bayGio < c.kt);

  const chuaDinhMuc = []; const chuaXep = []; const deLai = [];
  // SL đã có kế hoạch theo ngày: `daBan` = kế hoạch đã xác nhận, `dung` = cộng dần cả khối đề xuất.
  const daBan = {}; const mayDaIn = {};
  may.forEach((m) => m.ban.forEach((r) => {
    const ca = m.ca.find((c) => c.bd <= r.bd && r.bd < c.kt);
    congDung(daBan, [{ ...r, _key: 'x' }], ca ? ca.ngay : r.ngay, { x: r.sl });
    const cu = mayDaIn[khoaNgay(r)]; if (!cu || r.bd > cu.bd) mayDaIn[khoaNgay(r)] = { ma: m.ma, bd: r.bd };
  }));
  const dung = { ...daBan };
  // Khối thô của từng việc (đánh số sau cùng theo thứ tự chỗ đặt): { may, bd, kt, sl, ca, pin, dau, o }.
  const tho = {};
  const dat = (v, ma, ds, them = {}) => ds.forEach((k, i) => {
    const o = { bd: k.bd, kt: k.kt, viec: dauKhoi(v, k.sl), ...(them.chung ? { chung: them.chung } : {}) };
    themBan(theoMa[ma].khoang, o);
    congDung(dung, v.dong, ngayKhoi(k), k.sl);
    (tho[v.id] = tho[v.id] || []).push({ ...k, ...them, may: ma, dau: them.pin != null && i === 0, o });
  });

  // Phần dư của đợt đang có kế hoạch tạm: giữ chỗ ngay sau nó, chưa xác nhận được tới khi kế hoạch tạm thành lệnh.
  const giuCho = duLieu.ban.filter((r) => r.con_du > 0 && r.sp_gio > 0 && theoMa[r.may]).map((r) => {
    const tam = theoMa[r.may].ban.find((b) => b.id === r.id);
    const g = { ...r, _key: `D:${r.id}`, con_release: r.con_du, dm: { [r.may]: { sp_gio: r.sp_gio, nguon: 'KE_HOACH' } } };
    return { id: `D:${r.id}`, giuCho: true, dong: [g], ready: false, han: r.han_giao_hang, dm: g.dm, hskt_id: r.hskt_id, barcode_hskt: r.barcode_hskt,
      ma_hang: r.ma_hang, khach: r.ten_khach_hang, tongSl: r.con_du, dau: dauViec([r]), slNgay: slNgayCua([g]), tu: tam ? tam.kt : bayGio };
  });

  const can = [];
  [...giuCho, ...dsViec].forEach((v) => {
    const g = ghim[v.id];
    if (g && g.bo) { deLai.push(v); return; }
    if (!may.some((m) => spCua(v, m.ma))) { chuaDinhMuc.push(v); return; }
    can.push(v);
  });

  // 1) Khối người dùng đặt: giữ phần SL đã gõ trước, rồi lần lượt theo giờ — vướng việc đứng trước thì lùi, lố ca thì cắt sang ca sau.
  const conCua = {}; const tuCua = {}; const datTay = [];
  can.forEach((v) => {
    let con = Object.fromEntries(v.dong.map((g) => [g._key, Number(g.con_release)]));
    ((ghim[v.id] && ghim[v.id].khoi) || []).forEach((p, i) => {
      const m = theoMa[p.may];
      if (!m || !spCua(v, p.may)) return;
      const ban = p.chung ? m.ban.find((b) => b.id === p.chung && b.tt !== 'XONG') : null;
      const x = { v, i, p, m, ban, bd: ban ? ban.bd : Math.max(p.bd, lenTron(bayGio)), sl: null };
      if (!p.het) {
        const co = Object.keys(con).some((k) => p.sl && p.sl[k] !== undefined);
        x.sl = Object.fromEntries(Object.keys(con).map((k) => [k, Math.max(0, Math.min(con[k], Math.round(Number(co ? p.sl[k] || 0 : con[k]) || 0)))]));
        if (slMax(x.sl) <= 0) return;
        con = truSl(con, x.sl);
      }
      datTay.push(x);
    });
    conCua[v.id] = con;
  });
  datTay.sort((a, b) => Number(!!b.ban) - Number(!!a.ban) || a.bd - b.bd || (a.p.stt || 0) - (b.p.stt || 0) || a.i - b.i);
  datTay.forEach(({ v, i, p, m, ban, bd, sl }) => {
    const sp = spCua(v, p.may); const them = { pin: i, slTay: !p.het, ...(ban ? { chung: p.chung } : {}) };
    let con = sl || conCua[v.id];
    if (slMax(con) <= 0) return;
    let tu = bd;
    const ca = m.ca.find((c) => c.bd <= bd && bd < c.kt) || null;
    const theoNgay = !sl && !!v.slNgay;
    if (theoNgay && !ban) {
      const ds = xepMotNgay({ v, con, sp, m, tu, caiDat, dung, minChen: KHOI_MIN });
      if (!ds.length) return;
      dat(v, p.may, ds, them);
      conCua[v.id] = ds.reduce((s, k) => truSl(s, k.sl), con);
      const cuoi = ds[ds.length - 1];
      if (!tuCua[v.id] || i >= tuCua[v.id].i) tuCua[v.id] = { i, may: p.may, tu: cuoi.ca.kt };
      return;
    }
    if (theoNgay) { // chạy chung với kế hoạch đã xác nhận: đúng phần của ngày đó; ngày đó đã đủ số mà người dùng vẫn ghép vào thì cho thêm 1 phần
      const ngay = ca ? ca.ngay : ngayCua(bd); const cat = catNgay(v, con, dung, ngay);
      con = slMax(cat) > 0 ? cat : catNgay(v, con, {}, ngay);
    }
    const cho = ca ? ca.ktSx - bd + LAN_GIO : 0;
    const khoi = [];
    if (ban || (sl && !vuongViec(m.khoang, bd, bd + phutKhoi(con, sp), dauKhoi(v, con), caiDat) && (!ca || !ca.mo || phutKhoi(con, sp) <= cho))) {
      const cat = ban && ca && ca.mo && cho > LAN_GIO + LAM_TRON * 3 && phutKhoi(con, sp) > cho ? slTrongPhut(con, ca.ktSx - bd, sp) : con;
      khoi.push({ bd, kt: bd + phutKhoi(cat, sp), sl: cat, ca });
      con = truSl(con, cat); tu = ca ? ca.kt : khoi[0].kt;
    }
    if (slMax(con) > 0 && !theoNgay) {
      const kq = thuXep({ viec: v, con, sp, dsCa: m.ca, khoang: [...m.khoang, ...khoi.map((k) => ({ ...k, viec: dauKhoi(v, k.sl) }))].sort((a, b) => a.bd - b.bd), tu, caiDat, minChen: KHOI_MIN });
      khoi.push(...kq.khoi); con = kq.con;
    }
    if (!khoi.length) { if (sl) conCua[v.id] = congSl(conCua[v.id], sl); return; }
    dat(v, p.may, khoi, them);
    conCua[v.id] = theoNgay ? khoi.reduce((s, k) => truSl(s, k.sl), conCua[v.id]) : sl ? congSl(conCua[v.id], con) : con;
    const cuoi = khoi[khoi.length - 1];
    let tiep = cuoi.ca ? cuoi.ca.kt : cuoi.kt;
    if (sl && v.slNgay && cuoi.ca) tiep = Math.max(...m.ca.filter((c) => c.ngay === cuoi.ca.ngay).map((c) => c.kt)); // đã gõ SL cho ngày này ⇒ tiếp từ ngày sau
    if (!tuCua[v.id] || i >= tuCua[v.id].i) tuCua[v.id] = { i, may: p.may, tu: tiep };
  });

  // 2) Phần còn lại theo thứ tự ưu tiên.
  const hanMaHang = {};
  can.forEach((v) => { const h = v.han || '9999'; if (!hanMaHang[v.ma_hang] || h < hanMaHang[v.ma_hang]) hanMaHang[v.ma_hang] = h; });
  const uuTien = [...can].filter((v) => slMax(conCua[v.id]) > 0).sort((a, b) => String(a.han || '9999').localeCompare(String(b.han || '9999'))
    || Number(b.ready) - Number(a.ready) || String(a.ma_hang).localeCompare(String(b.ma_hang)) || khoaPhim(a.dong[0].ma_phan).localeCompare(khoaPhim(b.dong[0].ma_phan)) || b.tongSl - a.tongSl || a.id.localeCompare(b.id));
  const somNhat = (v, m, tiep) => {
    const ca = caHienTai(m);
    if (tiep) return Math.max(bayGio, tiep.tu);
    if (v.giuCho) return Math.max(bayGio, v.tu);
    return !v.ready && ca ? ca.kt : bayGio;
  };
  // 2a) Việc có SL mỗi ngày: đi từng ngày, ngày nào cũng chọn máy làm được đủ số nhất ⇒ máy đang in phần đó ⇒ xong sớm nhất.
  const dsNgay = [...new Set(duLieu.ca.map((c) => c.ngay))];
  uuTien.filter((v) => v.slNgay).forEach((v) => {
    const tiep = tuCua[v.id]; let con = conCua[v.id];
    let mayCu = tiep ? tiep.may : (v.dong.map((g) => mayDaIn[khoaNgay(g)]).filter(Boolean).sort((a, b) => b.bd - a.bd)[0] || {}).ma;
    dsNgay.forEach((ngay) => {
      const cat = catNgay(v, con, dung, ngay); let tot = null;
      if (slMax(con) <= 0 || slMax(cat) <= 0) return;
      may.forEach((m) => {
        const sp = spCua(v, m.ma);
        if (!sp || (tiep && tiep.may !== m.ma)) return;
        const kq = thuXep({ viec: v, con: cat, sp, dsCa: m.ca.filter((c) => c.ngay === ngay), khoang: m.khoang, tu: somNhat(v, m, tiep), caiDat });
        if (!kq.khoi.length) return;
        const x = { ma: m.ma, khoi: kq.khoi, hang: [slMax(kq.con), m.ma === mayCu ? 0 : 1, kq.khoi[kq.khoi.length - 1].kt, soMay(m.ma)] };
        const i = tot ? x.hang.findIndex((h, j) => h !== tot.hang[j]) : 0;
        if (!tot || (i >= 0 && x.hang[i] < tot.hang[i])) tot = x;
      });
      if (!tot) return;
      dat(v, tot.ma, tot.khoi); con = tot.khoi.reduce((s, k) => truSl(s, k.sl), con); mayCu = tot.ma;
    });
    conCua[v.id] = con;
    if (!tho[v.id]) chuaXep.push({ viec: v, con: slMax(con), coKhoi: false });
  });
  // 2b) Các việc còn lại.
  uuTien.filter((v) => !v.slNgay).forEach((v) => {
    const tiep = tuCua[v.id];
    let tot = null;
    may.forEach((m) => {
      const sp = spCua(v, m.ma);
      if (!sp || (tiep && tiep.may !== m.ma)) return;
      const kq = thuXep({ viec: v, con: conCua[v.id], sp, dsCa: m.ca, khoang: m.khoang, tu: somNhat(v, m, tiep), caiDat });
      if (!kq.khoi.length) return;
      const x = { ma: m.ma, kq, kt: kq.xong ? kq.khoi[kq.khoi.length - 1].kt : Infinity, con: slMax(kq.con), bd: kq.khoi[0].bd };
      if (!tot || x.kt < tot.kt || (x.kt === tot.kt && (x.con < tot.con || (x.con === tot.con && (x.bd < tot.bd || (x.bd === tot.bd && soMay(x.ma) < soMay(tot.ma))))))) tot = x;
    });
    if (tot) dat(v, tot.ma, tot.kq.khoi);
    if (!tot || !tot.kq.xong) chuaXep.push({ viec: v, con: tot ? tot.con : slMax(conCua[v.id]), coKhoi: !!tho[v.id] });
  });

  // Việc có SL mỗi ngày: ngày dự kiến xong (lịch chỉ có 2 tuần ⇒ phần ngoài khung tính tiếp theo số mỗi ngày).
  const theoNgay = {};
  can.filter((v) => v.slNgay && tho[v.id]).forEach((v) => {
    const con = conCua[v.id];
    let xong = tho[v.id].map(ngayKhoi).sort().pop();
    let them = Math.max(0, ...v.dong.map((g) => Math.ceil(con[g._key] / (v.slNgay[g._key] || Infinity))));
    if (slMax(con) > 0) xong = [xong, dsNgay[dsNgay.length - 1]].sort().pop();
    while (them > 0) {
      xong = ngayCua(phut(xong) + NGAY);
      if (!(caiDat.nghi_chu_nhat && thuCua(xong) === 'CN')) them -= 1;
    }
    theoNgay[v.id] = { con, xong, soNgay: new Set(tho[v.id].map(ngayKhoi)).size, tre: !!v.han && xong > String(v.han).slice(0, 10) };
  });

  // Đánh số khối của từng việc: theo thứ tự chỗ đặt tay, phần tự xếp đứng sau.
  can.forEach((v) => (tho[v.id] || []).map((k, i) => ({ k, i })).sort((a, b) => (a.k.pin ?? 1e9) - (b.k.pin ?? 1e9) || a.i - b.i).forEach(({ k }, thuTu) => {
    const { o, dau, ...con } = k;
    const x = {
      ...con, id: `${v.id}#${thuTu}`, viecId: v.id, thuTu, viec: v, dauCho: dau, ghim: k.pin != null && dau, slTay: !!k.slTay,
      dong: v.dong.filter((g) => k.sl[g._key] > 0), tongSl: Object.values(k.sl).reduce((s, n) => s + n, 0),
      spGio: v.dm[k.may].sp_gio, nguonDm: v.dm[k.may].nguon, han: trangThaiHan(k.kt, v.han),
    };
    o.khoiId = x.id;
    theoMa[k.may].khoi.push(x);
  }));

  // 3) Cảnh báo từng khối + đoạn dọn máy.
  may.forEach((m) => {
    m.khoi.sort((a, b) => a.bd - b.bd);
    m.khoi.forEach((x) => {
      const cb = [];
      const khac = m.khoang.filter((k) => k.khoiId !== x.id && !(x.chung && (k.chung === x.chung || (k.ids && k.ids.includes(x.chung)))));
      const dau = dauKhoi(x.viec, x.sl);
      if (khac.some((k) => k.bd < x.kt && k.kt > x.bd)) cb.push('Chồng giờ với việc khác trên máy');
      const truoc = khac.filter((k) => k.kt <= x.bd).reduce((a, k) => (!a || k.kt > a.kt ? k : a), null);
      const sau = khac.filter((k) => k.bd >= x.kt).reduce((a, k) => (!a || k.bd < a.bd ? k : a), null);
      const nghi = truoc ? nghiGiua(truoc.viec, dau, caiDat) : 0;
      if (truoc && x.bd - truoc.kt < nghi) cb.push(`Chưa đủ ${nghi} phút dọn máy`);
      const nghiSau = sau ? nghiGiua(dau, sau.viec, caiDat) : 0;
      if (sau && sau.bd - x.kt < nghiSau) cb.push(`Việc sau chưa đủ ${nghiSau} phút dọn máy`);
      if (!x.ca || !x.ca.mo) cb.push('Ngoài ca làm việc');
      else if (x.kt > x.ca.kt) cb.push(`Lố ca ${x.ca.ma}`);
      if (x.bd < bayGio - LAM_TRON) cb.push('Giờ bắt đầu đã qua');
      if (x.han === 'TRE') cb.push('Trễ hạn giao');
      x.canhBao = cb;
      if (truoc && nghi > 0 && x.bd > truoc.kt) m.don.push({ bd: Math.max(truoc.kt, x.bd - nghi), kt: x.bd, phut: nghi });
    });
    // Tải theo ca: phút in (đề xuất + đã có) ÷ phút làm của ca.
    m.ca.forEach((c) => {
      const doan = m.khoang.filter((k) => k.bd < c.kt && k.kt > c.bd).map((k) => [Math.max(k.bd, c.bd), Math.min(k.kt, c.kt)]).sort((a, b) => a[0] - b[0]);
      let tong = 0; let toi = -Infinity;
      doan.forEach(([a, b]) => { if (b > toi) { tong += b - Math.max(a, toi); toi = b; } });
      c.tai = c.mo && c.ktSx > c.bd ? Math.min(1, tong / (c.ktSx - c.bd)) : 0;
    });
  });
  return { bayGio, caiDat, may, khoi: may.flatMap((m) => m.khoi), chuaDinhMuc, chuaXep, deLai, daBan, theoNgay };
}

// SL còn lại của việc tính tới trước khối này (= SL lớn nhất khối có thể nhận), theo từng code phần.
export function conToiKhoi(kq, khoi) {
  const con = Object.fromEntries(khoi.viec.dong.map((g) => [g._key, Number(g.con_release)]));
  return kq.khoi.filter((k) => k.viecId === khoi.viecId && k.thuTu < khoi.thuTu).reduce((c, k) => truSl(c, k.sl), con);
}
// Tốc độ từng dòng của việc trên máy `ma`; null = máy này chưa có định mức cho phần in.
export const spTrenMay = (kq, viec, ma) => {
  const m = kq.may.find((x) => x.ma === ma);
  return m ? spViec(viec, ma, m.heSo) : null;
};
const slNho = (a, b) => Object.fromEntries(Object.keys(a).map((k) => [k, Math.min(a[k], b[k] || 0)]));
// SL việc `viec` (từ khối `khoi` trở đi; null = cả việc) tự nhận khi đứng ở phút `bd` của máy `ma` → { sl, het }. Bình thường = hết phần còn lại.
//   Có SL mỗi ngày ⇒ phần còn của ngày đó; ngày đó đã đủ số mà người dùng vẫn đặt vào ⇒ giữ SL của khối (`het` = false: đặt đúng SL này).
export function slTuNhan(kq, viec, khoi, ma, bd) {
  const con = khoi ? conToiKhoi(kq, khoi) : Object.fromEntries(viec.dong.map((g) => [g._key, Number(g.con_release)]));
  if (!viec.slNgay) return { sl: con, het: true };
  const ca = kq.may.find((m) => m.ma === ma).ca.find((c) => c.bd <= bd && bd < c.kt);
  const ngay = ca ? ca.ngay : ngayCua(bd); const dung = { ...kq.daBan };
  kq.khoi.filter((k) => ngayKhoi(k) === ngay && (k.viecId !== viec.id || (khoi && k.thuTu < khoi.thuTu))).forEach((k) => congDung(dung, k.viec.dong, ngay, k.sl));
  const sl = catNgay(viec, con, dung, ngay);
  return slMax(sl) > 0 ? { sl, het: true } : { sl: khoi ? slNho(khoi.sl, con) : catNgay(viec, con, {}, ngay), het: false };
}
// Đặt khối theo thao tác của người dùng: đổi máy / giờ BĐ (`may`, `bd`), đổi SL (`sl`) hoặc đổi giờ KT (`kt` ⇒ ra SL).
//   Lố ca ⇒ giảm SL cho vừa ca (`giam`), phần dư tự xếp ca sau. Khối chưa gõ SL bao giờ thì dời chỗ là lấy lại đủ SL rồi mới cắt.
//   `het` = khối nhận hết phần còn lại (không giới hạn SL). Trả null khi máy không chạy được phần in này.
export function datKhoi(kq, khoi, { may = khoi.may, bd = khoi.bd, sl, kt }) {
  const sp = spTrenMay(kq, khoi.viec, may);
  if (!sp) return null;
  const con = conToiKhoi(kq, khoi);
  const m = kq.may.find((x) => x.ma === may);
  const ca = m.ca.find((c) => c.bd <= bd && bd < c.kt) || null;
  const tuNhan = slTuNhan(kq, khoi.viec, khoi, may, bd); const tuDong = kt == null && !sl && !khoi.slTay;
  let moi;
  if (kt != null) moi = slTrongPhut(con, Math.max(LAM_TRON, kt - bd), sp);
  else if (sl) moi = Object.fromEntries(Object.keys(con).map((k) => [k, Math.max(0, Math.min(con[k], Math.round(Number(sl[k] ?? khoi.sl[k]) || 0)))]));
  else moi = khoi.slTay ? khoi.sl : tuNhan.sl;
  const tran = tuDong ? moi : con;
  const muon = khoi.viec.slNgay ? Number(!(tuDong && tuNhan.het)) : slMax(truSl(con, moi)); // SL người dùng chủ động để lại
  let giam = false;
  const cho = ca ? ca.ktSx - bd : 0;
  if (ca && cho >= LAM_TRON * 3 && phutKhoi(moi, sp) > cho + LAN_GIO) { moi = slTrongPhut(moi, cho, sp); giam = true; }
  if (slMax(moi) <= 0) return null;
  return { may, bd, sl: moi, kt: bd + phutKhoi(moi, sp), ca, giam, du: slMax(truSl(tran, moi)), het: muon === 0 && !!ca && ca.mo };
}

// Các khối đứng trước `khoi` của cùng việc, giữ nguyên chỗ + SL đang có. Khối theo SL mỗi ngày (chưa gõ tay) giữ là "phần của 1 ngày" ⇒ có bị
//   dời thì vẫn không ngày nào quá số; riêng phần cùng ngày với `khoi` (ngày bị cắt đôi theo ca) thì giữ đúng SL. `coSl` = luôn giữ đúng SL.
export function giuTruoc(kq, khoi, coSl = false) {
  const out = []; let cu = null;
  kq.khoi.filter((k) => k.viecId === khoi.viecId && k.thuTu < khoi.thuTu).sort((a, b) => a.thuTu - b.thuTu).forEach((k) => {
    const het = !coSl && !!k.viec.slNgay && !k.slTay && ngayKhoi(k) !== ngayKhoi(khoi);
    if (het && cu && ngayKhoi(cu) === ngayKhoi(k) && cu.may === k.may) return;
    out.push({ may: k.may, bd: k.bd, ...(het ? { het: true } : { sl: k.sl }), ...(k.chung ? { chung: k.chung } : {}) });
    cu = het ? k : null;
  });
  return out;
}
// Ghim khối `khoi` theo kết quả `datKhoi` (hoặc { may, bd, sl } gọi tay).
export function ghimKhoi(ghim, kq, khoi, { may = khoi.may, bd = khoi.bd, sl = khoi.sl, het = false }) {
  const chung = khoi.chung && may === khoi.may && bd === khoi.bd ? { chung: khoi.chung } : {};
  return { ...ghim, [khoi.viecId]: { khoi: [...giuTruoc(kq, khoi), { may, bd, ...(het ? { het: true } : { sl }), ...chung }] } };
}
export function boGhim(ghim, viecId) {
  const { [viecId]: _bo, ...con } = ghim;
  return con;
}

// Toàn bộ lịch từ dữ liệu máy chủ + phần người dùng đã sửa.
export const tinhLich = (duLieu, dsViec, sua = {}) => xepLich({ ...duLieu, ban: apNhap(duLieu.ban, sua.nhap) }, gopNhom(dsViec, sua.nhom), sua.ghim || {});
