import {
  AmbientLight,
  CanvasTexture,
  Color,
  DirectionalLight,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  Shape,
  SRGBColorSpace,
  WebGLRenderer,
} from "three";
import pensLogo from "@/assets/pens-logo.png";
import { getInitials } from "@/lib/utils";

export interface IdCardData {
  nama: string;
  nrp?: string;
  prodi?: string;
  peran?: string;
  fotoUrl?: string;
}

export const ID_CARD_START_ANGLE = Math.PI - 0.34;

const CARD_WIDTH = 3.4;
const CARD_HEIGHT = 2.125;
const CARD_DEPTH = 0.07;
const CARD_RADIUS = 0.18;
const TEXTURE_WIDTH = 1024;
const TEXTURE_HEIGHT = 640;

const PAPER = "#F7F3EB";
const PENS_RED = "#E5232B";
const DARK_RED = "#4A1117";
const NAVY = "#182456";
const PINK_TEXT = "#C4528A";
const DISPLAY = '"Arial Black", "Arial Bold", Arial, sans-serif';
const MONO = '"Courier New", ui-monospace, monospace';
const BODY = '"Trebuchet MS", "Segoe UI", Arial, sans-serif';

function seededRandom(seed: number) {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

function roundedRectPath(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  context.beginPath();
  context.moveTo(x + radius, y);
  context.lineTo(x + width - radius, y);
  context.quadraticCurveTo(x + width, y, x + width, y + radius);
  context.lineTo(x + width, y + height - radius);
  context.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  context.lineTo(x + radius, y + height);
  context.quadraticCurveTo(x, y + height, x, y + height - radius);
  context.lineTo(x, y + radius);
  context.quadraticCurveTo(x, y, x + radius, y);
  context.closePath();
}

function roundedShape(width: number, height: number, radius: number) {
  const shape = new Shape();
  const x = -width / 2;
  const y = -height / 2;
  shape.moveTo(x + radius, y);
  shape.lineTo(x + width - radius, y);
  shape.quadraticCurveTo(x + width, y, x + width, y + radius);
  shape.lineTo(x + width, y + height - radius);
  shape.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  shape.lineTo(x + radius, y + height);
  shape.quadraticCurveTo(x, y + height, x, y + height - radius);
  shape.lineTo(x, y + radius);
  shape.quadraticCurveTo(x, y, x + radius, y);
  return shape;
}

function fitLines(
  context: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
) {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (!current || context.measureText(candidate).width <= maxWidth) {
      current = candidate;
      continue;
    }
    lines.push(current);
    current = word;
    if (lines.length === maxLines) break;
  }
  if (current && lines.length < maxLines) lines.push(current);
  const joined = lines.join(" ");
  if (lines.length === maxLines && joined !== words.join(" ")) {
    let last = lines[maxLines - 1];
    while (last.length > 1 && context.measureText(`${last}…`).width > maxWidth) {
      last = last.slice(0, -1);
    }
    lines[maxLines - 1] = `${last}…`;
  }
  return lines;
}

function drawCover(
  context: CanvasRenderingContext2D,
  image: HTMLImageElement,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  const scale = Math.max(width / image.width, height / image.height);
  const drawWidth = image.width * scale;
  const drawHeight = image.height * scale;
  context.save();
  roundedRectPath(context, x, y, width, height, radius);
  context.clip();
  context.drawImage(
    image,
    x + (width - drawWidth) / 2,
    y + (height - drawHeight) / 2,
    drawWidth,
    drawHeight,
  );
  context.restore();
}

function paintPaper(context: CanvasRenderingContext2D, seed: number) {
  context.fillStyle = PAPER;
  context.fillRect(0, 0, TEXTURE_WIDTH, TEXTURE_HEIGHT);
  const random = seededRandom(seed);
  context.fillStyle = "rgba(24, 36, 86, 0.05)";
  for (let index = 0; index < 320; index++) {
    context.fillRect(
      random() * TEXTURE_WIDTH,
      random() * TEXTURE_HEIGHT,
      1 + random() * 2,
      1 + random() * 2,
    );
  }
}

