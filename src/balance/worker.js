import { replayBalanceRound, simulateBalance } from './simulator.js';

self.addEventListener('message', async ({ data }) => {
  const { config, action, deal, rotation } = data;
  try {
    if (action === 'replay') {
      const round = await replayBalanceRound(config, deal, rotation);
      self.postMessage({ type: 'replay', round });
    } else if (action === 'run') {
      const report = await simulateBalance(config, (done, total) => {
        self.postMessage({ type: 'progress', done, total });
      });
      self.postMessage({ type: 'report', report });
    }
  } catch (error) {
    self.postMessage({ type: 'error', message: error.message });
  }
});
