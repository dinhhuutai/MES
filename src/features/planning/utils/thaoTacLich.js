// ─────────────────────────────────────────────────────────────────────────────
// KẾ HOẠCH TỰ ĐỘNG — THAO TÁC CỦA NGƯỜI DÙNG TRÊN LỊCH (14/12/2026). Hàm thuần: nhận lịch đang hiện `kq` + phần đã sửa `sua`, trả `sua` mới
//   (xem `xepLich.js`); trang tính lại lịch từ đó. Không ghi gì xuống DB.
//
//   NGUỒN / ĐÍCH: { loai: 'KHOI', id } khối đề xuất · { loai: 'VIEC', id } phần in chưa có chỗ · { loai: 'BAN', ids } kế hoạch đã xác nhận.
//   CÁCH khi thả phần in này lên phần in kia:
//     CHUNG = chạy chung 1 kế hoạch (như set: chung máy, chung giờ) · CHEN = đứng vào chỗ đó, phần kia và các phần sau dời về sau ·
//     DOI = đổi chỗ cho nhau · THAY = lấy chỗ, phần kia tự vào chỗ trống khác.
//   Chỗ cũ trống ra ⇒ các phần đứng sau trên máy đó dời lên. Kế hoạch ĐÃ XÁC NHẬN chỉ bị dời khi chính nó (hoặc phần đứng trước nó) bị thao tác,
//     không bao giờ bị cắt SL.
// ─────────────────────────────────────────────────────────────────────────────

import { boGhim, conToiKhoi, datKhoi, dauViec, ghimKhoi, giuTruoc, lenTron, phut, phutKhoi, slMax, slTrongPhut, slTuNhan, spTrenMay, thoatBan, thuXep, tinhLich, vuongViec, caiDatMay } from './xepLich';

export const SUA_TRONG = { ghim: {}, nhom: {}, nhap: {} };
export const CACH = ['CHUNG', 'CHEN', 'DOI', 'THAY'];
const DAI_MAX = 1435; // giờ kế hoạch của 1 lệnh lưu tối đa dưới 24 giờ

export const tenChung = (ds) => {
  const d = [...new Set(ds.map((x) => x.ma_phan))];
  if (d.length === 1) return d[0];
  const don = [...new Set(d.map((m) => m.split('-').slice(0, 3).join('-')))];
  return don.length === 1 ? don[0] : `${don[0]} +${don.length - 1}`;
};

const mayCua = (kq, ma) => kq.may.find((m) => m.ma === ma);
const boKhoa = (o, ks) => Object.fromEntries(Object.entries(o).filter(([k]) => !ks.includes(k)));

// Nguồn / đích → đối tượng đủ thông tin theo lịch đang hiện; không còn trên lịch ⇒ null.
export function timMon(kq, x) {
  if (!x) return null;
  if (x.loai === 'BAN') {
    const rows = kq.may.flatMap((m) => m.ban).filter((r) => x.ids.includes(r.id));
    if (!rows.length) return null;
    return { loai: 'BAN', ids: rows.map((r) => r.id), rows, may: rows[0].may, bd: lenTron(Math.min(...rows.map((r) => r.bd))), kt: Math.max(...rows.map((r) => r.kt)), dong: rows, ten: tenChung(rows) };
  }
  const khoi = x.loai === 'KHOI' ? kq.khoi.find((k) => k.id === x.id) : null;
  const viec = khoi ? khoi.viec : [...kq.deLai, ...kq.chuaXep.map((c) => c.viec)].find((v) => v.id === x.id);
  if (!viec) return null;
  return { loai: 'KHOI', viec, khoi, may: khoi ? khoi.may : null, bd: khoi ? khoi.bd : null, kt: khoi ? khoi.kt : null, dong: khoi ? khoi.dong : viec.dong, ten: tenChung(viec.dong) };
}

// Việc đang nằm ở phút `p` của máy `ma` mà `nguon` có thể ghép / chèn / đổi chỗ. Việc đang chạy, phần giữ chỗ và chính nó ⇒ null (thả vào thì tự xếp ngay sau).
export function timDich(kq, ma, p, nguon) {
  const m = mayCua(kq, ma);
  if (!m) return null;
  const cua = nguon.loai === 'BAN' ? nguon.ids : [];
  const khoi = nguon.loai === 'KHOI' ? kq.khoi.find((k) => k.id === nguon.id) : null;
  const trong = (k) => k.bd <= p && p < k.kt;
  const laBan = (k) => (k && k.doi && !k.ids.some((i) => cua.includes(i)) && !(khoi && k.ids.includes(khoi.chung)) ? { loai: 'BAN', ids: k.ids } : null);
  const ban = laBan(m.khoang.find((k) => k.ids && trong(k)));
  if (ban) return ban;
  const x = m.khoi.find((k) => trong(k) && !k.viec.giuCho && !(khoi && k.viecId === khoi.viecId));
  if (!x) return null;
  return x.chung ? laBan(m.khoang.find((k) => k.ids && k.ids.includes(x.chung))) : { loai: 'KHOI', id: x.id };
}

