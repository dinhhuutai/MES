import { useMemo, useState } from 'react';
import { Combobox, ComboboxInput, ComboboxOptions, ComboboxOption } from '@headlessui/react';
import Icon from './Icon';
import { inputClass } from './controls';
import { khopTungTu } from '../../utils/timKiem';

// Ô CHỌN NHIỀU TRONG DANH SÁCH (02/12/2026 — OQC "Lỗi cho giao" chọn nhiều lỗi / tem). Giá trị = MẢNG khóa (`getValue`), chỉ chọn
//   được mục có trong `options` (khác `NhieuNguoiSelect` — lưu chuỗi tên, cho gõ tự do). Mục đã chọn hiện thành viên (bấm ✕ để
//   bỏ) phía trên ô; bấm vào ô là bung danh sách (mục đã chọn tự ẩn), chọn xong ô trống lại để chọn tiếp. Tìm không dấu, khớp
//   TỪNG TỪ (`khopTungTu`).
//   `onEnterTrong` (tùy chọn): Enter khi ô trống và danh sách đang đóng ⇒ báo bên gọi chuyển ô (bảng nhập nhiều dòng).
//   `gon`: viên nhỏ cho ô trong bảng.
export default function ChonNhieu({
  value = [], onChange, options = [], getValue = (o) => o.id, getLabel = (o) => String(o), getSearch,
  placeholder = 'Gõ để tìm…', disabled = false, onEnterTrong, gon = false,
}) {
  const [query, setQuery] = useState('');
  const ds = useMemo(() => (Array.isArray(value) ? value.map(String) : []), [value]);
  const theoKhoa = useMemo(() => new Map(options.map((o) => [String(getValue(o)), o])), [options, getValue]);
  const timChu = getSearch || getLabel;
  const filtered = useMemo(() => {
    const conLai = options.filter((o) => !ds.includes(String(getValue(o))));
    return !query.trim() ? conLai : conLai.filter((o) => khopTungTu(timChu(o), query));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [options, ds, query]);
  const them = (k) => { if (k != null && k !== '' && !ds.includes(String(k))) onChange([...ds, String(k)]); };
  const bo = (k) => onChange(ds.filter((x) => x !== k));

  return (
    <div>
      {ds.length > 0 && (
        <div className={`flex flex-wrap items-center gap-1 ${gon ? 'mb-1' : 'mb-1.5'}`}>
          {ds.map((k) => {
            const o = theoKhoa.get(k);
            return (
              <span key={k} className={`inline-flex max-w-full items-center gap-1 rounded-full bg-rose-50 font-medium text-rose-700 ring-1 ring-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:ring-rose-900 ${gon ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'}`}>
                <span className="truncate">{o ? getLabel(o) : k}</span>
                {!disabled && (
                  <button type="button" onClick={() => bo(k)} aria-label={`Bỏ ${o ? getLabel(o) : k}`} className="shrink-0 hover:text-danger">
                    <Icon name="x" size={gon ? 11 : 12} />
                  </button>
                )}
              </span>
            );
          })}
        </div>
      )}
      <Combobox value="" onChange={(v) => { them(v); setQuery(''); }} onClose={() => setQuery('')} immediate disabled={disabled}>
        <div className="relative">
          <ComboboxInput
            className={gon ? 'h-9 w-full rounded-input border border-line bg-surface px-2 text-sm focus:border-primary focus:outline-none' : `${inputClass} bg-surface`}
            placeholder={ds.length ? 'Chọn thêm…' : placeholder}
            autoComplete="off"
            value={query}
            displayValue={() => query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              // Enter ở ô trống, danh sách đang ĐÓNG ⇒ sang ô sau (để Headless UI tự xử lý khi danh sách đang mở).
              if (e.key === 'Enter' && onEnterTrong && !query.trim() && e.currentTarget.getAttribute('aria-expanded') !== 'true') {
                e.preventDefault();
                onEnterTrong();
              }
            }}
          />
          <ComboboxOptions anchor="bottom start"
            className="z-[70] max-h-64 w-[var(--input-width)] min-w-[14rem] overflow-auto rounded-input border border-line bg-surface shadow-card [--anchor-gap:4px]">
            {filtered.map((o) => (
              <ComboboxOption key={String(getValue(o))} value={String(getValue(o))}
                className="cursor-pointer px-3 py-2 text-sm text-ink data-[focus]:bg-primary-wash data-[focus]:text-primary">
                {getLabel(o)}
              </ComboboxOption>
            ))}
            {filtered.length === 0 && (
              <div className="px-3 py-2 text-sm text-ink-soft">{query.trim() ? 'Không có mục khớp' : 'Đã chọn hết'}</div>
            )}
          </ComboboxOptions>
        </div>
      </Combobox>
    </div>
  );
}