function drawBlobs(context: CanvasRenderingContext2D) {
  context.save();
  context.fillStyle = "rgba(190, 216, 232, 0.55)";
  const blobs = [
    [150, 420, 150, 90],
    [250, 520, 110, 70],
    [720, 330, 170, 100],
    [820, 470, 120, 80],
    [470, 560, 130, 60],
  ];
  for (const [x, y, radiusX, radiusY] of blobs) {
    context.beginPath();
    context.ellipse(x, y, radiusX, radiusY, 0, 0, Math.PI * 2);
    context.fill();
  }
  context.restore();
}

function drawPensLogo(
  context: CanvasRenderingContext2D,
  logo: HTMLImageElement | undefined,
  x: number,
  y: number,
  size: number,
  alpha = 1,
) {
  if (!logo) return;
  context.save();
  context.globalAlpha = alpha;
  context.drawImage(logo, x, y, size, size);
  context.restore();
}

function paintFront(context: CanvasRenderingContext2D, logo?: HTMLImageElement) {
  context.clearRect(0, 0, TEXTURE_WIDTH, TEXTURE_HEIGHT);
  paintPaper(context, 21);
  drawBlobs(context);

  // Pita merah di atas, sejajar dengan sisi satunya.
  context.fillStyle = PENS_RED;
  context.fillRect(0, 0, TEXTURE_WIDTH, 96);
  context.fillStyle = "rgba(255, 255, 255, 0.18)";
  context.fillRect(0, 78, TEXTURE_WIDTH, 10);
  context.fillRect(0, 90, TEXTURE_WIDTH, 2);

  context.fillStyle = "#FFFFFF";
  context.font = `700 44px ${DISPLAY}`;
  context.fillText("ATTENTION :", 48, 62);

  context.fillStyle = "#FFFFFF";
  roundedRectPath(context, 902, 11, 74, 74, 14);
  context.fill();
  drawPensLogo(context, logo, 910, 19, 58);

  const bullets = [
    "This card is only used for transactions in the EEPIS environment",
    "This card uses include for attendance parking services, MIS access, facility access, billing",
    "This card is not for a student card or employee card",
    "This card usage adhered to the terms and conditions specified",
    "If you find this card, please returned to the EEPIS",
  ];

  const textWidth = 900;
  let cursorY = 164;
  bullets.forEach((bullet, index) => {
    const color = index % 2 === 0 ? NAVY : PINK_TEXT;
    context.fillStyle = color;
    context.beginPath();
    context.arc(58, cursorY - 8, 7, 0, Math.PI * 2);
    context.fill();

    context.font = `700 21px ${BODY}`;
    const lines = fitLines(context, bullet, textWidth, 3);
    lines.forEach((line, lineIndex) => {
      context.fillText(line, 84, cursorY + lineIndex * 27);
    });
    cursorY += lines.length * 27 + 14;
  });

  // Pita kontak bawah.
  context.fillStyle = DARK_RED;
  context.fillRect(0, 574, TEXTURE_WIDTH, TEXTURE_HEIGHT - 574);
  context.fillStyle = "#FFFFFF";
  context.font = `700 19px ${MONO}`;
  context.fillText("http://www.pens.ac.id  |  email : pens@pens.ac.id", 48, 612);
}

function drawField(
  context: CanvasRenderingContext2D,
  labelText: string,
  valueText: string,
  x: number,
  y: number,
  options: { size: number; font?: string; maxLines?: number; maxWidth?: number },
) {
  context.fillStyle = NAVY;
  context.font = `700 15px ${BODY}`;
  context.textAlign = "left";
  context.fillText(labelText, x, y);

  context.fillStyle = "#152049";
  context.font = `700 ${options.size}px ${options.font ?? BODY}`;
  const lines = fitLines(context, valueText, options.maxWidth ?? 566, options.maxLines ?? 1);
  lines.forEach((line, index) => {
    context.fillText(line, x, y + 30 + index * (options.size + 8));
  });
  return y + 30 + lines.length * (options.size + 8) + 20;
}

