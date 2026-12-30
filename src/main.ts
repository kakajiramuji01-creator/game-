import './style.css';

const canvas = document.querySelector<HTMLCanvasElement>('#viewport')!;
const hud = document.querySelector<HTMLDivElement>('#hud')!;

const params = new URLSearchParams(location.search);

// Default: Bikaner Streets racer. ?game=bird -> bird game, ?demo=1 -> 7-system engine demo.
if (params.get('demo') === '1') {
  const [{ Engine }, { bootEngineDemo }] = await Promise.all([
    import('./engine/Engine'),
    import('./demoHud'),
  ]);
  bootEngineDemo(canvas, hud, Engine);
} else if (params.get('game') === 'bird') {
  const { bootBirdGame } = await import('./birdMain');
  bootBirdGame(canvas, hud);
} else {
  const { CarGame } = await import('./car/CarGame');
  new CarGame(canvas, hud);
}
