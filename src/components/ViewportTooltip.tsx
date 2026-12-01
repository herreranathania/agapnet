import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

interface ViewportTooltipProps {
  open: boolean;
  children: ReactNode;
  anchor?: { x: number; y: number };
  onDismiss?: () => void;
}

export function ViewportTooltip({ open, children, anchor, onDismiss }: ViewportTooltipProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ left: 0, top: 0 });
  const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (!open) return;
    const trackPointer = (event: PointerEvent) => setPointer({ x: event.clientX, y: event.clientY });
    window.addEventListener('pointermove', trackPointer, { passive: true });
    window.addEventListener('pointerdown', trackPointer, { passive: true });
    return () => {
      window.removeEventListener('pointermove', trackPointer);
      window.removeEventListener('pointerdown', trackPointer);
    };
  }, [open]);

  useLayoutEffect(() => {
    if (!open) return;
    const update = () => {
      const node = ref.current;
      const margin = 10;
      const point = anchor ?? pointer ?? { x: window.innerWidth / 2, y: 84 };
      const width = node?.offsetWidth ?? Math.min(320, window.innerWidth * 0.9);
      const height = node?.offsetHeight ?? 96;
      const preferTop = point.y - height - 12;
      const top = preferTop >= margin ? preferTop : Math.min(point.y + 12, window.innerHeight - height - margin);
      const left = Math.max(margin, Math.min(point.x - width / 2, window.innerWidth - width - margin));
      setPosition({ left, top: Math.max(margin, top) });
    };
    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [open, anchor?.x, anchor?.y, pointer?.x, pointer?.y, children]);

  if (!open || typeof document === 'undefined') return null;
  return createPortal(
    <div
      ref={ref}
      role="status"
      onPointerDown={onDismiss}
      className="fixed z-[1000] max-w-[90vw] rounded-lg border border-[#DCE3D7] bg-white px-3 py-2 text-left shadow-[0_6px_18px_rgba(22,48,34,0.12)] pointer-events-auto"
      style={{ left: position.left, top: position.top }}
    >
      {children}
    </div>,
    document.body,
  );
}
