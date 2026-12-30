import './style.css';
import { BirdGame, type GameState } from './game/BirdGame';

const canvas = document.querySelector<HTMLCanvasElement>('#viewport')!;
const hud = document.querySelector<HTMLDivElement>('#hud')!;

// The 7-system engine demo remains available at ?demo=1
if (new URLSearchParams(location.search).get('demo') === '1') {
  const { Engine } = await import('./engine/Engine');
  const { bootEngineDemo } = await import('./demoHud');
  bootEngineDemo(canvas, hud, Engine);
} else {
  bootBirdGame(canvas, hud);
}

function bootBirdGame(canvas: HTMLCanvasElement, hud: HTMLDivElement): void {
  hud.innerHTML = `
    <div class="top-bar">
      <div class="brand">🐦 BIRD 3D <span id="best-badge">BEST 0</span></div>
      <div class="top-actions">
        <button class="icon-btn hud-interactive" id="mute-btn" title="Toggle sound">🔊</button>
        <a class="icon-btn hud-interactive" href="?demo=1" title="7-system engine demo">7-System Demo</a>
      </div>
    </div>
    <div id="score-display">0</div>
    <div id="overlay" class="overlay">
      <div class="card">
        <div class="emoji">🐦</div>
        <h1 id="overlay-title">Bird 3D</h1>
        <p id="overlay-sub">Fly through the green pipes.<br/>Don't touch the ground or pipes!</p>
        <div id="final-score" class="final-score" hidden></div>
        <button id="play-btn" class="primary-btn">PLAY</button>
        <div class="hint-text">Space / ↑ / W / Click / Tap to flap</div>
      </div>
    </div>
    <div class="bottom-hint">Space · Click · Tap = Flap &nbsp;|&nbsp; R = Restart</div>
  `;

  const scoreDisplay = hud.querySelector<HTMLDivElement>('#score-display')!;
  const overlay = hud.querySelector<HTMLDivElement>('#overlay')!;
  const title = hud.querySelector<HTMLHeadingElement>('#overlay-title')!;
  const sub = hud.querySelector<HTMLParagraphElement>('#overlay-sub')!;
  const finalScore = hud.querySelector<HTMLDivElement>('#final-score')!;
  const playBtn = hud.querySelector<HTMLButtonElement>('#play-btn')!;
  const bestBadge = hud.querySelector<HTMLSpanElement>('#best-badge')!;
  const muteBtn = hud.querySelector<HTMLButtonElement>('#mute-btn')!;

  const game = new BirdGame(canvas, {
    onScore(score: number, best: number) {
      scoreDisplay.textContent = String(score);
      scoreDisplay.classList.remove('pop');
      void scoreDisplay.offsetWidth;
      scoreDisplay.classList.add('pop');
      bestBadge.textContent = `BEST ${Math.max(score, best)}`;
    },
    onStateChange(state: GameState) {
      if (state === 'playing') {
        overlay.classList.add('hidden');
      } else if (state === 'gameover') {
        title.textContent = 'Game Over';
        sub.innerHTML = 'Better luck on the next flight!';
        finalScore.hidden = false;
        finalScore.innerHTML = `<span>Score <strong>${game.getScore()}</strong></span><span>Best <strong>${game.getBest()}</strong></span>`;
        playBtn.textContent = 'PLAY AGAIN';
        overlay.classList.remove('hidden');
      }
    },
  });

  playBtn.addEventListener('click', () => {
    const begin = () => {
      game.start();
      game.flap();
    };
    game.audio.unlock().then(begin).catch(begin);
  });
  muteBtn.addEventListener('click', () => {
    const muted = !game.audio.isMuted();
    game.audio.setMuted(muted);
    muteBtn.textContent = muted ? '🔇' : '🔊';
  });

  bestBadge.textContent = `BEST ${game.getBest()}`;
  game.startLoop();
}
