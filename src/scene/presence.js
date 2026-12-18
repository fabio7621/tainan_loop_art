/**
 * presence 是一個 0 到 1 的共用 uniform：1 完整顯示，越小越融進米白背景。
 * 物件維持不透明繪製，只把 alpha 寫進畫面，最後由 film 階段與紙色混合，
 * 所以不會有半透明排序的破圖。
 */
export function createPresence(value = 1) {
  return { value }
}

export function createFadingMaterial(material, presence) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uPresence = presence
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uPresence;')
      .replace(
        '#include <dithering_fragment>',
        '#include <dithering_fragment>\ngl_FragColor = vec4(gl_FragColor.rgb * uPresence, uPresence);',
      )
  }
  material.customProgramCacheKey = () => 'fading'
  return material
}