// ----- KẾ HOẠCH ĐÃ XÁC NHẬN -----
const chayDuoc = (r, ma) => ma === r.may || !r.dm || !Object.keys(r.dm).length || r.dm[ma] > 0;
// Số phút của 1 kế hoạch khi đặt lên máy `ma` (giờ người lập gõ, kéo dài nếu định mức cần hơn).
function daiDong(kq, r, ma) {
  const cu = r.sp_gio; const moi = ma === r.may ? cu : (r.dm || {})[ma];
  const can = moi > 0 ? (r.con / (moi * mayCua(kq, ma).heSo)) * 60 : 0;
  const go = cu > 0 && moi > 0 ? (r.go * cu) / moi : r.go;
  return Math.min(DAI_MAX, Math.max(15, lenTron(Math.max(can, go) - 1e-6)));
}
// Giờ bắt đầu sớm nhất từ `tu` mà đủ chỗ `dai` phút: bắt đầu trong ca đang mở, đủ giờ dọn máy hai phía. Được vắt sang ca sau (SL đã chốt, không cắt
//   được) nhưng không chạy vào ca nghỉ.
function choTrong(m, khoang, tu, dai, dau, caiDat) {
  let s = lenTron(tu);
  for (let i = 0; i < 500; i += 1) {
    s = thoatBan(khoang, s, dau, caiDat);
    const t = s;
    const c = m.ca.find((x) => x.mo && x.ktSx > t);
    if (!c) return s;
    const sau = khoang.find((k) => k.bd > t);
    if (s < c.bd) s = c.bd;
    else if (sau && vuongViec([sau], s, s + dai, dau, caiDat)) s = Math.max(s + 5, sau.kt);
    else if (s === c.bd || !m.ca.some((x) => !x.mo && x.bd < t + dai && x.kt > t)) return s;
    else s = c.kt;
  }
  return s;
}
// Xếp lại các kế hoạch đã xác nhận trên máy `ma` → bản nháp mới.
//   `bo` = id rời máy này · `them` = món đặt vào: { rows, bd, dung?, chung? } hoặc khối đề xuất { bd, kt, dau } · `keoTu` = mốc chỗ trống: các món đứng sau dời lên
//   `khoa` = id không được xê dịch · `chan` = khoảng giữ chỗ nhưng không đẩy ai. Chỉ có `bo` = các món đứng sau giữ nguyên chỗ đang hiện (chỗ vừa trống để dành).
function xepLaiBan(kq, nhap, ma, { bo = [], them = [], keoTu = null, khoa = [], chan = [] }) {
  const m = mayCua(kq, ma); const caiDat = caiDatMay(kq.caiDat, ma); // phút dọn máy riêng của máy `ma`
  const khoang = [...chan]; const ds = []; const out = { ...nhap };
  const them1 = (x) => { khoang.push(x); khoang.sort((a, b) => a.bd - b.bd); };
  m.khoang.filter((k) => k.ids).forEach((k) => {
    const rows = m.ban.filter((r) => k.ids.includes(r.id) && !bo.includes(r.id));
    if (!rows.length) return;
    const x = { rows, bd: Math.min(...rows.map((r) => r.bd)), kt: Math.max(...rows.map((r) => r.kt)), dau: dauViec(rows) };
    if (rows.every((r) => r.doi && !khoa.includes(r.id))) ds.push(x); else them1({ bd: x.bd, kt: x.kt, viec: x.dau });
  });
  them.forEach((x) => ds.push({ dau: x.rows ? dauViec(x.rows) : null, ...x, moi: true }));
  ds.sort((a, b) => lenTron(a.bd) - lenTron(b.bd) || Number(!!b.moi) - Number(!!a.moi)); // giờ kế hoạch trễ có thể lẻ phút
  let truoc = -Infinity; const mocBo = Math.min(...m.ban.filter((r) => bo.includes(r.id)).map((r) => r.bd));
  ds.forEach((x) => {
    if (!x.rows) { them1({ bd: x.bd, kt: x.kt, viec: x.dau, moi: true }); truoc = x.bd; return; }
    // `rieng` = số phút của riêng kế hoạch này trước khi chạy chung (chạy chung thì giờ KT kéo theo phần lâu nhất) — rời cụm thì trả lại.
    const roiCum = (r) => x.moi && x.rows.length === 1 && out[r.id] && out[r.id].rieng;
    const tung = x.rows.map((r) => ({ r, lech: x.moi ? 0 : Math.max(0, r.bd - x.bd), dai: daiDong(kq, roiCum(r) ? { ...r, go: out[r.id].rieng } : r, ma) }));
    const dai = Math.max(...tung.map((t) => t.lech + t.dai));
    const keo = keoTu != null && x.bd > keoTu && !x.dung;
    const vuong = vuongViec(x.moi ? khoang : khoang.filter((k) => k.moi), x.bd, x.moi ? x.bd + dai : x.kt, x.dau, caiDat);
    let s = x.bd;
    if (keo) {
      s = choTrong(m, khoang, Math.max(keoTu, truoc), dai, x.dau, caiDat);
      if (!x.moi && !vuong && s >= x.bd) s = x.bd;
    } else if (vuong && !x.dung) s = choTrong(m, khoang, Math.max(x.bd, truoc), dai, x.dau, caiDat);
    // Kế hoạch trễ đang hiện LÙI so với giờ đã lưu: việc trước nó đổi thì phải chốt giờ mới, không thì nó nhảy về giờ cũ và đè lên món vừa đặt.
    const lui = !x.moi && x.rows.some((r) => r.lui) && (mocBo < x.bd || khoang.some((k) => k.moi));
    if (lui) s = lenTron(s);
    const doi = x.moi || lui || s !== x.bd;
    if (doi) {
      tung.forEach(({ r, lech, dai: d }) => {
        const { rieng, ...cu } = out[r.id] || {};
        out[r.id] = { ...cu, ...(x.chung ? { rieng: rieng || d } : rieng && !roiCum(r) ? { rieng } : {}), may: ma, bd: lenTron(s + lech), kt: lenTron(s + lech) + (x.chung ? dai : d) };
      });
    }
    them1({ bd: s, kt: s + (doi ? dai : x.kt - x.bd), viec: x.dau, moi: doi });
    truoc = s;
  });
  return out;
}
// Bỏ các bản nháp trùng với kế hoạch đang lưu / không còn sửa được.
function gonNhap(nhap, ban) {
  const theoId = new Map(ban.map((r) => [r.id, r]));
  return Object.fromEntries(Object.entries(nhap).filter(([id, n]) => {
    const r = theoId.get(id);
    return r && (r.trang_thai === 'KE_HOACH_TAM' || (['RELEASE_1', 'RELEASE_2'].includes(r.trang_thai) && !(r.da_in > 0)))
      && !(n.may === r.may && n.bd === phut(r.bd) && n.kt === phut(r.kt) && (n.sl ?? r.sl) === r.sl && (n.tho ?? (r.tho_in || '')) === (r.tho_in || ''));
  }));
}

