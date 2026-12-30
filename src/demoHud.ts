import type { Engine } from './engine/Engine';
import type { EngineModule } from './modules/types';

declare global {
  interface Window {
    __ENGINE__?: Engine;
  }
}

/** HUD for the 7-system engine showcase (/?demo=1). */
export function bootEngineDemo(
  canvas: HTMLCanvasElement,
  hud: HTMLDivElement,
  EngineClass: new (canvas: HTMLCanvasElement, onProgress?: (i: number, m: EngineModule) => void) => Engine,
): void {
  const panel = document.createElement('div');
  panel.className = 'panel';
  panel.innerHTML = `
    <h1>game- · 3D Engine</h1>
    <p class="subtitle">7 systems installed · <a href="/">← Bird Game</a></p>
    <div id="module-list"></div>
    <div class="qc-line" id="qc-line">Booting systems 1 → 7…</div>
  `;
  hud.appendChild(panel);
  const list = panel.querySelector<HTMLDivElement>('#module-list')!;
  const qcLine = panel.querySelector<HTMLDivElement>('#qc-line')!;
  const rows = new Map<string, { el: HTMLDivElement; detail: HTMLDivElement }>();

  function onModuleReady(index: number, mod: EngineModule): void {
    let row = rows.get(mod.id);
    if (!row) {
      const el = document.createElement('div');
      el.className = 'module-row';
      el.innerHTML = `
        <div class="check">✓</div>
        <div>
          <div class="module-title"></div>
          <div class="module-packages"></div>
          <div class="module-detail"></div>
        </div>
      `;
      el.querySelector('.module-title')!.textContent = `${index + 1}. ${mod.label}`;
      el.querySelector('.module-packages')!.textContent = mod.packages.join(' · ');
      list.appendChild(el);
      row = { el, detail: el.querySelector('.module-detail')! };
      rows.set(mod.id, row);
    }
    row.el.classList.add('ready');
  }

  const engine = new EngineClass(canvas, onModuleReady);
  window.__ENGINE__ = engine;

  const controls = document.createElement('div');
  controls.className = 'controls';
  hud.appendChild(controls);

  function button(label: string, onClick: () => void, active = false, toggle = false): HTMLButtonElement {
    const b = document.createElement('button');
    b.textContent = label;
    if (active) b.classList.add('active');
    b.addEventListener('click', () => {
      if (toggle) b.classList.toggle('active');
      onClick();
    });
    controls.appendChild(b);
    return b;
  }

  let autoOrbit = true;
  let postFx = true;
  let reflections = true;
  let lod = false;

  button('Hero', () => engine.cinematic.setPreset('hero'));
  button('Wide', () => engine.cinematic.setPreset('wide'));
  button('Close-up', () => engine.cinematic.setPreset('closeup'));
  button('Auto Orbit', () => {
    autoOrbit = !autoOrbit;
    engine.cinematic.setAutoOrbit(autoOrbit);
  }, true, true);
  button('Post FX', () => {
    postFx = !postFx;
    engine.cinematic.setPostEnabled(postFx);
  }, true, true);
  button('Reflections', () => {
    reflections = !reflections;
    engine.raytracing.setReflectionsEnabled(reflections);
  }, true, true);
  button('Meshopt LOD', () => {
    lod = !lod;
    engine.geometry.setLod(lod);
  }, false, true);
  button('Walk / Idle', () => {
    const current = engine.physics.status().activeClip;
    engine.physics.play(current === 'walk' ? 'idle' : 'walk');
  });
  button('Reset Physics', () => engine.physics.resetProps());
  button('Spatial Chime 🔊', () => void engine.qc.playChime().catch(() => {}));

  const hint = document.createElement('div');
  hint.className = 'hint';
  hint.textContent = 'Drag: orbit · Scroll: dolly · Click: enable 3D audio';
  hud.appendChild(hint);

  function refreshStatus(): void {
    const status = engine.getStatus();
    for (const [id, data] of Object.entries(status.modules)) {
      const row = rows.get(id);
      if (!row) continue;
      row.detail.textContent = Object.entries(data)
        .slice(0, 2)
        .map(([k, v]) => `${k}: ${v}`)
        .join(' · ');
    }
    const passed = status.qualityChecks.filter((c) => c.pass).length;
    qcLine.innerHTML =
      `<strong>QC ${passed}/${status.qualityChecks.length}</strong> · ` +
      `${status.drawCalls} draw calls · ${status.triangles.toLocaleString()} tris · ` +
      `${String(status.modules['07-audio-qc']?.fps ?? 0)} FPS`;
  }

  engine.init().then(() => {
    refreshStatus();
    setInterval(refreshStatus, 1000);
  }).catch((err) => {
    qcLine.textContent = `Init failed: ${String(err)}`;
    console.error(err);
  });
}
