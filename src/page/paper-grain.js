const TILE_SIZE = 160
const GRAIN_ALPHA = 20

/** 產生卡片用的靜態顆粒圖樣，回傳可以直接放進 CSS 的 url()。 */
export function createPaperGrain() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = TILE_SIZE
  const context = canvas.getContext('2d')
  const tile = context.createImageData(TILE_SIZE, TILE_SIZE)
  for (let i = 0; i < tile.data.length; i += 4) {
    tile.data.set([70, 56, 42, Math.random() * GRAIN_ALPHA], i)
  }
  context.putImageData(tile, 0, 0)
  return `url(${canvas.toDataURL()})`
}