// ----- KHỐI ĐỀ XUẤT -----
// Giờ của các khối đã ghim = giờ đang hiện (khối bị đẩy lùi thì lấy chỗ mới) ⇒ thao tác tiếp theo tính trên đúng thứ người dùng đang thấy.
function chotGhim(kq, ghim) {
  const dau = new Map(kq.khoi.filter((k) => k.dauCho).map((k) => [`${k.viecId}|${k.pin}`, k]));
  return Object.fromEntries(Object.entries(ghim).map(([id, g]) => [id, !g.khoi ? g : { khoi: g.khoi.map((p, i) => {
    const k = dau.get(`${id}|${i}`); const { stt, ...con } = p;
    return k ? { ...con, bd: k.bd } : con;
  }) }]));
}
// SL món `x` sẽ mang theo khi đặt vào (ma, bd): đã gõ tay ⇒ giữ; không thì phần còn lại / phần còn của ngày đó.
const slCua = (kq, x, ma, bd) => (x.khoi && x.khoi.slTay ? { sl: x.khoi.sl, het: false } : slTuNhan(kq, x.viec, x.khoi, ma, bd));
const choMoi = (kq, x, may, bd, them = {}) => { const r = slCua(kq, x, may, bd); return { may, bd, ...(r.het ? { het: true } : { sl: r.sl }), ...them }; };
const ghimVao = (ghim, kq, x, cho) => ({ ...ghim, [x.viec.id]: { khoi: [...(x.khoi ? giuTruoc(kq, x.khoi) : []), cho] } });

// Ghim chuỗi khối trên máy `ma` từ mốc `tu` theo đúng thứ tự đang hiện → { ghim, chuoi: [chỗ đặt] }; sửa `bd` / `stt` của từng chỗ ngay trên `chuoi`.
function ghimChuoi(kq, ghim0, ma, tu, tru, den = Infinity) {
  const ghim = { ...ghim0 }; const chuoi = []; const ban = new Map();
  kq.khoi.filter((k) => k.may === ma && k.bd >= tu && k.bd <= den && !k.viec.giuCho && !k.chung && !tru.has(k.viecId)).sort((a, b) => a.bd - b.bd).forEach((k) => {
    let v = ban.get(k.viecId);
    const moi = !v;
    if (!v) {
      const goc = ((ghim0[k.viecId] || {}).khoi || []).map((p) => ({ ...p }));
      v = { goc, pins: goc, tuXep: false }; ban.set(k.viecId, v);
    }
    const sau = { may: ma, bd: k.bd };
    if (k.pin == null) { // phần tự xếp: đứng sau mọi chỗ đặt tay, chỉ ghim 1 lần
      if (v.tuXep) return;
      v.tuXep = true; v.pins = [...(v.goc.length ? v.pins : giuTruoc(kq, k)), { ...sau, het: true }];
      chuoi.push(v.pins[v.pins.length - 1]);
    } else if (k.dauCho) { v.goc[k.pin].bd = k.bd; chuoi.push(v.goc[k.pin]); } else if (moi) { // giữa 1 chỗ đặt chạy nhiều ca: cắt chỗ đặt tại đây
      const p = v.goc[k.pin];
      const tiep = p.het ? { ...sau, het: true } : { ...sau, sl: kq.khoi.filter((x) => x.viecId === k.viecId && x.pin === k.pin && x.thuTu >= k.thuTu)
        .reduce((s, x) => Object.fromEntries(Object.keys(x.sl).map((g) => [g, (s[g] || 0) + x.sl[g]])), {}) };
      v.pins = [...giuTruoc(kq, k), tiep, ...v.goc.slice(k.pin + 1)]; chuoi.push(tiep);
    }
  });
  ban.forEach((v, id) => { ghim[id] = { khoi: v.pins }; });
  return { ghim, chuoi };
}
// Chỗ trống ở `tu`: các khối đã ghim đứng sau (trước mốc `den`) dời lên, giữ thứ tự. Khối tự xếp thì lịch tính lại đã tự dời.
function keoLen(kq, ghim, ma, tu, tru, den = Infinity) {
  const ds = kq.khoi.filter((k) => k.may === ma && k.bd > tu && k.bd < den && k.ghim && !k.chung && !tru.has(k.viecId));
  if (!ds.length) return ghim;
  const r = ghimChuoi(kq, ghim, ma, tu + 1, tru, Math.max(...ds.map((k) => k.bd)));
  r.chuoi.forEach((p, i) => { p.bd = tu; p.stt = i + 1; });
  return r.ghim;
}
const noiTu = (chuoi, bd) => chuoi.forEach((p, i) => { p.bd = bd; p.stt = i + 1; });
const chenVao = (chuoi, cho, bd) => { const i = chuoi.findIndex((p) => p.bd >= bd); return i < 0 ? [...chuoi, cho] : [...chuoi.slice(0, i), cho, ...chuoi.slice(i)]; };

