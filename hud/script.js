/**
 * HUD Controller - Kota Kecilku Roleplay
 * - Top-Right: Server Info HUD (Jam, Tanggal, Logo KK, Server, ID, Job, Uang)
 * - Top-Right: Weapon HUD (Sesuai Senjata Aktif, Ammo Orange, Silhouette)
 * - Bottom-Left: NoPixel 4.0 HBE (7 Hexagons: Voice, HP, Armor, Food, Water, Stress, Sleep)
 * - Bottom-Left: Speedometer (Di sebelah Kanan Minimap)
 * - Notification System & Target Proximity Prompt
 */

// Tinggi total SVG Hexagon (viewBox: 0 0 28 32)
const HEX_HEIGHT = 32;

// Kamus Nama Senjata GTA San Andreas
const WEAPON_NAMES = {
    0: "Fist",
    1: "Brass Knuckles",
    2: "Golf Club",
    3: "Nightstick",
    4: "Knife",
    5: "Baseball Bat",
    6: "Shovel",
    7: "Pool Cue",
    8: "Katana",
    9: "Chainsaw",
    14: "Flowers",
    15: "Cane",
    16: "Grenade",
    17: "Tear Gas",
    18: "Molotov",
    22: "9mm Pistol",
    23: "Silenced 9mm",
    24: "Desert Eagle",
    25: "Shotgun",
    26: "Sawnoff Shotgun",
    27: "Combat Shotgun",
    28: "Micro Uzi",
    29: "MP5 Navy",
    30: "AK-47",
    31: "M4 Carbine",
    32: "Tec-9",
    33: "Country Rifle",
    34: "Sniper Rifle",
    35: "RPG-7",
    36: "Heat-Seeking Rocket",
    37: "Flamethrower",
    38: "Minigun",
    41: "Spray Can",
    42: "Fire Extinguisher",
    43: "Camera",
    46: "Parachute"
};

// Kapasitas Magazine Standar GTA San Andreas (untuk kalkulasi peluru mag & cadangan)
const WEAPON_CLIP_SIZES = {
    22: 17, // 9mm Pistol
    23: 17, // Silenced 9mm
    24: 7,  // Desert Eagle
    25: 1,  // Shotgun
    26: 2,  // Sawnoff Shotgun
    27: 7,  // Combat Shotgun
    28: 50, // Micro Uzi
    29: 30, // MP5 Navy
    30: 30, // AK-47
    31: 50, // M4 Carbine
    32: 50, // Tec-9
    33: 1,  // Country Rifle
    34: 1,  // Sniper Rifle
    35: 1,  // RPG-7
    36: 1,  // Heatseeker
    37: 50, // Flamethrower
    38: 500 // Minigun
};

/**
 * Format Angka ke Format Mata Uang ($56,000,12 atau $56,000)
 */
function formatCurrency(val) {
    const num = Math.round(Number(val) || 0);
    return '$' + num.toLocaleString('en-US');
}

/**
 * Update level isi NoPixel 4.0 Status Tile (SVG perimeter ring + subtle tint fill)
 * Tetap menggunakan signature & ID lama agar kompatibel 100% dengan seluruh event server
 */
function setHexProgress(rectId, value, itemId = null, criticalThreshold = null, invertCritical = false) {
    const rect = document.getElementById(rectId);
    if (!rect) return;

    const num = Number(value);
    const clamped = isNaN(num) ? 0 : Math.max(0, Math.min(100, num));

    // Mode baru: SVG rounded-square perimeter ring (pathLength="100")
    if (rect.classList.contains('tile-ring-fill')) {
        rect.style.strokeDashoffset = String(100 - clamped);
    } else {
        // Fallback kompatibilitas clipPath rect lama
        const fillHeight = (HEX_HEIGHT * (clamped / 100));
        const yPos = HEX_HEIGHT - fillHeight;
        rect.setAttribute('y', yPos);
        rect.setAttribute('height', fillHeight);
    }

    // Sinkronkan tinggi wash tint tipis di dalam tile
    const tileEl = (itemId && document.getElementById(itemId)) || rect.closest('.hex-item');
    if (tileEl) {
        tileEl.style.setProperty('--pct', `${clamped}%`);
        if (criticalThreshold !== null) {
            const isCrit = invertCritical ? (clamped >= criticalThreshold) : (clamped <= criticalThreshold);
            tileEl.classList.toggle('critical', isCrit);
        }
    }
}