function paintBack(
  context: CanvasRenderingContext2D,
  data: IdCardData,
  photo?: HTMLImageElement,
  logo?: HTMLImageElement,
) {
  context.clearRect(0, 0, TEXTURE_WIDTH, TEXTURE_HEIGHT);
  paintPaper(context, 42);
  drawBlobs(context);

  // Pita merah atas, sejajar dengan sisi depan.
  context.fillStyle = PENS_RED;
  context.fillRect(0, 0, TEXTURE_WIDTH, 88);
  context.fillStyle = "#FFFFFF";
  context.font = `700 42px ${DISPLAY}`;
  context.fillText("EEPIS SMART CARD", 48, 58);
  context.fillStyle = "rgba(255, 255, 255, 0.45)";
  context.fillRect(48, 70, 320, 3);

  // Foto anggota tanpa bingkai.
  const photoX = 58;
  const photoY = 124;
  const photoWidth = 272;
  const photoHeight = 340;

  if (photo) {
    drawCover(context, photo, photoX, photoY, photoWidth, photoHeight, 6);
  } else {
    context.fillStyle = "#E8EEF4";
    context.fillRect(photoX, photoY, photoWidth, photoHeight);
    context.fillStyle = NAVY;
    context.beginPath();
    context.arc(photoX + photoWidth / 2, photoY + 130, 56, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.ellipse(photoX + photoWidth / 2, photoY + 320, 102, 92, 0, Math.PI, Math.PI * 2);
    context.fill();
    context.fillStyle = "#FFFFFF";
    context.font = `700 36px ${DISPLAY}`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(getInitials(data.nama), photoX + photoWidth / 2, photoY + 132);
    context.textAlign = "left";
    context.textBaseline = "alphabetic";
  }

  // Garis pemisah tipis ala kartu asli.
  context.strokeStyle = "rgba(24, 36, 86, 0.5)";
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(372, 124);
  context.lineTo(372, 548);
  context.stroke();

  const columnX = 402;
  context.fillStyle = PENS_RED;
  context.font = `700 32px ${DISPLAY}`;
  context.fillText("STUDENT", columnX, 166);

  let cursorY = 214;
  cursorY = drawField(context, "NAME", data.nama.toUpperCase(), columnX, cursorY, {
    size: 30,
    font: DISPLAY,
    maxLines: 2,
  });
  cursorY = drawField(context, "NRP", data.nrp || "—", columnX, cursorY, {
    size: 27,
    font: MONO,
  });
  cursorY = drawField(
    context,
    "STUDY PROGRAM",
    (data.prodi || "PENS PSDKU LAMONGAN").toUpperCase(),
    columnX,
    cursorY,
    { size: 22, maxLines: 2 },
  );
  drawField(context, "ROLE", (data.peran || "ANGGOTA HIMAKALA").toUpperCase(), columnX, cursorY, {
    size: 20,
    maxLines: 2,
  });

  drawPensLogo(context, logo, 900, 470, 82, 0.92);

  // Strip coklat institusi di bawah.
  context.fillStyle = DARK_RED;
  context.fillRect(0, 578, TEXTURE_WIDTH, TEXTURE_HEIGHT - 578);
  context.fillStyle = "#FFFFFF";
  context.font = `700 18px ${MONO}`;
  context.fillText("POLITEKNIK ELEKTRONIKA NEGERI SURABAYA", 48, 616);
  context.fillStyle = "rgba(255, 255, 255, 0.7)";
  context.font = `400 16px ${MONO}`;
  context.textAlign = "right";
  context.fillText("pens.ac.id", TEXTURE_WIDTH - 48, 616);
  context.textAlign = "left";
}

export function createIdCardScene(host: HTMLElement, data: IdCardData) {
  const renderer = new WebGLRenderer({ alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.domElement.setAttribute("aria-hidden", "true");
  host.appendChild(renderer.domElement);

  const scene = new Scene();
  const camera = new PerspectiveCamera(34, 1, 0.1, 100);
  camera.position.set(0, 0.12, 6.4);
  camera.lookAt(0, 0, 0);
  scene.add(new AmbientLight(0xffffff, 1.5));
  const key = new DirectionalLight(0xfff1d6, 2.1);
  key.position.set(3, 4, 5);
  scene.add(key);
  const rim = new DirectionalLight(0xbcd7ff, 1.2);
  rim.position.set(-4, -2, 3);
  scene.add(rim);

  const card = new Group();
  scene.add(card);

  const bodyGeometry = new ExtrudeGeometry(roundedShape(CARD_WIDTH, CARD_HEIGHT, CARD_RADIUS), {
    depth: CARD_DEPTH,
    bevelEnabled: false,
    curveSegments: 14,
  });
  bodyGeometry.center();
  const body = new Mesh(bodyGeometry, [
    new MeshStandardMaterial({ color: new Color(PAPER), roughness: 0.85, metalness: 0.02 }),
    new MeshStandardMaterial({ color: new Color("#E5232B"), roughness: 0.6, metalness: 0.05 }),
  ]);
  card.add(body);

  const frontCanvas = document.createElement("canvas");
  frontCanvas.width = TEXTURE_WIDTH;
  frontCanvas.height = TEXTURE_HEIGHT;
  const frontContext = frontCanvas.getContext("2d");
  if (!frontContext) throw new Error("Canvas 2D tidak tersedia.");

  const backCanvas = document.createElement("canvas");
  backCanvas.width = TEXTURE_WIDTH;
  backCanvas.height = TEXTURE_HEIGHT;
  const backContext = backCanvas.getContext("2d");
  if (!backContext) throw new Error("Canvas 2D tidak tersedia.");

  const anisotropy = renderer.capabilities.getMaxAnisotropy();

  const frontTexture = new CanvasTexture(frontCanvas);
  frontTexture.colorSpace = SRGBColorSpace;
  frontTexture.anisotropy = anisotropy;

  const backTexture = new CanvasTexture(backCanvas);
  backTexture.colorSpace = SRGBColorSpace;
  backTexture.anisotropy = anisotropy;

  let photo: HTMLImageElement | undefined;
  let logo: HTMLImageElement | undefined;
  let destroyed = false;

  function paintFrontTexture() {
    if (!frontContext) return;
    paintFront(frontContext, logo);
    frontTexture.needsUpdate = true;
  }

  function paintBackTexture() {
    if (!backContext) return;
    paintBack(backContext, data, photo, logo);
    backTexture.needsUpdate = true;
  }

  paintFrontTexture();
  paintBackTexture();

  if (data.fotoUrl) {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => {
      if (destroyed) return;
      photo = image;
      paintBackTexture();
    };
    image.src = data.fotoUrl;
  }

  const logoImage = new Image();
  logoImage.onload = () => {
    if (destroyed) return;
    logo = logoImage;
    paintFrontTexture();
    paintBackTexture();
  };
  logoImage.src = pensLogo;

  const faceGeometry = new PlaneGeometry(CARD_WIDTH - 0.04, CARD_HEIGHT - 0.04);
  const front = new Mesh(
    faceGeometry,
    new MeshStandardMaterial({ map: frontTexture, roughness: 0.8, metalness: 0.02 }),
  );
  front.position.z = CARD_DEPTH / 2 + 0.002;
  card.add(front);

  const back = new Mesh(
    faceGeometry,
    new MeshStandardMaterial({ map: backTexture, roughness: 0.8, metalness: 0.02 }),
  );
  back.rotation.y = Math.PI;
  back.position.z = -CARD_DEPTH / 2 - 0.002;
  card.add(back);

  function resize() {
    const width = host.clientWidth;
    const height = host.clientHeight;
    if (!width || !height) return;
    camera.aspect = width / height;
    const halfFov = (camera.fov * Math.PI) / 360;
    const fitHeight = (CARD_HEIGHT + 0.7) / 2 / Math.tan(halfFov);
    const fitWidth = (CARD_WIDTH + 0.7) / 2 / Math.tan(halfFov) / camera.aspect;
    camera.position.z = Math.max(fitHeight, fitWidth) + 0.4;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
  }

  function draw(yaw: number, seconds: number) {
    card.rotation.y = yaw;
    card.rotation.x = -0.05 + Math.sin(seconds * 0.7) * 0.03;
    card.rotation.z = Math.sin(seconds * 0.5) * 0.015;
    card.position.y = Math.sin(seconds * 1.1) * 0.045;
    renderer.render(scene, camera);
  }

  const observer = new ResizeObserver(resize);
  observer.observe(host);

  function destroy() {
    destroyed = true;
    observer.disconnect();
    scene.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      object.geometry.dispose();
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) {
        if (material instanceof MeshStandardMaterial) material.map?.dispose();
        material.dispose();
      }
    });
    frontTexture.dispose();
    backTexture.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  }

  resize();
  draw(ID_CARD_START_ANGLE, 0);

  return { canvas: renderer.domElement, resize, draw, destroy };
}
