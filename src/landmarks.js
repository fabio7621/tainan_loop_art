/**
 * 每個標的的文字、照片、鏡頭與感應範圍。想改內容，只需要動這個檔案。
 * STATIONS 的順序就是往下捲動時的參觀順序。
 *
 * angle：標的在島上的方位（度），模型座標 atan2(z, x)。
 * hitAreas：隱形感應區。box 以「徑向、切向、高度」的範圍描述，跟著建築的朝向轉。
 * view.yaw：鏡頭偏離建築正面的角度，正值往觀者右側繞。
 */

const CC_BY_SA = { label: 'CC BY-SA 4.0', url: 'https://creativecommons.org/licenses/by-sa/4.0/deed.zh-hant' }
const CITY_OPEN_DATA = { label: '網站資料開放宣告', url: 'https://www.tainan.gov.tw/cp.aspx?n=13612' }
const CITY_PRESS_RELEASE = 'https://www.tainan.gov.tw/News_Content.aspx?n=13370&s=8850291'

export const STATIONS = [
  {
    id: 'loop',
    nodePattern: /^Loop_/,
    name: '迴圈／打開的環',
    shortName: '木環',
    englishName: 'The Loop',
    kind: '藤本壯介，環狀木構',
    brief: '沒有固定入口的木造圓環，從哪一側都能走進去。',
    description:
      '木構件先在工廠預製，再運到圓環中央組裝。環沒有明確的入口，步道直接從木架底下穿過，路過的人可以穿行，也可以停下來待著。屋頂外高內低，站在裡面，視線會被帶往中央的雕像。',
    facts: [
      ['開放參觀', '2026.12.5 至 2027.3.1'],
      ['直徑', '外圈 35.6 m，內圈 22.6 m'],
      ['高度', '外圈 4.4 m，內圈 2.8 m'],
    ],
    source: { label: '2026 臺南藝術雙年展', url: 'https://tainanbiennial.org/w/03-EC-01/' },
    photos: [
      {
        file: 'loop-main.jpg',
        alt: '從步道正面看木環，格狀木架左右展開，中央露出《迎風》雕像的頂端',
        author: '臺南市政府',
        license: CITY_OPEN_DATA,
        url: CITY_PRESS_RELEASE,
      },
      {
        file: 'loop-detail.jpg',
        alt: '木環屋頂的梁木一層層錯開，梁頭凸出在外',
        author: '臺南市政府',
        license: CITY_OPEN_DATA,
        url: CITY_PRESS_RELEASE,
      },
    ],
    accent: '#a8722f',
    angle: 90,
    anchor: { radial: 14.5, height: 4.4 },
    view: { target: { radial: 0, height: 1 }, yaw: 180, elevation: 31, distance: 84 },
    hitAreas: [{ type: 'ring', innerRadius: 10.8, outerRadius: 18.4, height: 4.8 }],
  },
  {
    id: 'wind',
    nodePattern: /^(Central_Sculpture|Sculpture_)/,
    name: '迎風',
    shortName: '迎風',
    englishName: 'Against the Wind',
    kind: '莊靜雯，公共藝術',
    brief: '單腳立在柱頂的人，身後衣襬張成一面帆。',
    description:
      '取材自臺南市美術館典藏的《逆境之風》。人物鼓起風帆，昂首破風向前。這裡原本立著孫文銅像，2018 年底換上這件作品。公園紀念的湯德章律師，1947 年二二八事件期間就在此地遇害。',
    facts: [
      ['藝術家', '莊靜雯'],
      ['設置', '2018 年 12 月 7 日'],
      ['尺寸', '990 × 493 × 285 cm'],
    ],
    source: {
      label: '臺南市公共藝術',
      url: 'https://publicart.tainan.gov.tw/index.php?inter=publicart&paId=8729',
    },
    photos: [
      {
        file: 'wind-main.jpg',
        alt: '木環完工前的湯德章紀念公園，雕像立在花圃中央',
        author: 'Mrmarkertw',
        license: CC_BY_SA,
        url: 'https://commons.wikimedia.org/wiki/File:2021年的湯德章紀念公園_(cropped).jpg',
      },
      {
        file: 'wind-detail.jpg',
        alt: '夜裡打上燈光的雕像',
        author: 'Laxthree',
        license: CC_BY_SA,
        url: 'https://commons.wikimedia.org/wiki/File:Statue_of_Tang_Dezhang_Memorial_Park_in_the_Night.jpg',
      },
    ],
    accent: '#6f5d4c',
    angle: 90,
    anchor: { radial: 0, height: 10.1 },
    view: { target: { radial: 0, height: 5.4 }, yaw: 160, elevation: 17, distance: 42 },
    hitAreas: [{ type: 'cylinder', radius: 3.4, height: 11 }],
  },
  {
    id: 'museum',
    nodePattern: /^Museum_Taiwan_Literature/,
    name: '國立臺灣文學館',
    shortName: '文學館',
    englishName: 'National Museum of Taiwan Literature',
    kind: '原臺南州廳，國定古蹟',
    brief: '紅磚、石柱與銅綠屋頂，百年前的臺南州廳。',
    description:
      '屋頂是兩段折坡的馬薩式銅瓦，牆身以紅磚和石材砌成。1945 年的空襲燒毀屋頂，只剩外牆立著。修復後，1969 到 1997 年是臺南市政府，2003 年成為臺灣第一座國家級文學博物館。',
    facts: [
      ['設計', '森山松之助'],
      ['啟用', '1916 年'],
      ['文學館開館', '2003 年 10 月'],
    ],
    source: {
      label: '臺南旅遊網',
      url: 'https://www.twtainan.net/zh-tw/attractions/detail/1142/',
    },
    photos: [
      {
        file: 'museum-main.jpg',
        alt: '鳳凰木開花時的文學館正面',
        author: '大三可',
        license: CC_BY_SA,
        url: 'https://commons.wikimedia.org/wiki/File:台南市國立台灣文學館_(1).jpg',
      },
      {
        file: 'museum-detail.jpg',
        alt: '紅磚牆與圓柱形衛塔',
        author: 'Mrmarkertw',
        license: CC_BY_SA,
        url: 'https://commons.wikimedia.org/wiki/File:臺南州廳塔樓及部分立面.jpg',
      },
    ],
    accent: '#3f6d63',
    angle: -90,
    anchor: { radial: 51.5, height: 25.2 },
    view: { target: { radial: 46, height: 8.5 }, yaw: -14, elevation: 17, distance: 122 },
    hitAreas: [
      { type: 'box', radial: [40, 73], tangential: [-28.5, 28.5], height: 19 },
      { type: 'box', radial: [46, 57], tangential: [-5, 5], height: 25 },
    ],
  },
  {
    id: 'fire-station',
    nodePattern: /^Tainan_Fire_Station/,
    name: '臺南市消防史料館',
    shortName: '消防廳',
    englishName: 'Tainan Fire Museum',
    kind: '原臺南合同廳舍，市定古蹟',
    brief: '中央高塔曾是臺南市區最高的建築，用來瞭望火警。',
    description:
      '六層高塔在 1930 年先落成，初名「火見樓」，兩側廳舍八年後才完工。「合同」是聯合辦公的意思，消防組、派出所和警察會館曾共用這棟樓。消防隊至今仍在這裡值勤，一部分空間改為消防史料館。',
    facts: [
      ['高塔落成', '1930 年'],
      ['廳舍完工', '1938 年'],
      ['史料館開館', '2019 年 4 月'],
    ],
    source: {
      label: '臺南旅遊網',
      url: 'https://www.twtainan.net/zh-tw/attractions/detail/759/',
    },
    photos: [
      {
        file: 'fire-main.jpg',
        alt: '從圓環看合同廳舍，高塔立在中央',
        author: 'SHCat',
        license: CC_BY_SA,
        url: 'https://commons.wikimedia.org/wiki/File:台南合同廳舍_Jun_2019.jpg',
      },
      {
        file: 'fire-detail.jpg',
        alt: '從天井底部往上看，六角形的天空',
        author: 'Deepblue5042',
        license: CC_BY_SA,
        url: 'https://commons.wikimedia.org/wiki/File:古都裡的現代性.jpg',
      },
    ],
    accent: '#a83a2b',
    angle: -15,
    anchor: { radial: 45.5, tangential: 6.5, height: 24.4 },
    view: { target: { radial: 48, height: 9 }, yaw: 24, elevation: 17, distance: 88 },
    hitAreas: [
      { type: 'box', radial: [42, 62.8], tangential: [-16.5, 17], height: 14 },
      { type: 'box', radial: [42, 49], tangential: [3, 10], height: 24.4 },
    ],
  },
]

/** 街屋是示意量體，只在 hover 時說明，不列入參觀路線。 */
const STREET_HOUSES = [
  { angle: 27.5, radial: [48, 60], tangential: [-4, 4], height: 12 },
  { angle: 62.5, radial: [44.5, 56.5], tangential: [-11, 11], height: 9.5 },
  { angle: 110, radial: [44.5, 56.5], tangential: [-12.5, 12.5], height: 8.5 },
  { angle: 157.5, radial: [44.5, 56.5], tangential: [-11, 11], height: 9.5 },
  { angle: 202.5, radial: [44.5, 56.5], tangential: [-11, 11], height: 9.5 },
].map((house, index) => ({
  id: `street-house-${index + 1}`,
  nodePattern: new RegExp(`^Street_House_${index + 1}$`),
  name: '圓環街屋',
  kind: '低層店屋，示意量體',
  brief: '圍著圓環的兩到三層店屋，七條道路從中間穿出去。',
  accent: '#8f7558',
  angle: house.angle,
  anchor: { radial: 51, height: house.height },
  hitAreas: [{ type: 'box', radial: house.radial, tangential: house.tangential, height: house.height }],
}))

export const LANDMARKS = [...STATIONS, ...STREET_HOUSES]