/**
 * Update 3-digit digital speedometer (000 format dengan leading zeros redup)
 */
function setSpeedDisplay(speed) {
    const spd = Math.max(0, Math.round(Number(speed) || 0));
    const spdStr = String(spd).padStart(3, '0');

    const d1 = document.getElementById('d1');
    const d2 = document.getElementById('d2');
    const d3 = document.getElementById('d3');

    if (!d1 || !d2 || !d3) return;

    d1.innerText = spdStr[0];
    d2.innerText = spdStr[1];
    d3.innerText = spdStr[2];

    if (spd < 10) {
        d1.className = 'digit dim';
        d2.className = 'digit dim';
        d3.className = 'digit';
    } else if (spd < 100) {
        d1.className = 'digit dim';
        d2.className = 'digit';
        d3.className = 'digit';
    } else {
        d1.className = 'digit';
        d2.className = 'digit';
        d3.className = 'digit';
    }
}

/**
 * Update Horizontal Segmented RPM Ticks (16 Ticks)
 */
function updateRpmTicks(speed, maxSpeed = 160) {
    const ticks = document.querySelectorAll('.rpm-bar .rpm-tick');
    if (!ticks.length) return;

    const totalTicks = ticks.length;
    const currentSpeed = Math.max(0, Number(speed) || 0);
    const activeCount = Math.min(totalTicks, Math.round((currentSpeed / maxSpeed) * totalTicks));

    ticks.forEach((tick, index) => {
        if (index < activeCount) {
            tick.classList.add('active');
            if (index >= totalTicks - 3) {
                tick.classList.remove('high');
                tick.classList.add('redline');
            } else if (index >= Math.floor(totalTicks * 0.55)) {
                tick.classList.remove('redline');
                tick.classList.add('high');
            } else {
                tick.classList.remove('high', 'redline');
            }
        } else {
            tick.classList.remove('active', 'high', 'redline');
        }
    });
}

/**
 * Update Real-Time Clock & Date (HH:MM & DD.MM.YYYY)
 */
function startClockUpdater() {
    function update() {
        const now = new Date();
        const hh = String(now.getHours()).padStart(2, '0');
        const mm = String(now.getMinutes()).padStart(2, '0');
        const day = String(now.getDate()).padStart(2, '0');
        const month = String(now.getMonth() + 1).padStart(2, '0');
        const year = now.getFullYear();

        const timeEl = document.getElementById('hudTime');
        const dateEl = document.getElementById('hudDate');
        if (timeEl) timeEl.innerText = `${hh}:${mm}`;
        if (dateEl) dateEl.innerText = `${day}.${month}.${year}`;
    }
    update();
    setInterval(update, 1000);
}

/**
 * Parsing data objek atau JSON string
 */
function parseJsonSafe(arg) {
    if (typeof arg === 'object' && arg !== null) return arg;
    if (typeof arg === 'string') {
        try {
            return JSON.parse(arg);
        } catch (e) {}
    }
    return {};
}

