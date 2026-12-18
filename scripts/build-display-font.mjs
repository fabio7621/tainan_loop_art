/**
 * 從 Chiron Hei HK 取出大標用到的字，固定在最粗的 900 字重，輸出 src/styles/display-font.css。
 * 改了大標或站名的文字後重跑：npm run font
 *
 * 原字型依 unicode-range 切成一百多個檔案，所以逐檔擷取後直接以 data URI 內嵌。
 */
import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import subsetFont from 'subset-font'
import { LANDMARKS } from '../src/landmarks.js'

const TITLE_TEXT = '臺南藝術雙年展'
const PACKAGE_ROOT = new URL('../node_modules/@fontsource-variable/chiron-hei-hk/', import.meta.url)
const TARGET_PATH = fileURLToPath(new URL('../src/styles/display-font.css', import.meta.url))

const displayText = TITLE_TEXT + LANDMARKS.map((landmark) => landmark.name).join('')
const characters = [...new Set(displayText)]
const slices = parseFontSlices(await readFile(new URL('index.css', PACKAGE_ROOT), 'utf8'))
const rules = []

for (const slice of slices) {
  const covered = characters.filter((character) => slice.contains(character.codePointAt(0)))
  if (covered.length === 0) continue
  const source = await readFile(new URL(slice.file, PACKAGE_ROOT))
  const subset = await subsetFont(source, covered.join(''), { targetFormat: 'woff2', variationAxes: { wght: 900 } })
  rules.push(createFontFace(subset, covered))
}

await writeFile(TARGET_PATH, `/* 由 scripts/build-display-font.mjs 產生，請勿手動修改。字型：Chiron Hei HK，SIL OFL 1.1 */\n${rules.join('\n')}\n`)
console.log(`${characters.length} characters, ${rules.length} font faces`)

function parseFontSlices(css) {
  return css.split('@font-face').slice(1).map((block) => {
    const ranges = block.match(/unicode-range:\s*([^;]+);/)[1].split(',').map(parseRange)
    return {
      file: block.match(/url\(\.\/([^)]+)\)/)[1],
      contains: (codePoint) => ranges.some(([start, end]) => codePoint >= start && codePoint <= end),
    }
  })
}

function parseRange(range) {
  const [start, end = start] = range.trim().replace('U+', '').split('-')
  return [Number.parseInt(start, 16), Number.parseInt(end, 16)]
}

function createFontFace(font, covered) {
  const unicodeRange = covered.map((character) => `U+${character.codePointAt(0).toString(16)}`).join(', ')
  return `@font-face {
  font-family: 'Loop Display';
  font-weight: 900;
  font-display: block;
  src: url(data:font/woff2;base64,${font.toString('base64')}) format('woff2');
  unicode-range: ${unicodeRange};
}`
}
