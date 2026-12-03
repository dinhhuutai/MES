import { useEffect, useState, useCallback } from 'react';
import Toolbar from '../../../components/common/Toolbar';
import Badge from '../../../components/common/Badge';
import Button from '../../../components/common/Button';
import Modal from '../../../components/common/Modal';
import Icon from '../../../components/common/Icon';
import Toast from '../../../components/common/Toast';
import { Field, Select, Input, Textarea } from '../../../components/common/controls';
import NhieuNguoiSelect from '../../../components/common/NhieuNguoiSelect';
import { listUserOptions } from '../../../services/userService';
import useToast from '../../../hooks/useToast';
import usePermissions from '../../../hooks/usePermissions';
import useNow, { fmtRemain } from '../../../hooks/useNow';
import {
  getXePhoi, listTemChoPhoi, addTemToXe, adjustPhoi, confirmDry,
} from '../../../services/productionService';
import { fmtNum } from '../../../utils/format';

const NEAR_MS = 5 * 60 * 1000; // ngưỡng "sắp xong" — nhấp nháy cảnh báo

// Tìm mã tem (25/10/2026): khớp 1 phần, không phân biệt hoa thường; gõ/quét đủ 12 số thì so 10 số sau
// (nhãn 15/16/17 cùng 1 tem). Đang tìm ⇒ chỉ hiện xe có tem khớp, và chỉ tem khớp.
const chuanMa = (s) => String(s || '').trim().toLowerCase();
function khopTimTem(maTem, q) {
  const m = chuanMa(maTem);
  if (/^\d{12}$/.test(q) && /^\d{12}$/.test(m)) return m.slice(2) === q.slice(2);
  return m.includes(q);
}

