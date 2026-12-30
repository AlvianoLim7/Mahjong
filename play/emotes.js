// Quick reactions. Only the short code travels between phones. Written for this game, so change them to your own jokes.
export const GROUPS = [
  ['Buruan', { lama: ['⏰', 'Lama nih!'], mikir: ['💔', 'Mikirin tile apa mantan?'], ubanan: ['👴', 'Nungguin kamu sampai ubanan'], skripsi: ['📚', 'Ini mahjong, bukan skripsi!'], sinyal: ['📡', 'Sinyalnya di gunung ya?'], bangun: ['😴', 'Bangunin aku kalau udah jalan'] }],
  ['Ledek', { makasih: ['🙏', 'Makasih tile-nya, baik banget!'], tampung: ['🧺', 'Buang terus, aku tampung!'], panas: ['🥊', 'Santai, ini baru pemanasan'], senyum: ['😏', 'Jangan senyum, ketahuan!'], intip: ['👀', 'Eh, jangan ngintip!'], les: ['🎓', 'Mau les mahjong sama aku?'] }],
  ['Apes', { yah: ['😩', 'Yah, kok gitu?'], ujian: ['📝', 'Ini tile apa ujian hidup?'], apes: ['🍽️', 'Apes banget, salah makan apa ya?'], dikit: ['🤏', 'Dikit lagi, sumpah!'], pencet: ['🫣', 'Salah pencet, serius!'], pulang: ['🏠', 'Aku mau pulang aja...'] }],
  ['Menang', { hoki: ['🍀', 'Hoki banget!'], skill: ['💪', 'Bukan hoki, ini skill!'], suhu: ['🧙', 'Panggil aku suhu'], bakso: ['🍜', 'Yang kalah traktir bakso!'], mantap: ['👍', 'Mantap!'], gg: ['🏆', 'GG, lanjut!'] }],
];
export const SAY = Object.assign({}, ...GROUPS.map(g => g[1]));
export const moodOf = e => GROUPS.findIndex(g => e in g[1]);
export const FACES = { laugh: ['😂', 'Laugh'], mad: ['😡', 'Mad'], cry: ['😭', 'Cry'], cool: ['😎', 'Cool'], yawn: ['🥱', 'Yawn'], shock: ['😱', 'Shocked'], think: ['🤔', 'Thinking'], love: ['❤️', 'Love'] };
export const THROW = { poke: ['👉', 'Poke'], tile: ['', 'Mahjong tile'], tomato: ['🍅', 'Tomato'], sandal: ['🩴', 'Sandal'], water: ['💦', 'Water'], rose: ['🌹', 'Rose'], chicken: ['🐔', 'Chicken'], poop: ['💩', 'Poop'] };
export const known = e => [SAY, FACES, THROW].some(x => Object.hasOwn(x, e));
