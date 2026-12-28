/**
 * /mirror 화면에 나오는 단계 내용. 문구를 고칠 때는 이 파일만 고치면 됩니다.
 * - say: 화면 아래 설명. 두 문장을 넘기지 않습니다. 효과를 약속하거나 피부를 평가하는 말은 쓰지 않습니다.
 * - areas: 번호를 붙여 경계를 나눠 보여 줄 구역(3개까지). 이것을 쓰면 where와 zones는 비워 둡니다.
 * - zones, check, moves: 얼굴 위에 칠할 곳, 빗금 칠 곳, 화살표. 쓸 수 있는 이름은 ./face.ts에 있습니다.
 */
import type { MoveName, ZoneName } from './face';
import type { Zoom } from './view';

/** how는 화면 아래 번호 옆에 나오는 짧은 설명입니다 */
export type Area = { name: string; how: string; zones: ZoneName[] };
export type Step = {
  id: string;
  name: string;
  say: string;
  /** 색칠한 곳의 이름. 색을 못 봐도 알 수 있게 글로도 적습니다 */
  where?: string;
  /** 빗금 친 곳의 이름 */
  checkWhere?: string;
  zones?: ZoneName[];
  areas?: Area[];
  check?: ZoneName[];
  moves: MoveName[];
  /** 크게 당겨 보여 줄 곳 */
  zoom?: Zoom;
  /** 맞는 종류 페이지가 없으면 비워 둡니다 */
  link?: Link;
  more?: Link;
};
type Link = { href: string; text: string };
export type RoutineId = 'care' | 'makeup';
export type Routine = { id: RoutineId; name: string; /** 시작하기 전에 알릴 말 */ note?: string; steps: Step[] };

export const AREA_NOTE = '색은 구역을 나누는 표시예요. 제품 색이 아니에요.';

const EYE: Link = { href: '/c/eye', text: '아이 제품 사기 전에 확인하기' };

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
    note: '순서는 한 가지 예시예요. 하고 싶은 단계만 골라 봐도 돼요.',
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
        id: 'brow',
        name: '눈썹',
        say: '내 눈썹 모양을 따라 빈 곳만 채워요. 점선은 시작과 끝 자리를 가늠하는 기준선이에요.',
        areas: [
          { name: '앞머리', how: '콧방울에서 위로 올린 점선 근처에서 시작해 연하게 채워요.', zones: ['browFront', 'browStart'] },
          { name: '산', how: '내 눈썹에서 가장 높은 곳까지 결을 따라 채워요.', zones: ['browArch'] },
          { name: '꼬리', how: '콧방울과 눈꼬리를 이은 점선 근처에서 가늘게 끝내요.', zones: ['browTail', 'browEnd'] },
        ],
        moves: ['browOut'],
        zoom: 'brow',
      },
      {
        id: 'shadow-base',
        name: '섀도 베이스',
        say: '연한 색을 눈두덩 전체에 얇게 깔아요. 안쪽에서 눈꼬리 쪽으로 쓸어 줘요.',
        areas: [{ name: '눈두덩 전체', how: '속눈썹 바로 위부터 눈썹뼈 아래까지예요.', zones: ['lids'] }],
        moves: ['lidOut'],
        zoom: 'eye',
        link: EYE,
      },
      {
        id: 'shadow-point',
        name: '섀도 포인트',
        say: '진한 색은 베이스보다 좁게 발라요. 경계는 손끝이나 브러시로 살살 풀어 줘요.',
        areas: [
          { name: '쌍꺼풀 부근', how: '속눈썹 위로 좁게 발라요. 쌍꺼풀이 없으면 눈을 떴을 때 살짝 보이는 만큼만 발라요.', zones: ['crease'] },
          { name: '눈꼬리 쪽 3분의 1', how: '가장 진하게 바르는 곳이에요.', zones: ['outerThird'] },
        ],
        moves: ['creaseOut'],
        zoom: 'eye',
        link: EYE,
      },
      {
        id: 'triangle',
        name: '삼각존',
        say: '눈꼬리 아래 작은 삼각형을 채워요. 눈꼬리 쪽에서 시작해 안쪽으로 갈수록 연하게 풀어요.',
        areas: [{ name: '삼각존', how: '눈꼬리와 아래 속눈썹 바깥쪽 사이예요. 점막 안쪽에는 바르지 않아요.', zones: ['triangle'] }],
        moves: ['triangleIn'],
        zoom: 'eye',
        link: EYE,
      },
      {
        id: 'highlight',
        name: '눈 하이라이트',
        say: '밝은 색을 두 곳에 조금씩 올려요. 눈에 들어가지 않게 점막 바깥쪽에만 발라요.',
        areas: [
          { name: '눈 앞머리', how: '눈 안쪽 모서리를 감싸듯 콕 찍어요.', zones: ['innerCorner'] },
          { name: '애교살', how: '아래 속눈썹 바로 밑을 가늘게 발라요.', zones: ['underEye'] },
        ],
        moves: ['underOut'],
        zoom: 'eye',
        link: EYE,
      },
      {
        id: 'liner',
        name: '아이라인',
        say: '점막 안쪽이 아니라 속눈썹 바깥쪽에 그려요. 한 번에 긋지 말고 짧게 나눠 이어요.',
        areas: [
          { name: '속눈썹 라인', how: '속눈썹 사이를 메우듯 바짝 붙여 그려요.', zones: ['lashLine'] },
          { name: '꼬리', how: '아래 눈꺼풀 선이 이어지는 방향으로 짧게 빼요.', zones: ['wing'] },
        ],
        moves: ['wingOut'],
        zoom: 'eye',
        link: EYE,
      },
      {
        id: 'mascara',
        name: '마스카라',
        say: '속눈썹 뿌리에서 끝 방향으로 쓸어 올려요. 뿌리에서 잠깐 멈췄다가 화살표 방향으로 빼요.',
        areas: [{ name: '위 속눈썹 뿌리', how: '이 선에서 시작해요.', zones: ['lashLine'] }],
        moves: ['lashes'],
        zoom: 'eye',
        link: EYE,
      },
      {
        id: 'lip',
        name: '립 라인',
        say: '내 입술 선을 따라 윤곽을 먼저 그리고 안쪽을 채워요. 가운데에서 입꼬리 쪽으로 그려요.',
        areas: [
          { name: '윗입술 선', how: '가운데 산에서 양쪽 입꼬리로 그려요.', zones: ['upperLip'] },
          { name: '아랫입술 선', how: '아래 가운데에서 양쪽 입꼬리로 그려요.', zones: ['lowerLip'] },
          { name: '안쪽', how: '선 안쪽을 채워요.', zones: ['lips'] },
        ],
        moves: ['lipLine'],
        zoom: 'lips',
        link: { href: '/c/lip', text: '립 제품 사기 전에 확인하기' },
        more: { href: '/recommendBySkin', text: '어울리는 색 찾기' },
      },
    ],
  },
];
