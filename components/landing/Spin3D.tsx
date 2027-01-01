'use client';
/**
 * 랜딩의 제품 그림을 사진 그대로 3D 제품으로 바꿔 보여 줍니다.
 * - 처음에는 사진(next/image)이 보이고, 3D 모델이 준비되면 그 자리에서 3D로 바뀝니다.
 * - 3D는 페이지 전체에 하나만 있는 캔버스(SpinCanvasMount)가 그립니다. 제품마다 캔버스를 만들지 않습니다.
 * - 제품이 화면에 가까워지기 전에는 3D 모델(1.2MB)을 받지 않습니다.
 * - 768px보다 좁은 화면, '동작 줄이기', WebGL이 없는 브라우저에서는 사진만 보입니다.
 */
import Image from 'next/image';
import dynamic from 'next/dynamic';
import { useEffect, useState, useSyncExternalStore } from 'react';
import type { Category } from '@/lib/types';

const SpinView = dynamic(() => import('./SpinStage').then((m) => m.SpinView), { ssr: false });
const SpinCanvas = dynamic(() => import('./SpinStage').then((m) => m.SpinCanvas), { ssr: false });

let can: boolean | null = null;
function check() {
  if (can !== null) return can;
  try {
    const c = document.createElement('canvas');
    const gl = !!(c.getContext('webgl2') || c.getContext('webgl'));
    can = gl && matchMedia('(min-width: 768px)').matches && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    can = false;
  }
  return can;
}

/** 3D를 쓸 수 있는 환경인지 (서버와 첫 렌더에서는 false) */
export function useCan3D() {
  return useSyncExternalStore(
    () => () => {},
    check,
    () => false,
  );
}

/** 제품 그림이 화면에 가까워졌는지. 페이지 전체가 함께 씁니다 */
let near = false;
const waiting = new Set<() => void>();
const useNear = () =>
  useSyncExternalStore(
    (f) => (waiting.add(f), () => waiting.delete(f)),
    () => near,
    () => false,
  );

export type SpinProps = {
  category: Category;
  src: string;
  alt: string;
  width: number;
  height: number;
  sizes: string;
  priority?: boolean;
  /** 사진 안에서 제품이 차지하는 높이 비율과 바닥선 위치 (prepare_products.py와 같은 값) */
  fill?: number;
  bottom?: number;
  /** 화면 기준으로 기울인 각도(도) */
  roll?: number;
  className?: string;
};

export function Spin3D({ category, src, alt, width, height, sizes, priority, fill = 0.86, bottom = 0.95, roll = 0, className }: SpinProps) {
  const can3d = useCan3D();
  const on = useNear() && can3d;
  const [shown, setShown] = useState(false);
  return (
    <span className={`spin ${shown ? 'spin-on' : ''} ${className ?? ''}`}>
      <Image src={src} alt={alt} width={width} height={height} sizes={sizes} priority={priority} />
      {on && <SpinView category={category} fill={fill} bottom={bottom} roll={roll} onShown={() => setShown(true)} />}
    </span>
  );
}

/** 페이지에 한 번만 둡니다. */
export function SpinCanvasMount() {
  const on = useCan3D();
  const go = useNear();
  useEffect(() => {
    if (!on || near) return;
    const start = () => {
      near = true;
      waiting.forEach((f) => f());
    };
    const w = window as Window & { requestIdleCallback?: (cb: () => void) => number };
    const eye = new IntersectionObserver(
      (seen) => {
        if (!seen.some((s) => s.isIntersecting)) return;
        eye.disconnect();
        // 첫 화면이 다 그려진 다음에 3D를 불러옵니다
        if (w.requestIdleCallback) w.requestIdleCallback(start);
        else setTimeout(start, 600);
      },
      { rootMargin: '600px 0px' },
    );
    document.querySelectorAll('.spin').forEach((el) => eye.observe(el));
    return () => eye.disconnect();
  }, [on]);
  return on && go ? <SpinCanvas /> : null;
}
