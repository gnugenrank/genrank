/** 바르는 방향을 그린 얼굴. 첫 화면의 '바르는 법 배우기' 타일과 /mirror의 맨 위가 같은 그림을 씁니다. */
import Image from 'next/image';
import type { CSSProperties } from 'react';

/** 얼굴 안쪽에서 바깥쪽으로 바르는 방향. face.webp(1000×1000) 위의 점입니다 */
const STROKES = ['M470 262Q400 232 318 272', 'M550 262Q620 232 702 272', 'M420 590Q345 588 272 500', 'M602 590Q677 588 750 500', 'M462 800Q385 785 300 672', 'M560 800Q637 785 722 672'];

export const HowFace = ({ sizes }: { sizes: string }) => (
  <span className="door-disc door-face how">
    <span>
      <Image src="/landing/face.webp" alt="" width={1000} height={1000} sizes={sizes} loading="eager" />
      <svg viewBox="0 0 1000 1000">
        {STROKES.map((d, i) => {
          const [x, y] = d.slice(1).split(/[ Q]/);
          return (
            <g key={d} style={{ '--i': i >> 1 } as CSSProperties}>
              <circle cx={x} cy={y} r="14" />
              <path pathLength={1} d={d} />
            </g>
          );
        })}
      </svg>
    </span>
  </span>
);
