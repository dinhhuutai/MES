import { useEffect, useState } from 'react';

// Màn hẹp hơn `rong` px (mặc định 1024 = `lg` của Tailwind: điện thoại / máy tính bảng dọc) — dùng khi CSS không đủ (đổi hành vi, không chỉ đổi cỡ).
export default function useManHep(rong = 1024) {
  const hoi = `(max-width: ${rong - 0.02}px)`;
  const [hep, setHep] = useState(() => typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia(hoi).matches);
  useEffect(() => {
    if (!window.matchMedia) return undefined;
    const m = window.matchMedia(hoi); const doi = () => setHep(m.matches);
    doi();
    if (m.addEventListener) { m.addEventListener('change', doi); return () => m.removeEventListener('change', doi); }
    m.addListener(doi); return () => m.removeListener(doi); // iOS cũ
  }, [hoi]);
  return hep;
}
