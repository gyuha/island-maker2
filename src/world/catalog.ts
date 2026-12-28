import type { PathKind, WallKind } from './types';
type Card = 'leaf' | 'needle' | 'blossom';
/** 계절별 [잎 그림, 색]. null이면 잎이 진 상태 */
export interface Species { name: string; r: number; season?: ([Card, string] | null)[] }
const four = (a: [Card, string] | null, b: [Card, string] | null, c: [Card, string] | null, d: [Card, string] | null) => [a, b, c, d];
export const PLANTS: Record<string, Species> = {
  cherry: { name: '벚나무', r: 1.6, season: four(['blossom', '#ffb4c6'], ['leaf', '#7dab4e'], ['leaf', '#d8703c'], null) },
  ginkgo: { name: '은행나무', r: 1.1, season: four(['leaf', '#b9d064'], ['leaf', '#86ad48'], ['leaf', '#f7c325'], null) },
  pine: { name: '소나무', r: 1.4, season: four(['needle', '#8fbf6e'], ['needle', '#7fb163'], ['needle', '#86ad66'], ['needle', '#7a9f68']) },
  zelkova: { name: '느티나무', r: 2, season: four(['leaf', '#a6c95c'], ['leaf', '#6f9f43'], ['leaf', '#d9752f'], null) },
  persimmon: { name: '감나무', r: 1.3, season: four(['leaf', '#a9c65a'], ['leaf', '#6c9840'], ['leaf', '#c98a3a'], null) },
  meta: { name: '메타세쿼이아', r: 1.1, season: four(['leaf', '#9cc05a'], ['leaf', '#639447'], ['leaf', '#bd6a3a'], null) },
  gaenari: { name: '개나리', r: .7, season: four(['blossom', '#ffd42a'], ['leaf', '#7dab4e'], ['leaf', '#b7a146'], null) },
  azalea: { name: '철쭉', r: .6, season: four(['blossom', '#f56aa8'], ['leaf', '#5f9345'], ['leaf', '#a5623c'], ['leaf', '#6f6a48']) },
  cosmos: { name: '코스모스', r: .4 }, reed: { name: '갈대', r: .3 }, rock: { name: '바위', r: .8 }, rockb: { name: '둥근 바위', r: .7 },
};
/** 소품: 이름, 반지름, 물 위에 놓는지 */
export const PROPS: Record<string, { name: string; r: number; sea?: 'float' | 'any'; tints?: string[] }> = {
  pole: { name: '전봇대', r: .4 }, lamp: { name: '가로등', r: .4 }, phone: { name: '공중전화', r: .7 }, mail: { name: '우체통', r: .5 }, vending: { name: '자판기', r: .7 }, busstop: { name: '버스정류장', r: 1.7 },
  parasol: { name: '파라솔', r: 1.5, tints: ['#2f6fc0', '#d8402c', '#2f9a63', '#f0b428'] }, pocha: { name: '포장마차', r: 1.6 }, pyeong: { name: '평상', r: 1.3 }, arcade: { name: '오락기', r: .6 }, jangdok: { name: '장독대', r: 1.2 }, laundry: { name: '빨랫줄', r: 1.4 },
  garden: { name: '텃밭', r: 1.5 }, cart: { name: '리어카', r: 1.2 }, bins: { name: '분리수거함', r: 1 }, bench: { name: '벤치', r: .9 }, car: { name: '경차', r: 1.6, tints: ['#ece9e0', '#a9c3d2', '#cf4a3a', '#e2c04c', '#66757e', '#7fb08a'] }, truck: { name: '1톤 트럭', r: 2 }, scooter: { name: '배달 오토바이', r: .8 },
  slide: { name: '미끄럼틀', r: 1.6 }, swing: { name: '그네', r: 1.5 }, jeongja: { name: '정자', r: 2.2 }, lighthouse: { name: '등대', r: 1.6, sea: 'any' }, tetrapod: { name: '테트라포드', r: .9, sea: 'any' }, boat: { name: '고깃배', r: 2.2, sea: 'float' },
};
/** 탈 수 있는 소품: 최고 속도(m/s), 가속도, 축거, 반폭·반길이, 도는 쪽으로 기우는 정도(+는 바깥쪽), 겉으로 보이는 좌석의 [높이, 앞뒤] */
export const RIDES: Record<string, { max: number; acc: number; base: number; w: number; l: number; lean: number; seat?: [number, number] }> = {
  car: { max: 7.5, acc: 4.5, base: 2.3, w: .74, l: 1.76, lean: .02 }, truck: { max: 6, acc: 3, base: 3, w: .86, l: 2.34, lean: .02 }, scooter: { max: 8, acc: 5, base: 2, w: .32, l: .95, lean: -.13, seat: [.94, -.12] },
};
export const CRITTERS: Record<string, { name: string; colors: string[]; speed: number; s: number }> = {
  dog: { name: '동네 개', colors: ['#f6f0e4', '#d9a256', '#5b4a3e'], speed: 1.1, s: 1 }, cat: { name: '길고양이', colors: ['#e0953f', '#8f8a84', '#f4efe6', '#3a3634'], speed: .9, s: 1 },
  hen: { name: '닭', colors: ['#fbf6ea', '#b5622e'], speed: .6, s: 1 }, gull: { name: '갈매기', colors: ['#ffffff'], speed: .5, s: 1 },
};
export const PATHS: Record<PathKind, string> = { cement: '시멘트 골목', asphalt: '아스팔트', paver: '보도블록', dirt: '흙길' };
export const WALLS: Record<WallKind, string> = { wbrick: '벽돌담', wblock: '블록담', wfence: '철제 울타리', wstone: '돌담' };