const maNhomMoi = (nhom) => { let n = 1; while (nhom[`N${n}`]) n += 1; return `N${n}`; };
const thanhVien = (v) => (v.thanhVien ? v.thanhVien.map((x) => x.id) : [v.id]);

// Khoảng giờ khối đề xuất `x` sẽ chiếm nếu đứng ở (ma, bd), giữa các khoảng `khoang`.
function moPhong(kq, x, ma, bd, khoang) {
  const m = mayCua(kq, ma);
  const r = thuXep({ viec: x.viec, con: slCua(kq, x, ma, bd).sl, sp: spTrenMay(kq, x.viec, ma), dsCa: m.ca, khoang, tu: bd, caiDat: caiDatMay(kq.caiDat, ma), minChen: 60 });
  return { bd, kt: r.khoi.length ? r.khoi[r.khoi.length - 1].kt : bd + 60, dau: dauViec(x.dong, x.viec.dau.nhom) };
}
function chayChungToi(kq, x, ma, bd) { // khối chạy chung chỉ chiếm tới hết ca, phần dư sang ca sau
  const sp = spTrenMay(kq, x.viec, ma); const con = slCua(kq, x, ma, bd).sl;
  const c = mayCua(kq, ma).ca.find((k) => k.bd <= bd && bd < k.kt);
  const sl = c && c.mo && phutKhoi(con, sp) > c.ktSx - bd + 30 ? slTrongPhut(con, Math.max(15, c.ktSx - bd), sp) : con;
  return bd + phutKhoi(slMax(sl) > 0 ? sl : con, sp);
}

// Máy `ma` chưa chạy được `x` (từ `timMon`) ⇒ câu báo; chạy được ⇒ ''.
export const loiMay = (kq, x, ma) => {
  const ok = x.loai === 'KHOI' ? !!spTrenMay(kq, x.viec, ma) : x.rows.every((r) => chayDuoc(r, ma));
  return ok ? '' : `${ma} chưa có định mức cho ${x.ten}`;
};
const loi = (chu) => ({ loi: chu });

