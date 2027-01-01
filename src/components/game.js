import {
  cardContainsPoint,
  clearCanvas,
  DISPLAY_FONT,
  getCanvasCtx,
  drawBg,
  drawBattleTotals,
  drawCardFaceAt,
  drawWildColorGlow,
  TurnGlow,
  WILD_COLOR_SWATCHES,
} from '../display.js';
import { COLORS } from './deck.js';
import { Echo } from './echo.js';
import { EchoBombEffect, ECHO_BOMB_FACE } from './echo-bomb-effect.js';
import { DebugHistory } from './debug-history.js';
import { bindTouch, HAND_SCALE, HAND_TOP } from './touch.js';
import { EFFECT_DURATION, EffectMessages } from './effect-messages.js';
import { STANDARD_RULES, canOpenRound, nextSurgeMultiplier } from './game-rules.js';
import { clockwiseDealOrder, clockwiseSeat, handPoints } from './match.js';
import { OpponentMemory } from './opponent-memory.js';
import { declineDemolitionShield } from './bomb-hunt.js';
import {
  chooseOpponentColor,
  chooseOpponentMove,
} from './opponent-strategy.js';
import { personalityId } from './personalities.js';
import { chooseMimicRank } from './mimic-number-pad.js';
import { showShieldResponse } from './shield-response.js';
import {
  EXPANSION_CARD_NAMES,
  ECHO_SHIELD_NAME,
  NUMBER_RANKS,
  BOMB_FUEL_LIMIT,
  bestCompanions,
  bombDrawPenalty,
  canAddCompanion,
  hasEnoughCompanions,
  numberTotal,
  sequenceAssignments,
} from './expansion-cards.js';
import { chooseWildColor } from './wild-color-picker.js';
import { degToRads, delay, interpolationFuncs, randInt } from '../utils.js';

const FPS = 60;
const HOVER_LIFT = 22;
const HOVER_DURATION = 140;
const COMBO_LIFT = 48;
const SHIELD_LIFT = 68;
const PLAY_DURATION = 300;
const DRAW_DURATION = 165;
const SLOW_SEQUENCE_DISCARD_DURATION = 420;
const DRAW_COUNT_FADE_DURATION = 650;
const ECHO_REVEAL_DURATION = 350;
const ECHO_LAND_DURATION = 290;
const ECHO_HOLD_DURATION = 340;
const ECHO_EASING = 'easeInOutSin';
const MIMIC_TRANSFORM_DURATION = 620;
const DRAW_ATTACKS = new Set(['draw2', 'wild4']);
const ECHO_BOMB_EFFECT = (game, player) =>
  game.finishRound(player, 'echo-bomb');
const BOMB_DETONATION = 'Bomb detonation';
const SHIELD_COUNTER = 'Shield';
const TRAP_ATTACK = 'Trap';
const BATTLE_REVEAL_DURATION = 1500;
const TRAP_COLORS = ['#e94152', '#e6ae13', '#23985d', '#4974ed', '#fff'];
const STANDARD_ACTION_NAMES = {
  skip: 'Skip',
  reverse: 'Reverse',
  draw2: 'Draw Two',
  wild: 'Wild',
  wild4: 'Wild Draw Four',
};
const ECHO_ACTION_TYPES = new Set([
  ...Object.keys(STANDARD_ACTION_NAMES),
  'sequence',
  'battle',
  'refresh',
  'draw7',
  'trap',
  'powerSurge',
  'shield',
]);
const OPPONENT_DELAY = 650;
const SLOW_OPPONENT_DELAY = 1600;
const SHIELD_RESPONSE_DELAY = 2400;
const SHUFFLE_SPREAD_MS = 490;
const SHUFFLE_WASH_MS = 620;
const SHUFFLE_GATHER_MS = 470;
const SHUFFLE_DURATION =
  SHUFFLE_SPREAD_MS + SHUFFLE_WASH_MS + SHUFFLE_GATHER_MS;
const SHUFFLE_WASH_RADIUS = 80;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

function washPositions(count, center, rotation) {
  return Array.from({ length: count }, (_, index) => {
    const radius =
      SHUFFLE_WASH_RADIUS * Math.sqrt((index + Math.random()) / count);
    const angle = rotation + index * GOLDEN_ANGLE + (Math.random() - 0.5) * 0.8;
    return {
      x: center.x + radius * Math.cos(angle),
      y: center.y + radius * Math.sin(angle),
      theta: randInt(-170, 170),
    };
  });
}

export function boardPoint(event) {
  const canvas = event.currentTarget;
  return {
    x: (event.offsetX * canvas.width) / canvas.clientWidth,
    y: (event.offsetY * canvas.height) / canvas.clientHeight,
  };
}

export class Game {
  constructor(
    test = false,
    {
      numPlayers = 4,
      boardSeats,
      handSize = 7,
      deckSize,
      showFaces,
      debug = false,
      headless = false,
      slowPlay = false,
      random,
      startingCards,
      humanSeats,
      rules = STANDARD_RULES,
      onEvent = null,
      onEffect = null,
      onPresentation = null,
      onDecision = null,
    } = {}
  ) {
    this.isRunning = false;
    this.isPaused = false;
    this.test = !import.meta.env?.PROD && test;
    this.showFaces = showFaces;
    this.hoveredCard = null;
    this.headless = headless;
    this.humanSeats = humanSeats && new Set(humanSeats);
    this.autoPlayOpponents = !headless;
    this.slowPlay = slowPlay;
    this.rules = { ...STANDARD_RULES, ...rules };
    this.onEvent = onEvent;
    this.onEffect = onEffect;
    this.onPresentation = onPresentation;
    this.onDecision = onDecision;
    this.onTurnChange = null;
    this.onRoundEnd = null;
    this.onHandSortChange = null;
    this.spectatorHands = false;
    this.debugHistory =
      !import.meta.env?.PROD && debug ? new DebugHistory() : null;
    this.drawCounts = new Map();
    this.effectMessages = headless ? null : new EffectMessages();
    this.turnGlow = new TurnGlow();
    this.handleKeyDown = this.handleKeyDown.bind(this);
    this.handleMouseMove = this.handleMouseMove.bind(this);
    this.handleMouseLeave = () => this.setHoveredCard(null);
    this.handleBoardClick = this.handleBoardClick.bind(this);
    this.echo = new Echo({
      numPlayers,
      handSize,
      test: this.test,
      headless,
      random,
    });
    this.actors = [];
    if (!headless) {
      this.echo.deck.onCardTransferred = (card, before) =>
        this.moveActorInDrawOrder(card, before);
      this.echo.deck.animateRefill = signal => this.animateRefill(signal);
    } else if (onPresentation) {
      this.echo.deck.animateRefill = signal => {
        const count = this.echo.deck.drawPile.cards.length;
        return this.onPresentation(
          'refill',
          count === 1 ? PLAY_DURATION : SHUFFLE_DURATION,
          signal,
          { count }
        );
      };
    }
    this.prepareDeck(deckSize, startingCards, boardSeats);
  }

  get activePlayer() {
    return this.echo.players[this.echo.currentPlayer] ?? null;
  }

  get drawableCount() {
    return this.echo.deck.drawableCount;
  }

  getPlayerDifficulty(seat) {
    const player = this.echo.players[seat];
    return this.isHuman(player) ? 'human' : player?.difficulty;
  }

  isHuman(player) {
    return this.humanSeats
      ? this.humanSeats.has(this.echo.players.indexOf(player))
      : Boolean(player?.isUser);
  }

  setPlayerDifficulty(seat, choice) {
    const difficulty = choice === 'human' ? choice : personalityId(choice);
    const player = this.echo.players[seat];
    if (
      !player ||
      (this.humanSeats && (difficulty === 'human' || this.isHuman(player))) ||
      (this.echoBombEffect && player === this.activePlayer) ||
      !difficulty ||
      (seat !== 0 && difficulty === 'human')
    )
      return false;
    if (difficulty === this.getPlayerDifficulty(seat)) return true;
    const human = difficulty === 'human';
    if (player.isUser !== human) {
      this.touchCard = null;
      this.comboSelection = null;
      this.setHoveredCard(null);
      for (const card of player.hand.cards) card.faceUp = human;
    }
    player.isUser = human;
    player.difficulty = difficulty;
    if (!human && this.forcedDraw?.player === player)
      this.confirmForcedDraw(player);
    const dismissedShield =
      !human && this.shieldResponse?.offer.defender === player;
    if (dismissedShield) this.dismissShieldResponse({ acceptAttack: true });
    if (
      (player === this.activePlayer || dismissedShield) &&
      !this.playInProgress &&
      this.roundController
    )
      this.startTurn(this.roundController.signal);
    return true;
  }

  getEchoSource(excludedCard) {
    return this.echo.deck.publicDiscards.findLast(
      next => next !== excludedCard && ECHO_ACTION_TYPES.has(next.type)
    );
  }

  get activeColor() {
    const top = this.echo.deck.discardPile.cards.at(-1);
    return top?.color === 'all' ? this.wildColor : top?.color;
  }

  get isBombFinishPending() {
    return this.pendingBomb?.hand.cards.length === 0;
  }

  get pendingBomb() {
    return this.armedBomb?.player ?? null;
  }

  canCounterBomb(player) {
    return Boolean(player && this.pendingBomb);
  }

  get exposedEchoBomb() {
    const top = this.echo.deck.discardPile.cards.at(-1);
    return this.rules.echoBombFromDiscard &&
      top?.type === 'bomb' &&
      COLORS.includes(top.color)
      ? top
      : null;
  }

  echoBombCards(player, { fromDiscard = false } = {}) {
    if (
      !player ||
      this.activePlayer !== player ||
      !this.roundController ||
      this.playInProgress ||
      this.pendingDraw ||
      this.echoSequencePending ||
      (this.comboSelection && !this.comboSelection.bombs) ||
      this.isBombFinishPending ||
      this.echo.gameOver
    ) {
      return null;
    }
    const hand = player.hand.cards;
    const bombs = COLORS.map(color =>
      hand.find(card => card.color === color && this.isEligibleEchoBomb(card))
    );
    if (!fromDiscard && bombs.every(Boolean)) return bombs;
    const exposed = this.exposedEchoBomb;
    if (!exposed) return null;
    bombs[COLORS.indexOf(exposed.color)] = exposed;
    return bombs.every(Boolean) ? bombs : null;
  }

  canPlayEchoBomb(player) {
    return Boolean(this.echoBombCards(player));
  }

  isEligibleEchoBomb(card) {
    return (
      card.type === 'bomb' &&
      COLORS.includes(card.color) &&
      (!this.drawPlayOptions || this.drawPlayOptions.has(card))
    );
  }

  isEchoBombSelection(player, bombs) {
    return (
      this.canPlayEchoBomb(player) &&
      bombs?.length === COLORS.length &&
      bombs.every(
        card =>
          card &&
          (card === this.exposedEchoBomb ||
            (player.hand.cards.includes(card) && this.isEligibleEchoBomb(card)))
      ) &&
      new Set(bombs.map(card => card.color)).size === COLORS.length
    );
  }

  get matchSymbol() {
    const topCard = this.echo.deck.discardPile.cards.at(-1);
    return topCard?.type === 'mimic' ? String(this.mimicRank) : topCard?.symbol;
  }

  mimicChoices(card, topCard) {
    const activeColor =
      topCard?.color === 'all' ? this.wildColor : topCard?.color;
    if (!activeColor || card.color === activeColor) return NUMBER_RANKS;
    if (topCard.type === 'number') return [topCard.value];
    if (topCard.type === 'mimic') return [this.mimicRank];
    return [];
  }

  run(CardHelp) {
    if (this.isRunning) return;

    this.isRunning = true;
    this.canvas = document.getElementById('display');
    this.canvas.addEventListener('mousemove', this.handleMouseMove);
    this.canvas.addEventListener('mouseleave', this.handleMouseLeave);
    this.canvas.addEventListener('click', this.handleBoardClick);
    document.addEventListener('keydown', this.handleKeyDown);
    if (CardHelp) this.cardHelp = new CardHelp(this.canvas);
    this.unbindTouch = bindTouch(this);
    this.loop();
  }
  stop() {
    this.cancelRound();
    this.canvas?.removeEventListener('mousemove', this.handleMouseMove);
    this.canvas?.removeEventListener('mouseleave', this.handleMouseLeave);
    this.canvas?.removeEventListener('click', this.handleBoardClick);
    document.removeEventListener('keydown', this.handleKeyDown);
    this.unbindTouch?.();
    this.cardHelp?.destroy();
    this.cardHelp = null;
    clearInterval(this.intervalId);
    this.isRunning = false;
  }
  handleMouseMove(event) {
    this.setHoveredCard(this.userCardAt(event, true));
  }
  handleBoardClick(event, touch = false) {
    if (this.isPaused) return;
    const player = this.echo.players[0];
    if (!player.isUser) return;
    if (touch && this.readyToDeal) {
      this.onDealTap?.(event);
      return;
    }
    if (this.forcedDraw) {
      const { drawPile } = this.echo.deck;
      const { x, y } = boardPoint(event);
      if (cardContainsPoint(drawPile.cards.at(-1) ?? drawPile, x, y))
        this.confirmForcedDraw(player);
      return;
    }
    if (this.shieldResponse) return;
    if (this.echoBombEffect) {
      this.echoBombEffect.click(boardPoint(event));
      return;
    }
    if (this.blocksBoardInput) return;
    const card = this.userCardAt(event, touch);
    this.handleBoardTarget(card, card ? null : boardPoint(event), touch);
  }
  get blocksBoardInput() {
    return this.isRunning && this.effectMessages?.isPlaying;
  }

