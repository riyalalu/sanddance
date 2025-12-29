// PERFORMANCE FIX: Crucial for high-volume calculation
p5.disableFriendlyErrors = true; 

// --- Configuration & Layout ---
const TOTAL_WIDTH = 1920;
const TOTAL_HEIGHT = 1080;
const GAP = 50; 

const SIDEBAR_W = 450;
const CANVAS_W = TOTAL_WIDTH - SIDEBAR_W - (GAP * 3);
const CANVAS_H = TOTAL_HEIGHT - (GAP * 2);

const WEBCAM_W = SIDEBAR_W;
const WEBCAM_H = 340; 
const SLIDER_BOX_W = SIDEBAR_W;
const SLIDER_BOX_H = 220;

const CANVAS_X = GAP;
const CANVAS_Y = GAP;
const SIDEBAR_X = CANVAS_X + CANVAS_W + GAP;
const WEBCAM_Y = GAP;
const SLIDER_Y = WEBCAM_Y + WEBCAM_H + GAP;

const COLOR_BG = '#3f332d';
const COLOR_BLOCK = '#3f332d';
const COLOR_PARTICLE = '#97dbd9'; 
const PARTICLE_SIZE = 4;

let video, handPose, hands = [];
let stableM = 1, stableN = 1, prevM = 1, prevN = 1;
let particles = [];
let patternShouldForm = false;
let lastScatterTime = 0;
const SCATTER_DURATION = 500;
const L_SCALE = CANVAS_W / 3;

let movementNoise, movementFilter, reverb, mainFilter;
let settleOscillators = [];
const NUM_OSCILLATORS = 6;

// SLIDER START POSITION: Set to 1 to start fully on the right
let atmosphereValue = 1; 
let lastAtmosphereValue = 1; 

const DB_MINOR = [0, 2, 3, 5, 7, 8, 10];

function preload() {
  handPose = ml5.handPose({ maxHands: 2 });
}

function setup() {
  pixelDensity(1); 
  
  let cnv = createCanvas(TOTAL_WIDTH, TOTAL_HEIGHT);
  cnv.parent('canvas-target');

  video = createCapture(VIDEO);
  video.size(WEBCAM_W, WEBCAM_H);
  video.hide();
  handPose.detectStart(video, results => { hands = results; });

  setupAudio();
  
  for (let i = 0; i < 9000; i++) particles.push(new Particle());
  
  let btn = createButton('RECORD (60FPS)');
  btn.parent('ui-controls');
  btn.mousePressed(toggleRecording);
}

function getEmotion(freq) {
  if (freq < 25)  return "SHAME";
  if (freq < 40)  return "GUILT";
  if (freq < 62)  return "APATHY";
  if (freq < 87)  return "GRIEF";
  if (freq < 112) return "FEAR";
  if (freq < 137) return "DESIRE";
  if (freq < 162) return "ANGER";
  if (freq < 187) return "PRIDE";
  if (freq < 225) return "COURAGE";
  if (freq < 280) return "NEUTRALITY";
  if (freq < 330) return "WILLINGNESS";
  if (freq < 375) return "ACCEPTANCE";
  if (freq < 450) return "REASON";
  if (freq < 520) return "LOVE";
  if (freq < 570) return "JOY";
  if (freq < 650) return "PEACE";
  return "ENLIGHTENMENT";
}

function draw() {
  background(COLOR_BG);

  updateMNFromHands();
  handleCustomSlider(); 

  let changeSpeed = Math.abs(stableM - prevM) + Math.abs(stableN - prevN);

  drawUIBlock(CANVAS_X, CANVAS_Y, CANVAS_W, CANVAS_H, "");
  push();
  translate(CANVAS_X, CANVAS_Y);
  let settled = 0;
  for (let p of particles) {
    if (changeSpeed > 0.1) p.applyForce(p5.Vector.random2D().mult(2.5));
    p.behave(patternShouldForm);
    p.display();
    if (p.isSettled) settled++;
  }
  pop();

  drawUIBlock(SIDEBAR_X, WEBCAM_Y, WEBCAM_W, WEBCAM_H, "WEBCAM");
  image(video, SIDEBAR_X, WEBCAM_Y, WEBCAM_W, WEBCAM_H);
  
  let currentFreq = 70 * Math.sqrt(stableM * stableM + stableN * stableN);
  drawHandOverlay(SIDEBAR_X, WEBCAM_Y, currentFreq);

  drawUIBlock(SIDEBAR_X, SLIDER_Y, SLIDER_BOX_W, SLIDER_BOX_H, "ATMOSPHERE SLIDER");
  drawCustomSlider(SIDEBAR_X + 50, SLIDER_Y + 140, SLIDER_BOX_W - 100);

  updateAudioEngine(settled, 9000 - settled, changeSpeed);
  prevM = stableM;
  prevN = stableN;
}

