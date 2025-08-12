(() => {
  // Config
  const FRIEND_NAME = "Trixton Winters";
  document.title = `Beat Up ${FRIEND_NAME} Simulator`;

  // Game state
  const STORAGE_KEY = "butw_sim_save_v1";
  const defaultState = {
    coins: 0,
    owned: { fist: true },
    equipped: "fist",
    sfx: true,
    critChance: 0.1,
    critMultiplier: 3,
    achievements: {},
    clickPowerLevel: 1
  };

  const CLICK_POWER_UPGRADE = {
    id: "click_power",
    name: "Click Power",
    emoji: "💪",
    baseCost: 100,
    cost: (level) => Math.floor(100 * Math.pow(1.5, level - 1)),
    desc: "Permanently increase click damage by 1.",
  };

  const ACHIEVEMENTS = [
    { id: "first_hit", name: "Initiate", desc: "You threw the first punch.", check: state => state.coins > 0 },
    { id: "collector", name: "Coin Collector", desc: "Earn 100 coins.", check: state => state.coins >= 100 },
    { id: "shopper", name: "Window Shopper", desc: "Buy your first new tool.", check: state => Object.keys(state.owned).length > 1 },
    { id: "enthusiast", name: "Tool Enthusiast", desc: "Own 5 different tools.", check: state => Object.keys(state.owned).length >= 5 },
    { id: "millionaire", name: "Faux Millionaire", desc: "Earn 1,000,000 coins.", check: state => state.coins >= 1000000 },
  ];

  const ITEMS = [
    { id: "fist",    name: "Fists", emoji: "✊", damage: 1,   cost: 0,   desc: "Old reliable. Minimal damage, maximum style." },
    { id: "gloves",  name: "Boxing Gloves", emoji: "🥊", damage: 2,   cost: 50,  desc: "A little cushion, a little pow." },
    { id: "bat",     name: "Bat", emoji: "🏏", damage: 3,   cost: 150, desc: "Wooden wallop." },
    { id: "chicken", name: "Rubber Chicken", emoji: "🐔", damage: 4,   cost: 250, desc: "Squeak + smack = peak comedy." },
    { id: "pan",     name: "Frying Pan", emoji: "🍳", damage: 5,   cost: 300, desc: "Sunday brunch but chaotic." },
    { id: "brick",   name: "Brick", emoji: "🧱", damage: 7,   cost: 500, desc: "Solid, dependable, and hurts." },
    { id: "megabat", name: "Mega Bat", emoji: "💥", damage: 10,  cost: 1000,desc: "Ridiculous, over-the-top bonk power." },
    { id: "katana",  name: "Katana", emoji: "⚔️", damage: 15,  cost: 2000,desc: "While you were partying, I studied the blade." },
    { id: "fish",    name: "A Large Fish", emoji: "🐟", damage: 20,  cost: 3500,desc: "Getting slapped with this is just disrespectful." }
  ];

  let state = loadState();

  // UI elements
  const coinsEl = document.getElementById("coins");
  const toolNameEl = document.getElementById("toolName");
  const dmgEl = document.getElementById("dmg");
  const sfxStateEl = document.getElementById("sfxState");
  const shopEl = document.getElementById("shop");
  const achievementsListEl = document.getElementById("achievements-list");
  const resetBtn = document.getElementById("reset");
  const toggleSfxBtn = document.getElementById("toggleSfx");
  const overlay = document.getElementById("overlay");
  const svg = document.getElementById("svg");
  const ragdollGroup = document.getElementById("ragdollGroup");

  // Ragdoll parts
  const head = document.getElementById("head");
  const leftArm = document.getElementById("leftArm");
  const rightArm = document.getElementById("rightArm");
  const leftLeg = document.getElementById("leftLeg");
  const rightLeg = document.getElementById("rightLeg");

  // Ragdoll physics-ish state
  const rag = {
    angle: 0,
    angleVel: 0,
    y: 0,
    yVel: 0,
    limbs: { head: 0, LA: 0, RA: 0, LL: 0, RL: 0 },
    limbVel: { head: 0, LA: 0, RA: 0, LL: 0, RL: 0 }
  };

  // Audio
  let audioCtx = null;
  function ensureAudio() {
    if (!audioCtx) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (AudioContext) audioCtx = new AudioContext();
    }
  }
  function playHitSound(power=1) {
    if (!state.sfx) return;
    ensureAudio();
    if (!audioCtx) return;
    const ctx = audioCtx;
    const now = ctx.currentTime;

    const noiseBuf = ctx.createBuffer(1, 4410, 44100);
    const data = noiseBuf.getChannelData(0);
    for (let i=0;i<data.length;i++) data[i] = (Math.random()*2-1) * (1 - i/data.length) * 0.8;
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuf;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(1800 + power*400, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.35 + power*0.15, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12 + power*0.02);

    noise.connect(filter).connect(gain).connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.16 + power*0.02);

    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.type = "sine";
    og.gain.setValueAtTime(0.0001, now);
    og.gain.exponentialRampToValueAtTime(0.08 + power*0.03, now + 0.01);
    og.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    osc.frequency.setValueAtTime(90 + power*18, now);
    osc.start(now);
    osc.stop(now + 0.1);
    osc.connect(og).connect(ctx.destination);
  }

  // Utilities
  function saveState() { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch(_){} }
  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...defaultState };
      const parsed = JSON.parse(raw);
      return { ...defaultState, ...parsed, owned: { ...defaultState.owned, ...(parsed.owned||{}) }, achievements: { ...(parsed.achievements||{}) }, clickPowerLevel: parsed.clickPowerLevel || 1 };
    } catch(e) { return { ...defaultState }; }
  }
  function fmt(n) { return Math.floor(n).toLocaleString(); }
  function getItem(id) { return ITEMS.find(i => i.id === id); }
  function currentItem() { return getItem(state.equipped) || ITEMS[0]; }
  function currentDamage() { return currentItem().damage + (state.clickPowerLevel - 1); }

  // UI rendering
  function renderHUD() {
    const item = currentItem();
    coinsEl.textContent = fmt(state.coins);
    toolNameEl.textContent = `${item.name} ${item.emoji}`;
    dmgEl.textContent = fmt(currentDamage());
    sfxStateEl.textContent = state.sfx ? "On" : "Off";
  }
  function renderShop() {
    shopEl.innerHTML = "";

    // Render Click Power Upgrade
    const cpu = CLICK_POWER_UPGRADE;
    const currentCost = cpu.cost(state.clickPowerLevel);
    const cpuEl = document.createElement("div");
    cpuEl.className = "item";
    cpuEl.innerHTML = `
      <div class="icon">${cpu.emoji}</div>
      <div class="meta">
        <div class="name">${cpu.name} (Lvl ${state.clickPowerLevel})</div>
        <div class="desc">${cpu.desc}</div>
        <div class="stats">Cost: ${fmt(currentCost)}</div>
      </div>
      <div class="actions"></div>
    `;
    const cpuActions = cpuEl.querySelector('.actions');
    const buyCpu = document.createElement("button");
    buyCpu.className = "buy";
    buyCpu.textContent = `Buy (${fmt(currentCost)})`;
    if (state.coins < currentCost) {
      buyCpu.disabled = true;
      buyCpu.style.opacity = .7;
    }
    buyCpu.addEventListener("click", () => {
      if (state.coins >= currentCost) {
        state.coins -= currentCost;
        state.clickPowerLevel++;
        saveState();
        renderHUD();
        renderShop();
        confettiBurst();
      }
    });
    cpuActions.appendChild(buyCpu);
    shopEl.appendChild(cpuEl);

    ITEMS.forEach(item => {
      const owned = !!state.owned[item.id];
      const equipped = state.equipped === item.id;

      const el = document.createElement("div");
      el.className = "item";
      el.innerHTML = `
        <div class="icon">${item.emoji}</div>
        <div class="meta">
          <div class="name">${item.name}</div>
          <div class="desc">${item.desc}</div>
          <div class="stats">Damage: +${item.damage} • Cost: ${item.cost === 0 ? "Free" : fmt(item.cost)}</div>
        </div>
        <div class="actions"></div>
      `;
      const actions = el.querySelector(".actions");

      if (!owned && item.cost > 0) {
        const buy = document.createElement("button");
        buy.className = "buy";
        buy.textContent = `Buy (${fmt(item.cost)})`;
        if (state.coins < item.cost) {
          buy.disabled = true;
          buy.style.opacity = .7;
        }
        buy.addEventListener("click", () => {
          if (state.coins >= item.cost) {
            state.coins -= item.cost;
            state.owned[item.id] = true;
            state.equipped = item.id;
            saveState();
            renderHUD();
            renderShop();
            confettiBurst();
          }
        });
        actions.appendChild(buy);
      }

      if (owned) {
        const eq = document.createElement("button");
        eq.className = equipped ? "equipped" : "equip";
        eq.textContent = equipped ? "Equipped" : "Equip";
        eq.disabled = equipped;
        eq.addEventListener("click", () => {
          state.equipped = item.id;
          saveState();
          renderHUD();
          renderShop();
        });
        actions.appendChild(eq);
      }

      shopEl.appendChild(el);
    });
  }

  // Confetti
  function confettiBurst() {
    for (let i=0;i<18;i++){
      const s = document.createElement("div");
      s.className = "puff";
      const rect = svg.getBoundingClientRect();
      const x = rect.left + rect.width/2 + (Math.random()*160-80);
      const y = rect.top  + rect.height/2 + (Math.random()*40-20);
      s.style.left = `${x - rect.left}px`;
      s.style.top = `${y - rect.top}px`;
      s.style.background = `hsl(${Math.random()*360},80%,70%)`;
      s.style.animationDuration = 300 + Math.random()*350 + "ms";
      overlay.appendChild(s);
      setTimeout(() => s.remove(), 800);
    }
  }

  // New: red ring centered on the ragdoll
  function spawnRing() {
    const r = document.createElement("div");
    r.className = "ring";
    r.style.left = "50%";
    r.style.top = "45%";
    overlay.appendChild(r);
    setTimeout(() => r.remove(), 600);
  }

  // Hit handling
  svg.addEventListener("pointerdown", (e) => {
    const rect = svg.getBoundingClientRect();
    const cx = rect.left + rect.width/2;

    const dx = e.clientX - cx;
    const direction = Math.sign(dx) || (Math.random()<.5?-1:1);

    let dmg = currentDamage();
    const isCrit = Math.random() < state.critChance;
    if (isCrit) {
      dmg *= state.critMultiplier;
    }
    state.coins += dmg;

    // Pop +dmg label at click
    spawnFloat(`+${dmg}`, e.clientX - rect.left, e.clientY - rect.top, isCrit);

    // Impact puff at click
    spawnPuff(e.clientX - rect.left, e.clientY - rect.top);

    // Red ring around ragdoll
    spawnRing();

    // Ragdoll jolt
    const power = Math.min(1 + dmg/8, 2.5);
    rag.angleVel += direction * (0.02 * power + Math.random()*0.01);
    rag.yVel -= 3.2 * (0.6 + Math.random()*0.5) * (0.7 + power*0.3);

    // Limb flail
    rag.limbVel.LA += (Math.random()*0.2 + 0.15) * (Math.random()<.5?-1:1) * power;
    rag.limbVel.RA += (Math.random()*0.2 + 0.15) * (Math.random()<.5?-1:1) * power;
    rag.limbVel.LL += (Math.random()*0.2 + 0.10) * (Math.random()<.5?-1:1) * power;
    rag.limbVel.RL += (Math.random()*0.2 + 0.10) * (Math.random()<.5?-1:1) * power;
    rag.limbVel.head += (Math.random()*0.15 + 0.08) * (Math.random()<.5?-1:1) * power;

    playHitSound(power);

    saveState();
    renderHUD();
    renderShop(); // IMPORTANT: re-render shop so Buy buttons enable as soon as you have enough coins
  });

  function spawnFloat(text, x, y, isCrit = false) {
    const f = document.createElement("div");
    f.className = "float";
    f.textContent = text;
    f.style.left = `${x}px`;
    f.style.top = `${y}px`;

    if (isCrit) {
      f.style.color = 'var(--accent-2)';
      f.style.fontSize = '24px';
      f.style.textShadow = '0 1px 0 #000, 0 2px 8px rgba(110,168,243,.7)';
    }

    overlay.appendChild(f);
    setTimeout(() => f.remove(), 1200);
  }

  function spawnPuff(x, y) {
    const p = document.createElement("div");
    p.className = "puff";
    p.style.left = `${x}px`;
    p.style.top = `${y}px`;
    overlay.appendChild(p);
    setTimeout(() => p.remove(), 700);
  }

  // Ragdoll animation loop
  function animate() {
    // Physics-ish update
    rag.angleVel += (-rag.angle) * 0.015;  // spring to 0
    rag.angleVel *= 0.97;                  // damping
    rag.angle += rag.angleVel;

    rag.yVel += 0.45; // gravity
    rag.y += rag.yVel;
    if (rag.y > 0) {
      rag.y = 0;
      rag.yVel *= -0.32; // bounce
      if (Math.abs(rag.yVel) < 0.5) rag.yVel = 0;
    }

    const limbs = ["LA","RA","LL","RL","head"];
    for (const k of limbs) {
      rag.limbVel[k] += (-rag.limbs[k]) * 0.12;
      rag.limbVel[k] *= 0.86;
      rag.limbs[k] += rag.limbVel[k];
      rag.limbs[k] = Math.max(Math.min(rag.limbs[k], 0.9), -0.9);
    }

    const cx = 0, cy = 20;
    ragdollGroup.setAttribute("transform", `translate(${cx},${cy + rag.y}) rotate(${(rag.angle*180/Math.PI)})`);
    leftArm.setAttribute("transform", `translate(-40,-70) rotate(${rag.limbs.LA*55})`);
    rightArm.setAttribute("transform", `translate(40,-70) rotate(${rag.limbs.RA*55})`);
    leftLeg.setAttribute("transform", `translate(-20,20) rotate(${rag.limbs.LL*45})`);
    rightLeg.setAttribute("transform", `translate(20,20) rotate(${rag.limbs.RL*45})`);
    head.setAttribute("transform", `translate(0,-120) rotate(${rag.limbs.head*30})`);

    requestAnimationFrame(animate);
  }

  // Controls
  resetBtn.addEventListener("click", () => {
    if (confirm("Reset progress? This will clear coins, tools, and settings.")) {
      state = { ...defaultState };
      saveState();
      renderHUD();
      renderShop();
      confettiBurst();
    }
  });
  toggleSfxBtn.addEventListener("click", () => {
    state.sfx = !state.sfx;
    saveState();
    renderHUD();
  });

  function renderAchievements() {
    achievementsListEl.innerHTML = "";
    ACHIEVEMENTS.forEach(ach => {
      const unlocked = !!state.achievements[ach.id];
      const el = document.createElement("div");
      el.className = `item achievement ${unlocked ? 'unlocked' : ''}`;
      el.innerHTML = `
        <div class="icon">🏆</div>
        <div class="meta">
          <div class="name">${ach.name}</div>
          <div class="desc">${ach.desc}</div>
        </div>
      `;
      achievementsListEl.appendChild(el);
    });
  }

  function showNotification(text) {
    const el = document.createElement('div');
    el.className = 'float';
    el.textContent = text;
    el.style.left = '50%';
    el.style.top = '20px';
    el.style.transform = 'translate(-50%, 0)';
    el.style.color = 'var(--accent)';
    overlay.appendChild(el);
    setTimeout(() => el.remove(), 2500);
  }

  function checkAchievements() {
    ACHIEVEMENTS.forEach(ach => {
      if (!state.achievements[ach.id] && ach.check(state)) {
        state.achievements[ach.id] = true;
        showNotification(`🏆 Achievement Unlocked: ${ach.name}`);
        renderAchievements();
      }
    });
  }

  // Init
  renderHUD();
  renderShop();
  renderAchievements();
  requestAnimationFrame(animate);

  // Re-check achievements on every hit and purchase
  svg.addEventListener("pointerdown", () => {
    checkAchievements();
  });
  shopEl.addEventListener("click", (e) => {
    if (e.target.classList.contains('buy')) {
      setTimeout(checkAchievements, 100);
    }
  });

})();
