import client from './axiosClient';

// Báo cáo điều phối nhà máy (16/12/2026 — Kế hoạch › Báo cáo điều phối). BE `/api/bao-cao-dieu-phoi`.
export const getBaoCaoDieuPhoi = (ngay) => client.get('/bao-cao-dieu-phoi', { params: { ngay } });
// body { nhap, base (id bản đang sửa | null), chot (true = kèm ảnh chụp số liệu) } — 409 XUNG_DOT khi người khác vừa lưu.
export const luuBaoCaoDieuPhoi = (ngay, body) => client.put(`/bao-cao-dieu-phoi/${ngay}`, body);
// body { dotVaiIds, lyDo ('' = bỏ), ghiChu }
export const ganLyDoOpen = (body) => client.put('/bao-cao-dieu-phoi/ly-do-open', body);
