// Reducir movimiento: lo pide el teléfono o el usuario en Apariencia
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.body.classList.contains('calm');
