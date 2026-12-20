import { degToRads, interpolationFuncs } from './utils.js';

const TURN_GLOW_COLOR = '#7adac1';
const TURN_GLOW_PULSE_MS = 2400;
const TURN_GLOW_TRAVEL_SPEED = 1.25;
const FULL_TURN = Math.PI * 2;

var CARD_COLORS = ['red', 'blue', 'green', 'yellow'];
var SPECIAL_CARD_NAMES = ['back1', 'back2', 'wild', 'wild4'];
var CARD_SYMBOLS = [
  '0',
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '+2',
  'X',
  '<->',
];

var SPRITE_MAP;
let BG_IMG;

export async function loadGameArt() {
  const cards = new URL('./assets/echo-cards.png', import.meta.url);
  const board = new URL('./assets/echo-bg.png', import.meta.url);
  await Promise.all([loadSpriteBoard(cards.href, 5, 13), loadBoardBg(board.href)]);
}

export const loadBoardBg = async (bgImgPath) => {
  BG_IMG = new Image();
  BG_IMG.src = bgImgPath;
  await BG_IMG.decode();
  return BG_IMG;
};

export function loadSpriteBoard(spriteBoardImgPath, numRows, numCols) {
  return new Promise((resolve, reject) => {
    try {
      const spriteBoard = new Image();
      spriteBoard.src = spriteBoardImgPath;
      spriteBoard
        .decode()
        .then(() => {
          // Wait for the image to be fully loaded
          let spriteMap = {};
          let spriteWidth = spriteBoard.width / numCols;
          let spriteHeight = spriteBoard.height / numRows;

          // Adds the first row of special sprites to the map
          for (let k = 0; k < 4; k++) {
            let name = `${SPECIAL_CARD_NAMES[k]}`;
            let x = k * spriteWidth;
            let y = 0;
            spriteMap[name] = {
              spriteBoard,
              x,
              y,
              spriteWidth,
              spriteHeight,
            };
          }

          // Adds the rest of the sprites to the map
          for (let i = 1; i < numRows; i++) {
            for (let j = 0; j < numCols; j++) {
              let name = `${CARD_COLORS[i - 1]}${CARD_SYMBOLS[j]}`;
              let x = j * spriteWidth;
              let y = i * spriteHeight;
              spriteMap[name] = {
                spriteBoard,
                x,
                y,
                spriteWidth,
                spriteHeight,
              };
            }
          }

          SPRITE_MAP = spriteMap;
          console.log(SPRITE_MAP); // for debugging
          resolve();
        })
        .catch((error) => {
          reject(error);
        });
    } catch (error) {
      reject(error);
    }
  });
}

export const getCanvasCtx = () => {
  const canvas = document.getElementById('display');
  const ctx = canvas.getContext('2d');
  return ctx;
};

export async function drawBg() {
  const ctx = getCanvasCtx();
  ctx.drawImage(BG_IMG, 0, 0);
}

function createEdgeGlow(width, height) {
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d');
  const depth = Math.min(width, height) * 0.22;
  const edges = [
    [0, height, 0, width],
    [width, height, -Math.PI / 2, height],
    [width, 0, Math.PI, width],
    [0, 0, Math.PI / 2, height],
  ];

  for (const [x, y, angle, length] of edges) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    const glow = ctx.createLinearGradient(0, 0, 0, -depth);
    glow.addColorStop(0, `${TURN_GLOW_COLOR}47`);
    glow.addColorStop(0.45, `${TURN_GLOW_COLOR}1a`);
    glow.addColorStop(1, `${TURN_GLOW_COLOR}00`);
    ctx.fillStyle = glow;
    // Meet the neighboring edge on a diagonal to keep the corners from doubling up.
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(length, 0);
    ctx.lineTo(length - depth, -depth);
    ctx.lineTo(depth, -depth);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  return canvas;
}

export class TurnGlow {
  moveTo(player, now = performance.now()) {
    if (!player) {
      this.transition = null;
      return;
    }

    const heading = degToRads(player.pos.theta) + Math.PI / 2;
    if (this.transition?.heading === heading) return;

    const previous = this.transition
      ? this.frameAt(now)
      : { angle: heading, opacity: 1 };
    // Seat order moves counterclockwise, including when an empty seat is skipped.
    const target =
      heading - FULL_TURN * Math.ceil((heading - previous.angle) / FULL_TURN);
    const distance = previous.angle - target;
    this.transition = {
      heading,
      from: previous.angle,
      to: target,
      fromOpacity: previous.opacity,
      start: now,
      duration: distance
        ? Math.min(570, 320 + (150 * distance) / (Math.PI / 2)) /
          TURN_GLOW_TRAVEL_SPEED
        : 0,
    };
  }

