import { useEffect, useState, useCallback } from 'react';
import { useSelector } from 'react-redux';
import SidePanel from '../../../components/common/SidePanel';
import Button from '../../../components/common/Button';
import Badge from '../../../components/common/Badge';
import Toast from '../../../components/common/Toast';
import useToast from '../../../hooks/useToast';
import usePermissions from '../../../hooks/usePermissions';
import TemJourneyPanel from '../../../components/common/TemJourneyPanel';
import Modal from '../../../components/common/Modal';
import Icon from '../../../components/common/Icon';
import { Field, Textarea } from '../../../components/common/controls';
import { getGiaoHang, confirmGiao, guiLaiErpPhieuGiao, datGiaoHangTai, boTemPhieuGiao, datKlgPhieu } from '../../../services/deliveryService';
import { getTemHanhTrinh } from '../../../services/qualityService';
import { fmtNum, fmtDate, maTemNhan } from '../../../utils/format';
import { printPhieuGiao, laHangRcs, klgSo } from '../utils/printPhieuGiao';
import KlgRcsNhap from './KlgRcsNhap';
import PhieuGiaoXemTruoc from './PhieuGiaoXemTruoc';
import ThemTemPhieuModal from './ThemTemPhieuModal';

// ⚠⚠ Mã tem hiện trên phiếu = mã NGƯỜI CẦM NHÃN nhìn thấy. Tem con (mig 091) đã mang sẵn `17…` ⇒ in
//   thẳng; tem gốc / dữ liệu cũ mới ghép tiền tố theo nguồn. Dùng `temCode()` — bản cũ nối chuỗi
//   `'17-' + ma_tem` cho ra `17-152608057689` (sai với mã ERP 12 số), đúng lỗi đã sửa ở OQC/Giao.
// ⚠⚠ TEM 13 GIA CÔNG cũng mang mã riêng `13…` (06/09/2026) và đi ở nguồn KCS ⇒ ghép `15` sẽ
//   biến nó thành mã KHÔNG có thật. `maTemNhan` chặn ca đó.
const maHien = (t) => maTemNhan(t.ma_tem, t.nguon === 'SUA' ? 17 : 15, null, t.la_tem_sua);