window.addEventListener('DOMContentLoaded', () => {
    console.log('[CEF HUD] Kota Kecilku Roleplay HUD Initialized.');

    // HUD WAJIB UNFOCUSED AGAR KURSOR MOUSE HILANG SAAT GAMEPLAY
    if (typeof CefBridge !== 'undefined') {
        CefBridge.setFocus(false);
    }

    // Jalankan jam & tanggal real-time
    startClockUpdater();

    // Inisialisasi default 7 Hexagons Status
    setHexProgress('rectVoice', 100);
    setHexProgress('rectHealth', 100);
    setHexProgress('rectArmor', 0);
    setHexProgress('rectFood', 100);
    setHexProgress('rectWater', 100);
    setHexProgress('rectStress', 0, 'hexStress', 60, true);
    setHexProgress('rectSleep', 100, 'hexSleep', 20);
    setSpeedDisplay(0);
    updateRpmTicks(0);

    // Kirim sinyal ke Pawn bahwa HUD sudah siap menerima event
    if (typeof CefBridge !== 'undefined') {
        CefBridge.emit('client:onHudReady');
    }

    // ============================================================
    // 1. LISTENER UPDATE STATUS PLAYER (7 HEXAGONS)
    // ============================================================
    CefBridge.on('server:updatePlayerStatus', (...args) => {
        let data = {};
        if (args.length === 1) {
            data = parseJsonSafe(args[0]);
        } else {
            data = {
                health: Number(args[0]),
                armor: Number(args[1]),
                hunger: Number(args[2]),
                thirst: Number(args[3]),
                stress: Number(args[4]),
                sleepy: Number(args[5])
            };
        }

        // 1. Health / Darah
        if (data.health !== undefined) {
            setHexProgress('rectHealth', data.health, 'hexHealth', 20);
        }
        // 2. Armor / Rompi
        if (data.armor !== undefined) {
            setHexProgress('rectArmor', data.armor, 'hexArmor');
        }
        // 3. Hunger / Makan
        if (data.hunger !== undefined || data.food !== undefined) {
            setHexProgress('rectFood', data.hunger ?? data.food, 'hexFood', 20);
        }
        // 4. Thirst / Minum
        if (data.thirst !== undefined || data.water !== undefined) {
            setHexProgress('rectWater', data.thirst ?? data.water, 'hexWater', 20);
        }
        // 5. Stress / Stres (Ungu, mengisi saat naik, kritis >= 60%)
        if (data.stress !== undefined) {
            setHexProgress('rectStress', data.stress, 'hexStress', 60, true);
        }
        // 6. Sleepy / Ngantuk (Kuning, berkurang saat lelah, kritis <= 20%)
        if (data.sleepy !== undefined || data.sleep !== undefined) {
            setHexProgress('rectSleep', data.sleepy ?? data.sleep, 'hexSleep', 20);
        }
    });

    function updateCivilJobHud(rawJob) {
        const civilJobEl = document.getElementById('hudCivilJob');
        const civilJobPill = document.getElementById('pillCivilJob');
        if (!civilJobEl || !civilJobPill) return;

        const cleanJob = rawJob !== undefined && rawJob !== null ? String(rawJob).trim() : '';
        const isUnemployed = !cleanJob ||
            cleanJob.toLowerCase() === 'none' ||
            cleanJob.toLowerCase() === 'pengangguran' ||
            cleanJob.toLowerCase() === 'belum bekerja' ||
            cleanJob === '-';

        civilJobEl.innerText = isUnemployed ? 'Belum Bekerja' : cleanJob;
        civilJobPill.style.display = 'flex';
        if (isUnemployed) {
            civilJobPill.classList.add('unemployed');
        } else {
            civilJobPill.classList.remove('unemployed');
        }
    }

    CefBridge.on('server:updateCivilJob', (payload) => {
        if (typeof payload === 'object' && payload !== null) {
            updateCivilJobHud(payload.civilJob ?? payload.job ?? '');
        } else {
            const parsed = parseJsonSafe(payload);
            if (parsed && (parsed.civilJob !== undefined || parsed.job !== undefined)) {
                updateCivilJobHud(parsed.civilJob ?? parsed.job);
            } else {
                updateCivilJobHud(payload);
            }
        }
    });

    // ============================================================
    // 2. LISTENER UPDATE SERVER INFO HUD (TOP-RIGHT)
    // ============================================================
    CefBridge.on('server:updateServerInfo', (payload) => {
        const data = parseJsonSafe(payload);

        if (data.name !== undefined) {
            const nameEl = document.getElementById('hudPlayerName');
            if (nameEl) nameEl.innerText = data.name.replace('_', ' ');
        }
        if (data.id !== undefined) {
            const idEl = document.getElementById('hudPlayerId');
            if (idEl) idEl.innerText = String(data.id);
        }
        if (data.job !== undefined) {
            const jobEl = document.getElementById('hudPlayerJob');
            const jobRankEl = document.getElementById('hudPlayerJobRank');
            const jobPill = document.getElementById('pillJob');
            if (jobEl) {
                const jobStr = String(data.job).trim();
                jobEl.innerText = jobStr || 'Warga';
            }
            if (jobRankEl) {
                const rankStr = data.jobRank ? String(data.jobRank).trim() : '';
                if (rankStr && rankStr !== 'N/A') {
                    jobRankEl.innerText = rankStr;
                    jobRankEl.style.display = 'inline-block';
                } else {
                    jobRankEl.style.display = 'none';
                }
            }
            if (jobPill) {
                jobPill.style.display = 'flex';
                if (data.jobDuty) {
                    jobPill.classList.add('on-duty');
                } else {
                    jobPill.classList.remove('on-duty');
                }
            }
        }
        if (data.civilJob !== undefined) {
            updateCivilJobHud(data.civilJob);
        } else if (data.job !== undefined && !data.jobRank) {
            updateCivilJobHud(data.job);
        }
        if (data.family !== undefined) {
            const famEl = document.getElementById('hudPlayerFamily');
            if (famEl) {
                const famStr = String(data.family).trim();
                famEl.innerText = famStr || 'None';
            }
        }
        if (data.cash !== undefined) {
            const cashEl = document.getElementById('hudCash');
            if (cashEl) cashEl.innerText = formatCurrency(data.cash);
        }
        if (data.bank !== undefined) {
            const bankEl = document.getElementById('hudBank');
            if (bankEl) bankEl.innerText = formatCurrency(data.bank);
        }
    });

    // ============================================================
    // 3. LISTENER MODERN WEAPON HUD (TOP-RIGHT)
    // Sesuai referensi media_1794484266280_70b49703.png
    // Muncul HANYA jika memegang senjata (weaponId > 0)
    // ============================================================
    const weaponHud = document.getElementById('weaponHud');
    const weaponNameEl = document.getElementById('weaponName');
    const weaponTopAmmoEl = document.getElementById('weaponTopAmmo');
    const weaponBigAmmoEl = document.getElementById('weaponBigAmmo');
    const weaponImgEl = document.getElementById('weaponImg');

    CefBridge.on('server:updateWeapon', (payload, pClip, pAmmo, pName) => {
        let weaponId = 0;
        let clip = 0;
        let ammo = 0;
        let customName = null;

        if (typeof payload === 'object' && payload !== null) {
            weaponId = Number(payload.weaponId ?? payload.weapon ?? 0);
            clip = Number(payload.clip ?? 0);
            ammo = Number(payload.ammo ?? payload.totalAmmo ?? 0);
            customName = payload.name || payload.weaponName || null;
        } else if (typeof payload === 'string' && payload.startsWith('{')) {
            const d = parseJsonSafe(payload);
            weaponId = Number(d.weaponId ?? d.weapon ?? 0);
            clip = Number(d.clip ?? 0);
            ammo = Number(d.ammo ?? d.totalAmmo ?? 0);
            customName = d.name || d.weaponName || null;
        } else {
            weaponId = Number(payload) || 0;
            clip = Number(pClip) || 0;
            ammo = Number(pAmmo) || 0;
            customName = pName || null;
        }

        // Ketentuan: HANYA MUNCUL JIKA PEGANG SENJATA (sembunyikan jika fist / unarmed)
        if (weaponId > 0) {
            if (weaponHud) weaponHud.style.display = 'flex';
            if (weaponNameEl) {
                weaponNameEl.innerText = customName || WEAPON_NAMES[weaponId] || `Weapon #${weaponId}`;
            }

            // Hitung reserve ammo dan clip ammo untuk tampilan "13 / 18" (sesuai Gambar 2)
            let displayClip = clip;
            let displayReserve = ammo;

            if (clip > 0) {
                displayClip = clip;
                displayReserve = Math.max(0, ammo - clip);
            } else if (ammo > 0) {
                const magSize = WEAPON_CLIP_SIZES[weaponId] || 30;
                displayClip = Math.min(magSize, ammo);
                displayReserve = Math.max(0, ammo - displayClip);
            } else {
                displayClip = 0;
                displayReserve = 0;
            }

            if (weaponTopAmmoEl) weaponTopAmmoEl.innerText = String(displayReserve);
            if (weaponBigAmmoEl) weaponBigAmmoEl.innerText = String(displayClip);

            if (weaponImgEl) {
                weaponImgEl.src = `weapons/${weaponId}.svg`;
                weaponImgEl.onerror = () => {
                    weaponImgEl.src = 'weapons/default.svg';
                };
            }
        } else {
            // Tangan kosong / Fist -> sembunyikan sepenuhnya
            if (weaponHud) weaponHud.style.display = 'none';
        }
    });

    // ============================================================
    // 4. LISTENER VEHICLE SPEEDOMETER (DI SEBELAH KANAN MINIMAP)
    // ============================================================
    const speedoWrap = document.getElementById('speedoWrap');
    const fuelFill = document.getElementById('fuelFill');
    const gearVal = document.getElementById('gearVal');
    const seatbeltBadge = document.getElementById('seatbeltBadge');

    CefBridge.on('server:updateVehicleStatus', (...args) => {
        let data = {};
        if (args.length === 1) {
            data = parseJsonSafe(args[0]);
        } else {
            data = {
                inVehicle: Boolean(args[0]),
                speed: Number(args[1]),
                fuel: Number(args[2]),
                gear: args[3] || 'D'
            };
        }

        if (speedoWrap) {
            if (data.inVehicle) {
                speedoWrap.style.display = 'block';
                setSpeedDisplay(data.speed || 0);
                updateRpmTicks(data.speed || 0);

                if (fuelFill && data.fuel !== undefined) {
                    const clampedFuel = Math.max(0, Math.min(100, Number(data.fuel)));
                    fuelFill.style.height = `${clampedFuel}%`;
                    if (clampedFuel <= 15) {
                        fuelFill.style.background = '#e5484d';
                    } else {
                        fuelFill.style.background = '#ffad5a';
                    }
                }

                if (gearVal && data.gear !== undefined) {
                    gearVal.innerText = String(data.gear);
                }

                if (seatbeltBadge && data.seatbelt !== undefined) {
                    if (data.seatbelt) {
                        seatbeltBadge.classList.add('active');
                    } else {
                        seatbeltBadge.classList.remove('active');
                    }
                }
            } else {
                speedoWrap.style.display = 'none';
            }
        }
    });

    // Voice Status
    CefBridge.on('server:updateVoice', (talking, level) => {
        const hexVoice = document.getElementById('hexVoice');
        if (!hexVoice) return;
        if (talking) {
            hexVoice.classList.add('talking');
        } else {
            hexVoice.classList.remove('talking');
        }
        if (level !== undefined) {
            setHexProgress('rectVoice', level);
        }
    });

    // ============================================================
    // 5. FIVEM MODERN NOTIFICATION & TARGET PROMPT SYSTEM
    // ============================================================
    const NotifyAudio = {
        ctx: null,
        init() {
            if (!this.ctx) {
                try {
                    const AudioContext = window.AudioContext || window.webkitAudioContext;
                    if (AudioContext) this.ctx = new AudioContext();
                } catch (e) {}
            }
        },
        play(type) {
            try {
                this.init();
                if (!this.ctx) return;
                if (this.ctx.state === 'suspended') this.ctx.resume();

                const now = this.ctx.currentTime;
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();

                if (type === 'error') {
                    osc.type = 'sawtooth';
                    osc.frequency.setValueAtTime(220, now);
                    osc.frequency.setValueAtTime(140, now + 0.1);
                    gain.gain.setValueAtTime(0.12, now);
                    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
                    osc.connect(gain);
                    gain.connect(this.ctx.destination);
                    osc.start(now);
                    osc.stop(now + 0.25);
                } else if (type === 'warning' || type === 'target' || type === 'interaction') {
                    osc.type = 'triangle';
                    osc.frequency.setValueAtTime(580, now);
                    osc.frequency.setValueAtTime(740, now + 0.08);
                    gain.gain.setValueAtTime(0.1, now);
                    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
                    osc.connect(gain);
                    gain.connect(this.ctx.destination);
                    osc.start(now);
                    osc.stop(now + 0.2);
                } else {
                    // Success / Info
                    osc.type = 'sine';
                    osc.frequency.setValueAtTime(740, now);
                    osc.frequency.exponentialRampToValueAtTime(1180, now + 0.1);
                    gain.gain.setValueAtTime(0.09, now);
                    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
                    osc.connect(gain);
                    gain.connect(this.ctx.destination);
                    osc.start(now);
                    osc.stop(now + 0.15);
                }
            } catch (e) {}
        }
    };

    const NotifySvgIcons = {
        success: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>`,
        info: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>`,
        warning: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>`,
        error: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>`,
        target: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><circle cx="12" cy="12" r="6"></circle><circle cx="12" cy="12" r="2"></circle></svg>`,
        interaction: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><circle cx="12" cy="12" r="6"></circle><circle cx="12" cy="12" r="2"></circle></svg>`,
        default: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path><path d="M13.73 21a2 2 0 0 1-3.46 0"></path></svg>`
    };

    // State untuk debounce prompt interaksi dekat (ALT)
    let currentPromptIdentity = null;
    let activePromptCard = null;

    function showNotification(type = 'info', title = '', message = '', duration = 4000, key = null, isPrompt = false) {
        const container = document.getElementById('notification-container');
        if (!container) return null;

        const normType = (type || 'info').toLowerCase();
        const displayTitle = title || (normType.toUpperCase());
        const displayMsg = message || '';
        const dur = Math.max(1500, Number(duration) || 3500);

        const card = document.createElement('div');
        card.className = `notif-card ${normType}`;

        let iconHtml = '';
        if (key) {
            iconHtml = `<span style="font-size: 13px; font-weight: 800; letter-spacing: 0.5px;">${key}</span>`;
        } else {
            iconHtml = NotifySvgIcons[normType] || NotifySvgIcons.default;
        }

        card.innerHTML = `
            <div class="notif-icon">
                ${iconHtml}
            </div>
            <div class="notif-content">
                <div class="notif-title">${displayTitle}</div>
                <div class="notif-desc">${displayMsg}</div>
            </div>
            <div class="notif-progress-track">
                <div class="notif-progress-bar" style="animation: progressShrink ${dur}ms linear forwards;"></div>
            </div>
        `;

        container.appendChild(card);
        NotifyAudio.play(normType);

        const dismissTimeout = setTimeout(() => {
            dismiss();
        }, dur);

        function dismiss() {
            clearTimeout(dismissTimeout);
            card.classList.add('fade-out');
            setTimeout(() => {
                if (card.parentNode) card.parentNode.removeChild(card);
                if (activePromptCard === card) activePromptCard = null;
            }, 300);
        }

        card.dismiss = dismiss;
        return card;
    }

    function handleTargetPrompt(data) {
        if (!data) return;
        const key = data.key || 'ALT';
        const title = data.title || `INTERAKSI [${key}]`;
        const msg = data.message || data.desc || data.text || 'Tekan tombol untuk berinteraksi';
        const identity = `${title}_${msg}`;

        // Jika pemain masih di dekat target yang sama, jangan munculkan ulang terus menerus
        if (currentPromptIdentity === identity) return;
        currentPromptIdentity = identity;

        if (activePromptCard) {
            activePromptCard.dismiss();
        }

        activePromptCard = showNotification('target', title, msg, 3500, key, true);
    }

    function hideTargetPrompt() {
        // Pemain menjauh dari target - reset identity sehingga saat mendekat lagi bisa muncul 3-4 detik
        currentPromptIdentity = null;
        if (activePromptCard) {
            activePromptCard.dismiss();
            activePromptCard = null;
        }
    }

    // Listener Notifikasi Umum
    CefBridge.on('notify:show', (payload) => {
        let data = payload;
        if (typeof payload === 'string') {
            try {
                data = JSON.parse(payload);
            } catch (e) {
                data = { type: 'info', title: 'INFORMASI', message: payload, duration: 4000 };
            }
        }
        if (data) {
            if (data.isPrompt || data.type === 'target' || data.type === 'interaction') {
                handleTargetPrompt(data);
            } else {
                showNotification(data.type, data.title, data.message, data.duration, data.key);
            }
        }
    });

    // Listener Proximity Prompt Target / Area Interaksi
    CefBridge.on('target:promptShow', (payload) => {
        let data = payload;
        if (typeof payload === 'string') {
            try {
                data = JSON.parse(payload);
            } catch (e) {
                data = { message: payload, key: 'ALT' };
            }
        }
        handleTargetPrompt(data);
    });

    CefBridge.on('target:promptHide', () => {
        hideTargetPrompt();
    });

    // =========================================================================
    // 5. FIVEM ITEM NOTIFICATION CONTROLLER (Item Box Add / Remove)
    // =========================================================================
    const ItemCustomMap = {
        'kentang': 'french_fries',
        'french_fries': 'french_fries',
        'fries': 'french_fries',
        'air': 'air_mineral',
        'water': 'air_mineral',
        'mineral': 'air_mineral',
        'kopi': 'brewed_coffee',
        'coffee': 'brewed_coffee',
        'bandage': 'perban',
        'hoe': 'cangkul',
        'wood': 'kayu',
        'iron': 'besi',
        'gold': 'emas',
        'diamond': 'berlian',
        'stone': 'batu',
        'phone': 'smartphone',
        'hp': 'smartphone',
        'repairkit': 'toolkit',
        'ammo': 'ammo_9x19mm',
        'component': 'komponen',
        'armor': 'kevlar_biru',
        'kevlar': 'kevlar_biru',
        'key': 'newbie_key',
        'weed': 'daun_ganja',
        'marijuana': 'daun_ganja',
        'fish': 'ikan',
        'meat': 'daging',
        'cash': 'cash',
        'uang': 'cash',
        'dirty_money': 'moneybag',
        'dirtymoney': 'moneybag'
    };

    function resolveItemIcon(itemName, iconOverride) {
        if (iconOverride) {
            if (iconOverride.includes('<svg') || iconOverride.startsWith('http') || iconOverride.includes('/') || iconOverride.length <= 4) {
                return iconOverride;
            }
        }

        const clean = (itemName || '').toLowerCase().trim()
            .replace(/\s+/g, '_')
            .replace(/[^a-z0-9_]/g, '');

        const mapped = ItemCustomMap[clean] || clean;
        const imgPath = `../inventory/img/items/${mapped}.png`;

        return `<img src="${imgPath}" alt="${itemName}" onerror="this.onerror=null;this.parentElement.innerHTML='📦';">`;
    }

    function showItemNotification(type, itemName, count, icon, duration = 3500) {
        const container = document.getElementById('item-notif-container');
        if (!container) return;

        const actionType = (type || 'add').toLowerCase() === 'remove' ? 'remove' : 'add';
        let formattedCount = count;
        if (typeof count === 'number') {
            formattedCount = (actionType === 'remove' ? `-${count}x` : `+${count}x`);
        } else if (typeof count === 'string') {
            if (actionType === 'remove') {
                formattedCount = count.startsWith('-') ? count : `-${count.replace(/^\+/, '')}`;
            } else {
                formattedCount = count.startsWith('+') ? count : `+${count.replace(/^-/, '')}`;
            }
        }

        const iconContent = resolveItemIcon(itemName, icon);
        const card = document.createElement('div');
        card.className = `item-card ${actionType}`;

        const iconHtml = (typeof iconContent === 'string' && (iconContent.startsWith('<') || iconContent.length <= 4))
            ? iconContent 
            : `<img src="${iconContent}" alt="${itemName}" onerror="this.onerror=null;this.parentElement.innerHTML='📦';">`;

        card.innerHTML = `
            <div class="item-qty-badge">${formattedCount}</div>
            <div class="item-icon-box">${iconHtml}</div>
            <div class="item-title" title="${itemName}">${itemName}</div>
        `;

        container.appendChild(card);
        NotifyAudio.play(actionType === 'remove' ? 'warning' : 'success');

        const dur = Math.max(1500, Number(duration) || 3500);
        setTimeout(() => {
            card.classList.add('fade-out');
            setTimeout(() => {
                if (card.parentNode) card.parentNode.removeChild(card);
            }, 200);
        }, dur);
    }

    window.showItemNotification = showItemNotification;

    // Listener CEF Bridge untuk Item Notification
    CefBridge.on('item:notify', (payload) => {
        let data = payload;
        if (typeof payload === 'string') {
            try {
                data = JSON.parse(payload);
            } catch (e) {
                data = { type: 'add', name: payload, count: '1x' };
            }
        }
        if (data) {
            showItemNotification(
                data.type || 'add',
                data.name || data.item || 'Item',
                data.count || data.quantity || data.total || '1x',
                data.icon,
                data.duration || 3500
            );
        }
    });

    CefBridge.on('itemNotification', (payload) => {
        let data = payload;
        if (typeof payload === 'string') {
            try { data = JSON.parse(payload); } catch (e) { data = { type: 'add', name: payload, count: '1x' }; }
        }
        if (data) {
            showItemNotification(data.type, data.name, data.count, data.icon, data.duration);
        }
    });

    // Listen postMessage fallback
    window.addEventListener('message', (event) => {
        if (!event.data) return;
        const d = event.data;
        if (d.action === 'notify' || d.type === 'notify') {
            showNotification(d.notifType || d.type, d.title, d.message, d.duration, d.key);
        } else if (d.action === 'targetPrompt') {
            handleTargetPrompt(d);
        } else if (d.action === 'hideTargetPrompt') {
            hideTargetPrompt();
        } else if (d.action === 'itemNotification' || d.action === 'itemNotify') {
            showItemNotification(d.type, d.name, d.count, d.icon, d.duration);
        }
    });
});