function drawUIBlock(x, y, w, h, label) {
  fill(COLOR_BLOCK);
  noStroke();
  rect(x, y, w, h);
  if (label !== "") {
    push();
    fill(COLOR_PARTICLE);
    textAlign(CENTER);
    textSize(28);
    textStyle(BOLD);
    textFont('Courier Prime');
    stroke(COLOR_BG);
    strokeWeight(0.5); 
    text(label, x + w / 2, y + 50);
    pop();
  }
}

function drawCustomSlider(x, y, w) {
  stroke(255, 50);
  strokeWeight(4);
  line(x, y, x + w, y);
  
  // handleX is calculated based on atmosphereValue (which starts at 1)
  let handleX = map(atmosphereValue, 0, 1, x, x + w);
  noStroke();
  fill(COLOR_PARTICLE);
  circle(handleX, y, 35);
  fill(COLOR_BG);
  circle(handleX, y, 12);
}

function handleCustomSlider() {
  if (mouseIsPressed) {
    let sX = SIDEBAR_X + 50;
    let sW = SLIDER_BOX_W - 100;
    let canvasMouseX = (mouseX / width) * TOTAL_WIDTH;
    let canvasMouseY = (mouseY / height) * TOTAL_HEIGHT;
    if (canvasMouseX > sX - 50 && canvasMouseX < sX + sW + 50 &&
        canvasMouseY > SLIDER_Y && canvasMouseY < SLIDER_Y + SLIDER_BOX_H) {
      atmosphereValue = constrain(map(canvasMouseX, sX, sX + sW, 0, 1), 0, 1);
    }
  }
}

function drawHandOverlay(offX, offY, freq) {
  let sx = WEBCAM_W / video.width;
  let sy = WEBCAM_H / video.height;
  let emotion = getEmotion(freq);

  push();
  translate(offX, offY);
  for (let hand of hands) {
    let thumb = hand.keypoints[4];
    let index = hand.keypoints[8];

    stroke(255);
    strokeWeight(3);
    line(thumb.x * sx, thumb.y * sy, index.x * sx, index.y * sy);

    let midX = (thumb.x + index.x) / 2 * sx;
    let midY = (thumb.y + index.y) / 2 * sy;

    noStroke();
    fill(255);
    textSize(20);
    textFont('Courier Prime');
    textStyle(BOLD);
    textAlign(LEFT);
    text(emotion, midX + 20, midY);
  }
  pop();
}

class Particle {
  constructor() {
    this.pos = createVector(random(CANVAS_W), random(CANVAS_H));
    this.vel = createVector(0, 0);
    this.acc = createVector(0, 0);
    this.maxSpeed = 3.5;
    this.isSettled = false;
  }
  applyForce(f) { this.acc.add(f); }
  behave(forming) {
    if (millis() < lastScatterTime + SCATTER_DURATION) {
      this.applyForce(p5.Vector.random2D().mult(1.2));
      this.isSettled = false;
    } else if (forming) {
      let val = this.getChladniValue(this.pos.x, this.pos.y);
      if (val < 0.025) {
        this.vel.mult(0.6); 
        this.isSettled = true;
      } else {
        let d = 3;
        let vx = this.getChladniValue(this.pos.x + d, this.pos.y) - this.getChladniValue(this.pos.x - d, this.pos.y);
        let vy = this.getChladniValue(this.pos.x, this.pos.y + d) - this.getChladniValue(this.pos.x, this.pos.y - d);
        this.applyForce(createVector(-vx, -vy).normalize().mult(0.6));
        this.vel.mult(0.96);
        this.isSettled = false;
      }
    }
    this.vel.add(this.acc);
    this.vel.limit(this.maxSpeed);
    this.pos.add(this.vel);
    this.acc.mult(0);
    if (this.pos.x < 0) this.pos.x = CANVAS_W;
    if (this.pos.x > CANVAS_W) this.pos.x = 0;
    if (this.pos.y < 0) this.pos.y = CANVAS_H;
    if (this.pos.y > CANVAS_H) this.pos.y = 0;
  }
  getChladniValue(x, y) {
    let sx = map(x, 0, CANVAS_W, -L_SCALE, L_SCALE);
    let sy = map(y, 0, CANVAS_H, -L_SCALE, L_SCALE);
    let term1 = Math.cos(stableN * Math.PI * sx / L_SCALE) * Math.cos(stableM * Math.PI * sy / L_SCALE);
    let term2 = Math.cos(stableM * Math.PI * sx / L_SCALE) * Math.cos(stableN * Math.PI * sy / L_SCALE);
    return Math.abs(term1 - term2);
  }
  display() {
    fill(COLOR_PARTICLE);
    noStroke();
    rect(this.pos.x, this.pos.y, PARTICLE_SIZE, PARTICLE_SIZE);
  }
}

