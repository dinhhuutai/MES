import client from './axiosClient';
import guiTheoLo from '../utils/guiTheoLo';

// Kế toán + Closed Finance (mig 145) — BE `/api/tai-chinh`.
export const getDongBo = () => client.get('/tai-chinh/dong-bo');
export const chayDongBo = () => client.post('/tai-chinh/dong-bo');

export const getKhoanThu = () => client.get('/tai-chinh/khoan-thu');
export const getKhoanThuChiTiet = (id) => client.get('/tai-chinh/khoan-thu/chi-tiet', { params: { id } });
export const getDaRai = (params) => client.get('/tai-chinh/rai', { params });
// `dong` = [[hoa_don_id, don_erp, so_tien]] · `chuaRai` = phần chưa rải đang thấy trên màn.
export const raiNo = (khoanThuId, chuaRai, dong) => guiTheoLo('/tai-chinh/rai', { khoanThuId, chuaRai, dong });
export const huyRai = (lanRai, lyDo) => client.post('/tai-chinh/rai/huy', { lanRai, lyDo });

export const getNo = (params) => client.get('/tai-chinh/no', { params });
export const getNoChiTiet = (nhom, id) => client.get('/tai-chinh/no/chi-tiet', { params: { nhom, id } });

export const getKhachNo = () => client.get('/tai-chinh/khach');
export const luuSoNgayNo = (khach, soNgayNo) => client.patch('/tai-chinh/khach', { khach, soNgayNo });
export const chotSoDuDau = (khach, mo = false) => client.post('/tai-chinh/khach/chot', { khach, mo });
export const nhapSoDuDau = (body, tienDo) => guiTheoLo('/tai-chinh/so-du-dau', body, tienDo);
export const getCanXuLy = () => client.get('/tai-chinh/can-xu-ly');

export const getClosed = (params) => client.get('/tai-chinh/closed', { params });
export const getClosedChiTiet = (don) => client.get('/tai-chinh/closed/chi-tiet', { params: { don } });
