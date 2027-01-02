import client from '../services/axiosClient';

// GỬI THÂN POST THEO LÔ (31/12/2026) — cặp với BE `middlewares/gopLo.js`. Mạng xưởng rớt gói TCP đầy cỡ ⇒ thân POST ≥ 1.300 byte bị
//   treo. JSON (UTF-8 → base64) cắt mảnh ~800 ký tự `{ ma, lo, soLo, manh }`; mảnh cuối trả kết quả thật. Thân nhỏ ⇒ gửi thường.
//   Endpoint phải có `gopLo` ở route. Mảnh lỗi mạng ⇒ gửi lại 1 lần (BE ghi đè cùng số lô nên không nhân đôi); mảnh CUỐI thì không
//   tự gửi lại: BE có thể đã ghi xong.
const GUI_THANG = 700;
const CO_MANH = 800;
const SONG_SONG = 4;

const base64 = (bytes) => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(s);
};

export default async function guiTheoLo(url, body, tienDo) {
  const bytes = new TextEncoder().encode(JSON.stringify(body));
  if (bytes.length <= GUI_THANG) return client.post(url, body);
  const chu = base64(bytes);
  const soLo = Math.ceil(chu.length / CO_MANH);
  const ma = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  const gui = (lo) => client.post(url, { ma, lo, soLo, manh: chu.slice(lo * CO_MANH, (lo + 1) * CO_MANH) });
  let tiep = 0;
  let xong = 0;
  const tho = async () => {
    while (tiep < soLo - 1) {
      const lo = tiep;
      tiep += 1;
      // eslint-disable-next-line no-await-in-loop
      try { await gui(lo); } catch (e) { if (e.errorCode !== 'NETWORK_ERROR') throw e; await gui(lo); }
      xong += 1;
      if (tienDo) tienDo(Math.round((xong / soLo) * 100));
    }
  };
  await Promise.all(Array.from({ length: SONG_SONG }, tho));
  return gui(soLo - 1);
}