export default function XePhoiPage() {
  const { can } = usePermissions();
  const { toast, show } = useToast();
  const now = useNow();
  const canXe = can('XEPHOI');

  const [xe, setXe] = useState([]);
  const [loading, setLoading] = useState(true);
  const [temChoPhoi, setTemChoPhoi] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ temId: '', xeId: '', soLuongPhoi: '', phut: '60' });
  const [saving, setSaving] = useState(false);
  const [adjust, setAdjust] = useState(null); // { tem_xe_id, ma_tem } đang chỉnh giờ
  const [adjustMin, setAdjustMin] = useState('60');
  // Tem đang hỏi "Xác nhận khô" — MẢNG (03/12/2026, người dùng: "cho xác nhận hoàn tất chờ khô cùng lúc nhiều tem, có checkbox"):
  //   1 tem (nút trên thẻ) hoặc các tem đã tích. BE vẫn từng tem (`confirmDry`), gọi lần lượt.
  const [kho, setKho] = useState(null);
  const [chon, setChon] = useState(() => new Set()); // tem_id đã tích
  // Khô SỚM hơn giờ phơi dự kiến ⇒ BẮT BUỘC owner cho khô + lý do (27/10/2026, BE 422 THIEU_OWNER_KHO / THIEU_LY_DO_KHO).
  const [khoOwner, setKhoOwner] = useState('');
  const [khoLyDo, setKhoLyDo] = useState('');
  const [userOpts, setUserOpts] = useState([]);
  const [tim, setTim] = useState('');
  const q = chuanMa(tim);
  const xeHien = !q ? xe : xe
    .map((x) => ({ ...x, tems: x.tems.filter((t) => khopTimTem(t.ma_tem, q)) }))
    .filter((x) => x.tems.length);

  // silent=true: làm mới nền (interval / sau thao tác) — KHÔNG bật loading để tránh chớp cả lưới.
  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await getXePhoi();
      setXe(res.data);
    } catch (e) {
      show(e.message || 'Lỗi tải', 'error');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [show]);

  useEffect(() => {
    load();
    const t = setInterval(() => load(true), 15000);
    return () => clearInterval(t);
  }, [load]);

  // Tem đã rời xe (khô / người khác xử lý) ⇒ bỏ khỏi danh sách tích.
  useEffect(() => {
    setChon((cu) => {
      if (!cu.size) return cu;
      const con = new Set(xe.flatMap((x) => x.tems.map((t) => t.tem_id)));
      const moi = new Set([...cu].filter((id) => con.has(id)));
      return moi.size === cu.size ? cu : moi;
    });
  }, [xe]);
  const tich = (id) => setChon((cu) => { const s = new Set(cu); if (s.has(id)) s.delete(id); else s.add(id); return s; });
  const tichCaXe = (tems, bat) => setChon((cu) => {
    const s = new Set(cu);
    tems.forEach((t) => (bat ? s.add(t.tem_id) : s.delete(t.tem_id)));
    return s;
  });
  const temDaChon = xe.flatMap((x) => x.tems).filter((t) => chon.has(t.tem_id));

  const openAdd = async (xeId) => {
    try {
      const res = await listTemChoPhoi({});
      setTemChoPhoi(res.data);
      const first = res.data[0];
      setForm({ temId: first?.tem_id || '', xeId: xeId || '', soLuongPhoi: String(first?.so_luong || ''), phut: '60' });
      setModalOpen(true);
    } catch (e) {
      show(e.message || 'Lỗi', 'error');
    }
  };

  const doAdd = async () => {
    setSaving(true);
    try {
      await addTemToXe({
        temId: form.temId, xeId: form.xeId,
        soLuongPhoi: form.soLuongPhoi ? Number(form.soLuongPhoi) : null,
        phut: form.phut ? Number(form.phut) : 0,
      });
      show('Đã đưa tem vào xe phơi');
      setModalOpen(false);
      load(true);
    } catch (e) {
      show(e.message || 'Thất bại', 'error');
    } finally {
      setSaving(false);
    }
  };

  const openAdjust = (t) => { setAdjust(t); setAdjustMin('60'); };
  const doAdjust = async () => {
    setSaving(true);
    try {
      await adjustPhoi(adjust.tem_xe_id, Number(adjustMin) || 0);
      show(`Đã chỉnh thời gian phơi tem ${adjust.ma_tem}`);
      setAdjust(null);
      load(true);
    } catch (e) {
      show(e.message || 'Thất bại', 'error');
    } finally {
      setSaving(false);
    }
  };

  // XÁC NHẬN KHÔ TAY (19/10/2026): tem khô sớm / trường hợp ngoài mong muốn ⇒ chuyển ngay sang chờ KCS, không đợi hết
  //   giờ phơi (BE `production.service confirmDry` — kẹp giờ phơi xong về bây giờ + ghi audit `XAC_NHAN_KHO`).
  //   Nhiều tem: tem nào chưa tới giờ phơi xong mới cần owner + lý do (dùng chung 1 owner / 1 lý do cho các tem khô sớm).
  const laSom = (t) => new Date(t.tg_kt_phoi).getTime() > now;
  const temSom = (kho || []).filter(laSom);
  const khoSom = temSom.length > 0;
  const moKho = (ds) => {
    setKho(ds); setKhoOwner(''); setKhoLyDo('');
    if (!userOpts.length) listUserOptions({ limit: 500 }).then((r) => setUserOpts(r.data || [])).catch(() => {});
  };
  const doKho = async () => {
    if (khoSom && (!khoOwner.trim() || !khoLyDo.trim())) { show('Có tem khô sớm hơn giờ phơi — nhập owner cho khô và lý do', 'error'); return; }
    setSaving(true);
    const ok = []; const loi = [];
    for (const t of kho) {
      try {
        // eslint-disable-next-line no-await-in-loop
        await confirmDry(t.tem_id, laSom(t) ? { owner: khoOwner.trim(), lyDo: khoLyDo.trim() } : {});
        ok.push(t.tem_id);
      } catch (e) {
        loi.push(`${t.ma_tem}: ${e.message || 'lỗi'}`);
      }
    }
    setSaving(false);
    setChon((cu) => { const s = new Set(cu); ok.forEach((id) => s.delete(id)); return s; });
    if (loi.length) {
      show(`Đã xác nhận khô ${ok.length}/${kho.length} tem. Lỗi: ${loi.slice(0, 3).join(' · ')}${loi.length > 3 ? ` … (+${loi.length - 3})` : ''}`, 'error');
      setKho((cu) => (cu || []).filter((t) => !ok.includes(t.tem_id)));
    } else {
      show(kho.length === 1 ? `Đã xác nhận khô tem ${kho[0].ma_tem} — tem chuyển sang chờ KCS` : `Đã xác nhận khô ${ok.length} tem — chuyển sang chờ KCS`);
      setKho(null);
    }
    load(true);
  };

  return (
    <div>
      <Toolbar title="Tình trạng xe phơi" search={tim} onSearch={setTim} searchPlaceholder="Tìm mã tem...">
        {canXe && chon.size > 0 && (
          <>
            <Button variant="ghost" onClick={() => setChon(new Set())}>Bỏ chọn</Button>
            <Button variant="success" icon="check" onClick={() => moKho(temDaChon)}>Xác nhận khô ({chon.size})</Button>
          </>
        )}
        {canXe && <Button icon="truck" onClick={() => openAdd('')}>Đưa tem vào xe</Button>}
      </Toolbar>

      {loading ? (
        <div className="py-10 text-center text-ink-soft">Đang tải...</div>
      ) : (
        // 27/10/2026 (người dùng: "phân bổ tem đều ra 4 cột cho dễ nhìn"): bản cũ mỗi XE 1 cột ⇒ xe đầy (prod 27/10: XP01 36
        //   tem, 3 xe kia trống) thành 1 cột rất dài. Nay xe CÓ TEM chiếm cả bề ngang, tem chia đều 4 cột; xe trống gom 1 hàng thẻ nhỏ.
        <div className="space-y-4">
          {q && xeHien.length === 0 && (
            <div className="py-10 text-center text-sm text-ink-soft">Không có tem nào trên xe phơi khớp "{tim.trim()}"</div>
          )}
          {xeHien.filter((x) => x.tems.length > 0).map((x) => (
            <div key={x.id} className="card p-4">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {canXe && (
                    <input type="checkbox" className="h-4 w-4 cursor-pointer accent-primary" title="Chọn cả xe để xác nhận khô"
                      checked={x.tems.every((t) => chon.has(t.tem_id))}
                      onChange={(e) => tichCaXe(x.tems, e.target.checked)} />
                  )}
                  <Icon name="truck" size={18} className="text-primary" />
                  <span className="font-bold text-ink">{x.ma_xe_phoi}</span>
                  <Badge tone="info">{x.tems.length} tem</Badge>
                </div>
                {canXe && (
                  <button onClick={() => openAdd(x.id)}
                    className="rounded-control border border-dashed border-line px-3 py-1.5 text-xs font-medium text-ink-soft hover:bg-surface-muted">
                    + Thêm tem
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {x.tems.map((t) => {
                  const ms = new Date(t.tg_kt_phoi).getTime() - now;
                  const done = ms <= 0;
                  const soon = !done && ms <= NEAR_MS; // sắp xong → nhấp nháy cảnh báo
                  return (
                    <div key={t.tem_xe_id}
                      className={`rounded-control border-2 px-3 py-2 text-sm transition ${
                        done ? 'animate-blink-danger border-rose-400'
                          : soon ? 'animate-blink-warning border-amber-400'
                          : 'border-line'
                      }`}>
                      <div className="flex items-center justify-between">
                        {canXe ? (
                          <label className="flex cursor-pointer items-center gap-2">
                            <input type="checkbox" className="h-4 w-4 accent-primary" checked={chon.has(t.tem_id)} onChange={() => tich(t.tem_id)} />
                            <span className="font-semibold text-ink">{t.ma_tem}</span>
                          </label>
                        ) : <span className="font-semibold text-ink">{t.ma_tem}</span>}
                        <span className={`font-mono text-xs font-bold ${
                          done ? 'text-rose-800' : soon ? 'text-amber-800' : 'text-ink-soft'
                        }`}>
                          {fmtRemain(ms)}
                        </span>
                      </div>
                      <div className="mt-0.5 text-xs text-ink-soft">
                        {[t.ten_khach_hang, t.ma_don_hang, t.ma_hang].filter(Boolean).join(' · ')}
                      </div>
                      <div className="text-xs text-ink-soft">
                        {[t.mau_vai, t.kich_vai && `${t.kich_vai}/${t.kich_phim || ''}`].filter(Boolean).join(' · ')}
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-ink">SL {fmtNum(t.so_luong_phoi)} pcs</span>
                        {canXe && (
                          <span className="flex items-center gap-3">
                            <button onClick={() => openAdjust(t)}
                              className="text-xs font-medium text-primary hover:underline">Chỉnh giờ</button>
                            <button onClick={() => moKho([t])} title="Tem đã khô — chuyển ngay sang chờ KCS, không đợi hết giờ phơi"
                              className="text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-400">Xác nhận khô</button>
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
          {xeHien.some((x) => x.tems.length === 0) && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {xeHien.filter((x) => x.tems.length === 0).map((x) => (
                <div key={x.id} className="card flex items-center justify-between gap-2 p-3">
                  <div className="flex items-center gap-2">
                    <Icon name="truck" size={18} className="text-primary" />
                    <span className="font-bold text-ink">{x.ma_xe_phoi}</span>
                    <span className="text-xs text-ink-soft">Trống</span>
                  </div>
                  {canXe && (
                    <button onClick={() => openAdd(x.id)}
                      className="rounded-control border border-dashed border-line px-3 py-1.5 text-xs font-medium text-ink-soft hover:bg-surface-muted">
                      + Thêm tem
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Đưa tem vào xe phơi"
        footer={
          <>
            <Button chiXemOk variant="ghost" onClick={() => setModalOpen(false)}>Hủy</Button>
            <Button onClick={doAdd} loading={saving} disabled={!form.temId || !form.xeId}>Xác nhận</Button>
          </>
        }
      >
        {temChoPhoi.length === 0 ? (
          <p className="text-sm text-ink-soft">Không có tem nào chờ phơi (tem trạng thái "Chờ phơi").</p>
        ) : (
          <>
            <Field label="Tem" required>
              <Select value={form.temId} onChange={(e) => {
                const t = temChoPhoi.find((x) => x.tem_id === e.target.value);
                setForm({ ...form, temId: e.target.value, soLuongPhoi: String(t?.so_luong || '') });
              }}>
                {temChoPhoi.map((t) => (
                  <option key={t.tem_id} value={t.tem_id}>{t.ma_tem} · {t.ma_lenh_san_xuat} · SL {t.so_luong}</option>
                ))}
              </Select>
            </Field>
            <Field label="Xe phơi" required>
              <Select value={form.xeId} onChange={(e) => setForm({ ...form, xeId: e.target.value })}>
                <option value="">— Chọn xe —</option>
                {xe.map((x) => <option key={x.id} value={x.id}>{x.ma_xe_phoi} — {x.ten_xe_phoi}</option>)}
              </Select>
            </Field>
            <div className="grid grid-cols-2 gap-x-4">
              <Field label="Số lượng phơi">
                <Input type="number" value={form.soLuongPhoi} onChange={(e) => setForm({ ...form, soLuongPhoi: e.target.value })} />
              </Field>
              <Field label="Thời gian phơi (phút)">
                <Input type="number" value={form.phut} onChange={(e) => setForm({ ...form, phut: e.target.value })} />
              </Field>
            </div>
          </>
        )}
      </Modal>

      <Modal
        open={!!adjust}
        onClose={() => setAdjust(null)}
        title={adjust ? `Chỉnh giờ phơi — ${adjust.ma_tem}` : 'Chỉnh giờ phơi'}
        footer={
          <>
            <Button chiXemOk variant="ghost" onClick={() => setAdjust(null)}>Hủy</Button>
            <Button onClick={doAdjust} loading={saving}>Cập nhật</Button>
          </>
        }
      >
        <Field label="Thời gian phơi còn lại (phút, tính từ bây giờ)" required>
          <Input type="number" value={adjustMin} onChange={(e) => setAdjustMin(e.target.value)} placeholder="vd: 60" />
        </Field>
        <p className="text-xs text-ink-soft">Đếm ngược sẽ được đặt lại = bây giờ + số phút nhập.</p>
      </Modal>

      <Modal
        open={!!kho}
        onClose={() => (saving ? null : setKho(null))}
        size="md"
        title={kho && kho.length > 1 ? `Xác nhận khô — ${kho.length} tem` : `Xác nhận khô — ${kho?.[0]?.ma_tem || ''}`}
        footer={(
          <>
            <Button chiXemOk variant="ghost" onClick={() => setKho(null)} disabled={saving}>Hủy</Button>
            <Button onClick={doKho} loading={saving} disabled={!kho?.length || (khoSom && (!khoOwner.trim() || !khoLyDo.trim()))}>
              Xác nhận khô{kho && kho.length > 1 ? ` ${kho.length} tem` : ''}
            </Button>
          </>
        )}
      >
        {kho && kho.length === 1 && (
          <p className="mb-3 text-sm text-ink-soft">
            Tem <b className="text-ink">{kho[0].ma_tem}</b> ({fmtNum(kho[0].so_luong_phoi)} pcs) đã khô? Tem rời xe phơi và chuyển ngay sang chờ KCS.
          </p>
        )}
        {kho && kho.length > 1 && (
          <div className="mb-3">
            <p className="mb-2 text-sm text-ink-soft">
              {kho.length} tem ({fmtNum(kho.reduce((s, t) => s + (Number(t.so_luong_phoi) || 0), 0))} pcs) đã khô? Các tem rời xe phơi và chuyển ngay sang chờ KCS.
            </p>
            <div className="max-h-48 overflow-y-auto rounded-control border border-line text-xs">
              {kho.map((t) => (
                <div key={t.tem_xe_id} className="flex items-center justify-between border-b border-line px-2 py-1 last:border-0">
                  <span className="font-medium text-ink">{t.ma_tem}</span>
                  <span className="text-ink-soft">{fmtNum(t.so_luong_phoi)} pcs</span>
                  <span className={laSom(t) ? 'font-semibold text-amber-700' : 'text-emerald-700'}>
                    {laSom(t) ? `Sớm — còn ${fmtRemain(new Date(t.tg_kt_phoi).getTime() - now)}` : 'Đã đủ giờ'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
        {kho && (
          <div className="space-y-3">
            {khoSom && (
              <>
                <div className="rounded-control border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300">
                  {kho.length === 1
                    ? <>Chưa tới giờ phơi xong — còn <b>{fmtRemain(new Date(kho[0].tg_kt_phoi).getTime() - now)}</b>. Cho khô sớm phải có owner và lý do.</>
                    : <><b>{temSom.length}</b> tem chưa tới giờ phơi xong — cho khô sớm phải có owner và lý do (dùng chung cho các tem đó).</>}
                </div>
                <Field label="Owner cho khô sớm" required>
                  <NhieuNguoiSelect value={khoOwner} onChange={setKhoOwner} options={userOpts} placeholder="Chọn hoặc gõ tên rồi Enter..." />
                </Field>
                <Field label="Lý do" required>
                  <Textarea rows={2} maxLength={500} value={khoLyDo} onChange={(e) => setKhoLyDo(e.target.value)}
                    placeholder="Vì sao cho khô sớm (vd: mực khô nhanh, hàng gấp)..." />
                </Field>
              </>
            )}
          </div>
        )}
      </Modal>

      <Toast toast={toast} />
    </div>
  );
}
