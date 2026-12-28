/**
 * 화장품을 얼굴에 한 번에 다 바르면 몇 mm인지, 다 쓰는 데 얼마나 걸리는지 계산합니다. (/layers)
 * 넓이는 GNM v4.0의 기본 얼굴과 몸에서 쟀습니다(scripts/face/build_face.py). 나머지 값의 근거는 아래에 적었습니다.
 */
import face from '@/data/face.json';
import type { Category } from './types';

/** 한 통의 양(ml). 제품 이름에 용량이 있는 것이 거의 없어 이 서비스가 정한 값입니다. 1ml를 1g으로 봅니다. */
export const JAR = 50;
/** 크림을 하루에 바르는 양(g). 유럽 사용자의 상위 10% 지점: SCCS/1647/22 표 3A */
export const CREAM_A_DAY = 1.54;
/** SPF를 잴 때 바르는 양(g/cm2). 실제로는 이 4분의 1쯤만 바릅니다: Kim 외, 2010 */
export const SUN_DOSE = 0.002;
/** 손끝 한 마디에 짜는 양(g). 피부과에서 쓰는 단위로, 약 0.5g으로 봅니다: Long, Finlay, 1991 */
export const TIP = 0.5;
export const FACE = face.faceCm2;
export const BODY = face.bodyCm2;
export const SOURCES = {
  gnm: 'https://huggingface.co/google/gnm-v4',
  cream: 'https://health.ec.europa.eu/system/files/2023-12/sccs_o_273_final.pdf',
  sun: 'https://pubmed.ncbi.nlm.nih.gov/19962787/',
  tip: 'https://pubmed.ncbi.nlm.nih.gov/1806320/',
};

/** 얼굴 전체에 바르고 씻어 내지 않는 종류만 계산합니다. */
export type LayerCategory = Extract<Category, 'cream' | 'sun'>;
export const hasLayers = (c: Category): c is LayerCategory => c === 'cream' || c === 'sun';

/** 바르는 양. 맨 앞이 처음 보여 줄 값입니다. dose는 1cm2에 바르는 g */
export const USES: Record<LayerCategory, { label: string; who: string; dose: number }[]> = {
  cream: [
    { label: '많이', who: '많이 바르는 사람도', dose: CREAM_A_DAY / FACE },
    { label: '손끝 두 마디', who: '하루에 손끝 두 마디씩 바르면', dose: (TIP * 2) / FACE },
    { label: '손끝 한 마디', who: '하루에 손끝 한 마디씩 바르면', dose: TIP / FACE },
  ],
  sun: [
    { label: 'SPF를 재는 양', who: 'SPF를 재는 양으로', dose: SUN_DOSE },
    { label: '흔히 바르는 양', who: '흔히 바르는 만큼(4분의 1)', dose: SUN_DOSE / 4 },
  ],
};

/** jars는 통 수. 쓰던 것은 남은 만큼(0.5 등)으로 셉니다. */
export function layers(c: LayerCategory, jars: number, dose = USES[c][0].dose) {
  const g = jars * JAR;
  return {
    /** 얼굴에 고르게 펴 발랐을 때의 두께. 그림은 이 값을 그대로 씁니다 */
    mm: (g / FACE) * 10,
    /** 얼굴에만 바를 때 쓰는 날. 선크림은 하루 한 번으로 봅니다 */
    days: g / (dose * FACE),
    /** 선크림을 온몸에 바를 수 있는 횟수 */
    body: g / (dose * BODY),
  };
}

/** 어디까지를 얼굴로 보느냐에 따라 1mm쯤 달라져서, 글에는 정수만 씁니다. */
export const mmText = (mm: number) => (Math.round(mm) < 1 ? '1mm 미만' : `약 ${Math.round(mm)}mm`);
export const spanText = (days: number) => (days < 30 ? `약 ${Math.max(1, Math.round(days))}일` : days < 720 ? `약 ${Math.round(days / 30)}달` : `약 ${Math.round(days / 365)}년`);
export const timesText = (n: number) => (n < 1 ? '한 번도 다 못 발라요' : `약 ${Math.round(n)}번이면 끝나요`);
