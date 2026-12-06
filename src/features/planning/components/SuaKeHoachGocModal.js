import { useEffect, useState } from 'react';
import Modal from '../../../components/common/Modal';
import Button from '../../../components/common/Button';
import Spinner from '../../../components/common/Spinner';
import TimeSelect from '../../../components/common/TimeSelect';
import ChuyenPicker from '../../../components/common/ChuyenPicker';
import { Field, Input, Textarea } from '../../../components/common/controls';
import ThoInField from './ThoInField';
import DinhMucField, { chuanDinhMuc } from './DinhMucField';
import { getKeHoachGoc, suaKeHoachGoc } from '../../../services/planningService';
import { fmtNum } from '../../../utils/format';

// SỬA KẾ HOẠCH GỐC của lệnh đã gộp vào lệnh đang chạy (06/12/2026) — dòng "kế hoạch gốc" ở Danh sách release. Sửa ngày · giờ ·
//   chuyền · thợ in · định mức của LỆNH NGUỒN ⇒ dòng đổi theo (vd sang ngày khác). KHÔNG đổi SL (nằm trong lệnh đang chạy), không
//   đụng lệnh đang chạy, không gửi ERP. Lý do bắt buộc; BE chặn khi đã qua ngày KH (409 QUA_NGAY_KE_HOACH).
export default function SuaKeHoachGocModal({ lenhId, open, onClose, onDone, chuyen, users, show }) {
  const [kh, setKh] = useState(null);
  const [loi, setLoi] = useState('');
  const [f, setF] = useState(null);
  const [dang, setDang] = useState(false);

  useEffect(() => {
    if (!open || !lenhId) return undefined;
    let huy = false;
    setKh(null); setLoi(''); setF(null);
    getKeHoachGoc(lenhId).then((r) => {
      if (huy) return;
      const d = r.data || {};
      setKh(d);
      setF({ ngay: d.ngay_ke_hoach || '', gioBd: d.gio_bd || '', gioKt: d.gio_kt || '', chuyenId: d.chuyen_id || '',
        thoIn: d.tho_in_kh || '', dinhMuc: d.dinh_muc == null ? '' : String(d.dinh_muc), lyDo: '' });
    }).catch((e) => { if (!huy) setLoi(e.message || 'Không tải được kế hoạch gốc'); });
    return () => { huy = true; };
  }, [open, lenhId]);

  const dat = (k) => (v) => setF((s) => ({ ...s, [k]: v && v.target ? v.target.value : v }));
  const luu = async () => {
    if (!f || !f.lyDo.trim() || !f.ngay) return;
    setDang(true);
    try {
      await suaKeHoachGoc(lenhId, {
        ngayKeHoach: f.ngay, gioBd: f.gioBd || null, gioKt: f.gioKt || null, chuyenId: f.chuyenId || null,
        thoIn: f.thoIn || '', dinhMuc: chuanDinhMuc(f.dinhMuc), lyDo: f.lyDo.trim(),
      });
      show(`Đã sửa kế hoạch gốc ${kh?.ma_lenh_san_xuat || ''} — lệnh ${kh?.lenh_chay || ''} giữ nguyên`);
      onDone();
    } catch (e) {
      show(e.message || 'Sửa kế hoạch gốc thất bại', 'error');
    } finally { setDang(false); }
  };

  return (
    <Modal open={open} onClose={() => (dang ? null : onClose())} size="md"
      title={`Sửa kế hoạch gốc ${kh?.ma_lenh_san_xuat || ''}`}
      footer={(
        <>
          <Button chiXemOk variant="ghost" onClick={onClose} disabled={dang}>Đóng</Button>
          <Button onClick={luu} loading={dang} disabled={!f || !f.lyDo.trim() || !f.ngay || !!kh?.qua_ngay}>Lưu kế hoạch gốc</Button>
        </>
      )}>
      {loi ? <p className="text-sm text-danger">{loi}</p> : !f ? (
        <div className="flex justify-center py-8"><Spinner size={24} /></div>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-ink-soft">
            Kế hoạch {fmtNum(kh.so_luong)} cái này đang chạy chung trong lệnh <b>{kh.lenh_chay || '—'}</b>. Sửa ở đây chỉ đổi dòng kế
            hoạch gốc ở Danh sách release — <b>không đổi số lượng</b>, không đụng lệnh đang chạy, không gửi ERP.
          </p>
          {kh.qua_ngay && <p className="rounded-control border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">{kh.qua_ngay}</p>}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Ngày kế hoạch" required><Input type="date" value={f.ngay} onChange={dat('ngay')} /></Field>
            <Field label="Chuyền kế hoạch"><ChuyenPicker chuyen={chuyen} value={f.chuyenId} onChange={dat('chuyenId')} /></Field>
            <Field label="Giờ bắt đầu"><TimeSelect value={f.gioBd} onChange={dat('gioBd')} /></Field>
            <Field label="Giờ kết thúc"><TimeSelect value={f.gioKt} onChange={dat('gioKt')} /></Field>
            <ThoInField value={f.thoIn} onChange={dat('thoIn')} users={users} />
            <DinhMucField value={f.dinhMuc} onChange={dat('dinhMuc')} />
          </div>
          <Field label="Lý do sửa" required>
            <Textarea rows={2} value={f.lyDo} placeholder="vd: dời kế hoạch sang ngày khác..." onChange={dat('lyDo')} />
          </Field>
        </div>
      )}
    </Modal>
  );
}
