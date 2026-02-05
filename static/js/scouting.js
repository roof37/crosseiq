/**
 * Scouting Dashboard JavaScript
 * D1 Prospect Finder - Talent Discovery for MCLA Lacrosse
 *
 * Performance-optimized with client-side pagination and JSON-based filtering
 */

(function () {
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

    // Position Breakdown
    positionCardsContainer: document.getElementById('positionCardsContainer'),

    // Actions
    exportBtn: document.getElementById('exportBtn'),
    sortBtn: document.getElementById('sortBtn'),
    columnsBtn: document.getElementById('columnsBtn'),
    compareBtn: document.getElementById('compareBtn'),
    shortlistBtn: document.getElementById('shortlistBtn'),
    exportPdfBtn: document.getElementById('exportPdfBtn'),

    // Player Navigation
    prevPlayer: document.getElementById('prevPlayer'),
    nextPlayer: document.getElementById('nextPlayer')
  };

  // ==========================================================================
  // State - Now JSON-based for performance
  // ==========================================================================
  let state = {
    // Data
    allPlayers: [],        // Full JSON array from server
    filteredPlayers: [],   // After filters applied

    // Precomputed baselines
    posAverages: {},       // { [Pos]: { PPG, GPG, APG, GBPG, FO_Pct, D1_Score, n } }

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
  // Tier / Ranking System (client-side override)
  // Elite should be rare: top 1% of D1_Score PER POSITION.
  // ==========================================================================
  function recomputeTiersFromScore() {
    if (!Array.isArray(state.allPlayers) || state.allPlayers.length === 0) return;

    // Percentile bands within position:
    // Elite: top 1%
    // High Prospect: next 4% (top 5%)
    // Prospect: next 15% (top 20%)
    // Developmental: next 30% (top 50%)
    // Depth: rest
    const bands = [
      { label: 'Elite', p: 0.99 },
      { label: 'High Prospect', p: 0.95 },
      { label: 'Prospect', p: 0.80 },
      { label: 'Developmental', p: 0.50 }
    ];

    // Collect scores per position
    const byPos = new Map();
    state.allPlayers.forEach(p => {
      const pos = (p.Pos || 'M').trim() || 'M';
      const raw = p.D1_Score;
      const score = typeof raw === 'number' ? raw : parseFloat(raw);
      if (!Number.isFinite(score)) return;

      if (!byPos.has(pos)) byPos.set(pos, []);
      byPos.get(pos).push(score);

      // Preserve original tier if you ever want to compare/debug
      if (p._origD1_Tier === undefined) p._origD1_Tier = p.D1_Tier;
    });

    // Build thresholds per position
    const thresholds = new Map();
    byPos.forEach((scores, pos) => {
      scores.sort((a, b) => a - b); // ascending
      const n = scores.length;

      const pctValue = (p) => {
        if (!n) return null;
        // ceil(p*n)-1 gives you a strict-ish cutoff
        const idx = Math.min(n - 1, Math.max(0, Math.ceil(p * n) - 1));
        return scores[idx];
      };

      thresholds.set(pos, {
        elite: pctValue(0.99),
        high: pctValue(0.95),
        prospect: pctValue(0.80),
        dev: pctValue(0.50),
        n
      });
    });

    // Assign tiers
    state.allPlayers.forEach(p => {
      const pos = (p.Pos || 'M').trim() || 'M';
      const raw = p.D1_Score;
      const score = typeof raw === 'number' ? raw : parseFloat(raw);
      if (!Number.isFinite(score)) {
        p.D1_Tier = p.D1_Tier || 'Depth';
        return;
      }

      const t = thresholds.get(pos);
      if (!t) {
        p.D1_Tier = p.D1_Tier || 'Depth';
        return;
      }

      // NOTE: ties at the cutoff can still inflate categories slightly.
      // That’s normal with percentile thresholds unless you rank-break ties.
      if (score >= t.elite) p.D1_Tier = 'Elite';
      else if (score >= t.high) p.D1_Tier = 'High Prospect';
      else if (score >= t.prospect) p.D1_Tier = 'Prospect';
      else if (score >= t.dev) p.D1_Tier = 'Developmental';
      else p.D1_Tier = 'Depth';
    });
  }

  // ==========================================================================
  // Position Baselines (averages) for "vs position" comparisons
  // ==========================================================================
  function computePositionAverages() {
    if (!Array.isArray(state.allPlayers) || state.allPlayers.length === 0) {
      state.posAverages = {};
      return;
    }

    const toNum = (v) => {
      if (v === null || v === undefined || v === '-') return NaN;
      return typeof v === 'number' ? v : parseFloat(v);
    };

    const keys = ['PPG', 'GPG', 'APG', 'GBPG', 'FO_Pct', 'D1_Score'];
    const sums = {};   // { pos: { key: sum } }
    const counts = {}; // { pos: { key: count } }
    const nByPos = {}; // { pos: nPlayers }

    state.allPlayers.forEach(p => {
      const pos = (p.Pos || 'M').trim() || 'M';
      nByPos[pos] = (nByPos[pos] || 0) + 1;

      if (!sums[pos]) sums[pos] = {};
      if (!counts[pos]) counts[pos] = {};

      keys.forEach(k => {
        const v = toNum(p[k]);
        if (!Number.isFinite(v)) return;
        sums[pos][k] = (sums[pos][k] || 0) + v;
        counts[pos][k] = (counts[pos][k] || 0) + 1;
      });
    });

    const avgs = {};
    Object.keys(nByPos).forEach(pos => {
      avgs[pos] = { n: nByPos[pos] };
      keys.forEach(k => {
        const c = counts[pos]?.[k] || 0;
        avgs[pos][k] = c > 0 ? (sums[pos][k] / c) : null;
      });
    });

    state.posAverages = avgs;
  }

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
    if (!elements.playersTable || !window.PLAYER_DATA) return;

    // Load JSON data
    state.allPlayers = window.PLAYER_DATA;
    state.filteredPlayers = [...state.allPlayers];
    recomputeTiersFromScore();
    computePositionAverages();
    state.filteredPlayers = [...state.allPlayers];

    // Let the browser paint before doing heavy table work
    runAfterPaint(() => {
      populateFilterDropdowns();
      bindEvents();
      updatePagination();
      renderCurrentPage();
      handleViewChange(); // Apply default view
      renderPositionBreakdown(); // Render position cards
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

    // Export PDF
    if (elements.exportPdfBtn) {
      elements.exportPdfBtn.addEventListener('click', exportPlayerPdf);
    }

    // Player Navigation
    if (elements.prevPlayer) {
      elements.prevPlayer.addEventListener('click', () => navigateToPlayer('prev'));
    }
    if (elements.nextPlayer) {
      elements.nextPlayer.addEventListener('click', () => navigateToPlayer('next'));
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
      elite_prospects: { tier: 'Elite' },
      high_prospects: { tier: 'High Prospect' },
      primary_scorers: { advancedFilters: { 'PPG': { min: 3, max: null } } },
      playmakers: { advancedFilters: { 'APG': { min: 1.5, max: null } } },
      two_way_mids: {
        position: 'M',
        advancedFilters: { 'PPG': { min: 1, max: null }, 'GBPG': { min: 2, max: null } }
      },
      fo_specialists: {
        position: 'FOS',
        advancedFilters: { 'FO_Pct': { min: 50, max: null } }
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

      if (preset.tier && elements.tierFilter) {
        elements.tierFilter.value = preset.tier;
        state.filters.tier = preset.tier;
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
    const elite = state.allPlayers.reduce((acc, p) => acc + (p.D1_Tier === 'Elite' ? 1 : 0), 0);

    if (elements.shownCount) elements.shownCount.textContent = shown.toLocaleString();
    if (elements.totalCount) elements.totalCount.textContent = total.toLocaleString();
    if (elements.filteredResults) elements.filteredResults.textContent = shown.toLocaleString();
    if (elements.eliteCount) elements.eliteCount.textContent = elite.toLocaleString();
  }

  // ==========================================================================
  // Position Breakdown Cards
  // ==========================================================================
  function renderPositionBreakdown() {
    const container = elements.positionCardsContainer;
    if (!container || !state.allPlayers || state.allPlayers.length === 0) return;

    const positions = [
      { code: 'A', name: 'Attackman', primaryStat: 'PPG', statLabel: 'Pts/G' },
      { code: 'M', name: 'Midfielder', primaryStat: 'PPG', statLabel: 'Pts/G' },
      { code: 'D', name: 'Defenseman', primaryStat: 'GBPG', statLabel: 'GB/G' },
      { code: 'LSM', name: 'Long Stick Mid', primaryStat: 'GBPG', statLabel: 'GB/G' },
      { code: 'FOS', name: 'Faceoff Specialist', primaryStat: 'FO_Pct', statLabel: 'FO%' },
      { code: 'G', name: 'Goalie', primaryStat: 'GB', statLabel: 'GB' }
    ];

    const cardsHtml = positions.map(pos => {
      // Find top player at this position by D1_Score
      const positionPlayers = state.allPlayers
        .filter(p => p.Pos === pos.code && Number.isFinite(p.D1_Score))
        .sort((a, b) => b.D1_Score - a.D1_Score);

      const topPlayer = positionPlayers[0];
      const playerCount = positionPlayers.length;

      if (!topPlayer) {
        return `
          <div class="position-card">
            <div class="position-card-header">
              <div class="position-badge pos-${pos.code.toLowerCase()}">${pos.code}</div>
              <div class="position-title">
                <h3>${pos.name}</h3>
                <span>0 players</span>
              </div>
            </div>
            <div class="position-card-empty">No qualified players</div>
          </div>
        `;
      }

      const d1Score = topPlayer.D1_Score?.toFixed(1) || '-';
      const tierClass = tierLabelToClass(topPlayer.D1_Tier || '');

      // Get primary stat value
      let primaryStatValue = '-';
      if (topPlayer[pos.primaryStat] !== null && topPlayer[pos.primaryStat] !== undefined) {
        const val = topPlayer[pos.primaryStat];
        primaryStatValue = typeof val === 'number' ? val.toFixed(1) : val;
      }

      // Build mini stats based on position
      let statsHtml = '';
      if (pos.code === 'FOS') {
        statsHtml = `
          <div class="position-stat"><strong>${primaryStatValue}%</strong> FO</div>
          <div class="position-stat"><strong>${topPlayer.FOW || 0}</strong> Wins</div>
          <div class="position-stat"><strong>${topPlayer.GBPG?.toFixed(1) || '-'}</strong> GB/G</div>
        `;
      } else if (['D', 'LSM'].includes(pos.code)) {
        statsHtml = `
          <div class="position-stat"><strong>${topPlayer.GBPG?.toFixed(1) || '-'}</strong> GB/G</div>
          <div class="position-stat"><strong>${topPlayer.GB || 0}</strong> GB</div>
          <div class="position-stat"><strong>${topPlayer.PPG?.toFixed(1) || '-'}</strong> Pts/G</div>
        `;
      } else if (pos.code === 'G') {
        statsHtml = `
          <div class="position-stat"><strong>${topPlayer.GB || 0}</strong> GB</div>
          <div class="position-stat"><strong>${topPlayer.GP || 0}</strong> GP</div>
        `;
      } else {
        statsHtml = `
          <div class="position-stat"><strong>${topPlayer.PPG?.toFixed(1) || '-'}</strong> Pts/G</div>
          <div class="position-stat"><strong>${topPlayer.GPG?.toFixed(1) || '-'}</strong> G/G</div>
          <div class="position-stat"><strong>${topPlayer.APG?.toFixed(1) || '-'}</strong> A/G</div>
        `;
      }

      return `
        <div class="position-card" data-player-name="${topPlayer.Name}" data-player-team="${topPlayer.Team}">
          <div class="position-card-header">
            <div class="position-badge pos-${pos.code.toLowerCase()}">${pos.code}</div>
            <div class="position-title">
              <h3>${pos.name}</h3>
              <span>${playerCount} players</span>
            </div>
          </div>
          <div class="position-card-player">
            <div class="position-player-info">
              <div class="position-player-name">${topPlayer.Name}</div>
              <div class="position-player-team">${topPlayer.Team || '-'}</div>
              <span class="tier-badge tier-${tierClass}">${topPlayer.D1_Tier || '-'}</span>
            </div>
            <div class="position-player-score">
              <div class="position-score-value">${d1Score}</div>
              <div class="position-score-label">D1 Score</div>
            </div>
          </div>
          <div class="position-card-stats">
            ${statsHtml}
          </div>
        </div>
      `;
    }).join('');

    container.innerHTML = cardsHtml;

    // Add click handlers to open player drawer
    container.querySelectorAll('.position-card[data-player-name]').forEach(card => {
      card.addEventListener('click', () => {
        const playerName = card.dataset.playerName;
        const playerTeam = card.dataset.playerTeam;
        const player = state.allPlayers.find(p => p.Name === playerName && p.Team === playerTeam);
        if (player) {
          openPlayerDrawer(player);
        }
      });
    });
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

    // NEW: Enhanced Analytics
    renderPositionRanking(player, config);
    renderTeamProduction(player);
    renderStatComparisonTable(player, config);
    renderSimilarPlayers(player);

    // Clear notes
    if (elements.drawerNotes) elements.drawerNotes.value = '';

    state.currentPlayer = player;
    updateNavigationButtons(); // Update prev/next button states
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
  // Position Baseline Comparison (replaces radar)
  // Shows deltas vs the average player at the same position.
  // --------------------------------------------------------------------------
  function renderRadarChart(player, config) {
    const container = document.getElementById('drawerRadarChart');
    if (!container || !player) return;

    const pos = (player.Pos || 'M').trim() || 'M';
    const baseline = state.posAverages?.[pos] || null;

    const toNum = (v) => {
      if (v === null || v === undefined || v === '-') return NaN;
      return typeof v === 'number' ? v : parseFloat(v);
    };

    const fmt = (v, d = 2) => (Number.isFinite(v) ? v.toFixed(d) : '-');
    const sign = (v) => (v > 0 ? '+' : '');

    // Position-aware stat list
    let rows;
    if (pos === 'FOS') {
      rows = [
        { key: 'FO_Pct', label: 'FO%', decimals: 1, unit: '%', goodHigh: true },
        { key: 'GBPG', label: 'GB/GM', decimals: 2, unit: '', goodHigh: true },
        { key: 'PPG', label: 'PTS/GM', decimals: 2, unit: '', goodHigh: true },
        { key: 'GPG', label: 'G/GM', decimals: 2, unit: '', goodHigh: true },
        { key: 'APG', label: 'A/GM', decimals: 2, unit: '', goodHigh: true }
      ];
    } else if (['D', 'DM', 'LSM'].includes(pos)) {
      rows = [
        { key: 'GBPG', label: 'GB/GM', decimals: 2, unit: '', goodHigh: true },
        { key: 'PPG', label: 'PTS/GM', decimals: 2, unit: '', goodHigh: true },
        { key: 'APG', label: 'A/GM', decimals: 2, unit: '', goodHigh: true },
        { key: 'GPG', label: 'G/GM', decimals: 2, unit: '', goodHigh: true }
      ];
    } else {
      rows = [
        { key: 'PPG', label: 'PTS/GM', decimals: 2, unit: '', goodHigh: true },
        { key: 'GPG', label: 'G/GM', decimals: 2, unit: '', goodHigh: true },
        { key: 'APG', label: 'A/GM', decimals: 2, unit: '', goodHigh: true },
        { key: 'GBPG', label: 'GB/GM', decimals: 2, unit: '', goodHigh: true }
      ];
    }

    const nText = baseline?.n ? ` (n=${baseline.n})` : '';

    const rowHtml = rows.map(r => {
      const raw = toNum(player[r.key]);
      const avg = baseline ? toNum(baseline[r.key]) : NaN;

      const hasRaw = Number.isFinite(raw);
      const hasAvg = Number.isFinite(avg);

      const delta = (hasRaw && hasAvg) ? (raw - avg) : NaN;

      // Visual: center line at 50, scale by percent difference, capped.
      // This avoids needing std dev while still showing magnitude.
      let pctDiff = 0;
      if (hasRaw && hasAvg && avg !== 0) pctDiff = (raw - avg) / Math.abs(avg);
      const bar = Math.max(0, Math.min(100, 50 + pctDiff * 50));

      // Color class based on whether delta is positive/negative.
      // (We use existing pctl classes so it inherits your palette.)
      let deltaClass = 'pctl-average';
      if (!Number.isFinite(delta)) deltaClass = 'pctl-average';
      else if (delta >= 0) deltaClass = 'pctl-high';
      else deltaClass = 'pctl-low';

      const rawText = hasRaw ? `${fmt(raw, r.decimals)}${r.unit}` : '-';
      const avgText = hasAvg ? `${fmt(avg, r.decimals)}${r.unit}` : '-';
      const deltaText = Number.isFinite(delta) ? `${sign(delta)}${fmt(delta, r.decimals)}${r.unit}` : '-';

      return `
        <div class="poscomp-row">
          <div class="poscomp-top">
            <div class="poscomp-label">${r.label}</div>
            <div class="poscomp-values">
              <span class="poscomp-raw">${rawText}</span>
              <span class="poscomp-avg">avg ${avgText}</span>
              <span class="poscomp-delta ${deltaClass}">${deltaText}</span>
            </div>
          </div>
          <div class="poscomp-bar">
            <div class="poscomp-bar-mid"></div>
            <div class="poscomp-bar-fill ${deltaClass}" style="width:${bar}%;"></div>
          </div>
        </div>
      `;
    }).join('');

    container.innerHTML = `
      <div class="poscomp">
        <style>
          .poscomp-header{margin-bottom:10px}
          .poscomp-title{font-weight:800;font-size:14px}
          .poscomp-sub{font-size:12px;opacity:.75;margin-top:2px}
          .poscomp-row{margin:10px 0}
          .poscomp-top{display:flex;justify-content:space-between;gap:12px;align-items:baseline}
          .poscomp-label{font-weight:700;font-size:12px;opacity:.9}
          .poscomp-values{display:flex;gap:10px;flex-wrap:wrap;font-size:12px;justify-content:flex-end;text-align:right}
          .poscomp-raw{font-weight:700;opacity:.9}
          .poscomp-avg{opacity:.7}
          .poscomp-delta{font-weight:800}
          .poscomp-bar{position:relative;height:8px;background:rgba(0,0,0,0.08);border-radius:999px;overflow:hidden;margin-top:6px}
          .poscomp-bar-mid{position:absolute;left:50%;top:0;bottom:0;width:2px;background:rgba(0,0,0,0.18)}
          .poscomp-bar-fill{height:100%;border-radius:999px}
          .poscomp-foot{margin-top:10px;font-size:11px;opacity:.7}
        </style>
        <div class="poscomp-header">
          <div class="poscomp-title">Vs Position Average${nText}</div>
          <div class="poscomp-sub">Raw output compared to the average ${config?.name || 'player'} at ${pos}.</div>
        </div>

        <div class="poscomp-body">
          ${rowHtml}
        </div>

        <div class="poscomp-foot">
          <span class="muted">Bar center = position average. Right = above average, left = below average.</span>
        </div>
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
  // TIER 1 & 2 ENHANCED ANALYTICS
  // ==========================================================================

  // --------------------------------------------------------------------------
  // Position Ranking
  // --------------------------------------------------------------------------
  function renderPositionRanking(player, config) {
    const container = document.getElementById('drawerPositionRanking');
    if (!container) return;

    const pos = player.Pos || 'M';
    const d1Score = player.D1_Score;

    if (!Number.isFinite(d1Score)) {
      container.innerHTML = '<p class="muted">Ranking data unavailable</p>';
      return;
    }

    // Calculate position rank
    const positionPlayers = state.allPlayers.filter(p => p.Pos === pos && Number.isFinite(p.D1_Score));
    positionPlayers.sort((a, b) => b.D1_Score - a.D1_Score);

    const rank = positionPlayers.findIndex(p => p.Name === player.Name && p.Team === player.Team) + 1;
    const total = positionPlayers.length;
    const percentile = total > 0 ? Math.round((1 - (rank / total)) * 100) : 0;

    // League-wide rank
    const allPlayers = state.allPlayers.filter(p => Number.isFinite(p.D1_Score));
    allPlayers.sort((a, b) => b.D1_Score - a.D1_Score);
    const leagueRank = allPlayers.findIndex(p => p.Name === player.Name && p.Team === player.Team) + 1;
    const leagueTotal = allPlayers.length;

    container.innerHTML = `
      <div class="ranking-grid">
        <div class="ranking-card primary">
          <div class="ranking-label">Position Rank</div>
          <div class="ranking-value">#${rank}</div>
          <div class="ranking-context">of ${total} ${config?.name || pos}s</div>
          <div class="ranking-percentile">${percentile}th percentile</div>
        </div>
        
        <div class="ranking-card">
          <div class="ranking-label">League Rank</div>
          <div class="ranking-value">#${leagueRank}</div>
          <div class="ranking-context">of ${leagueTotal} players</div>
        </div>
      </div>
    `;
  }

  // --------------------------------------------------------------------------
  // Team Production %
  // --------------------------------------------------------------------------
  function renderTeamProduction(player) {
    const container = document.getElementById('drawerTeamProduction');
    if (!container) return;

    const team = player.Team;
    if (!team) {
      container.innerHTML = '<p class="muted">Team data unavailable</p>';
      return;
    }

    // Calculate team totals
    const teammates = state.allPlayers.filter(p => p.Team === team);
    const teamTotals = {
      G: teammates.reduce((sum, p) => sum + (Number(p.G) || 0), 0),
      A: teammates.reduce((sum, p) => sum + (Number(p.A) || 0), 0),
      P: teammates.reduce((sum, p) => sum + (Number(p.P) || 0), 0),
      GB: teammates.reduce((sum, p) => sum + (Number(p.GB) || 0), 0)
    };

    const playerStats = {
      G: Number(player.G) || 0,
      A: Number(player.A) || 0,
      P: Number(player.P) || 0,
      GB: Number(player.GB) || 0
    };

    const percentages = {
      G: teamTotals.G > 0 ? (playerStats.G / teamTotals.G * 100) : 0,
      A: teamTotals.A > 0 ? (playerStats.A / teamTotals.A * 100) : 0,
      P: teamTotals.P > 0 ? (playerStats.P / teamTotals.P * 100) : 0,
      GB: teamTotals.GB > 0 ? (playerStats.GB / teamTotals.GB * 100) : 0
    };

    container.innerHTML = `
      <div class="team-production-header">
        <strong>${team}</strong> Team Production Share
      </div>
      <div class="production-bars">
        ${renderProductionBar('Points', percentages.P, playerStats.P, teamTotals.P)}
        ${renderProductionBar('Goals', percentages.G, playerStats.G, teamTotals.G)}
        ${renderProductionBar('Assists', percentages.A, playerStats.A, teamTotals.A)}
        ${renderProductionBar('Ground Balls', percentages.GB, playerStats.GB, teamTotals.GB)}
      </div>
    `;
  }

  function renderProductionBar(label, percentage, playerStat, teamTotal) {
    const pct = percentage.toFixed(1);
    const barWidth = Math.min(100, percentage);
    const isHigh = percentage >= 20;

    return `
      <div class="production-bar-row">
        <div class="production-label">${label}</div>
        <div class="production-bar-container">
          <div class="production-bar-fill ${isHigh ? 'high' : ''}" style="width: ${barWidth}%"></div>
        </div>
        <div class="production-stats">
          <span class="production-pct">${pct}%</span>
          <span class="production-detail">(${playerStat}/${teamTotal})</span>
        </div>
      </div>
    `;
  }

  // --------------------------------------------------------------------------
  // Stat Comparison Table
  // --------------------------------------------------------------------------
  function renderStatComparisonTable(player, config) {
    const container = document.getElementById('drawerStatComparison');
    if (!container) return;

    const pos = player.Pos || 'M';
    const posAvg = state.posAverages[pos];

    // League averages
    const leagueAvg = {
      PPG: state.allPlayers.reduce((sum, p) => sum + (Number(p.PPG) || 0), 0) / state.allPlayers.length,
      GPG: state.allPlayers.reduce((sum, p) => sum + (Number(p.GPG) || 0), 0) / state.allPlayers.length,
      APG: state.allPlayers.reduce((sum, p) => sum + (Number(p.APG) || 0), 0) / state.allPlayers.length,
      GBPG: state.allPlayers.reduce((sum, p) => sum + (Number(p.GBPG) || 0), 0) / state.allPlayers.length
    };

    const stats = ['PPG', 'GPG', 'APG', 'GBPG'];
    const rows = stats.map(stat => {
      const playerVal = Number(player[stat]) || 0;
      const posVal = posAvg?.[stat] || 0;
      const leagueVal = leagueAvg[stat] || 0;

      const vsPosClass = playerVal > posVal * 1.1 ? 'above' : playerVal < posVal * 0.9 ? 'below' : 'average';
      const vsLeagueClass = playerVal > leagueVal * 1.1 ? 'above' : playerVal < leagueVal * 0.9 ? 'below' : 'average';

      return `
        <tr>
          <td class="stat-name">${stat}</td>
          <td class="stat-value player-stat">${playerVal.toFixed(2)}</td>
          <td class="stat-value ${vsPosClass}">${posVal.toFixed(2)}</td>
          <td class="stat-value ${vsLeagueClass}">${leagueVal.toFixed(2)}</td>
        </tr>
      `;
    }).join('');

    container.innerHTML = `
      <table class="comparison-table">
        <thead>
          <tr>
            <th>Stat</th>
            <th>Player</th>
            <th>${config?.name || pos} Avg</th>
            <th>League Avg</th>
          </tr>
        </thead>
        <tbody>
          ${rows}
        </tbody>
      </table>
      <div class="comparison-legend">
        <span class="legend-item"><span class="dot above"></span> Above Average</span>
        <span class="legend-item"><span class="dot average"></span> Average</span>
        <span class="legend-item"><span class="dot below"></span> Below Average</span>
      </div>
    `;
  }

  // --------------------------------------------------------------------------
  // Similar Players
  // --------------------------------------------------------------------------
  function renderSimilarPlayers(player) {
    const container = document.getElementById('drawerSimilarPlayers');
    if (!container) return;

    const pos = player.Pos;
    const d1Score = player.D1_Score;

    if (!Number.isFinite(d1Score)) {
      container.innerHTML = '<p class="muted">Similar players data unavailable</p>';
      return;
    }

    // Find similar players (same position, similar D1 Score, different player)
    const candidates = state.allPlayers.filter(p =>
      p.Pos === pos &&
      Number.isFinite(p.D1_Score) &&
      !(p.Name === player.Name && p.Team === player.Team)
    );

    // Calculate similarity score based on D1 Score and stat profile
    const similarities = candidates.map(p => {
      const scoreDiff = Math.abs(p.D1_Score - d1Score);
      const ppgDiff = Math.abs((p.PPG || 0) - (player.PPG || 0));
      const gpgDiff = Math.abs((p.GPG || 0) - (player.GPG || 0));
      const apgDiff = Math.abs((p.APG || 0) - (player.APG || 0));
      const gbpgDiff = Math.abs((p.GBPG || 0) - (player.GBPG || 0));

      const similarity = 100 - (scoreDiff + ppgDiff * 5 + gpgDiff * 5 + apgDiff * 5 + gbpgDiff * 2);

      return { player: p, similarity };
    });

    // Get top 5 most similar
    similarities.sort((a, b) => b.similarity - a.similarity);
    const topSimilar = similarities.slice(0, 5);

    if (topSimilar.length === 0) {
      container.innerHTML = '<p class="muted">No similar players found</p>';
      return;
    }

    const playersHtml = topSimilar.map((item, index) => {
      const p = item.player;
      const tierClass = tierLabelToClass(p.D1_Tier || '');

      return `
        <div class="similar-player-card" data-player-index="${state.allPlayers.indexOf(p)}">
          <div class="similar-rank">${index + 1}</div>
          <div class="similar-info">
            <div class="similar-name">${p.Name}</div>
            <div class="similar-meta">${p.Team} | ${p.Pos}</div>
          </div>
          <div class="similar-stats">
            <div class="similar-score">D1: ${(p.D1_Score || 0).toFixed(1)}</div>
            <span class="tier-badge tier-${tierClass} small">${p.D1_Tier || '-'}</span>
          </div>
        </div>
      `;
    }).join('');

    container.innerHTML = `
      <div class="similar-players-header">
        Players with similar profiles at ${pos}
      </div>
      <div class="similar-players-list">
        ${playersHtml}
      </div>
    `;

    // Add click handlers to similar player cards
    container.querySelectorAll('.similar-player-card').forEach(card => {
      card.addEventListener('click', () => {
        const playerIndex = parseInt(card.dataset.playerIndex);
        const similarPlayer = state.allPlayers[playerIndex];
        if (similarPlayer) {
          openPlayerDrawer(similarPlayer);
        }
      });
    });
  }

  // ==========================================================================
  // Export Player PDF
  // ==========================================================================
  function exportPlayerPdf() {
    if (!state.currentPlayer || !window.jspdf) return;

    const { jsPDF } = window.jspdf;
    const p = state.currentPlayer;
    const pos = p.Pos || '-';
    const config = POSITION_CONFIGS[pos] || POSITION_CONFIGS['M'];

    // Create PDF (letter size)
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'pt',
      format: 'letter'
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const margin = 50;
    let y = 50;

    // Colors
    const green = [24, 69, 59];
    const gray = [100, 100, 100];
    const black = [30, 30, 30];

    // Helper functions
    const drawLine = (yPos) => {
      doc.setDrawColor(220, 220, 220);
      doc.setLineWidth(1);
      doc.line(margin, yPos, pageWidth - margin, yPos);
    };

    const addSection = (title, yPos) => {
      doc.setFontSize(11);
      doc.setTextColor(...green);
      doc.setFont('helvetica', 'bold');
      doc.text(title, margin, yPos);
      return yPos + 20;
    };

    // === HEADER ===
    doc.setFontSize(28);
    doc.setTextColor(...black);
    doc.setFont('helvetica', 'bold');
    doc.text(p.Name || 'Unknown Player', margin, y);
    y += 28;

    doc.setFontSize(14);
    doc.setTextColor(...gray);
    doc.setFont('helvetica', 'normal');
    doc.text(`${p.Team || '-'} | ${config.name} (${pos})`, margin, y);
    y += 35;

    drawLine(y);
    y += 25;

    // === D1 PROSPECT SCORE ===
    doc.setFontSize(12);
    doc.setTextColor(...gray);
    doc.setFont('helvetica', 'normal');
    doc.text('D1 PROSPECT SCORE', margin, y);
    y += 22;

    doc.setFontSize(48);
    doc.setTextColor(...green);
    doc.setFont('helvetica', 'bold');
    doc.text(p.D1_Score?.toFixed(1) || '-', margin, y);

    // Tier badge next to score
    const tierText = p.D1_Tier || '-';
    doc.setFontSize(14);
    doc.setTextColor(...gray);
    doc.setFont('helvetica', 'normal');
    doc.text(tierText, margin + 80, y - 15);

    y += 35;
    drawLine(y);
    y += 30;

    // === SEASON STATS ===
    y = addSection(`SEASON STATS (${p.GP || 0} Games Played)`, y);

    const seasonStats = [
      ['Goals', p.G || 0],
      ['Assists', p.A || 0],
      ['Points', p.P || 0],
      ['Ground Balls', p.GB || 0]
    ];

    if (pos === 'FOS' || (p.FOW && p.FOW > 0)) {
      seasonStats.push(['Faceoffs Won', p.FOW || 0]);
      seasonStats.push(['Faceoff %', (p.FO_Pct?.toFixed(1) || '-') + '%']);
    }

    doc.setFontSize(11);
    doc.setFont('helvetica', 'normal');

    const colWidth = (pageWidth - margin * 2) / 2;
    seasonStats.forEach((stat, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const xPos = margin + col * colWidth;
      const yPos = y + row * 22;

      doc.setTextColor(...gray);
      doc.text(stat[0] + ':', xPos, yPos);
      doc.setTextColor(...black);
      doc.setFont('helvetica', 'bold');
      doc.text(String(stat[1]), xPos + 100, yPos);
      doc.setFont('helvetica', 'normal');
    });

    y += Math.ceil(seasonStats.length / 2) * 22 + 20;
    drawLine(y);
    y += 30;

    // === PER GAME STATS ===
    y = addSection('PER GAME AVERAGES', y);

    const perGameStats = [
      ['Points/Game', p.PPG?.toFixed(2) || '-'],
      ['Goals/Game', p.GPG?.toFixed(2) || '-'],
      ['Assists/Game', p.APG?.toFixed(2) || '-'],
      ['Ground Balls/Game', p.GBPG?.toFixed(2) || '-']
    ];

    perGameStats.forEach((stat, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const xPos = margin + col * colWidth;
      const yPos = y + row * 22;

      doc.setTextColor(...gray);
      doc.setFont('helvetica', 'normal');
      doc.text(stat[0] + ':', xPos, yPos);
      doc.setTextColor(...black);
      doc.setFont('helvetica', 'bold');
      doc.text(String(stat[1]), xPos + 120, yPos);
    });

    y += Math.ceil(perGameStats.length / 2) * 22 + 20;
    drawLine(y);
    y += 30;

    // === PERCENTILE RANKINGS ===
    const ppgPctl = p.PPG_PosPctl || p.PPG_Pctl;
    const gpgPctl = p.GPG_PosPctl || p.GPG_Pctl;
    const apgPctl = p.APG_PosPctl || p.APG_Pctl;
    const gbpgPctl = p.GBPG_PosPctl || p.GBPG_Pctl;

    if (ppgPctl || gpgPctl || apgPctl || gbpgPctl) {
      y = addSection('POSITION PERCENTILES', y);

      const pctlStats = [];
      if (ppgPctl) pctlStats.push(['Points/Game', `${ppgPctl.toFixed(0)}th`]);
      if (gpgPctl) pctlStats.push(['Goals/Game', `${gpgPctl.toFixed(0)}th`]);
      if (apgPctl) pctlStats.push(['Assists/Game', `${apgPctl.toFixed(0)}th`]);
      if (gbpgPctl) pctlStats.push(['Ground Balls/Game', `${gbpgPctl.toFixed(0)}th`]);

      pctlStats.forEach((stat, i) => {
        const col = i % 2;
        const row = Math.floor(i / 2);
        const xPos = margin + col * colWidth;
        const yPos = y + row * 22;

        doc.setTextColor(...gray);
        doc.setFont('helvetica', 'normal');
        doc.text(stat[0] + ':', xPos, yPos);
        doc.setTextColor(...green);
        doc.setFont('helvetica', 'bold');
        doc.text(stat[1], xPos + 120, yPos);
      });

      y += Math.ceil(pctlStats.length / 2) * 22 + 20;
    }

    // === FOOTER ===
    const footerY = doc.internal.pageSize.getHeight() - 40;
    doc.setFontSize(9);
    doc.setTextColor(150, 150, 150);
    doc.setFont('helvetica', 'normal');
    doc.text('Generated by CrosseIQ D1 Prospect Finder', margin, footerY);
    doc.text(new Date().toLocaleDateString(), pageWidth - margin - 60, footerY);

    // Save the PDF
    const fileName = `${(p.Name || 'player').replace(/\s+/g, '_')}_scouting_report.pdf`;
    doc.save(fileName);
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
  // Player Navigation
  // ==========================================================================
  function navigateToPlayer(direction) {
    if (!state.currentPlayer) return;

    const currentIndex = state.filteredPlayers.findIndex(
      p => p.Name === state.currentPlayer.Name && p.Team === state.currentPlayer.Team
    );

    if (currentIndex === -1) return;

    const newIndex = direction === 'next' ? currentIndex + 1 : currentIndex - 1;

    if (newIndex >= 0 && newIndex < state.filteredPlayers.length) {
      const nextPlayer = state.filteredPlayers[newIndex];
      openPlayerDrawer(nextPlayer);
    }

    // Update button states
    updateNavigationButtons();
  }

  function updateNavigationButtons() {
    if (!state.currentPlayer || !elements.prevPlayer || !elements.nextPlayer) return;

    const currentIndex = state.filteredPlayers.findIndex(
      p => p.Name === state.currentPlayer.Name && p.Team === state.currentPlayer.Team
    );

    if (currentIndex === -1) return;

    elements.prevPlayer.disabled = currentIndex <= 0;
    elements.nextPlayer.disabled = currentIndex >= state.filteredPlayers.length - 1;
  }

  // ==========================================================================
  // Keyboard Handling
  // ==========================================================================
  function handleKeyDown(e) {
    // Ignore if typing in input/textarea
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

    if (e.key === 'Escape') {
      if (elements.advancedFiltersModal?.classList.contains('open')) {
        closeAdvancedFiltersModal();
      } else if (elements.playerDrawer?.classList.contains('open')) {
        closePlayerDrawer();
      }
    }

    // Arrow key navigation in player drawer
    if (elements.playerDrawer?.classList.contains('open')) {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        navigateToPlayer('prev');
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        navigateToPlayer('next');
      }
    }
  }

  // ==========================================================================
  // Utilities
  // ==========================================================================
  function debounce(fn, delay) {
    let timeoutId;
    return function (...args) {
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
