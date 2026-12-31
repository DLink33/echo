import { degToRads, interpolationFuncs } from './utils.js';
import { COLOR_MARKS, colorblindMode } from './components/colorblind-mode.js';

const TURN_GLOW_COLOR = '#66d4c4';
const GLOW_PULSE_MS = 2400;
const TURN_GLOW_DEPTH_RATIO = 0.09;
const TURN_GLOW_MIN_OPACITY = 0.92;
const TURN_GLOW_TRAVEL_SPEED = 1.55;
const FULL_TURN = Math.PI * 2;

export const DISPLAY_FONT = '"Chakra Petch", system-ui, sans-serif';

export const WILD_COLOR_SWATCHES = {
  red: '#ff787c',
  blue: '#8b9aff',
  yellow: '#ffe16a',
  green: '#67d8b7',
};

var CARD_COLORS = ['red', 'blue', 'green', 'yellow'];
var SPECIAL_CARD_NAMES = [
  'back1',
  'back2',
  'wild',
  'wild4',
  'sequence',
  'battle',
  'refresh',
  'draw7',
  'shield',
  'trap',
  'echoBomb',
];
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
  'Bomb',
  'Sequence',
  'Shield',
  'Power Surge',
  'Mimic',
  'Echo',
];

var SPRITE_MAP;
let mimicTiles;
let BG_IMG;

export async function loadGameArt() {
  const cards = new URL('./assets/echo-cards.png', import.meta.url);
  const board = new URL('./assets/echo-bg.png', import.meta.url);
  await Promise.all([
    loadSpriteBoard(cards.href, CARD_COLORS.length + 1, CARD_SYMBOLS.length),
    loadBoardBg(board.href),
    document.fonts?.load?.(`700 60px ${DISPLAY_FONT}`).catch(() => {}),
  ]);
}