// ----- THẢ LÊN 1 PHẦN IN KHÁC -----
export function thaoTac({ duLieu, dsViec, kq }, sua, { cach, nguon, dich }) {
  const S = timMon(kq, nguon); const T = timMon(kq, dich);
  if (!S || !T || !T.may) return loi('Kế hoạch này không còn trên lịch');
  if (S.loai === 'KHOI' && T.loai === 'KHOI' && S.viec.id === T.viec.id) return loi('Cùng một phần in');
  const M = T.may; const cungMay = S.may === M; const truocT = cungMay && S.bd < T.bd;
  if (cach === 'DOI' && !S.may) return loi('Phần in này chưa có chỗ trên lịch để đổi');
  const vuong = loiMay(kq, S, M) || (cach === 'DOI' ? loiMay(kq, T, S.may) : '');
  if (vuong) return loi(vuong);

  let { nhom = {}, nhap = {} } = sua; let ghim = chotGhim(kq, sua.ghim || {});
  const sBan = S.loai === 'BAN'; const tBan = T.loai === 'BAN';
  const tru = new Set([S, T].filter((x) => x.viec).map((x) => x.viec.id));
  // Chỗ cũ của nguồn trống ra.
  const roiCho = () => {
    if (!S.may) return;
    if (sBan && !cungMay) nhap = xepLaiBan(kq, nhap, S.may, { bo: S.ids, keoTu: S.bd });
    ghim = keoLen(kq, ghim, S.may, S.bd, tru, truocT ? T.bd : Infinity);
  };
  const boViec = (v) => { ghim = boGhim(ghim, v.id); };
  // Phần bị thay: kế hoạch đã xác nhận ⇒ chỗ trống sớm xong nhất trên các máy chạy được.
  const timChoKhac = () => {
    const kq2 = tinhLich({ ...duLieu, ban: duLieu.ban.filter((r) => !T.ids.includes(r.id)) }, dsViec, { ghim, nhom, nhap });
    let tot = null;
    kq2.may.filter((m) => T.rows.every((r) => chayDuoc(r, m.ma))).forEach((m) => {
      const khoang = m.khoang.filter((k) => k.ids || m.khoi.some((x) => x.id === k.khoiId && x.pin != null));
      const dai = Math.max(...T.rows.map((r) => daiDong(kq, r, m.ma)));
      const bd = choTrong(m, khoang, lenTron(kq.bayGio), dai, dauViec(T.rows), caiDatMay(kq.caiDat, m.ma));
      if (!tot || bd + dai < tot.bd + tot.dai) tot = { ma: m.ma, bd, dai };
    });
    T.rows.forEach((r) => { nhap = { ...nhap, [r.id]: { ...(nhap[r.id] || {}), may: tot.ma, bd: tot.bd, kt: tot.bd + daiDong(kq, r, tot.ma) } }; });
  };
  const datS = (them = {}) => { ghim = ghimVao(ghim, kq, S, choMoi(kq, S, M, T.bd, them)); };
  const sVaoT = (o) => { nhap = xepLaiBan(kq, nhap, M, { bo: S.ids, them: [{ rows: S.rows, bd: T.bd, dung: true }], keoTu: cungMay ? S.bd : null, ...o }); };

  if (!sBan && !tBan) {
    if (cach === 'CHUNG') {
      const id = T.viec.thanhVien ? T.viec.id : S.viec.thanhVien ? S.viec.id : maNhomMoi(nhom);
      const [a, b] = [T, S].map((x) => slCua(kq, x, M, T.bd));
      const cho = { may: M, bd: T.bd, ...(a.het && b.het ? { het: true } : { sl: { ...a.sl, ...b.sl } }) };
      const truoc = [T, S].flatMap((x) => (x.khoi ? giuTruoc(kq, x.khoi, true) : [])).sort((a, b) => a.bd - b.bd);
      nhom = { ...boKhoa(nhom, [S.viec.id, T.viec.id]), [id]: [...thanhVien(T.viec), ...thanhVien(S.viec)] };
      ghim = boKhoa(ghim, [S.viec.id, T.viec.id]);
      if (truocT) {
        const r = ghimChuoi(kq, ghim, M, S.bd, tru); noiTu(chenVao(r.chuoi, cho, T.bd), S.bd); ghim = r.ghim;
      } else roiCho();
      ghim = { ...ghim, [id]: { khoi: [...truoc, cho] } };
    } else if (cach === 'CHEN') {
      const r = ghimChuoi(kq, ghim, M, truocT ? S.bd : T.bd, new Set([S.viec.id]));
      const cho = choMoi(kq, S, M, T.bd, { stt: -1 });
      if (truocT) noiTu(chenVao(r.chuoi, cho, T.bd), S.bd);
      ghim = ghimVao(r.ghim, kq, S, cho);
      if (S.may && !cungMay) ghim = keoLen(kq, ghim, S.may, S.bd, new Set([S.viec.id]));
    } else if (cach === 'DOI') {
      datS(); ghim = ghimVao(ghim, kq, T, choMoi(kq, T, S.may, S.bd));
    } else {
      const truoc = giuTruoc(kq, T.khoi);
      if (truoc.length) ghim = { ...ghim, [T.viec.id]: { khoi: truoc } }; else boViec(T.viec);
      datS(); if (!truocT) roiCho();
    }
  } else if (!sBan) {
    const m = mayCua(kq, M);
    if (cach === 'CHUNG') {
      datS({ chung: T.ids[0] });
      // Kế hoạch đang trễ (giờ đã lưu ở quá khứ): chốt luôn giờ đang hiện, không thì lưu xong hai phần lại lệch giờ nhau.
      const tre = T.rows.some((r) => r.lui);
      nhap = xepLaiBan(kq, nhap, M, { [tre ? 'bo' : 'khoa']: T.ids, them: [...(tre ? [{ rows: T.rows, bd: T.bd, dung: true }] : []), { bd: T.bd, kt: chayChungToi(kq, S, M, T.bd), dau: dauViec(S.dong, S.viec.dau.nhom) }] });
      roiCho();
    } else if (cach === 'CHEN') {
      datS();
      const khoang = m.khoang.filter((k) => k.ids && (!k.doi || k.bd < T.bd) && !k.ids.some((i) => T.ids.includes(i)));
      nhap = xepLaiBan(kq, nhap, M, { them: [moPhong(kq, S, M, T.bd, khoang)] });
      roiCho();
    } else if (cach === 'DOI') {
      datS();
      if (!cungMay) nhap = xepLaiBan(kq, nhap, M, { bo: T.ids });
      nhap = xepLaiBan(kq, nhap, S.may, { bo: T.ids, them: [{ rows: T.rows, bd: S.bd }], chan: cungMay ? [{ bd: T.bd, kt: T.kt, viec: dauViec(S.dong) }] : [] });
    } else { datS(); nhap = xepLaiBan(kq, nhap, M, { bo: T.ids }); roiCho(); timChoKhac(); }
  } else if (!tBan) {
    if (cach === 'CHUNG') { sVaoT(); ghim = ghimVao(ghim, kq, T, choMoi(kq, T, M, T.bd, { chung: S.ids[0] })); roiCho(); } else if (cach === 'CHEN') {
      ghim = ghimChuoi(kq, ghim, M, T.bd, new Set()).ghim; sVaoT(); if (!cungMay) nhap = xepLaiBan(kq, nhap, S.may, { bo: S.ids, keoTu: S.bd });
    } else if (cach === 'DOI') {
      sVaoT({ keoTu: null }); if (!cungMay) nhap = xepLaiBan(kq, nhap, S.may, { bo: S.ids });
      ghim = ghimVao(ghim, kq, T, choMoi(kq, T, S.may, S.bd));
    } else {
      const truoc = giuTruoc(kq, T.khoi);
      if (truoc.length) ghim = { ...ghim, [T.viec.id]: { khoi: truoc } }; else boViec(T.viec);
      sVaoT(); roiCho();
    }
  } else if (cach === 'CHUNG') {
    nhap = xepLaiBan(kq, nhap, M, { bo: [...S.ids, ...T.ids], them: [{ rows: [...T.rows, ...S.rows], bd: T.bd, dung: !truocT, chung: true }], keoTu: cungMay ? S.bd : null });
    roiCho();
  } else if (cach === 'CHEN') {
    sVaoT({ them: [{ rows: S.rows, bd: T.bd, dung: !truocT }] }); roiCho();
  } else if (cach === 'DOI') {
    if (cungMay) {
      const [a, b] = truocT ? [S, T] : [T, S];
      nhap = xepLaiBan(kq, nhap, M, { bo: [...S.ids, ...T.ids], them: [{ rows: b.rows, bd: a.bd, dung: true }, { rows: a.rows, bd: b.bd }], keoTu: a.bd });
    } else {
      nhap = xepLaiBan(kq, nhap, M, { bo: T.ids, them: [{ rows: S.rows, bd: T.bd, dung: true }] });
      nhap = xepLaiBan(kq, nhap, S.may, { bo: S.ids, them: [{ rows: T.rows, bd: S.bd, dung: true }] });
    }
  } else {
    sVaoT({ bo: [...S.ids, ...T.ids] }); roiCho(); timChoKhac();
  }
  return { sua: { ...sua, ghim, nhom, nhap: gonNhap(nhap, duLieu.ban) } };
}

