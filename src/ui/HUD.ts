import { COSMETICS, KILL_EFFECTS, MARKER_SKINS, ROULETTE_DLC_COST, TRAIL_STYLES } from '../game/Economy';
import { ClassicSubmode } from '../game/ClassicMode';
import { CustomPresetType, EngineSnapshot, GameEngine } from '../game/GameEngine';

type MenuScreen =
  | 'main'
  | 'login'
  | 'play'
  | 'play_solo'
  | 'play_customs'
  | 'customize'
  | 'customize_character'
  | 'customize_weapon'
  | 'customize_effects'
  | 'settings'
  | 'settings_account'
  | 'settings_store'
  | 'settings_display'
  | 'settings_terms'
  | 'settings_help'
  | 'board';

export class HUD {
  private root: HTMLElement;
  private engine: GameEngine;
  private screen: MenuScreen = 'main';
  private authMode: 'login' | 'register' = 'login';
  private notice: string | null = null;
  private previewPopup: {
    kind: 'marker' | 'trail' | 'effect';
    id: string;
    title: string;
    subtitle: string;
    colorHex: string;
    secondaryHex?: string;
    styleMode: string;
  } | null = null;
  private guestOnlineAcknowledged = false;
  private customSubView: 'hub' | 'create' | 'join' = 'hub';
  private customVisibility: 'public' | 'private' = 'public';
  private customPassword = '';
  private customTab: 'teams' | 'ffa' = 'teams';
  private customPreset: CustomPresetType = '1v1';
  private endOverlay: {
    victory: boolean;
    title: string;
    detail: string;
    coinsEarned: number;
    canSecondChance: boolean;
  } | null = null;

  constructor(root: HTMLElement, engine: GameEngine) {
    this.root = root;
    this.engine = engine;

    if (!this.engine.economy.currentUser) {
      this.screen = 'login';
    }

    this.engine.onStateChange = (snap) => this.render(snap);
    this.engine.onMatchEnd = (summary) => {
      this.endOverlay = summary;
      this.render(this.engine.getSnapshot());
    };

    this.render(this.engine.getSnapshot());
  }

