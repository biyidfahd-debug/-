import React, { useRef, useState, useEffect } from 'react';

interface SwipeableNotificationBannerProps {
  onDismiss: () => void;
  className?: string;
  dir?: 'rtl' | 'ltr';
  role?: string;
  children: React.ReactNode;
}

export const SwipeableNotificationBanner: React.FC<SwipeableNotificationBannerProps> = ({
  onDismiss,
  className = '',
  dir,
  role,
  children,
}) => {
  const [dragX, setDragX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [dismissedDir, setDismissedDir] = useState<-1 | 1 | 0>(0);

  const startXRef = useRef<number | null>(null);
  const startYRef = useRef<number | null>(null);
  const horizontalLockRef = useRef<boolean | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const exitTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (target && target.closest('button, a, input, select, textarea')) {
      return;
    }
    if (dismissedDir !== 0) return;
    startXRef.current = e.clientX;
    startYRef.current = e.clientY;
    horizontalLockRef.current = null;
    pointerIdRef.current = e.pointerId;
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (startXRef.current === null || startYRef.current === null || dismissedDir !== 0) return;
    const dx = e.clientX - startXRef.current;
    const dy = e.clientY - startYRef.current;

    if (horizontalLockRef.current === null) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      horizontalLockRef.current = Math.abs(dx) >= Math.abs(dy);
      if (!horizontalLockRef.current) {
        startXRef.current = null;
        startYRef.current = null;
        setIsDragging(false);
        setDragX(0);
        return;
      }
    }

    if (horizontalLockRef.current) {
      setDragX(dx);
    }
  };

  const finishDrag = () => {
    if (startXRef.current === null && !isDragging) return;
    const currentDx = dragX;
    startXRef.current = null;
    startYRef.current = null;
    horizontalLockRef.current = null;
    pointerIdRef.current = null;
    setIsDragging(false);

    if (Math.abs(currentDx) >= 72) {
      const dirSign: -1 | 1 = currentDx >= 0 ? 1 : -1;
      setDismissedDir(dirSign);
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
      }
      exitTimerRef.current = window.setTimeout(() => {
        exitTimerRef.current = null;
        onDismiss();
      }, 150);
    } else {
      setDragX(0);
    }
  };

  const translateX =
    dismissedDir === 1 ? 320 : dismissedDir === -1 ? -320 : dragX;
  const opacity =
    dismissedDir !== 0 ? 0 : Math.max(0.25, 1 - Math.abs(dragX) / 220);

  return (
    <div
      dir={dir}
      role={role}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
      style={{
        transform: `translate3d(${translateX}px, 0, 0)`,
        opacity,
        transition: isDragging ? 'none' : 'transform 180ms ease, opacity 180ms ease',
      }}
      className={`touch-pan-y select-none ${className}`}
    >
      {children}
    </div>
  );
};