export default function GiaoHangPanel({ giaoHangId, onClose, onChanged }) {
  const { can } = usePermissions();
  const { toast, show } = useToast();
  const canManage = can('DELIVERY_MANAGE');
  // Người BẤM IN — trường `nguoi_in` của mẫu phiếu (khác `nguoi_tao` là người LẬP phiếu).
  // ⚠ User trong store là camelCase (hoTen/tenDangNhap) — đọc `ho_ten` là luôn rỗng.
  const nguoiIn = useSelector((s) => s.auth.user?.hoTen || s.auth.user?.tenDangNhap || '');

  const [gh, setGh] = useState(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [journey, setJourney] = useState(null); // { temId, maTem }
  // Modal hỏi "Giao hàng tại" trước khi in — `inGop` = kiểu in đang chờ (false/true), null = đóng.
  const [inGop, setInGop] = useState(null);
  const [giaoTai, setGiaoTai] = useState('');
  const [klgMap, setKlgMap] = useState({});   // KLG hàng RCS — khóa `giao_hang_tem.id`
  // Bỏ 1 tem khỏi phiếu (tích nhầm): dòng đang hỏi lý do + lý do. null = đóng.
  const [boDong, setBoDong] = useState(null);
  const [lyDoBo, setLyDoBo] = useState('');
  // Kiểu xem trước tờ phiếu trong panel: false = chi tiết từng tem · true = gộp theo code phần.
  const [xemGop, setXemGop] = useState(false);
  // Modal "Thêm tem vào phiếu" (nút + cạnh tiêu đề Tem giao) — ngược với Bỏ tem.
  const [themOpen, setThemOpen] = useState(false);
  const [hoiGuiLai, setHoiGuiLai] = useState(false); // hỏi cách Gửi lại ERP
  const [cachGui, setCachGui] = useState(''); // 'GIU' giữ số CT · 'MOI' hủy phiếu cũ + số CT mới · '' chưa chọn

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getGiaoHang(giaoHangId);
      setGh(res.data);
    } catch (e) {
      show(e.message || 'Lỗi tải', 'error');
    } finally {
      setLoading(false);
    }
  }, [giaoHangId, show]);

  useEffect(() => { load(); }, [load]);

  const doConfirm = async () => {
    setBusy(true);
    try {
      await confirmGiao(giaoHangId);
      show('Đã xác nhận giao — DONE DELIVERY');
      await load();
      onChanged?.();
    } catch (e) {
      show(e.message || 'Thất bại', 'error');
    } finally {
      setBusy(false);
    }
  };

  // Gửi LẠI phiếu sang ERP. Lượt gửi lúc xác nhận giao chạy NGẦM và không bao giờ ném lỗi ⇒ ERP hỏng
  // thì không ai biết; nút này là đường đẩy lại sau khi ERP sửa xong (khỏi phải giao lại hàng).
  const doGuiLaiErp = async () => {
    setBusy(true);
    try {
      const kq = (await guiLaiErpPhieuGiao(giaoHangId, cachGui === 'MOI')).data || {};
      show(kq.ma_cu ? `ERP đã nhận — số CT mới ${kq.ma_phieu_giao} (đã hủy ${kq.ma_cu}). In lại phiếu.` : 'ERP đã nhận phiếu giao');
    } catch (e) {
      show(e.message || 'ERP không nhận được — xem Hệ thống → Cài đặt API → Lịch sử', 'error');
    } finally {
      setHoiGuiLai(false);
      await load(); // số CT có thể đã đổi kể cả khi lỗi ở bước gửi
      onChanged?.();
      setBusy(false);
    }
  };

  // In phiếu — popup bị chặn thì `printPhieuGiao` NÉM lỗi, phải bắt lại để hiện Toast.
  // ⚠ Hàm ASYNC từ 08/09/2026 (hỏi mẫu đã gắn trước khi dựng) ⇒ phải `await`, nếu không lỗi rơi vào
  //   promise và try/catch đồng bộ không bắt được.
  // ⚠⚠ HỎI "Giao hàng tại" TRƯỚC KHI IN (20/09/2026) — cùng luật với tab *Phiếu giao* ở trang cha:
  //   ô đổ SẴN giá trị đang lưu, sửa thì GHI ĐÈ vào phiếu rồi mới in. Lưu hỏng ⇒ DỪNG, không in tờ
  //   mang địa điểm cũ trong khi người dùng vừa gõ địa điểm mới.
  //   Hàng RCS (17/12/2026): hỏi thêm Ký / KLG (`KlgRcsNhap`, đổ sẵn số đã lưu) — đổi ⇒ ghi đè vào phiếu rồi mới in, như trang cha.
  const dongRcs = (gh?.tems || []).filter((t) => laHangRcs(t.ma_hang))
    .map((t) => ({ key: t.id, ma: maHien(t), maHang: t.ma_hang, sl: Number(t.so_luong_giao) || 0 }));
  const moIn = (gop) => {
    setGiaoTai(gh?.giao_hang_tai || '');
    setKlgMap(Object.fromEntries((gh?.tems || []).filter((t) => laHangRcs(t.ma_hang))
      .map((t) => [t.id, t.klg != null ? String(Number(t.klg)) : ''])));
    setInGop(gop);
  };

  const doPrint = async () => {
    const cu = gh?.giao_hang_tai || '';
    const moi = (giaoTai || '').trim();
    setBusy(true);
    try {
      let phieu = gh;
      if (moi !== cu) {
        await datGiaoHangTai(giaoHangId, moi);
        phieu = { ...gh, giao_hang_tai: moi };
      }
      const doiKlg = (gh?.tems || []).filter((t) => laHangRcs(t.ma_hang)
        && klgSo(klgMap[t.id]) !== (t.klg != null ? Number(t.klg) : null));
      if (doiKlg.length) {
        await datKlgPhieu(giaoHangId, doiKlg.map((t) => ({ id: t.id, klg: klgSo(klgMap[t.id]) })));
        phieu = { ...phieu, tems: (phieu.tems || []).map((t) => (laHangRcs(t.ma_hang) ? { ...t, klg: klgSo(klgMap[t.id]) } : t)) };
      }
      if (phieu !== gh) {
        setGh(phieu);
        if (onChanged) onChanged();
      }
      const gop = inGop;
      setInGop(null);
      await printPhieuGiao(phieu, { gop, nguoiIn });
    } catch (e) {
      show(e.message || 'Không in được phiếu', 'error');
    } finally {
      setBusy(false);
    }
  };

  // BE: phiếu đã giao ⇒ trừ sổ cái tem + gửi lại phiếu sang ERP (tem còn lại); còn 1 tem ⇒ hủy cả phiếu.
  const doBoTem = async () => {
    const ly = lyDoBo.trim();
    if (!ly) { show('Nhập lý do bỏ tem', 'error'); return; }
    setBusy(true);
    try {
      const r = await boTemPhieuGiao(giaoHangId, boDong.id, ly);
      const kq = r.data || {};
      setBoDong(null);
      if (kq.huy_ca_phieu) show('Phiếu chỉ còn 1 tem — đã HỦY cả phiếu, đã báo ERP hủy');
      else if (kq.erp && !kq.erp.ok) show(`Đã bỏ tem ${maHien(boDong)} — nhưng ERP chưa nhận phiếu mới: ${kq.erp.loi}. Bấm "Gửi lại ERP" sau.`, 'error');
      else show(`Đã bỏ tem ${maHien(boDong)}${kq.erp ? ' — đã gửi lại phiếu sang ERP' : ''}`);
      await load();
      onChanged?.();
    } catch (e) {
      show(e.message || 'Không bỏ được tem', 'error');
    } finally {
      setBusy(false);
    }
  };

  // BE: phiếu đã giao ⇒ cộng sổ cái tem mới + gửi lại phiếu sang ERP với đủ tem.
  const sauThemTem = async (kq, n) => {
    setThemOpen(false);
    if (kq.erp && !kq.erp.ok) show(`Đã thêm ${n} tem — nhưng ERP chưa nhận phiếu mới: ${kq.erp.loi}. Bấm "Gửi lại ERP" sau.`, 'error');
    else show(`Đã thêm ${n} tem vào phiếu${kq.erp ? ' — đã gửi lại phiếu sang ERP' : ''}`);
    await load();
    onChanged?.();
  };

  const daGiao = gh?.trang_thai === 'DA_GIAO';
  const daHuy = gh?.trang_thai === 'HUY';

  return (
    <SidePanel
      open={!!giaoHangId}
      onClose={onClose}
      width="max-w-full md:max-w-[75vw]"
      title={gh ? `Phiếu giao ${gh.ma_phieu_giao}` : 'Phiếu giao'}
      subtitle={gh?.ten_khach_hang}
      footer={
        gh && (
          <>
            {/* 2 KIỂU IN (người dùng chốt): chi tiết từng tem · gộp theo code phần. */}
            <Button variant="ghost" icon="printer" onClick={() => moIn(false)}>In chi tiết</Button>
            <Button variant="ghost" icon="printer" onClick={() => moIn(true)}>In gộp</Button>
            {daGiao && canManage && (
              <Button variant="secondary" icon="wifi" onClick={() => { setCachGui(gh.erp_nhieu_id ? '' : 'GIU'); setHoiGuiLai(true); }} loading={busy}>Gửi lại ERP</Button>
            )}
            {!daGiao && canManage && <Button onClick={doConfirm} loading={busy}>Xác nhận giao</Button>}
          </>
        )
      }
    >
      {loading || !gh ? (
        <div className="py-10 text-center text-ink-soft">Đang tải...</div>
      ) : (
        // 2 cột (màn rộng): trái = thông tin + tem · phải = tờ phiếu xem trước (dựng bằng chính đường in). Hẹp: xếp chồng.
        <div className="flex flex-col gap-5 xl:flex-row xl:items-start">
        <div className="space-y-5 xl:w-[440px] xl:shrink-0">
          <section className="space-y-1 text-sm">
            <div className="flex justify-between"><span className="text-ink-soft">Trạng thái</span>
              {daHuy ? <Badge tone="danger">Đã hủy</Badge> : daGiao ? <Badge tone="success">Đã giao</Badge> : <Badge tone="warning">Chờ giao</Badge>}</div>
            <div className="flex justify-between"><span className="text-ink-soft">Đơn hàng</span><span className="font-medium text-ink">{gh.ma_don_hang || '—'}</span></div>
            <div className="flex justify-between"><span className="text-ink-soft">Ngày giao</span><span>{fmtDate(gh.ngay_giao)}</span></div>
            <div className="flex justify-between"><span className="text-ink-soft">Tổng</span><span className="font-medium text-ink">{fmtNum(gh.tong_sl)} ({gh.so_tem} tem)</span></div>
          </section>
          <section className="border-t border-line pt-4">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wide text-ink-soft">Tem giao ({gh.tems.length})</h3>
              {canManage && !daHuy && (
                <button type="button" onClick={() => setThemOpen(true)} title="Thêm tem vào phiếu này (tích hoặc quét mã tem)"
                  className="inline-flex items-center gap-1 rounded-control border border-primary/40 px-2 py-0.5 text-xs font-medium text-primary hover:bg-primary/5">
                  <Icon name="plus" size={13} />Thêm tem</button>
              )}
            </div>
            <div className="space-y-1.5">
              {gh.tems.map((t) => (
                <div key={t.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-control border border-line px-3 py-2 text-sm">
                  <span className="font-medium text-ink">{maHien(t)}</span>
                  {t.nguon && <Badge tone={t.nguon === 'SUA' || t.la_tem_sua ? 'warning' : 'info'}>{t.nguon === 'SUA' || t.la_tem_sua ? 'Sửa' : 'KCS'}</Badge>}
                  {/* Code phần (lệnh gom set có thể rất dài) xuống dòng riêng — cột trái panel hẹp khi có tờ xem trước bên phải. */}
                  <span className="order-last w-full break-words text-xs text-ink-soft">{t.phan_list || t.ma_lenh_san_xuat}</span>
                  <span className="ml-auto tabular-nums">{fmtNum(t.so_luong_giao)}</span>
                  <button type="button" onClick={() => setJourney({ temId: t.tem_id, maTem: t.ma_tem })}
                    className="rounded-control border border-line px-2 py-0.5 text-xs text-ink-soft hover:bg-surface-muted">Hành trình</button>
                  {canManage && !daHuy && (
                    <button type="button" onClick={() => { setLyDoBo(''); setBoDong(t); }}
                      title="Bỏ tem này khỏi phiếu (tích nhầm) — gửi lại phiếu sang ERP"
                      className="rounded-control border border-rose-200 px-2 py-0.5 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:border-rose-900 dark:hover:bg-rose-950/40">
                      Bỏ tem</button>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>
        <section className="min-w-0 flex-1 border-t border-line pt-4 xl:sticky xl:top-0 xl:border-l xl:border-t-0 xl:pl-5 xl:pt-0">
          <div className="mb-2 inline-flex rounded-control border border-line p-0.5 text-xs">
            {[[false, 'Chi tiết'], [true, 'Gộp theo phần in']].map(([g, ten]) => (
              <button key={ten} type="button" onClick={() => setXemGop(g)}
                className={`rounded px-2.5 py-1 font-medium ${xemGop === g ? 'bg-primary text-white' : 'text-ink-soft hover:bg-surface-muted'}`}>{ten}</button>
            ))}
          </div>
          <div className="h-[calc(100vh-14rem)] min-h-[420px]">
            <PhieuGiaoXemTruoc gh={gh} gop={xemGop} nguoiIn={nguoiIn} />
          </div>
        </section>
        </div>
      )}
      {journey && (
        <TemJourneyPanel temId={journey.temId} maTem={journey.maTem}
          fetcher={getTemHanhTrinh} onClose={() => setJourney(null)} />
      )}

      {/* Hỏi "Giao hàng tại" trước khi in (ô đổ sẵn giá trị đang lưu của phiếu). */}
      <Modal
        open={inGop !== null}
        onClose={() => setInGop(null)}
        title={`In phiếu giao ${inGop ? '(gộp theo phần in)' : '(chi tiết)'}`}
        footer={
          <>
            <Button chiXemOk variant="ghost" onClick={() => setInGop(null)}>Đóng</Button>
            <Button icon="printer" loading={busy} onClick={doPrint}>In phiếu</Button>
          </>
        }
      >
        <div className="mb-3 rounded-control bg-surface-muted px-3 py-2 text-xs text-ink-soft">
          Phiếu <b className="text-ink">{gh?.ma_phieu_giao}</b> · {gh?.tems?.length || 0} tem.
          Sửa ô dưới rồi bấm in thì <b>nơi giao được ghi đè vào phiếu</b>.
        </div>
        <Field label="Giao hàng tại">
          <Textarea rows={2} value={giaoTai} onChange={(e) => setGiaoTai(e.target.value)}
            placeholder="Vd: Kho B — Lô A1, KCN Long An (để trống nếu không cần in địa điểm)" />
        </Field>
        <KlgRcsNhap dong={dongRcs} klgMap={klgMap} setKlgMap={setKlgMap} />
      </Modal>

      <Modal
        open={hoiGuiLai}
        onClose={() => { if (!busy) setHoiGuiLai(false); }}
        title={`Gửi lại ERP — phiếu ${gh?.ma_phieu_giao || ''}`}
        footer={
          <>
            <Button variant="ghost" disabled={busy} onClick={() => setHoiGuiLai(false)}>Đóng</Button>
            <Button icon="wifi" loading={busy} disabled={!cachGui} onClick={doGuiLaiErp}>Gửi lại</Button>
          </>
        }
      >
        <div className="space-y-2 text-sm">
          {[
            ['GIU', 'Giữ số CT', 'Ghi đè phiếu cũ trên ERP. Dùng cho phiếu bình thường.'],
            ['MOI', 'Hủy phiếu cũ, cấp số CT mới', 'Dùng khi phiếu đã có người sửa trên ERP. Xong phải in lại giấy.'],
          ].map(([ma, ten, moTa]) => (
            <label key={ma} className={`flex cursor-pointer items-start gap-3 rounded-control border px-3 py-2 ${cachGui === ma ? 'border-primary bg-primary/5' : 'border-line'}`}>
              <input type="radio" name="cachGuiLaiErp" className="mt-1" checked={cachGui === ma} disabled={busy} onChange={() => setCachGui(ma)} />
              <span><span className="block font-medium text-ink">{ten}</span><span className="block text-xs text-ink-soft">{moTa}</span></span>
            </label>
          ))}
          {gh?.erp_nhieu_id && (
            <div className="rounded-control bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
              Phiếu này từng gửi ERP bằng 2 ID. Giữ số CT có thể làm ERP có 2 phiếu, nên kiểm trên ERP trước khi chọn.
            </div>
          )}
          <div className="text-xs text-ink-soft">Tem, số lượng và ngày giao giữ nguyên. Có thể mất 1–2 phút.</div>
        </div>
      </Modal>

      <Modal
        open={!!boDong}
        onClose={() => setBoDong(null)}
        title={boDong ? `Bỏ tem ${maHien(boDong)} khỏi phiếu` : 'Bỏ tem'}
        footer={
          <>
            <Button chiXemOk variant="ghost" onClick={() => setBoDong(null)}>Đóng</Button>
            <Button variant="danger" loading={busy} onClick={doBoTem} disabled={!lyDoBo.trim()}>
              {gh?.tems?.length <= 1 ? 'Hủy cả phiếu' : 'Bỏ tem'}
            </Button>
          </>
        }
      >
        {boDong && (
          <div className="mb-3 space-y-1 rounded-control bg-surface-muted px-3 py-2 text-xs text-ink-soft">
            <div>Phiếu <b className="text-ink">{gh?.ma_phieu_giao}</b> · tem <b className="text-ink">{maHien(boDong)}</b> · SL <b className="text-ink">{fmtNum(boDong.so_luong_giao)}</b></div>
            {gh?.tems?.length <= 1 ? (
              <div className="font-medium text-rose-600">Phiếu chỉ còn tem này ⇒ bỏ tem = HỦY CẢ PHIẾU và báo ERP hủy.</div>
            ) : (
              <div>
                Tem về lại <b>Danh sách tem giao</b> (vẫn giữ tích){daGiao ? <>, phiếu được <b>gửi lại ERP</b> với {gh.tems.length - 1} tem còn lại</> : null}.
              </div>
            )}
          </div>
        )}
        <Field label="Lý do (bắt buộc)">
          <Textarea rows={2} value={lyDoBo} onChange={(e) => setLyDoBo(e.target.value)} placeholder="Vd: tích nhầm tem" />
        </Field>
      </Modal>

      <ThemTemPhieuModal open={themOpen} onClose={() => setThemOpen(false)} gh={gh} onDaThem={sauThemTem} show={show} />

      <Toast toast={toast} />
    </SidePanel>
  );
}
