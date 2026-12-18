const PHOTO_ROOT = `${import.meta.env.BASE_URL}photos/`
const SCROLL_START = 0.15
const SCROLL_END = 0.85

/** 依 landmarks.js 的資料建立每一站的文案欄，並控制目前顯示哪一站。 */
export function createStationColumns(container, stations) {
  const columns = stations.map(createColumn)
  container.append(...columns.map(({ element }) => element))
  let visibleIndex = null

  function show(stationIndex) {
    if (stationIndex === visibleIndex) return
    visibleIndex = stationIndex
    columns.forEach(({ element }, index) => {
      const isVisible = index === stationIndex
      element.classList.toggle('station--visible', isVisible)
      element.inert = !isVisible
    })
  }

  /** 內容比畫面高時，停留期間的捲動會先把內容推上去，再離開這一站。 */
  function scrollContent(stationIndex, holdProgress) {
    const { element, content } = columns[stationIndex]
    const overflow = Math.max(0, content.offsetHeight - element.clientHeight)
    const amount = Math.min(Math.max((holdProgress - SCROLL_START) / (SCROLL_END - SCROLL_START), 0), 1)
    content.style.transform = `translateY(${-overflow * amount}px)`
  }

  return { show, scrollContent }
}

function createColumn(station) {
  const content = createElement('div', 'station__content')
  content.append(createPhotos(station), createText(station))
  const element = createElement('article', 'station')
  element.id = `station-${station.id}`
  element.inert = true
  element.style.setProperty('--accent', station.accent)
  element.append(content)
  return { element, content }
}

function createPhotos({ name, photos }) {
  const [mainPhoto, detailPhoto] = photos
  const group = createElement('div', 'station__photos')
  const heading = createElement('h2', 'station__name')
  const lines = splitName(name)
  heading.style.setProperty('--longest-line', Math.max(...lines.map((line) => line.length)))
  heading.append(...lines.map((line) => createElement('span', 'station__name-line', line)))
  group.append(createPhoto(mainPhoto, 'photo photo--main'), createPhoto(detailPhoto, 'photo photo--detail'), heading)
  return group
}

/** 直排站名在斜線處分成兩行。 */
function splitName(name) {
  const slashIndex = name.indexOf('／')
  return slashIndex < 0 ? [name] : [name.slice(0, slashIndex), name.slice(slashIndex + 1)]
}

function createPhoto({ file, alt }, className) {
  const figure = createElement('figure', className)
  const image = createElement('img', 'photo__image')
  image.src = PHOTO_ROOT + file
  image.alt = alt
  image.decoding = 'async'
  figure.append(image)
  return figure
}

function createText(station) {
  const text = createElement('div', 'station__text')
  const english = createElement('p', 'station__english', station.englishName)
  english.lang = 'en'
  text.append(
    english,
    createElement('p', 'station__kind', station.kind),
    createElement('p', 'station__description', station.description),
    createFacts(station.facts),
    createCredits(station),
  )
  return text
}

function createFacts(facts) {
  const list = createElement('dl', 'station__facts')
  list.append(
    ...facts.map(([term, detail]) => {
      const row = createElement('div')
      row.append(createElement('dt', '', term), createElement('dd', '', detail))
      return row
    }),
  )
  return list
}

function createCredits({ source, photos }) {
  const credits = createElement('p', 'station__credits')
  const distinctPhotos = photos.filter((photo, index) => photos.findIndex(({ url }) => url === photo.url) === index)
  credits.append('資料：', createLink(source.label, source.url), createElement('br'), '照片：')
  distinctPhotos.forEach((photo, index) => {
    if (index > 0) credits.append('、')
    credits.append(createLink(photo.author, photo.url))
  })
  const [{ license }] = photos
  credits.append('，', createLink(license.label, license.url), '，經裁切')
  return credits
}

function createLink(label, url) {
  const link = createElement('a', '', label)
  link.href = url
  link.target = '_blank'
  link.rel = 'noreferrer'
  return link
}

function createElement(tagName, className = '', text = '') {
  const element = document.createElement(tagName)
  if (className) element.className = className
  if (text) element.textContent = text
  return element
}
