/**
 * /mirror 화면에 나오는 단계 내용. 문구를 고칠 때는 이 파일만 고치면 됩니다.
 * - say: 화면 아래 설명. 두 문장을 넘기지 않습니다. 효과를 약속하거나 피부를 평가하는 말은 쓰지 않습니다.
 * - zones, check, moves: 얼굴 위에 칠할 곳, 빗금 칠 곳, 화살표. 쓸 수 있는 이름은 ./face.ts에 있습니다.
 */
import type { MoveName, ZoneName } from './face';

export type Shade = { name: string; color: string };
export type Step = {
  id: string;
  name: string;
  say: string;
  /** 색칠한 곳의 이름. 색을 못 봐도 알 수 있게 글로도 적습니다 */
  where: string;
  /** 빗금 친 곳의 이름 */
  checkWhere?: string;
  zones: ZoneName[];
  check?: ZoneName[];
  moves: MoveName[];
  shades?: Shade[];
  /** 얼굴 그림으로 볼 때 크게 당겨 보여 줄 곳 */
  zoom?: 'eyes' | 'lips';
  link: { href: string; text: string };
};
export type RoutineId = 'care' | 'makeup';
export type Routine = { id: RoutineId; name: string; steps: Step[] };

export const SHADE_NOTE = '색을 얹어 보는 예시예요. 실제 제품의 색이 아니에요.';

export const ROUTINES: Routine[] = [
  {
    id: 'care',
    name: '기초 케어',
    steps: [
      {
        id: 'cleansing',
        name: '클렌징',
        say: '볼, 이마, 코, 턱을 작은 원을 그리며 문질러요. 힘을 주지 말고 손끝으로 가볍게 움직여요.',
        where: '볼, 이마, 코, 턱',
        zones: ['cheeks', 'forehead', 'nose', 'chin'],
        moves: ['circles'],
        link: { href: '/c/cleansing', text: '클렌징 사기 전에 확인하기' },
      },
      {
        id: 'toner',
        name: '토너',
        say: '얼굴 안쪽에서 바깥쪽으로 가볍게 펴 발라요. 볼, 이마, 턱 순서로 화살표를 따라가요.',
        where: '볼, 이마, 턱',
        zones: ['cheeks', 'forehead', 'chin'],
        moves: ['cheekOut', 'foreheadOut', 'chinOut'],
        link: { href: '/c/toner', text: '토너 사기 전에 확인하기' },
      },
      {
        id: 'serum',
        name: '세럼',
        say: '볼, 이마, 턱의 점 찍은 자리에 조금씩 나눠 올려요. 그다음 손바닥으로 가볍게 눌러 발라요.',
        where: '볼, 이마, 턱',
        zones: ['cheeks', 'forehead', 'chin'],
        moves: ['press'],
        link: { href: '/c/serum', text: '세럼 사기 전에 확인하기' },
      },
      {
        id: 'cream',
        name: '크림',
        say: '볼부터 시작해 얼굴 바깥쪽으로 펴 발라요. 화살표를 따라 천천히 움직여요.',
        where: '볼',
        zones: ['cheeks'],
        moves: ['cheekOut', 'cheekHighOut', 'cheekLowOut'],
        link: { href: '/c/cream', text: '크림 사기 전에 확인하기' },
      },
      {
        id: 'sun',
        name: '선크림',
        say: '얼굴 전체에 고르게 바르고, 빗금 친 콧방울, 헤어라인, 턱선도 빠뜨리지 마세요. 아침 루틴은 이 단계로 마무리해요.',
        where: '얼굴 전체',
        checkWhere: '콧방울, 헤어라인, 턱선',
        zones: ['face'],
        check: ['noseWings', 'hairline', 'jawline'],
        moves: ['cheekOut', 'foreheadOut', 'chinOut'],
        link: { href: '/c/sun', text: '선크림 사기 전에 확인하기' },
      },
    ],
  },
  {
    id: 'makeup',
    name: '화장법',
    steps: [
      {
        id: 'base',
        name: '베이스',
        say: '얼굴 중앙에서 바깥쪽으로 얇게 펴요. 가장자리로 갈수록 양을 줄여요.',
        where: '얼굴 전체',
        zones: ['face'],
        moves: ['cheekOut', 'cheekLowOut', 'foreheadOut', 'chinOut'],
        link: { href: '/c/base', text: '베이스 사기 전에 확인하기' },
      },
      {
        id: 'eye',
        name: '아이',
        say: '색칠한 눈두덩에 아이섀도를 얇게 펴 발라요. 마스카라는 속눈썹 뿌리에서 끝 방향으로 쓸어 올려요.',
        where: '눈두덩',
        zones: ['lids'],
        moves: ['lidOut', 'lashes'],
        zoom: 'eyes',
        shades: [
          { name: '베이지', color: '#b98a68' },
          { name: '분홍', color: '#d0708a' },
          { name: '갈색', color: '#7a4a35' },
          { name: '보라', color: '#80578f' },
        ],
        link: { href: '/c/eye', text: '아이 제품 사기 전에 확인하기' },
      },
      {
        id: 'lip',
        name: '립',
        say: '입술 안쪽에서 바깥쪽으로 발라요. 안쪽부터 채우고 입술 선 쪽으로 조금씩 펴요.',
        where: '입술',
        zones: ['lips'],
        moves: ['lipOut'],
        zoom: 'lips',
        shades: [
          { name: '분홍', color: '#d4587a' },
          { name: '주황', color: '#e0623f' },
          { name: '빨강', color: '#b8202f' },
          { name: '자두', color: '#7c2448' },
        ],
        link: { href: '/c/lip', text: '립 제품 사기 전에 확인하기' },
      },
    ],
  },
];