export const loadBoardBg = async bgImgPath => {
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
          for (let k = 0; k < SPECIAL_CARD_NAMES.length; k++) {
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
          mimicTiles = makeMimicTiles(spriteWidth, spriteHeight);
          console.log(SPRITE_MAP); // for debugging
          resolve();
        })
        .catch(error => {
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

function drawEdgeGlow(ctx, edge, depth, start, end, adjoiningLength = 0) {
  const [x, y, angle, length] = edge;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  if (adjoiningLength > 0) {
    // Split the overlap at the shared corner so the two strips do not brighten it.
    const overlap = Math.min(adjoiningLength, depth);
    const corner = start === 0 ? 0 : length;
    const innerX = corner === 0 ? overlap : length - overlap;
    ctx.beginPath();
    ctx.rect(start, -depth, end - start, depth);
    ctx.moveTo(corner, 0);
    ctx.lineTo(corner, -overlap);
    ctx.lineTo(innerX, -overlap);
    ctx.closePath();
    ctx.clip('evenodd');
  }

  const glow = ctx.createLinearGradient(0, 0, 0, -depth);
  glow.addColorStop(0, `${TURN_GLOW_COLOR}47`);
  glow.addColorStop(0.45, `${TURN_GLOW_COLOR}1a`);
  glow.addColorStop(1, `${TURN_GLOW_COLOR}00`);
  ctx.fillStyle = glow;
  ctx.fillRect(start, -depth, end - start, depth);
  ctx.restore();
}

function glowPulse(elapsed) {
  return (1 + Math.cos((elapsed / GLOW_PULSE_MS) * FULL_TURN)) / 2;
}

export function drawWildColorGlow(ctx, pos, color, now = performance.now()) {
  const swatch = WILD_COLOR_SWATCHES[color];
  if (!swatch) return;

  const { spriteWidth, spriteHeight } = SPRITE_MAP.back2;
  const pulse = glowPulse(now);
  const spread = 20 + pulse * 8;
  ctx.save();
  ctx.translate(pos.x, pos.y);
  ctx.scale(spriteWidth / 2 + spread, spriteHeight / 2 + spread);
  ctx.globalAlpha *= 0.68 + pulse * 0.32;
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  glow.addColorStop(0, `${swatch}c0`);
  glow.addColorStop(0.65, `${swatch}a0`);
  glow.addColorStop(1, `${swatch}00`);
  ctx.fillStyle = glow;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();

  if (colorblindMode) {
    const label = COLOR_MARKS[color] + ' ' + color.toUpperCase();
    ctx.save();
    ctx.font = `700 13px ${DISPLAY_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const width = Math.ceil(ctx.measureText(label).width) + 14;
    const y = pos.y - spriteHeight / 2 - 13;
    ctx.fillStyle = '#10151e';
    ctx.fillRect(pos.x - width / 2, y - 9, width, 18);
    ctx.fillStyle = '#fff';
    ctx.fillText(label, pos.x, y);
    ctx.restore();
  }
}

export class TurnGlow {
  moveTo(player, now = performance.now(), clockwise = false) {
    if (!player) {
      this.transition = null;
      return;
    }

    const heading = degToRads(player.pos.theta) + Math.PI / 2;
    if (this.transition?.heading === heading) return;

    const previous = this.transition
      ? this.frameAt(now)
      : { angle: heading, opacity: 1 };
    const turns = (heading - previous.angle) / FULL_TURN;
    const target =
      heading - FULL_TURN * (clockwise ? Math.floor(turns) : Math.ceil(turns));
    const distance = Math.abs(previous.angle - target);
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

    return {
      angle: to,
      opacity:
        TURN_GLOW_MIN_OPACITY +
        (1 - TURN_GLOW_MIN_OPACITY) * glowPulse(elapsed - duration),
    };
  }

  draw(ctx) {
    if (!this.transition) return;

    const { width, height } = ctx.canvas;
    const depth = Math.min(width, height) * TURN_GLOW_DEPTH_RATIO;
    const edges = [
      [0, height, 0, width],
      [width, height, -Math.PI / 2, height],
      [width, 0, Math.PI, width],
      [0, 0, Math.PI / 2, height],
    ];
    const { angle, opacity } = this.frameAt(performance.now());
    // Each quarter-turn advances the strip by one side of the perimeter.
    const position = (Math.PI / 2 - angle) / (Math.PI / 2);
    const index = Math.floor(position);
    const progress = position - index;
    const edgeIndex = ((index % edges.length) + edges.length) % edges.length;
    const edge = edges[edgeIndex];
    const nextEdge = edges[(edgeIndex + 1) % edges.length];

    ctx.save();
    ctx.globalAlpha *= opacity;
    const leavingLength = edge[3] * (1 - progress);
    const enteringLength = nextEdge[3] * progress;
    drawEdgeGlow(
      ctx,
      edge,
      depth,
      edge[3] - leavingLength,
      edge[3],
      enteringLength
    );
    if (enteringLength > 0) {
      drawEdgeGlow(ctx, nextEdge, depth, 0, enteringLength, leavingLength);
    }
    ctx.restore();
  }
}

export function cardContainsPoint(card, x, y, lift = 0, tilt = 0, scale = 1) {
  const { spriteWidth, spriteHeight } = SPRITE_MAP.back2;
  const dx = x - card.pos.x;
  const dy = y - (card.pos.y - lift);
  const angle = degToRads(card.pos.theta + tilt);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const localX = dx * cos + dy * sin;
  const localY = dy * cos - dx * sin;
  return (
    Math.abs(localX) <= (scale * spriteWidth) / 2 &&
    Math.abs(localY) <= (scale * spriteHeight) / 2
  );
}

export function drawBattleTotals(ctx, { totals, loser }) {
  const offset = 88;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const { player, total } of totals) {
    const angle = degToRads(player.pos.theta);
    const x = player.pos.x + Math.sin(angle) * offset;
    const y = player.pos.y - Math.cos(angle) * offset;
    const winner = loser && loser !== player;
    const accent = winner ? '#8ad8bd' : loser ? '#ff9a9e' : '#d9e1f0';
    const label = winner ? 'Won' : loser ? 'Lost' : 'Tie';

    ctx.beginPath();
    ctx.roundRect(x - 34, y - 27, 68, 54, 8);
    ctx.fillStyle = '#131a24';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = accent;
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText(String(total), x, y - 8);
    ctx.fillStyle = accent;
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillText(label, x, y + 13);
  }
  ctx.restore();
}

function makeMimicTiles(width, height) {
  const columns = Math.max(1, Math.round(width / 5));
  const rows = Math.max(1, Math.round(height / 5));
  return Array.from({ length: columns * rows }, (_, index) => {
    const column = index % columns;
    const row = Math.floor(index / columns);
    const x = Math.round((column * width) / columns);
    const y = Math.round((row * height) / rows);
    return {
      x: x - width / 2,
      y: y - height / 2,
      width: Math.round(((column + 1) * width) / columns) - x,
      height: Math.round(((row + 1) * height) / rows) - y,
      // Scramble the reveal order without using the deck’s random stream.
      order: Math.imul(index + 1, 0x9e3779b1) >>> 0,
    };
  }).sort((a, b) => a.order - b.order);
}

export function drawCard(
  Card,
  faceUp = Card.faceUp,
  lift = 0,
  tilt = 0,
  mimic = null
) {
  const ctx = getCanvasCtx();
  const key = faceUp ? cardFaceKey(Card) : 'back2';
  ctx.save();
  ctx.translate(Card.pos.x, Card.pos.y - lift);
  ctx.rotate(degToRads(Card.pos.theta + tilt));
  if (faceUp && mimic) {
    drawMimicFace(ctx, Card, key, mimic);
  } else {
    drawCardFace(ctx, Card, key);
  }
  if (faceUp) drawCardColorMark(ctx, Card.color);
  ctx.restore();
}

function cardFaceKey(card) {
  return card.color === 'all' ? card.type : card.color + card.symbol;
}

export function drawCardFaceAt(ctx, card, { x, y, theta }) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(degToRads(theta));
  drawCardFace(ctx, card, cardFaceKey(card));
  drawCardColorMark(ctx, card.color);
  ctx.restore();
}

export function drawCardPreview(ctx, card) {
  const { width, height } = ctx.canvas;
  ctx.clearRect(0, 0, width, height);
  const { spriteWidth, spriteHeight } = SPRITE_MAP.back2;
  const scale = Math.min(width / spriteWidth, height / spriteHeight);
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.scale(scale, scale);
  drawCardFace(ctx, card, cardFaceKey(card));
  drawCardColorMark(ctx, card.color);
  ctx.restore();
}

function drawCardColorMark(ctx, color) {
  if (!colorblindMode || !COLOR_MARKS[color]) return;
  const { spriteWidth, spriteHeight } = SPRITE_MAP.back2;
  const x = -spriteWidth / 2 + 3;
  const y = -spriteHeight / 2 + 19;
  ctx.fillStyle = '#10151e';
  ctx.fillRect(x, y, 14, 15);
  ctx.fillStyle = '#fff';
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(COLOR_MARKS[color], x + 7, y + 7.5);
}

function drawMimicFace(ctx, card, originalKey, { rank, progress }) {
  const targetKey = `${card.color}${rank}`;
  const count = Math.floor(mimicTiles.length * progress);
  if (count <= 0 || count >= mimicTiles.length) {
    drawCardFace(ctx, card, count <= 0 ? originalKey : targetKey);
    return;
  }

  const { spriteWidth: width, spriteHeight: height } = SPRITE_MAP.back2;
  const tiles = mimicTiles.slice(0, count);
  ctx.save();
  ctx.beginPath();
  ctx.rect(-width / 2, -height / 2, width, height);
  for (const tile of tiles) ctx.rect(tile.x, tile.y, tile.width, tile.height);
  ctx.clip('evenodd');
  drawCardFace(ctx, card, originalKey);
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  for (const tile of tiles) ctx.rect(tile.x, tile.y, tile.width, tile.height);
  ctx.clip();
  drawCardFace(ctx, card, targetKey);
  ctx.restore();
}

function drawCardFace(ctx, Card, key) {
  const sprite = SPRITE_MAP[key];
  if (!sprite) {
    const { spriteWidth: width, spriteHeight: height } = SPRITE_MAP.back2;
    const swatch = WILD_COLOR_SWATCHES[Card.color];
    ctx.beginPath();
    ctx.roundRect(-width / 2 + 1, -height / 2 + 1, width - 2, height - 2, 6);
    ctx.fillStyle = swatch ?? '#202c3b';
    ctx.fill();
    ctx.strokeStyle = '#eef2f7';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = swatch ? '#111827' : '#eef2f7';
    ctx.font = 'bold 12px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const lines =
      Card.type === 'bomb' ? ['Bomb', Card.color] : Card.symbol.split(' ');
    for (const [index, line] of lines.entries()) {
      ctx.fillText(line, 0, (index - (lines.length - 1) / 2) * 15, width - 8);
    }
    return;
  }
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
    if (elapsedTime < 0) return;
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