  frameAt(now) {
    const { from, to, fromOpacity, start, duration } = this.transition;
    const elapsed = now - start;
    if (elapsed < duration) {
      const progress = interpolationFuncs.easeInOutSin(elapsed / duration);
      return {
        angle: from + (to - from) * progress,
        opacity: fromOpacity + (1 - fromOpacity) * progress,
      };
    }

    const pulse = ((elapsed - duration) / TURN_GLOW_PULSE_MS) * FULL_TURN;
    return { angle: to, opacity: 1 - 0.08 * (1 - Math.cos(pulse)) };
  }

  draw(ctx) {
    if (!this.transition) return;

    const { width, height } = ctx.canvas;
    if (this.edgeGlow?.width !== width || this.edgeGlow.height !== height) {
      this.edgeGlow = createEdgeGlow(width, height);
      this.layer = new OffscreenCanvas(width, height).getContext('2d');
    }

    const { angle, opacity } = this.frameAt(performance.now());
    const mask = this.layer.createConicGradient(
      angle - Math.PI,
      width / 2,
      height / 2
    );
    mask.addColorStop(0.375, '#0000');
    mask.addColorStop(0.416, '#000');
    mask.addColorStop(0.584, '#000');
    mask.addColorStop(0.625, '#0000');
    this.layer.globalCompositeOperation = 'copy';
    this.layer.fillStyle = mask;
    this.layer.fillRect(0, 0, width, height);
    this.layer.globalCompositeOperation = 'source-in';
    this.layer.drawImage(this.edgeGlow, 0, 0);

    ctx.save();
    ctx.globalAlpha *= opacity;
    ctx.drawImage(this.layer.canvas, 0, 0);
    ctx.restore();
  }
}

export function cardContainsPoint(card, x, y, lift = 0) {
  const { spriteWidth, spriteHeight } = SPRITE_MAP.back2;
  const dx = x - card.pos.x;
  const dy = y - (card.pos.y - lift);
  const angle = degToRads(card.pos.theta);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const localX = dx * cos + dy * sin;
  const localY = dy * cos - dx * sin;
  return (
    Math.abs(localX) <= spriteWidth / 2 && Math.abs(localY) <= spriteHeight / 2
  );
}

export function drawCard(Card, faceUp = Card.faceUp, lift = 0) {
  const ctx = getCanvasCtx();
  let key;
  if (faceUp) {
    if (SPECIAL_CARD_NAMES.includes(Card.type)) {
      key = `${Card.type}`;
    } else {
      key = `${Card.color}${Card.symbol}`;
    }
  } else {
    //key = 'back1';
    key = 'back2'; // if a alternate back design is desired
  }
  let sprite = SPRITE_MAP[key];
  ctx.save();
  ctx.translate(Card.pos.x, Card.pos.y - lift);
  ctx.rotate(degToRads(Card.pos.theta));
  ctx.drawImage(
    sprite.spriteBoard,
    sprite.x,
    sprite.y,
    sprite.spriteWidth,
    sprite.spriteHeight,
    -sprite.spriteWidth / 2,
    -sprite.spriteHeight / 2,
    sprite.spriteWidth,
    sprite.spriteHeight
  );
  ctx.restore();
}

export function clearCanvas(width = 500, height = 500) {
  const ctx = getCanvasCtx();
  ctx.clearRect(0, 0, width, height);
}

export class Transform {
  constructor() {
    this.start = null;
    this.current = null;
    this.dest = null;
    this.startTime = null;
    this.duration = null;
    this.interpolMethod = null;
  }
  setMove(start, dest, dur, interpol) {
    this.startTime = performance.now();
    this.startPos = start;
    this.current = start;
    this.dest = { x: dest.x, y: dest.y, theta: dest.theta };
    this.duration = dur;
    this.interpolMethod = interpol;
  }
  updateCurrent() {
    const elapsedTime = performance.now() - this.startTime;
    let progress = elapsedTime / this.duration;
    if (progress >= 1) {
      this.current = this.dest;
      this.resetMove();
    } else {
      progress = this.interpolMethod(progress);
      let [x, y, theta] = [
        this.startPos.x + (this.dest.x - this.startPos.x) * progress,
        this.startPos.y + (this.dest.y - this.startPos.y) * progress,
        this.startPos.theta +
          (this.dest.theta - this.startPos.theta) * progress,
      ];
      this.current = { x, y, theta };
    }
  }
  resetMove() {
    this.start = null;
    this.dest = null;
    this.startTime = null;
    this.duration = null;
    this.interpolMethod = null;
  }
}
