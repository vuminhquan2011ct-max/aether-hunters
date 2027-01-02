// Keep the journal and the completion notices on the same milestones as
// story.js. Earlier steps are complete even when resuming a pre-journal save.
export const MISSIONS = [
  {
    step: 'meet_ayaka', title: 'A Call Across Seven Years', cast: 'ayaka',
    story: 'In Sakura Village, returning travelers ring the shrine bell once—and wait for the chime back. On the night of the falling star, a call echoed down from the clouds with no reply. Seven years later, Kaito awakens to a strange heartbeat pulsing in his palm.',
    hint: 'Follow the golden star to Sakura Shrine. Stand beside Ayaka and press E to speak with her.',
    reward: '20 XP', xp: 20
  },
  {
    step: 'purify_gather', title: 'Rekindling the Forge', cast: 'ayaka',
    story: 'Dark mist creeps across the blossom meadows. While Ayaka holds the shrine barrier, Kaito sets out to clear the road and gather dry timber for the village forge.',
    hint: 'Press J or Left Click to defeat Slimes and chop trees for wood. Once enough Slimes fall, the guiding star shifts to the nearest timber.',
    reward: '60 XP', xp: 60
  },
  {
    step: 'meet_renji', title: 'The Blade Skywing', cast: 'renji',
    story: 'The old blacksmith recognizes two tiny notches along the hilt. They have slumbered beneath seven seasons of rust and falling petals.',
    hint: 'Bring the timber to the forge. Press E beside Renji to reawaken the blade.',
    reward: '90 XP · +8 ATK · +20 Max HP', xp: 90
  },
  {
    step: 'meet_sora', title: 'Letter from the Outpost', cast: 'sora',
    story: 'A sealed letter has waited seven years for Skywing’s wielder. Its keeper is Sora, the village apothecary.',
    hint: 'Head to the teahouse and press E beside Sora. You can also trade Aether Crystals or Wood for potions and blessings here.',
    reward: '2 Aether Crystals · Apothecary Unlocked'
  },
  {
    step: 'meet_haku', title: 'Keeper of the Promise', cast: 'haku',
    story: '“I’m still keeping your share of supper warm.” The letter leads Kaito to the last friend who saw him standing on the night the star fell.',
    hint: 'Find the silver-haired swordsman at the Shadow Woods outpost and press E.',
    reward: 'Haku joins you in battle'
  },
  {
    step: 'hunt_corrupted', title: 'Back to Back', cast: 'haku',
    story: 'A Darkstar Shard is poisoning Aether from within. The celestial dragon carried its agony high into the clouds to spare the village below.',
    hint: 'Defeat 3 monsters alongside Haku. Press Shift to dodge attacks and H to drink a healing potion.',
    reward: '90 XP', xp: 90
  },
  {
    step: 'meet_elder', title: 'The Scorched Dragon Wing', cast: 'elder',
    story: 'The road home is clear at last. Village Elder Genkei is the only soul who knows what truly happened after Kaito fell.',
    hint: 'Press E beside Elder Genkei. Prepare yourself for the decisive battle in the plaza.',
    reward: '130 XP · +20 Max HP · Full Recovery', xp: 130
  },
  {
    step: 'boss_fight', title: 'The Second Bell', cast: 'kaito',
    story: 'Half of Aether’s own heart kept Kaito breathing for seven years. Now it is Kaito’s turn to save his friend in the sky.',
    hint: 'Evade the dragon’s fiery breath and strike when Aether swoops low to shatter the Darkstar Shard.',
    reward: '300 XP · +15 ATK · +50 Max HP · Title: Dragon Knight', xp: 300
  }
];

export const BELL = {
  title: 'The Bell Above the Clouds', cast: 'ayaka', xp: 120, reward: '120 XP · 3 Aether Crystals',
  story: 'Ayaka asks you to recover the small brass bell once tied to Skywing’s hilt. A dragon’s wing swept it up to the floating isle of Celestia on the night the star fell.',
  idle: 'Accept the quest to have the golden star guide you to Celestia’s gate. You can enter through the portal or ascend the sky parkour path.',
  search: 'Press M and select CELESTIA. Open the gate with E and step through, or climb the parkour route. At the central island plaza, press E beside the golden bell.',
  return: 'Bring the bell back to Sakura Shrine. If you are still on Celestia, step through the return gate. Press E beside Ayaka to deliver it.',
  done: 'Ayaka tied the bell to the lowest cherry bough. Now even the smallest child in Sakura Village can answer when a traveler comes home.'
};

export function journalProgress(state) {
  const index = state.step === 'completed' ? MISSIONS.length : Math.max(0, MISSIONS.findIndex(m => m.step === state.step));
  const current = MISSIONS[index];
  const checks = {
    purify_gather: [['Defeat Slimes', state.slimeKills, 3], ['Gather Wood', state.woodGathered, 2]],
    hunt_corrupted: [['Defeat Monsters with Haku', state.forestKills, 3]]
  };
  return { index, current, tasks: checks[state.step] || [] };
}

// A brass handbell with a loop, clapper and two vermilion ribbons. Spawn
// only while searching on the island. Its location is also the interaction point.
export function createSkyBell(T, scene, point) {
  const group = new T.Group();
  group.name = 'celestia_memory_bell';
  const brass = new T.MeshStandardMaterial({ color: 0xffbd47, emissive: 0x9e4306, roughness: 0.28, metalness: 0.38 });
  const trim = new T.MeshBasicMaterial({ color: 0xffefad });
  const silk = new T.MeshStandardMaterial({ color: 0xef3544, side: T.DoubleSide });
  function add(geometry, material, x, y, z = 0) {
    const mesh = new T.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  }
  const profile = [[0.02,0.34],[0.14,0.31],[0.22,0.22],[0.24,0.06],[0.28,-0.11],[0.36,-0.2],[0.36,-0.24],[0.32,-0.24],[0.18,0.1]];
  add(new T.LatheGeometry(profile.map(([r,y]) => new T.Vector2(r,y)), 32), brass, 0, 0);
  add(new T.TorusGeometry(0.11,0.029,8,24), brass, 0, 0.41);
  add(new T.SphereGeometry(0.084,16,12), trim, 0, -0.26);
  add(new T.TorusGeometry(0.34,0.018,8,32), trim, 0, -0.18).rotation.x = Math.PI / 2;
  for (const side of [-1,1]) {
    add(new T.PlaneGeometry(0.1,0.63), silk, side * 0.19, 0.14, -0.12).rotation.z = side * 0.69;
  }
  group.position.set(point.x,point.y+1.25,point.z);
  scene.add(group);
  return {
    update(time) {
      group.position.y = point.y + 1.25 + Math.sin(time * 2.4) * 0.09;
      group.rotation.set(0, time * 0.7, Math.sin(time * 1.8) * 0.16);
    },
    dispose() {
      scene.remove(group);
      for (const part of group.children) part.geometry.dispose();
      brass.dispose(); trim.dispose(); silk.dispose();
    }
  };
}
