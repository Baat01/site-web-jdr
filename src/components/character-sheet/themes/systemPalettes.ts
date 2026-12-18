import type { RuneAccent } from '../types';

export interface SystemPalette {
  id: RuneAccent;
  label: string;
  primary: string;
  bright: string;
  softText: string;
  mutedText: string;
  borderOuter: string;
  borderInner: string;
  cardBorder: string;
  cardBorderGrad: string;
  featuredCardBorderGrad: string;
  cardInnerGlow: string;
  glow: string;
  glowStrong: string;
  ambientHalo: string;
  backdropRadial: string;
  backdropGradient: string;
  v1BackdropRadial: string;
  v1PanelStopTop: string;
  v1PanelStopMid: string;
  v1PanelStopBot: string;
  panelBg: string;
  panelStopTop: string;
  panelStopMid: string;
  panelStopBot: string;
  bandStopTop: string;
  bandStopMid: string;
  bandStopBot: string;
  strokeOuterTop: string;
  strokeOuterMid: string;
  strokeOuterBot: string;
  strokeInnerTop: string;
  strokeInnerMid: string;
  strokeInnerBot: string;
  windowBtnBg: string;
  cardBg: string;
  featuredCardBg: string;
  gaugeTrack: string;
  gaugeFill: string;
  iconOuterBg: string;
  iconInnerBg: string;
}

/**
 * Calcule deux polygones octogonaux à chanfrein 45° exact pour que l'espace
 * entre la bordure externe et le fond interne soit strictement uniforme sur les
 * côtés horizontaux, verticaux et diagonaux à 45°.
 */
export function buildBevelClipPaths(
  chamferPx: number,
  borderPx: number
): { outer: string; inner: string } {
  const outerC = Math.max(0, Math.round(chamferPx * 100) / 100);
  const innerC = Math.max(
    0,
    Math.round((outerC - borderPx * (2 - Math.SQRT2)) * 100) / 100
  );

  const makePoly = (c: number) =>
    `polygon(${c}px 0, calc(100% - ${c}px) 0, 100% ${c}px, 100% calc(100% - ${c}px), calc(100% - ${c}px) 100%, ${c}px 100%, 0 calc(100% - ${c}px), 0 ${c}px)`;

  return {
    outer: makePoly(outerC),
    inner: makePoly(innerC),
  };
}

