import './style.css';
import { Arena3D } from './scene/Arena3D';
import { SoundFX } from './audio/SoundFX';
import { Economy } from './game/Economy';
import { GameEngine } from './game/GameEngine';
import { HUD } from './ui/HUD';

window.addEventListener('DOMContentLoaded', () => {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
  const uiRoot = document.getElementById('ui-root') as HTMLElement;

  const arena = new Arena3D(canvas);
  const sfx = new SoundFX();
  const economy = new Economy();
  const engine = new GameEngine(arena, sfx, economy);

  const params = new URLSearchParams(window.location.search);
  const invitedRoom = params.get('room');
  if (invitedRoom) {
    engine.joinCustomRoom(invitedRoom);
  }

  new HUD(uiRoot, engine);
});