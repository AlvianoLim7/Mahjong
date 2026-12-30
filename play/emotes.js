// Quick reactions. Only the short code travels between phones. Written for this game, so change them to your own jokes.
export const GROUPS = [
  ['Buruan', { lama: ['⏰', 'Lama nih!'], mikir: ['💔', 'Mikirin tile, apa mantan?'], ubanan: ['👴', 'Aduh, nungguin kamu sampe ubanan!'], skripsi: ['📚', 'Woi! Ini mahjong, bukan skripsi!'], sinyal: ['📡', 'Halo? Sinyalnya di gunung, ya?'], bangun: ['😴', 'Hoam... bangunin aku kalo udah jalan'] }],
  ['Ledek', { makasih: ['🙏', 'Makasih tile-nya! Baik banget!'], tampung: ['🧺', 'Buang terus, aku tampung!'], panas: ['🥊', 'Santai... ini baru pemanasan!'], senyum: ['😏', 'Jangan senyum, ketahuan!'], intip: ['👀', 'Eh! Eh! Jangan ngintip!'], les: ['🎓', 'Mau les mahjong, sama aku?'] }],
  ['Apes', { yah: ['😩', 'Yah, kok gitu?'], ujian: ['📝', 'Ini tile apa ujian hidup?'], apes: ['🍽️', 'Aduh, apes banget! Salah makan apa ya?'], dikit: ['🤏', 'Dikit lagi, sumpah!'], pencet: ['🫣', 'Eh, salah pencet! Serius!'], pulang: ['🏠', 'Aku mau pulang aja...'] }],
  ['Menang', { hoki: ['🍀', 'Hoki banget!'], skill: ['💪', 'Bukan hoki, ini skill!'], suhu: ['🧙', 'Ehem. Panggil aku... suhu.'], bakso: ['🍜', 'Yang kalah traktir bakso!'], mantap: ['👍', 'Mantap!'], gg: ['🏆', 'GG! Lanjut lagi, lanjut!'] }],
];
export const SAY = Object.assign({}, ...GROUPS.map(g => g[1]));
export const moodOf = e => GROUPS.findIndex(g => e in g[1]);
export const FACES = { laugh: ['😂', 'Laugh'], mad: ['😡', 'Mad'], cry: ['😭', 'Cry'], cool: ['😎', 'Cool'], yawn: ['🥱', 'Yawn'], shock: ['😱', 'Shocked'], think: ['🤔', 'Thinking'], love: ['❤️', 'Love'] };
export const THROW = { poke: ['👉', 'Poke'], tile: ['', 'Mahjong tile'], tomato: ['🍅', 'Tomato'], sandal: ['🩴', 'Sandal'], water: ['💦', 'Water'], rose: ['🌹', 'Rose'], chicken: ['🐔', 'Chicken'], poop: ['💩', 'Poop'] };
export const known = e => [SAY, FACES, THROW].some(x => Object.hasOwn(x, e));
