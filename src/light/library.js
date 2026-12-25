// The Light library: what is in it, and how to find something in it. The texts themselves are the
// Markdown files in public/light/content.
import { LIGHT_CONTENT } from "../generated/lightData";

export const READERS = [
  { id: "muslim", label: "Muslim", labelAr: "مسلم", labelZh: "穆斯林", labelJa: "ムスリム" },
  { id: "christian", label: "Christian", labelAr: "مسيحي", labelZh: "基督徒", labelJa: "キリスト教徒" },
  { id: "jew", label: "Jew", labelAr: "يهودي", labelZh: "犹太教徒", labelJa: "ユダヤ教徒" },
  { id: "buddhist", label: "Buddhist", labelAr: "بوذي", labelZh: "佛教徒", labelJa: "仏教徒" },
  { id: "atheist", label: "atheist", labelAr: "ملحد", labelZh: "无神论者", labelJa: "無神論者" },
  { id: "agnostic", label: "agnostic", labelAr: "لاأدري", labelZh: "不可知论者", labelJa: "不可知論者" },
];

// Translations that are not on the site yet.
export const UI_COPY = {
  en: { language: "Language", home: "Home", directory: "Directory", search: "Search the library", results: "Search results", empty: "No matching passages yet.", soon: "Soon", read: "Read", library: "The light library", intro: "Ideas worth reading slowly.", introNote: "A growing directory of questions, arguments, and pieces I return to.", progressNote: "I have not yet started to work on any of the write ups, do reach out if you can help, id really appreciate it :)", contribute: "Reach out", reading: "Reading this as", overview: "Overview" },
  ar: { language: "اللغة", home: "الرئيسية", directory: "الدليل", search: "ابحث في المكتبة", results: "نتائج البحث", empty: "لا توجد نتائج.", soon: "قريبا", read: "اقرأ", library: "مكتبة النور", intro: "أفكار تستحق أن تقرأ ببطء.", introNote: "مساحة للأسئلة والحجج والنصوص التي أعود إليها.", reading: "أقرأ هذا بصفتي", overview: "نظرة عامة" },
  zh: { language: "语言", home: "主页", directory: "目录", search: "搜索资料库", results: "搜索结果", empty: "没有找到相关内容。", soon: "即将推出", read: "阅读", library: "光之资料库", intro: "值得慢慢阅读的思想。", introNote: "一个不断扩展的问题、论证与文章目录。", reading: "以此身份阅读", overview: "概览" },
  ja: { language: "言語", home: "ホーム", directory: "目次", search: "ライブラリを検索", results: "検索結果", empty: "一致する文章はありません。", soon: "近日公開", read: "読む", library: "光のライブラリ", intro: "ゆっくり読む価値のある思想。", introNote: "問い、論証、そして何度も読み返す文章の目次。", reading: "この立場で読む", overview: "概要" },
};

