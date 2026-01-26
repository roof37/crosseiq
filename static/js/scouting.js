/**
 * Scouting Dashboard JavaScript
 * D1 Prospect Finder - Talent Discovery for MCLA Lacrosse
 */

(function() {
  'use strict';

  // ==========================================================================
  // DOM Elements
  // ==========================================================================
  const elements = {
    // Filters
    nameFilter: document.getElementById('filter-name'),
    positionFilter: document.getElementById('filter-position'),
    teamFilter: document.getElementById('filter-team'),
    tierFilter: document.getElementById('filter-tier'),
    viewPreset: document.getElementById('view-preset'),
    clearFiltersBtn: document.getElementById('clearFiltersBtn'),

    // Advanced Filters Modal
    advancedFiltersModal: document.getElementById('advancedFiltersModal'),
    openAdvancedFiltersBtn: document.getElementById('openAdvancedFilters'),
    closeAdvancedFiltersBtn: document.getElementById('closeAdvancedFilters'),
    applyAdvancedFiltersBtn: document.getElementById('applyAdvancedFilters'),
    resetAdvancedFiltersBtn: document.getElementById('resetAdvancedFilters'),
    activeFiltersBadge: document.getElementById('activeFiltersBadge'),
    advancedFiltersStatus: document.getElementById('advancedFiltersStatus'),

    // Player Drawer
    playerDrawer: document.getElementById('playerDrawer'),
    playerDrawerBackdrop: document.getElementById('playerDrawerBackdrop'),
    closePlayerDrawerBtn: document.getElementById('closePlayerDrawer'),
    drawerPlayerName: document.getElementById('drawerPlayerName'),
    drawerPlayerMeta: document.getElementById('drawerPlayerMeta'),
    drawerProspectRating: document.getElementById('drawerProspectRating'),
    drawerProductionStats: document.getElementById('drawerProductionStats'),
    drawerPerGameStats: document.getElementById('drawerPerGameStats'),
    drawerNotes: document.getElementById('drawerNotes'),

    // Results Display
    shownCount: document.getElementById('shownCount'),
    totalCount: document.getElementById('totalCount'),
    totalPlayers: document.getElementById('totalPlayers'),
    totalTeams: document.getElementById('totalTeams'),
    eliteCount: document.getElementById('eliteCount'),
    filteredResults: document.getElementById('filteredResults'),
    activeFilterChips: document.getElementById('activeFilterChips'),

    // Table
    playersTable: document.getElementById('playersTable'),
    tableHint: document.getElementById('tableHint'),

    // Presets
    presetsBar: document.getElementById('presetsBar'),

    // Leaderboards
    topProspectsList: document.getElementById('topProspectsList'),
    topScorersList: document.getElementById('topScorersList'),
    topPlaymakersList: document.getElementById('topPlaymakersList'),
    twoWayList: document.getElementById('twoWayList'),
    faceoffList: document.getElementById('faceoffList'),
    gbLeadersList: document.getElementById('gbLeadersList'),

    // Actions
    exportBtn: document.getElementById('exportBtn'),
    sortBtn: document.getElementById('sortBtn'),
    columnsBtn: document.getElementById('columnsBtn'),
    compareBtn: document.getElementById('compareBtn'),
    shortlistBtn: document.getElementById('shortlistBtn')
  };

  // ==========================================================================
  // State
  // ==========================================================================
  let state = {
    allRows: [],
    visibleRows: [],
    filters: {
      name: '',
      position: '',
      team: '',
      tier: ''
    },
    advancedFilters: {},
    currentPlayer: null,
    columnGroups: {
      talent: ['name', 'team', 'pos', 'gp', 'd1_score', 'd1_tier', 'p', 'ppg', 'gpg', 'apg', 'gb', 'gbpg'],
      core: ['name', 'team', 'pos', 'gp', 'g', 'a', 'p', 'gb'],
      offense: ['name', 'team', 'pos', 'gp', 'g', 'a', 'p', 'ppg', 'gpg', 'apg'],
      defense: ['name', 'team', 'pos', 'gp', 'gb', 'gbpg'],
      faceoff: ['name', 'team', 'pos', 'gp', 'fow', 'fol', 'fo_pct'],
      all: null
    }
  };

  // ==========================================================================
  // Column Index Mapping
  // ==========================================================================
  let columnIndexMap = {};

  function buildColumnIndexMap() {
    if (!elements.playersTable) return;
    const headers = elements.playersTable.querySelectorAll('thead th');
    headers.forEach((th, index) => {
      const colName = (th.dataset.column || th.textContent.trim()).toLowerCase();
      columnIndexMap[colName] = index;
    });
  }

  // ==========================================================================
  // Initialization
  // ==========================================================================
  function init() {
    if (!elements.playersTable) {
      // Still load leaderboards even if no table
      loadLeaderboards();
      return;
    }

    buildColumnIndexMap();
    cacheTableRows();
    populateFilterDropdowns();
    bindEvents();
    updateStats();
    applyFilters();
    applyVisualIndicators();
    loadLeaderboards();
    handleViewChange(); // Apply default view
  }

  function cacheTableRows() {
    const tbody = elements.playersTable.querySelector('tbody');
    if (!tbody) return;
    state.allRows = Array.from(tbody.querySelectorAll('tr'));
    state.visibleRows = [...state.allRows];
  }

  function populateFilterDropdowns() {
    const positions = new Set();
    const teams = new Set();

    state.allRows.forEach(row => {
      const cells = row.querySelectorAll('td');
      const posIndex = columnIndexMap['pos'];
      const teamIndex = columnIndexMap['team'];

      if (posIndex !== undefined && cells[posIndex]) {
        const pos = cells[posIndex].textContent.trim();
        if (pos && pos !== '-') positions.add(pos);
      }
      if (teamIndex !== undefined && cells[teamIndex]) {
        const team = cells[teamIndex].textContent.trim();
        if (team && team !== '-') teams.add(team);
      }
    });

    populateSelect(elements.positionFilter, Array.from(positions).sort(), 'All Positions');
    populateSelect(elements.teamFilter, Array.from(teams).sort(), 'All Teams');
  }

  function populateSelect(selectEl, options, defaultText) {
    if (!selectEl) return;
    selectEl.innerHTML = `<option value="">${defaultText}</option>`;
    options.forEach(opt => {
      const option = document.createElement('option');
      option.value = opt;
      option.textContent = opt;
      selectEl.appendChild(option);
    });
  }

  // ==========================================================================
  // Event Binding
  // ==========================================================================
  function bindEvents() {
    // Basic Filters
    if (elements.nameFilter) {
      elements.nameFilter.addEventListener('input', debounce(handleNameFilter, 200));
    }
    if (elements.positionFilter) {
      elements.positionFilter.addEventListener('change', handleDropdownFilter);
    }
    if (elements.teamFilter) {
      elements.teamFilter.addEventListener('change', handleDropdownFilter);
    }
    if (elements.tierFilter) {
      elements.tierFilter.addEventListener('change', handleDropdownFilter);
    }
    if (elements.viewPreset) {
      elements.viewPreset.addEventListener('change', handleViewChange);
    }
    if (elements.clearFiltersBtn) {
      elements.clearFiltersBtn.addEventListener('click', clearAllFilters);
    }

    // Advanced Filters Modal
    if (elements.openAdvancedFiltersBtn) {
      elements.openAdvancedFiltersBtn.addEventListener('click', openAdvancedFiltersModal);
    }
    if (elements.closeAdvancedFiltersBtn) {
      elements.closeAdvancedFiltersBtn.addEventListener('click', closeAdvancedFiltersModal);
    }
    if (elements.advancedFiltersModal) {
      elements.advancedFiltersModal.querySelector('.modal-backdrop')?.addEventListener('click', closeAdvancedFiltersModal);
    }
    if (elements.applyAdvancedFiltersBtn) {
      elements.applyAdvancedFiltersBtn.addEventListener('click', applyAdvancedFilters);
    }
    if (elements.resetAdvancedFiltersBtn) {
      elements.resetAdvancedFiltersBtn.addEventListener('click', resetAdvancedFilters);
    }

    // Player Drawer
    if (elements.closePlayerDrawerBtn) {
      elements.closePlayerDrawerBtn.addEventListener('click', closePlayerDrawer);
    }
    if (elements.playerDrawerBackdrop) {
      elements.playerDrawerBackdrop.addEventListener('click', closePlayerDrawer);
    }

    // Table Row Clicks
    state.allRows.forEach(row => {
      row.style.cursor = 'pointer';
      row.addEventListener('click', () => openPlayerDrawer(row));
    });

    // Preset Buttons
    if (elements.presetsBar) {
      elements.presetsBar.querySelectorAll('.preset-btn').forEach(btn => {
        btn.addEventListener('click', () => applyPreset(btn.dataset.preset));
      });
    }

    // Export
    if (elements.exportBtn) {
      elements.exportBtn.addEventListener('click', exportToCSV);
    }

    // Keyboard events
    document.addEventListener('keydown', handleKeyDown);
  }

  // ==========================================================================
  // Filter Handlers
  // ==========================================================================
  function handleNameFilter(e) {
    state.filters.name = e.target.value.toLowerCase().trim();
    applyFilters();
  }

  function handleDropdownFilter() {
    state.filters.position = elements.positionFilter?.value || '';
    state.filters.team = elements.teamFilter?.value || '';
    state.filters.tier = elements.tierFilter?.value || '';
    applyFilters();
  }

  function applyFilters() {
    const nameIndex = columnIndexMap['name'] ?? 0;
    const posIndex = columnIndexMap['pos'];
    const teamIndex = columnIndexMap['team'];
    const tierIndex = columnIndexMap['d1_tier'];

    state.visibleRows = state.allRows.filter(row => {
      const cells = row.querySelectorAll('td');

      // Name filter
      if (state.filters.name) {
        const name = cells[nameIndex]?.textContent.toLowerCase() || '';
        if (!name.includes(state.filters.name)) return false;
      }

      // Position filter
      if (state.filters.position && posIndex !== undefined) {
        const pos = cells[posIndex]?.textContent.trim() || '';
        if (pos !== state.filters.position) return false;
      }

      // Team filter
      if (state.filters.team && teamIndex !== undefined) {
        const team = cells[teamIndex]?.textContent.trim() || '';
        if (team !== state.filters.team) return false;
      }

      // Tier filter
      if (state.filters.tier && tierIndex !== undefined) {
        const tier = row.dataset.tier || '';
        if (tier !== state.filters.tier) return false;
      }

      // Advanced filters
      for (const [stat, range] of Object.entries(state.advancedFilters)) {
        const colIndex = columnIndexMap[stat.toLowerCase()];
        if (colIndex === undefined) continue;

        const cellText = cells[colIndex]?.textContent.trim();
        if (cellText === '-' || cellText === '') continue;

        const cellValue = parseFloat(cellText) || 0;
        if (range.min !== null && cellValue < range.min) return false;
        if (range.max !== null && cellValue > range.max) return false;
      }

      return true;
    });

    // Update visibility
    state.allRows.forEach(row => {
      row.style.display = state.visibleRows.includes(row) ? '' : 'none';
    });

    updateStats();
    updateFilterChips();
  }

  function clearAllFilters() {
    state.filters = { name: '', position: '', team: '', tier: '' };
    if (elements.nameFilter) elements.nameFilter.value = '';
    if (elements.positionFilter) elements.positionFilter.value = '';
    if (elements.teamFilter) elements.teamFilter.value = '';
    if (elements.tierFilter) elements.tierFilter.value = '';

    state.advancedFilters = {};
    resetAdvancedFiltersInputs();
    updateAdvancedFiltersBadge();

    if (elements.presetsBar) {
      elements.presetsBar.querySelectorAll('.preset-btn').forEach(btn => {
        btn.classList.remove('active');
      });
    }

    applyFilters();
  }

  // ==========================================================================
  // Advanced Filters
  // ==========================================================================
  function openAdvancedFiltersModal() {
    if (elements.advancedFiltersModal) {
      elements.advancedFiltersModal.classList.add('open');
      document.body.style.overflow = 'hidden';
    }
  }

  function closeAdvancedFiltersModal() {
    if (elements.advancedFiltersModal) {
      elements.advancedFiltersModal.classList.remove('open');
      document.body.style.overflow = '';
    }
  }

  function applyAdvancedFilters() {
    state.advancedFilters = {};

    const statMappings = {
      'd1_score': 'adv-d1score',
      'g': 'adv-g',
      'a': 'adv-a',
      'p': 'adv-p',
      'ppg': 'adv-ppg',
      'gpg': 'adv-gpg',
      'apg': 'adv-apg',
      'gb': 'adv-gb',
      'gbpg': 'adv-gbpg',
      'fow': 'adv-fow',
      'fo_pct': 'adv-fopct'
    };

    for (const [stat, prefix] of Object.entries(statMappings)) {
      const minInput = document.getElementById(`${prefix}-min`);
      const maxInput = document.getElementById(`${prefix}-max`);

      const minVal = minInput?.value ? parseFloat(minInput.value) : null;
      const maxVal = maxInput?.value ? parseFloat(maxInput.value) : null;

      if (minVal !== null || maxVal !== null) {
        state.advancedFilters[stat] = { min: minVal, max: maxVal };
      }
    }

    updateAdvancedFiltersBadge();
    closeAdvancedFiltersModal();
    applyFilters();
  }

  function resetAdvancedFilters() {
    state.advancedFilters = {};
    resetAdvancedFiltersInputs();
    updateAdvancedFiltersBadge();
    if (elements.advancedFiltersStatus) {
      elements.advancedFiltersStatus.textContent = 'Set ranges then click Apply.';
    }
  }

  function resetAdvancedFiltersInputs() {
    const inputs = elements.advancedFiltersModal?.querySelectorAll('input[type="number"]');
    inputs?.forEach(input => input.value = '');
  }

  function updateAdvancedFiltersBadge() {
    const count = Object.keys(state.advancedFilters).length;
    if (elements.activeFiltersBadge) {
      elements.activeFiltersBadge.textContent = count;
      elements.activeFiltersBadge.classList.toggle('d-none', count === 0);
    }
  }

  // ==========================================================================
  // Filter Chips
  // ==========================================================================
  function updateFilterChips() {
    if (!elements.activeFilterChips) return;

    elements.activeFilterChips.innerHTML = '';

    if (state.filters.name) {
      addFilterChip('Name', state.filters.name, () => {
        state.filters.name = '';
        if (elements.nameFilter) elements.nameFilter.value = '';
        applyFilters();
      });
    }
    if (state.filters.position) {
      addFilterChip('Position', state.filters.position, () => {
        state.filters.position = '';
        if (elements.positionFilter) elements.positionFilter.value = '';
        applyFilters();
      });
    }
    if (state.filters.team) {
      addFilterChip('Team', state.filters.team, () => {
        state.filters.team = '';
        if (elements.teamFilter) elements.teamFilter.value = '';
        applyFilters();
      });
    }
    if (state.filters.tier) {
      addFilterChip('Tier', state.filters.tier, () => {
        state.filters.tier = '';
        if (elements.tierFilter) elements.tierFilter.value = '';
        applyFilters();
      });
    }

    for (const [stat, range] of Object.entries(state.advancedFilters)) {
      let label = stat.toUpperCase();
      let value = '';
      if (range.min !== null && range.max !== null) {
        value = `${range.min}-${range.max}`;
      } else if (range.min !== null) {
        value = `>= ${range.min}`;
      } else if (range.max !== null) {
        value = `<= ${range.max}`;
      }

      addFilterChip(label, value, () => {
        delete state.advancedFilters[stat];
        updateAdvancedFiltersBadge();
        applyFilters();
      });
    }
  }

  function addFilterChip(label, value, onRemove) {
    const chip = document.createElement('span');
    chip.className = 'chip';
    chip.innerHTML = `${label}: ${value} <button type="button" aria-label="Remove filter">&times;</button>`;
    chip.querySelector('button').addEventListener('click', onRemove);
    elements.activeFilterChips.appendChild(chip);
  }

  // ==========================================================================
  // Stats Display
  // ==========================================================================
  function updateStats() {
    const total = state.allRows.length;
    const shown = state.visibleRows.length;

    if (elements.shownCount) elements.shownCount.textContent = shown;
    if (elements.totalCount) elements.totalCount.textContent = total;
    if (elements.filteredResults) elements.filteredResults.textContent = shown;
  }

  // ==========================================================================
  // View / Column Visibility
  // ==========================================================================
  function handleViewChange() {
    const view = elements.viewPreset?.value || 'talent';
    const columns = state.columnGroups[view];

    if (!elements.playersTable) return;

    const headers = elements.playersTable.querySelectorAll('thead th');
    const allRows = elements.playersTable.querySelectorAll('tbody tr');

    headers.forEach((th, index) => {
      const colName = (th.dataset.column || th.textContent.trim()).toLowerCase();
      const shouldShow = columns === null || columns.includes(colName);
      th.style.display = shouldShow ? '' : 'none';

      allRows.forEach(row => {
        const td = row.querySelectorAll('td')[index];
        if (td) td.style.display = shouldShow ? '' : 'none';
      });
    });

    if (elements.tableHint) {
      const viewNames = {
        talent: 'Talent Discovery (D1 Score, production, per-game)',
        core: 'Core Stats',
        offense: 'Offensive Stats',
        defense: 'Defensive Stats',
        faceoff: 'Faceoff Stats',
        all: 'All Columns'
      };
      elements.tableHint.textContent = `Showing ${viewNames[view]}. Click any row for details.`;
    }
  }

  // ==========================================================================
  // Presets
  // ==========================================================================
  function applyPreset(presetName) {
    clearAllFilters();

    const presets = {
      elite_prospects: {
        advancedFilters: { 'd1_score': { min: 85, max: null } }
      },
      high_prospects: {
        advancedFilters: { 'd1_score': { min: 70, max: 84.9 } }
      },
      primary_scorers: {
        advancedFilters: { 'ppg': { min: 3, max: null } }
      },
      playmakers: {
        advancedFilters: { 'apg': { min: 1.5, max: null } }
      },
      two_way_mids: {
        position: 'M',
        advancedFilters: { 'ppg': { min: 1, max: null }, 'gbpg': { min: 2, max: null } }
      },
      fo_specialists: {
        position: 'FOS',
        advancedFilters: { 'fo_pct': { min: 50, max: null } }
      },
      hidden_gems: {
        advancedFilters: { 'd1_score': { min: 60, max: null } }
      }
    };

    const preset = presets[presetName];
    if (preset) {
      if (preset.position && elements.positionFilter) {
        elements.positionFilter.value = preset.position;
        state.filters.position = preset.position;
      }
      if (preset.advancedFilters) {
        state.advancedFilters = preset.advancedFilters;
      }
      updateAdvancedFiltersBadge();
      applyFilters();

      if (elements.presetsBar) {
        elements.presetsBar.querySelectorAll('.preset-btn').forEach(btn => {
          btn.classList.toggle('active', btn.dataset.preset === presetName);
        });
      }
    }
  }

  // ==========================================================================
  // Visual Indicators
  // ==========================================================================
  function applyVisualIndicators() {
    const d1ScoreIndex = columnIndexMap['d1_score'];
    const pctlColumns = ['ppg_pctl', 'gpg_pctl', 'apg_pctl', 'gbpg_pctl'];

    state.allRows.forEach(row => {
      const cells = row.querySelectorAll('td');

      // D1 Score bar
      if (d1ScoreIndex !== undefined && cells[d1ScoreIndex]) {
        const cell = cells[d1ScoreIndex];
        const scoreText = cell.textContent.trim();
        const score = parseFloat(scoreText) || 0;

        if (scoreText && scoreText !== '-' && score > 0) {
          const tierClass = getScoreTierClass(score);
          const bar = document.createElement('div');
          bar.className = 'd1-score-bar';
          bar.innerHTML = `<div class="d1-score-bar-fill ${tierClass}" style="width: ${score}%"></div>`;
          cell.appendChild(bar);
        }
      }

      // Percentile coloring
      pctlColumns.forEach(col => {
        const index = columnIndexMap[col];
        if (index !== undefined && cells[index]) {
          const pctlText = cells[index].textContent.trim();
          const pctl = parseFloat(pctlText) || 0;
          if (pctlText && pctlText !== '-') {
            cells[index].classList.add(getPercentileClass(pctl));
          }
        }
      });
    });
  }

  function getScoreTierClass(score) {
    if (score >= 85) return 'elite';
    if (score >= 70) return 'high-prospect';
    if (score >= 55) return 'prospect';
    if (score >= 40) return 'developmental';
    return 'depth';
  }

  function getPercentileClass(pctl) {
    if (pctl >= 90) return 'pctl-elite';
    if (pctl >= 75) return 'pctl-high';
    if (pctl >= 60) return 'pctl-above-avg';
    if (pctl >= 40) return 'pctl-average';
    if (pctl >= 25) return 'pctl-below-avg';
    return 'pctl-low';
  }

  // ==========================================================================
  // Leaderboards
  // ==========================================================================
  async function loadLeaderboards() {
    const leaderboardConfigs = [
      { element: elements.topProspectsList, category: 'top_prospects', statKey: 'D1_Score', label: 'Score' },
      { element: elements.topScorersList, category: 'top_scorers', statKey: 'PPG', label: 'PPG' },
      { element: elements.topPlaymakersList, category: 'playmakers', statKey: 'APG', label: 'APG' },
      { element: elements.twoWayList, category: 'two_way', statKey: 'D1_Score', label: 'Score' },
      { element: elements.faceoffList, category: 'faceoff', statKey: 'FO_Pct', label: 'FO%' },
      { element: elements.gbLeadersList, category: 'ground_ball_leaders', statKey: 'GBPG', label: 'GBPG' }
    ];

    for (const config of leaderboardConfigs) {
      if (config.element) {
        try {
          const response = await fetch(`/api/leaderboard/${config.category}?limit=5`);
          const data = await response.json();
          if (data.leaderboard) {
            renderLeaderboard(config.element, data.leaderboard, config.statKey, config.label);
          }
        } catch (error) {
          console.error(`Error loading ${config.category} leaderboard:`, error);
          config.element.innerHTML = '<div class="leaderboard-loading">Failed to load</div>';
        }
      }
    }
  }

  function renderLeaderboard(container, players, statKey, statLabel) {
    if (!players || players.length === 0) {
      container.innerHTML = '<div class="leaderboard-loading">No data available</div>';
      return;
    }

    container.innerHTML = players.map((player, index) => {
      const rankClass = index === 0 ? 'gold' : index === 1 ? 'silver' : index === 2 ? 'bronze' : 'default';
      const tierClass = player.D1_Tier ? player.D1_Tier.toLowerCase().replace(' ', '-') : 'depth';
      const statValue = player[statKey] !== null && player[statKey] !== undefined
        ? (typeof player[statKey] === 'number' ? player[statKey].toFixed(1) : player[statKey])
        : '-';

      return `
        <div class="leaderboard-item">
          <span class="leaderboard-rank ${rankClass}">${index + 1}</span>
          <div class="leaderboard-player-info">
            <div class="leaderboard-player-name">${player.Name || 'Unknown'}</div>
            <div class="leaderboard-player-meta">${player.Team || ''} | ${player.Pos || ''}</div>
          </div>
          <div class="leaderboard-stat">${statValue}</div>
          <span class="tier-badge tier-${tierClass} leaderboard-tier">${player.D1_Tier || '-'}</span>
        </div>
      `;
    }).join('');
  }

  // ==========================================================================
  // Player Drawer
  // ==========================================================================
  function openPlayerDrawer(row) {
    if (!elements.playerDrawer) return;

    const cells = row.querySelectorAll('td');

    // Get values from cells
    const getValue = (colName) => {
      const index = columnIndexMap[colName];
      if (index !== undefined && cells[index]) {
        return cells[index].textContent.trim();
      }
      return '-';
    };

    const name = getValue('name');
    const team = getValue('team');
    const pos = getValue('pos');
    const d1Score = getValue('d1_score');
    const d1Tier = row.dataset.tier || getValue('d1_tier');

    if (elements.drawerPlayerName) {
      elements.drawerPlayerName.textContent = name;
    }
    if (elements.drawerPlayerMeta) {
      elements.drawerPlayerMeta.textContent = [team, pos].filter(Boolean).join(' | ');
    }

    // D1 Prospect Rating
    if (elements.drawerProspectRating) {
      const tierClass = d1Tier ? d1Tier.toLowerCase().replace(' ', '-') : 'depth';
      elements.drawerProspectRating.innerHTML = `
        <div class="kpi">
          <span class="label">D1 Score</span>
          <span class="value">${d1Score}</span>
        </div>
        <div class="kpi">
          <span class="label">Tier</span>
          <span class="tier-badge tier-${tierClass}">${d1Tier || '-'}</span>
        </div>
      `;
    }

    // Production Stats
    if (elements.drawerProductionStats) {
      elements.drawerProductionStats.innerHTML = `
        <div class="kpi"><span class="label">GP</span><span class="value">${getValue('gp')}</span></div>
        <div class="kpi"><span class="label">Goals</span><span class="value">${getValue('g')}</span></div>
        <div class="kpi"><span class="label">Assists</span><span class="value">${getValue('a')}</span></div>
        <div class="kpi"><span class="label">Points</span><span class="value">${getValue('p')}</span></div>
        <div class="kpi"><span class="label">GB</span><span class="value">${getValue('gb')}</span></div>
        <div class="kpi"><span class="label">FOW</span><span class="value">${getValue('fow')}</span></div>
      `;
    }

    // Per-Game Stats
    if (elements.drawerPerGameStats) {
      elements.drawerPerGameStats.innerHTML = `
        <div class="kpi"><span class="label">PPG</span><span class="value">${getValue('ppg')}</span></div>
        <div class="kpi"><span class="label">GPG</span><span class="value">${getValue('gpg')}</span></div>
        <div class="kpi"><span class="label">APG</span><span class="value">${getValue('apg')}</span></div>
        <div class="kpi"><span class="label">GBPG</span><span class="value">${getValue('gbpg')}</span></div>
      `;
    }

    if (elements.drawerNotes) {
      elements.drawerNotes.value = '';
    }

    state.currentPlayer = row;
    elements.playerDrawer.classList.add('open');
    document.body.style.overflow = 'hidden';
  }

  function closePlayerDrawer() {
    if (elements.playerDrawer) {
      elements.playerDrawer.classList.remove('open');
      document.body.style.overflow = '';
      state.currentPlayer = null;
    }
  }

  // ==========================================================================
  // Export
  // ==========================================================================
  function exportToCSV() {
    if (!elements.playersTable) return;

    const headers = Array.from(elements.playersTable.querySelectorAll('thead th'))
      .filter(th => th.style.display !== 'none')
      .map(th => th.dataset.column || th.textContent.trim());

    const rows = state.visibleRows.map(row => {
      return Array.from(row.querySelectorAll('td'))
        .filter(td => td.style.display !== 'none')
        .map(td => {
          let text = td.textContent.trim();
          if (text.includes(',') || text.includes('"')) {
            text = '"' + text.replace(/"/g, '""') + '"';
          }
          return text;
        })
        .join(',');
    });

    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);

    const link = document.createElement('a');
    link.href = url;
    link.download = `d1_prospects_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();

    URL.revokeObjectURL(url);
  }

  // ==========================================================================
  // Keyboard Handling
  // ==========================================================================
  function handleKeyDown(e) {
    if (e.key === 'Escape') {
      if (elements.advancedFiltersModal?.classList.contains('open')) {
        closeAdvancedFiltersModal();
      } else if (elements.playerDrawer?.classList.contains('open')) {
        closePlayerDrawer();
      }
    }
  }

  // ==========================================================================
  // Utilities
  // ==========================================================================
  function debounce(fn, delay) {
    let timeoutId;
    return function(...args) {
      clearTimeout(timeoutId);
      timeoutId = setTimeout(() => fn.apply(this, args), delay);
    };
  }

  // ==========================================================================
  // Initialize on DOM Ready
  // ==========================================================================
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
