"use strict";

const GAME_STATES = Object.freeze({
  MENU: "menu",
  INSTRUCTIONS: "instructions",
  PLAYING: "playing",
  PAUSED: "paused",
  LEVEL_COMPLETE: "levelComplete",
  GAME_OVER: "gameOver"
});

const MAX_DELTA_TIME = 0.05;
const MAX_PIXEL_RATIO = 2;
const PARTICLE_COUNT = 36;
const RING_ROTATION_STEP = Math.PI / 24;
const ROTATIONS_PER_GRAVITY_SHIFT = 5;
const GRAVITY_TRANSITION_DURATION = 0.65;
const ALIGNMENT_TOLERANCE = RING_ROTATION_STEP * 0.48;
const ALIGNMENT_REWARD = 500;
const CELEBRATION_PARTICLE_COUNT = 48;
const STARTING_LIVES = 3;
const HAZARD_PARTICLE_COUNT = 7;
const HAZARD_FEEDBACK_DURATION = 0.65;
const LEVEL_COMPLETION_DELAY = 1.2;
const DAWN_TIME_SECONDS = 180;
const LEVEL_TRANSITION_DURATION = 0.45;
const FULL_TURN = Math.PI * 2;
const LEVELS = [
  { name: "The Awakening", targetSteps: [6, 12, 18] },
  { name: "Cinder Workshop", targetSteps: [9, 15, 9] },
  { name: "Shifting Gravity", targetSteps: [13, 17, 11] },
  { name: "Celestial Trial", targetSteps: [18, 16, 12] },
  { name: "Before Dawn", targetSteps: [23, 17, 11] }
];
const GRAVITY_DIRECTIONS = [
  { label: "Down", x: 0, y: 1 },
  { label: "Left", x: -1, y: 0 },
  { label: "Up", x: 0, y: -1 },
  { label: "Right", x: 1, y: 0 }
];
const RINGS = [
  {
    label: "Outer",
    radiusScale: 1,
    divisions: 48,
    majorEvery: 6,
    rotation: 0,
    targetRotation: RING_ROTATION_STEP * 6
  },
  {
    label: "Middle",
    radiusScale: 0.72,
    divisions: 36,
    majorEvery: 6,
    rotation: 0,
    targetRotation: RING_ROTATION_STEP * 12
  },
  {
    label: "Inner",
    radiusScale: 0.44,
    divisions: 24,
    majorEvery: 4,
    rotation: 0,
    targetRotation: RING_ROTATION_STEP * 18
  }
];

const canvas = document.getElementById("gameCanvas");