export const DIRECTORY = [
  {
    id: "introduction",
    title: "Introduction",
    titleAr: "مقدمة",
    eyebrow: "Begin here",
    eyebrowAr: "ابدأ هنا",
    entries: [
      { id: "signs", title: "The signs in the horizons", titleAr: "اياتنا في الافاق", description: "Qur'an 41:53, approached through six different ways of reading.", descriptionAr: "قراءة الاية ٤١:٥٣ من خلال ست وجهات نظر مختلفة.", available: true },
    ],
  },
  {
    id: "new-to-islaam",
    title: "New to Islam",
    titleAr: "جديد في الإسلام",
    eyebrow: "A clear beginning",
    eyebrowAr: "بداية واضحة",
    entries: [
      { id: "become-muslim", title: "How to become Muslim?", titleAr: "كيف تصبح مسلما؟", description: "The testimony of faith and how to enter Islam.", descriptionAr: "شهادة الإيمان وكيفية الدخول في الإسلام.", available: true },
      { id: "what-next", title: "What next?", titleAr: "وماذا بعد؟", description: "A clear path for the first steps after becoming Muslim.", descriptionAr: "طريق واضح للخطوات الأولى بعد الإسلام.", available: true },
      { id: "five-pillars", title: "The 5 pillars of islam", titleAr: "أركان الإسلام الخمسة", description: "The essential acts that shape a Muslim life.", descriptionAr: "العبادات الأساسية التي تشكل حياة المسلم.", available: true },
    ],
  },
  {
    id: "proofs",
    title: "Proofs",
    titleAr: "ادلة",
    eyebrow: "Evidence, gathered",
    eyebrowAr: "الأدلة",
    entries: [
      { id: "creator", title: "Existence of a creator; Allah", titleAr: "وجود الخالق؛ الله", description: "Why existence, order, and dependence point to the Creator.", descriptionAr: "كيف يشير الوجود والنظام والافتقار إلى الخالق.", available: true },
      { id: "quraan-word", title: "The Quraan is the word of Allah", titleAr: "القرآن كلام الله", description: "A beginning look at the case for the divine origin of the Quraan.", descriptionAr: "نظرة أولية في أدلة المصدر الإلهي للقرآن.", available: true },
    ],
  },
  {
    id: "refutations",
    title: "Refutations",
    titleAr: "ردود",
    eyebrow: "Claims, examined",
    eyebrowAr: "مراجعة الادعاءات",
    entries: [
      { id: "aisha-six", title: "Aisha 6", titleAr: "عائشة ٦", description: "A careful examination of the claim, its sources, and its historical context.", descriptionAr: "دراسة متأنية للادعاء ومصادره وسياقه التاريخي.", available: true },
      { id: "isis-alqaeda", title: "ISIS/Al Qaeda", titleAr: "داعش والقاعدة", description: "What their violence represents—and what Islam actually teaches.", descriptionAr: "ما الذي يمثله عنفهم، وما الذي يعلمه الإسلام بالفعل.", available: true },
    ],
  },
  {
    id: "sources",
    title: "Sources",
    titleAr: "المصادر",
    eyebrow: "Read further",
    eyebrowAr: "للمزيد",
    entries: [
      { id: "sources", title: "Sources and references", titleAr: "المصادر والمراجع", description: "The references, texts, and works used throughout this library.", descriptionAr: "المراجع والنصوص المستخدمة في هذه المكتبة.", available: true },
    ],
  },
  {
    id: "closed-heart",
    title: "Too chad to be wrong",
    titleAr: "أنا معاد للإسلام / أعتقد أنني لا يمكن أن أكون مخطئا / أنكر المنطق",
    eyebrow: "A word between us",
    eyebrowAr: "كلمة بيننا",
    entries: [
      { id: "open-your-heart", title: "May your creator open your heart to the truth, will work especially on this page for you soon", titleAr: "أسأل من خلقك أن يفتح قلبك يا صديقي، سأعمل على هذه الصفحة قريبا.", description: "Soon", descriptionAr: "قريبا", available: true },
    ],
  },
];

export const DIRECTORY_LOCALE = {
  zh: {
    introduction: { title: "介绍", eyebrow: "从这里开始" },
    signs: { title: "天地与自身中的迹象", description: "从四种不同的阅读视角理解《古兰经》41:53。" },
    "new-to-islaam": { title: "初识伊斯兰", eyebrow: "清晰的起点" },
    "become-muslim": { title: "如何成为穆斯林？接下来该做什么？", description: "信仰作证，以及之后最初的几步。" },
    "five-pillars": { title: "伊斯兰的五大支柱", description: "塑造穆斯林生活的基本功修。" },
    refutations: { title: "回应质疑", eyebrow: "审视主张" },
    "aisha-six": { title: "阿伊莎六岁", description: "谨慎考察这一主张、其来源与历史背景。" },
    "isis-alqaeda": { title: "ISIS／基地组织", description: "他们的暴力代表什么，以及伊斯兰真正教导什么。" },
    proofs: { title: "证据", eyebrow: "汇集证据" },
    creator: { title: "造物主——安拉的存在", description: "存在、秩序与依赖为何指向造物主。" },
    "quraan-word": { title: "《古兰经》是安拉的言语", description: "初步考察《古兰经》神圣来源的证据。" },
    "closed-heart": { title: "我是仇视伊斯兰者／我不可能错／我否认逻辑", eyebrow: "我们之间的一句话" },
    "open-your-heart": { title: "愿创造你的主开启你的心，我的朋友；此页即将完善。", description: "愿创造你的主开启你的心，我的朋友；此页即将完善。" },
  },
  ja: {
    introduction: { title: "はじめに", eyebrow: "ここから始める" },
    signs: { title: "地平線と自らの内にあるしるし", description: "クルアーン41章53節を四つの読み方から考えます。" },
    "new-to-islaam": { title: "イスラームを知り始めた方へ", eyebrow: "明確な出発点" },
    "become-muslim": { title: "ムスリムになるには？その次にすることは？", description: "信仰告白と、その後の最初の歩み。" },
    "five-pillars": { title: "イスラームの五柱", description: "ムスリムの生き方を形づくる基本の崇拝。" },
    refutations: { title: "反論への回答", eyebrow: "主張を検討する" },
    "aisha-six": { title: "アーイシャは6歳だったのか", description: "主張、史料、歴史的背景を丁寧に検討します。" },
    "isis-alqaeda": { title: "ISIS／アルカーイダ", description: "彼らの暴力が何を意味し、イスラームが実際に何を教えるか。" },
    proofs: { title: "証明", eyebrow: "証拠を集める" },
    creator: { title: "創造主アッラーの存在", description: "存在、秩序、依存が創造主を指し示す理由。" },
    "quraan-word": { title: "クルアーンはアッラーの言葉", description: "クルアーンの神的起源を示す根拠への導入。" },
    "closed-heart": { title: "私はイスラーム嫌悪者だ／自分が間違うはずがない／論理を否定する", eyebrow: "私たちの間の一言" },
    "open-your-heart": { title: "あなたを創造された御方が心を開いてくださいますように、友よ。この頁は近日整えます。", description: "あなたを創造された御方が心を開いてくださいますように、友よ。この頁は近日整えます。" },
  },
};