  handleBoardTarget(card, point, touch) {
    const player = this.echo.players[0];
    const { discardPile, drawPile } = this.echo.deck;
    const top = discardPile.cards.at(-1);
    const exposed = this.exposedEchoBomb;
    const hitsExposed =
      !card &&
      exposed &&
      (cardContainsPoint(discardPile, point.x, point.y) ||
        cardContainsPoint(
          exposed,
          point.x,
          point.y,
          this.cardLiftFor(exposed, 0)
        ));

    if (
      touch &&
      !card &&
      (this.touchCard || this.comboSelection) &&
      !this.playInProgress
    ) {
      const { x, y } = point;
      if (
        !cardContainsPoint(discardPile, x, y) &&
        !hitsExposed &&
        !(top && cardContainsPoint(top, x, y))
      ) {
        if (y < HAND_TOP) this.clearSelection();
        return;
      }
      if (this.touchCard) {
        player.playCard(this.touchCard).catch(console.error);
        return;
      }
    }
    if (this.comboSelection) {
      if (!player.hasTurn || this.playInProgress) return;
      if (card) {
        const size = this.comboSelection.lifts.size;
        this.selectComboCompanion(card, touch);
        if (touch && this.comboSelection?.lifts.size === size)
          this.onTouchHint?.('That card cannot join this combination.');
      } else if (
        hitsExposed &&
        this.comboSelection.bombs &&
        !this.comboReady &&
        this.echoBombCards(player, { fromDiscard: true })
      ) {
        this.selectComboCompanion(exposed, touch);
      } else if (this.comboReady) {
        const target = this.comboSelection.fromDiscard
          ? this.comboSelection.card
          : discardPile;
        if (
          touch ||
          hitsExposed ||
          cardContainsPoint(target, point.x, point.y)
        ) {
          const { bombs, card, companions } = this.comboSelection;
          if (bombs?.length === COLORS.length) {
            this.playEchoBomb(player).catch(console.error);
          } else {
            player
              .playCard(bombs?.[0] ?? card, undefined, companions)
              .catch(console.error);
          }
        }
      }
      return;
    }
    if (hitsExposed && this.echoBombCards(player, { fromDiscard: true })) {
      this.touchCard = null;
      this.comboSelection = { bombs: [exposed], lifts: new Map() };
      this.startComboLift(exposed);
      this.onTurnChange?.();
      return;
    }
    if (card) {
      if (touch && card === this.touchCard) {
        this.clearSelection();
        return;
      }
      const echoBomb =
        this.isEligibleEchoBomb(card) && this.canPlayEchoBomb(player);
      if (touch && !echoBomb && !this.canPlayCard(player, card)) {
        this.onTouchHint?.('That card cannot be played now.');
        return;
      }
      this.touchCard = null;
      if (echoBomb) {
        this.comboSelection = { bombs: [card], lifts: new Map() };
        this.startComboLift(card);
        this.onTurnChange?.();
        return;
      }
      if (
        this.usesCompanions(player, card) &&
        this.canPlayCard(player, card) &&
        player.hand.cards.length > 1 &&
        (card.type !== 'sequence' ||
          card.color === 'all' ||
          bestCompanions(card, player.hand.cards).length > 0)
      ) {
        this.comboSelection = { card, companions: [], lifts: new Map() };
        this.startComboLift(card);
        this.onTurnChange?.();
        return;
      }
      if (touch) {
        this.touchCard = card;
        this.onTurnChange?.();
      } else player.playCard(card).catch(console.error);
      return;
    }

    const { x, y } = point;
    if (top?.type === 'sequence' && cardContainsPoint(top, x, y)) {
      const run = this.discardRun(player);
      if (run) {
        this.comboSelection = {
          card: run.card,
          companions: [],
          fromDiscard: true,
          lifts: new Map(),
        };
        this.onTurnChange?.();
      }
      return;
    }
    if (!this.canDraw(player)) return;
    if (cardContainsPoint(drawPile.cards.at(-1) ?? drawPile, x, y)) {
      this.drawCards(player).catch(console.error);
    }
  }
  clearSelection() {
    this.touchCard = null;
    this.comboSelection = null;
    this.onTurnChange?.();
  }
  usesCompanions(player, card) {
    return (
      card.type === 'sequence' ||
      (card.type === 'bomb' && !this.canCounterBomb(player))
    );
  }
  get comboReady() {
    const selection = this.comboSelection;
    if (selection?.bombs) {
      return (
        selection.bombs.length === COLORS.length ||
        (selection.bombs.length === 1 &&
          selection.bombs[0] !== this.exposedEchoBomb &&
          this.canCounterBomb(this.activePlayer))
      );
    }
    return Boolean(
      selection &&
      hasEnoughCompanions(
        selection.card,
        selection.companions,
        selection.fromDiscard
      ) &&
      selection.companions.every((card, index) =>
        canAddCompanion(
          selection.card,
          selection.companions.slice(0, index),
          card
        )
      )
    );
  }
  startComboLift(card) {
    this.comboSelection.lifts.set(card, {
      from: this.cardLiftFor(card, this.getHoverLift()),
      at: performance.now(),
    });
  }
  selectComboCompanion(card, touch = false) {
    const selection = this.comboSelection;
    if (selection.bombs) {
      const { bombs, lifts } = selection;
      const index = bombs.indexOf(card);
      if (index !== -1) {
        bombs.splice(index, 1);
        lifts.delete(card);
        if (!bombs.length) this.comboSelection = null;
      } else if (
        (card === this.exposedEchoBomb || this.isEligibleEchoBomb(card)) &&
        !bombs.some(bomb => bomb.color === card.color)
      ) {
        bombs.push(card);
        this.startComboLift(card);
      } else if (
        bombs.length === 1 &&
        card !== this.exposedEchoBomb &&
        !this.canCounterBomb(this.activePlayer) &&
        this.canPlayCard(this.activePlayer, bombs[0]) &&
        canAddCompanion(bombs[0], [], card)
      ) {
        // A matching fuel card commits the selection to an ordinary Bomb.
        this.comboSelection = { card: bombs[0], companions: [card], lifts };
        this.startComboLift(card);
      } else {
        return;
      }
      this.onTurnChange?.();
      return;
    }
    if (card === selection.card) {
      this.comboSelection = null;
    } else {
      const index = selection.companions.indexOf(card);
      if (index !== -1) {
        const count =
          touch || selection.card.type === 'bomb'
            ? 1
            : selection.companions.length - index;
        for (const removed of selection.companions.splice(index, count)) {
          selection.lifts.delete(removed);
        }
      } else {
        const { companions, fromDiscard } = selection;
        if (
          fromDiscard &&
          this.drawPlayOptions &&
          !this.drawPlayOptions.has(card)
        )
          return;
        let index = companions.length;
        if (!canAddCompanion(selection.card, companions, card)) {
          if (!touch || selection.card.type !== 'sequence') return;
          // Restore a missing rank while preserving the order of the other cards.
          index = companions.findIndex((_, position) => {
            const run = companions.toSpliced(position, 0, card);
            return run.every((next, rank) =>
              canAddCompanion(selection.card, run.slice(0, rank), next)
            );
          });
          if (index < 0) return;
        }
        companions.splice(index, 0, card);
        this.startComboLift(card);
      }
    }
    this.onTurnChange?.();
  }
  async handleKeyDown(event) {
    if (this.isPaused) return;
    if (
      event.key === 'Escape' &&
      (this.comboSelection || this.touchCard) &&
      !this.playInProgress
    ) {
      this.clearSelection();
      return;
    }
    if (
      event.key.toLowerCase() !== 's' ||
      event.defaultPrevented ||
      event.repeat ||
      event.isComposing ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      event.target?.isContentEditable ||
      event.target?.closest?.('input, select, textarea, dialog')
    ) {
      return;
    }

    return this.sortHand();
  }
  async sortHand() {
    if (this.isPaused) return;
    const deal = this.dealFinished;
    try {
      await deal;
    } catch {
      return;
    }

    if (this.isRunning && !this.echoBombEffect && this.dealFinished === deal) {
      const player = this.echo.players[0];
      if (!player.isUser) return;
      player.toggleHandSort();
      this.onHandSortChange?.(player.sortByValue);
    }
  }
  update() {
    if (this.isPaused) {
      return;
    }
    for (const currentActor of this.actors) {
      currentActor.update();
    }
  }
  draw(now = performance.now()) {
    clearCanvas();
    const ctx = getCanvasCtx();
    ctx.save();
    drawBg();

    const { deck, players } = this.echo;
    const trap = this.echo.gameOver ? 0 : this.trap;
    if (trap) {
      const { x, y } = deck.drawPile.pos;
      const badgeX = x - 74;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(badgeX - 14, y - 11.5, 28, 23, 6);
      ctx.fillStyle = '#131a24';
      ctx.fill();
      ctx.fillStyle = TRAP_COLORS[trap - 1];
      ctx.font = 'bold 18px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(trap), badgeX, y);
      ctx.restore();
    }
    this.turnGlow.draw(ctx);
    drawWildColorGlow(ctx, deck.discardPile.pos, this.wildColor);
    const surgeTilt =
      this.powerSurge && !this.echo.gameOver
        ? 1.25 * Math.sin(now / 19) + 0.45 * Math.sin(now / 12)
        : 0;
    const drawPileTilt =
      trap || this.readyToDeal
        ? 1.2 * Math.sin(now / 17) + 0.55 * Math.sin(now / 11)
        : 0;
    const topDraw = deck.drawPile.cards.at(-1);
    const topDiscard = deck.discardPile.cards.at(-1);
    const visibleDiscards =
      this.showFaces === false || this.mimicFaces.size
        ? new Set(deck.discardPile.cards)
        : null;
    const userCards = players[0].isUser ? players[0].hand.cards : [];
    const revealedHands = this.spectatorHands
      ? new Set(players.flatMap(player => player.hand.cards))
      : null;
    const lift = this.getHoverLift();
    const helpPoint =
      !(this.echo.gameOver && this.effectMessages?.isPlaying) &&
      this.cardHelp?.boardPoint();
    let helpCard = null;
    for (const currentActor of this.actorsInDrawOrder()) {
      if (this.echoBombEffect?.bombs.includes(currentActor)) continue;
      const inDiscardPile = visibleDiscards?.has(currentActor);
      const faceUp =
        !deck.buried.has(currentActor) &&
        (revealedHands?.has(currentActor) ||
          (this.showFaces === false &&
          (userCards.includes(currentActor) || inDiscardPile)
            ? true
            : (this.showFaces ?? currentActor.faceUp)));
      let tilt = 0;
      if (!currentActor.transform.dest) {
        if (currentActor === topDiscard) tilt = surgeTilt;
        else if (currentActor === topDraw) tilt = drawPileTilt;
      }
      let mimic = null;
      if (this.mimicTransform?.card === currentActor) {
        const { rank, start } = this.mimicTransform;
        mimic = {
          rank,
          progress: Math.min(1, (now - start) / MIMIC_TRANSFORM_DURATION),
        };
      } else if (inDiscardPile && this.mimicFaces.has(currentActor)) {
        mimic = { rank: this.mimicFaces.get(currentActor), progress: 1 };
      }
      const cardLift = this.cardLiftFor(currentActor, lift);
      const enlarged =
        this.touchHand?.limit && userCards.includes(currentActor);
      if (enlarged) {
        const { x, y } = currentActor.pos;
        ctx.save();
        ctx.translate(x, y - cardLift);
        ctx.scale(HAND_SCALE, HAND_SCALE);
        ctx.translate(-x, cardLift - y);
      }
      currentActor.draw(faceUp, cardLift, tilt, mimic);
      if (enlarged) ctx.restore();
      if (helpPoint) {
        const { x, y } = helpPoint;
        if (
          cardContainsPoint(
            currentActor,
            x,
            y,
            cardLift,
            tilt,
            enlarged ? HAND_SCALE : 1
          ) ||
          (currentActor === this.hoveredCard &&
            cardContainsPoint(currentActor, x, y))
        ) {
          helpCard = faceUp ? currentActor : null;
        }
      }
    }
    if (this.powerSurge && !this.echo.gameOver) {
      const { x, y } = deck.discardPile.pos;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(x + 41, y + 25, 46, 25, 6);
      ctx.fillStyle = '#131a24';
      ctx.fill();
      ctx.fillStyle = '#ffe16a';
      ctx.font = 'bold 16px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`×${this.powerSurge.multiplier}`, x + 64, y + 37.5);
      ctx.restore();
    }
    if (this.battleReveal) drawBattleTotals(ctx, this.battleReveal);
    if (this.shieldResponse) {
      const { controls } = this.shieldResponse;
      this.touchHand?.reveal(controls.card, userCards);
      controls.position(this.shieldLift(now));
    }
    this.drawCardCounts(ctx, now);
    if (this.touchHand?.limit && userCards.length) {
      const { offset, limit } = this.touchHand;
      ctx.fillStyle = '#ffe16a';
      ctx.fillRect(
        4 + (492 * offset) / (500 + limit),
        492,
        (492 * 500) / (500 + limit),
        4
      );
    }
    const verb = this.touchHand ? 'Tap' : 'Click';
    const selection = this.comboSelection;
    if ((selection || this.touchCard) && !this.playInProgress) {
      const { x, y } = deck.discardPile.pos;
      const readyToFuse = selection?.bombs?.length === COLORS.length;
      const bombCount = selection?.bombs
        ? `Bombs ${selection.bombs.length} / ${COLORS.length}`
        : selection?.card.type === 'bomb'
          ? `Fuel ${selection.companions.length} / ${BOMB_FUEL_LIMIT}`
          : null;
      ctx.fillStyle = readyToFuse ? '#8ad8bd' : 'white';
      ctx.font = `700 14px ${DISPLAY_FONT}`;
      ctx.textAlign = 'center';
      const hint = readyToFuse
        ? this.touchHand
          ? 'Tap to Fuse'
          : 'Click to fuse'
        : this.touchCard || this.comboReady
          ? this.touchHand
            ? 'Tap to Play'
            : 'Click to play'
          : !this.touchHand && !bombCount
            ? 'Select cards in hand'
            : null;
      const label = [bombCount, hint].filter(Boolean).join(' · ');
      if (label) ctx.fillText(label, x, y + 68);
    } else if (
      !this.touchCard &&
      this.exposedEchoBomb &&
      this.echoBombCards(players[0].isUser ? players[0] : null, {
        fromDiscard: true,
      })
    ) {
      const { x, y } = deck.discardPile.pos;
      ctx.fillStyle = '#8ad8bd';
      ctx.font = `700 14px ${DISPLAY_FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(verb + ' for Echo Bomb', x, y + 68);
    }
    if (!this.touchCard && players[0].isUser && this.canDraw(players[0])) {
      const drawCount = this.drawCountFor(players[0]);
      const { x, y } = (deck.drawPile.cards.at(-1) ?? deck.drawPile).pos;
      ctx.fillStyle = 'white';
      ctx.font = `700 14px ${DISPLAY_FONT}`;
      ctx.textAlign = 'center';
      const label = this.forcedDraw
        ? `${verb} to draw ${drawCount}`
        : this.isBombFinishPending
          ? 'Let Bomb win'
          : this.drawnCard || this.echoSequencePending || !this.drawableCount
            ? 'Pass turn'
            : `Draw ${drawCount || 1}`;
      const labelOffset = deck.drawPile.cards.length ? 68 : 5;
      ctx.fillText(label, x, y + labelOffset);
    }
    if (this.echoBombEffect) {
      this.echoBombEffect.draw(ctx, now);
      if (
        helpPoint &&
        this.echoBombEffect.phase === 'hover' &&
        cardContainsPoint(
          { pos: this.echoBombEffect.hoverPosition(now) },
          helpPoint.x,
          helpPoint.y
        )
      )
        helpCard = ECHO_BOMB_FACE;
    } else if (this.echoBombWon) {
      drawCardFaceAt(ctx, ECHO_BOMB_FACE, deck.discardPile.pos);
      if (
        helpPoint &&
        cardContainsPoint(deck.discardPile, helpPoint.x, helpPoint.y)
      )
        helpCard = ECHO_BOMB_FACE;
    }
    this.effectMessages?.draw(ctx, now);
    ctx.restore();
    this.cardHelp?.show(helpCard);
  }
  drawCardCounts(ctx, now) {
    for (const [player, { count, fadeStart }] of this.drawCounts) {
      const opacity =
        fadeStart === null
          ? 1
          : 1 - Math.max(0, now - fadeStart) / DRAW_COUNT_FADE_DURATION;
      if (opacity <= 0) {
        this.drawCounts.delete(player);
        continue;
      }
      const angle = degToRads(player.pos.theta);
      const x = player.pos.x + Math.sin(angle) * 84;
      const y = player.pos.y - Math.cos(angle) * 84;
      const width = 24 + 9 * String(count).length;
      ctx.save();
      ctx.globalAlpha *= opacity;
      ctx.beginPath();
      ctx.roundRect(x - width / 2, y - 11, width, 22, 6);
      ctx.fillStyle = '#131a24';
      ctx.fill();
      ctx.fillStyle = '#d9e1f0';
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`+${count}`, x, y);
      ctx.restore();
    }
  }
  userCardAt(event, keepRestingSlot = false) {
    const player = this.echo.players[0];
    if (
      !player.isUser ||
      !player.hasTurn ||
      this.playInProgress ||
      this.pendingDraw
    )
      return null;

    const { x, y } = boardPoint(event);
    const { cards } = player.hand;
    const lift = this.getHoverLift();
    return (
      this.actorsInDrawOrder().findLast(actor => {
        if (!cards.includes(actor)) return false;

        // Keep the resting slot active as the card lifts away from the pointer.
        const offset = this.cardLiftFor(actor, lift);
        return (
          cardContainsPoint(
            actor,
            x,
            y,
            offset,
            0,
            this.touchHand?.limit ? HAND_SCALE : 1
          ) ||
          (keepRestingSlot && offset > 0 && cardContainsPoint(actor, x, y))
        );
      }) ?? null
    );
  }
  setHoveredCard(card) {
    if (this.hoveredCard === card) return;

    this.hoveredCard = card;
    this.hoverStartTime = performance.now();
  }
  getHoverLift() {
    if (!this.hoveredCard) return 0;

    const progress = Math.min(
      (performance.now() - this.hoverStartTime) / HOVER_DURATION,
      1
    );
    return HOVER_LIFT * interpolationFuncs.easeOutCubic(progress);
  }
  cardLiftFor(card, hoverLift) {
    if (card === this.shieldResponse?.controls.card) return this.shieldLift();
    if (card === this.touchCard) return COMBO_LIFT;
    const selected = this.comboSelection?.lifts.get(card);
    if (selected) {
      const progress = Math.min(
        1,
        (performance.now() - selected.at) / HOVER_DURATION
      );
      return (
        selected.from +
        (COMBO_LIFT - selected.from) * interpolationFuncs.easeOutCubic(progress)
      );
    }
    if (card === this.drawnCard && this.activePlayer?.isUser) return HOVER_LIFT;
    return card === this.hoveredCard ? hoverLift : 0;
  }
  shieldLift(now = performance.now()) {
    const progress = Math.max(
      0,
      Math.min(1, (now - this.shieldResponse.startedAt) / HOVER_DURATION)
    );
    return SHIELD_LIFT * interpolationFuncs.easeOutCubic(progress);
  }
  actorsInDrawOrder() {
    const shield = this.shieldResponse?.controls.card;
    if (shield) return [...this.actors.filter(card => card !== shield), shield];
    if (this.echoRevealCard)
      return [
        ...this.actors.filter(card => card !== this.echoRevealCard),
        this.echoRevealCard,
      ];
    let order = this.actors;
    const { cards } = this.echo.deck.discardPile;
    const top = cards.at(-1);
    if (cards.length > 1) {
      // Pile order takes precedence over actor order when discards overlap.
      const discards = new Set(cards);
      const lastDiscard = order.findLastIndex(card => discards.has(card));
      const topIndex = order.indexOf(top);
      if (topIndex >= 0 && topIndex < lastDiscard) {
        order = [...order];
        order.splice(topIndex, 1);
        order.splice(lastDiscard, 0, top);
      }
    }
    return order;
  }
  integrate() {
    if (this.isPaused) return;
    this.draw();
    this.update();
    if (
      this.turnGlowDeferred &&
      !this.playInProgress &&
      !this.waitingForTurnBanner
    ) {
      this.moveTurnGlow();
      this.cancelOpponentTurn();
      this.scheduleOpponentTurn(this.roundController.signal);
    }
    this.resumeAutomaticOpponentTurn();
  }
  loop() {
    this.intervalId = setInterval(() => {
      this.integrate();
    }, 1000 / FPS);
  }
  prepareDeck(deckSize, startingCards, boardSeats) {
    this.echo.createPlayers(this.echo.numPlayers, boardSeats);
    for (const player of this.echo.players) {
      player.difficulty = this.isHuman(player) ? 'human' : 'ethical';
      player.game = this;
      if (!this.headless)
        player.onHandLayout = cards => this.reorderCardActors(cards);
    }
    const cards = startingCards ?? this.echo.deck.drawPile.cards;
    this.opponentMemory = new OpponentMemory(cards);
    if (!startingCards && !this.test) {
      this.echo.deck.shuffleCards(cards);
    }
    if (deckSize !== undefined) {
      cards.splice(0, Math.max(0, cards.length - deckSize));
    }
    this.startingCards = [...cards];
    this.resetDeck();
  }

  resetDeck(setup = null) {
    this.cancelRound();
    this.matchRoundId = setup?.roundId;
    this.computerActions = 0;
    this.roundSetup = setup;
    this.opponentMemory.weakness.clear();
    this.debugHistory?.clear();
    this.dealFinished = null;
    this.wildColor = null;
    this.pendingDraw = 0;
    this.armedBomb = null;
    this.trap = 0;
    this.powerSurge = null;
    this.mimicRank = null;
    this.mimicFaces = new Map();
    this.turnEffect = '';
    this.echoSequencePending = false;
    this.drawnCard = null;
    this.drawPlayOptions = null;

    const { deck, players } = this.echo;
    this.echo.direction = setup?.dealer != null;
    this.echo.winner = null;
    this.echo.gameOver = false;
    for (const player of players) {
      player.hand.cards.length = 0;
    }
    const byId = new Map(this.startingCards.map(card => [card.id, card]));
    const retained = new Set(setup?.kept.flat() ?? []);
    deck.resetDeck(this.startingCards.filter(card => !retained.has(card.id)));
    for (const card of this.startingCards) {
      card.transform.resetMove();
      card.setPosition(deck.drawPile.pos);
      card.setVelocity(deck.vel);
      card.faceUp = this.test;
    }
    this.actors = this.headless ? [] : [...this.startingCards];
    for (const [seat, ids] of (setup?.kept ?? []).entries()) {
      const player = players[seat];
      for (const id of ids) {
        const card = byId.get(id);
        card.faceUp = player.isUser;
        card.setPosition(player.hand.pos);
        player.hand.cards.push(card);
        this.moveActorInDrawOrder(card);
      }
      player.adjustCardPositions();
    }
    deck.adjustCardPositions();
  }

  get canUndo() {
    return Boolean(
      this.roundController && !this.playInProgress && this.debugHistory?.canUndo
    );
  }

  get canRedo() {
    return Boolean(
      this.roundController && !this.playInProgress && this.debugHistory?.canRedo
    );
  }

  undoLastAction() {
    if (!this.canUndo) return false;
    this.debugHistory.undo(this);
    this.refreshRestoredTurn();
    return true;
  }

  redoLastAction() {
    if (!this.canRedo) return false;
    this.debugHistory.redo(this);
    this.refreshRestoredTurn();
    return true;
  }

  refreshRestoredTurn() {
    this.autoPlayOpponents = false;
    this.drawCounts.clear();
    this.effectMessages?.clear();
    this.comboSelection = null;
    this.setHoveredCard(null);
    this.turnGlow.moveTo(null);
    this.startTurn(this.roundController.signal);
  }

  cancelRound() {
    this.cancelOpponentTurn();
    this.touchCard = null;
    this.touchHand?.layout(0);
    this.readyToDeal = false;
    this.dismissShieldResponse();
    this.roundController?.abort();
    this.forcedDraw = null;
    this.echoBombEffect = null;
    this.echoBombWon = false;
    this.echoRevealCard = null;
    this.roundController = null;
    this.shuffleController?.abort();
    this.shuffleController = null;
    this.shuffleFinished = null;
    this.echo.currentPlayer = null;
    this.turnGlowDeferred = false;
    this.turnGlow.moveTo(null);
    this.playInProgress = false;
    this.battleReveal = null;
    this.drawCounts.clear();
    this.effectMessages?.clear();
    this.comboSelection = null;
    this.mimicTransform = null;
    this.setHoveredCard(null);
  }

  shuffleDeck({ signal, reshuffle = true } = {}) {
    if (this.shuffleFinished) return this.shuffleFinished;
    const { deck } = this.echo;
    const { cards } = deck.drawPile;
    if (this.dealFinished) return Promise.resolve(false);
    if (cards.length < 2) return Promise.resolve(cards.length === 1);
    if (this.headless) {
      if (reshuffle) deck.shuffleCards(cards);
      if (this.onPresentation && signal)
        return this.onPresentation('shuffle', SHUFFLE_DURATION, signal, {
          count: cards.length,
        }).then(() => true);
      return Promise.resolve(true);
    }

    const controller = new AbortController();
    this.shuffleController = controller;
    deck.shuffleCards(cards);
    this.reorderCardActors(cards);
    this.shuffleFinished = this.washShuffle(controller.signal, {
      startStacked: true,
    })
      .catch(error => {
        if (!controller.signal.aborted) throw error;
        return false;
      })
      .finally(() => {
        if (this.shuffleController === controller) {
          this.shuffleController = null;
          this.shuffleFinished = null;
        }
      });
    return this.shuffleFinished;
  }

  async animateRefill(signal) {
    const { deck } = this.echo;
    const { cards } = deck.drawPile;
    for (const card of cards) this.mimicFaces.delete(card);
    this.moveActorInDrawOrder(deck.discardPile.cards.at(-1));
    if (cards.length === 1) {
      await this.moveShuffleCards(
        cards,
        [deck.drawPileCardPosition(0)],
        PLAY_DURATION,
        'easeOutCubic',
        signal
      );
    } else {
      await this.washShuffle(signal);
    }
  }

  async washShuffle(signal, { startStacked = false } = {}) {
    const { deck } = this.echo;
    const { cards, pos } = deck.drawPile;
    const stack = cards.map((_, index) => deck.drawPileCardPosition(index));
    if (startStacked) this.setShuffleCardPositions(cards, stack);

    const rotation = Math.random() * Math.PI * 2;
    await this.moveShuffleCards(
      cards,
      washPositions(cards.length, pos, rotation),
      SHUFFLE_SPREAD_MS,
      'easeOutCubic',
      signal
    );
    await this.moveShuffleCards(
      cards,
      washPositions(cards.length, pos, rotation + Math.PI / 2).reverse(),
      SHUFFLE_WASH_MS,
      'easeInOutCubic',
      signal
    );
    await this.moveShuffleCards(
      cards,
      stack,
      SHUFFLE_GATHER_MS,
      'easeInOutCubic',
      signal
    );
    return !signal?.aborted;
  }

  async moveShuffleCards(cards, positions, duration, easing, signal) {
    signal?.throwIfAborted();
    await Promise.all(
      cards.map((card, index) =>
        card.moveTo(positions[index], duration, easing)
      )
    );
    signal?.throwIfAborted();
    this.setShuffleCardPositions(cards, positions);
  }

  setShuffleCardPositions(cards, positions) {
    for (const [index, card] of cards.entries()) {
      card.setPosition(positions[index]);
      card.transform.resetMove();
    }
  }

  deal(options = {}) {
    if (this.dealFinished) return this.dealFinished;
    if (this.shuffleFinished) return Promise.resolve(false);

    this.readyToDeal = false;
    this.roundController = new AbortController();
    const { signal } = this.roundController;
    this.dealFinished = this.dealCards(options, signal).catch(error => {
      if (!signal.aborted) throw error;
    });
    return this.dealFinished;
  }

  async dealCards(
    {
      handSize = this.echo.handSize,
      dealAll = false,
      dealMethod,
      dealDuration,
    },
    signal
  ) {
    const { numPlayers, players, deck } = this.echo;
    const setup = this.roundSetup;
    const elimination = setup?.dealer != null;
    let handSizes = players.map((player, seat) =>
      setup && !setup.activeSeats.includes(seat)
        ? 0
        : Math.max(0, (setup?.handSize ?? handSize) - player.hand.cards.length)
    );
    let reservedOpening;
    if (elimination) {
      const cards = deck.drawPile.cards;
      const opener = cards.findLastIndex(canOpenRound);
      if (opener >= 0) {
        [reservedOpening] = cards.splice(opener, 1);
      }
    }
    if (dealAll) {
      const cardCount = deck.drawPile.cards.length;
      const cardsPerPlayer = Math.floor(cardCount / numPlayers);
      const extraCards = cardCount % numPlayers;
      handSizes = players.map(
        (_, index) => cardsPerPlayer + Number(index < extraCards)
      );
    }

    const method =
      dealMethod ?? (deck.random() < 0.5 ? 'batch' : 'round-robin');
    await this.echo.dealHands(handSizes, {
      method,
      duration: dealDuration,
      signal,
      order: elimination
        ? clockwiseDealOrder(setup.dealer, players.length)
        : undefined,
      onArrival: this.onPresentation
        ? duration => this.onPresentation('dealing', duration, signal)
        : undefined,
    });
    signal.throwIfAborted();

    if (reservedOpening) deck.drawPile.cards.push(reservedOpening);
    let firstSeat = elimination
      ? clockwiseSeat(
          setup.dealer,
          players.length,
          setup.activeSeats.filter(seat => !players[seat].departed)
        )
      : players.findIndex(
          player => !player.departed && player.hand.cards.length > 0
        );
    this.onEvent?.({ type: 'deal', players });
    const openingCard = this.selectOpeningCard();
    this.onEvent?.({ type: 'opening', card: openingCard });
    if (openingCard) {
      await deck.discardCard(deck.drawPile, openingCard, PLAY_DURATION, signal);
      if (this.onPresentation)
        await this.onPresentation('opening', PLAY_DURATION, signal);
    }
    signal.throwIfAborted();

    if (firstSeat != null && firstSeat !== -1 && openingCard) {
      const firstPlayer = players[firstSeat];
      switch (openingCard.type) {
        case 'skip':
        case 'draw2': {
          const name = openingCard.type === 'skip' ? 'Skip' : 'Draw Two';
          if (
            await this.tryShield(firstPlayer, name, signal, {
              incomingDraw: openingCard.type === 'draw2' ? this.rules.draw2 : 0,
            })
          ) {
            if (!firstPlayer.hand.cards.length) {
              this.finishRound(firstPlayer);
              return;
            }
          } else {
            const drawnCards =
              openingCard.type === 'draw2'
                ? await this.drawToHand(firstPlayer, this.rules.draw2, signal, {
                    reason: 'draw2',
                  })
                : [];
            if (!drawnCards.length && !this.shieldResponse) {
              signal.throwIfAborted();
              await this.showEffect(
                'SKIPPED',
                { motion: 'skip' },
                signal,
                false
              );
            }
            firstSeat = this.echo.nextSeat(firstSeat);
          }
          break;
        }
        case 'reverse':
          // The dealer is the occupied seat just before the usual first player.
          this.echo.direction = !this.echo.direction;
          firstSeat = this.echo.nextSeat(firstSeat);
          await this.showEffect(
            'REVERSED',
            { motion: 'reverse' },
            signal,
            false
          );
          break;
        case 'wild':
          await this.setCommittedWildColor(firstPlayer, undefined, signal);
          break;
      }
    }

    this.advanceTurn(signal, firstSeat === -1 ? null : firstSeat);
    if (this.shieldResponse?.selected) await this.resolveShieldResponse(signal);
  }
  selectOpeningCard() {
    const { deck } = this.echo;
    const { cards } = deck.drawPile;
    const topCard = cards.at(-1);
    if (!topCard || canOpenRound(topCard)) return topCard;

    // A shortened debugger deck may have no eligible opener.
    if (!cards.some(canOpenRound)) return undefined;

    deck.shuffleCards(cards);
    const replacement = cards.findLastIndex(canOpenRound);
    const top = cards.length - 1;
    [cards[replacement], cards[top]] = [cards[top], cards[replacement]];
    this.reorderCardActors(cards);
    this.setShuffleCardPositions(
      cards,
      cards.map((_, index) => deck.drawPileCardPosition(index))
    );
    return cards[top];
  }
  discardRun(player) {
    const card = this.echo.deck.discardPile.cards.at(-1);
    if (
      card?.type !== 'sequence' ||
      !player ||
      player !== this.activePlayer ||
      !this.roundController ||
      this.playInProgress ||
      this.pendingDraw ||
      this.isBombFinishPending ||
      this.echo.gameOver
    )
      return null;
    const hand = this.drawPlayOptions
      ? player.hand.cards.filter(next => this.drawPlayOptions.has(next))
      : player.hand.cards;
    const companions = bestCompanions(card, hand);
    return companions.length ? { card, companions } : null;
  }
  canPlayCard(player, card) {
    if (
      !card ||
      !player ||
      this.activePlayer !== player ||
      this.playInProgress ||
      this.pendingDraw ||
      this.echoSequencePending ||
      (this.drawPlayOptions && !this.drawPlayOptions.has(card)) ||
      this.echo.gameOver ||
      !player.hand.cards.includes(card)
    ) {
      return false;
    }

    if (card.type === 'bomb' && this.canCounterBomb(player)) return true;
    if (this.isBombFinishPending) return false;

    const topCard = this.echo.deck.discardPile.cards.at(-1);
    if (card.type === 'mimic')
      return this.mimicChoices(card, topCard).length > 0;
    if (card.color !== 'all' && card.type === 'sequence')
      return card.color === this.activeColor || topCard?.type === 'sequence';
    if (card.color !== 'all' && card.type === 'shield')
      return (
        !topCard ||
        card.color === this.activeColor ||
        (topCard.type === 'shield' && topCard.color !== 'all')
      );
    if (card.type === 'bomb') {
      if (!hasEnoughCompanions(card, bestCompanions(card, player.hand.cards))) {
        return false;
      }
    }
    return (
      card.color === 'all' ||
      !topCard ||
      (topCard.color === 'all'
        ? !this.wildColor || card.color === this.wildColor
        : card.color === topCard.color || card.symbol === this.matchSymbol)
    );
  }
  async playEchoBomb(player, selection) {
    const animate = this.isRunning && !this.headless;
    const manual = animate && player?.isUser;
    const bombs =
      selection ??
      (manual
        ? this.comboSelection?.bombs?.slice()
        : this.echoBombCards(player));
    if (!this.isEchoBombSelection(player, bombs)) return false;

    const before = this.debugHistory?.capture(this);
    const { signal } = this.roundController;
    const { deck } = this.echo;
    const discardIndex = bombs.indexOf(this.exposedEchoBomb);
    const fromHand = bombs.filter((_, index) => index !== discardIndex);
    const rest = player.hand.cards.filter(card => !bombs.includes(card));
    const effect = animate
      ? new EchoBombEffect(
          bombs,
          bombs.map(card => ({
            ...card.pos,
            y: card.pos.y - this.cardLiftFor(card, this.getHoverLift()),
          })),
          deck.discardPile.pos
        )
      : null;
    this.cancelOpponentTurn();
    this.dismissShieldResponse({ acceptAttack: true });
    this.playInProgress = true;
    this.echoBombEffect = effect;
    this.comboSelection = null;
    this.setHoveredCard(null);
    this.drawnCard = null;
    this.drawPlayOptions = null;
    this.wildColor = null;
    this.mimicRank = null;
    this.turnEffect = '';
    this.onTurnChange?.();

    try {
      if (effect) await effect.animate('fusion', signal);
      // Transfer the hand ingredients together. The fused face is a visual,
      // so the underlying deck still contains exactly its original cards.
      await Promise.all(
        fromHand.map(card => deck.discardCard(player.hand, card, 0, signal))
      );
      signal.throwIfAborted();
      if (this.onPresentation)
        await this.onPresentation('fusion', 1250, signal, {
          cards: bombs,
          discardIndex,
        });
      if (this.onDecision && this.isHuman(player))
        await this.onDecision({ kind: 'detonate', player, signal });
      signal.throwIfAborted();
      if (effect) {
        const ready = effect.awaitRelease(manual, signal);
        this.onTurnChange?.();
        await ready;
        signal.throwIfAborted();
        effect.setPhase('discard');
        this.onTurnChange?.();
      }
      if (this.onPresentation) {
        if (!this.isHuman(player))
          await this.onPresentation('echo-bomb-hover', 650, signal, bombs);
        await this.onPresentation('echo-bomb-slam', 420, signal, bombs);
      }
      for (const card of rest) {
        this.mimicFaces.delete(card);
        const duration = 235;
        if (!(await deck.discardCard(player.hand, card, duration, signal)))
          return false;
        if (this.onPresentation)
          await this.onPresentation('discard', duration, signal, card);
        signal.throwIfAborted();
      }
      if (effect) await effect.animate('slam', signal);
      const text = randInt(1, 20) === 1 ? 'OBLITERATE!' : 'ECHO BOMB';
      if (this.onPresentation)
        await this.onPresentation('echo-bomb-victory', 1050, signal, {
          cards: bombs,
          text,
        });
      else this.showEffect(text, { motion: 'impact' });
      if (effect) await effect.animate('shockwave', signal);
    } catch (error) {
      if (signal.aborted) return false;
      throw error;
    } finally {
      if (!signal.aborted) {
        this.playInProgress = false;
        this.echoBombEffect = null;
      }
    }

    this.echoBombWon = true;
    this.turnEffect = `${player.name} detonated the Echo Bomb.`;
    this.onEvent?.({ type: 'echoBomb', player, bombs, cards: rest });
    this.debugHistory?.record(before, {
      player: player.name,
      message: `played Echo Bomb and won the round (${rest.length} additional cards discarded).`,
    });
    this.applyCombinationEffect(ECHO_BOMB_EFFECT, player);
    return true;
  }

  applyCombinationEffect(effect, player) {
    effect(this, player);
  }

  planPlay(player, card, companions) {
    const fromDiscard =
      card?.type === 'sequence' &&
      card === this.echo.deck.discardPile.cards.at(-1);
    if (fromDiscard) {
      const run = this.discardRun(player);
      if (!run) return null;
      if (companions === undefined) companions = run.companions;
    } else if (!this.canPlayCard(player, card)) return null;

    if (this.usesCompanions(player, card)) {
      if (companions === undefined)
        companions = bestCompanions(card, player.hand.cards);
      if (
        !Array.isArray(companions) ||
        !hasEnoughCompanions(card, companions, fromDiscard) ||
        !companions.every(
          (next, index) =>
            player.hand.cards.includes(next) &&
            (!fromDiscard ||
              !this.drawPlayOptions ||
              this.drawPlayOptions.has(next)) &&
            canAddCompanion(card, companions.slice(0, index), next)
        )
      )
        return null;
    } else {
      if (companions?.length) return null;
      companions = [];
    }
    companions = [...companions];

    const singleCardWin = !fromDiscard && player.hand.cards.length === 1;
    const echoSource =
      !singleCardWin && card.type === 'echo' ? this.getEchoSource() : null;
    const bombCounter = card.type === 'bomb' && this.armedBomb;
    const effectCard =
      singleCardWin && !bombCounter ? null : (echoSource ?? card);
    const effectType = effectCard?.type;
    const chooseAfterRefresh = effectType === 'refresh';
    const replaysWild = echoSource?.color === 'all';
    const isWild =
      !singleCardWin &&
      card.color === 'all' &&
      (card.type !== 'sequence' || !companions.length);
    const assignments =
      card.type === 'sequence' && companions.some(next => next.type === 'mimic')
        ? [...sequenceAssignments(companions)]
        : [];
    let mimicRanks = [];
    if (effectType === 'mimic') {
      mimicRanks = this.mimicChoices(
        card,
        this.echo.deck.discardPile.cards.at(-1)
      );
    } else if (
      card.type === 'sequence' &&
      companions.at(-1)?.type === 'mimic'
    ) {
      mimicRanks = [...new Set(assignments.map(ranks => ranks.at(-1)))];
    }
    return {
      fromDiscard,
      companions,
      singleCardWin,
      echoSource,
      effectCard,
      effectType,
      chooseAfterRefresh,
      replaysWild,
      isWild,
      assignments,
      mimicRanks,
    };
  }

  async playCard(player, card, color, companions, chosenMimicRank) {
    const plan = this.planPlay(player, card, companions);
    if (!plan) return false;
    const {
      fromDiscard,
      singleCardWin,
      echoSource,
      effectCard,
      effectType,
      chooseAfterRefresh,
      replaysWild,
      isWild,
      assignments,
      mimicRanks,
    } = plan;
    companions = plan.companions;
    if (
      (replaysWild || chooseAfterRefresh) &&
      color !== undefined &&
      !COLORS.includes(color)
    )
      return false;
    if (
      !singleCardWin &&
      chosenMimicRank !== undefined &&
      !mimicRanks.includes(chosenMimicRank)
    )
      return false;

    const before = this.debugHistory?.capture(this);
    const { signal } = this.roundController;
    const { deck } = this.echo;
    const previousBomb = this.armedBomb;
    let multiplier = 1;
    this.cancelOpponentTurn();
    this.playInProgress = true;

    let bundle;
    let turnShield;
    let shieldBlock;
    let shieldWinner;
    let playedWildColor;
    let resolvedDrawPenalty;
    try {
      let mimicRank = singleCardWin
        ? null
        : (chosenMimicRank ?? mimicRanks[0] ?? null);
      if (player.isUser && this.isRunning && mimicRanks.length > 1) {
        const picked = await this.pickMimicRank(mimicRanks, signal);
        if (picked === null || signal.aborted) return false;
        mimicRank = picked;
      }
      const assignedRanks =
        mimicRank === null
          ? assignments[0]
          : assignments.find(ranks => ranks.at(-1) === mimicRank);
      const mimicPlays = new Map();
      if (effectType === 'mimic') mimicPlays.set(card, mimicRank);
      if (assignedRanks) {
        companions.forEach((next, index) => {
          if (next.type === 'mimic') mimicPlays.set(next, assignedRanks[index]);
        });
      }

      let usedColorPicker = false;
      if (isWild && !chooseAfterRefresh) {
        if (color === undefined) {
          if (player.isUser) {
            if (!this.isRunning) return false;
            this.setHoveredCard(null);
            usedColorPicker = true;
            color = await this.pickWildColor(signal);
          } else {
            color = chooseOpponentColor(this, player);
          }
        }
        if (signal.aborted || !COLORS.includes(color)) return false;
      }

      this.dismissShieldResponse({ acceptAttack: true });
      const leadLift = this.cardLiftFor(card, this.getHoverLift());
      this.touchCard = null;
      this.setHoveredCard(null);
      this.echoSequencePending = false;
      this.drawnCard = null;
      this.drawPlayOptions = null;
      const announceOnFlight = isWild && !chooseAfterRefresh;
      const waitForColorBanner =
        this.isRunning && ['draw7', 'shield'].includes(effectType);
      const waitForFlightBanner =
        announceOnFlight && (usedColorPicker || waitForColorBanner);
      this.wildColor = announceOnFlight ? color : null;
      this.armedBomb = null;
      this.turnEffect = '';
      this.mimicRank = mimicRank;
      if (
        effectType === 'skip' ||
        effectType === 'reverse' ||
        effectType === 'draw7' ||
        DRAW_ATTACKS.has(effectType)
      ) {
        multiplier = this.consumePowerSurge();
        if (multiplier > 1) {
          this.turnEffect = [
            this.turnEffect,
            effectType === 'reverse'
              ? 'Power Surge boosted Reverse.'
              : `Power Surge applied a ×${multiplier} boost.`,
          ]
            .filter(Boolean)
            .join(' ');
        }
      }

      bundle = fromDiscard
        ? companions
        : card.type === 'bomb'
          ? [...companions, card]
          : [card, ...companions];
      let discardDuration = bundle.length > 1 ? DRAW_DURATION : PLAY_DURATION;
      if (this.slowPlay && card.type === 'sequence' && companions.length) {
        discardDuration = SLOW_SEQUENCE_DISCARD_DURATION;
      }
      for (const played of bundle) {
        const lift = played === card ? leadLift : this.cardLiftFor(played, 0);
        if (lift) played.setPosition({ ...played.pos, y: played.pos.y - lift });
        this.comboSelection?.lifts.delete(played);
        this.mimicFaces.delete(played);
        const discard = deck.discardCard(
          player.hand,
          played,
          discardDuration,
          signal
        );
        const colorBanner =
          played === card && announceOnFlight
            ? this.announceWildColor(
                color,
                waitForFlightBanner ? signal : undefined
              )
            : undefined;
        if (
          !Object.hasOwn(EXPANSION_CARD_NAMES, card.type) &&
          !DRAW_ATTACKS.has(effectType) &&
          !waitForFlightBanner &&
          (!this.isRunning ||
            (!['skip', 'reverse'].includes(effectType) &&
              !this.waitingForTurnBanner)) &&
          player.hand.cards.length > 0
        ) {
          const { seat, direction } = this.turnAfterPlay(
            effectType,
            multiplier
          );
          this.turnGlow.moveTo(this.echo.players[seat], undefined, direction);
        }
        const [landed] = await Promise.all([discard, colorBanner]);
        if (!landed) return false;
        if (this.onPresentation)
          await this.onPresentation('discard', discardDuration, signal, played);
        signal.throwIfAborted();
        if (mimicPlays.has(played)) {
          await this.transformMimic(played, mimicPlays.get(played), signal);
        }
      }
      this.comboSelection = null;
      this.onEvent?.({
        type: 'play',
        player,
        card,
        companions,
        echoSource,
        fromDiscard,
        counter: effectType === 'bomb' && Boolean(previousBomb),
        color: isWild ? color : undefined,
        rank: mimicRank,
      });

      if (echoSource && !(await this.replayEcho(echoSource, signal))) {
        return false;
      }
      if (echoSource)
        await this.showEffect('ECHO', { motion: 'echo' }, signal, false);
      if (replaysWild && !chooseAfterRefresh)
        await this.setCommittedWildColor(
          player,
          color,
          signal,
          waitForColorBanner
        );
      playedWildColor = this.wildColor;
      if (effectCard) {
        const expansion = await this.resolveExpansionEffect(
          player,
          effectCard,
          previousBomb,
          companions.length,
          signal,
          multiplier
        );
        if (expansion?.blockedBy) shieldBlock = expansion;
        shieldWinner = expansion?.winner;
      }
      signal.throwIfAborted();
      if (effectType === 'draw7') {
        turnShield = shieldBlock?.blockedBy;
      } else if (!shieldBlock && player.hand.cards.length) {
        const response = await this.resolveTurnShield(
          player,
          effectType,
          multiplier,
          signal
        );
        signal.throwIfAborted();
        turnShield = response?.blockedBy;
        if (turnShield) shieldBlock = response;
        resolvedDrawPenalty = response?.drawPenalty;
      }
      if (shieldBlock) {
        const { recipient, winner } = await this.resolveShieldChain(
          player,
          shieldBlock.blockedBy,
          signal,
          shieldBlock.drawCount,
          shieldBlock.incomingDraw
        );
        if (recipient !== player) turnShield = null;
        shieldWinner = winner;
      }
      if (chooseAfterRefresh && deck.discardPile.cards.at(-1) === effectCard) {
        await this.setCommittedWildColor(player, color, signal);
        playedWildColor = this.wildColor;
      }
      if (echoSource) {
        const name =
          effectType === 'shield' && effectCard.color === 'all'
            ? ECHO_SHIELD_NAME
            : (STANDARD_ACTION_NAMES[effectType] ??
              EXPANSION_CARD_NAMES[effectType]);
        this.turnEffect = [`Echo copied ${name}.`, this.turnEffect]
          .filter(Boolean)
          .join(' ');
      }
    } catch (error) {
      if (signal.aborted) return false;
      throw error;
    } finally {
      if (!signal.aborted) {
        this.pendingDraw = 0;
        this.playInProgress = false;
      }
    }

    const turn = this.turnAfterPlay(effectType, multiplier);
    const { direction } = turn;
    let seat = turn.seat;
    if (turnShield) seat = this.echo.players.indexOf(turnShield);
    const nextPlayer = this.echo.players[seat];
    const canCounterFinish =
      !singleCardWin &&
      this.isBombFinishPending &&
      nextPlayer?.hand.cards.some(next => next.type === 'bomb');
    let winner = shieldWinner ?? null;
    if (!winner && !player.hand.cards.length && !canCounterFinish)
      winner = player;
    this.echoSequencePending =
      !winner &&
      echoSource?.type === 'sequence' &&
      Boolean(this.discardRun(player));
    this.opponentMemory.observePlay(player, bundle, playedWildColor);
    this.debugHistory?.record(before, {
      player: player.name,
      cards: bundle,
      wildColor: playedWildColor,
      mimicRank: this.mimicRank,
      effect: this.turnEffect,
      penalty: resolvedDrawPenalty?.count,
      target: resolvedDrawPenalty?.player.name ?? nextPlayer?.name,
      won: winner === player,
      powerSurgeExpired:
        !winner &&
        !this.echoSequencePending &&
        Boolean(nextPlayer) &&
        this.powerSurge?.turnsRemaining === 1,
    });
    if (winner) {
      this.finishRound(winner);
    } else if (this.echoSequencePending) {
      this.startTurn(signal);
    } else {
      this.echo.direction = direction;
      this.advanceTurn(signal, seat);
      if (this.shieldResponse?.selected)
        await this.resolveShieldResponse(signal);
    }
    return true;
  }
  async transformMimic(card, rank, signal) {
    if (this.isRunning || this.onPresentation)
      await this.showEffect('MIMIC', { motion: 'refresh' }, signal);
    if (this.onPresentation)
      await this.onPresentation('mimic', MIMIC_TRANSFORM_DURATION, signal, {
        rank,
      });
    if (this.isRunning) await this.animateMimic(card, rank, signal);
    else this.mimicFaces.set(card, rank);
  }

  async animateMimic(card, rank, signal) {
    signal.throwIfAborted();
    const effect = { card, rank, start: performance.now() };
    this.mimicTransform = effect;
    try {
      await delay(MIMIC_TRANSFORM_DURATION);
      signal.throwIfAborted();
      if (this.mimicTransform === effect) this.mimicFaces.set(card, rank);
    } finally {
      if (this.mimicTransform === effect) this.mimicTransform = null;
    }
  }
  async setCommittedWildColor(player, color, signal, waitForBanner = false) {
    const needsPicker = color == null && player.isUser && this.isRunning;
    let selected = color;
    if (selected == null && this.onDecision && this.isHuman(player))
      selected = await this.onDecision({ kind: 'color', player, signal });
    selected ??= needsPicker
      ? await this.pickWildColor(signal, { required: true })
      : chooseOpponentColor(this, player);
    signal.throwIfAborted();
    if (!COLORS.includes(selected)) return;
    this.wildColor = selected;
    await this.announceWildColor(
      selected,
      this.onPresentation || needsPicker || waitForBanner ? signal : undefined
    );
  }
  pickMimicRank(ranks, signal) {
    return chooseMimicRank(ranks, signal);
  }
  async pickWildColor(signal, options) {
    if (this.effectMessages?.isPlaying)
      await this.effectMessages.waitForQueuedMessages(signal);
    return chooseWildColor(signal, options);
  }
  announceWildColor(color, waitSignal) {
    const style = {
      motion: 'pulse',
      color: WILD_COLOR_SWATCHES[color],
    };
    return this.showEffect(color.toUpperCase(), style, waitSignal);
  }

  announceRoundWinner(name, signal) {
    return this.showEffect(
      (name + ' wins!').toUpperCase(),
      { motion: 'victory', color: '#f8d47f', duration: 2750 },
      signal
    );
  }

  showEffect(text, style, signal, waitLocally = true) {
    if (signal && this.onPresentation)
      return this.onPresentation(
        'banner',
        style?.duration ?? EFFECT_DURATION,
        signal,
        { text, style }
      );
    if (signal && waitLocally && this.isRunning)
      return this.effectMessages?.showAndWait(text, style, signal);
    this.onEffect?.(text, style);
    return this.effectMessages?.show(text, style);
  }
  openShieldResponse(offer, signal) {
    const { cards, attack } = offer;
    const controls = showShieldResponse(this.canvas, cards, attack, signal);
    const response = {
      offer,
      controls,
      startedAt: performance.now(),
      selected: null,
    };
    this.setHoveredCard(null);
    this.shieldResponse = response;
    return response;
  }
  offerShieldResponse(offer, signal) {
    const response = this.openShieldResponse(offer, signal);
    response.controls.choice
      .then(async shield => {
        if (this.shieldResponse !== response || signal.aborted) return;
        if (!shield) {
          this.dismissShieldResponse({ acceptAttack: true });
          if (this.activePlayer && !this.playInProgress) this.startTurn(signal);
        } else {
          response.selected = shield;
          if (this.activePlayer && !this.playInProgress) {
            await this.resolveShieldResponse(signal);
          }
        }
      })
      .catch(console.error);
  }
  dismissShieldResponse({ acceptAttack = false } = {}) {
    const response = this.shieldResponse;
    this.shieldResponse = null;
    response?.controls.dismiss();
    if (acceptAttack && response) {
      if (response.offer.attack === 'Skip')
        this.showEffect('SKIPPED', { motion: 'skip' });
      if (response.offer.attack === 'Reverse')
        this.showEffect('REVERSED', { motion: 'reverse' });
    }
  }
  async resolveShieldResponse(signal) {
    const response = this.shieldResponse;
    const card = response?.selected;
    if (!card) return false;

    const { attacker, defender, attack, echoSource } = response.offer;
    const replay = card.type === 'echo' ? echoSource : null;
    const before = this.debugHistory?.capture(this);
    if (
      !defender.hand.cards.includes(card) ||
      (replay && !this.echo.deck.discardPile.cards.includes(replay))
    ) {
      this.dismissShieldResponse({ acceptAttack: true });
      this.startTurn(signal);
      return false;
    }

    this.cancelOpponentTurn();
    this.playInProgress = true;
    let winner;
    let recipient = attacker;
    try {
      if (!(await this.commitShield(defender, card, attack, signal, replay)))
        return false;
      if (attacker) {
        ({ recipient, winner } = await this.resolveShieldChain(
          attacker,
          defender,
          signal
        ));
      } else if (!defender.hand.cards.length) {
        winner = defender;
      }
      signal.throwIfAborted();
    } catch (error) {
      if (signal.aborted) return false;
      throw error;
    } finally {
      if (!signal.aborted) this.playInProgress = false;
    }

    this.debugHistory?.record(before, {
      player: defender.name,
      cards: [card],
      effect: this.turnEffect,
      won: winner === defender,
    });
    if (winner) {
      this.finishRound(winner);
    } else if (recipient === defender) {
      // The original skip stands. The turn was already advanced while offering the block.
      this.startTurn(signal);
    } else {
      this.advanceTurn(signal, this.echo.players.indexOf(defender));
    }
    return true;
  }
  async tryShield(
    defender,
    attack,
    signal,
    {
      attacker = null,
      candidates = defender.hand.cards,
      defer = false,
      incomingDraw = 0,
    } = {}
  ) {
    if (defender.departed) return false;
    const color = this.activeColor;
    const shields = candidates.filter(card => card.type === 'shield');
    const shieldColors =
      attack === SHIELD_COUNTER
        ? [color, ...COLORS.filter(other => other !== color)]
        : [color];
    const coloredShields = shieldColors.map(shieldColor =>
      shields.find(card => card.color === shieldColor)
    );
    const echoShield = shields.find(card => card.color === 'all');
    const matchingEcho = candidates.find(
      card => card.type === 'echo' && card.color === color
    );
    // The incoming attack is already resolving when the defender plays Echo.
    const echoSource = matchingEcho
      ? this.getEchoSource(this.echo.deck.discardPile.cards.at(-1))
      : null;
    const echo =
      echoSource?.type === 'shield' &&
      (echoSource.color === color || echoSource.color === 'all')
        ? matchingEcho
        : null;
    const cards = [...coloredShields, echoShield, echo].filter(Boolean);
    let [shield] = cards;
    if (!shield) return false;
    if (!this.isHuman(defender)) {
      if (defender.difficulty === 'dumb') return false;
      if (
        defender.difficulty === 'demolition' &&
        declineDemolitionShield(this, defender, incomingDraw)
      )
        return false;
      if (
        defender.difficulty === 'strategist' &&
        attack === 'Wild Battle' &&
        defender.hand.cards.length > 1
      ) {
        const attackerSize = this.activePlayer?.hand.cards.length ?? 0;
        const average = this.opponentMemory.unseen(
          defender.hand.cards,
          this.echo.deck.publicDiscards
        ).meanPoints;
        // Keep the Shield when accepting Battle is likely to hurt the challenger.
        if (numberTotal(defender.hand.cards) > attackerSize * average + 3)
          return false;
      }
    }

    if (this.onDecision && this.isHuman(defender)) {
      shield = await this.onDecision({
        kind: 'shield',
        player: defender,
        cards,
        attack,
        signal,
      });
      signal.throwIfAborted();
      if (!shield || defender.departed) return false;
    } else if (defender.isUser && this.isRunning) {
      const offer = {
        defender,
        attacker,
        attack,
        cards,
        echoSource,
      };
      if (defer) {
        this.offerShieldResponse(offer, signal);
        return false;
      }
      if (attack === TRAP_ATTACK)
        await this.effectMessages?.waitForQueuedMessages(signal);
      const response = this.openShieldResponse(offer, signal);
      shield = await response.controls.choice;
      signal.throwIfAborted();
      if (this.shieldResponse !== response) return false;
      if (!shield) {
        this.dismissShieldResponse();
        return null; // The player chose to take the effect.
      }
    }
    const replay = shield.type === 'echo' ? echoSource : null;
    return this.commitShield(defender, shield, attack, signal, replay);
  }
  async commitShield(defender, card, attack, signal, echoSource) {
    const { deck } = this.echo;
    if (card === this.shieldResponse?.controls.card)
      card.setPosition({
        ...card.pos,
        y: card.pos.y - this.shieldLift(),
      });
    this.dismissShieldResponse();
    if (!(await deck.discardCard(defender.hand, card, PLAY_DURATION, signal)))
      return false;
    signal.throwIfAborted();
    if (this.onPresentation)
      await this.onPresentation('shield', PLAY_DURATION, signal, defender);
    if (echoSource) {
      if (!(await this.replayEcho(echoSource, signal))) return false;
      await this.showEffect('ECHO', { motion: 'echo' }, signal, false);
    }
    const shield = echoSource ?? card;
    const wild = shield.color === 'all';
    this.wildColor = null;
    if (wild) await this.setCommittedWildColor(defender, undefined, signal);
    this.opponentMemory.observePlay(defender, [card], this.wildColor);
    this.onEvent?.({ type: 'shield', player: defender, card, attack });
    const name = wild ? ECHO_SHIELD_NAME : `${shield.color} Shield`;
    const method = echoSource
      ? `by replaying ${name} with Echo`
      : `with ${wild ? 'an' : 'a'} ${name}`;
    const colorChoice = wild ? ` and chose ${this.wildColor}` : '';
    let response = `blocked ${attack}`;
    if (attack === SHIELD_COUNTER) response = 'countered the Shield';
    if (attack === TRAP_ATTACK) response = 'defused the Trap';
    this.turnEffect = [
      this.turnEffect,
      `${defender.name} ${response} ${method}${colorChoice}.`,
    ]
      .filter(Boolean)
      .join(' ');
    const banner =
      attack === SHIELD_COUNTER
        ? 'COUNTERED'
        : attack === BOMB_DETONATION || attack === TRAP_ATTACK
          ? 'DEFUSED'
          : 'BLOCKED';
    await this.showEffect(banner, undefined, signal);
    if (attack === 'Reverse')
      this.showEffect('REVERSED', { motion: 'reverse' });
    return true;
  }
  async resolveShieldChain(
    attacker,
    defender,
    signal,
    drawCount = 1,
    incomingDraw = drawCount
  ) {
    let recipient = attacker;
    let blocker = defender;
    while (
      await this.tryShield(recipient, SHIELD_COUNTER, signal, {
        attacker: blocker,
        incomingDraw,
      })
    ) {
      [recipient, blocker] = [blocker, recipient];
    }
    await this.drawShieldRetaliation(recipient, signal, drawCount);
    const winner = [blocker, recipient].find(
      player => !player.departed && !player.hand.cards.length
    );
    return { recipient, winner };
  }
  shieldDrawCount(penalty) {
    return penalty
      ? Math.min(this.limitDraw(penalty), this.echo.deck.drawableCount)
      : 1;
  }
  async drawShieldRetaliation(attacker, signal, drawCount = 1) {
    const drawnCards = await this.drawToHand(attacker, drawCount, signal, {
      reason: 'shield',
    });
    const count = drawnCards.length;
    if (count > 0)
      this.turnEffect += ` ${attacker.name} drew ${count === 1 ? 'one' : count}.`;
    await this.resolveTrapDraw(attacker, drawnCards, signal);
    signal.throwIfAborted();
  }
  async resolveTurnShield(player, type, multiplier, signal) {
    const next = this.echo.nextPlayer;
    const { players } = this.echo;
    if (DRAW_ATTACKS.has(type)) {
      const target = players[next];
      if (!target || target === player) return null;
      const name = STANDARD_ACTION_NAMES[type];
      const penalty = this.rules[type] * multiplier;
      const drawCount = this.shieldDrawCount(penalty);
      const blocked = await this.tryShield(target, name, signal, {
        incomingDraw: penalty,
      });
      if (blocked) return { blockedBy: target, drawCount };
      this.pendingDraw = drawCount;
      const drawnCards = await this.drawToHand(target, penalty, signal, {
        reason: type,
      });
      const count = drawnCards.length;
      if (!count) this.showEffect('SKIPPED', { motion: 'skip' });
      this.turnEffect = [
        this.turnEffect,
        count
          ? `${target.name} drew ${count} from ${name} and was skipped.`
          : `${target.name} was skipped by ${name}.`,
      ]
        .filter(Boolean)
        .join(' ');
      await this.resolveTrapDraw(target, drawnCards, signal);
      return { drawPenalty: { player: target, count } };
    } else if (type === 'reverse') {
      const { currentPlayer } = this.echo;
      const { seat, direction } = this.turnAfterPlay(type, multiplier);
      if (seat === currentPlayer) {
        const target = players[this.echo.nextSeat(currentPlayer, direction)];
        if (
          target &&
          target !== player &&
          (await this.tryShield(target, 'Reverse', signal, {
            attacker: player,
            defer: true,
          }))
        )
          return { blockedBy: target };
      }
      if (!this.shieldResponse)
        await this.showEffect('REVERSED', { motion: 'reverse' }, signal, false);
    } else if (type === 'skip') {
      let seat = next;
      for (let skipped = 0; skipped < multiplier; skipped++) {
        const target = players[seat];
        if (!target || target === player) break;
        const following = this.echo.nextSeat(seat);
        // An open Shield prompt can only outlive the Skip if no target follows it.
        const lastTarget =
          skipped + 1 === multiplier ||
          following === null ||
          following === this.echo.currentPlayer;
        if (
          await this.tryShield(target, 'Skip', signal, {
            attacker: player,
            defer: lastTarget,
          })
        )
          return { blockedBy: target };
        seat = following;
      }
      if (!this.shieldResponse && next !== this.echo.currentPlayer)
        await this.showEffect('SKIPPED', { motion: 'skip' }, signal, false);
    }
    return null;
  }
  async replayEcho(source, signal) {
    const { deck } = this.echo;
    const pile = deck.discardPile;
    if (this.onPresentation)
      await this.onPresentation(
        'echo-reveal',
        ECHO_REVEAL_DURATION,
        signal,
        source
      );
    if (this.isRunning) await this.revealEchoCard(source, signal);
    const landed = await deck.discardCard(
      pile,
      source,
      this.isRunning ? ECHO_LAND_DURATION : 0,
      signal,
      ECHO_EASING
    );
    this.echoRevealCard = null;
    if (landed && this.onPresentation)
      await this.onPresentation(
        'echo-land',
        ECHO_LAND_DURATION + ECHO_HOLD_DURATION,
        signal,
        {
          flightMs: ECHO_LAND_DURATION,
        }
      );
    if (landed && this.isRunning) await delay(ECHO_HOLD_DURATION);
    signal.throwIfAborted();
    return landed;
  }
  async revealEchoCard(card, signal) {
    signal.throwIfAborted();
    this.moveActorInDrawOrder(card);
    this.echoRevealCard = card;
    const { x, y } = this.echo.deck.discardPile.pos;
    const position = { x: x + 88, y: y - 24, theta: 12 };
    await card.moveTo(position, ECHO_REVEAL_DURATION, ECHO_EASING);
    signal.throwIfAborted();
    card.setPosition(position);
    card.transform.resetMove();
  }

  async resolveFullSequence(player, signal) {
    await this.showEffect(
      'FULL SEQUENCE',
      {
        motion: 'impact',
        color: '#f8d47f',
      },
      signal,
      false
    );
    this.turnEffect = `${player.name} played a Full Sequence.`;
    const { currentPlayer, direction, players } = this.echo;
    const matchState = this.roundSetup?.publicState;
    if (
      !player.hand.cards.length &&
      !player.departed &&
      matchState?.standings.every(
        ({ seat, eliminated, points }) =>
          seat === currentPlayer ||
          eliminated ||
          players[seat].departed ||
          handPoints(players[seat].hand.cards, matchState.rules) >= points
      )
    )
      return;

    const opponents = clockwiseDealOrder(currentPlayer, players.length).slice(
      0,
      -1
    );
    if (!direction) opponents.reverse();
    for (const seat of opponents) {
      const target = players[seat];
      if (!target.hand.cards.length) continue;
      const drawnCards = await this.drawToHand(
        target,
        this.rules.fullSequencePenalty,
        signal,
        { reason: 'sequence' }
      );
      if (drawnCards.length)
        this.turnEffect += ` ${target.name} drew ${drawnCards.length}.`;
      await this.resolveTrapDraw(target, drawnCards, signal);
    }
  }
  async resolveExpansionEffect(
    player,
    card,
    previousBomb,
    companionCount,
    signal,
    multiplier
  ) {
    const { players, nextPlayer } = this.echo;
    const opponent = players[nextPlayer];
    const draw = (target, count) =>
      this.drawToHand(target, count, signal, { reason: card.type });

    switch (card.type) {
      case 'sequence':
        if (companionCount === NUMBER_RANKS.length)
          await this.resolveFullSequence(player, signal);
        else if (companionCount)
          this.showEffect('SEQUENCE', { motion: 'sequence' });
        break;
      case 'bomb': {
        if (previousBomb) {
          const { player: bomber, penalty } = previousBomb;
          const prefix = `${player.name} detonated ${bomber.name}’s Bomb.`;
          const boostedPenalty = penalty * (this.powerSurge?.multiplier ?? 1);
          const drawCount = this.shieldDrawCount(boostedPenalty);
          const blocked =
            bomber !== player &&
            (await this.tryShield(bomber, BOMB_DETONATION, signal, {
              incomingDraw: boostedPenalty,
            }));
          this.consumePowerSurge();
          if (blocked) return { blockedBy: bomber, drawCount };
          await this.showEffect(
            'DETONATED',
            { motion: 'impact' },
            signal,
            false
          );
          const drawnCards = await draw(bomber, boostedPenalty);
          signal.throwIfAborted();
          this.turnEffect = `${prefix} ${bomber.name} drew ${drawnCards.length}.`;
          if (await this.resolveTrapDraw(bomber, drawnCards, signal)) {
            return { winner: bomber.hand.cards.length ? null : bomber };
          }
        } else {
          this.showEffect('BOMB ARMED', { motion: 'pulse' });
        }
        this.armedBomb = {
          player,
          penalty: bombDrawPenalty(companionCount, this.rules.bombPerFuel),
        };
        break;
      }
      case 'battle': {
        if (!opponent || opponent === player) break;
        if (this.isRunning || this.onPresentation)
          await this.showEffect('BATTLE', { motion: 'battle' }, signal);
        const own = numberTotal(player.hand.cards);
        const other = numberTotal(opponent.hand.cards);
        const incomingDraw =
          this.rules.battlePenalty * (this.powerSurge?.multiplier ?? 1);
        const drawCount = this.shieldDrawCount(own > other ? incomingDraw : 0);
        // The Shield decision happens before either Battle total is revealed.
        if (
          await this.tryShield(opponent, 'Wild Battle', signal, {
            incomingDraw,
          })
        ) {
          this.consumePowerSurge();
          return { blockedBy: opponent, drawCount, incomingDraw };
        }
        const score = `Battle (${player.name} ${own}, ${opponent.name} ${other}).`;
        const loser = own === other ? null : own < other ? player : opponent;
        const reveal = {
          totals: [
            { player, total: own },
            { player: opponent, total: other },
          ],
          loser,
        };
        if (this.onPresentation)
          await this.onPresentation(
            'battle-totals',
            BATTLE_REVEAL_DURATION,
            signal,
            reveal
          );
        if (this.isRunning) {
          await this.revealBattleTotals(reveal, signal);
        } else if (!this.onPresentation) {
          this.showEffect('BATTLE', { motion: 'battle' });
        }
        if (!loser) {
          this.turnEffect = `${score} Tie.`;
          break;
        }
        const drawnCards = await draw(
          loser,
          this.rules.battlePenalty * this.consumePowerSurge()
        );
        signal.throwIfAborted();
        this.turnEffect = `${score} ${loser.name} drew ${drawnCards.length}.`;
        await this.resolveTrapDraw(loser, drawnCards, signal);
        break;
      }
      case 'refresh': {
        await this.showEffect('HAND REFRESH', { motion: 'refresh' }, signal);
        const returned = this.onEvent ? [...player.hand.cards] : null;
        const count = await this.drawWithCount(player, onDrawStart =>
          this.echo.deck.refreshHand(
            player.hand,
            DRAW_DURATION,
            signal,
            onDrawStart,
            this.onPresentation &&
              (() =>
                this.onPresentation(
                  'refresh-discard',
                  DRAW_DURATION,
                  signal,
                  player
                ))
          )
        );
        signal.throwIfAborted();
        if (returned)
          this.onEvent({
            type: 'refresh',
            player,
            returned,
            cards: [...player.hand.cards],
          });
        this.opponentMemory.weakness.delete(player);
        this.turnEffect = `${player.name} refreshed ${count} cards.`;
        if (count && this.onPresentation)
          await this.onPresentation('draw', count * DRAW_DURATION, signal);
        await this.resolveTrapDraw(player, player.hand.cards, signal, true);
        break;
      }
      case 'draw7': {
        if (!opponent || opponent === player) break;
        const needed = Math.max(
          0,
          this.rules.drawTarget - opponent.hand.cards.length
        );
        const penalty = needed * multiplier;
        const drawCount = this.shieldDrawCount(penalty);
        if (
          await this.tryShield(opponent, 'Draw to Seven', signal, {
            incomingDraw: penalty,
          })
        )
          return { blockedBy: opponent, drawCount };
        const drawnCards = await draw(opponent, penalty);
        signal.throwIfAborted();
        const count = drawnCards.length;
        this.turnEffect = [
          this.turnEffect,
          count
            ? `${opponent.name} drew ${count} from Draw to Seven. ${opponent.name} was skipped.`
            : `${opponent.name} was skipped by Draw to Seven.`,
        ]
          .filter(Boolean)
          .join(' ');
        await this.resolveTrapDraw(opponent, drawnCards, signal);
        break;
      }
      case 'trap':
        this.showEffect('TRAP SET', {
          motion: 'hop',
          color: '#ffd184',
        });
        this.onEvent?.({
          type: 'trap',
          outcome: this.trap ? 'reset' : 'started',
        });
        this.trap = this.rules.trapCountdown;
        break;
      case 'shield':
        if (this.trap === 1) {
          this.trap = 0;
          this.onEvent?.({ type: 'trap', outcome: 'defused' });
          this.turnEffect = `${player.name} defused the Trap with a Shield.`;
          this.showEffect('DEFUSED', { motion: 'refresh' });
        }
        break;
      case 'powerSurge': {
        const previous = this.powerSurge;
        const multiplier = nextSurgeMultiplier(previous?.multiplier, this.rules);
        this.powerSurge = { owner: player, multiplier, turnsRemaining: null };
        this.showEffect(`POWER SURGE ×${multiplier}`, {
          motion: 'pulse',
          color: '#ffd966',
        });
        this.onEvent?.({
          type: 'surge',
          outcome: previous ? 'stacked' : 'started',
          multiplier,
          player,
          color: card.color,
        });
        this.turnEffect = previous
          ? `Power Surge stacked to ×${multiplier} and refreshed its duration.`
          : `Power Surge is now ×${multiplier}.`;
        break;
      }
    }
  }
  async revealBattleTotals(reveal, signal) {
    this.battleReveal = reveal;
    try {
      await delay(BATTLE_REVEAL_DURATION);
    } finally {
      if (this.battleReveal === reveal) this.battleReveal = null;
    }
    signal.throwIfAborted();
  }
  consumePowerSurge() {
    const multiplier = this.powerSurge?.multiplier ?? 1;
    if (this.powerSurge)
      this.onEvent?.({ type: 'surge', outcome: 'spent', multiplier });
    this.powerSurge = null;
    return multiplier;
  }
  async drawWithCount(player, draw) {
    if (this.headless) return draw();
    let badge;
    try {
      return await draw(count => {
        badge = { count, fadeStart: null };
        this.drawCounts.set(player, badge);
      });
    } finally {
      if (badge) badge.fadeStart = performance.now();
    }
  }
  limitDraw(count, alreadyDrawn = 0) {
    return Math.min(
      count,
      Math.max(0, (this.rules.maxDraw ?? Infinity) - alreadyDrawn)
    );
  }
  async waitForForcedDraw(player, count, signal) {
    signal.throwIfAborted();
    if (this.onDecision && this.isHuman(player)) {
      await this.onDecision({ kind: 'forced-draw', player, count, signal });
      signal.throwIfAborted();
      return;
    }
    if (!this.isRunning || !player.isUser) return;

    let confirm;
    const clicked = new Promise(resolve => {
      confirm = resolve;
    });
    const request = { player, count, confirm };
    this.forcedDraw = request;
    signal.addEventListener('abort', confirm, { once: true });
    try {
      this.onTurnChange?.();
      await clicked;
      signal.throwIfAborted();
    } finally {
      signal.removeEventListener('abort', confirm);
      if (this.forcedDraw === request) this.forcedDraw = null;
    }
  }
  confirmForcedDraw(player) {
    const request = this.forcedDraw;
    if (!request || request.player !== player) return false;
    this.forcedDraw = null;
    request.confirm();
    return true;
  }
  async drawToHand(player, count, signal, { alreadyDrawn = 0, reason } = {}) {
    const before = new Set(player.hand.cards);
    const { deck } = this.echo;
    const drawCount = Math.min(
      this.limitDraw(count, alreadyDrawn),
      deck.drawableCount
    );
    if (reason !== 'turn' && drawCount) {
      await this.showEffect(`DRAW ${drawCount}`, undefined, signal);
      await this.waitForForcedDraw(player, drawCount, signal);
    } else if (this.isRunning && this.effectMessages?.isPlaying) {
      await this.effectMessages.waitForQueuedMessages(signal);
    }
    const stockBefore = deck.drawPile.cards.length;
    const drawn = await this.drawWithCount(player, onDrawStart =>
      deck.drawCards(
        player.hand,
        drawCount,
        DRAW_DURATION,
        signal,
        onDrawStart,
        true
      )
    );
    signal.throwIfAborted();
    this.opponentMemory.observeDraw(player, drawn);
    const cards = player.hand.cards.filter(card => !before.has(card));
    if (player.isUser) this.touchHand?.reveal(cards.at(-1), player.hand.cards);
    if (drawn)
      this.onEvent?.({
        type: 'draw',
        player,
        reason,
        before: before.size,
        drawn,
        cards,
        refill: drawn > stockBefore,
        combined: alreadyDrawn,
      });
    if (drawn && this.onPresentation)
      await this.onPresentation('draw', drawn * DRAW_DURATION, signal);
    return cards;
  }
  async resolveTrapDraw(player, drawnCards, signal, exchanged = false) {
    if (!drawnCards.length || this.trap <= 0 || --this.trap !== 0) return false;

    const multiplier = this.consumePowerSurge();
    await this.showEffect(
      'TRIPPED',
      {
        motion: 'impact',
        color: '#ffd184',
      },
      signal,
      false
    );
    const shields = drawnCards.filter(card => card.type === 'shield');
    const alreadyDrawn = exchanged ? 0 : drawnCards.length;
    if (
      shields.length &&
      (await this.tryShield(player, TRAP_ATTACK, signal, {
        candidates: shields,
        incomingDraw: this.limitDraw(
          this.rules.trapPenalty * multiplier,
          alreadyDrawn
        ),
      }))
    ) {
      this.armedBomb = null;
      this.onEvent?.({ type: 'trap', outcome: 'defused' });
      return true;
    }

    const penalty = await this.drawToHand(
      player,
      this.rules.trapPenalty * multiplier,
      signal,
      {
        alreadyDrawn,
        reason: 'trap',
      }
    );
    this.onEvent?.({ type: 'trap', outcome: 'tripped' });
    const boost = multiplier > 1 ? ` with Power Surge ×${multiplier}` : '';
    this.turnEffect = [
      this.turnEffect,
      `${player.name} tripped the Trap and had to draw ${penalty.length}${boost}.`,
    ]
      .filter(Boolean)
      .join(' ');
    return false;
  }
  finishRound(winner, reason = 'empty-hand') {
    if (this.echo.gameOver) return;
    if (winner.departed) {
      this.advanceTurn(this.roundController.signal);
      return;
    }
    this.dismissShieldResponse();
    this.armedBomb = null;
    this.echo.winner = winner;
    this.echo.gameOver = true;
    this.echo.currentPlayer = null;
    this.cancelOpponentTurn();
    this.turnGlowDeferred = false;
    this.turnGlow.moveTo(null);
    this.onEvent?.({ type: 'roundWon', player: winner });
    this.onRoundEnd?.({
      roundId: this.matchRoundId,
      winnerSeat: this.echo.players.indexOf(winner),
      reason,
      hands: this.echo.players.map(player => [...player.hand.cards]),
    });
    this.onTurnChange?.();
  }
  turnAfterPlay(type, multiplier = 1) {
    const { currentPlayer, direction, players } = this.echo;
    const reverse = type === 'reverse';
    const nextDirection = reverse ? !direction : direction;
    const occupied = players.filter(
      player => !player.departed && player.hand.cards.length > 0
    ).length;
    if (reverse && (multiplier > 1 || occupied === 2))
      return { direction: nextDirection, seat: currentPlayer };

    let seat = this.echo.nextSeat(currentPlayer, nextDirection);
    const skips =
      type === 'skip'
        ? Math.min(multiplier, occupied - 1)
        : Number(DRAW_ATTACKS.has(type) || type === 'draw7');
    for (let skipped = 0; skipped < skips; skipped++) {
      seat = this.echo.nextSeat(seat, nextDirection);
    }

    return {
      direction: nextDirection,
      seat,
    };
  }
  drawCountFor(player) {
    if (this.forcedDraw)
      return this.forcedDraw.player === player ? this.forcedDraw.count : 0;
    if (
      !player ||
      this.activePlayer !== player ||
      this.playInProgress ||
      this.isBombFinishPending ||
      this.echoSequencePending ||
      this.drawnCard
    )
      return 0;
    return this.canPlayEchoBomb(player) ||
      player.hand.cards.some(card => this.canPlayCard(player, card)) ||
      this.discardRun(player)
      ? 0
      : 1;
  }
  canDraw(player) {
    if (this.forcedDraw) return this.forcedDraw.player === player;
    return Boolean(
      player &&
      this.activePlayer === player &&
      !this.playInProgress &&
      !this.comboSelection &&
      (this.isBombFinishPending ||
        this.echoSequencePending ||
        this.drawnCard ||
        this.echo.deck.drawableCount ||
        this.drawCountFor(player))
    );
  }
  async drawCards(player) {
    if (this.forcedDraw) return this.confirmForcedDraw(player);
    if (!this.canDraw(player)) return false;
    const before = this.debugHistory?.capture(this);
    if (this.isBombFinishPending) {
      this.debugHistory?.record(before, {
        player: player.name,
        message: `let ${this.pendingBomb.name}’s Bomb win.`,
      });
      this.finishRound(this.pendingBomb);
      return true;
    }

    const { signal } = this.roundController;
    if (this.drawnCard || this.echoSequencePending) {
      if (this.drawnCard)
        this.opponentMemory.observePass(player, this.activeColor);
      this.onEvent?.({ type: 'pass', player });
      this.debugHistory?.record(before, {
        player: player.name,
        message: 'passed.',
      });
      this.advanceTurn(signal);
      return true;
    }

    const alreadyHadEchoBomb = this.canPlayEchoBomb(player);
    const originalHand = new Set(player.hand.cards);
    this.cancelOpponentTurn();
    this.playInProgress = true;
    this.setHoveredCard(null);
    this.turnEffect = '';

    let count;
    let drawnCard;
    let blockedTrap;
    try {
      const drawnCards = await this.drawToHand(player, 1, signal, {
        reason: 'turn',
      });
      count = drawnCards.length;
      [drawnCard] = drawnCards;
      blockedTrap = await this.resolveTrapDraw(player, drawnCards, signal);
      signal.throwIfAborted();
    } catch (error) {
      if (signal.aborted) return false;
      throw error;
    } finally {
      if (!signal.aborted) this.playInProgress = false;
    }

    this.debugHistory?.record(before, {
      player: player.name,
      message: [
        count ? `drew ${count} ${count === 1 ? 'card' : 'cards'}.` : 'passed.',
        this.turnEffect,
      ]
        .filter(Boolean)
        .join(' '),
    });
    this.pendingDraw = 0;
    if (blockedTrap) {
      if (!player.hand.cards.length) this.finishRound(player);
      else this.advanceTurn(signal);
      return true;
    }
    this.drawnCard = drawnCard ?? null;
    if (drawnCard) {
      originalHand.add(drawnCard);
      this.drawPlayOptions = originalHand;
    }
    const completedEchoBomb =
      !alreadyHadEchoBomb &&
      drawnCard?.type === 'bomb' &&
      this.canPlayEchoBomb(player);
    if (
      this.shieldResponse?.selected &&
      (await this.resolveShieldResponse(signal))
    )
      return true;
    const top = this.echo.deck.discardPile.cards.at(-1);
    const drawnRun =
      drawnCard &&
      top?.type === 'sequence' &&
      (drawnCard.type === 'number' || drawnCard.type === 'mimic') &&
      bestCompanions(top, [...originalHand], { required: drawnCard }).length >
        0;
    if (
      this.canPlayCard(player, this.drawnCard) ||
      completedEchoBomb ||
      drawnRun
    ) {
      this.startTurn(signal);
    } else {
      if (count > 0) this.opponentMemory.observePass(player, this.activeColor);
      if (!count) this.onEvent?.({ type: 'pass', player });
      this.advanceTurn(signal);
    }
    return true;
  }
  buryHand(player) {
    this.echo.deck.buryHand(player.hand);
    if (this.armedBomb?.player === player) this.armedBomb = null;
  }

  crossesSeat(from, to, seat) {
    if (from == null || to == null || from === to) return false;
    const count = this.echo.players.length;
    const step = this.echo.direction ? -1 : 1;
    const distance = index => ((index - from) * step + count) % count;
    return distance(seat) > 0 && distance(seat) <= distance(to);
  }

  passTurn(player) {
    if (
      player !== this.activePlayer ||
      this.playInProgress ||
      this.echo.gameOver
    )
      return false;
    this.onEvent?.({ type: 'pass', player });
    this.advanceTurn(this.roundController.signal);
    return true;
  }

  advanceTurn(signal, nextSeat = this.echo.nextPlayer) {
    this.touchCard = null;
    this.echoSequencePending = false;
    this.drawnCard = null;
    this.drawPlayOptions = null;
    this.comboSelection = null;
    const nextPlayer = this.echo.players[nextSeat];
    if (this.shieldResponse?.offer.defender === nextPlayer)
      this.dismissShieldResponse({ acceptAttack: true });
    const surge = this.powerSurge;
    if (nextPlayer && surge) {
      if (surge.turnsRemaining === 1) {
        this.powerSurge = null;
        this.showEffect('SURGE EXPIRED');
        this.onEvent?.({
          type: 'surge',
          outcome: 'expired',
          multiplier: surge.multiplier,
        });
        this.turnEffect = [this.turnEffect, 'Power Surge expired.']
          .filter(Boolean)
          .join(' ');
      } else if (surge.turnsRemaining !== null) {
        this.powerSurge = {
          ...surge,
          turnsRemaining: surge.turnsRemaining - 1,
        };
      } else if (
        nextPlayer === surge.owner ||
        (surge.owner.departed &&
          this.crossesSeat(
            this.echo.currentPlayer,
            nextSeat,
            this.echo.players.indexOf(surge.owner)
          ))
      ) {
        this.powerSurge = {
          ...surge,
          turnsRemaining: this.rules.surgeExtraTurns,
        };
      }
    }
    this.echo.currentPlayer = nextSeat;
    this.startTurn(signal);
  }
  startTurn(signal) {
    this.cancelOpponentTurn();
    this.turnGlowDeferred = this.waitingForTurnBanner;
    if (!this.turnGlowDeferred) this.moveTurnGlow();
    this.onTurnChange?.();
    if (!this.turnGlowDeferred || this.shieldResponse)
      this.scheduleOpponentTurn(signal);
  }
  get waitingForTurnBanner() {
    return (
      this.isRunning &&
      (['Skip', 'Reverse'].includes(this.shieldResponse?.offer.attack) ||
        this.effectMessages?.has('SKIPPED') ||
        this.effectMessages?.has('REVERSED'))
    );
  }
  moveTurnGlow() {
    this.turnGlowDeferred = false;
    this.turnGlow.moveTo(this.activePlayer, undefined, this.echo.direction);
  }
  scheduleOpponentTurn(signal) {
    const player = this.activePlayer;

    if (
      !player ||
      this.isHuman(player) ||
      !this.autoPlayOpponents ||
      this.isPaused
    )
      return;
    const opponentDelay = this.slowPlay ? SLOW_OPPONENT_DELAY : OPPONENT_DELAY;
    const response = this.shieldResponse;
    const wait = response
      ? Math.max(
          opponentDelay,
          SHIELD_RESPONSE_DELAY - (performance.now() - response.startedAt)
        )
      : opponentDelay;
    this.opponentTimer = setTimeout(() => {
      this.pendingOpponentSignal = signal;
      this.resumeAutomaticOpponentTurn();
    }, wait);
  }
  cancelOpponentTurn() {
    clearTimeout(this.opponentTimer);
    this.pendingOpponentSignal = null;
  }
  resumeAutomaticOpponentTurn() {
    const signal = this.pendingOpponentSignal;
    if (!signal || (this.isRunning && this.effectMessages?.isPlaying)) return;

    this.pendingOpponentSignal = null;
    if (!signal.aborted && this.autoPlayOpponents)
      this.playOpponentTurn({ automatic: true }).catch(console.error);
  }
  setPaused(paused) {
    if (paused === this.isPaused) return;
    this.isPaused = paused;
    if (paused) {
      this.pausedAt = performance.now();
      this.cancelOpponentTurn();
      return;
    }

    const elapsed = performance.now() - this.pausedAt;
    if (this.effectMessages?.startedAt != null)
      this.effectMessages.startedAt += elapsed;
    if (this.shieldResponse) this.shieldResponse.startedAt += elapsed;
    if (this.roundController && !this.playInProgress)
      this.startTurn(this.roundController.signal);
  }

  disablePresentation() {
    this.cancelOpponentTurn();
    this.autoPlayOpponents = false;
    this.isRunning = false;
    this.headless = true;
    this.echo.deck.headless = true;
    this.echo.deck.animateRefill = null;
    for (const player of this.echo.players) player.headless = true;
    clearInterval(this.intervalId);
    this.effectMessages?.clear();
    this.effectMessages = null;
  }

  setOpponentAutoPlay(enabled) {
    this.autoPlayOpponents = enabled;
    if (this.activePlayer && !this.playInProgress) {
      this.startTurn(this.roundController.signal);
    }
  }
  async playOpponentTurn({ automatic = false } = {}) {
    const player = this.activePlayer;
    if (!player || this.isHuman(player) || this.playInProgress) return false;
    const echoBomb =
      player.difficulty !== 'dumb' && this.canPlayEchoBomb(player);
    const move = echoBomb
      ? null
      : chooseOpponentMove(this, player, player.difficulty);

    if (
      automatic &&
      this.isRunning &&
      this.shieldResponse &&
      (echoBomb || move.card)
    ) {
      this.dismissShieldResponse({ acceptAttack: true });
      if (this.effectMessages?.isPlaying) {
        this.pendingOpponentSignal = this.roundController.signal;
        return false;
      }
    }
    if (echoBomb) return this.playEchoBomb(player);
    const { card, color, companions, mimicRank } = move;
    const completed = card
      ? await this.playCard(player, card, color, companions, mimicRank)
      : await this.drawCards(player);
    if (completed) this.computerActions++;
    return completed;
  }
  moveActorInDrawOrder(card, before) {
    const index = this.actors.indexOf(card);
    if (index === -1) return;

    this.actors.splice(index, 1);
    const nextIndex = this.actors.indexOf(before);
    if (nextIndex === -1) this.actors.push(card);
    else this.actors.splice(nextIndex, 0, card);
  }
  reorderCardActors(cards) {
    if (cards.includes(this.hoveredCard)) {
      this.setHoveredCard(null);
    }

    const registeredActors = new Set(this.actors);
    const orderedHand = cards.filter(card => registeredActors.has(card));
    const handActors = new Set(orderedHand);
    let nextCard = 0;

    // Reuse the cards' draw slots so other actors keep their layers.
    for (const [index, actor] of this.actors.entries()) {
      if (handActors.has(actor)) {
        this.actors[index] = orderedHand[nextCard];
        nextCard += 1;
      }
    }
  }
}
