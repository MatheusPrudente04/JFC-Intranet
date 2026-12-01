import * as THREE from "three";
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { env, rand, type Cat } from "./shared";

/* ============================================================
   FALAS RARAS — sem emojis, sem clique.
   Animais falam como animais (onomatopeias); só as pessoas falam
   português. A frequência aumenta (mas segue rara) com chuva e
   tempestade.
   ============================================================ */
export type SpeakerKind =
  | "cow" | "sheep" | "chicken" | "rooster" | "pig" | "duck" | "horse" | "dog" | "farmer" | "tractor";

type PhraseSet = { calm: string[] } & Partial<Record<Cat, string[]>>;

const PHRASES: Record<SpeakerKind, PhraseSet> = {
  cow: {
    calm: ["Muuuuu!", "Mu mu muuuu.", "Muuu... muuu."],
    hot: ["Muuuuuuu..."],
    rain: ["Muuuu... muuuu.", "Mu. Muuuuu."],
    storm: ["MUUUUUUU!", "Muu! Muu! Muuuuu!"],
    night: ["Mmmuuu...", "Mu... muuu."],
    fog: ["Mu... muuu?"],
    snow: ["Muuu... muuu."],
  },
  sheep: {
    calm: ["Béééé!", "Mééé mé mé!", "Bé bé béééé."],
    hot: ["Béééé..."],
    rain: ["Béééé... béé.", "Mééé... mé."],
    storm: ["BÉÉÉÉ! BÉÉÉ!", "Bé! Bé! Béééé!"],
    night: ["Bé... béé."],
    fog: ["Bé? Béééé?"],
    snow: ["Béé... bé bé."],
  },
  chicken: {
    calm: ["Có có có cocóóó!", "Có có có...", "Pió pió!"],
    hot: ["Có... có..."],
    rain: ["Có... có... có.", "Cocó... có."],
    storm: ["CÓÓÓ! CÓ CÓ CÓ!", "Cocococó! Cocococó!"],
    fog: ["Có? Có có?"],
    snow: ["Có có có..."],
  },
  rooster: {
    calm: ["Cocoricóóóó!", "Có-có-ri-cóóó!"],
    hot: ["Cocoricó..."],
    rain: ["Cocoricó... có."],
    storm: ["COCORICÓÓÓÓ!", "CÓ! CÓ! COCORICÓ!"],
    fog: ["Cocoricóóó?"],
    snow: ["Cocoricó! Có có."],
  },
  pig: {
    calm: ["Oinc oinc!", "Groink!", "Oinc oinc oinc."],
    hot: ["Oinc... oinc..."],
    rain: ["Oinc... oinc.", "Groink... groink."],
    storm: ["OINC! OINC! OINC!", "Guinch! Guinch!"],
    night: ["Oinc... oinc."],
    fog: ["Oinc? Oinc?"],
    snow: ["Oinc oinc oinc!"],
  },
  duck: {
    calm: ["Quá quá!", "Quá quá quá!"],
    hot: ["Quá... quá..."],
    rain: ["Quá quá quá quá!", "Quááá! Quá quá!"],
    storm: ["QUÁ! QUÁ! QUÁ!", "Quá quá quááá!"],
    night: ["Quá..."],
    fog: ["Quá? Quá?"],
    snow: ["Quá quá!"],
  },
  horse: {
    calm: ["Iiiirrrriii!", "Rrrrr... pfff."],
    hot: ["Pfff..."],
    rain: ["Pfff... rrrr."],
    storm: ["IIIIIRRRIIII!", "Hiiiiin! Hiiiin!"],
    night: ["Rrrr... pfff."],
    fog: ["Rrrr?"],
    snow: ["Rrrr... pfff."],
  },
  dog: {
    calm: ["Au au!", "Arf arf!", "Au!"],
    hot: ["Ah ah ah..."],
    rain: ["Au... au.", "Rrrr... au!"],
    storm: ["Auuuu! Au au au!", "Uuuuuh... au!"],
    night: ["Auuuuuuuu!"],
    fog: ["Au? Au au?"],
    snow: ["Au au au!"],
  },
  farmer: {
    calm: ["Que dia bonito para trabalhar.", "Tudo em ordem por aqui.", "A lavoura está linda hoje."],
    hot: ["Que calor hoje, preciso de uma sombra.", "Hora de beber uma boa água."],
    rain: ["A chuva chegou na hora certa.", "Essa terra estava precisando de água."],
    storm: ["Tempestade forte vindo, abriguem os animais!", "Cuidado com os raios, fiquem abrigados!"],
    night: ["Já está tarde, hora de descansar."],
    fog: ["Muita neblina hoje, cuidado.", "Mal dá para ver o fim da lavoura."],
    snow: ["Que frio fora do normal!", "Neve por aqui, que coisa rara."],
  },
  tractor: {
    calm: ["Pom pom!", "Pii pii!"],
    rain: ["Pom pom!"],
    fog: ["Pom pom! Pom pom!"],
  },
};

/* intervalo individual [min, max] em segundos, e espaçamento global mínimo */
const INTERVAL: Record<Cat, [number, number]> = {
  calm: [90, 240],
  hot: [80, 200],
  night: [120, 280],
  fog: [90, 220],
  snow: [50, 120],
  rain: [28, 70],
  storm: [10, 28],
};
const GLOBAL_GAP: Record<Cat, number> = {
  calm: 22,
  hot: 22,
  night: 30,
  fog: 20,
  snow: 14,
  rain: 11,
  storm: 5,
};
const G = { last: -100, active: 0 };
const DURATION = 3.6;