export const SYSTEM_PALETTES: Record<RuneAccent, SystemPalette> = {
  cyan: {
    id: 'cyan',
    label: 'Cyan Système',
    primary: '#38bdf8',
    bright: '#bae6fd',
    softText: '#dbeafe',
    mutedText: '#7dd3fc',
    borderOuter: '#38bdf8',
    borderInner: 'rgba(125, 211, 252, 0.56)',
    cardBorder: 'rgba(56, 189, 248, 0.72)',
    cardBorderGrad:
      'linear-gradient(180deg, rgba(125, 211, 252, 0.78) 0%, rgba(56, 189, 248, 0.62) 55%, rgba(14, 165, 233, 0.52) 100%)',
    featuredCardBorderGrad:
      'linear-gradient(180deg, #bae6fd 0%, #38bdf8 52%, #0284c7 100%)',
    cardInnerGlow: 'rgba(56, 189, 248, 0.14)',
    glow: 'rgba(56, 189, 248, 0.36)',
    glowStrong: 'rgba(14, 165, 233, 0.58)',
    ambientHalo:
      'radial-gradient(ellipse 64% 50% at 50% 45%, rgba(56, 189, 248, 0.11) 0%, rgba(56, 189, 248, 0.035) 38%, rgba(7, 6, 9, 0) 66%)',
    backdropRadial:
      'radial-gradient(ellipse 85% 42% at 50% 8%, rgba(56, 189, 248, 0.22) 0%, transparent 68%), linear-gradient(180deg, #0c2747 0%, #091e38 52%, #06162c 100%)',
    backdropGradient:
      'radial-gradient(ellipse 85% 42% at 50% 8%, rgba(56, 189, 248, 0.22) 0%, transparent 68%), linear-gradient(180deg, #0c2747 0%, #091e38 52%, #06162c 100%)',
    v1BackdropRadial:
      'radial-gradient(ellipse at 50% 18%, #0d2b4c 0%, #061529 52%, #020813 100%)',
    v1PanelStopTop: 'rgba(7, 25, 48, 0.94)',
    v1PanelStopMid: 'rgba(5, 18, 36, 0.96)',
    v1PanelStopBot: 'rgba(4, 14, 28, 0.98)',
    panelBg: 'linear-gradient(180deg, #0f335c 0%, #0b2647 52%, #081e3b 100%)',
    panelStopTop: '#0f335c',
    panelStopMid: '#0b2647',
    panelStopBot: '#081e3b',
    bandStopTop: '#144376',
    bandStopMid: '#0f325c',
    bandStopBot: '#0a2649',
    strokeOuterTop: '#8be0ff',
    strokeOuterMid: '#38bdf8',
    strokeOuterBot: '#0ea5e9',
    strokeInnerTop: 'rgba(186, 230, 253, 0.72)',
    strokeInnerMid: 'rgba(125, 211, 252, 0.5)',
    strokeInnerBot: 'rgba(56, 189, 248, 0.34)',
    windowBtnBg: 'rgba(12, 42, 76, 0.85)',
    cardBg: 'linear-gradient(180deg, #103966 0%, #0b2a4d 100%)',
    featuredCardBg: 'linear-gradient(180deg, #14477d 0%, #0d325c 100%)',
    gaugeTrack: 'rgba(8, 28, 52, 0.92)',
    gaugeFill: 'linear-gradient(90deg, #0284c7 0%, #38bdf8 60%, #e0f2fe 100%)',
    iconOuterBg:
      'linear-gradient(145deg, #38bdf8 0%, #0369a1 52%, #082f49 100%)',
    iconInnerBg:
      'radial-gradient(circle at 35% 30%, #103258 0%, #061830 100%)',
  },
  violet: {
    id: 'violet',
    label: 'Violet Constellation',
    primary: '#a855f7',
    bright: '#e9d5ff',
    softText: '#ede9fe',
    mutedText: '#c084fc',
    borderOuter: '#a855f7',
    borderInner: 'rgba(216, 180, 254, 0.56)',
    cardBorder: 'rgba(168, 85, 247, 0.72)',
    cardBorderGrad:
      'linear-gradient(180deg, rgba(216, 180, 254, 0.78) 0%, rgba(168, 85, 247, 0.62) 55%, rgba(126, 34, 206, 0.52) 100%)',
    featuredCardBorderGrad:
      'linear-gradient(180deg, #e9d5ff 0%, #a855f7 52%, #7e22ce 100%)',
    cardInnerGlow: 'rgba(168, 85, 247, 0.14)',
    glow: 'rgba(168, 85, 247, 0.36)',
    glowStrong: 'rgba(147, 51, 234, 0.58)',
    ambientHalo:
      'radial-gradient(ellipse 64% 50% at 50% 45%, rgba(168, 85, 247, 0.11) 0%, rgba(168, 85, 247, 0.035) 38%, rgba(7, 6, 9, 0) 66%)',
    backdropRadial:
      'radial-gradient(ellipse 85% 42% at 50% 8%, rgba(168, 85, 247, 0.22) 0%, transparent 68%), linear-gradient(180deg, #241142 0%, #1a0b33 52%, #130726 100%)',
    backdropGradient:
      'radial-gradient(ellipse 85% 42% at 50% 8%, rgba(168, 85, 247, 0.22) 0%, transparent 68%), linear-gradient(180deg, #241142 0%, #1a0b33 52%, #130726 100%)',
    v1BackdropRadial:
      'radial-gradient(ellipse at 50% 18%, #271248 0%, #120826 52%, #060311 100%)',
    v1PanelStopTop: 'rgba(24, 11, 46, 0.94)',
    v1PanelStopMid: 'rgba(15, 7, 32, 0.96)',
    v1PanelStopBot: 'rgba(10, 4, 22, 0.98)',
    panelBg: 'linear-gradient(180deg, #2c1552 0%, #210f40 52%, #180a30 100%)',
    panelStopTop: '#2c1552',
    panelStopMid: '#210f40',
    panelStopBot: '#180a30',
    bandStopTop: '#3b1d6c',
    bandStopMid: '#2c1454',
    bandStopBot: '#200e3f',
    strokeOuterTop: '#d8b4fe',
    strokeOuterMid: '#a855f7',
    strokeOuterBot: '#9333ea',
    strokeInnerTop: 'rgba(233, 213, 255, 0.72)',
    strokeInnerMid: 'rgba(192, 132, 252, 0.5)',
    strokeInnerBot: 'rgba(168, 85, 247, 0.34)',
    windowBtnBg: 'rgba(42, 19, 78, 0.85)',
    cardBg: 'linear-gradient(180deg, #33195e 0%, #241046 100%)',
    featuredCardBg: 'linear-gradient(180deg, #422078 0%, #2c1456 100%)',
    gaugeTrack: 'rgba(26, 11, 48, 0.92)',
    gaugeFill: 'linear-gradient(90deg, #7e22ce 0%, #a855f7 60%, #f3e8ff 100%)',
    iconOuterBg:
      'linear-gradient(145deg, #c084fc 0%, #7e22ce 52%, #3b0764 100%)',
    iconInnerBg:
      'radial-gradient(circle at 35% 30%, #2b1352 0%, #14072b 100%)',
  },
  crimson: {
    id: 'crimson',
    label: 'Cramoisi Alerte',
    primary: '#f43f5e',
    bright: '#fecdd3',
    softText: '#ffe4e6',
    mutedText: '#fda4af',
    borderOuter: '#f43f5e',
    borderInner: 'rgba(253, 164, 175, 0.56)',
    cardBorder: 'rgba(244, 63, 94, 0.72)',
    cardBorderGrad:
      'linear-gradient(180deg, rgba(253, 164, 175, 0.78) 0%, rgba(244, 63, 94, 0.62) 55%, rgba(225, 29, 72, 0.52) 100%)',
    featuredCardBorderGrad:
      'linear-gradient(180deg, #fecdd3 0%, #f43f5e 52%, #be123c 100%)',
    cardInnerGlow: 'rgba(244, 63, 94, 0.14)',
    glow: 'rgba(244, 63, 94, 0.36)',
    glowStrong: 'rgba(225, 29, 72, 0.58)',
    ambientHalo:
      'radial-gradient(ellipse 64% 50% at 50% 45%, rgba(244, 63, 94, 0.11) 0%, rgba(244, 63, 94, 0.035) 38%, rgba(7, 6, 9, 0) 66%)',
    backdropRadial:
      'radial-gradient(ellipse 85% 42% at 50% 8%, rgba(244, 63, 94, 0.22) 0%, transparent 68%), linear-gradient(180deg, #3e0f1e 0%, #2d0a16 52%, #20060f 100%)',
    backdropGradient:
      'radial-gradient(ellipse 85% 42% at 50% 8%, rgba(244, 63, 94, 0.22) 0%, transparent 68%), linear-gradient(180deg, #3e0f1e 0%, #2d0a16 52%, #20060f 100%)',
    v1BackdropRadial:
      'radial-gradient(ellipse at 50% 18%, #47101f 0%, #240710 52%, #0e0206 100%)',
    v1PanelStopTop: 'rgba(44, 10, 20, 0.94)',
    v1PanelStopMid: 'rgba(28, 6, 14, 0.96)',
    v1PanelStopBot: 'rgba(18, 4, 9, 0.98)',
    panelBg: 'linear-gradient(180deg, #4b1224 0%, #370c1a 52%, #270712 100%)',
    panelStopTop: '#4b1224',
    panelStopMid: '#370c1a',
    panelStopBot: '#270712',
    bandStopTop: '#631930',
    bandStopMid: '#481123',
    bandStopBot: '#330a18',
    strokeOuterTop: '#fda4af',
    strokeOuterMid: '#f43f5e',
    strokeOuterBot: '#e11d48',
    strokeInnerTop: 'rgba(254, 205, 211, 0.72)',
    strokeInnerMid: 'rgba(253, 164, 175, 0.5)',
    strokeInnerBot: 'rgba(244, 63, 94, 0.34)',
    windowBtnBg: 'rgba(72, 16, 34, 0.85)',
    cardBg: 'linear-gradient(180deg, #57152b 0%, #3c0d1c 100%)',
    featuredCardBg: 'linear-gradient(180deg, #6e1a36 0%, #4b1023 100%)',
    gaugeTrack: 'rgba(46, 10, 22, 0.92)',
    gaugeFill: 'linear-gradient(90deg, #be123c 0%, #f43f5e 60%, #ffe4e6 100%)',
    iconOuterBg:
      'linear-gradient(145deg, #fb7185 0%, #be123c 52%, #4c0519 100%)',
    iconInnerBg:
      'radial-gradient(circle at 35% 30%, #481021 0%, #22050e 100%)',
  },
  gold: {
    id: 'gold',
    label: 'Or Mythique',
    primary: '#f59e0b',
    bright: '#fef3c7',
    softText: '#fef9c3',
    mutedText: '#fcd34d',
    borderOuter: '#f59e0b',
    borderInner: 'rgba(252, 211, 77, 0.56)',
    cardBorder: 'rgba(245, 158, 11, 0.72)',
    cardBorderGrad:
      'linear-gradient(180deg, rgba(252, 211, 77, 0.78) 0%, rgba(245, 158, 11, 0.62) 55%, rgba(217, 119, 6, 0.52) 100%)',
    featuredCardBorderGrad:
      'linear-gradient(180deg, #fef3c7 0%, #f59e0b 52%, #b45309 100%)',
    cardInnerGlow: 'rgba(245, 158, 11, 0.14)',
    glow: 'rgba(245, 158, 11, 0.36)',
    glowStrong: 'rgba(217, 119, 6, 0.58)',
    ambientHalo:
      'radial-gradient(ellipse 64% 50% at 50% 45%, rgba(245, 158, 11, 0.11) 0%, rgba(245, 158, 11, 0.035) 38%, rgba(7, 6, 9, 0) 66%)',
    backdropRadial:
      'radial-gradient(ellipse 85% 42% at 50% 8%, rgba(245, 158, 11, 0.22) 0%, transparent 68%), linear-gradient(180deg, #352309 0%, #271a06 52%, #1b1204 100%)',
    backdropGradient:
      'radial-gradient(ellipse 85% 42% at 50% 8%, rgba(245, 158, 11, 0.22) 0%, transparent 68%), linear-gradient(180deg, #352309 0%, #271a06 52%, #1b1204 100%)',
    v1BackdropRadial:
      'radial-gradient(ellipse at 50% 18%, #3c290a 0%, #1e1405 52%, #0c0802 100%)',
    v1PanelStopTop: 'rgba(38, 26, 7, 0.94)',
    v1PanelStopMid: 'rgba(24, 16, 4, 0.96)',
    v1PanelStopBot: 'rgba(16, 11, 3, 0.98)',
    panelBg: 'linear-gradient(180deg, #412b0b 0%, #301f07 52%, #221504 100%)',
    panelStopTop: '#412b0b',
    panelStopMid: '#301f07',
    panelStopBot: '#221504',
    bandStopTop: '#56390f',
    bandStopMid: '#3f2a0a',
    bandStopBot: '#2c1c06',
    strokeOuterTop: '#fde68a',
    strokeOuterMid: '#f59e0b',
    strokeOuterBot: '#d97706',
    strokeInnerTop: 'rgba(254, 243, 199, 0.72)',
    strokeInnerMid: 'rgba(252, 211, 77, 0.5)',
    strokeInnerBot: 'rgba(245, 158, 11, 0.34)',
    windowBtnBg: 'rgba(62, 41, 10, 0.85)',
    cardBg: 'linear-gradient(180deg, #4c320d 0%, #362208 100%)',
    featuredCardBg: 'linear-gradient(180deg, #614011 0%, #422a0a 100%)',
    gaugeTrack: 'rgba(40, 26, 6, 0.92)',
    gaugeFill: 'linear-gradient(90deg, #b45309 0%, #f59e0b 60%, #fef3c7 100%)',
    iconOuterBg:
      'linear-gradient(145deg, #fcd34d 0%, #b45309 52%, #451a03 100%)',
    iconInnerBg:
      'radial-gradient(circle at 35% 30%, #3d2809 0%, #1c1103 100%)',
  },
  emerald: {
    id: 'emerald',
    label: 'Émeraude',
    primary: '#10b981',
    bright: '#d1fae5',
    softText: '#ecfdf5',
    mutedText: '#6ee7b7',
    borderOuter: '#10b981',
    borderInner: 'rgba(110, 231, 183, 0.56)',
    cardBorder: 'rgba(16, 185, 129, 0.72)',
    cardBorderGrad:
      'linear-gradient(180deg, rgba(110, 231, 183, 0.78) 0%, rgba(16, 185, 129, 0.62) 55%, rgba(5, 150, 105, 0.52) 100%)',
    featuredCardBorderGrad:
      'linear-gradient(180deg, #d1fae5 0%, #10b981 52%, #047857 100%)',
    cardInnerGlow: 'rgba(16, 185, 129, 0.14)',
    glow: 'rgba(16, 185, 129, 0.36)',
    glowStrong: 'rgba(5, 150, 105, 0.58)',
    ambientHalo:
      'radial-gradient(ellipse 64% 50% at 50% 45%, rgba(16, 185, 129, 0.11) 0%, rgba(16, 185, 129, 0.035) 38%, rgba(7, 6, 9, 0) 66%)',
    backdropRadial:
      'radial-gradient(ellipse 85% 42% at 50% 8%, rgba(16, 185, 129, 0.22) 0%, transparent 68%), linear-gradient(180deg, #093225 0%, #06251b 52%, #041912 100%)',
    backdropGradient:
      'radial-gradient(ellipse 85% 42% at 50% 8%, rgba(16, 185, 129, 0.22) 0%, transparent 68%), linear-gradient(180deg, #093225 0%, #06251b 52%, #041912 100%)',
    v1BackdropRadial:
      'radial-gradient(ellipse at 50% 18%, #0a3829 0%, #051d15 52%, #020c08 100%)',
    v1PanelStopTop: 'rgba(7, 36, 26, 0.94)',
    v1PanelStopMid: 'rgba(4, 22, 16, 0.96)',
    v1PanelStopBot: 'rgba(3, 15, 11, 0.98)',
    panelBg: 'linear-gradient(180deg, #0c3d2d 0%, #082e21 52%, #052017 100%)',
    panelStopTop: '#0c3d2d',
    panelStopMid: '#082e21',
    panelStopBot: '#052017',
    bandStopTop: '#10503b',
    bandStopMid: '#0b3c2c',
    bandStopBot: '#072a1e',
    strokeOuterTop: '#6ee7b7',
    strokeOuterMid: '#10b981',
    strokeOuterBot: '#059669',
    strokeInnerTop: 'rgba(209, 250, 229, 0.72)',
    strokeInnerMid: 'rgba(110, 231, 183, 0.5)',
    strokeInnerBot: 'rgba(16, 185, 129, 0.34)',
    windowBtnBg: 'rgba(10, 52, 38, 0.85)',
    cardBg: 'linear-gradient(180deg, #0e4835 0%, #093426 100%)',
    featuredCardBg: 'linear-gradient(180deg, #125a42 0%, #0c4130 100%)',
    gaugeTrack: 'rgba(6, 36, 26, 0.92)',
    gaugeFill: 'linear-gradient(90deg, #047857 0%, #10b981 60%, #d1fae5 100%)',
    iconOuterBg:
      'linear-gradient(145deg, #6ee7b7 0%, #047857 52%, #022c22 100%)',
    iconInnerBg:
      'radial-gradient(circle at 35% 30%, #0b3c2b 0%, #041912 100%)',
  },
};

export function getSystemPalette(accent?: RuneAccent): SystemPalette {
  return SYSTEM_PALETTES[accent ?? 'cyan'] ?? SYSTEM_PALETTES.cyan;
}
