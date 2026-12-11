/*
  Route configuration shared by the 3D world and the page UI.
  `s` is the distance along the road where each sign stands. The text you read
  lives in index.html; this file only says where each sign goes and what its face shows.
*/
const IMG = 'assets/images/';
const WEB = 'assets/images/web/';

export const STOPS = [
  {
    id: 'about', section: 'about', exit: 1, s: 175, side: 1, label: 'About Me',
    sign: { type: 'billboard', variant: 'about', title: 'ABOUT ME', subLines: ['SENIOR SOFTWARE', 'ENGINEER, ARTIST', '& SOCCER PLAYER'], image: WEB + 'me-sm.jpg' },
  },
  {
    id: 'career-sralab', section: 'career', exit: 2, s: 385, side: 1, label: 'Shirley Ryan AbilityLab',
    sign: { type: 'guide', lines: ['SHIRLEY RYAN', 'ABILITYLAB'], sub: 'CHICAGO, IL', image: WEB + 'hololens-sm.jpg', imageFit: 'cover' },
  },
  {
    id: 'career-ihmc', section: 'career', exit: 3, s: 560, side: 1, label: 'IHMC',
    sign: { type: 'guide', lines: ['IHMC'], note: 'INSTITUTE FOR HUMAN & MACHINE COGNITION', sub: 'PENSACOLA, FL' },
  },
  {
    id: 'career-ukwenza', section: 'career', exit: 4, s: 905, side: 1, label: 'Ukwenza VR',
    sign: { type: 'guide', lines: ['UKWENZA VR'], sub: 'NAIROBI, KENYA', image: IMG + 'ukwenza.png', imageBg: '#000' },
  },
  {
    id: 'career-envista', section: 'career', exit: 5, s: 1085, side: 1, label: 'EnVista',
    sign: { type: 'guide', lines: ['ENVISTA'], sub: 'SOFTWARE CONSULTANT', image: IMG + 'envista.png' },
  },
  {
    id: 'career-colaberry', section: 'career', exit: 6, s: 1265, side: 1, label: 'Colaberry',
    sign: { type: 'guide', lines: ['COLABERRY INC.'], sub: 'SENIOR SOFTWARE ENGINEER', badge: 'PROMOTED!', image: IMG + 'colaberry.png' },
  },
  {
    id: 'project-fusion', section: 'projects', exit: 7, s: 1455, side: 1, label: 'Fusion360 Pattern Script',
    sign: { type: 'billboard', variant: 'image', title: 'FUSION360 PATTERN SCRIPT', image: IMG + 'fusion360lgo.png', bg: '#4a7c4c', dotColor: 'rgba(0,0,0,0.12)' },
  },
  {
    id: 'project-chatgpt', section: 'projects', exit: 8, s: 1610, side: -1, label: 'ChatGPT Power BI Visual',
    sign: { type: 'billboard', variant: 'image', title: 'CHATGPT CUSTOM POWER BI VISUAL', image: IMG + 'chatgtlogo2.png', bg: '#ffffff' },
  },
  {
    id: 'project-citymap', section: 'projects', exit: 9, s: 1765, side: 1, label: 'City Map Vector Generator',
    sign: { type: 'billboard', variant: 'image', title: 'CITY MAP VECTOR GENERATOR', image: WEB + 'citymap.jpg', bg: '#1f2430', dotColor: 'rgba(255,255,255,0.06)' },
  },
  {
    id: 'gallery', section: 'art', exit: 10, s: 2030, side: -1, label: 'Art Gallery',
    sign: {
      type: 'billboard', variant: 'gallery', title: 'ART GALLERY',
      images: ['mural', 'block1', 'board1', 'laserboard1', 'multiboard1', 'multiboard3'].map((n) => WEB + n + '-sm.jpg'),
    },
  },
  {
    id: 'skills', section: 'skills', exit: 11, s: 2215, side: 1, label: 'My Skills',
    sign: { type: 'guide', lines: ['MY SKILLS'], dests: ['PROFESSIONAL', 'TECHNICAL', 'CREATIVE'] },
  },
  {
    id: 'certifications', section: 'certifications', exit: 12, s: 2345, side: 1, label: 'Certifications',
    sign: {
      type: 'shields',
      shields: [
        { top: 'POWER BI', mid: 'DATA', bot: 'ANALYST' },
        { top: 'AZURE', mid: 'AI', bot: 'ENGINEER' },
      ],
    },
  },
  {
    id: 'resume', section: 'resume', exit: 13, s: 2490, side: -1, label: 'My Resume',
    sign: { type: 'billboard', variant: 'resume', title: 'MY RESUME', sub: 'SENIOR SOFTWARE ENGINEER', image: WEB + 'resume-sm.jpg' },
  },
  {
    id: 'contact', section: 'contact', exit: 14, s: 2640, side: 1, label: 'Get in Touch',
    sign: { type: 'neon', title: 'GET IN TOUCH', sub: 'OPEN 24/7  ·  EXIT 14' },
  },
  {
    id: 'making', section: 'making', exit: 15, s: 2820, side: -1, label: 'How I Made This!',
    sign: { type: 'roadwork', title: 'HOW I MADE THIS!', sub: 'HTML · CSS · JAVASCRIPT · THREE.JS' },
  },
];