  private formatClock(totalSeconds: number): string {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  private go(next: MenuScreen): void {
    this.notice = null;
    if (next === 'play_customs') {
      this.customSubView = 'hub';
    }
    this.screen = next;
    this.engine.sfx.playClick();
    this.render(this.engine.getSnapshot());
  }

  private renderSidePreviewStage(): string {
    if (!this.previewPopup) {
      return `
        <aside class="cust-preview-stage empty">
          <div class="cust-preview-head">
            <strong>Kill Effect Preview</strong>
            <span class="cust-preview-badge">Select an effect</span>
          </div>
          <div class="cust-preview-canvas">
            <div class="cust-preview-placeholder">Click <strong>👁 Preview</strong> on any kill effect to see its burst animation here.</div>
          </div>
        </aside>
      `;
    }

    const p = this.previewPopup;
    const modeClass = `kfx-${p.styleMode}`;
    return `
      <aside class="cust-preview-stage active ${modeClass}" data-preview-style="${p.styleMode}" style="--p-color:${p.colorHex};--p-sec:${p.secondaryHex ?? p.colorHex};">
        <div class="cust-preview-head">
          <div>
            <strong>${p.title}</strong>
            <small>${p.subtitle}</small>
          </div>
          <div class="row-tight">
            <button id="btn-replay-side-preview" class="btn-chip">↻ Replay</button>
            <button id="btn-close-side-preview" class="btn-chip">✕</button>
          </div>
        </div>
        <div class="cust-preview-canvas">
          <div class="kfx-scene ${modeClass}">
            <div class="kfx-target-stickman">
              <div class="kt-head"></div>
              <div class="kt-visor"></div>
              <div class="kt-torso"></div>
              <div class="kt-leg-l"></div>
              <div class="kt-leg-r"></div>
              <div class="kt-arm-l"></div>
              <div class="kt-arm-r"></div>
            </div>
            <div class="kfx-wave"></div>
            <div class="kfx-wave w2"></div>
            <div class="kfx-particles">
              <span class="kp p1"></span>
              <span class="kp p2"></span>
              <span class="kp p3"></span>
              <span class="kp p4"></span>
              <span class="kp p5"></span>
              <span class="kp p6"></span>
              <span class="kp p7"></span>
              <span class="kp p8"></span>
            </div>
          </div>
        </div>
      </aside>
    `;
  }

  public render(snap: EngineSnapshot): void {
    if (snap.screen === 'menu') {
      this.renderMenu(snap);
    } else {
      this.renderInGame(snap);
    }
  }

  private renderHeaderBar(backTo?: MenuScreen, crumb?: string): string {
    return `
      <div class="nav-bar">
        ${
          backTo
            ? `<button id="btn-back" class="btn-back" data-to="${backTo}">← Back</button>`
            : `<span></span>`
        }
        ${crumb ? `<span class="crumb">${crumb}</span>` : ''}
      </div>
    `;
  }

  private renderAuthView(snap: EngineSnapshot, backTo?: MenuScreen): string {
    return `
      ${this.renderHeaderBar(backTo ?? (snap.loggedInUser ? 'main' : undefined), backTo ? 'Settings / Account' : 'Account Login')}
      <h2>${this.authMode === 'login' ? 'Sign In' : 'Create Account'}</h2>
      <p class="subtitle">Active session: <strong>${snap.displayName}</strong> ${snap.loggedInUser ? '• Saved Account' : '• Guest'}</p>

      <div class="seg-row">
        <button id="auth-tab-login" class="seg-btn ${this.authMode === 'login' ? 'active' : ''}">Sign In</button>
        <button id="auth-tab-register" class="seg-btn ${this.authMode === 'register' ? 'active' : ''}">Register</button>
      </div>

      <div class="stack">
        <input id="auth-user" class="field" placeholder="Username" value="${snap.loggedInUser ?? ''}" />
        <input id="auth-pass" type="password" class="field" placeholder="Passcode (3+ chars)" />
        <button id="auth-submit" class="btn-primary">
          ${this.authMode === 'login' ? 'Sign In' : 'Create & Sign In'}
        </button>
        ${
          snap.loggedInUser
            ? `<button id="auth-logout" class="btn-secondary">Sign Out</button>`
            : `<button id="auth-guest" class="btn-ghost-wide">Play as Guest</button>`
        }
      </div>
    `;
  }

  private renderMenu(snap: EngineSnapshot): void {
    const noticeBox = this.notice ? `<div class="notice">${this.notice}</div>` : '';
    let content = '';

    if (this.screen === 'login') {
      content = this.renderAuthView(snap);
    } else if (this.screen === 'main') {
      content = `
        <h1 class="title">Pænt</h1>
        <p class="subtitle">Signed in as <strong>${snap.displayName}</strong></p>
        <div class="main-grid">
          <button id="nav-play" class="tile tile-primary">
            <strong>Play</strong>
            <span>Solo Offline &amp; Custom Rooms</span>
          </button>
          <button id="nav-customize" class="tile">
            <strong>Customize</strong>
            <span>Kill Effects</span>
          </button>
          <button id="nav-settings" class="tile">
            <strong>Settings</strong>
            <span>Account • Store • Audio • Help</span>
          </button>
          <button id="nav-board" class="tile">
            <strong>Board</strong>
            <span>Survival Campaign Waves</span>
          </button>
        </div>
      `;
    } else if (this.screen === 'play') {
      content = `
        ${this.renderHeaderBar('main', 'Play')}
        <h2>Play</h2>
        <p class="subtitle">Offline Solo modes against bots or Custom rooms with a friend.</p>
        <div class="stack">
          <button id="nav-play-solo" class="btn-primary">Solo (Offline vs. Bots)</button>
          <button id="nav-play-customs" class="btn-secondary">Customs (Create / Join Room)</button>
        </div>
      `;
    } else if (this.screen === 'play_solo') {
      content = `
        ${this.renderHeaderBar('play', 'Play / Solo')}
        <h2>Solo (Offline)</h2>
        <p class="subtitle">Play solo against AI bots.</p>
        <div class="stack">
          <button class="btn-secondary btn-solo" data-mode="survival">Survival Campaign</button>
          <button class="btn-secondary btn-solo" data-mode="2v2">2v2</button>
        </div>
      `;
    } else if (this.screen === 'play_customs') {
      const rouletteUnlocked = snap.unlockedRouletteDlc;
      const isHost = snap.customRoom.hostName === snap.displayName;
      const myReady = Boolean(snap.customRoom.readyMap?.[snap.displayName]);
      const countdownBanner =
        snap.customRoom.countdownSeconds !== null
          ? `<div class="info-box"><strong>Full Lobby Countdown: Starting in ${snap.customRoom.countdownSeconds}s...</strong></div>`
          : '';

      const lobbyRosterHtml = `
        <div class="room-card">
          <div class="room-head">
            <span>Room: <strong class="room-code">${snap.roomCode}</strong> (${snap.customRoom.visibility.toUpperCase()})</span>
            <span class="pill">${snap.customRoom.memberCount}/${snap.customRoom.maxPlayers} Players &bull; Mode: <strong>${snap.customRoom.preset.toUpperCase()}</strong></span>
          </div>
          ${countdownBanner}
          <div class="stack">
            ${(snap.customRoom.members ?? [snap.displayName]).map((member) => {
              const readyTag = snap.customRoom.readyMap?.[member] ? '🟢 Ready' : '🟡 Not Ready';
              const kickBtn =
                isHost && member !== snap.displayName
                  ? `<button class="btn-secondary btn-kick-member" data-kick="${member}">Kick</button>`
                  : '';
              return `<div class="row"><span>${member === snap.customRoom.hostName ? '👑 ' : ''}${member} — ${readyTag}</span>${kickBtn}</div>`;
            }).join('')}
          </div>
          <div class="row">
            <button id="btn-toggle-ready" class="btn-secondary">${myReady ? 'Set Not Ready' : 'Ready to Play'}</button>
            <button id="btn-start-custom" class="btn-primary">Start Match</button>
          </div>
        </div>
      `;

      if (this.customSubView === 'create') {
        content = `
          ${this.renderHeaderBar('play_customs', 'Customs / Create Room')}
          <h2>Create Room</h2>
          <div class="seg-row">
            <button id="cvis-public" class="seg-btn ${this.customVisibility === 'public' ? 'active' : ''}">Public</button>
            <button id="cvis-private" class="seg-btn ${this.customVisibility === 'private' ? 'active' : ''}">Private (Password)</button>
          </div>
          ${this.customVisibility === 'private'
            ? `<div class="join-row"><input id="room-pass-input" class="field" type="password" placeholder="Set room password" value="${this.customPassword}" /></div>`
            : ''}
          <div class="seg-row">
            <button id="ctab-teams" class="seg-btn ${this.customTab === 'teams' ? 'active' : ''}">Teams</button>
            <button id="ctab-ffa" class="seg-btn ${this.customTab === 'ffa' ? 'active' : ''}">FFA</button>
          </div>
          ${this.customTab === 'teams'
            ? `
              <div class="seg-row">
                <button class="seg-btn btn-preset ${this.customPreset === '1v1' ? 'active' : ''}" data-preset="1v1">1v1</button>
                <button class="seg-btn btn-preset ${this.customPreset === '2v2' ? 'active' : ''}" data-preset="2v2">2v2</button>
                <button class="seg-btn btn-preset ${this.customPreset === '2v2v2' ? 'active' : ''}" data-preset="2v2v2">2v2v2</button>
                <button class="seg-btn btn-preset ${this.customPreset === '4v4' ? 'active' : ''}" data-preset="4v4">4v4</button>
              </div>
            `
            : `
              <div class="seg-row">
                <button class="seg-btn btn-preset ${this.customPreset === 'ffa8' ? 'active' : ''}" data-preset="ffa8">8 Player</button>
                ${rouletteUnlocked
                  ? `<button class="seg-btn btn-preset ${this.customPreset === 'roulette_dlc' ? 'active' : ''}" data-preset="roulette_dlc">Russian Roulette</button>`
                  : `<button id="btn-open-dlc-store" class="seg-btn locked">🔒 Russian Roulette (Locked)</button>`}
              </div>
            `}
          <button id="room-create" class="btn-primary">Create &amp; Open Lobby</button>
          ${lobbyRosterHtml}
        `;
      } else if (this.customSubView === 'join') {
        const rooms = this.engine.roomDirectory ?? [];
        const roomRowsHtml = rooms.length > 0
          ? rooms.map((r) => `
              <div class="room-card">
                <div class="room-head">
                  <span><strong>${r.code}</strong> &bull; Host: ${r.hostName}</span>
                  <span class="pill">${r.visibility === 'private' ? '🔒 Private' : '🌐 Public'} &bull; ${r.preset.toUpperCase()} &bull; ${r.memberCount}/${r.maxPlayers}</span>
                </div>
                <div class="join-row">
                  ${r.visibility === 'private'
                    ? `<input id="join-pass-${r.code}" class="field" type="password" placeholder="Room password" />`
                    : ''}
                  <button class="btn-primary btn-join-listed" data-code="${r.code}" data-private="${r.visibility === 'private' ? '1' : '0'}">Join Room</button>
                </div>
              </div>
            `).join('')
          : '<p class="subtitle">No active rooms listed yet. Create a room or enter a 4-character code below.</p>';

        content = `
          ${this.renderHeaderBar('play_customs', 'Customs / Join Room')}
          <h2>Join Room</h2>
          <div class="join-row">
            <input id="room-join-input" class="field" maxlength="4" placeholder="4-char room code" />
            <input id="room-join-pass" class="field" type="password" placeholder="Password (if private)" />
            <button id="room-join-btn" class="btn-secondary">Join Code</button>
          </div>
          <div class="stack">${roomRowsHtml}</div>
          ${lobbyRosterHtml}
        `;
      } else {
        content = `
          ${this.renderHeaderBar('play', 'Customs')}
          <h2>Customs</h2>
          <p class="subtitle">Create a public or private room, or browse open rooms to join.</p>
          <div class="stack">
            <button id="nav-customs-create" class="btn-primary">Create Room</button>
            <button id="nav-customs-join" class="btn-secondary">Join Room</button>
          </div>
          ${lobbyRosterHtml}
        `;
      }
    } else if (this.screen === 'customize') {
      const list = KILL_EFFECTS.map((k) => {
        const owned = this.engine.economy.unlockedKillEffects.includes(k.id);
        const equipped = this.engine.economy.equippedKillEffect.id === k.id;
        return `
          <div class="item-row ${k.isSpecial ? 'special' : ''}">
            <div class="fx-info">
              <strong>${k.name}</strong>
              <small>${k.description}</small>
            </div>
            <div class="row-tight fx-actions">
              <button class="btn-preview btn-fx-preview" data-fid="${k.id}">👁 Preview</button>
              <button class="btn-chip btn-fx ${equipped ? 'equipped' : ''}" data-fid="${k.id}">
                ${equipped ? 'Equipped' : owned ? 'Equip' : `🪙 ${k.cost}`}
              </button>
            </div>
          </div>
        `;
      }).join('');
      content = `
        ${this.renderHeaderBar('main', 'Customize / Kill Effects')}
        <h2>Kill Effects</h2>
        <div class="cust-split">
          <div class="cust-list-col">
            <div class="scroll-list fx-scroll-list">${list}</div>
          </div>
          ${this.renderSidePreviewStage()}
        </div>
      `;
    } else if (this.screen === 'customize_weapon') {
      const list = MARKER_SKINS.map((m) => {
        const owned = this.engine.economy.unlockedMarkers.includes(m.id);
        const equipped = this.engine.economy.equippedMarker.id === m.id;
        return `
          <div class="item-row ${m.isSpecial ? 'special' : ''}">
            <div>
              <strong>${m.name}</strong>
              <small>${m.description}</small>
            </div>
            <div class="row-tight">
              <button class="btn-preview btn-marker-preview" data-mid="${m.id}">👁 Preview</button>
              <button class="btn-chip btn-marker ${equipped ? 'equipped' : ''}" data-mid="${m.id}">
                ${equipped ? 'Equipped' : owned ? 'Equip' : `🪙 ${m.cost}`}
              </button>
            </div>
          </div>
        `;
      }).join('');
      content = `
        ${this.renderHeaderBar('customize', 'Customize / Weapon')}
        <h2>Weapon & Shot Trail</h2>
        <div class="cust-split">
          <div class="cust-list-col">
            <div class="scroll-list">${list}</div>
            <h3 style="margin:14px 0 6px;font-size:1.05rem;">Shot & Trail</h3>
            <div class="scroll-list">${TRAIL_STYLES.map((t) => {
              const owned = this.engine.economy.unlockedTrails.includes(t.id);
              const equipped = this.engine.economy.equippedTrail.id === t.id;
              return `
                <div class="item-row ${t.isSpecial ? 'special' : ''}">
                  <div>
                    <strong>${t.name}</strong>
                    <small>${t.description}</small>
                  </div>
                  <div class="row-tight">
                    <button class="btn-preview btn-trail-preview" data-tid="${t.id}">👁 Shot</button>
                    <button class="btn-chip btn-trail ${equipped ? 'equipped' : ''}" data-tid="${t.id}">
                      ${equipped ? 'Equipped' : owned ? 'Equip' : `🪙 ${t.cost}`}
                    </button>
                  </div>
                </div>
              `;
            }).join('')}</div>
          </div>
          ${this.renderSidePreviewStage()}
        </div>
      `;
    } else if (this.screen === 'customize_effects') {
      const list = KILL_EFFECTS.map((k) => {
        const owned = this.engine.economy.unlockedKillEffects.includes(k.id);
        const equipped = this.engine.economy.equippedKillEffect.id === k.id;
        return `
          <div class="item-row ${k.isSpecial ? 'special' : ''}">
            <div>
              <strong>${k.name}</strong>
              <small>${k.description}</small>
            </div>
            <div class="row-tight">
              <button class="btn-preview btn-fx-preview" data-fid="${k.id}">👁 Preview</button>
              <button class="btn-chip btn-fx ${equipped ? 'equipped' : ''}" data-fid="${k.id}">
                ${equipped ? 'Equipped' : owned ? 'Equip' : `🪙 ${k.cost}`}
              </button>
            </div>
          </div>
        `;
      }).join('');
      content = `
        ${this.renderHeaderBar('customize', 'Customize / Effects')}
        <h2>Effects</h2>
        <div class="cust-split">
          <div class="cust-list-col">
            <div class="scroll-list">${list}</div>
          </div>
          ${this.renderSidePreviewStage()}
        </div>
      `;
    } else if (this.screen === 'settings') {
      content = `
        ${this.renderHeaderBar('main', 'Settings')}
        <h2>Settings</h2>
        <div class="stack">
          <button id="nav-set-account" class="btn-secondary">Account</button>
          <button id="nav-set-store" class="btn-secondary">Store</button>
          <button id="nav-set-display" class="btn-secondary">Display and Sound</button>
          <button id="nav-set-terms" class="btn-secondary">Terms and Agreement</button>
          <button id="nav-set-help" class="btn-secondary">Help</button>
        </div>
      `;
    } else if (this.screen === 'settings_account') {
      content = this.renderAuthView(snap, 'settings');
    } else if (this.screen === 'settings_store') {
      const dlcItem = `
        <div class="item-row special">
          <div>
            <strong>Russian Roulette (FFA Pack)</strong>
            <small>Unlocks Russian Roulette under Play &rarr; Customs &rarr; FFA.</small>
          </div>
          <button id="btn-buy-roulette-dlc" class="btn-chip ${snap.unlockedRouletteDlc ? 'equipped' : ''}">
            ${snap.unlockedRouletteDlc ? 'Unlocked' : `🪙 ${ROULETTE_DLC_COST}`}
          </button>
        </div>
      `;

      const markerItems = MARKER_SKINS.filter((m) => m.cost > 0)
        .map((m) => {
          const owned = this.engine.economy.unlockedMarkers.includes(m.id);
          const equipped = this.engine.economy.equippedMarker.id === m.id;
          return `
            <div class="item-row ${m.isSpecial ? 'special' : ''}">
              <div><strong>${m.name}</strong><small>${m.description}</small></div>
              <button class="btn-chip btn-marker ${equipped ? 'equipped' : ''}" data-mid="${m.id}">
                ${equipped ? 'Equipped' : owned ? 'Equip' : `🪙 ${m.cost}`}
              </button>
            </div>
          `;
        })
        .join('');

      const fxItems = KILL_EFFECTS.filter((k) => k.cost > 0)
        .map((k) => {
          const owned = this.engine.economy.unlockedKillEffects.includes(k.id);
          const equipped = this.engine.economy.equippedKillEffect.id === k.id;
          return `
            <div class="item-row ${k.isSpecial ? 'special' : ''}">
              <div><strong>${k.name}</strong><small>${k.description}</small></div>
              <div class="row-tight">
                <button class="btn-preview btn-fx-preview" data-fid="${k.id}">👁 Preview</button>
                <button class="btn-chip btn-fx ${equipped ? 'equipped' : ''}" data-fid="${k.id}">
                  ${equipped ? 'Equipped' : owned ? 'Equip' : `🪙 ${k.cost}`}
                </button>
              </div>
            </div>
          `;
        })
        .join('');

      content = `
        ${this.renderHeaderBar('settings', 'Settings / Store')}
        <h2>Store</h2>
        <div class="scroll-list">
          ${dlcItem}
          ${markerItems}
          ${fxItems}
        </div>
      `;
    } else if (this.screen === 'settings_display') {
      content = `
        ${this.renderHeaderBar('settings', 'Settings / Display & Sound')}
        <h2>Display and Sound</h2>
        <div class="stack">
          <button id="btn-audio-toggle" class="btn-secondary">
            Sound FX: ${this.engine.sfx.muted ? 'Muted' : 'On'}
          </button>
          <label class="field-label">Match Length:
            <select id="sel-match-length" class="field">
              <option value="3" ${snap.matchMinutesSetting === 3 ? 'selected' : ''}>3 Minutes</option>
              <option value="4" ${snap.matchMinutesSetting === 4 ? 'selected' : ''}>4 Minutes</option>
              <option value="5" ${snap.matchMinutesSetting === 5 ? 'selected' : ''}>5 Minutes</option>
            </select>
          </label>
          <button id="btn-cam-reset" class="btn-ghost-wide">Reset Camera</button>
        </div>
      `;
    } else if (this.screen === 'settings_terms') {
      content = `
        ${this.renderHeaderBar('settings', 'Settings / Terms & Agreement')}
        <h2>Terms and Agreement</h2>
        <div class="info-box">
          <p>Coins, unlocks, and accounts in Paentv1.1 are stored locally in your browser for gameplay and testing.</p>
          <p>Virtual currency has no real-world monetary value.</p>
        </div>
      `;
    } else if (this.screen === 'settings_help') {
      content = `
        ${this.renderHeaderBar('settings', 'Settings / Help')}
        <h2>Help</h2>
        <div class="info-box">
          <p><strong>Solo:</strong> Offline bot matches (Survival Campaign, 2v2).</p>
          <p><strong>Customs:</strong> Create or join a 4-character room code to test with a friend. Buy Russian Roulette in <em>Settings &rarr; Store</em> to play it under <em>FFA</em>.</p>
          <p><strong>Arena:</strong> Tap friendly cover to hide, tap enemy cover to aim, and press <em>Lock In</em>.</p>
        </div>
      `;
    } else if (this.screen === 'board') {
      const rows = this.engine.economy.leaderboard
        .map(
          (entry, idx) =>
            `<li><span>#${idx + 1} ${entry.name}</span><strong>${entry.rounds} Waves</strong></li>`
        )
        .join('');
      content = `
        ${this.renderHeaderBar('main', 'Board')}
        <h2>Board — Survival Campaign</h2>
        <ul class="board-list">${rows}</ul>
      `;
    }

    this.root.innerHTML = `
      <div class="shell">
        <header class="top-bar">
          <div class="brand">Pænt <span class="ver">v1.1</span></div>
          <div class="top-badges">
            <span class="pill">👤 ${snap.displayName}</span>
            <span class="pill gold">🪙 ${snap.coins}</span>
            <button id="btn-mute-top" class="icon-btn">${this.engine.sfx.muted ? 'ðŸ”‡' : '🔊'}</button>
          </div>
        </header>

        <main class="panel">
          ${noticeBox}
          ${content}
        </main>
      </div>
    `;

    this.bindMenuEvents();
  }

  private renderInGame(snap: EngineSnapshot): void {
    const pct = Math.max(
      0,
      Math.min(100, (snap.phaseSecondsLeft / snap.phaseDuration) * 100)
    );
    const heartsStr =
      '❤️'.repeat(snap.hearts) +
      '🖤'.repeat(Math.max(0, snap.maxHearts - snap.hearts));
    const enemyHeartsBadge =
      snap.screen === 'classic' && snap.enemyMaxHearts > 0
        ? `<span class="pill">🎯 Enemy: ${snap.enemyHearts}/${snap.enemyMaxHearts} ❤️</span>`
        : '';
    const waveBadge =
      snap.screen === 'classic' && snap.classicSubmode === 'survival'
        ? `<span class="pill">🌊 Wave ${snap.survivalWave}</span>`
        : '';

    const leftControls =
      snap.screen === 'classic'
        ? `
          <div class="hud-panel bottom-left">
            <div class="panel-label">Tap 3D Tires or Toggle:</div>
            <div class="row">
              <button id="btn-mode-hide" class="ctrl-btn ${snap.classicSelectMode === 'hide' ? 'active-green' : ''}">
                🛡️ Hide (#${snap.selectedHideSlot + 1})
              </button>
              <button id="btn-mode-shoot" class="ctrl-btn ${snap.classicSelectMode === 'shoot' ? 'active-red' : ''}">
                🎯 Aim (#${snap.selectedTargetSlot + 1})
              </button>
            </div>
          </div>
        `
        : snap.rrRole === 'shooter'
        ? `
          <div class="hud-panel bottom-left">
            <div class="telemetry-box">${snap.rrTelemetryHint}</div>
            <div class="panel-label">Tap perimeter tire stack (Target: #${snap.rrShooterTarget + 1})</div>
          </div>
        `
        : `
          <div class="hud-panel bottom-left">
            <div class="panel-label">Slot #${snap.rrSlotId + 1} (${snap.rrRole.toUpperCase()}):</div>
            <div class="row">
              <button id="btn-rr-left" class="ctrl-btn ${snap.rrPendingMove === 'left' ? 'active-green' : ''}">⬅ Left</button>
              <button id="btn-rr-stay" class="ctrl-btn ${snap.rrPendingMove === 'stay' ? 'active-green' : ''}">â¹ Stay</button>
              <button id="btn-rr-right" class="ctrl-btn ${snap.rrPendingMove === 'right' ? 'active-green' : ''}">Right ➡</button>
            </div>
          </div>
        `;

    const healerButtons =
      snap.screen === 'roulette' && snap.rrRole === 'healer'
        ? `
          <div class="row">
            <button id="btn-cycle-ally" class="ctrl-btn">Target Ally</button>
            <button id="btn-use-shield" class="ctrl-btn" ${snap.rrShieldsLeft <= 0 ? 'disabled' : ''}>🛡️ Shield (${snap.rrShieldsLeft})</button>
            <button id="btn-use-heal" class="ctrl-btn" ${snap.rrHealsLeft <= 0 ? 'disabled' : ''}>ðŸ’š Heal (${snap.rrHealsLeft})</button>
          </div>
        `
        : '';

    const endDialog = this.endOverlay
      ? `
        <div class="modal-backdrop">
          <div class="modal-card">
            <h2>${this.endOverlay.title}</h2>
            <p>${this.endOverlay.detail}</p>
            <p class="gold">Coins Earned: 🪙 +${this.endOverlay.coinsEarned}</p>
            <div class="row" style="margin-top:12px;">
              ${
                this.endOverlay.canSecondChance
                  ? `<button id="btn-second-chance" class="btn-secondary">Second Chance Revive</button>`
                  : ''
              }
              ${snap.isOnlineMatch ? '<button id="btn-return-lobby" class="btn-primary">Return to Lobby</button>' : ''}
              <button id="btn-back-menu" class="${snap.isOnlineMatch ? 'btn-secondary' : 'btn-primary'}">Main Menu</button>
            </div>
          </div>
        </div>
      `
      : '';

    this.root.innerHTML = `
      <div class="hud-shell">
        <div class="hud-top">
          <div class="hud-top-row">
            <button id="btn-exit-match" class="icon-btn">← Exit</button>
            ${!snap.isOnlineMatch ? `<button id="btn-pause-match" class="icon-btn">${snap.isPaused ? '▶ Resume' : '⏸ Pause'}</button>` : ''}
            <span class="pill ${snap.suddenDeath ? 'sudden' : ''}">⏱ ${this.formatClock(snap.matchSecondsLeft)}</span>
            <span class="pill">${heartsStr}</span>
            ${enemyHeartsBadge}
            ${waveBadge}
            <span class="pill gold">🪙 ${snap.coins}</span>
            <span class="pill">Room ${snap.roomCode}</span>
          </div>
          <div class="phase-track">
            <div class="phase-fill" style="width:${pct}%"></div>
          </div>
          <div class="banner-strip">
            R${snap.roundNumber} • ${snap.phaseSecondsLeft}s • ${snap.bannerText}
          </div>
        </div>

        ${snap.isPaused && !snap.isOnlineMatch ? `
          <div class="end-overlay">
            <div class="end-card">
              <h2>Game Paused</h2>
              <p>Timers are paused while you take a break.</p>
              <div class="row">
                <button id="btn-resume-overlay" class="btn-primary">Resume</button>
                <button id="btn-pause-exit" class="btn-secondary">Exit Match</button>
              </div>
            </div>
          </div>
        ` : ''}

        ${leftControls}

        <div class="hud-panel bottom-right">
          ${healerButtons}
          <button id="btn-lock-in" class="btn-lock">
            ${snap.screen === 'roulette' && snap.rrRole === 'shooter' ? 'ðŸ”¥ FIRE SHOT' : '🔒 LOCK IN'}
          </button>
        </div>

        ${endDialog}
      </div>
    `;

    this.bindInGameEvents();
  }

  private bindMenuEvents(): void {
    document.getElementById('btn-mute-top')?.addEventListener('click', () => {
      this.engine.sfx.muted = !this.engine.sfx.muted;
      this.render(this.engine.getSnapshot());
    });

    document.getElementById('btn-back')?.addEventListener('click', (e) => {
      const to = (e.currentTarget as HTMLElement).dataset.to as MenuScreen;
      if (to) this.go(to);
    });

    // Main menu
    document.getElementById('nav-play')?.addEventListener('click', () => this.go('play'));
    document.getElementById('nav-customize')?.addEventListener('click', () => this.go('customize'));
    document.getElementById('nav-settings')?.addEventListener('click', () => this.go('settings'));
    document.getElementById('nav-board')?.addEventListener('click', () => this.go('board'));

    // Play -> Solo & Customs
    document.getElementById('nav-play-solo')?.addEventListener('click', () => this.go('play_solo'));
    document.getElementById('nav-play-customs')?.addEventListener('click', () => {
      this.customPreset = this.customTab === 'teams' ? '1v1' : 'ffa8';
      this.go('play_customs');
    });

    document.querySelectorAll('.btn-solo').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = (btn as HTMLElement).dataset.mode as ClassicSubmode;
        this.endOverlay = null;
        this.engine.startClassicMatch(mode);
      });
    });

    // Customs room
    document.getElementById('nav-customs-create')?.addEventListener('click', () => {
      this.customSubView = 'create';
      this.render(this.engine.getSnapshot());
    });

    document.getElementById('nav-customs-join')?.addEventListener('click', () => {
      this.customSubView = 'join';
      this.render(this.engine.getSnapshot());
    });

    document.getElementById('cvis-public')?.addEventListener('click', () => {
      this.customVisibility = 'public';
      this.customPassword = '';
      this.render(this.engine.getSnapshot());
    });

    document.getElementById('cvis-private')?.addEventListener('click', () => {
      this.customVisibility = 'private';
      this.render(this.engine.getSnapshot());
    });

    document.getElementById('btn-toggle-ready')?.addEventListener('click', () => {
      this.engine.toggleLobbyReady();
    });

    document.querySelectorAll('.btn-kick-member').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = (btn as HTMLElement).dataset.kick;
        if (target) this.engine.kickLobbyMember(target);
      });
    });

    document.querySelectorAll('.btn-join-listed').forEach((btn) => {
      btn.addEventListener('click', () => {
        const code = (btn as HTMLElement).dataset.code || '';
        const isPriv = (btn as HTMLElement).dataset.private === '1';
        const passVal = isPriv
          ? ((document.getElementById(`join-pass-${code}`) as HTMLInputElement | null)?.value ?? '')
          : '';
        const res = this.engine.joinCustomRoom(code, passVal);
        this.notice = res.message;
        this.render(this.engine.getSnapshot());
      });
    });

    document.getElementById('room-create')?.addEventListener('click', () => {
      if (this.engine.isGuestSession() && !this.guestOnlineAcknowledged) {
        this.guestOnlineAcknowledged = true;
        this.notice = 'Online play works best with an Account (Sign Up / Log In so data persists). Continuing as ' + this.engine.getGuestOnlineLabel() + ' (guest data may be lost later when logging back on). Click Create Room again to confirm or open Settings -> Account.';
        this.render(this.engine.getSnapshot());
        return;
      }
      const passInput = (document.getElementById('room-pass-input') as HTMLInputElement | null)?.value ?? this.customPassword;
      this.customPassword = passInput;
      const room = this.engine.createCustomRoom(this.customPreset, this.customVisibility, passInput);
      this.engine.sfx.playClick();
      this.notice = 'Created room ' + room.code + ' as ' + this.engine.getGuestOnlineLabel();
      this.render(this.engine.getSnapshot());
    });

    document.getElementById('room-copy')?.addEventListener('click', () => {
      const code = this.engine.getSnapshot().roomCode;
      const url = `${window.location.origin}${window.location.pathname}?room=${code}`;
      navigator.clipboard?.writeText(url);
      this.engine.sfx.playCoin();
      this.notice = `Copied invite link for ${code}`;
      this.render(this.engine.getSnapshot());
    });

    document.getElementById('room-join-btn')?.addEventListener('click', () => {
      if (this.engine.isGuestSession() && !this.guestOnlineAcknowledged) {
        this.guestOnlineAcknowledged = true;
        this.notice = 'Sign Up or Log In to keep your account data across sessions. Continuing as ' + this.engine.getGuestOnlineLabel() + ' (guest data may be lost later when logging back on). Click Join again to confirm or open Settings -> Account.';
        this.render(this.engine.getSnapshot());
        return;
      }
      const codeVal =
        (document.getElementById('room-join-input') as HTMLInputElement)?.value ?? '';
      const res = this.engine.joinCustomRoom(codeVal);
      this.notice = res.message + (res.ok ? ' (' + this.engine.getGuestOnlineLabel() + ')' : '');
      if (res.ok) this.engine.sfx.playClick();
      this.render(this.engine.getSnapshot());
    });

    document.getElementById('ctab-teams')?.addEventListener('click', () => {
      this.customTab = 'teams';
      this.customPreset = '1v1';
      this.engine.setCustomRoomPreset('1v1');
      this.go('play_customs');
    });

    document.getElementById('ctab-ffa')?.addEventListener('click', () => {
      this.customTab = 'ffa';
      this.customPreset = 'ffa8';
      this.engine.setCustomRoomPreset('ffa8');
      this.go('play_customs');
    });

    document.querySelectorAll('.btn-preset').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = (btn as HTMLElement).dataset.preset as CustomPresetType;
        this.customPreset = preset;
        this.engine.setCustomRoomPreset(preset);
        this.engine.sfx.playClick();
        this.render(this.engine.getSnapshot());
      });
    });

    document.getElementById('btn-open-dlc-store')?.addEventListener('click', () => {
      this.go('settings_store');
    });

    document.getElementById('btn-start-custom')?.addEventListener('click', () => {
      this.endOverlay = null;
      if (this.customPreset === 'roulette_dlc' && !this.engine.economy.unlockedRouletteDlc) {
        this.notice = 'Unlock Russian Roulette in Settings -> Store first.';
        this.go('settings_store');
        return;
      }
      const res = this.engine.startCustomRoomMatch(this.customPreset);
      this.notice = res.message;
      this.render(this.engine.getSnapshot());
    });

    // Customize
    document.getElementById('nav-cust-char')?.addEventListener('click', () => this.go('customize_character'));
    document.getElementById('nav-cust-weapon')?.addEventListener('click', () => this.go('customize_weapon'));
    document.getElementById('nav-cust-effects')?.addEventListener('click', () => this.go('customize_effects'));

    // Settings
    document.getElementById('nav-set-account')?.addEventListener('click', () => this.go('settings_account'));
    document.getElementById('nav-set-store')?.addEventListener('click', () => this.go('settings_store'));
    document.getElementById('nav-set-display')?.addEventListener('click', () => this.go('settings_display'));
    document.getElementById('nav-set-terms')?.addEventListener('click', () => this.go('settings_terms'));
    document.getElementById('nav-set-help')?.addEventListener('click', () => this.go('settings_help'));

    // Login / Account
    document.getElementById('auth-tab-login')?.addEventListener('click', () => {
      this.authMode = 'login';
      this.notice = null;
      this.render(this.engine.getSnapshot());
    });

    document.getElementById('auth-tab-register')?.addEventListener('click', () => {
      this.authMode = 'register';
      this.notice = null;
      this.render(this.engine.getSnapshot());
    });

    document.getElementById('auth-back-btn')?.addEventListener('click', () => {
      this.engine.sfx.playClick();
      this.notice = null;
      this.screen = 'main';
      this.render(this.engine.getSnapshot());
    });

    document.getElementById('auth-submit')?.addEventListener('click', () => {
      const user = (document.getElementById('auth-user') as HTMLInputElement)?.value ?? '';
      const pass = (document.getElementById('auth-pass') as HTMLInputElement)?.value ?? '';
      const res = this.engine.loginAccount(user, pass, this.authMode === 'register');
      this.notice = res.message;
      if (res.ok) {
        this.engine.sfx.playCoin();
        this.screen = 'main';
      }
      this.render(this.engine.getSnapshot());
    });

    document.getElementById('auth-logout')?.addEventListener('click', () => {
      this.engine.logoutAccount();
      this.notice = 'Signed out.';
      this.screen = 'login';
      this.render(this.engine.getSnapshot());
    });

    document.getElementById('auth-guest')?.addEventListener('click', () => {
      this.screen = 'main';
      this.notice = 'Playing as Guest.';
      this.render(this.engine.getSnapshot());
    });

    // Display & Sound
    document.getElementById('btn-audio-toggle')?.addEventListener('click', () => {
      this.engine.sfx.muted = !this.engine.sfx.muted;
      if (!this.engine.sfx.muted) this.engine.sfx.playClick();
      this.render(this.engine.getSnapshot());
    });

    document.getElementById('sel-match-length')?.addEventListener('change', (e) => {
      const mins = Number((e.target as HTMLSelectElement).value);
      this.engine.setMatchMinutes(mins);
      this.notice = `Match timer set to ${mins} minutes.`;
      this.render(this.engine.getSnapshot());
    });

    document.getElementById('btn-cam-reset')?.addEventListener('click', () => {
      this.engine.arena.resetCamera();
      this.notice = 'Camera reset.';
      this.render(this.engine.getSnapshot());
    });

    // Store & Customize items
    document.getElementById('btn-buy-roulette-dlc')?.addEventListener('click', () => {
      const res = this.engine.economy.buyRouletteDlc();
      this.notice = res.message;
      if (res.ok) this.engine.sfx.playCoin();
      this.render(this.engine.getSnapshot());
    });

    document.querySelectorAll('.btn-marker').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = (btn as HTMLElement).dataset.mid!;
        const res = this.engine.economy.buyOrEquipMarker(id);
        this.notice = res.message;
        if (res.ok) this.engine.sfx.playCoin();
        this.render(this.engine.getSnapshot());
      });
    });

    document.querySelectorAll('.btn-marker-preview').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mid = (btn as HTMLElement).dataset.mid;
        const m = MARKER_SKINS.find((x) => x.id === mid);
        if (!m) return;
        this.previewPopup = {
          kind: 'marker',
          id: m.id,
          title: m.name,
          subtitle: 'Marker & Hopper Preview',
          colorHex: '#' + m.bodyColor.toString(16).padStart(6, '0'),
          secondaryHex: '#' + m.trailColor.toString(16).padStart(6, '0'),
          styleMode: 'bolt'
        };
        this.render(this.engine.getSnapshot());
      });
    });

    document.querySelectorAll('.btn-trail-preview').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tid = (btn as HTMLElement).dataset.tid;
        const trail = TRAIL_STYLES.find((t) => t.id === tid);
        if (!trail) return;
        this.previewPopup = {
          kind: 'trail',
          id: trail.id,
          title: trail.name,
          subtitle: `Shot Trail (${trail.trailType})`,
          colorHex: '#' + trail.color.toString(16).padStart(6, '0'),
          styleMode: trail.trailType
        };
        this.engine.arena.previewTrailShot(trail, this.engine.economy.equippedMarker.bodyColor);
        this.render(this.engine.getSnapshot());
      });
    });

    document.getElementById('btn-replay-side-preview')?.addEventListener('click', () => {
      if (!this.previewPopup) return;
      if (this.previewPopup.kind === 'trail') {
        const trail = TRAIL_STYLES.find((t) => t.id === this.previewPopup?.id);
        if (trail) this.engine.arena.previewTrailShot(trail, this.engine.economy.equippedMarker.bodyColor);
      } else if (this.previewPopup.kind === 'effect') {
        const fx = KILL_EFFECTS.find((k) => k.id === this.previewPopup?.id);
        if (fx) {
          this.previewPopup = {
            kind: 'effect',
            id: fx.id,
            title: fx.name,
            subtitle: `Kill Effect (${fx.effectType})`,
            colorHex: '#' + fx.primaryColor.toString(16).padStart(6, '0'),
            secondaryHex: '#' + fx.secondaryColor.toString(16).padStart(6, '0'),
            styleMode: fx.effectType
          };
        }
      }
      this.render(this.engine.getSnapshot());
    });

    document.getElementById('btn-close-side-preview')?.addEventListener('click', () => {
      this.previewPopup = null;
      this.render(this.engine.getSnapshot());
    });

    document.querySelectorAll('.btn-trail').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tid = (btn as HTMLElement).dataset.tid;
        if (!tid) return;
        const res = this.engine.economy.buyOrEquipTrail(tid);
        this.notice = res.message;
        if (res.ok) this.engine.sfx.playCoin();
        const trail = TRAIL_STYLES.find((t) => t.id === tid);
        if (trail) {
          this.engine.arena.previewTrailShot(trail, this.engine.economy.equippedMarker.bodyColor);
        }
        this.render(this.engine.getSnapshot());
      });
    });

    document.querySelectorAll('.btn-fx-preview').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = (btn as HTMLElement).dataset.fid!;
        const fx = KILL_EFFECTS.find((k) => k.id === id);
        if (!fx) return;
        this.previewPopup = {
          kind: 'effect',
          id: fx.id,
          title: fx.name,
          subtitle: `Kill Effect (${fx.effectType})`,
          colorHex: '#' + fx.primaryColor.toString(16).padStart(6, '0'),
          secondaryHex: '#' + fx.secondaryColor.toString(16).padStart(6, '0'),
          styleMode: fx.effectType
        };
        this.engine.arena.previewKillEffect(fx);
        this.render(this.engine.getSnapshot());
      });
    });

    document.querySelectorAll('.btn-fx').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = (btn as HTMLElement).dataset.fid!;
        const res = this.engine.economy.buyOrEquipKillEffect(id);
        this.notice = res.message;
        if (res.ok) this.engine.sfx.playCoin();
        this.render(this.engine.getSnapshot());
      });
    });

    document.querySelectorAll('.btn-cosmetic').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = (btn as HTMLElement).dataset.cid!;
        const res = this.engine.economy.buyOrEquipCosmetic(id);
        this.notice = res.message;
        if (res.ok) {
          this.engine.sfx.playCoin();
          this.engine.buildPreviewArena();
        }
        this.render(this.engine.getSnapshot());
      });
    });
  }

  private bindInGameEvents(): void {
    document.getElementById('btn-pause-match')?.addEventListener('click', () => {
      this.engine.togglePause();
    });
    document.getElementById('btn-resume-overlay')?.addEventListener('click', () => {
      this.engine.setPaused(false);
    });
    document.getElementById('btn-pause-exit')?.addEventListener('click', () => {
      this.engine.setPaused(false);
      this.engine.returnToMenu();
    });

    document.getElementById('btn-exit-match')?.addEventListener('click', () => {
      this.endOverlay = null;
      this.screen = 'main';
      this.engine.returnToMenu();
    });

    document.getElementById('btn-lock-in')?.addEventListener('click', () => this.engine.lockInTurn());
    document.getElementById('btn-mode-hide')?.addEventListener('click', () => this.engine.setClassicSelectMode('hide'));
    document.getElementById('btn-mode-shoot')?.addEventListener('click', () => this.engine.setClassicSelectMode('shoot'));

    document.getElementById('btn-rr-left')?.addEventListener('click', () => this.engine.setRouletteMove('left'));
    document.getElementById('btn-rr-stay')?.addEventListener('click', () => this.engine.setRouletteMove('stay'));
    document.getElementById('btn-rr-right')?.addEventListener('click', () => this.engine.setRouletteMove('right'));

    document.getElementById('btn-cycle-ally')?.addEventListener('click', () => this.engine.cycleSelectedAlly());
    document.getElementById('btn-use-shield')?.addEventListener('click', () => this.engine.triggerHealerShield());
    document.getElementById('btn-use-heal')?.addEventListener('click', () => this.engine.triggerHealerHeal());

    document.getElementById('btn-second-chance')?.addEventListener('click', () => {
      this.endOverlay = null;
      this.engine.useSurvivalSecondChance();
    });

    document.getElementById('btn-return-lobby')?.addEventListener('click', () => {
      this.endOverlay = null;
      this.customSubView = 'hub';
      this.screen = 'play_customs';
      this.engine.returnToCustomLobby();
    });

    document.getElementById('btn-back-menu')?.addEventListener('click', () => {
      this.endOverlay = null;
      this.screen = 'main';
      this.engine.returnToMenu();
    });
  }
}