function setupAudio() {
  userStartAudio();
  movementNoise = new p5.Noise('white');
  movementNoise.start(); movementNoise.amp(0);
  movementFilter = new p5.Filter('lowpass');
  movementNoise.disconnect(); movementNoise.connect(movementFilter);
  mainFilter = new p5.Filter('lowpass');
  reverb = new p5.Reverb();
  for (let i = 0; i < NUM_OSCILLATORS; i++) {
    let osc = new p5.Oscillator('sawtooth');
    osc.start(); osc.amp(0); osc.disconnect(); osc.connect(mainFilter);
    settleOscillators.push(osc);
  }
  movementFilter.connect(reverb);
  mainFilter.connect(reverb);
}

function updateAudioEngine(settled, moving, speed) {
  movementNoise.amp(map(moving, 0, 9000, 0, 0.07), 0.1);
  movementFilter.freq(map(moving, 0, 9000, 200, 1500));
  reverb.drywet(map(atmosphereValue, 0, 1, 0.2, 0.7));
  mainFilter.freq(map(atmosphereValue, 0, 1, 8000, 800), 0.2);
  let baseFreq = 70 * Math.sqrt(stableM*stableM + stableN*stableN);
  let detune = map(atmosphereValue, 0, 1, 1.002, 1.015);
  const intervals = [1.0, detune, 1.25, 1.5, 1.5 * detune, 2.0];
  let attack = constrain(map(speed, 0, 10, 0.3, 0.05) + atmosphereValue * 0.4, 0.05, 1.0);
  for (let i = 0; i < NUM_OSCILLATORS; i++) {
    let osc = settleOscillators[i];
    let freq = quantizeToDbMinor(baseFreq * intervals[i]);
    osc.freq(freq, attack);
    let targetAmp = patternShouldForm ? (map(settled, 0, 9000, 0, 0.3) / (i === 0 ? 1 : 3)) : 0;
    osc.amp(targetAmp, attack);
  }
}

function quantizeToDbMinor(f) {
  let midi = 69 + 12 * Math.log2(f / 440);
  let note = (midi - 61) % 12;
  if (note < 0) note += 12;
  let closest = DB_MINOR.reduce((a, b) => Math.abs(b - note) < Math.abs(a - note) ? b : a);
  let qMidi = Math.floor((midi - 61) / 12) * 12 + 61 + closest;
  qMidi += map(atmosphereValue, 0, 1, 12, -12);
  return 440 * Math.pow(2, (qMidi - 69) / 12);
}

function updateMNFromHands() {
  let l = hands.find(h => h.handedness === "Left");
  let r = hands.find(h => h.handedness === "Right");
  let info = select('#info-display');
  let baseText = "PRESS 'S' TO SCATTER.<br>THE SYSTEM MAY TAKE TIME TO CALIBERATE. BE PATIENT.<br>IF THE SYSTEM IS HAVING TROUBLE READING YOUR MOVEMENTS, REMOVE YOUR HAND FROM THE FRAME AND TRY AGAIN.";

  if (l && r && millis() > lastScatterTime + SCATTER_DURATION) {
    patternShouldForm = true;
    stableM = floor(map(dist(l.keypoints[4].x, l.keypoints[4].y, l.keypoints[8].x, l.keypoints[8].y), 10, 150, 1, 15));
    stableN = floor(map(dist(r.keypoints[4].x, r.keypoints[4].y, r.keypoints[8].x, r.keypoints[8].y), 10, 150, 1, 15));
    if (info) info.html(`M: ${stableM} | N: ${stableN}<br>${baseText}`);
  } else {
    patternShouldForm = false;
    if (info) info.html(baseText);
  }
}

function keyPressed() { if (key === 's' || key === 'S') lastScatterTime = millis(); }

let recorder, recordedChunks = [];
let isRecording = false;
function toggleRecording() {
  if (!isRecording) {
    let stream = document.querySelector('canvas').captureStream(60);
    recorder = new MediaRecorder(stream, { mimeType: 'video/webm; codecs=vp9', videoBitsPerSecond: 12000000 });
    recorder.ondataavailable = e => recordedChunks.push(e.data);
    recorder.onstop = saveVideo;
    recorder.start();
    isRecording = true;
  } else { recorder.stop(); isRecording = false; }
}
function saveVideo() {
  let blob = new Blob(recordedChunks, { type: 'video/webm' });
  let a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `chladni_${Date.now()}.webm`;
  a.click();
  recordedChunks = [];
}