/* Overhead signs the car drives under. */
export const GANTRIES = [
  { s: 14, variant: 'start', title: 'START' },
  { s: 300, title: 'MY CAREER', sub: 'NEXT 5 EXITS' },
  { s: 1378, title: 'PROJECTS', sub: 'NEXT 3 EXITS' },
  { s: 1862, title: 'ART GALLERY', sub: 'SCENIC ROUTE' },
  { s: 2128, title: 'SKILLS & CERTS', sub: 'NEXT 2 EXITS' },
  { s: 2422, title: 'FINAL STRETCH', sub: 'NEXT 3 EXITS' },
];

/* The art itself, framed along the scenic route before the gallery stop. */
export const ART = [
  { s: 1884, side: 1, lat: 13, image: WEB + 'mural-sm.jpg', tilt: 0.03 },
  { s: 1906, side: -1, lat: 13, image: WEB + 'block1-sm.jpg', tilt: -0.02 },
  { s: 1928, side: 1, lat: 13, image: WEB + 'board1-sm.jpg', tilt: -0.03 },
  { s: 1950, side: -1, lat: 13, image: WEB + 'laserboard1-sm.jpg', tilt: 0.02 },
  { s: 1972, side: 1, lat: 13, image: WEB + 'multiboard1-sm.jpg', tilt: 0.025 },
  { s: 1994, side: -1, lat: 13, image: WEB + 'multiboard3-sm.jpg', tilt: -0.02 },
];

/* Narration captions shown while driving under a gantry (element ids in index.html). */
export const CHAPTERS = [
  { el: 'chapter-career', s: 300 },
  { el: 'chapter-projects', s: 1378 },
];

/* Menu sections: which stop they jump to while driving, and which element in comic mode. */
export const SECTIONS = [
  { id: 'home', stop: null, comic: 'home' },
  { id: 'about', stop: 'about', comic: 'about' },
  { id: 'career', stop: 'career-sralab', comic: 'chapter-career' },
  { id: 'projects', stop: 'project-fusion', comic: 'chapter-projects' },
  { id: 'art', stop: 'gallery', comic: 'gallery' },
  { id: 'skills', stop: 'skills', comic: 'skills' },
  { id: 'certifications', stop: 'certifications', comic: 'certifications' },
  { id: 'resume', stop: 'resume', comic: 'resume' },
  { id: 'contact', stop: 'contact', comic: 'contact' },
  { id: 'making', stop: 'making', comic: 'making' },
];
