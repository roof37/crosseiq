/**
 * Scouting Dashboard JavaScript
 * D1 Prospect Finder - Talent Discovery for MCLA Lacrosse
 *
 * Performance-optimized with client-side pagination and JSON-based filtering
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
    playersTableBody: document.getElementById('playersTableBody'),
    tableHint: document.getElementById('tableHint'),

    // Pagination
    paginationControls: document.getElementById('paginationControls'),
    prevPageBtn: document.getElementById('prevPage'),
    nextPageBtn: document.getElementById('nextPage'),
    pageInfo: document.getElementById('pageInfo'),
    paginationTotal: document.getElementById('paginationTotal'),
    pageSizeSelect: document.getElementById('pageSizeSelect'),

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
  // State - Now JSON-based for performance
  // ==========================================================================
  let state = {
    // Data
    allPlayers: [],        // Full JSON array from server
    filteredPlayers: [],   // After filters applied

    // Pagination
    pagination: {
      page: 1,
      pageSize: 50,
      totalPages: 1
    },

    // Filters
    filters: {
      name: '',
      position: '',
      team: '',
      tier: ''
    },
    advancedFilters: {},

    // Sorting
    sortColumn: 'D1_Score',
    sortDirection: 'desc',

    // UI State
    currentPlayer: null,
    visibleColumns: null,  // null = all columns

    columnGroups: {
      talent: ['Name', 'Team', 'Pos', 'GP', 'D1_Score', 'D1_Tier', 'P', 'PPG', 'GPG', 'APG', 'GB', 'GBPG'],
      core: ['Name', 'Team', 'Pos', 'GP', 'G', 'A', 'P', 'GB'],
      offense: ['Name', 'Team', 'Pos', 'GP', 'G', 'A', 'P', 'PPG', 'GPG', 'APG'],
      defense: ['Name', 'Team', 'Pos', 'GP', 'GB', 'GBPG'],
      faceoff: ['Name', 'Team', 'Pos', 'GP', 'FOW', 'FOL', 'FO_Pct'],
      all: null
    }
  };

  // Column definitions for rendering
  const columns = window.PLAYER_COLUMNS || [];

  // ==========================================================================
  // Position Configuration for Analytics
  // ==========================================================================
  const POSITION_CONFIGS = {
    'A': {
      name: 'Attackman',
      description: 'Offensive specialist focused on scoring and playmaking',
      weights: {
        ppg: 0.50, gpg: 0.30, apg: 0.20, gb: 0, fo: 0,
        hustle_multiplier: 0.8
      },
      primaryStats: ['PPG', 'GPG', 'APG'],
      emphasis: 'Scoring production is paramount. Goals and assists are weighted heavily, while ground balls contribute less to the overall score.',
      insights: {
        highScorer: 'Elite finishing ability with strong goal-scoring instincts.',
        playmaker: 'Excellent vision and passing ability, creates opportunities for teammates.',
        balanced: 'Well-rounded offensive threat who can both score and distribute.'
      }
    },
    'M': {
      name: 'Midfielder',
      description: 'Two-way player balancing offense and transition',
      weights: {
        ppg: 0.40, gpg: 0.25, apg: 0.20, gb: 0.15, fo: 0,
        hustle_multiplier: 1.2
      },
      primaryStats: ['PPG', 'GPG', 'GBPG'],
      emphasis: 'Balanced evaluation with two-way bonus. Production matters, but ground balls and transition play are valued more than for attackmen.',
      insights: {
        twoWay: 'True two-way threat who impacts both ends of the field.',
        offensive: 'Offensive-minded midfielder with scoring upside.',
        hustle: 'High-motor player who wins the ground ball battle.'
      }
    },
    'D': {
      name: 'Defenseman',
      description: 'Defensive anchor focused on ground balls and clearing',
      weights: {
        ppg: 0.15, gpg: 0.05, apg: 0.10, gb: 0.70, fo: 0,
        hustle_multiplier: 2.0
      },
      primaryStats: ['GBPG', 'GB'],
      emphasis: 'Ground balls ARE production for defensemen. Traditional scoring stats matter far less than ball possession and clearing ability.',
      insights: {
        groundBall: 'Dominant ground ball player who wins possessions.',
        physical: 'Physical presence who impacts the game through toughness.',
        clearing: 'Strong clearing ability with occasional offensive contribution.'
      }
    },
    'DM': {
      name: 'Defensive Midfielder',
      description: 'Hybrid player bridging defense and midfield',
      weights: {
        ppg: 0.25, gpg: 0.15, apg: 0.15, gb: 0.45, fo: 0,
        hustle_multiplier: 1.5
      },
      primaryStats: ['GBPG', 'PPG'],
      emphasis: 'Two-way value emphasized. Ground balls carry significant weight, with moderate credit for offensive contributions.',
      insights: {
        hybrid: 'Versatile defender who can push into the midfield.',
        lockdown: 'Shutdown defender with transition upside.',
        athletic: 'Athletic specimen who covers ground effectively.'
      }
    },
    'LSM': {
      name: 'Long Stick Midfielder',
      description: 'Defensive specialist with transition speed',
      weights: {
        ppg: 0.20, gpg: 0.10, apg: 0.15, gb: 0.55, fo: 0,
        hustle_multiplier: 1.6
      },
      primaryStats: ['GBPG', 'GB'],
      emphasis: 'Ground balls and transition are key. LSMs are valued for disruption and sparking fast breaks.',
      insights: {
        transition: 'Transition catalyst who pushes the pace after turnovers.',
        disruptor: 'Creates havoc in passing lanes with active stick.',
        athlete: 'Elite athlete who covers sideline to sideline.'
      }
    },
    'FOS': {
      name: 'Faceoff Specialist',
      description: 'Possession specialist controlling the X',
      weights: {
        ppg: 0.10, gpg: 0, apg: 0, gb: 0.20, fo: 0.70,
        hustle_multiplier: 1.5
      },
      primaryStats: ['FO_Pct', 'FOW', 'GBPG'],
      emphasis: 'Faceoff win percentage is the primary metric (70%). Ground balls after the whistle matter significantly.',
      insights: {
        dominant: 'Controls possessions at the X, giving team extra opportunities.',
        consistent: 'Reliable faceoff presence who wins at a high clip.',
        competitor: 'Battles hard on every draw, wins his share.'
      }
    },
    'G': {
      name: 'Goalie',
      description: 'Last line of defense',
      weights: {
        ppg: 0, gpg: 0, apg: 0, gb: 0.50, fo: 0,
        hustle_multiplier: 1.0
      },
      primaryStats: ['GB'],
      emphasis: 'Goalie evaluation is limited with current stats. Ground balls and clearing ability are key measurables.',
      insights: {
        athletic: 'Athletic goalie who contributes in transition.',
        steady: 'Steady presence between the pipes.',
        leader: 'Vocal leader who commands the defense.'
      }
    }
  };

  // ==========================================================================
  // Scheduling Helpers (reduce first-load work)
  // ==========================================================================
  function runAfterPaint(fn) {
    requestAnimationFrame(() => requestAnimationFrame(fn));
  }

  function runWhenIdle(fn, timeout = 500) {
    if ('requestIdleCallback' in window) {
      requestIdleCallback(fn, { timeout });
    } else {
      setTimeout(fn, 0);
    }
  }

  // ==========================================================================
  // Initialization
  // ==========================================================================
  function init() {
    // Load leaderboards ASAP (independent of table)
    loadLeaderboards();

    if (!elements.playersTable || !window.PLAYER_DATA) return;

    // Load JSON data
    state.allPlayers = window.PLAYER_DATA;
    state.filteredPlayers = [...state.allPlayers];

    // Let the browser paint before doing heavy table work
    runAfterPaint(() => {
      populateFilterDropdowns();
      bindEvents();
      updatePagination();
      renderCurrentPage();
      handleViewChange(); // Apply default view
    });
  }

  // ==========================================================================
  // Populate Filter Dropdowns from JSON
  // ==========================================================================
  function populateFilterDropdowns() {
    const positions = new Set();
    const teams = new Set();

    state.allPlayers.forEach(player => {
      if (player.Pos && player.Pos !== '-') positions.add(player.Pos);
      if (player.Team && player.Team !== '-') teams.add(player.Team);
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

    // Pagination
    if (elements.prevPageBtn) {
      elements.prevPageBtn.addEventListener('click', () => goToPage(state.pagination.page - 1));
    }
    if (elements.nextPageBtn) {
      elements.nextPageBtn.addEventListener('click', () => goToPage(state.pagination.page + 1));
    }
    if (elements.pageSizeSelect) {
      elements.pageSizeSelect.addEventListener('change', handlePageSizeChange);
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

    // Table sorting (click on headers)
    const thead = elements.playersTable?.querySelector('thead');
    if (thead) {
      thead.addEventListener('click', (e) => {
        const th = e.target.closest('th');
        if (th) handleSort(th.dataset.column);
      });
    }

    // Preset Buttons
    if (elements.presetsBar) {
      const tooltips = {
        elite_prospects: 'Elite Prospects: Top-end D1 Score players at their position.',
        high_prospects: 'High Prospects: Strong D1 Score players just below Elite.',
        primary_scorers: 'Primary Scorers: High PPG finishers.',
        playmakers: 'Playmakers: High APG creators.',
        two_way_mids: 'Two-Way Mids: Midfielders with solid scoring AND ground-ball impact.',
        fo_specialists: 'FO Specialists: Faceoff players above a baseline FO%.',
        hidden_gems: 'Hidden Gems: Good D1 Score without being top-tier.'
      };

      elements.presetsBar.querySelectorAll('.preset-btn').forEach(btn => {
        const presetName = btn.dataset.preset;
        const tip = tooltips[presetName];
        if (tip) {
          btn.setAttribute('title', tip);
          btn.setAttribute('aria-label', tip);
        }
        btn.addEventListener('click', () => applyPreset(presetName));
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
  // Filtering (operates on JSON, not DOM - much faster)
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
    // Filter the JSON array (no DOM manipulation - very fast)
    state.filteredPlayers = state.allPlayers.filter(player => {
      // Name filter
      if (state.filters.name) {
        const name = (player.Name || '').toLowerCase();
        if (!name.includes(state.filters.name)) return false;
      }

      // Position filter
      if (state.filters.position && player.Pos !== state.filters.position) {
        return false;
      }

      // Team filter
      if (state.filters.team && player.Team !== state.filters.team) {
        return false;
      }

      // Tier filter
      if (state.filters.tier && player.D1_Tier !== state.filters.tier) {
        return false;
      }

      // Advanced filters
      for (const [stat, range] of Object.entries(state.advancedFilters)) {
        const val = player[stat];
        if (val === null || val === undefined || val === '-') continue;

        const numVal = typeof val === 'number' ? val : parseFloat(val);
        if (isNaN(numVal)) continue;

        if (range.min !== null && numVal < range.min) return false;
        if (range.max !== null && numVal > range.max) return false;
      }

      return true;
    });

    // Apply current sort
    applySorting();

    // Reset to page 1 when filters change
    state.pagination.page = 1;
    updatePagination();
    renderCurrentPage();
    updateStats();
    updateFilterChips();
  }

  function applySorting() {
    const col = state.sortColumn;
    const dir = state.sortDirection === 'asc' ? 1 : -1;

    state.filteredPlayers.sort((a, b) => {
      let aVal = a[col];
      let bVal = b[col];

      // Handle nulls
      if (aVal === null || aVal === undefined || aVal === '-') aVal = dir === 1 ? Infinity : -Infinity;
      if (bVal === null || bVal === undefined || bVal === '-') bVal = dir === 1 ? Infinity : -Infinity;

      // Numeric comparison
      if (typeof aVal === 'number' && typeof bVal === 'number') {
        return (aVal - bVal) * dir;
      }

      // String comparison
      return String(aVal).localeCompare(String(bVal)) * dir;
    });
  }

  function handleSort(column) {
    if (!column) return;

    if (state.sortColumn === column) {
      // Toggle direction
      state.sortDirection = state.sortDirection === 'asc' ? 'desc' : 'asc';
    } else {
      state.sortColumn = column;
      state.sortDirection = 'desc'; // Default to descending for stats
    }

    applySorting();
    renderCurrentPage();
    updateSortIndicators();
  }

  function updateSortIndicators() {
    const headers = elements.playersTable?.querySelectorAll('thead th');
    if (!headers) return;

    headers.forEach(th => {
      th.classList.remove('sort-asc', 'sort-desc');
      if (th.dataset.column === state.sortColumn) {
        th.classList.add(state.sortDirection === 'asc' ? 'sort-asc' : 'sort-desc');
      }
    });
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
  // Pagination
  // ==========================================================================
  function updatePagination() {
    const total = state.filteredPlayers.length;
    state.pagination.totalPages = Math.max(1, Math.ceil(total / state.pagination.pageSize));

    // Ensure current page is valid
    if (state.pagination.page > state.pagination.totalPages) {
      state.pagination.page = state.pagination.totalPages;
    }
    if (state.pagination.page < 1) {
      state.pagination.page = 1;
    }

    // Update UI
    if (elements.pageInfo) {
      elements.pageInfo.textContent = `Page ${state.pagination.page} of ${state.pagination.totalPages}`;
    }
    if (elements.paginationTotal) {
      elements.paginationTotal.textContent = `(${total.toLocaleString()} players)`;
    }
    if (elements.prevPageBtn) {
      elements.prevPageBtn.disabled = state.pagination.page <= 1;
    }
    if (elements.nextPageBtn) {
      elements.nextPageBtn.disabled = state.pagination.page >= state.pagination.totalPages;
    }
  }

  function goToPage(page) {
    if (page < 1 || page > state.pagination.totalPages) return;
    state.pagination.page = page;
    updatePagination();
    renderCurrentPage();

    // Scroll to top of table
    elements.playersTable?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function handlePageSizeChange() {
    const newSize = parseInt(elements.pageSizeSelect?.value || '50', 10);
    state.pagination.pageSize = newSize;
    state.pagination.page = 1; // Reset to first page
    updatePagination();
    renderCurrentPage();
  }

  // ==========================================================================
  // Rendering (only renders current page - huge performance boost)
  // ==========================================================================
  function renderCurrentPage() {
    if (!elements.playersTableBody) return;

    const start = (state.pagination.page - 1) * state.pagination.pageSize;
    const end = start + state.pagination.pageSize;
    const pageData = state.filteredPlayers.slice(start, end);

    // Use DocumentFragment for batch DOM updates
    const fragment = document.createDocumentFragment();

    pageData.forEach((player, index) => {
      const tr = createPlayerRow(player, start + index);
      fragment.appendChild(tr);
    });

    // Clear and append in one operation
    elements.playersTableBody.innerHTML = '';
    elements.playersTableBody.appendChild(fragment);

    // Apply visual indicators after render (scheduled for idle time)
    runWhenIdle(() => applyVisualIndicators());
  }

  function createPlayerRow(player, globalIndex) {
    const tr = document.createElement('tr');
    tr.dataset.tier = player.D1_Tier || '';
    tr.dataset.playerIndex = globalIndex;
    tr.style.cursor = 'pointer';

    // Click handler
    tr.addEventListener('click', () => openPlayerDrawer(player));

    // Build cells for each column
    columns.forEach(col => {
      const td = document.createElement('td');
      td.dataset.column = col;

      const value = player[col];

      // Special rendering for certain columns
      if (col === 'D1_Score') {
        td.className = 'd1-score-cell';
        td.textContent = formatValue(value, col);
      } else if (col === 'D1_Tier' && value) {
        td.className = 'tier-cell';
        const tierClass = tierLabelToClass(value);
        td.innerHTML = `<span class="tier-badge tier-${tierClass}">${value}</span>`;
      } else if (['PPG_Pctl', 'GPG_Pctl', 'APG_Pctl', 'GBPG_Pctl'].includes(col)) {
        td.className = 'pctl-cell';
        td.textContent = formatValue(value, col);
        if (value !== null && value !== undefined && value !== '-') {
          td.classList.add(getPercentileClass(value));
        }
      } else {
        td.textContent = formatValue(value, col);
      }

      // Apply column visibility
      if (state.visibleColumns && !state.visibleColumns.includes(col)) {
        td.style.display = 'none';
      }

      tr.appendChild(td);
    });

    return tr;
  }

  function formatValue(value, column) {
    if (value === null || value === undefined) return '-';

    // Format numbers appropriately
    if (typeof value === 'number') {
      // Per-game stats and percentages to 1-2 decimal places
      if (['PPG', 'GPG', 'APG', 'GBPG', 'FO_Pct', 'D1_Score'].includes(column)) {
        return value.toFixed(1);
      }
      // Percentiles as whole numbers
      if (column.includes('Pctl')) {
        return Math.round(value);
      }
      return value;
    }

    return value;
  }

  function tierLabelToClass(tierLabel) {
    if (!tierLabel) return 'depth';
    return tierLabel.toLowerCase().replace(/\s+/g, '-');
  }

  // ==========================================================================
  // Visual Indicators
  // ==========================================================================
  function applyVisualIndicators() {
    const rows = elements.playersTableBody?.querySelectorAll('tr');
    if (!rows) return;

    rows.forEach(row => {
      const d1ScoreCell = row.querySelector('td[data-column="D1_Score"]');

      // D1 Score bar
      if (d1ScoreCell && !d1ScoreCell.querySelector('.d1-score-bar')) {
        const scoreText = d1ScoreCell.textContent.trim();
        const score = parseFloat(scoreText) || 0;

        if (scoreText && scoreText !== '-' && score > 0) {
          const tierClass = tierLabelToClass(row.dataset.tier);
          const bar = document.createElement('div');
          bar.className = 'd1-score-bar';
          bar.innerHTML = `<div class="d1-score-bar-fill ${tierClass}" style="width: ${score}%"></div>`;
          d1ScoreCell.appendChild(bar);
        }
      }
    });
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
  // View / Column Visibility
  // ==========================================================================
  function handleViewChange() {
    const view = elements.viewPreset?.value || 'talent';
    const columnGroup = state.columnGroups[view];

    state.visibleColumns = columnGroup;

    if (!elements.playersTable) return;

    // Update header visibility
    const headers = elements.playersTable.querySelectorAll('thead th');
    headers.forEach(th => {
      const col = th.dataset.column;
      const shouldShow = columnGroup === null || columnGroup.includes(col);
      th.style.display = shouldShow ? '' : 'none';
    });

    // Update body cell visibility
    const bodyRows = elements.playersTableBody?.querySelectorAll('tr');
    bodyRows?.forEach(row => {
      const tds = row.querySelectorAll('td');
      tds.forEach(td => {
        const col = td.dataset.column;
        const shouldShow = columnGroup === null || columnGroup.includes(col);
        td.style.display = shouldShow ? '' : 'none';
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
        advancedFilters: { 'D1_Score': { min: 85, max: null } }
      },
      high_prospects: {
        advancedFilters: { 'D1_Score': { min: 70, max: 84.9 } }
      },
      primary_scorers: {
        advancedFilters: { 'PPG': { min: 3, max: null } }
      },
      playmakers: {
        advancedFilters: { 'APG': { min: 1.5, max: null } }
      },
      two_way_mids: {
        position: 'M',
        advancedFilters: { 'PPG': { min: 1, max: null }, 'GBPG': { min: 2, max: null } }
      },
      fo_specialists: {
        position: 'FOS',
        advancedFilters: { 'FO_Pct': { min: 50, max: null } }
      },
      hidden_gems: {
        advancedFilters: { 'D1_Score': { min: 60, max: null } }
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
      'D1_Score': 'adv-d1score',
      'G': 'adv-g',
      'A': 'adv-a',
      'P': 'adv-p',
      'PPG': 'adv-ppg',
      'GPG': 'adv-gpg',
      'APG': 'adv-apg',
      'GB': 'adv-gb',
      'GBPG': 'adv-gbpg',
      'FOW': 'adv-fow',
      'FO_Pct': 'adv-fopct'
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
      let label = stat.replace('_', ' ');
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
    const total = state.allPlayers.length;
    const shown = state.filteredPlayers.length;

    if (elements.shownCount) elements.shownCount.textContent = shown.toLocaleString();
    if (elements.totalCount) elements.totalCount.textContent = total.toLocaleString();
    if (elements.filteredResults) elements.filteredResults.textContent = shown.toLocaleString();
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
    ].filter(c => c.element);

    const requests = leaderboardConfigs.map(async (config) => {
      try {
        const response = await fetch(`/api/leaderboard/${config.category}?limit=5`);
        const data = await response.json();
        if (data.leaderboard) {
          renderLeaderboard(config.element, data.leaderboard, config.statKey, config.label);
        } else {
          config.element.innerHTML = '<div class="leaderboard-loading">No data available</div>';
        }
      } catch (error) {
        console.error(`Error loading ${config.category} leaderboard:`, error);
        config.element.innerHTML = '<div class="leaderboard-loading">Failed to load</div>';
      }
    });

    await Promise.allSettled(requests);
  }

  function renderLeaderboard(container, players, statKey, statLabel) {
    if (!players || players.length === 0) {
      container.innerHTML = '<div class="leaderboard-loading">No data available</div>';
      return;
    }

    container.innerHTML = players.map((player, index) => {
      const rankClass = index === 0 ? 'gold' : index === 1 ? 'silver' : index === 2 ? 'bronze' : 'default';
      const tierClass = tierLabelToClass(player.D1_Tier || '');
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
  // Enhanced Player Drawer with Analytics
  // ==========================================================================
  function openPlayerDrawer(player) {
    if (!elements.playerDrawer || !player) return;

    const pos = player.Pos || 'M';
    const config = POSITION_CONFIGS[pos] || POSITION_CONFIGS['M'];

    // Header
    if (elements.drawerPlayerName) {
      elements.drawerPlayerName.textContent = player.Name || '-';
    }
    if (elements.drawerPlayerMeta) {
      elements.drawerPlayerMeta.textContent = [
        player.Team,
        `${config.name} (${pos})`
      ].filter(Boolean).join(' | ');
    }

    // Section 1: Score Display & Breakdown
    renderScoreExplanation(player, config);

    // Section 2: Percentile Bars
    renderPercentileBars(player, config);

    // Section 3: Radar Chart
    renderRadarChart(player, config);

    // Section 4: Auto-Generated Analysis
    renderScoutingAnalysis(player, config);

    // Section 5: Detailed Stats
    renderDetailedStats(player);

    // Clear notes
    if (elements.drawerNotes) elements.drawerNotes.value = '';

    state.currentPlayer = player;
    elements.playerDrawer.classList.add('open');
    document.body.style.overflow = 'hidden';
  }

  // --------------------------------------------------------------------------
  // Score Explanation Renderer
  // --------------------------------------------------------------------------
  function renderScoreExplanation(player, config) {
    const container = document.getElementById('drawerScoreBreakdown');
    if (!container) return;

    const d1Score = player.D1_Score;
    const d1Tier = player.D1_Tier || '-';
    const tierClass = tierLabelToClass(d1Tier);
    const pos = player.Pos || 'M';

    // Get percentiles (prefer position-specific, fallback to league-wide)
    const ppgPctl = player.PPG_PosPctl || player.PPG_Pctl || 50;
    const gpgPctl = player.GPG_PosPctl || player.GPG_Pctl || 50;
    const apgPctl = player.APG_PosPctl || player.APG_Pctl || 50;
    const gbpgPctl = player.GBPG_PosPctl || player.GBPG_Pctl || 50;
    const foPctl = player.FO_Pct_Pctl || 50;

    // Calculate component scores (reverse-engineer the formula)
    let productionScore = 0;

    if (pos === 'FOS') {
      productionScore = foPctl * 0.70 + ppgPctl * 0.10 + gbpgPctl * 0.20;
    } else if (pos === 'D') {
      productionScore = ppgPctl * 0.15 + gpgPctl * 0.05 + apgPctl * 0.10 + gbpgPctl * 0.70;
    } else {
      productionScore = ppgPctl * config.weights.ppg +
                        gpgPctl * config.weights.gpg +
                        apgPctl * config.weights.apg;
      // Two-way bonus for midfielders
      if (config.weights.gb > 0 && ppgPctl >= 50 && gbpgPctl >= 50) {
        productionScore += config.weights.gb * Math.min(ppgPctl, gbpgPctl);
      }
    }

    const hustleScore = Math.min(100, gbpgPctl * config.weights.hustle_multiplier);
    const calculatedScore = (productionScore * 0.90) + (hustleScore * 0.10);

    container.innerHTML = `
      <div class="score-display-large">
        <span class="big-score">${d1Score !== null ? d1Score.toFixed(1) : '-'}</span>
        <span class="tier-badge tier-${tierClass}">${d1Tier}</span>
      </div>

      <div class="score-formula">
        <div class="formula-row">
          <span class="formula-label">Production Score</span>
          <span class="formula-value">${productionScore.toFixed(1)}</span>
          <span class="formula-weight">x 90%</span>
          <span class="formula-result">= ${(productionScore * 0.90).toFixed(1)}</span>
        </div>
        <div class="formula-row">
          <span class="formula-label">Hustle Score</span>
          <span class="formula-value">${hustleScore.toFixed(1)}</span>
          <span class="formula-weight">x 10%</span>
          <span class="formula-result">= ${(hustleScore * 0.10).toFixed(1)}</span>
        </div>
        <div class="formula-total">
          <span class="formula-label">Total D1 Score</span>
          <span class="formula-result">${calculatedScore.toFixed(1)}</span>
        </div>
      </div>

      <div class="position-explanation">
        <h5>${config.name} Scoring Formula</h5>
        <p>${config.emphasis}</p>
        <div class="weight-breakdown">
          ${renderWeightBreakdown(config, pos)}
        </div>
      </div>
    `;
  }

  function renderWeightBreakdown(config, pos) {
    const weights = [];

    if (pos === 'FOS') {
      weights.push({ label: 'Faceoff %', value: '70%' });
      weights.push({ label: 'Points/Game', value: '10%' });
      weights.push({ label: 'Ground Balls/Game', value: '20%' });
    } else if (pos === 'D') {
      weights.push({ label: 'Ground Balls/Game', value: '70%' });
      weights.push({ label: 'Points/Game', value: '15%' });
      weights.push({ label: 'Assists/Game', value: '10%' });
      weights.push({ label: 'Goals/Game', value: '5%' });
    } else {
      weights.push({ label: 'Points/Game', value: `${(config.weights.ppg * 100).toFixed(0)}%` });
      weights.push({ label: 'Goals/Game', value: `${(config.weights.gpg * 100).toFixed(0)}%` });
      weights.push({ label: 'Assists/Game', value: `${(config.weights.apg * 100).toFixed(0)}%` });
      if (config.weights.gb > 0) {
        weights.push({ label: 'Two-Way Bonus', value: `${(config.weights.gb * 100).toFixed(0)}%` });
      }
    }

    return weights.map(w => `
      <div class="weight-item">
        <span class="weight-label">${w.label}</span>
        <span class="weight-value">${w.value}</span>
      </div>
    `).join('');
  }

  // --------------------------------------------------------------------------
  // Percentile Bars Renderer
  // --------------------------------------------------------------------------
  function renderPercentileBars(player, config) {
    const container = document.getElementById('drawerPercentileBars');
    if (!container) return;

    const stats = [
      { key: 'PPG', label: 'Points/Game', league: player.PPG_Pctl, pos: player.PPG_PosPctl },
      { key: 'GPG', label: 'Goals/Game', league: player.GPG_Pctl, pos: player.GPG_PosPctl },
      { key: 'APG', label: 'Assists/Game', league: player.APG_Pctl, pos: player.APG_PosPctl },
      { key: 'GBPG', label: 'Ground Balls/Game', league: player.GBPG_Pctl, pos: player.GBPG_PosPctl }
    ];

    // Add FO% for FOS players
    if (player.Pos === 'FOS' && player.FO_Pct_Pctl) {
      stats.unshift({
        key: 'FO_Pct',
        label: 'Faceoff %',
        league: player.FO_Pct_Pctl,
        pos: player.FO_Pct_Pctl
      });
    }

    container.innerHTML = `
      <div class="percentile-mode-toggle">
        <button class="pctl-toggle-btn active" data-mode="position">vs Position</button>
        <button class="pctl-toggle-btn" data-mode="league">vs League</button>
      </div>
      <div class="percentile-bars-list">
        ${stats.map(stat => {
          const isPrimary = config.primaryStats.includes(stat.key);
          const posValue = stat.pos || stat.league || 0;
          const leagueValue = stat.league || 0;

          return `
            <div class="pctl-bar-row ${isPrimary ? 'primary-stat' : ''}">
              <div class="pctl-bar-label">
                <span class="stat-name">${stat.label}</span>
                ${isPrimary ? '<span class="primary-indicator">Key Stat</span>' : ''}
              </div>
              <div class="pctl-bar-container">
                <div class="pctl-bar-fill ${getPercentileClass(posValue)}"
                     data-pos="${posValue}"
                     data-league="${leagueValue}"
                     style="width: ${posValue}%">
                </div>
                <span class="pctl-bar-value">${posValue.toFixed(0)}</span>
              </div>
            </div>
          `;
        }).join('')}
      </div>
      <div class="percentile-legend">
        <span class="legend-item"><span class="dot pctl-elite"></span>Elite (90+)</span>
        <span class="legend-item"><span class="dot pctl-high"></span>High (75+)</span>
        <span class="legend-item"><span class="dot pctl-above-avg"></span>Above Avg (60+)</span>
        <span class="legend-item"><span class="dot pctl-average"></span>Average</span>
        <span class="legend-item"><span class="dot pctl-low"></span>Low</span>
      </div>
    `;

    // Toggle handler
    container.querySelectorAll('.pctl-toggle-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        container.querySelectorAll('.pctl-toggle-btn').forEach(b => b.classList.remove('active'));
        e.target.classList.add('active');

        const mode = e.target.dataset.mode;
        container.querySelectorAll('.pctl-bar-fill').forEach(bar => {
          const value = mode === 'position' ? bar.dataset.pos : bar.dataset.league;
          bar.style.width = `${value}%`;
          bar.className = `pctl-bar-fill ${getPercentileClass(parseFloat(value))}`;
          bar.nextElementSibling.textContent = parseFloat(value).toFixed(0);
        });
      });
    });
  }

  // --------------------------------------------------------------------------
  // Radar Chart Renderer (Pure SVG)
  // --------------------------------------------------------------------------
  function renderRadarChart(player, config) {
    const container = document.getElementById('drawerRadarChart');
    if (!container) return;

    // Use position percentiles for radar
    const ppg = player.PPG_PosPctl || player.PPG_Pctl || 0;
    const gpg = player.GPG_PosPctl || player.GPG_Pctl || 0;
    const apg = player.APG_PosPctl || player.APG_Pctl || 0;
    const gbpg = player.GBPG_PosPctl || player.GBPG_Pctl || 0;

    const size = 220;
    const cx = size / 2;
    const cy = size / 2;
    const r = 80;

    // 4 axes for standard players, 5 for FOS
    let axes, values;
    if (player.Pos === 'FOS') {
      const fo = player.FO_Pct_Pctl || 50;
      axes = ['FO%', 'PPG', 'APG', 'GBPG', 'GPG'];
      values = [fo, ppg, apg, gbpg, gpg];
    } else {
      axes = ['PPG', 'GPG', 'APG', 'GBPG'];
      values = [ppg, gpg, apg, gbpg];
    }

    const n = axes.length;
    const angleStep = (2 * Math.PI) / n;
    const startAngle = -Math.PI / 2; // Start from top

    // Calculate points for data polygon
    const dataPoints = values.map((v, i) => {
      const angle = startAngle + i * angleStep;
      const dist = (v / 100) * r;
      return {
        x: cx + dist * Math.cos(angle),
        y: cy + dist * Math.sin(angle)
      };
    });

    // Calculate points for axis lines and labels
    const axisPoints = axes.map((label, i) => {
      const angle = startAngle + i * angleStep;
      return {
        x: cx + r * Math.cos(angle),
        y: cy + r * Math.sin(angle),
        labelX: cx + (r + 25) * Math.cos(angle),
        labelY: cy + (r + 25) * Math.sin(angle),
        label: label
      };
    });

    // Generate concentric circles (grid)
    const gridCircles = [0.25, 0.5, 0.75, 1].map(scale =>
      `<circle cx="${cx}" cy="${cy}" r="${r * scale}" class="radar-grid-circle"/>`
    ).join('');

    // Generate axis lines
    const axisLines = axisPoints.map(p =>
      `<line x1="${cx}" y1="${cy}" x2="${p.x}" y2="${p.y}" class="radar-axis"/>`
    ).join('');

    // Generate data polygon
    const polygonPoints = dataPoints.map(p => `${p.x},${p.y}`).join(' ');

    // Generate labels
    const labels = axisPoints.map(p =>
      `<text x="${p.labelX}" y="${p.labelY}" class="radar-label">${p.label}</text>`
    ).join('');

    // Generate data points
    const points = dataPoints.map(p =>
      `<circle cx="${p.x}" cy="${p.y}" r="4" class="radar-point"/>`
    ).join('');

    container.innerHTML = `
      <svg viewBox="0 0 ${size} ${size}" class="radar-svg">
        <g class="radar-grid">${gridCircles}</g>
        <g class="radar-axes">${axisLines}</g>
        <polygon points="${polygonPoints}" class="radar-data"/>
        <g class="radar-labels">${labels}</g>
        ${points}
      </svg>
      <div class="radar-caption">
        Skill distribution compared to other ${config.name}s
      </div>
    `;
  }

  // --------------------------------------------------------------------------
  // Auto-Generated Scouting Analysis Renderer
  // --------------------------------------------------------------------------
  function renderScoutingAnalysis(player, config) {
    const container = document.getElementById('drawerAnalysis');
    if (!container) return;

    const pos = player.Pos || 'M';
    const ppgPctl = player.PPG_PosPctl || player.PPG_Pctl || 50;
    const gpgPctl = player.GPG_PosPctl || player.GPG_Pctl || 50;
    const apgPctl = player.APG_PosPctl || player.APG_Pctl || 50;
    const gbpgPctl = player.GBPG_PosPctl || player.GBPG_Pctl || 50;
    const foPctl = player.FO_Pct_Pctl || 50;

    // Identify strengths (75th+ percentile)
    const strengths = [];
    if (ppgPctl >= 75) strengths.push({ stat: 'Points/Game', pctl: ppgPctl });
    if (gpgPctl >= 75) strengths.push({ stat: 'Goals/Game', pctl: gpgPctl });
    if (apgPctl >= 75) strengths.push({ stat: 'Assists/Game', pctl: apgPctl });
    if (gbpgPctl >= 75) strengths.push({ stat: 'Ground Balls/Game', pctl: gbpgPctl });
    if (pos === 'FOS' && foPctl >= 75) strengths.push({ stat: 'Faceoff %', pctl: foPctl });

    // Identify areas of concern (below 25th percentile, position-appropriate)
    const concerns = [];
    if (ppgPctl < 25 && !['D', 'G'].includes(pos)) concerns.push({ stat: 'Points/Game', pctl: ppgPctl });
    if (gpgPctl < 25 && ['A', 'M'].includes(pos)) concerns.push({ stat: 'Goals/Game', pctl: gpgPctl });
    if (apgPctl < 25 && pos === 'A') concerns.push({ stat: 'Assists/Game', pctl: apgPctl });
    if (gbpgPctl < 25 && ['D', 'DM', 'LSM', 'M'].includes(pos)) concerns.push({ stat: 'Ground Balls/Game', pctl: gbpgPctl });
    if (pos === 'FOS' && foPctl < 40) concerns.push({ stat: 'Faceoff %', pctl: foPctl });

    // Generate position-specific insight
    let positionInsight = '';
    if (pos === 'A') {
      if (gpgPctl >= 75 && apgPctl >= 60) positionInsight = config.insights.balanced;
      else if (gpgPctl >= 75) positionInsight = config.insights.highScorer;
      else if (apgPctl >= 75) positionInsight = config.insights.playmaker;
    } else if (pos === 'M') {
      if (ppgPctl >= 60 && gbpgPctl >= 60) positionInsight = config.insights.twoWay;
      else if (ppgPctl >= 70) positionInsight = config.insights.offensive;
      else if (gbpgPctl >= 70) positionInsight = config.insights.hustle;
    } else if (['D', 'DM', 'LSM'].includes(pos)) {
      if (gbpgPctl >= 75) positionInsight = config.insights.groundBall || config.insights.transition;
      else if (gbpgPctl >= 50) positionInsight = config.insights.physical || config.insights.hybrid;
      else positionInsight = config.insights.clearing || config.insights.lockdown;
    } else if (pos === 'FOS') {
      if (foPctl >= 80) positionInsight = config.insights.dominant;
      else if (foPctl >= 60) positionInsight = config.insights.consistent;
      else positionInsight = config.insights.competitor;
    }

    // Generate tier explanation
    const tierExplanations = {
      'Elite': `ranks among the top ${config.name}s in the league with exceptional production metrics.`,
      'High Prospect': `shows strong potential and ranks well above average for the ${config.name} position.`,
      'Prospect': `demonstrates solid fundamentals with room for growth at the D1 level.`,
      'Developmental': `shows flashes of potential but needs continued development.`,
      'Depth': `could contribute as a depth player with continued improvement.`
    };

    const tierText = tierExplanations[player.D1_Tier] || 'has limited qualifying data for evaluation.';

    container.innerHTML = `
      <div class="analysis-summary">
        <p><strong>${player.Name}</strong> ${tierText}</p>
        ${positionInsight ? `<p class="position-insight">${positionInsight}</p>` : ''}
      </div>

      ${strengths.length > 0 ? `
      <div class="analysis-block strengths">
        <h5>Strengths</h5>
        <ul>
          ${strengths.map(s => `
            <li class="strength-item">
              <span class="stat-badge pctl-elite">${s.pctl.toFixed(0)}th</span>
              ${s.stat}
            </li>
          `).join('')}
        </ul>
      </div>
      ` : ''}

      ${concerns.length > 0 ? `
      <div class="analysis-block concerns">
        <h5>Areas to Watch</h5>
        <ul>
          ${concerns.map(c => `
            <li class="concern-item">
              <span class="stat-badge pctl-low">${c.pctl.toFixed(0)}th</span>
              ${c.stat}
            </li>
          `).join('')}
        </ul>
      </div>
      ` : ''}

      <div class="analysis-block position-context">
        <h5>Position Context</h5>
        <p class="context-note">${config.emphasis}</p>
      </div>
    `;
  }

  // --------------------------------------------------------------------------
  // Detailed Stats Renderer
  // --------------------------------------------------------------------------
  function renderDetailedStats(player) {
    const container = document.getElementById('drawerDetailedStats');
    if (!container) return;

    const formatStat = (val, decimals = 0) => {
      if (val === null || val === undefined) return '-';
      return typeof val === 'number' ? val.toFixed(decimals) : val;
    };

    container.innerHTML = `
      <div class="stats-section">
        <h6>Season Totals</h6>
        <div class="stats-mini-grid">
          <div class="stat-item"><span class="label">GP</span><span class="value">${formatStat(player.GP)}</span></div>
          <div class="stat-item"><span class="label">G</span><span class="value">${formatStat(player.G)}</span></div>
          <div class="stat-item"><span class="label">A</span><span class="value">${formatStat(player.A)}</span></div>
          <div class="stat-item"><span class="label">P</span><span class="value">${formatStat(player.P)}</span></div>
          <div class="stat-item"><span class="label">GB</span><span class="value">${formatStat(player.GB)}</span></div>
          <div class="stat-item"><span class="label">FOW</span><span class="value">${formatStat(player.FOW)}</span></div>
        </div>
      </div>
      <div class="stats-section">
        <h6>Per Game</h6>
        <div class="stats-mini-grid">
          <div class="stat-item"><span class="label">PPG</span><span class="value">${formatStat(player.PPG, 2)}</span></div>
          <div class="stat-item"><span class="label">GPG</span><span class="value">${formatStat(player.GPG, 2)}</span></div>
          <div class="stat-item"><span class="label">APG</span><span class="value">${formatStat(player.APG, 2)}</span></div>
          <div class="stat-item"><span class="label">GBPG</span><span class="value">${formatStat(player.GBPG, 2)}</span></div>
          ${player.FO_Pct ? `<div class="stat-item"><span class="label">FO%</span><span class="value">${formatStat(player.FO_Pct, 1)}%</span></div>` : ''}
        </div>
      </div>
    `;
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
    const visibleCols = state.visibleColumns || columns;

    // Header row
    const headers = visibleCols.join(',');

    // Data rows (export filtered data)
    const rows = state.filteredPlayers.map(player => {
      return visibleCols.map(col => {
        let val = player[col];
        if (val === null || val === undefined) val = '';
        val = String(val);
        if (val.includes(',') || val.includes('"')) {
          val = '"' + val.replace(/"/g, '""') + '"';
        }
        return val;
      }).join(',');
    });

    const csv = [headers, ...rows].join('\n');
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
