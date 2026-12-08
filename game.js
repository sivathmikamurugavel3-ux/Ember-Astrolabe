"use strict";

const GAME_STATES = Object.freeze({
  MENU: "menu",
  PLAYING: "playing",
  PAUSED: "paused",
  GAME_OVER: "gameOver"
});

const MAX_DELTA_TIME = 0.05;
const MAX_PIXEL_RATIO = 2;
const PARTICLE_COUNT = 36;

const canvas = document.getElementById("gameCanvas");

if (!(canvas instanceof HTMLCanvasElement)) {
  console.error('Ember Astrolabe could not start: canvas "#gameCanvas" was not found.');
} else {
  const context = canvas.getContext("2d");

  if (!context) {
    console.error("Ember Astrolabe could not start: a 2D canvas context is unavailable.");
  } else {
    const mainMenu = document.getElementById("mainMenu");
    const gameHud = document.getElementById("gameHud");
    const gameOverScreen = document.getElementById("gameOver");
    const startButton = document.getElementById("startButton");
    const pauseButton = document.getElementById("pauseButton");
    const restartButton = document.getElementById("restartButton");

    let state = GAME_STATES.MENU;
    let width = 0;
    let height = 0;
    let pixelRatio = 1;
    let elapsedTime = 0;
    let lastFrameTime = 0;
    let particles = [];
    let resizeObserver = null;

    function resizeCanvas() {
      const bounds = canvas.getBoundingClientRect();
      if (!bounds.width || !bounds.height) {
        return;
      }

      pixelRatio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
      width = bounds.width;
      height = bounds.height;

      const pixelWidth = Math.round(width * pixelRatio);
      const pixelHeight = Math.round(height * pixelRatio);

      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
      }

      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    }

    function createParticle(randomY) {
      return {
        x: Math.random() * width,
        y: randomY ? Math.random() * height : height + Math.random() * 12,
        radius: 0.7 + Math.random() * 2.1,
        speed: 8 + Math.random() * 22,
        drift: (Math.random() - 0.5) * 9,
        phase: Math.random() * Math.PI * 2,
        glow: 0.25 + Math.random() * 0.55
      };
    }

    function setGameState(nextState) {
      state = nextState;

      if (mainMenu) {
        mainMenu.hidden = state !== GAME_STATES.MENU;
      }
      if (gameHud) {
        gameHud.hidden = state !== GAME_STATES.PLAYING && state !== GAME_STATES.PAUSED;
      }
      if (gameOverScreen) {
        gameOverScreen.hidden = state !== GAME_STATES.GAME_OVER;
      }
      if (pauseButton) {
        const isPaused = state === GAME_STATES.PAUSED;
        pauseButton.textContent = isPaused ? "Resume" : "Pause";
        pauseButton.setAttribute("aria-label", isPaused ? "Resume game" : "Pause game");
      }
    }

    function init() {
      resizeCanvas();
      particles = Array.from({ length: PARTICLE_COUNT }, function () {
        return createParticle(true);
      });

      if (typeof ResizeObserver !== "undefined") {
        resizeObserver = new ResizeObserver(resizeCanvas);
        resizeObserver.observe(canvas);
      } else {
        window.addEventListener("resize", resizeCanvas);
      }

      if (startButton) {
        startButton.addEventListener("click", function () {
          setGameState(GAME_STATES.PLAYING);
        });
      }
      if (pauseButton) {
        pauseButton.addEventListener("click", function () {
          if (state === GAME_STATES.PLAYING) {
            setGameState(GAME_STATES.PAUSED);
          } else if (state === GAME_STATES.PAUSED) {
            setGameState(GAME_STATES.PLAYING);
          }
        });
      }
      if (restartButton) {
        restartButton.addEventListener("click", function () {
          setGameState(GAME_STATES.PLAYING);
        });
      }

      setGameState(state);
      requestAnimationFrame(gameLoop);
    }

    function update(deltaTime) {
      if (state === GAME_STATES.PAUSED || width === 0 || height === 0) {
        return;
      }

      elapsedTime += deltaTime;

      particles.forEach(function (particle) {
        particle.y -= particle.speed * deltaTime;
        particle.x += particle.drift * deltaTime;
        particle.phase += deltaTime * 2;

        if (particle.y + particle.radius < 0) {
          Object.assign(particle, createParticle(false));
        }
        if (particle.x < -particle.radius) {
          particle.x = width + particle.radius;
        } else if (particle.x > width + particle.radius) {
          particle.x = -particle.radius;
        }
      });
    }

    function render() {
      if (width === 0 || height === 0) {
        return;
      }

      const background = context.createLinearGradient(0, 0, width, height);
      background.addColorStop(0, "#111a2a");
      background.addColorStop(0.55, "#10141d");
      background.addColorStop(1, "#171116");
      context.fillStyle = background;
      context.fillRect(0, 0, width, height);

      const forgeGlow = context.createRadialGradient(
        width * 0.5,
        height,
        0,
        width * 0.5,
        height,
        Math.max(width, height) * 0.75
      );
      forgeGlow.addColorStop(0, "rgba(151, 63, 28, 0.2)");
      forgeGlow.addColorStop(1, "rgba(151, 63, 28, 0)");
      context.fillStyle = forgeGlow;
      context.fillRect(0, 0, width, height);

      particles.forEach(function (particle) {
        const flicker = 0.55 + Math.sin(particle.phase + elapsedTime) * 0.25;
        context.beginPath();
        context.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
        context.fillStyle = "rgba(255, 151, 72, " + particle.glow * flicker + ")";
        context.shadowBlur = particle.radius * 5;
        context.shadowColor = "rgba(255, 108, 38, 0.55)";
        context.fill();
      });

      context.shadowBlur = 0;
    }

    function gameLoop(timestamp) {
      const rawDelta = lastFrameTime === 0 ? 0 : (timestamp - lastFrameTime) / 1000;
      const deltaTime = Math.min(Math.max(rawDelta, 0), MAX_DELTA_TIME);
      lastFrameTime = timestamp;

      update(deltaTime);
      render();
      requestAnimationFrame(gameLoop);
    }

    init();
  }
}