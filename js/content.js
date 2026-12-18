// English codex. History and the later novel are kept apart on purpose.

export const TITLE = "3 Kingdoms Survivors";

export const ENTRIES = [
  {
    id: "about",
    title: "About this battle",
    role: "How to read the game",
    summary: "A survivor-style fight on two real campaigns, told in English.",
    paragraphs: [
      "You play Guan Yu at Baima in 200 CE, or Zhuge Liang at Red Cliffs in 208 CE. Weapons fire on their own. You only have to move, live, and choose what to learn.",
      "The map is a classroom sketch of the three states around 230 CE. Baima and Red Cliffs happened earlier, so their pins sit on a later border. That is a teaching choice, not a claim that those borders already existed.",
      "Chen Shou's Records of the Three Kingdoms is the historical spine. Romance of the Three Kingdoms is the later novel. When the game uses the novel, the codex says so.",
    ],
  },
  {
    id: "guan-yu",
    title: "Guan Yu",
    role: "Hero, Baima",
    summary: "Courtesy name Yunchang. In 200 he was fighting for Cao Cao, not for a kingdom called Shu.",
    paragraphs: [
      "At Baima he killed Yan Liang, a general under Yuan Shao. That killing is in the historical record. The game starts him there, on the Yellow River ford.",
      "The Green Dragon Crescent Blade is the weapon the later novel gives him. The crescent blade as a form is described in the Song military manual Wujing Zongyao, centuries after this battle. Treat the blade as the familiar image, not as his documented kit in 200.",
      "Shu Han was not founded yet. Liu Bei took the royal title of Han in 221. Guan Yu died in 220.",
    ],
  },
  {
    id: "zhuge-liang",
    title: "Zhuge Liang",
    role: "Hero, Red Cliffs",
    summary: "Courtesy name Kongming. He joined Liu Bei in 207. Red Cliffs was the next year.",
    paragraphs: [
      "He is the second hero, playable at once. His starting weapon is the feather fan, a later image of the strategist, not a documented sidearm from 208.",
      "The east wind that lets the fire ships run is the novel's scene. Huang Gai proposed the fire attack. Zhou Yu commanded Wu's side. Zhuge Liang was there as Liu Bei's adviser, not as the author of the fire.",
      "Cao Cao's fleet in 208 was still a Han army. Cao Wei was founded in 220, when Cao Pi deposed Emperor Xian.",
    ],
  },
  {
    id: "crescent",
    title: "Green Dragon Crescent Blade",
    role: "Starting weapon",
    summary: "Guan Yu's crescent slash. At full rank, with Might, it can become the Crimson Dragon Crescent.",
    paragraphs: [
      "Each level hits harder, wider, or sooner. The evolved form is a near-full ring of flame and a fire shot down the middle.",
      "The name is the novel's. The historical Guan Yu is not described using this blade at Baima.",
    ],
  },
  {
    id: "fan",
    title: "Feather Fan",
    role: "Starting weapon",
    summary: "Zhuge Liang's spread of gusts. At full rank, with Area, it can become the Red Cliffs Tempest.",
    paragraphs: [
      "The fan throws a widening volley. The evolved tempest is larger, fiery, and it pierces.",
      "Paintings and the novel put a fan in his hand. That is the later portrait, not a 208 armory list.",
    ],
  },
  {
    id: "arsenal",
    title: "Weapons and evolutions",
    role: "Level-up",
    summary: "Six weapon slots and six power-ups. A maxed weapon evolves when you also hold its paired power-up.",
    paragraphs: [
      "Besides the hero weapon you can learn the Whip, Magic Wand, Knife, Axe, Cross, Orbiting Tomes, Warding Aura, Holy Water, Fireball, Lightning Ring, and Star Pulse.",
      "A level-up offers three choices: a new weapon, a higher rank, a power-up, a heal, or an evolution when one is ready. An elite drops a supply chest that can grant the same kinds of rewards. The chest does not ask a question.",
      "Pairings: Crescent and Axe and Fireball with Might; Fan, Whip, Holy Water, and Star Pulse with Area; Wand and Lightning with Cooldown; Knife and Cross with Amount; Tomes with Duration; Aura with Recovery.",
    ],
  },
  {
    id: "troops",
    title: "Four troop types",
    role: "The enemy",
    summary: "Cavalry, Spearmen, Archers, and Swordsmen. Elites are tougher copies. Bosses use one of these shapes.",
    paragraphs: [
      "Cavalry are mounted and fast. They surge into a short charge when they get close. Yan Liang, the Baima champion, is cavalry.",
      "Spearmen keep a long spear and stop at thrust range. Zhang Yun, the Red Cliffs champion, fights as a spear commander.",
      "Archers stay back, draw, and shoot visible arrows. Swordsmen walk in behind a shield and a short blade.",
      "These are game archetypes for Han soldiers, not a claim about one exact uniform.",
    ],
  },
  {
    id: "baima",
    title: "Battle of Baima",
    role: "Playable",
    playable: true,
    summary: "200 CE. Hua County, Anyang, Henan, by the Yellow River.",
    paragraphs: [
      "Cao Cao's side broke Yuan Shao's officer Yan Liang here. Guan Yu struck the killing blow. The game lets you hold that ford.",
      "Baima and Guandu are about 100 kilometers apart. On this small map their labels are pulled apart so both names can be read. They were not the same battlefield.",
      "Wen Chou was another of Yuan Shao's officers. He is not the boss of this stage.",
    ],
  },
  {
    id: "chibi",
    title: "Battle of Red Cliffs",
    role: "Playable",
    playable: true,
    summary: "208 CE. Chibi, Xianning, Hubei, on the Yangtze.",
    paragraphs: [
      "Liu Bei and Sun Quan's ally Zhou Yu stopped Cao Cao's southern push. The famous weapon was fire, launched from ships Huang Gai prepared.",
      "The game's hero here is Zhuge Liang with the feather fan. That is the later picture of the adviser. It does not move the fire ships onto his orders.",
      "The north bank in the story is Wulin. The water on this stage is the Yangtze, not the Yellow River.",
    ],
  },
  {
    id: "yan-liang",
    title: "Yan Liang",
    role: "Baima champion",
    summary: "A cavalry boss. Yuan Shao's officer, killed at Baima in 200.",
    paragraphs: [
      "He charges after a short tell, then rides through. He is not Wen Chou, and he is not a three-kingdom king. The three states were still years away.",
    ],
  },
  {
    id: "zhang-yun",
    title: "Zhang Yun",
    role: "Red Cliffs champion",
    summary: "A spear boss standing in for the Jing naval officers on Cao Cao's side.",
    paragraphs: [
      "Zhang Yun and Cai Mao were naval officers from Jing province. In the novel, a stolen letter tricks Cao Cao into executing them. That letter plot is Romance, not the historical campaign.",
      "Beating him clears the stage. It does not mean he commanded the whole of Cao Cao's fleet, and it does not take the fire attack away from Huang Gai and Zhou Yu.",
    ],
  },
  {
    id: "guandu",
    title: "Battle of Guandu",
    role: "Coming soon",
    summary: "200 CE. Cao Cao against Yuan Shao, after Baima. Not playable yet.",
    paragraphs: [
      "Guandu decided the war in the north. The codex is here so the pin is not an empty marker. The fight itself is still locked.",
      "The pin sits south of Baima on purpose. The real sites are far enough apart that a shared label would be misleading.",
    ],
  },
  {
    id: "hefei",
    title: "Hefei",
    role: "Coming soon",
    summary: "Later fighting between Wu and Wei. Not the 208 campaign, and not playable yet.",
    paragraphs: [
      "Hefei became a long argument between Sun Quan's side and the Cao family. Zhang Liao's famous defense is 215, after Cao Wei existed as a project of the Cao court and before the 220 abdication. Do not fold that into Red Cliffs.",
    ],
  },
  {
    id: "yiling",
    title: "Battle of Yiling",
    role: "Coming soon",
    summary: "222 CE. Liu Bei against Wu, after Guan Yu's death. Not playable yet.",
    paragraphs: [
      "Yiling, also called Xiaoting, is east of the Shu approach and inside the Wu side of this later map. Lu Xun burned Liu Bei's camps. The pin is a lesson, not a third battle you can start.",
    ],
  },
  {
    id: "wei",
    title: "Cao Wei",
    role: "North",
    summary: "The northern state. Cao Pi founded it in 220 by deposing the Han emperor.",
    paragraphs: [
      "Around 230 its court was at Luoyang. On this map Wei holds the Yellow River plain and the north, down toward the Huai and the Qinling range.",
      "Calling Cao Cao's men in 200 or 208 'Cao Wei' is a step too early. The game's codex keeps those armies as Han.",
    ],
  },
  {
    id: "shu",
    title: "Shu Han",
    role: "Southwest",
    summary: "Liu Bei's state, royal title taken in 221, capital Chengdu.",
    paragraphs: [
      "Shu holds the Sichuan basin up through Hanzhong. The Qinling range is the hard northern door.",
      "Guan Yu's fame belongs to this state in memory. In 200 he had not reached it yet.",
    ],
  },
  {
    id: "wu",
    title: "Eastern Wu",
    role: "Southeast",
    summary: "Sun Quan's state, capital at Jianye, today's Nanjing.",
    paragraphs: [
      "Wu holds the lower Yangtze and the south coast on this sketch. Red Cliffs was Sun Quan's great defensive win, fought before he took the imperial title in 229.",
    ],
  },
  {
    id: "atlas",
    title: "How to read the map",
    role: "Circa 230 CE",
    summary: "Borders after Yiling and before Shu fell. Two earlier battles are pinned on that later shape.",
    paragraphs: [
      "Cao Wei is north, Shu Han is southwest, Eastern Wu is southeast. The Yellow River, the Huai, and the Yangtze are marked, and so is the Qinling range.",
      "Capitals: Luoyang, Chengdu, Jianye. Playable pins are Baima and Red Cliffs. Guandu, Hefei, and Yiling are coming soon, and each one still has a codex entry.",
      "This is a classroom map. It is not a survey, and the coastline is simplified.",
    ],
  },
];

export function getEntry(id) {
  return ENTRIES.find((entry) => entry.id === id) || null;
}

export function allEntries() {
  return ENTRIES;
}
