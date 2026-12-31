import { describeCard } from './card-help.js';

const MOVE_LIMIT = 200;
const DRAW_CAUSES = {
  battle: 'Echo Battle',
  bomb: 'Bomb detonation',
  draw2: 'Draw Two',
  draw7: 'Draw to Seven',
  sequence: 'Full Sequence',
  shield: 'Shield penalty',
  trap: 'Trap',
  wild4: 'Echo Draw Four',
};

export function recordMove(history, event, round, player = event.player?.name) {
  const { type, card, drawn, companions, echoSource } = event;
  let action;
  let detail;
  switch (type) {
    case 'opening':
      if (!card) return;
      action = 'Opened with';
      break;
    case 'play':
      action = event.counter
        ? 'Countered with'
        : event.fromDiscard
          ? 'Built a run on'
          : 'Played';
      if (echoSource) detail = 'Copied ' + describeCard(echoSource).name;
      else if (card.type === 'sequence' && companions.length)
        detail = companions
          .map(card => (card.type === 'number' ? card.value : 'Mimic'))
          .join(' → ');
      else if (card.type === 'bomb' && companions.length)
        detail = cardCount(companions.length) + ' used as fuel';
      else if (event.color) detail = 'Chose ' + event.color;
      else if (event.rank != null) detail = 'Became ' + event.rank;
      break;
    case 'shield':
      action = 'Blocked ' + event.attack + ' with';
      break;
    case 'draw':
      action = 'Drew ' + cardCount(drawn);
      detail = DRAW_CAUSES[event.reason];
      break;
    case 'refresh':
      action = 'Replaced ' + cardCount(event.cards.length);
      break;
    case 'pass':
      action = 'Passed';
      break;
    case 'echoBomb':
      action = 'Detonated';
      break;
    case 'surge':
      action = {
        started: 'Activated',
        stacked: 'Stacked',
        spent: 'Spent',
        expired: 'Expired',
      }[event.outcome];
      if (!action) return;
      detail = 'Multiplier ×' + event.multiplier;
      break;
    case 'roundWon':
      action = 'Won the round';
      break;
    default:
      return;
  }
  const move = { id: (history.at(-1)?.id ?? 0) + 1, round, player, action };
  if (card) {
    move.card = describeCard(card).name;
    move.color = card.color;
    if (card.type === 'echoBomb') move.special = true;
  } else if (type === 'echoBomb') {
    move.card = 'Echo Bomb';
    move.special = true;
  } else if (type === 'surge') {
    move.card = 'Power Surge';
    if (event.color) move.color = event.color;
  }
  if (detail) move.detail = detail;
  history.push(move);
  if (history.length > MOVE_LIMIT) history.shift();
  return move;
}

function cardCount(count) {
  return count + (count === 1 ? ' card' : ' cards');
}
