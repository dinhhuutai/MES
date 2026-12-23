import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import Toolbar from '../../../components/common/Toolbar';
import MenuNut from '../../../components/common/MenuNut';
import Button from '../../../components/common/Button';
import Toast from '../../../components/common/Toast';
import NgayInput from '../../../components/common/NgayInput';
import ConfirmDialog from '../../../components/common/ConfirmDialog';
import Spinner from '../../../components/common/Spinner';
import useToast from '../../../hooks/useToast';
import useSocketReload from '../../../hooks/useSocketReload';
import useChiXem from '../../../hooks/useChiXem';
import { ngayLocalISO, fmtDateTime } from '../../../utils/format';
import { getBaoCaoDieuPhoi, luuBaoCaoDieuPhoi, ganLyDoOpen } from '../../../services/dieuPhoiService';
import { dungMoHinh, datGt, DS_NHAP, tenFile, so } from '../baoCaoDieuPhoi/moHinh';
import KhoiBaoCao from '../baoCaoDieuPhoi/KhoiBaoCao';
import LyDoOpenModal from '../baoCaoDieuPhoi/LyDoOpenModal';
import ChonDongModal from '../baoCaoDieuPhoi/ChonDongModal';

// ─────────────────────────────────────────────────────────────────────────────
// BÁO CÁO ĐIỀU PHỐI NHÀ MÁY (OPEN – READY – RELEASE) — 16/12/2026, Kế hoạch › Báo cáo điều phối.
// Khuôn tờ PKH của Phòng Kế hoạch: số liệu MES tự tính (BE `modules/dieuphoi`), ô tay (người lập, nhận xét, điều phối
//   finish/done, nghẽn, quyết định, ô tay của 2 danh sách 4.5 / 4.6…) sửa ngay trên tờ, LƯU THEO NGÀY. "Lưu & chốt" = kèm ảnh chụp số liệu lúc đó ⇒ mở
//   lại ngày cũ xem đúng số đã báo. Xuất PDF · Word · Excel từ cùng mô hình (`baoCaoDieuPhoi/moHinh.js`).
// ─────────────────────────────────────────────────────────────────────────────

const homNay = () => ngayLocalISO(new Date());

