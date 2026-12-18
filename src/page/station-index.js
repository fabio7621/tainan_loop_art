/** 畫面邊緣的參觀順序，點一下就前往那一站。 */
export function createStationIndex(nav, stations, onSelect) {
  const buttons = stations.map(({ shortName }, stationIndex) => {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = shortName
    button.addEventListener('click', () => onSelect(stationIndex))
    return button
  })
  nav.append(...buttons)

  function setCurrent(currentIndex) {
    buttons.forEach((button, stationIndex) => button.setAttribute('aria-current', stationIndex === currentIndex))
  }

  return { setCurrent }
}