if (!(canvas instanceof HTMLCanvasElement)) {
  console.error('Ember Astrolabe could not start: canvas "#gameCanvas" was not found.');
} else {
  const context = canvas.getContext("2d");

  if (!context) {
    console.error("Ember Astrolabe could not start: a 2D canvas context is unavailable.");
  } else {
    const mainMenu = document.getElementById("mainMenu");
    const howToPlayScreen = document.getElementById("howToPlay");
    const gameHud = document.getElementById("gameHud");
    const gameOverScreen = document.getElementById("gameOver");
    const startButton = document.getElementById("startButton");
    const howToPlayButton = document.getElementById("howToPlayButton");
    const backToMenuButton = document.getElementById("backToMenuButton");
    const touchControls = document.getElementById("touchControls");
    const pauseButton = document.getElementById("pauseButton");
    const pauseControls = document.getElementById("pauseControls");
    const restartLevelButton = document.getElementById("restartLevelButton");
    const returnMenuButton = document.getElementById("returnMenuButton");
    const restartButton = document.getElementById("restartButton");
    const gameOverMenuButton = document.getElementById("gameOverMenuButton");
    const muteButton = document.getElementById("muteButton");
    const continueButton = document.getElementById("continueButton");
    const replayButton = document.getElementById("replayButton");
    const selectedRingValue = document.getElementById("selectedRingValue");
    const scoreValue = document.getElementById("scoreValue");
    const levelValue = document.getElementById("levelValue");
    const levelNameValue = document.getElementById("levelNameValue");
    const livesValue = document.getElementById("livesValue");
    const finalScoreValue = document.getElementById("finalScoreValue");
    const alignmentMessage = document.getElementById("alignmentMessage");
    const levelCompleteScreen = document.getElementById("levelComplete");
    const levelCompleteTitle = document.getElementById("levelCompleteTitle");
    const levelCompleteMessage = document.getElementById("levelCompleteMessage");
    const completionScoreValue = document.getElementById("completionScoreValue");
    const completionLivesValue = document.getElementById("completionLivesValue");
    const completionScoreLabel = document.getElementById("completionScoreLabel");
    const gravityValue = document.getElementById("gravityValue");
    const gravityWarning = document.getElementById("gravityWarning");
    const hazardWarning = document.getElementById("hazardWarning");
    const timerValue = document.getElementById("timerValue");
    const gameOverTitle = document.getElementById("gameOverTitle");
    const gameOverMessage = document.getElementById("gameOverMessage");
    const finalLevelValue = document.getElementById("finalLevelValue");

    let state = GAME_STATES.MENU;
    let selectedRingIndex = 1;
    let score = 0;
    let level = 1;
    let lives = STARTING_LIVES;
    let puzzleComplete = false;
    let levelCompletionDelay = 0;
    let levelTransitionTime = 0;
    let rotationActionsSinceShift = 0;
    let gravityDirectionIndex = 0;
    let gravityAngle = Math.PI / 2;
    let gravityTargetAngle = Math.PI / 2;
    let gravityTransitionStartAngle = Math.PI / 2;
    let gravityTransitionElapsed = GRAVITY_TRANSITION_DURATION;
    let gravityTransitionActive = false;
    let gravityVector = { x: 0, y: 1 };
    let width = 0;
    let height = 0;
    let pixelRatio = 1;
    let elapsedTime = 0;
    let lastFrameTime = 0;
    let particles = [];
    let celebrationParticles = [];
    let hazards = [];
    let hazardContacts = new Set();
    let penaltyParticles = [];
    let penaltyFeedbackTime = 0;
    let penaltyFeedbackPosition = { x: 0, y: 0 };
    let timeRemaining = DAWN_TIME_SECONDS;
    let audioContext = null;
    let masterGain = null;
    let musicGain = null;
    let effectsGain = null;
    let musicTimerId = null;
    let musicStep = 0;
    let muted = false;
    let lastRotationSoundTime = 0;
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

    function createParticle() {
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        radius: 0.7 + Math.random() * 2.1,
        speed: 8 + Math.random() * 22,
        drift: (Math.random() - 0.5) * 9,
        phase: Math.random() * Math.PI * 2,
        glow: 0.25 + Math.random() * 0.55
      };
    }

    function createHazard(id) {
      return {
        id: id,
        ringIndex: id % RINGS.length,
        angle: -Math.PI / 3 + id * 2.15,
        phase: "warning",
        phaseTime: 0,
        hitThisDangerPhase: false,
        halfWidth: 0.22,
        embers: Array.from({ length: HAZARD_PARTICLE_COUNT }, function () {
          return {
            offset: Math.random() * 2 - 1,
            radialOffset: (Math.random() - 0.5) * 8,
            radius: 1.2 + Math.random() * 1.8,
            phase: Math.random() * FULL_TURN
          };
        })
      };
    }

    function getControlPoint(ringIndex) {
      const ring = RINGS[ringIndex];
      const radius = Math.min(width, height) * 0.37 * ring.radiusScale;
      const angle = ring.rotation - Math.PI / 2;
      return {
        x: width * 0.5 + Math.cos(angle) * radius,
        y: height * 0.56 + Math.sin(angle) * radius,
        angle: angle
      };
    }

    function setGameState(nextState) {
      const previousState = state;
      state = nextState;

      if (mainMenu) {
        mainMenu.hidden = state !== GAME_STATES.MENU;
      }
      if (howToPlayScreen) {
        howToPlayScreen.hidden = state !== GAME_STATES.INSTRUCTIONS;
      }
      if (gameHud) {
        gameHud.hidden = state !== GAME_STATES.PLAYING && state !== GAME_STATES.PAUSED;
      }
      if (touchControls) {
        touchControls.hidden = state !== GAME_STATES.PLAYING;
      }
      if (levelCompleteScreen) {
        levelCompleteScreen.hidden = state !== GAME_STATES.LEVEL_COMPLETE;
      }
      if (pauseControls) {
        pauseControls.hidden = state !== GAME_STATES.PAUSED;
      }
      if (gameOverScreen) {
        gameOverScreen.hidden = state !== GAME_STATES.GAME_OVER;
      }
      if (pauseButton) {
        const isPaused = state === GAME_STATES.PAUSED;
        pauseButton.textContent = isPaused ? "Resume" : "Pause";
        pauseButton.setAttribute("aria-label", isPaused ? "Resume game" : "Pause game");
      }
      updateAudioForState();
      if (
        state === GAME_STATES.PLAYING &&
        previousState !== GAME_STATES.PLAYING &&
        hazards.some(function (hazard) {
          return hazard.phase === "warning";
        })
      ) {
        playSound("hazardWarning");
      }
    }

    function scheduleTone(frequency, duration, volume, destination, type, delay) {
      if (!audioContext || !destination || muted) {
        return;
      }

      const startTime = audioContext.currentTime + (delay || 0);
      const oscillator = audioContext.createOscillator();
      const envelope = audioContext.createGain();
      oscillator.type = type || "sine";
      oscillator.frequency.setValueAtTime(frequency, startTime);
      envelope.gain.setValueAtTime(0.0001, startTime);
      envelope.gain.exponentialRampToValueAtTime(volume, startTime + 0.035);
      envelope.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
      oscillator.connect(envelope);
      envelope.connect(destination);
      oscillator.start(startTime);
      oscillator.stop(startTime + duration + 0.025);
    }

    function playSound(soundName) {
      if (!audioContext || !effectsGain || muted || state !== GAME_STATES.PLAYING) {
        return;
      }

      const sounds = {
        rotation: [[740, 0.065, 0.16, "sine", 0]],
        alignment: [
          [523.25, 0.28, 0.24, "sine", 0],
          [659.25, 0.32, 0.2, "sine", 0.12],
          [783.99, 0.42, 0.18, "triangle", 0.24]
        ],
        gravity: [
          [196, 0.2, 0.2, "triangle", 0],
          [293.66, 0.3, 0.18, "sine", 0.12]
        ],
        hazardWarning: [
          [220, 0.18, 0.18, "triangle", 0],
          [164.81, 0.24, 0.16, "sine", 0.16]
        ],
        levelComplete: [
          [392, 0.22, 0.2, "sine", 0],
          [523.25, 0.28, 0.18, "sine", 0.14],
          [659.25, 0.32, 0.17, "triangle", 0.28],
          [783.99, 0.48, 0.15, "sine", 0.42]
        ]
      };
      const notes = sounds[soundName];
      if (!notes) {
        return;
      }

      if (soundName === "rotation") {
        const now = performance.now();
        if (now - lastRotationSoundTime < 85) {
          return;
        }
        lastRotationSoundTime = now;
      }

      notes.forEach(function (note) {
        scheduleTone(note[0], note[1], note[2], effectsGain, note[3], note[4]);
      });
    }

    function playMusicStep() {
      if (!audioContext || !musicGain || muted || state !== GAME_STATES.PLAYING) {
        return;
      }

      const melody = [261.63, 329.63, 392, 329.63, 293.66, 349.23, 440, 349.23];
      const note = melody[musicStep % melody.length];
      scheduleTone(note, 0.82, 0.3, musicGain, "sine", 0);
      if (musicStep % 4 === 0) {
        scheduleTone(note / 2, 1.55, 0.16, musicGain, "triangle", 0);
      }
      musicStep += 1;
    }

    function startMusicLoop() {
      if (!audioContext || musicTimerId !== null || state !== GAME_STATES.PLAYING || muted) {
        return;
      }

      playMusicStep();
      musicTimerId = window.setInterval(playMusicStep, 850);
    }

    function stopMusicLoop() {
      if (musicTimerId !== null) {
        window.clearInterval(musicTimerId);
        musicTimerId = null;
      }
    }

    function updateAudioForState() {
      if (!audioContext || !musicGain || !masterGain) {
        return;
      }

      const now = audioContext.currentTime;
      const shouldPlayMusic = state === GAME_STATES.PLAYING && !muted;
      masterGain.gain.setTargetAtTime(muted ? 0 : 0.72, now, 0.04);
      musicGain.gain.setTargetAtTime(shouldPlayMusic ? 0.22 : 0, now, 0.12);
      if (shouldPlayMusic) {
        startMusicLoop();
      } else {
        stopMusicLoop();
      }
    }

    function startAudio() {
      const creatingAudioContext = !audioContext;
      if (creatingAudioContext) {
        const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextConstructor) {
          console.warn("Web Audio is unavailable; Ember Astrolabe will run silently.");
          return;
        }

        try {
          audioContext = new AudioContextConstructor();
        } catch (error) {
          console.warn("Ember Astrolabe audio could not be initialized.", error);
          return;
        }

        masterGain = audioContext.createGain();
        musicGain = audioContext.createGain();
        effectsGain = audioContext.createGain();
        musicGain.connect(masterGain);
        effectsGain.connect(masterGain);
        masterGain.connect(audioContext.destination);
        masterGain.gain.value = muted ? 0 : 0.72;
        musicGain.gain.value = 0;
        effectsGain.gain.value = 0.4;
        audioContext.resume().catch(function (error) {
          console.warn("Ember Astrolabe audio could not be resumed.", error);
        });
      }

      updateAudioForState();
      if (creatingAudioContext && state === GAME_STATES.PLAYING) {
        playSound("hazardWarning");
      }
    }

    function updateMuteButton() {
      if (!muteButton) {
        return;
      }

      muteButton.textContent = muted ? "Sound: Off" : "Sound: On";
      muteButton.setAttribute("aria-label", muted ? "Unmute sounds" : "Mute sounds");
      muteButton.setAttribute("aria-pressed", String(muted));
    }

    function isRingAligned(ring) {
      const difference = ring.rotation - ring.targetRotation;
      const shortestDifference = Math.atan2(Math.sin(difference), Math.cos(difference));
      return Math.abs(shortestDifference) <= ALIGNMENT_TOLERANCE;
    }

    function updateSelectedRingLabel() {
      if (selectedRingValue) {
        const ring = RINGS[selectedRingIndex];
        selectedRingValue.textContent = ring.label + (isRingAligned(ring) ? " · Aligned" : "");
      }
    }

    function updateGravityStatus() {
      if (gravityValue) {
        gravityValue.textContent = GRAVITY_DIRECTIONS[gravityDirectionIndex].label;
      }

      if (gravityWarning) {
        const rotationsUntilShift = ROTATIONS_PER_GRAVITY_SHIFT - rotationActionsSinceShift;
        const shouldWarn = rotationsUntilShift === 1;
        gravityWarning.hidden = !shouldWarn;
        if (shouldWarn) {
          gravityWarning.textContent = "GRAVITY SHIFT IN 1 ROTATION";
        }
      }
    }

    function updateTimerDisplay() {
      if (!timerValue) {
        return;
      }

      const wholeSeconds = Math.ceil(timeRemaining);
      const minutes = Math.floor(wholeSeconds / 60);
      const seconds = wholeSeconds % 60;
      const display =
        (minutes < 10 ? "0" : "") +
        minutes +
        ":" +
        (seconds < 10 ? "0" : "") +
        seconds;
      if (timerValue.textContent !== display) {
        timerValue.textContent = display;
      }

      const timerStatus = timerValue.parentElement;
      if (timerStatus) {
        timerStatus.classList.toggle("timer-warning", timeRemaining <= 30);
      }
    }

    function finishGame(reason) {
      if (state === GAME_STATES.GAME_OVER) {
        return;
      }

      if (gameOverTitle) {
        gameOverTitle.textContent = reason === "dawn" ? "Dawn Has Come" : "The Embers Fade";
      }
      if (gameOverMessage) {
        gameOverMessage.textContent =
          reason === "dawn"
            ? "The stars have vanished beyond the horizon. Your journey ends at dawn."
            : "The charcoal draft extinguished your last flame.";
      }
      if (finalScoreValue) {
        finalScoreValue.textContent = String(score);
      }
      if (finalLevelValue) {
        finalLevelValue.textContent = LEVELS[level - 1].name;
      }
      setGameState(GAME_STATES.GAME_OVER);
    }

    function shiftGravity() {
      rotationActionsSinceShift = 0;
      gravityDirectionIndex = (gravityDirectionIndex + 1) % GRAVITY_DIRECTIONS.length;
      gravityTransitionStartAngle = gravityAngle;
      gravityTargetAngle += Math.PI / 2;
      gravityTransitionElapsed = 0;
      gravityTransitionActive = true;

      if (gravityWarning) {
        gravityWarning.hidden = true;
      }
      updateGravityStatus();
      playSound("gravity");
    }

    function updateGravityTransition(deltaTime) {
      if (!gravityTransitionActive) {
        return;
      }

      gravityTransitionElapsed = Math.min(
        gravityTransitionElapsed + deltaTime,
        GRAVITY_TRANSITION_DURATION
      );
      const progress = gravityTransitionElapsed / GRAVITY_TRANSITION_DURATION;
      const easedProgress = progress * progress * (3 - 2 * progress);
      gravityAngle =
        gravityTransitionStartAngle +
        (gravityTargetAngle - gravityTransitionStartAngle) * easedProgress;
      gravityVector = { x: Math.cos(gravityAngle), y: Math.sin(gravityAngle) };

      if (progress === 1) {
        gravityVector = GRAVITY_DIRECTIONS[gravityDirectionIndex];
        gravityAngle = gravityTargetAngle;
        gravityTransitionActive = false;
      }
    }

    function updateHazardStatus() {
      if (!hazardWarning) {
        return;
      }

      const dangerActive = hazards.some(function (hazard) {
        return hazard.phase === "danger";
      });
      const warningActive = hazards.some(function (hazard) {
        return hazard.phase === "warning";
      });

      const message = dangerActive
        ? "CHARCOAL DRAFT ACTIVE — avoid glowing sectors"
        : warningActive
          ? "DRAFT WARNING — keep the selected sigil clear"
          : "";
      const previousMessage = hazardWarning.textContent;
      hazardWarning.hidden = message === "";
      if (message && hazardWarning.textContent !== message) {
        hazardWarning.textContent = message;
      }
      if (message.indexOf("DRAFT WARNING") === 0 && previousMessage !== message) {
        playSound("hazardWarning");
      }
    }

    function getHazardPhaseDuration(phase) {
      const difficulty = level - 1;
      if (phase === "warning") {
        return Math.max(1.05, 1.8 - difficulty * 0.12);
      }
      if (phase === "danger") {
        return Math.min(3.2, 1.65 + difficulty * 0.2);
      }
      return Math.max(1, 2.2 - difficulty * 0.15);
    }

    function getHazardContacts() {
      const controlPoint = getControlPoint(selectedRingIndex);
      return hazards.filter(function (hazard) {
        if (hazard.phase !== "danger" || hazard.ringIndex !== selectedRingIndex) {
          return false;
        }

        const difference = Math.atan2(
          Math.sin(controlPoint.angle - hazard.angle),
          Math.cos(controlPoint.angle - hazard.angle)
        );
        return Math.abs(difference) <= hazard.halfWidth;
      });
    }

    function syncHazardContacts(contacts) {
      const currentIds = new Set(contacts.map(function (hazard) {
        return hazard.id;
      }));
      hazardContacts.forEach(function (id) {
        if (!currentIds.has(id)) {
          hazardContacts.delete(id);
        }
      });
    }

    function checkHazardInteraction() {
      const contacts = getHazardContacts();
      syncHazardContacts(contacts);

      let enteredHazard = false;
      contacts.forEach(function (hazard) {
        if (!hazardContacts.has(hazard.id)) {
          hazardContacts.add(hazard.id);
          if (!hazard.hitThisDangerPhase) {
            enteredHazard = true;
            hazard.hitThisDangerPhase = true;
          }
        }
      });

      if (enteredHazard) {
        applyHazardPenalty(getControlPoint(selectedRingIndex));
      }
    }

    function updateHazards(deltaTime) {
      hazards.forEach(function (hazard) {
        const radialX = Math.cos(hazard.angle);
        const radialY = Math.sin(hazard.angle);
        const tangentialGravity = -radialY * gravityVector.x + radialX * gravityVector.y;
        const radialGravity = radialX * gravityVector.x + radialY * gravityVector.y;
        const angularSpeed = 0.22 + level * 0.055;
        hazard.angle +=
          (tangentialGravity + radialGravity * 0.2) * angularSpeed * deltaTime;
        if (hazard.angle < 0) {
          hazard.angle += FULL_TURN;
        } else if (hazard.angle >= FULL_TURN) {
          hazard.angle -= FULL_TURN;
        }

        hazard.halfWidth = 0.22 + Math.min(level - 1, 4) * 0.025;
        hazard.phaseTime += deltaTime;
        if (hazard.phaseTime >= getHazardPhaseDuration(hazard.phase)) {
          hazard.phaseTime = 0;
          hazard.phase =
            hazard.phase === "warning"
              ? "danger"
              : hazard.phase === "danger"
                ? "rest"
                : "warning";
          if (hazard.phase === "danger") {
            hazard.hitThisDangerPhase = false;
          }
        }

        hazard.embers.forEach(function (ember) {
          ember.phase += deltaTime * (2.5 + level * 0.12);
        });
      });

      syncHazardContacts(getHazardContacts());
      updateHazardStatus();
    }

    function configureHazardsForLevel() {
      const desiredHazardCount = Math.min(1 + Math.floor((level - 1) / 2), RINGS.length);
      hazards = Array.from({ length: desiredHazardCount }, function (_, index) {
        return createHazard(index);
      });
      hazardContacts.clear();
      updateHazardStatus();
    }

    function createPenaltyBurst(point) {
      penaltyParticles = Array.from({ length: 14 }, function () {
        const angle = Math.random() * FULL_TURN;
        const speed = 24 + Math.random() * 62;
        return {
          x: point.x,
          y: point.y,
          velocityX: Math.cos(angle) * speed,
          velocityY: Math.sin(angle) * speed,
          life: 0,
          lifetime: 0.35 + Math.random() * 0.35,
          radius: 1.5 + Math.random() * 2.5
        };
      });
    }

    function applyHazardPenalty(point) {
      lives = Math.max(0, lives - 1);
      if (livesValue) {
        livesValue.textContent = String(lives);
      }
      penaltyFeedbackTime = HAZARD_FEEDBACK_DURATION;
      penaltyFeedbackPosition = point;
      createPenaltyBurst(point);

      if (lives === 0) {
        finishGame("hazard");
      }
    }

    function loadLevel(nextLevel) {
      const definition = LEVELS[nextLevel - 1];
      if (!definition) {
        throw new RangeError("Cannot load an unknown Ember Astrolabe level.");
      }

      level = nextLevel;
      levelTransitionTime = nextLevel > 1 ? LEVEL_TRANSITION_DURATION : 0;
      RINGS.forEach(function (ring, index) {
        ring.rotation = 0;
        ring.targetRotation = RING_ROTATION_STEP * definition.targetSteps[index];
      });
      selectedRingIndex = 1;
      puzzleComplete = false;
      levelCompletionDelay = 0;
      rotationActionsSinceShift = 0;
      gravityDirectionIndex = 0;
      gravityAngle = Math.PI / 2;
      gravityTargetAngle = Math.PI / 2;
      gravityTransitionStartAngle = Math.PI / 2;
      gravityTransitionElapsed = GRAVITY_TRANSITION_DURATION;
      gravityTransitionActive = false;
      gravityVector = GRAVITY_DIRECTIONS[0];
      configureHazardsForLevel();
      celebrationParticles = [];
      penaltyParticles = [];
      penaltyFeedbackTime = 0;
      penaltyFeedbackPosition = { x: 0, y: 0 };

      if (levelValue) {
        levelValue.textContent = String(level);
      }
      if (levelNameValue) {
        levelNameValue.textContent = definition.name;
      }
      if (alignmentMessage) {
        alignmentMessage.hidden = true;
      }
      updateSelectedRingLabel();
      updateGravityStatus();
    }

    function showLevelCompleteScreen() {
      const completedLevel = LEVELS[level - 1];
      if (alignmentMessage) {
        alignmentMessage.hidden = true;
      }
      if (completionScoreValue) {
        completionScoreValue.textContent = String(score);
      }
      if (completionLivesValue) {
        completionLivesValue.textContent = String(lives);
      }
      if (completionScoreLabel) {
        completionScoreLabel.textContent = level === LEVELS.length ? "Final score:" : "Score:";
      }

      if (level === LEVELS.length) {
        if (levelCompleteScreen) {
          levelCompleteScreen.classList.add("is-final-victory");
        }
        if (levelCompleteTitle) {
          levelCompleteTitle.textContent = "CONGRATULATIONS! YOU'VE COMPLETED EMBER ASTROLABE!";
        }
        if (levelCompleteMessage) {
          levelCompleteMessage.textContent =
            "You have guided the astrolabe through every celestial alignment. The stars shine before dawn.";
        }
        if (continueButton) {
          continueButton.hidden = true;
        }
        if (replayButton) {
          replayButton.hidden = false;
        }
      } else {
        if (levelCompleteScreen) {
          levelCompleteScreen.classList.remove("is-final-victory");
        }
        if (levelCompleteTitle) {
          levelCompleteTitle.textContent = "LEVEL " + level + " COMPLETE";
        }
        if (levelCompleteMessage) {
          levelCompleteMessage.textContent =
            completedLevel.name + " is aligned. Continue to " + LEVELS[level].name + ".";
        }
        if (continueButton) {
          continueButton.hidden = false;
        }
        if (replayButton) {
          replayButton.hidden = true;
        }
      }

      playSound("levelComplete");
      setGameState(GAME_STATES.LEVEL_COMPLETE);
      if (level === LEVELS.length && replayButton) {
        replayButton.focus();
      } else if (continueButton) {
        continueButton.focus();
      }
    }

    function resetGame() {
      score = 0;
      lives = STARTING_LIVES;
      timeRemaining = DAWN_TIME_SECONDS;
      loadLevel(1);
      if (scoreValue) {
        scoreValue.textContent = "0";
      }
      if (livesValue) {
        livesValue.textContent = String(STARTING_LIVES);
      }
      if (finalScoreValue) {
        finalScoreValue.textContent = "0";
      }
      if (gameOverTitle) {
        gameOverTitle.textContent = "Adventure Over";
      }
      if (gameOverMessage) {
        gameOverMessage.textContent = "The embers faded before dawn.";
      }
      if (finalLevelValue) {
        finalLevelValue.textContent = LEVELS[0].name;
      }
      updateTimerDisplay();
    }

    function createCelebrationBurst() {
      const centerX = width * 0.5;
      const centerY = height * 0.56;

      celebrationParticles = Array.from({ length: CELEBRATION_PARTICLE_COUNT }, function (_, index) {
        const angle = (index / CELEBRATION_PARTICLE_COUNT) * FULL_TURN + (Math.random() - 0.5) * 0.12;
        const speed = 26 + Math.random() * 86;
        return {
          x: centerX,
          y: centerY,
          velocityX: Math.cos(angle) * speed,
          velocityY: Math.sin(angle) * speed,
          life: 0,
          lifetime: 0.9 + Math.random() * 0.8,
          radius: 1.4 + Math.random() * 3.2,
          isStar: index % 4 === 0
        };
      });
    }

    function checkPuzzleCompletion() {
      if (puzzleComplete || !RINGS.every(isRingAligned)) {
        return;
      }

      puzzleComplete = true;
      levelCompletionDelay = LEVEL_COMPLETION_DELAY;
      score += ALIGNMENT_REWARD;
      if (scoreValue) {
        scoreValue.textContent = String(score);
      }
      playSound("alignment");
      if (alignmentMessage) {
        alignmentMessage.hidden = false;
      }
      createCelebrationBurst();
      updateSelectedRingLabel();
    }

    function handleDirectionInput(key) {
      const arrowKeys = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"];
      if (!arrowKeys.includes(key)) {
        return;
      }

      if (state !== GAME_STATES.PLAYING && state !== GAME_STATES.PAUSED) {
        return;
      }

      if (state !== GAME_STATES.PLAYING || puzzleComplete) {
        return;
      }

      if (key === "ArrowUp") {
        selectedRingIndex = (selectedRingIndex - 1 + RINGS.length) % RINGS.length;
        updateSelectedRingLabel();
      } else if (key === "ArrowDown") {
        selectedRingIndex = (selectedRingIndex + 1) % RINGS.length;
        updateSelectedRingLabel();
      } else {
        const direction = key === "ArrowRight" ? 1 : -1;
        const ring = RINGS[selectedRingIndex];
        ring.rotation = (ring.rotation + direction * RING_ROTATION_STEP + FULL_TURN) % FULL_TURN;
        playSound("rotation");
        rotationActionsSinceShift += 1;
        if (rotationActionsSinceShift >= ROTATIONS_PER_GRAVITY_SHIFT) {
          shiftGravity();
        } else {
          updateGravityStatus();
        }
        updateSelectedRingLabel();
        checkHazardInteraction();
        if (state === GAME_STATES.PLAYING) {
          checkPuzzleCompletion();
        }
      }
    }

    function handleKeyDown(event) {
      const arrowKeys = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"];
      if (!arrowKeys.includes(event.key)) {
        return;
      }

      if (state !== GAME_STATES.PLAYING && state !== GAME_STATES.PAUSED) {
        return;
      }

      event.preventDefault();
      handleDirectionInput(event.key);
    }

    function init() {
      resizeCanvas();
      updateMuteButton();
      updateTimerDisplay();
      particles = Array.from({ length: PARTICLE_COUNT }, function () {
        return createParticle();
      });

      if (typeof ResizeObserver !== "undefined") {
        resizeObserver = new ResizeObserver(resizeCanvas);
        resizeObserver.observe(canvas);
      } else {
        window.addEventListener("resize", resizeCanvas);
      }

      document.addEventListener("keydown", handleKeyDown);

      if (howToPlayButton) {
        howToPlayButton.addEventListener("click", function () {
          if (state !== GAME_STATES.MENU) {
            return;
          }

          setGameState(GAME_STATES.INSTRUCTIONS);
          const title = document.getElementById("howToPlayTitle");
          if (title) {
            title.focus();
          }
        });
      }
      if (backToMenuButton) {
        backToMenuButton.addEventListener("click", function () {
          if (state !== GAME_STATES.INSTRUCTIONS) {
            return;
          }

          setGameState(GAME_STATES.MENU);
          if (howToPlayButton) {
            howToPlayButton.focus();
          }
        });
      }
      if (touchControls) {
        touchControls.querySelectorAll("button[data-key]").forEach(function (button) {
          button.addEventListener("click", function () {
            handleDirectionInput(button.dataset.key);
          });
        });
      }

      if (startButton) {
        startButton.addEventListener("click", function () {
          resetGame();
          setGameState(GAME_STATES.PLAYING);
          startAudio();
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
          resetGame();
          setGameState(GAME_STATES.PLAYING);
          startAudio();
        });
      }
      if (restartLevelButton) {
        restartLevelButton.addEventListener("click", function () {
          if (state !== GAME_STATES.PAUSED) {
            return;
          }

          loadLevel(level);
          setGameState(GAME_STATES.PLAYING);
        });
      }
      if (returnMenuButton) {
        returnMenuButton.addEventListener("click", function () {
          if (state !== GAME_STATES.PAUSED) {
            return;
          }

          resetGame();
          setGameState(GAME_STATES.MENU);
          if (startButton) {
            startButton.focus();
          }
        });
      }
      if (gameOverMenuButton) {
        gameOverMenuButton.addEventListener("click", function () {
          if (state !== GAME_STATES.GAME_OVER) {
            return;
          }

          resetGame();
          setGameState(GAME_STATES.MENU);
          if (startButton) {
            startButton.focus();
          }
        });
      }
      if (muteButton) {
        muteButton.addEventListener("click", function () {
          muted = !muted;
          updateMuteButton();
          updateAudioForState();
        });
      }
      if (continueButton) {
        continueButton.addEventListener("click", function () {
          if (state !== GAME_STATES.LEVEL_COMPLETE || level >= LEVELS.length) {
            return;
          }

          loadLevel(level + 1);
          setGameState(GAME_STATES.PLAYING);
        });
      }
      if (replayButton) {
        replayButton.addEventListener("click", function () {
          if (state !== GAME_STATES.LEVEL_COMPLETE || level !== LEVELS.length) {
            return;
          }

          resetGame();
          setGameState(GAME_STATES.PLAYING);
          startAudio();
        });
      }

      resetGame();
      setGameState(GAME_STATES.MENU);
      requestAnimationFrame(gameLoop);
    }

    function update(deltaTime) {
      if (state === GAME_STATES.PAUSED || width === 0 || height === 0) {
        return;
      }

      elapsedTime += deltaTime;
      if (state === GAME_STATES.PLAYING) {
        timeRemaining = Math.max(0, timeRemaining - deltaTime);
        updateTimerDisplay();
        if (timeRemaining === 0) {
          finishGame("dawn");
          return;
        }
        levelTransitionTime = Math.max(0, levelTransitionTime - deltaTime);
      }
      updateGravityTransition(deltaTime);
      if (state === GAME_STATES.PLAYING && levelCompletionDelay > 0) {
        levelCompletionDelay = Math.max(0, levelCompletionDelay - deltaTime);
        if (levelCompletionDelay === 0) {
          showLevelCompleteScreen();
        }
      }
      if (state === GAME_STATES.PLAYING && !puzzleComplete) {
        updateHazards(deltaTime);
      }

      particles.forEach(function (particle) {
        const crossWindX = -gravityVector.y * particle.drift;
        const crossWindY = gravityVector.x * particle.drift;
        particle.x += (gravityVector.x * particle.speed + crossWindX) * deltaTime;
        particle.y += (gravityVector.y * particle.speed + crossWindY) * deltaTime;
        particle.phase += deltaTime * 2;

        if (particle.x < -particle.radius) {
          particle.x = width + particle.radius;
        } else if (particle.x > width + particle.radius) {
          particle.x = -particle.radius;
        }
        if (particle.y < -particle.radius) {
          particle.y = height + particle.radius;
        } else if (particle.y > height + particle.radius) {
          particle.y = -particle.radius;
        }
      });

      celebrationParticles.forEach(function (particle) {
        particle.life += deltaTime;
        particle.x += particle.velocityX * deltaTime;
        particle.y += particle.velocityY * deltaTime;
      });
      celebrationParticles = celebrationParticles.filter(function (particle) {
        return particle.life < particle.lifetime;
      });
      penaltyParticles.forEach(function (particle) {
        particle.life += deltaTime;
        particle.x += particle.velocityX * deltaTime;
        particle.y += particle.velocityY * deltaTime;
      });
      penaltyParticles = penaltyParticles.filter(function (particle) {
        return particle.life < particle.lifetime;
      });
      penaltyFeedbackTime = Math.max(0, penaltyFeedbackTime - deltaTime);
    }

    function drawStar(x, y, outerRadius, innerRadius, points, color, glow) {
      context.save();
      context.translate(x, y);
      context.beginPath();

      for (let point = 0; point < points * 2; point += 1) {
        const angle = -Math.PI / 2 + (point * Math.PI) / points;
        const radius = point % 2 === 0 ? outerRadius : innerRadius;
        const pointX = Math.cos(angle) * radius;
        const pointY = Math.sin(angle) * radius;
        if (point === 0) {
          context.moveTo(pointX, pointY);
        } else {
          context.lineTo(pointX, pointY);
        }
      }

      context.closePath();
      context.fillStyle = color;
      context.shadowColor = glow;
      context.shadowBlur = outerRadius * 2;
      context.fill();
      context.restore();
    }

    function drawCelebrationParticles() {
      celebrationParticles.forEach(function (particle) {
        const progress = particle.life / particle.lifetime;
        const fade = 1 - progress;
        const twinkle = 0.75 + Math.sin(particle.life * 18) * 0.25;
        context.save();
        context.globalAlpha = fade * twinkle;

        if (particle.isStar) {
          drawStar(
            particle.x,
            particle.y,
            particle.radius * (1 - progress * 0.45),
            particle.radius * 0.35,
            4,
            "#ffe3a0",
            "rgba(255, 139, 54, 0.95)"
          );
        } else {
          context.beginPath();
          context.arc(particle.x, particle.y, particle.radius * (1 - progress * 0.55), 0, FULL_TURN);
          context.fillStyle = "#ffad58";
          context.shadowColor = "#ff7836";
          context.shadowBlur = particle.radius * 5;
          context.fill();
        }

        context.restore();
      });
    }

    function drawPenaltyFeedback() {
      if (penaltyFeedbackTime <= 0) {
        return;
      }

      const progress = penaltyFeedbackTime / HAZARD_FEEDBACK_DURATION;
      const fade = Math.min(1, progress * 2.5);
      context.save();
      context.fillStyle = "rgba(140, 32, 24, " + (0.12 * fade) + ")";
      context.fillRect(0, 0, width, height);

      context.beginPath();
      context.arc(
        penaltyFeedbackPosition.x,
        penaltyFeedbackPosition.y,
        8 + (1 - progress) * 28,
        0,
        FULL_TURN
      );
      context.strokeStyle = "rgba(255, 115, 72, " + fade + ")";
      context.lineWidth = 2;
      context.shadowColor = "#ff593f";
      context.shadowBlur = 14;
      context.stroke();
      context.shadowBlur = 0;

      penaltyParticles.forEach(function (particle) {
        const particleFade = 1 - particle.life / particle.lifetime;
        context.globalAlpha = particleFade;
        context.beginPath();
        context.arc(particle.x, particle.y, particle.radius * particleFade, 0, FULL_TURN);
        context.fillStyle = "#ff8758";
        context.shadowColor = "#ff4f38";
        context.shadowBlur = 8;
        context.fill();
      });

      context.globalAlpha = fade;
      context.fillStyle = "#ffd1b2";
      context.font = "700 12px system-ui, sans-serif";
      context.textAlign = "center";
      context.shadowColor = "#ff513d";
      context.shadowBlur = 12;
      context.fillText("CHARCOAL BURN — LIFE LOST", width * 0.5, height * 0.92);
      context.restore();
    }

    function drawRing(centerX, centerY, radius, ring, isSelected) {
      const isAligned = isRingAligned(ring);
      context.save();
      context.translate(centerX, centerY);

      context.save();
      context.rotate(-Math.PI / 2 + ring.targetRotation);
      context.beginPath();
      context.moveTo(0, -radius - 7);
      context.lineTo(0, -radius + 7);
      context.strokeStyle = isAligned ? "#fff0bc" : "rgba(224, 187, 111, 0.72)";
      context.lineWidth = isAligned ? 2 : 1.2;
      context.shadowColor = isAligned ? "rgba(255, 190, 92, 0.95)" : "rgba(222, 174, 88, 0.48)";
      context.shadowBlur = isAligned ? 14 : 5;
      context.stroke();
      drawStar(
        0,
        -radius - 11,
        isAligned ? 5 : 3.6,
        isAligned ? 2.2 : 1.5,
        4,
        isAligned ? "#fff0bc" : "#dfbd7d",
        isAligned ? "rgba(255, 177, 69, 0.95)" : "rgba(221, 172, 91, 0.55)"
      );
      context.restore();

      context.rotate(ring.rotation);

      if (isAligned) {
        context.beginPath();
        context.arc(0, 0, radius + 7, 0, FULL_TURN);
        context.strokeStyle = "rgba(255, 211, 135, 0.76)";
        context.lineWidth = 1.2;
        context.setLineDash([2, 8]);
        context.shadowColor = "rgba(255, 185, 90, 0.8)";
        context.shadowBlur = 9;
        context.stroke();
        context.setLineDash([]);
        context.shadowBlur = 0;
      }

      if (isSelected) {
        context.beginPath();
        context.arc(0, 0, radius + 10, 0, FULL_TURN);
        context.strokeStyle = "rgba(255, 150, 66, 0.78)";
        context.lineWidth = 1.5;
        context.setLineDash([3, 7]);
        context.shadowColor = "rgba(255, 116, 46, 0.9)";
        context.shadowBlur = 13;
        context.stroke();
        context.setLineDash([]);
        context.shadowBlur = 0;
      }

      context.beginPath();
      context.arc(0, 0, radius, 0, FULL_TURN);
      context.strokeStyle = isAligned
        ? "#ffe3a0"
        : isSelected
          ? "#f5ca7a"
          : "rgba(197, 158, 91, 0.78)";
      context.lineWidth = isAligned ? 3 : isSelected ? 2.8 : 2;
      context.shadowColor = isAligned
        ? "rgba(255, 192, 89, 0.95)"
        : isSelected
          ? "rgba(255, 153, 66, 0.85)"
          : "rgba(213, 171, 96, 0.38)";
      context.shadowBlur = isAligned ? 16 : isSelected ? 12 : 5;
      context.stroke();
      context.shadowBlur = 0;

      context.beginPath();
      context.arc(0, 0, radius - 4, 0, FULL_TURN);
      context.strokeStyle = "rgba(143, 111, 66, 0.62)";
      context.lineWidth = 0.8;
      context.stroke();

      context.beginPath();
      context.arc(0, 0, radius + 4, 0, FULL_TURN);
      context.strokeStyle = "rgba(222, 186, 116, 0.58)";
      context.lineWidth = 0.8;
      context.stroke();

      for (let mark = 0; mark < ring.divisions; mark += 1) {
        const isMajor = mark % ring.majorEvery === 0;
        const isCardinal = mark % (ring.divisions / 4) === 0;
        const innerMark = radius - (isMajor ? 6 : 2.5);
        const outerMark = radius + (isMajor ? 6 : 2.5);
        const angle = (mark / ring.divisions) * FULL_TURN;

        context.save();
        context.rotate(angle);
        context.beginPath();
        context.moveTo(0, -innerMark);
        context.lineTo(0, -outerMark);
        context.strokeStyle = isCardinal
          ? "#ffd78b"
          : isMajor
            ? "rgba(231, 194, 123, 0.92)"
            : "rgba(190, 160, 111, 0.64)";
        context.lineWidth = isCardinal ? 2 : isMajor ? 1.5 : 0.8;
        context.stroke();

        if (isMajor) {
          drawStar(
            0,
            -radius,
            isCardinal ? 4 : 2.4,
            isCardinal ? 1.8 : 1,
            4,
            isSelected ? "#ffbd68" : "#dfbd7d",
            isSelected ? "rgba(255, 127, 48, 0.9)" : "rgba(220, 174, 93, 0.4)"
          );
        }
        context.restore();
      }

      context.restore();
    }

    function drawHazardZones(centerX, centerY, outerRadius) {
      hazards.forEach(function (hazard) {
        const ringRadius = outerRadius * RINGS[hazard.ringIndex].radiusScale;
        const isDangerous = hazard.phase === "danger";
        const isWarning = hazard.phase === "warning";
        const phasePulse = 0.78 + Math.sin(elapsedTime * (isDangerous ? 11 : 6)) * 0.16;
        const zoneAlpha = isDangerous ? phasePulse : isWarning ? 0.82 : 0.32;

        context.save();
        context.globalAlpha = zoneAlpha;

        for (let puff = 0; puff < 3; puff += 1) {
          const angle =
            hazard.angle +
            (puff - 1) * hazard.halfWidth * 0.68 +
            Math.sin(elapsedTime * 1.7 + puff + hazard.id) * 0.025;
          const puffX = centerX + Math.cos(angle) * ringRadius;
          const puffY = centerY + Math.sin(angle) * ringRadius;
          const puffRadius = 13 + puff * 2;
          const smoke = context.createRadialGradient(
            puffX,
            puffY,
            1,
            puffX,
            puffY,
            puffRadius
          );
          smoke.addColorStop(0, "rgba(93, 88, 82, 0.28)");
          smoke.addColorStop(0.55, "rgba(70, 70, 73, 0.16)");
          smoke.addColorStop(1, "rgba(54, 57, 64, 0)");
          context.fillStyle = smoke;
          context.fillRect(
            puffX - puffRadius,
            puffY - puffRadius,
            puffRadius * 2,
            puffRadius * 2
          );
        }

        context.beginPath();
        context.arc(
          centerX,
          centerY,
          ringRadius,
          hazard.angle - hazard.halfWidth,
          hazard.angle + hazard.halfWidth
        );
        context.strokeStyle = isDangerous
          ? "#ff6846"
          : isWarning
            ? "#ffd08a"
            : "#a78360";
        context.lineWidth = isDangerous ? 10 : isWarning ? 8 : 5;
        context.lineCap = "round";
        context.setLineDash(isWarning ? [3, 5] : []);
        context.shadowColor = isDangerous ? "#ff4b32" : "#ffad5e";
        context.shadowBlur = isDangerous ? 16 : isWarning ? 9 : 3;
        context.stroke();
        context.setLineDash([]);
        context.shadowBlur = 0;

        hazard.embers.forEach(function (ember) {
          const angle =
            hazard.angle +
            ember.offset * hazard.halfWidth +
            Math.sin(ember.phase) * 0.018;
          const emberRadius = ringRadius + ember.radialOffset;
          const emberX = centerX + Math.cos(angle) * emberRadius;
          const emberY = centerY + Math.sin(angle) * emberRadius;
          const flicker = 0.55 + Math.sin(ember.phase * 2) * 0.3;
          context.beginPath();
          context.arc(emberX, emberY, ember.radius, 0, FULL_TURN);
          context.fillStyle = isDangerous ? "#ff8050" : "#e4ae69";
          context.shadowColor = isDangerous ? "#ff4b32" : "#ffb45c";
          context.shadowBlur = ember.radius * 5 * flicker;
          context.fill();
        });

        if (isDangerous || isWarning) {
          const labelRadius = ringRadius + 18;
          const labelX = Math.max(
            32,
            Math.min(width - 32, centerX + Math.cos(hazard.angle) * labelRadius)
          );
          const labelY = Math.max(
            12,
            Math.min(height - 10, centerY + Math.sin(hazard.angle) * labelRadius + 12)
          );
          context.font = "700 9px system-ui, sans-serif";
          context.textAlign = "center";
          context.lineWidth = 3;
          context.strokeStyle = "rgba(12, 16, 23, 0.92)";
          context.strokeText(isDangerous ? "DRAFT!" : "WARNING", labelX, labelY);
          context.fillStyle = isDangerous ? "#ff9b7b" : "#ffe0a2";
          context.shadowColor = isDangerous ? "#ff4b32" : "#ffad5e";
          context.shadowBlur = 7;
          context.fillText(isDangerous ? "DRAFT!" : "WARNING", labelX, labelY);
          context.shadowBlur = 0;
        }

        context.restore();
      });
    }

    function drawControlSigil() {
      const point = getControlPoint(selectedRingIndex);
      drawStar(
        point.x,
        point.y,
        5.2,
        2.1,
        4,
        "#fff0bc",
        "rgba(255, 129, 55, 0.98)"
      );
    }

    function drawGravityIndicator(centerX, centerY, outerRadius) {
      const indicatorRadius = Math.max(12, Math.min(20, outerRadius * 0.075));
      const indicatorX = centerX + outerRadius * 1.12;
      const indicatorY = centerY - outerRadius * 0.78;
      const directionAngle = Math.atan2(gravityVector.y, gravityVector.x);

      context.save();
      context.beginPath();
      context.arc(indicatorX, indicatorY, indicatorRadius, 0, FULL_TURN);
      context.fillStyle = "rgba(12, 17, 26, 0.88)";
      context.strokeStyle = "rgba(223, 188, 120, 0.72)";
      context.lineWidth = 1;
      context.shadowColor = "rgba(255, 151, 72, 0.58)";
      context.shadowBlur = gravityTransitionActive ? 12 : 6;
      context.fill();
      context.stroke();
      context.shadowBlur = 0;

      context.translate(indicatorX, indicatorY);
      context.rotate(directionAngle);
      context.beginPath();
      context.moveTo(-indicatorRadius * 0.4, 0);
      context.lineTo(indicatorRadius * 0.35, 0);
      context.moveTo(indicatorRadius * 0.08, -indicatorRadius * 0.24);
      context.lineTo(indicatorRadius * 0.38, 0);
      context.lineTo(indicatorRadius * 0.08, indicatorRadius * 0.24);
      context.strokeStyle = "#ffd58a";
      context.lineWidth = 1.7;
      context.lineCap = "round";
      context.lineJoin = "round";
      context.stroke();
      context.restore();
    }

    function drawAstrolabe() {
      const outerRadius = Math.min(width, height) * 0.37;
      const centerX = width * 0.5;
      const centerY = height * 0.56;

      if (outerRadius < 24) {
        return;
      }

      const backplate = context.createRadialGradient(
        centerX,
        centerY,
        outerRadius * 0.12,
        centerX,
        centerY,
        outerRadius * 1.18
      );
      backplate.addColorStop(0, "rgba(30, 34, 43, 0.16)");
      backplate.addColorStop(0.72, "rgba(17, 21, 29, 0.1)");
      backplate.addColorStop(1, "rgba(9, 13, 22, 0)");
      context.fillStyle = backplate;
      context.fillRect(
        centerX - outerRadius * 1.2,
        centerY - outerRadius * 1.2,
        outerRadius * 2.4,
        outerRadius * 2.4
      );

      RINGS.forEach(function (ring, index) {
        drawRing(
          centerX,
          centerY,
          outerRadius * ring.radiusScale,
          ring,
          index === selectedRingIndex
        );
      });
      drawHazardZones(centerX, centerY, outerRadius);
      drawControlSigil();
      drawGravityIndicator(centerX, centerY, outerRadius);

      for (let starIndex = 0; starIndex < 8; starIndex += 1) {
        const angle = (starIndex / 8) * FULL_TURN - Math.PI / 8;
        const starRadius = outerRadius * 1.1;
        const pulse = 0.72 + Math.sin(elapsedTime * 2 + starIndex) * 0.18;
        drawStar(
          centerX + Math.cos(angle) * starRadius,
          centerY + Math.sin(angle) * starRadius,
          2.6 * pulse,
          0.9 * pulse,
          4,
          "rgba(255, 183, 99, 0.88)",
          "rgba(255, 117, 48, 0.75)"
        );
      }

      const hubRadius = outerRadius * 0.18;
      context.beginPath();
      context.arc(centerX, centerY, hubRadius, 0, FULL_TURN);
      context.fillStyle = "rgba(16, 20, 28, 0.92)";
      context.fill();
      context.strokeStyle = "rgba(228, 185, 106, 0.88)";
      context.lineWidth = 1.7;
      context.shadowColor = "rgba(255, 135, 56, 0.65)";
      context.shadowBlur = 10;
      context.stroke();
      context.shadowBlur = 0;

      context.beginPath();
      context.arc(centerX, centerY, hubRadius * 0.72, 0, FULL_TURN);
      context.strokeStyle = "rgba(183, 143, 80, 0.7)";
      context.lineWidth = 1;
      context.stroke();

      const starSize = Math.max(8, outerRadius * 0.105);
      context.save();
      context.translate(centerX, centerY);
      context.rotate(elapsedTime * 0.12);
      drawStar(
        0,
        0,
        starSize,
        starSize * 0.34,
        8,
        "#ffc56f",
        "rgba(255, 112, 42, 0.95)"
      );
      context.restore();

      context.beginPath();
      context.arc(centerX, centerY, 2.5, 0, FULL_TURN);
      context.fillStyle = "#fff0bc";
      context.shadowColor = "#ff8b45";
      context.shadowBlur = 12;
      context.fill();
      context.shadowBlur = 0;
    }

    function drawLevelTransition() {
      if (levelTransitionTime <= 0) {
        return;
      }

      const progress = levelTransitionTime / LEVEL_TRANSITION_DURATION;
      const glowStrength = Math.sin(progress * Math.PI) * 0.18;
      const radius = Math.max(width, height) * 0.72;
      const transitionGlow = context.createRadialGradient(
        width * 0.5,
        height * 0.56,
        0,
        width * 0.5,
        height * 0.56,
        radius
      );
      transitionGlow.addColorStop(0, "rgba(255, 195, 120, " + glowStrength + ")");
      transitionGlow.addColorStop(1, "rgba(255, 139, 54, 0)");
      context.save();
      context.globalCompositeOperation = "screen";
      context.fillStyle = transitionGlow;
      context.fillRect(0, 0, width, height);
      context.restore();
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

      drawLevelTransition();
      particles.forEach(function (particle) {
        const flicker = 0.55 + Math.sin(particle.phase + elapsedTime) * 0.25;
        context.beginPath();
        context.arc(particle.x, particle.y, particle.radius, 0, FULL_TURN);
        context.fillStyle = "rgba(255, 151, 72, " + particle.glow * flicker + ")";
        context.shadowBlur = particle.radius * 5;
        context.shadowColor = "rgba(255, 108, 38, 0.55)";
        context.fill();
      });

      context.shadowBlur = 0;
      if (state === GAME_STATES.PLAYING || state === GAME_STATES.PAUSED) {
        drawAstrolabe();
        drawCelebrationParticles();
      }
      drawPenaltyFeedback();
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