// ----- THẢ VÀO CHỖ TRỐNG / GÕ GIỜ -----
// `dung` = đúng giờ người dùng gõ (ô nhập); kéo thả thì vướng việc đứng trước sẽ tự lùi cho đủ giờ dọn máy.
export function datCho({ duLieu, kq }, sua, nguon, { may, bd, kt, sl, dung }) {
  const S = timMon(kq, nguon);
  if (!S) return loi('Kế hoạch này không còn trên lịch');
  const ma = may || S.may; const vuong = loiMay(kq, S, ma);
  if (vuong) return loi(vuong);
  let ghim = chotGhim(kq, sua.ghim || {}); const moc = bd ?? S.bd; const doiMay = ma !== S.may;
  const den = doiMay ? Infinity : moc;
  if (S.loai === 'KHOI') {
    const k = S.khoi; const r = datKhoi(kq, k, { may: ma, bd: moc, sl, kt });
    if (!r) return loi('Không đặt được khối này');
    ghim = ghimKhoi(ghim, kq, k, r);
    if (doiMay || moc > S.bd) ghim = keoLen(kq, ghim, S.may, S.bd, new Set([k.viecId]), den);
    return { sua: { ...sua, ghim } };
  }
  let nhap = sua.nhap || {};
  if (kt != null) {
    S.rows.forEach((r) => { nhap = { ...nhap, [r.id]: { ...(nhap[r.id] || {}), may: ma, bd: lenTron(r.bd), kt: Math.max(lenTron(r.bd) + 15, Math.min(kt, lenTron(r.bd) + DAI_MAX)) } }; });
    nhap = xepLaiBan(kq, nhap, ma, { khoa: S.ids, them: [{ bd: S.bd, kt, dau: dauViec(S.rows) }] });
  } else {
    const nhay = !doiMay && mayCua(kq, ma).khoang.some((k) => k.ids && !k.ids.some((i) => S.ids.includes(i)) && k.bd > Math.min(S.bd, moc) && k.bd < Math.max(S.bd, moc));
    nhap = xepLaiBan(kq, nhap, ma, { bo: S.ids, them: [{ rows: S.rows, bd: moc, dung }], keoTu: nhay ? S.bd : null });
    if (doiMay) { nhap = xepLaiBan(kq, nhap, S.may, { bo: S.ids, keoTu: S.bd }); ghim = keoLen(kq, ghim, S.may, S.bd, new Set()); }
  }
  return { sua: { ...sua, ghim, nhap: gonNhap(nhap, duLieu.ban) } };
}