export default function BaoCaoDieuPhoiPage() {
  const { toast, show } = useToast();
  const chiXem = useChiXem();
  const tenToi = useSelector((s) => s.auth.user?.hoTen || s.auth.user?.tenDangNhap || '');
  const [ngay, setNgay] = useState(homNay);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [nhap, setNhap] = useState({});
  const [base, setBase] = useState(null);
  const [doi, setDoi] = useState(false); // có sửa chưa lưu
  const [xemChot, setXemChot] = useState(false);
  const [dangLuu, setDangLuu] = useState('');
  const [dangXuat, setDangXuat] = useState('');
  const [moLyDo, setMoLyDo] = useState(false);
  const [luuLyDo, setLuuLyDo] = useState(false);
  const [chonDs, setChonDs] = useState(null); // { ds, nguon }
  const [hoiNgay, setHoiNgay] = useState(null); // ngày muốn chuyển khi còn sửa chưa lưu
  const [docSale, setDocSale] = useState(false);
  const oFile = useRef(null);
  const [nguoiKhacLuu, setNguoiKhacLuu] = useState(false);
  const yeuCau = useRef(0);
  const doiRef = useRef(false);
  doiRef.current = doi;
  const baseRef = useRef(null);
  baseRef.current = base;

  // `ngam` = tải lại số (socket / sau gắn lý do): không đè ô tay đang sửa — tải 1 lần, thay cả khối khi xong.
  // Tải thường = 2 phần: phát sinh trong ngày + ô tay hiện ngay (`phan=nhanh`), số tồn nhà máy (nặng) điền vào sau (`phan=ton`).
  const tai = useCallback(async (ngayTai, ngam = false) => {
    const lan = ++yeuCau.current;
    if (!ngam) setLoading(true);
    try {
      const res = await getBaoCaoDieuPhoi(ngayTai, ngam ? null : 'nhanh');
      if (lan !== yeuCau.current) return;
      const d = res.data;
      setData(d);
      const idMoi = d.nhap ? d.nhap.id : null;
      if (!ngam || !doiRef.current) {
        setNhap(d.nhap ? d.nhap.du_lieu : { nguoi_lap: tenToi });
        setBase(idMoi);
        setDoi(false);
        setNguoiKhacLuu(false);
        if (!ngam) setXemChot(!!d.chot && ngayTai !== homNay());
      } else if (baseRef.current !== idMoi) {
        setNguoiKhacLuu(true);
      }
      if (ngam) return;
      setLoading(false);
      const ton = await getBaoCaoDieuPhoi(ngayTai, 'ton');
      if (lan !== yeuCau.current) return;
      setData((cu) => (cu ? { ...cu, so_lieu: ton.data.so_lieu } : cu));
    } catch (e) {
      if (lan === yeuCau.current) show(e.message || 'Không tải được báo cáo', 'error');
    } finally {
      if (lan === yeuCau.current) setLoading(false);
    }
  }, [show, tenToi]);

  useEffect(() => { tai(ngay); }, [ngay, tai]);
  useSocketReload(['dieu-phoi:updated'], () => tai(ngay, true), 800);

  const soLieu = data ? (xemChot && data.chot && data.chot.so_lieu ? data.chot.so_lieu : data.so_lieu) : null;
  // Số tồn nhà máy chưa tính xong ⇒ khóa xuất file + chốt (bản chốt / file phải đủ số).
  const dangTinhTon = !!(soLieu && soLieu.dang_tinh_ton);
  const dangTinhTonHienTai = !!(data && data.so_lieu && data.so_lieu.dang_tinh_ton);
  const khoi = useMemo(() => (soLieu ? dungMoHinh({ sl: soLieu, nhap, ngay }) : []), [soLieu, nhap, ngay]);

  const doiO = useCallback((duong, giaTri) => { setNhap((cu) => datGt(cu, duong, giaTri)); setDoi(true); }, []);
  const themDong = useCallback((ds) => {
    setNhap((cu) => {
      const rows = Array.isArray(cu[ds]) ? cu[ds] : [];
      return rows.length >= DS_NHAP[ds].toiDa ? cu : { ...cu, [ds]: [...rows, {}] };
    });
    setDoi(true);
  }, []);
  const xoaDong = useCallback((ds, i) => {
    setNhap((cu) => ({ ...cu, [ds]: (cu[ds] || []).filter((_, k) => k !== i) }));
    setDoi(true);
  }, []);
  // Xóa dòng TỰ ĐỘNG của 4.5 / 4.6 = ẩn theo khóa trong báo cáo ngày này; "Hiện lại" bỏ hết phần đã ẩn.
  const anDong = useCallback((ds, khoaDong) => {
    setNhap((cu) => ({ ...cu, [`an_${ds}`]: [...new Set([...(Array.isArray(cu[`an_${ds}`]) ? cu[`an_${ds}`] : []), khoaDong])] }));
    setDoi(true);
  }, []);
  const hienLai = useCallback((ds) => { setNhap((cu) => ({ ...cu, [`an_${ds}`]: [] })); setDoi(true); }, []);
  // File Check list Sale ⇒ 3 nhóm của Bán hàng ở 2.1 (đọc ngay trên máy, không gửi file lên máy chủ — chỉ lưu số).
  const nhapFileSale = async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    setDocSale(true);
    try {
      const m = await import('../baoCaoDieuPhoi/docFileSale');
      const kq = await m.docFileSale(file, ngay);
      setNhap((cu) => ({ ...cu, sale_open: kq }));
      setDoi(true);
      const n = kq.nhom;
      show(`Đã lấy: chờ in mẫu ${n.CHO_IN_MAU.phan} phần · chờ duyệt mẫu ${n.CHO_DUYET_MAU.phan} · chờ thông tin ${n.CHO_THONG_TIN.phan}${kq.bo_trung ? ` (bỏ ${kq.bo_trung} dòng trùng)` : ''} — bấm Lưu để giữ`);
    } catch (err) {
      show(err.message || 'Không đọc được file', 'error');
    } finally {
      setDocSale(false);
    }
  };
  const boFileSale = () => { setNhap(({ sale_open: _bo, ...con }) => con); setDoi(true); };
  const dienDong = (ds, dots) => {
    setNhap((cu) => {
      const rows = (Array.isArray(cu[ds]) ? cu[ds] : []).filter((r) => r && Object.values(r).some((v) => String(v ?? '').trim()));
      const moi = dots.map((d) => ({ po: d.po, ma_hang: d.ma_hang, mau_vai: d.mau_vai, kich_vai: d.kich_vai, kich_phim: d.kich_phim, sl: so(d.sl) }));
      return { ...cu, [ds]: [...rows, ...moi].slice(0, DS_NHAP[ds].toiDa) };
    });
    setDoi(true);
    setChonDs(null);
  };

  const luu = async (chot) => {
    setDangLuu(chot ? 'chot' : 'luu');
    try {
      const res = await luuBaoCaoDieuPhoi(ngay, { nhap, base, chot });
      setBase(res.data.id);
      setDoi(false);
      setNguoiKhacLuu(false);
      show(res.message || 'Đã lưu');
      if (chot) { await tai(ngay, true); setXemChot(true); }
    } catch (e) {
      show(e.message || 'Lưu thất bại', 'error');
    } finally {
      setDangLuu('');
    }
  };

  const xuat = async (kieu) => {
    if (!soLieu) return;
    setDangXuat(kieu);
    try {
      const m = await import('../baoCaoDieuPhoi/xuatFile');
      const ban = dungMoHinh({ sl: soLieu, nhap, ngay, xuat: true });
      const ten = tenFile(ngay);
      if (kieu === 'pdf') await m.xuatPdf(ban, ten);
      else if (kieu === 'word') m.xuatWord(ban, ten);
      else await m.xuatExcel(ban, ten);
    } catch (e) {
      show(e.message || 'Xuất file thất bại', 'error');
    } finally {
      setDangXuat('');
    }
  };

  const doiNgay = (v) => {
    if (!v || v === ngay) return;
    if (doi) setHoiNgay(v); else setNgay(v);
  };

  const luuLyDoOpen = async (body) => {
    setLuuLyDo(true);
    try {
      const res = await ganLyDoOpen(body);
      show(`${res.message || 'Đã lưu'} (${so(res.data.so_dot)} đợt)`);
      setMoLyDo(false);
      setXemChot(false);
      await tai(ngay, true);
    } catch (e) {
      show(e.message || 'Lưu lý do thất bại', 'error');
    } finally {
      setLuuLyDo(false);
    }
  };

  const sl = data && data.so_lieu;
  const dsChon = useMemo(() => {
    if (!sl || !chonDs) return [];
    const ready = (sl.ds_ready || []).map((d) => ({ ...d, nhom: chonDs.nguon === 'READY' ? '' : 'READY' }));
    if (chonDs.nguon === 'READY') return ready;
    return [...(sl.ds_open || []).map((d) => ({ ...d, nhom: `OPEN · ${d.nhom_tu_dong}` })), ...ready];
  }, [sl, chonDs]);
  const conLai = chonDs ? DS_NHAP[chonDs.ds].toiDa - ((nhap[chonDs.ds] || []).filter((r) => r && Object.values(r).some((v) => String(v ?? '').trim())).length) : 0;
  const soOpen = sl ? (sl.ds_open || []).length : 0;
  const soGanTay = sl ? (sl.ds_open || []).filter((d) => d.ly_do).length : 0;

  return (
    <div>
      <Toolbar title="Báo cáo điều phối nhà máy">
        <div className="w-40"><NgayInput value={ngay} onChange={(e) => doiNgay(e.target.value)} /></div>
        <Button variant="ghost" icon="rotate-cw" chiXemOk disabled={loading} onClick={() => tai(ngay, doi)}>Tải lại</Button>
        <MenuNut nhan={dangXuat ? 'Đang xuất…' : 'Xuất file'} icon="download" nhom={[{ muc: [
          { ten: 'PDF (.pdf)', icon: 'file-bar-chart', chiXemOk: true, disabled: !soLieu || dangTinhTon || !!dangXuat, onClick: () => xuat('pdf') },
          { ten: 'Word (.doc)', icon: 'type', chiXemOk: true, disabled: !soLieu || dangTinhTon || !!dangXuat, onClick: () => xuat('word') },
          { ten: 'Excel (.xlsx)', icon: 'file-spreadsheet', chiXemOk: true, disabled: !soLieu || dangTinhTon || !!dangXuat, onClick: () => xuat('excel') },
        ] }]} />
        <Button variant="secondary" icon="save" loading={dangLuu === 'luu'} disabled={!data || !!dangLuu} onClick={() => luu(false)}>Lưu</Button>
        <Button icon="lock" loading={dangLuu === 'chot'} disabled={!data || dangTinhTonHienTai || !!dangLuu} onClick={() => luu(true)}>Lưu & chốt số liệu</Button>
      </Toolbar>

      {data && (
        <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-card border border-line bg-surface px-3 py-2 text-xs text-ink-soft sm:text-[13px]">
          {xemChot && data.chot ? (
            <span className="font-medium text-amber-700">Đang xem SỐ ĐÃ CHỐT lúc {fmtDateTime(data.chot.luc)}{data.chot.nguoi ? ` (${data.chot.nguoi})` : ''}</span>
          ) : (
            <span>Số liệu tính lúc {fmtDateTime(data.so_lieu.tinh_luc)} — Snapshot / OPEN / READY là tồn HIỆN TẠI (đã release = Release 1 trong ngày − đã in của chính phần đó); 2.3 – 2.9 là phát sinh ngày {ngay.split('-').reverse().join('/')}</span>
          )}
          {!data.chot && ngay < homNay() && (
            <span className="font-medium text-amber-700">Ngày này chưa chốt — phần tồn đang là số hiện tại, không phải tồn của ngày {ngay.split('-').reverse().join('/')}</span>
          )}
          {data.chot && (
            <button type="button" className="font-medium text-primary hover:underline" onClick={() => setXemChot((x) => !x)}>
              {xemChot ? 'Xem số hiện tại' : `Xem số đã chốt (${fmtDateTime(data.chot.luc)})`}
            </button>
          )}
          {dangTinhTon && (
            <span className="inline-flex items-center gap-1.5 font-medium text-primary"><Spinner size={14} /> Đang tính tồn nhà máy (Snapshot · OPEN · READY · RELEASE · FINISH · DONE) — ô "…" sẽ tự điền; xuất file / chốt mở khi tính xong</span>
          )}
          {data.nhap && <span>Lưu lần cuối {fmtDateTime(data.nhap.luc)}{data.nhap.nguoi ? ` · ${data.nhap.nguoi}` : ''}</span>}
          {doi && <span className="font-medium text-danger">● Có thay đổi chưa lưu</span>}
          {nguoiKhacLuu && <span className="font-medium text-danger">Người khác vừa lưu báo cáo ngày này — bấm Tải lại (mất phần đang sửa) trước khi lưu</span>}
        </div>
      )}

      <div className="relative rounded-card border border-line bg-white p-3 shadow-card sm:p-6">
        {loading && !data ? (
          <div className="flex items-center justify-center gap-2 py-20 text-sm text-ink-soft"><Spinner /> Đang tính số liệu (lần đầu có thể mất vài chục giây)…</div>
        ) : data ? (
          <div className={loading ? 'pointer-events-none opacity-60' : ''}>
            <KhoiBaoCao khoi={khoi} onDoi={doiO} khoa={chiXem} onThemDong={themDong} onXoaDong={xoaDong}
              onChon={(ds, nguon) => setChonDs({ ds, nguon })}
              onAnDong={anDong} onHienLai={hienLai}
              phuOpen={(
                <>
                  <button type="button" disabled={chiXem || docSale} onClick={() => oFile.current && oFile.current.click()}
                    className="rounded-control border border-line bg-surface px-2 py-0.5 text-xs font-medium text-primary hover:bg-primary-wash disabled:opacity-50">
                    {docSale ? 'Đang đọc file…' : 'Nhập file Check list Sale'}
                  </button>
                  <input ref={oFile} type="file" accept=".xlsx" className="hidden" onChange={nhapFileSale} />
                  {nhap.sale_open && (
                    <button type="button" disabled={chiXem} onClick={boFileSale} title={nhap.sale_open.ten_file}
                      className="rounded-control border border-line px-2 py-0.5 text-xs font-medium text-ink-soft hover:bg-red-50 hover:text-danger disabled:opacity-50">
                      Bỏ số từ file
                    </button>
                  )}
                  <button type="button" disabled={chiXem} onClick={() => setMoLyDo(true)}
                    className="rounded-control border border-amber-300 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 hover:bg-amber-100 disabled:opacity-50">
                    Gắn lý do OPEN ({so(soOpen)} đợt{soGanTay ? ` · ${so(soGanTay)} đã gắn` : ''})
                  </button>
                </>
              )} />
          </div>
        ) : null}
      </div>

      <LyDoOpenModal open={moLyDo} onClose={() => setMoLyDo(false)} dsOpen={sl ? sl.ds_open : []} lyDoDs={data ? data.ly_do_open : []}
        onLuu={luuLyDoOpen} dangLuu={luuLyDo} />
      <ChonDongModal open={!!chonDs} onClose={() => setChonDs(null)} ds={dsChon} conLai={Math.max(0, conLai)}
        tieuDe={chonDs && chonDs.ds === 'top_release' ? 'Thêm tay đơn phải RELEASE ngày mai (từ READY)' : 'Thêm tay đơn HOLD / tạm dừng'}
        onChon={(dots) => dienDong(chonDs.ds, dots)} />
      <ConfirmDialog open={!!hoiNgay} onClose={() => setHoiNgay(null)} title="Chưa lưu thay đổi"
        message="Báo cáo ngày đang xem còn thay đổi chưa lưu. Chuyển ngày sẽ bỏ các thay đổi đó." confirmText="Bỏ thay đổi, chuyển ngày" variant="danger"
        onConfirm={() => { setNgay(hoiNgay); setHoiNgay(null); }} />
      <Toast toast={toast} />
    </div>
  );
}
