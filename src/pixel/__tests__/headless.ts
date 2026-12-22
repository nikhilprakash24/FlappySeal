/** Lets the real art and the real game run in tests: a canvas that accepts every call and draws nothing. */
const nop = (): void => { /* no drawing */ };
const context = { fillStyle: '', globalAlpha: 1, imageSmoothingEnabled: false, font: '', fillRect: nop, drawImage: nop, setTransform: nop, save: nop, restore: nop, translate: nop, beginPath: nop, rect: nop, clip: nop, fillText: nop };
HTMLCanvasElement.prototype.getContext = (() => context) as never;
export const quiet = { onStart: nop, onScore: nop, onCoins: nop, onLives: nop, onGameOver: nop };
