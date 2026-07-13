import { GameStage1 } from './game/GameStage1';

/**
 * Application entry point
 * Initializes and starts the game
 */
const init = () => {
  const canvas = document.createElement('canvas');
  canvas.id = 'game-canvas';

  const app = document.getElementById('app');
  if (app) {
    app.innerHTML = '';
    app.appendChild(canvas);
  }

  const game = new GameStage1(canvas);
  // Stage 5: init is async because it loads the image library before seeding
  // the fragment deck. We don't want to start the loop until first images
  // are decoded, otherwise the first few bubbles would render as placeholders.
  void game.init().then(() => game.start());
};

init();