// Phần in `nguon` (của lịch cũ) đang nằm ở đâu trên lịch mới: khối đặt tay của nó, không có thì khối đầu.
export function timLai(kq, kqMoi, nguon) {
  if (nguon.loai === 'BAN') return timMon(kqMoi, nguon);
  const S = timMon(kq, nguon);
  if (!S) return null;
  const ds = kqMoi.khoi.filter((k) => k.sl[S.dong[0]._key] > 0); const thu = S.khoi ? S.khoi.thuTu : 0;
  return ds.find((k) => k.ghim && k.thuTu === thu) || ds.find((k) => k.ghim) || ds[0] || null;
}

// Khối xem trước lúc đang kéo: { may, bd, kt, sl, giam, du, hopLe }.
export function xemTruoc(kq, nguon, { may, bd, kt }) {
  const S = timMon(kq, nguon);
  if (!S) return null;
  if (S.loai === 'KHOI') {
    const r = datKhoi(kq, S.khoi, { may, bd, kt });
    return r ? { ...r, hopLe: true } : { may, bd, kt: bd + (S.kt - S.bd), hopLe: false };
  }
  const hopLe = !loiMay(kq, S, may);
  return { may, bd, kt: bd + (hopLe ? Math.max(...S.rows.map((r) => daiDong(kq, r, may))) : S.kt - S.bd), tong: S.rows.reduce((s, r) => s + r.sl, 0), hopLe };
}

// Như trên nhưng tính lại cả lịch ⇒ ra đúng chỗ nó sẽ rơi (vướng việc khác thì đã lùi).
export function xemDat(ctx, sua, nguon, doi) {
  const x = xemTruoc(ctx.kq, nguon, doi);
  if (!x || !x.hopLe) return x;
  const r = datCho(ctx, sua, nguon, doi);
  if (r.loi) return { ...x, hopLe: false };
  const moi = tinhLich(ctx.duLieu, ctx.dsViec, r.sua); const k = timLai(ctx.kq, moi, nguon);
  if (!k) return x;
  if (nguon.loai === 'BAN') return { ...x, may: k.may, bd: k.bd, kt: k.kt };
  const con = k.slTay ? conToiKhoi(moi, k) : slTuNhan(moi, k.viec, k, k.may, k.bd).sl; const du = Object.keys(con).reduce((s, g) => s + con[g] - k.sl[g], 0);
  return { ...x, may: k.may, bd: k.bd, kt: k.kt, sl: k.sl, du, giam: du > 0 };
}

// Đổi SL / thợ in của 1 kế hoạch đã xác nhận; đổi SL ⇒ giờ kết thúc đổi theo, các kế hoạch sau lùi nếu vướng.
export function suaBan({ duLieu, kq }, sua, id, { sl, tho }) {
  const r = kq.may.flatMap((m) => m.ban).find((x) => x.id === id);
  if (!r) return loi('Kế hoạch này không còn trên lịch');
  const cu = (sua.nhap || {})[id] || {}; const bd = r.bdKh ?? lenTron(r.bd);
  let n = { may: r.may, bd, kt: r.ktKh > bd ? r.ktKh : bd + daiDong(kq, r, r.may), ...cu, ...(tho !== undefined ? { tho } : {}) };
  let nhap = { ...(sua.nhap || {}), [id]: n };
  if (sl !== undefined && sl !== r.sl) {
    const dai = daiDong(kq, { ...r, con: sl, go: r.sl > 0 ? (r.go * sl) / r.sl : r.go }, r.may);
    const tu = r.lui ? lenTron(r.bd) : n.bd; // đang trễ thì giờ đã lưu ở quá khứ ⇒ lưu theo giờ đang hiện
    n = { ...n, sl, bd: tu, kt: tu + dai }; nhap[id] = n;
    const cum = mayCua(kq, r.may).khoang.find((k) => k.ids && k.ids.includes(id)).ids;
    nhap = xepLaiBan(kq, nhap, r.may, { khoa: cum, them: [{ bd: r.bd, kt: r.bd + dai, dau: dauViec([r]) }] });
  }
  return { sua: { ...sua, nhap: gonNhap(nhap, duLieu.ban) } };
}

// ----- TÁCH RA -----
// Tách 1 phần in khỏi nhóm chạy chung: phần còn lại giữ chỗ, phần tách ra tự xếp vào chỗ trống; các phần sau tự dời theo.
export function tachNhom({ kq }, sua, idNhom, idViec) {
  const v = kq.khoi.map((k) => k.viec).find((x) => x.id === idNhom);
  const ds = (sua.nhom || {})[idNhom];
  if (!v || !ds) return loi('Nhóm này không còn');
  const khoa = v.thanhVien.find((x) => x.id === idViec).dong.map((g) => g._key);
  const con = ds.filter((x) => x !== idViec); const { [idNhom]: cu, ...ghim } = chotGhim(kq, sua.ghim || {});
  const pins = ((cu && cu.khoi) || []).map((p) => (p.sl ? { ...p, sl: boKhoa(p.sl, khoa) } : p)).filter((p) => p.het || slMax(p.sl) > 0);
  const giu = con.length > 1 ? idNhom : con[0];
  return { sua: { ...sua, nhom: { ...boKhoa(sua.nhom, [idNhom]), ...(con.length > 1 ? { [idNhom]: con } : {}) }, ghim: pins.length ? { ...ghim, [giu]: { khoi: pins } } : ghim } };
}
// Tách 1 kế hoạch đã xác nhận khỏi cụm chạy chung: đứng ngay sau cụm, các kế hoạch sau lùi theo.
export function tachBan({ duLieu, kq }, sua, id) {
  const m = kq.may.find((x) => x.ban.some((r) => r.id === id));
  const r = m && m.ban.find((x) => x.id === id); const cum = m && m.khoang.find((k) => k.ids && k.ids.includes(id));
  if (!r || cum.ids.length < 2) return loi('Kế hoạch này đang chạy riêng');
  const kt = Math.max(...m.ban.filter((x) => cum.ids.includes(x.id) && x.id !== id).map((x) => x.kt));
  return { sua: { ...sua, nhap: gonNhap(xepLaiBan(kq, sua.nhap || {}, m.ma, { bo: [id], them: [{ rows: [r], bd: lenTron(kt) }] }), duLieu.ban) } };
}

