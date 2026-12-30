// Large screens with a mouse get the live 3D stage behind menus. Everyone else gets pictures.
export const liveStageFits = () =>
  matchMedia("(min-width: 64rem) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)").matches && !navigator.connection?.saveData
