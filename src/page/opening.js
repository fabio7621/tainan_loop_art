import { gsap } from 'gsap'
import { drawBeamRing } from './beam-ring.js'

const DRIFT_SHARE = 0.16

/** 開場大標。往下捲時左右兩塊字往外讓開，鏡頭從中間推進去。 */
export function createOpening(hero, credit) {
  const title = hero.querySelector('[data-hero-title]')
  const leftBlock = hero.querySelector('[data-hero-left]')
  const rightBlock = hero.querySelector('[data-hero-right]')
  const period = hero.querySelector('[data-hero-period]')
  const details = hero.querySelectorAll('[data-hero-detail]')
  const characters = hero.querySelectorAll('[data-hero-character]')
  drawBeamRing(period)

  function leave(amount) {
    const drift = amount * window.innerWidth * DRIFT_SHARE
    leftBlock.style.transform = `translateX(${-drift}px)`
    rightBlock.style.transform = `translateX(${drift}px)`
    hero.style.opacity = 1 - amount
    hero.style.visibility = amount >= 1 ? 'hidden' : 'visible'
    hero.inert = amount > 0.6
  }

  /** hover 建築時讓大標退到後面。 */
  function dimTitle(isDimmed) {
    title.classList.toggle('hero__title--dimmed', isDimmed)
  }

  /** 白霧散開、字一個個浮出來。載入圈飛過去變成大標的句號，帳號縮小飛到左上角變成標籤。 */
  function play(loader, haze) {
    const timeline = gsap.timeline()
    const ringFlight = measureFlight(loader.ring, period)
    const creditFlight = measureFlight(loader.credit, credit)
    return timeline
      .set(hero, { autoAlpha: 1 })
      .set([period, credit], { autoAlpha: 0 })
      .to(loader.message, { autoAlpha: 0, duration: 0.3 }, 0)
      .to(loader.element, { backgroundColor: 'rgba(255, 253, 248, 0)', duration: 0.5 }, 0.1)
      .to(haze, { whiteout: 0, duration: 2.6, ease: 'power2.out' }, 0.2)
      .to(loader.ring, { ...ringFlight, rotation: 180, duration: 1.5, ease: 'power3.inOut' }, 0.3)
      .to(loader.credit, { ...creditFlight, color: getComputedStyle(credit).color, duration: 1.5, ease: 'power3.inOut' }, 0.3)
      .to(loader.ring.children, { stroke: '#ffffff', duration: 0.7 }, 1)
      .fromTo(characters, { autoAlpha: 0, yPercent: 26 }, { autoAlpha: 1, yPercent: 0, duration: 1, ease: 'power3.out', stagger: 0.09 }, 0.8)
      .set([period, credit], { autoAlpha: 1 }, 1.8)
      .set(loader.element, { autoAlpha: 0 }, 1.8)
      .fromTo(details, { autoAlpha: 0, y: 16 }, { autoAlpha: 1, y: 0, duration: 0.9, ease: 'power2.out', stagger: 0.15 }, 1.7)
  }

  function showImmediately(loader, haze) {
    haze.whiteout = 0
    gsap.set(loader.element, { autoAlpha: 0 })
    gsap.set([hero, period, ...characters, ...details], { autoAlpha: 1 })
  }

  return { leave, dimTitle, play, showImmediately }
}

function measureFlight(source, destination) {
  const from = source.getBoundingClientRect()
  const to = destination.getBoundingClientRect()
  return {
    x: to.left + to.width / 2 - (from.left + from.width / 2),
    y: to.top + to.height / 2 - (from.top + from.height / 2),
    scale: to.width / from.width,
  }
}