/* ---------------- textura da bolha (cache) ---------------- */
const bubbleCache = new Map<string, { tex: THREE.CanvasTexture; w: number; h: number }>();

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number) {
  const words = text.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const test = cur ? cur + " " + w : w;
    if (ctx.measureText(test).width > maxW && cur) {
      lines.push(cur);
      cur = w;
    } else cur = test;
  }
  if (cur) lines.push(cur);
  return lines;
}

function bubbleFor(text: string) {
  let b = bubbleCache.get(text);
  if (b) return b;
  const cv = document.createElement("canvas");
  const ctx = cv.getContext("2d")!;
  const font = "800 44px 'Segoe UI', system-ui, -apple-system, sans-serif";
  ctx.font = font;
  const lines = wrap(ctx, text, 520);
  const tw = Math.max(...lines.map((l) => ctx.measureText(l).width));
  const padX = 34;
  const lineH = 54;
  const w = Math.ceil(tw + padX * 2);
  const bodyH = lines.length * lineH + 34;
  const tail = 26;
  const h = bodyH + tail + 6;
  cv.width = w;
  cv.height = h;
  ctx.font = font;
  ctx.fillStyle = "rgba(255,255,255,0.97)";
  ctx.strokeStyle = "rgba(20,60,30,0.35)";
  ctx.lineWidth = 3;
  const r = 30;
  const x0 = 3;
  const y0 = 3;
  const bw = w - 6;
  ctx.beginPath();
  ctx.moveTo(x0 + r, y0);
  ctx.arcTo(x0 + bw, y0, x0 + bw, y0 + bodyH, r);
  ctx.arcTo(x0 + bw, y0 + bodyH, x0, y0 + bodyH, r);
  ctx.arcTo(x0, y0 + bodyH, x0, y0, r);
  ctx.arcTo(x0, y0, x0 + bw, y0, r);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // rabinho da bolha
  ctx.beginPath();
  ctx.moveTo(w / 2 - 16, y0 + bodyH - 1);
  ctx.lineTo(w / 2 + 16, y0 + bodyH - 1);
  ctx.lineTo(w / 2, y0 + bodyH + tail);
  ctx.closePath();
  ctx.fill();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#17361f";
  lines.forEach((l, i) => ctx.fillText(l, w / 2, y0 + 17 + lineH / 2 + i * lineH));
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  b = { tex, w, h };
  bubbleCache.set(text, b);
  return b;
}

function Bubble({ text, y }: { text: string; y: number }) {
  const b = useMemo(() => bubbleFor(text), [text]);
  const sprite = useRef<THREE.Sprite>(null!);
  const mat = useRef<THREE.SpriteMaterial>(null!);
  const born = useRef(-1);
  const K = 0.00052; // tamanho na tela por pixel de canvas (sem atenuação por distância)
  useFrame((st) => {
    if (born.current < 0) born.current = st.clock.elapsedTime;
    const u = st.clock.elapsedTime - born.current;
    const fadeIn = Math.min(1, u / 0.3);
    const fadeOut = u > DURATION - 0.6 ? Math.max(0, (DURATION - u) / 0.6) : 1;
    mat.current.opacity = fadeIn * fadeOut;
    sprite.current.position.y = y + Math.min(u, 1) * 0.12;
    const pop = 0.88 + 0.12 * Math.min(1, u / 0.25);
    sprite.current.scale.set(b.w * K * pop, b.h * K * pop, 1);
  });
  return (
    <sprite ref={sprite} position={[0, y, 0]} center={new THREE.Vector2(0.5, 0)} renderOrder={20}>
      <spriteMaterial ref={mat} map={b.tex} transparent depthTest={false} depthWrite={false} sizeAttenuation={false} fog={false} toneMapped={false} />
    </sprite>
  );
}

/** Coloque dentro do grupo do personagem. Fala sozinho, raramente. */
export function Speaker({ kind, y, quietAtNight = false }: { kind: SpeakerKind; y: number; quietAtNight?: boolean }) {
  const [msg, setMsg] = useState<string | null>(null);
  const S = useRef({ next: -1, born: 0, showing: false, lastCat: "" as string });

  useEffect(
    () => () => {
      if (S.current.showing) G.active = Math.max(0, G.active - 1);
    },
    []
  );

  useFrame((st) => {
    const t = st.clock.elapsedTime;
    const s = S.current;
    const cat = env.cat;
    if (s.next < 0) {
      s.next = t + rand(10, 60);
      s.lastCat = cat;
    }
    if (cat !== s.lastCat) {
      s.lastCat = cat;
      const iv = INTERVAL[cat];
      s.next = Math.min(s.next, t + rand(iv[0] * 0.25, iv[0]));
    }
    if (s.showing) {
      if (t - s.born > DURATION) {
        s.showing = false;
        G.active = Math.max(0, G.active - 1);
        setMsg(null);
        const iv = INTERVAL[cat];
        s.next = t + rand(iv[0], iv[1]);
      }
      return;
    }
    if (t < s.next) return;
    if (quietAtNight && env.dark > 0.7) {
      s.next = t + 20;
      return;
    }
    if (t - G.last < GLOBAL_GAP[cat] || G.active >= 2) {
      s.next = t + rand(3, 8);
      return;
    }
    const set = PHRASES[kind];
    const list = set[cat] ?? set.calm;
    const text = list[Math.floor(Math.random() * list.length)];
    s.showing = true;
    s.born = t;
    G.last = t;
    G.active++;
    setMsg(text);
  });

  return msg ? <Bubble key={msg + S.current.born} text={msg} y={y} /> : null;
}
