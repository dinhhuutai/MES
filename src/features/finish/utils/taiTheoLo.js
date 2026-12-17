// TẢI DẦN THEO LƯỢT (17/12/2026 — người dùng: "mới vào xoay lâu, lấy dữ liệu rồi hiện ra từ từ giống Theo dõi PO") cho Báo cáo
//   tổng finish / Bảng theo dõi DONE tổng. BE (`finish/baoCaoTongFinish.theoLo`) chụp 1 danh sách phần in đã xếp (`stamp`) rồi
//   trả từng lượt: lượt 0 NHỎ (hiện ngay), các lượt sau lớn, gọi 2 lượt song song. Mọi số tổng của trang gom ở FE từ `items`
//   ⇒ cộng dần các lượt = đúng kết quả cuối.
// `goi(lo)` = hàm gọi API nhận { lo, stamp } · `conHieuLuc()` = false khi đã có lượt tải mới hơn (đổi kỳ giữa chừng) ⇒ dừng ·
//   `moiLuot(gop, xong, tong)` sau mỗi bước. Trả dữ liệu gộp (null nếu bị bỏ giữa chừng).
const SONG_SONG = 2;

export default async function taiTheoLo(goi, { conHieuLuc = () => true, moiLuot = () => {} } = {}) {
  const r0 = (await goi({ lo: 0 })).data;
  if (!conHieuLuc()) return null;
  const soLo = r0.so_lo || 1;
  let gop = { ...r0, items: r0.items || [] };
  moiLuot(gop, 1, soLo);
  for (let lo = 1; lo < soLo; lo += SONG_SONG) {
    const cacLo = [];
    for (let i = lo; i < Math.min(lo + SONG_SONG, soLo); i += 1) cacLo.push(i);
    // eslint-disable-next-line no-await-in-loop
    const ds = await Promise.all(cacLo.map((i) => goi({ lo: i, stamp: r0.stamp })));
    if (!conHieuLuc()) return null;
    gop = { ...gop, items: [...gop.items, ...ds.flatMap((r) => r.data.items || [])] };
    moiLuot(gop, lo + cacLo.length, soLo);
  }
  return gop;
}
