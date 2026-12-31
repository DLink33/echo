const edges = { 0: 'bottom', 90: 'left', 180: 'top', '-90': 'right' };

// Use each hand's actual orientation so labels follow the viewer's seating.
export function showSeatLabels(players = []) {
  const labels = document.querySelector('#seat-labels');
  labels.replaceChildren(
    ...players.map(player => {
      const label = document.createElement('span');
      label.className = 'seat-' + edges[player.pos.theta];
      label.textContent = player.name;
      if (player.eliminated) label.classList.add('eliminated');
      return label;
    })
  );
}