export const VERSE = {
  where: "Qur'an 41:53",
  arabic: "سنريهم اياتنا في الآفاق وفي أنفسهم حتى يتبين لهم أنه الحق أولم يكف بربك أنه على كل شيء شهيد",
  english: "We will show them Our signs in the horizons and within themselves until it becomes clear to them that it is the truth. Is it not sufficient concerning your Lord that He is, over all things, a Witness?",
};
export const NOTE = UI_COPY.en.progressNote;

export const GLOSSARY = {
  allah: "The Arabic proper name for God: the one Creator, without partner.",
  quraan: "The revealed scripture of Islam, recited in Arabic and preserved through mass transmission.",
  quran: "The revealed scripture of Islam, recited in Arabic and preserved through mass transmission.",
  tawhid: "The absolute oneness of Allah in His lordship, worship, names, and attributes.",
  hadith: "A transmitted report describing a saying, action, or approval of Prophet Muhammad.",
  isnad: "The chain of people through whom a report was transmitted.",
  sunnah: "The recorded teachings and practice of Prophet Muhammad.",
  shahada: "The testimony that none deserves worship except Allah and Muhammad is His messenger.",
};

// Every text, with the section it is in.
export const ENTRIES = DIRECTORY.flatMap((section) => section.entries.map((entry) => ({ ...entry, section })));

export const keyOf = (entry, reader) => `en/${entry.section.id}/${entry.id}${entry.id === "signs" ? `/${reader.id}` : ""}.md`;
export const pathOf = (entry, reader) => `/light/${entry.id}${entry.id === "signs" && reader ? `/${reader.id}` : ""}`;
export const wordsIn = (markdown = "") => (markdown.replace(/[^\p{L}\p{N}'’-]+/gu, " ").match(/[\p{L}\p{N}][^ ]*/gu) || []).length;
export const textOf = (entry, reader) => LIGHT_CONTENT[keyOf(entry, reader)] || "";

// The text as it is on the server right now, or else the one that came with the page.
export async function latestText(entry, reader) {
  try {
    const response = await fetch(`/light/content/${keyOf(entry, reader)}`, { cache: "no-cache" }), text = await response.text();
    if (response.ok && text.trim() && !/^\s*<!doctype html/i.test(text)) return text;
  } catch { /* What came with the page will do. */ }
  return textOf(entry, reader);
}

const plain = (line) => line.replace(/^(?:[>\s]|[-+*]\s|#{1,6}\s)+/, "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/[*_`~]/g, "").trim();

// The passages that hold the words, for the search in the header.
export function findInLibrary(words) {
  const wanted = words.trim().toLowerCase();
  if (wanted.length < 2) return [];
  const found = [];
  for (const entry of ENTRIES) for (const reader of entry.id === "signs" ? READERS : [null]) {
    const named = `${entry.title} ${entry.description}`.toLowerCase().includes(wanted) && (!reader || reader === READERS[0]);
    const line = textOf(entry, reader).split(/\r?\n/).map(plain).find((one) => one.length > 11 && one.toLowerCase().includes(wanted));
    if (!named && !line) continue;
    const at = line ? line.toLowerCase().indexOf(wanted) : 0, from = Math.max(0, at - 44);
    found.push({
      href: line ? `${pathOf(entry, reader)}?find=${encodeURIComponent(words.trim())}` : pathOf(entry),
      name: entry.title,
      where: `Light / ${entry.section.title}${reader && line ? ` / ${reader.label}` : ""}`,
      line: line ? `${from ? "…" : ""}${line.slice(from, from + 120).trim()}${line.length > from + 120 ? "…" : ""}` : entry.description,
    });
  }
  return found;
}