// ----- DỌN SAU MỖI LẦN TẢI LẠI -----
// Đợt vừa Ready đổi mã việc (…|C ⇒ …|R), phần in đã xác nhận / bị hủy thì rời danh sách: chuyển mã, bỏ nháp hết hiệu lực, nhóm còn 1 phần in thì thôi là nhóm.
export function donSua(sua, dsViec, ban) {
  const co = new Set(dsViec.map((v) => v.id)); const banCo = new Set(ban.map((r) => r.id));
  const ready = (k) => String(k).replace(/\|C(?=\||$)/, '|R');
  const ma = (id) => (!co.has(id) && co.has(ready(id)) ? ready(id) : id);
  const nhom = {}; let ghim = {};
  const khoa = new Set(dsViec.flatMap((v) => v.dong.map((g) => g._key)));
  Object.entries(sua.ghim || {}).forEach(([id, g]) => {
    ghim[ma(id)] = !g.khoi ? g : { khoi: g.khoi.map((p) => {
      const { chung, ...con } = p;
      return { ...con, ...(p.sl ? { sl: Object.fromEntries(Object.entries(p.sl).map(([k, n]) => [khoa.has(k) ? k : ready(k), n])) } : {}), ...(chung && banCo.has(chung) ? { chung } : {}) };
    }) };
  });
  Object.entries(sua.nhom || {}).forEach(([id, ids]) => {
    const con = [...new Set(ids.map(ma))].filter((x) => co.has(x));
    if (con.length > 1) { nhom[id] = con; return; }
    if (con.length && ghim[id] && !ghim[con[0]]) ghim[con[0]] = ghim[id];
    ghim = boGhim(ghim, id);
  });
  const moi = { ...sua, ghim, nhom, nhap: gonNhap(sua.nhap || {}, ban) };
  return JSON.stringify([moi.ghim, moi.nhom, moi.nhap]) === JSON.stringify([sua.ghim || {}, sua.nhom || {}, sua.nhap || {}]) ? sua : moi;
}

// Bỏ thay đổi của các kế hoạch `ids`: bỏ luôn bản nháp dời chỗ của những kế hoạch khác trên các máy dính tới chúng (dời theo nhau nên phải về cùng lúc).
export function boNhapCung({ duLieu }, sua, ids) {
  const goc = new Map(duLieu.ban.map((r) => [r.id, r])); const nhap = sua.nhap || {};
  const doiCho = Object.keys(nhap).filter((id) => goc.has(id) && (nhap[id].may !== goc.get(id).may || nhap[id].bd !== phut(goc.get(id).bd) || nhap[id].kt !== phut(goc.get(id).kt)));
  const bo = new Set(ids); const may = new Set(); let co = -1;
  while (bo.size !== co) {
    co = bo.size;
    doiCho.filter((id) => bo.has(id)).forEach((id) => { may.add(nhap[id].may); may.add(goc.get(id).may); });
    doiCho.filter((id) => may.has(nhap[id].may) || may.has(goc.get(id).may)).forEach((id) => bo.add(id));
  }
  return { sua: { ...sua, nhap: boKhoa(nhap, [...bo]) } };
}

// Chênh lệch giữa lịch đang hiện và lịch sau thao tác (hiện trong hộp chọn cách xếp).
export function chenhLech(kq, kqMoi, sua, suaMoi) {
  const doi = new Set([...Object.keys(sua.nhap || {}), ...Object.keys(suaMoi.nhap || {})].filter((id) => JSON.stringify((sua.nhap || {})[id]) !== JSON.stringify((suaMoi.nhap || {})[id])));
  const tre = (q) => q.khoi.filter((k) => k.han === 'TRE').length;
  return { doi: doi.size, tre: tre(kqMoi) - tre(kq) };
}

// Hủy / rút các kế hoạch `ids` khỏi máy: các kế hoạch đã xác nhận đứng sau trên máy đó dời lên.
export function keoSau({ duLieu, kq }, sua, ids) {
  const S = timMon(kq, { loai: 'BAN', ids });
  return S ? { sua: { ...sua, nhap: gonNhap(xepLaiBan(kq, sua.nhap || {}, S.may, { bo: S.ids, keoTu: S.bd }), duLieu.ban) } } : { sua };
}
