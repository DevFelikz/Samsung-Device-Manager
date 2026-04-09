/**
 * Samsung Device Manager — Frontend v2
 * With hidden features, system monitor, file browser, and more.
 */

const API = 'http://localhost:3001';

async function api(endpoint, options = {}) {
  try {
    const res = await fetch(`${API}${endpoint}`, {
      headers: { 'Content-Type': 'application/json' },
      ...options,
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
    if (endpoint === '/api/screenshot') return res;
    return await res.json();
  } catch (err) {
    return { error: `Connection failed: ${err.message}. Is the server running?` };
  }
}

// ─── State ───────────────────────────────

const state = {
  connected: false,
  device: null,
  bloatware: [],
  selectedBloat: new Set(),
  tweaks: [],
  packages: [],
  activeTab: 'device',
  activeFilter: 'all',
  terminalHistory: [],
  historyIndex: -1,
  currentFilePath: '/sdcard',
};

// ─── Tab Navigation ──────────────────────

function initTabs() {
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });
}

function switchTab(tab) {
  state.activeTab = tab;
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  document.querySelector(`[data-tab="${tab}"]`)?.classList.add('active');
  document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
  document.getElementById(`panel-${tab}`)?.classList.add('active');

  const loaders = {
    device: loadDeviceInfo,
    bloatware: loadBloatware,
    tweaks: loadTweaks,
    hidden: loadHiddenFeatures,
    monitor: loadMonitor,
    files: () => loadFiles(state.currentFilePath),
    apps: loadApps,
    decompiler: loadDecompiler,
  };
  loaders[tab]?.();
}

// ─── Refresh & Screenshot ────────────────

function initRefresh() {
  document.getElementById('refreshBtn').addEventListener('click', () => { switchTab(state.activeTab); toast('Refreshing...', 'info'); });
  document.getElementById('screenshotBtn').addEventListener('click', takeScreenshot);
  document.getElementById('closeScreenshot')?.addEventListener('click', () => document.getElementById('screenshotOverlay').classList.remove('visible'));
  document.getElementById('screenshotOverlay')?.addEventListener('click', (e) => { if (e.target === e.currentTarget) e.currentTarget.classList.remove('visible'); });
}

async function takeScreenshot() {
  toast('📸 Capturing screenshot...', 'info');
  try {
    const res = await fetch(`${API}/api/screenshot`);
    if (!res.ok) throw new Error('Failed');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    document.getElementById('screenshotImg').src = url;
    document.getElementById('screenshotOverlay').classList.add('visible');
  } catch { toast('Failed to capture screenshot', 'error'); }
}

// ─── Device Info ─────────────────────────

async function loadDeviceInfo() {
  show('deviceLoading'); hide('deviceGrid');
  const data = await api('/api/device');
  hide('deviceLoading');

  if (!data.connected) {
    const grid = document.getElementById('deviceGrid');
    grid.style.display = 'block';
    grid.innerHTML = `
      <div class="no-device">
        <div class="no-device-icon">📱</div>
        <h3>No Device Connected</h3>
        <p>${data.error || 'Connect your Samsung device via USB with USB Debugging enabled.'}</p>
        <div class="setup-steps">
          <div class="setup-step"><span class="step-number">1</span><span>Go to <strong>Settings → About Phone</strong> and tap <strong>Build Number</strong> 7 times</span></div>
          <div class="setup-step"><span class="step-number">2</span><span>Go to <strong>Settings → Developer Options</strong> and enable <strong>USB Debugging</strong></span></div>
          <div class="setup-step"><span class="step-number">3</span><span>Connect your phone via USB and tap <strong>Allow</strong> on the prompt</span></div>
          <div class="setup-step"><span class="step-number">4</span><span>Click <strong>Refresh</strong> to detect your device</span></div>
        </div>
      </div>`;
    updateConnectionStatus(false);
    return;
  }

  state.connected = true; state.device = data;
  updateConnectionStatus(true);

  const bl = parseInt(data.battery?.level || 0);
  const bc = bl > 50 ? 'var(--accent-green)' : bl > 20 ? 'var(--accent-orange)' : 'var(--accent-red)';
  const bt = data.battery?.temperature ? (parseInt(data.battery.temperature) / 10).toFixed(1) + '°C' : 'N/A';
  const sp = data.storage?.percent?.replace('%', '') || 0;

  const grid = document.getElementById('deviceGrid');
  grid.style.display = 'grid';
  grid.innerHTML = `
    <div class="device-card hero">
      <div class="hero-icon">📱</div>
      <div class="hero-info">
        <h2>${data.brand} ${data.model}</h2>
        <p style="color:var(--text-secondary);font-size:0.82rem;">Android ${data.androidVersion} • SDK ${data.sdkVersion}</p>
        <div class="hero-meta">
          <span class="hero-meta-item">🔐 ${data.serial}</span>
          <span class="hero-meta-item">🛡️ ${data.securityPatch}</span>
          <span class="hero-meta-item">📐 ${data.display}</span>
        </div>
      </div>
    </div>
    <div class="device-card">
      <div class="card-icon">🔋</div><div class="card-label">Battery</div>
      <div class="card-value">${bl}%</div>
      <div class="battery-visual"><div class="battery-fill" style="width:${bl}%;background:${bc};"></div></div>
      <p style="color:var(--text-muted);font-size:0.7rem;margin-top:5px;">${data.battery?.status||'?'} • ${bt}</p>
    </div>
    <div class="device-card">
      <div class="card-icon">💾</div><div class="card-label">Storage</div>
      <div class="card-value">${sp}% used</div>
      <div class="storage-bar"><div class="storage-fill" style="width:${sp}%;"></div></div>
      <p style="color:var(--text-muted);font-size:0.7rem;margin-top:5px;">${data.storage?.used||'?'} / ${data.storage?.total||'?'}</p>
    </div>
    <div class="device-card"><div class="card-icon">🧠</div><div class="card-label">Memory</div><div class="card-value small">${data.totalMemory}</div></div>
    <div class="device-card"><div class="card-icon">🏗️</div><div class="card-label">Build</div><div class="card-value small">${data.buildId}</div></div>
    <div class="device-card"><div class="card-icon">🛡️</div><div class="card-label">Security</div><div class="card-value small">${data.securityPatch}</div></div>
  `;
  document.getElementById('deviceSubtitle').textContent = `${data.brand} ${data.model} • Android ${data.androidVersion}`;
}

// ─── Bloatware Scanner ───────────────────

async function loadBloatware() {
  show('bloatLoading'); hide('bloatwareList');
  const data = await api('/api/packages/bloatware');
  hide('bloatLoading');

  if (data.error) { showEl('bloatwareList', `<div class="no-device"><p>⚠️ ${data.error}</p></div>`); return; }

  state.bloatware = data.bloatware || [];
  state.selectedBloat.clear();

  const filterBar = document.getElementById('bloatFilterBar');
  const cats = ['all', ...Object.keys(data.categories || {})];
  filterBar.innerHTML = cats.map(c =>
    `<button class="filter-chip ${c === 'all' ? 'active' : ''}" data-filter="${c}">${c === 'all' ? '🔍 All' : c} ${c !== 'all' ? `(${data.categories[c].length})` : `(${data.total})`}</button>`
  ).join('');
  filterBar.querySelectorAll('.filter-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      state.activeFilter = chip.dataset.filter;
      filterBar.querySelectorAll('.filter-chip').forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      renderBloatwareList();
    });
  });
  renderBloatwareList();
  updateBulkButton();
}

function renderBloatwareList() {
  const list = document.getElementById('bloatwareList');
  const filtered = state.activeFilter === 'all' ? state.bloatware : state.bloatware.filter(b => b.category === state.activeFilter);
  list.style.display = 'flex';
  list.innerHTML = filtered.map(b => `
    <div class="bloat-item ${state.selectedBloat.has(b.pkg) ? 'selected' : ''} ${b.disabled ? 'removed' : ''}" data-pkg="${b.pkg}">
      <div class="bloat-checkbox"></div>
      <div class="bloat-info">
        <div class="bloat-name">${b.name}</div>
        <div class="bloat-pkg">${b.pkg}</div>
        <div class="bloat-desc">${b.desc}</div>
      </div>
      <div class="bloat-badges">
        <span class="badge badge-${b.safety}">${b.safety}</span>
        <span class="badge badge-category">${b.category}</span>
      </div>
      <div class="bloat-actions">
        ${b.disabled
          ? `<button class="btn btn-xs btn-success" onclick="event.stopPropagation();reinstallPkg('${b.pkg}')">Reinstall</button>`
          : `<button class="btn btn-xs btn-danger" onclick="event.stopPropagation();removePkg('${b.pkg}','${b.name}')">Remove</button>`}
      </div>
    </div>`).join('');

  list.querySelectorAll('.bloat-item:not(.removed)').forEach(item => {
    item.addEventListener('click', (e) => {
      if (e.target.closest('.bloat-actions')) return;
      const pkg = item.dataset.pkg;
      state.selectedBloat.has(pkg) ? state.selectedBloat.delete(pkg) : state.selectedBloat.add(pkg);
      item.classList.toggle('selected');
      updateBulkButton();
    });
  });
}

function updateBulkButton() {
  document.getElementById('selectedCount').textContent = state.selectedBloat.size;
  document.getElementById('bulkRemoveBtn').disabled = state.selectedBloat.size === 0;
}

document.getElementById('selectAllBloat')?.addEventListener('click', () => {
  state.selectedBloat.clear();
  state.bloatware.filter(b => b.safety === 'safe' && !b.disabled).forEach(b => state.selectedBloat.add(b.pkg));
  renderBloatwareList(); updateBulkButton();
});

document.getElementById('bulkRemoveBtn')?.addEventListener('click', () => {
  const c = state.selectedBloat.size;
  showModal('⚠️ Bulk Remove Bloatware',
    `<p>Remove <strong>${c}</strong> packages? Reversible via factory reset.</p>`,
    [{ text: 'Cancel', class: 'btn btn-ghost', action: closeModal },
     { text: `Remove ${c}`, class: 'btn btn-danger', action: bulkRemove }]);
});

async function bulkRemove() {
  closeModal();
  const pkgs = [...state.selectedBloat];
  toast(`Removing ${pkgs.length} packages...`, 'info');
  const r = await api('/api/packages/bulk-uninstall', { method: 'POST', body: { packages: pkgs } });
  r.error ? toast(`Error: ${r.error}`, 'error') : toast(`✅ Removed ${r.succeeded}/${pkgs.length}`, 'success');
  state.selectedBloat.clear(); loadBloatware();
}

window.removePkg = async (pkg, name) => {
  const r = await api('/api/packages/uninstall', { method: 'POST', body: { package: pkg } });
  r.error ? toast(`Error: ${r.error}`, 'error') : toast(`✅ ${name || pkg} removed`, 'success');
  if (state.activeTab === 'bloatware') loadBloatware(); else if (state.activeTab === 'apps') loadApps();
};

window.reinstallPkg = async (pkg) => {
  const r = await api('/api/packages/reinstall', { method: 'POST', body: { package: pkg } });
  r.error ? toast(`Error: ${r.error}`, 'error') : toast(`✅ ${pkg} reinstalled`, 'success');
  loadBloatware();
};

// ─── Tweaks ──────────────────────────────

async function loadTweaks() {
  show('tweaksLoading'); hide('tweaksGrid');
  const data = await api('/api/tweaks');
  hide('tweaksLoading');
  if (data.error) { showEl('tweaksGrid', `<div class="no-device"><p>⚠️ ${data.error}</p></div>`); return; }
  renderToggleGrid('tweaksGrid', data.categories || {});
}

// ─── Hidden Features ─────────────────────

async function loadHiddenFeatures() {
  show('hiddenLoading'); hide('hiddenGrid');

  // Load secret codes
  const codesData = await api('/api/secret-codes');
  const codesContent = document.getElementById('secretCodesContent');
  if (codesData.codes) {
    codesContent.innerHTML = `<div class="code-grid">${codesData.codes.map(c => `
      <div class="code-item">
        <span class="code-value">${c.code}</span>
        <div>
          <div class="code-name">${c.name}</div>
          <div class="code-desc">${c.desc}</div>
        </div>
      </div>`).join('')}</div>`;
  }

  // Load boot options
  const bootData = await api('/api/boot-modes');
  const bootContent = document.getElementById('bootOptionsContent');
  if (bootData.modes) {
    bootContent.innerHTML = `<div class="boot-grid">${bootData.modes.map(m => `
      <div class="boot-item ${m.danger ? 'danger' : ''}" onclick="bootDevice('${m.id}','${m.name}',${m.danger})">
        <div class="boot-item-icon">${m.icon}</div>
        <div class="boot-item-name">${m.name}</div>
        <div class="boot-item-desc">${m.desc}</div>
      </div>`).join('')}</div>`;
  }

  // Toggle banners
  document.getElementById('toggleSecretCodes')?.addEventListener('click', () => {
    const el = document.getElementById('secretCodesContent');
    el.style.display = el.style.display === 'none' ? 'block' : 'none';
  });
  document.getElementById('toggleBootOptions')?.addEventListener('click', () => {
    const el = document.getElementById('bootOptionsContent');
    el.style.display = el.style.display === 'none' ? 'block' : 'none';
  });

  // Load hidden toggles
  const data = await api('/api/hidden-features');
  hide('hiddenLoading');
  if (data.error) { showEl('hiddenGrid', `<div class="no-device"><p>⚠️ ${data.error}</p></div>`); return; }
  renderToggleGrid('hiddenGrid', data.categories || {});
}

window.bootDevice = (id, name, danger) => {
  if (danger) {
    showModal(`⚠️ Boot into ${name}?`,
      `<p>This will reboot your device into <strong>${name}</strong>. Make sure you know what you're doing.</p>`,
      [{ text: 'Cancel', class: 'btn btn-ghost', action: closeModal },
       { text: `Reboot`, class: 'btn btn-danger', action: async () => { closeModal(); const r = await api('/api/reboot', { method: 'POST', body: { mode: id } }); r.error ? toast(`Error: ${r.error}`, 'error') : toast(`🔄 ${r.message}`, 'success'); } }]);
  } else {
    api('/api/reboot', { method: 'POST', body: { mode: id } }).then(r => r.error ? toast(`Error: ${r.error}`, 'error') : toast(`🔄 ${r.message}`, 'success'));
  }
};

// ─── Shared Toggle Grid Renderer ─────────

function renderToggleGrid(gridId, categories) {
  const grid = document.getElementById(gridId);
  grid.style.display = 'flex';
  grid.innerHTML = Object.entries(categories).map(([catName, items]) => `
    <div class="tweak-category">
      <div class="tweak-category-title">${catName}</div>
      ${items.map(t => `
        <div class="tweak-card ${t.active ? 'active' : ''}" id="tweak-${t.id}">
          <div class="tweak-icon">${t.icon}</div>
          <div class="tweak-info"><div class="tweak-name">${t.name}</div><div class="tweak-desc">${t.desc}</div></div>
          <label class="toggle" id="toggle-${t.id}">
            <input type="checkbox" ${t.active ? 'checked' : ''} data-tweak-id="${t.id}" />
            <span class="toggle-slider"></span>
          </label>
        </div>`).join('')}
    </div>`).join('');

  grid.querySelectorAll('input[data-tweak-id]').forEach(input => {
    input.addEventListener('change', async (e) => {
      const id = e.target.dataset.tweakId;
      const revert = !e.target.checked;
      const toggle = document.getElementById(`toggle-${id}`);
      toggle.classList.add('loading');
      const r = await api('/api/tweaks/apply', { method: 'POST', body: { id, revert } });
      toggle.classList.remove('loading');
      if (r.error) { toast(`Error: ${r.error}`, 'error'); e.target.checked = !e.target.checked; }
      else {
        toast(`${revert ? '↩️ Reverted' : '✅ Applied'}: ${id.replace(/_/g, ' ')}`, r.success ? 'success' : 'warning');
        document.getElementById(`tweak-${id}`)?.classList.toggle('active', e.target.checked);
      }
    });
  });
}

// ─── System Monitor ──────────────────────

async function loadMonitor() {
  const [monData, wifiData, procData, logData] = await Promise.all([
    api('/api/monitor'),
    api('/api/wifi'),
    api('/api/processes'),
    api('/api/logcat?lines=40&level=' + (document.getElementById('logFilter')?.value || 'I')),
  ]);

  if (!monData.error) {
    setVal('monCpuVal', monData.cpu.usage + '%');
    setBar('monCpuBar', monData.cpu.usage);
    setVal('monCpuTemp', `🌡️ ${monData.cpu.temp}°C`);
    setVal('monMemVal', monData.memory.percent + '%');
    setBar('monMemBar', monData.memory.percent);
    setVal('monMemInfo', `${monData.memory.used} / ${monData.memory.total}`);
    setVal('monBatVal', monData.battery.level + '%');
    setBar('monBatBar', monData.battery.level);
    setVal('monBatInfo', `${monData.battery.status} • ${monData.battery.temperature}°C • ${monData.battery.voltage} • ${monData.battery.health}`);
    setVal('monNetVal', `↓ ${monData.network.rx}`);
    setVal('monNetInfo', `↑ ${monData.network.tx} • ${monData.uptime}`);
  }

  // WiFi
  if (!wifiData.error) {
    const wg = document.getElementById('wifiInfoGrid');
    wg.innerHTML = [
      { l: 'SSID', v: wifiData.ssid },
      { l: 'Signal', v: wifiData.rssi },
      { l: 'Speed', v: wifiData.linkSpeed },
      { l: 'IP Address', v: wifiData.ip },
      { l: 'MAC', v: wifiData.mac },
    ].map(w => `<div class="wifi-item"><div class="wifi-item-label">${w.l}</div><div class="wifi-item-value">${w.v}</div></div>`).join('');
  }

  // Processes
  if (procData.processes) {
    const pl = document.getElementById('processList');
    pl.innerHTML = `<div class="process-item" style="font-weight:700;font-size:0.72rem;color:var(--text-muted);">
      <span class="process-pid">PID</span><span class="process-name">NAME</span><span class="process-cpu">CPU</span><span class="process-mem">MEM</span></div>`
      + procData.processes.map(p => `
      <div class="process-item">
        <span class="process-pid">${p.pid}</span><span class="process-name">${p.name}</span>
        <span class="process-cpu">${p.cpu}%</span><span class="process-mem">${p.mem}%</span>
      </div>`).join('');
  }

  // Logcat
  if (logData.logs) {
    const lc = document.getElementById('logcatOutput');
    lc.innerHTML = logData.logs.map(l => `<div class="log-line ${l.type}">${escapeHtml(l.text)}</div>`).join('');
    lc.scrollTop = lc.scrollHeight;
  }

  document.getElementById('refreshMonitor')?.addEventListener('click', loadMonitor);
  document.getElementById('logFilter')?.addEventListener('change', loadMonitor);
}

// ─── File Browser ────────────────────────

async function loadFiles(path) {
  state.currentFilePath = path;
  // Show browser, hide search results
  document.getElementById('fileBrowserContent').style.display = 'block';
  document.getElementById('fileSearchResults').style.display = 'none';
  show('filesLoading'); hide('filesList');
  document.getElementById('filePath').textContent = path;

  const data = await api(`/api/files?path=${encodeURIComponent(path)}`);
  hide('filesLoading');

  if (data.error) { showEl('filesList', `<div class="no-device"><p>⚠️ ${data.error}</p></div>`); return; }

  const list = document.getElementById('filesList');
  list.style.display = 'flex';
  list.innerHTML = (data.files || []).map(f => {
    const icon = f.isDirectory ? '📁' : getFileIcon(f.name);
    return `
      <div class="file-item" onclick="${f.isDirectory ? `loadFilesNav('${f.path.replace(/'/g, "\\'")}')` : ''}" style="${f.isDirectory ? '' : 'cursor:default'}">
        <div class="file-icon">${icon}</div>
        <div class="file-name ${f.isDirectory ? 'dir' : ''}">${f.name}</div>
        <div class="file-size">${f.size}</div>
      </div>`;
  }).join('');
}

window.loadFilesNav = (path) => loadFiles(path);

document.getElementById('fileGoUp')?.addEventListener('click', () => {
  const parts = state.currentFilePath.split('/').filter(Boolean);
  if (parts.length > 0) parts.pop();
  loadFiles('/' + parts.join('/'));
});

// ─── File Search ─────────────────────────

function initFileSearch() {
  const input = document.getElementById('fileSearchInput');
  const btn = document.getElementById('fileSearchBtn');
  const clearBtn = document.getElementById('fileSearchClear');
  const backBtn = document.getElementById('fileSearchBack');
  let searchMode = 'filename'; // 'filename' or 'content'

  // Mode toggle
  document.querySelectorAll('.search-mode-btn').forEach(modeBtn => {
    modeBtn.addEventListener('click', () => {
      searchMode = modeBtn.dataset.mode;
      document.querySelectorAll('.search-mode-btn').forEach(b => b.classList.remove('active'));
      modeBtn.classList.add('active');
      input.placeholder = searchMode === 'content'
        ? 'Search for text inside files...'
        : 'Search files across device...';
    });
  });

  async function doSearch() {
    const query = input.value.trim();
    if (query.length < 2) { toast('Type at least 2 characters to search', 'warning'); return; }

    const scope = document.getElementById('fileSearchScope').value;

    // Switch to search results view
    document.getElementById('fileBrowserContent').style.display = 'none';
    document.getElementById('fileSearchResults').style.display = 'block';

    // Show loading
    const modeLabel = searchMode === 'content' ? 'inside files' : 'by filename';
    document.getElementById('fileSearchStatus').innerHTML = `<span class="file-search-spinner"></span> Searching ${modeLabel} for "${escapeHtml(query)}" in ${scope}...`;
    document.getElementById('fileSearchList').innerHTML = '';
    clearBtn.style.display = 'block';

    const data = await api(`/api/files/search?q=${encodeURIComponent(query)}&root=${encodeURIComponent(scope)}&limit=100&mode=${searchMode}`);

    if (data.error) {
      document.getElementById('fileSearchStatus').textContent = `⚠️ ${data.error}`;
      return;
    }

    const results = data.results || [];
    const modeDesc = data.mode === 'content' ? 'files containing' : 'results for';
    document.getElementById('fileSearchStatus').textContent = `Found ${results.length} ${modeDesc} "${data.query}"`;

    if (results.length === 0) {
      document.getElementById('fileSearchList').innerHTML = `
        <div class="no-device" style="padding:30px">
          <div class="no-device-icon">${searchMode === 'content' ? '📝' : '🔍'}</div>
          <h3>No ${searchMode === 'content' ? 'matches' : 'files'} found</h3>
          <p>${searchMode === 'content'
            ? 'No files contain this text. Try a different term or search a wider scope.'
            : 'Try a different search term or search scope.'}</p>
        </div>`;
      return;
    }

    if (data.mode === 'content') {
      // Content search results — show file with matching lines
      document.getElementById('fileSearchList').innerHTML = results.map(f => {
        const icon = getFileIcon(f.name);
        const clickAction = `loadFilesNav('${f.directory.replace(/'/g, "\\'")}')`;
        const matchesHtml = (f.matches || []).map(m =>
          `<div class="content-match-line">
            <span class="match-line-num">L${m.lineNum}</span>
            <span class="match-line-text">${highlightMatch(escapeHtml(m.text), data.query)}</span>
          </div>`
        ).join('');
        return `
          <div class="file-item" onclick="${clickAction}" title="Click to navigate to containing folder" style="flex-direction:column;align-items:stretch;cursor:pointer">
            <div style="display:flex;align-items:center;gap:10px">
              <div class="file-icon">${icon}</div>
              <div style="flex:1;min-width:0">
                <div class="file-name">${highlightMatch(f.name, data.query)}</div>
                <div class="search-result-dir">${f.directory}</div>
              </div>
              <div class="file-size">${f.size}</div>
              <span class="badge badge-safe" style="font-size:0.6rem">${f.matchCount} match${f.matchCount !== 1 ? 'es' : ''}</span>
            </div>
            <div class="content-matches">${matchesHtml}</div>
          </div>`;
      }).join('');
    } else {
      // Filename search results
      document.getElementById('fileSearchList').innerHTML = results.map(f => {
        const icon = f.isDirectory ? '📁' : getFileIcon(f.name);
        const clickAction = f.isDirectory
          ? `loadFilesNav('${f.path.replace(/'/g, "\\'")}')`
          : `loadFilesNav('${f.directory.replace(/'/g, "\\'")}')`;
        return `
          <div class="file-item" onclick="${clickAction}" title="Click to navigate to ${f.isDirectory ? 'this folder' : 'containing folder'}">
            <div class="file-icon">${icon}</div>
            <div style="flex:1;min-width:0">
              <div class="file-name ${f.isDirectory ? 'dir' : ''}">${highlightMatch(f.name, data.query)}</div>
              <div class="search-result-dir">${f.directory}</div>
            </div>
            <div class="file-size">${f.size}</div>
          </div>`;
      }).join('');
    }
  }

  btn?.addEventListener('click', doSearch);
  input?.addEventListener('keydown', (e) => { if (e.key === 'Enter') doSearch(); });

  clearBtn?.addEventListener('click', () => {
    input.value = '';
    clearBtn.style.display = 'none';
    document.getElementById('fileSearchResults').style.display = 'none';
    document.getElementById('fileBrowserContent').style.display = 'block';
  });

  backBtn?.addEventListener('click', () => {
    document.getElementById('fileSearchResults').style.display = 'none';
    document.getElementById('fileBrowserContent').style.display = 'block';
  });

  input?.addEventListener('input', () => {
    clearBtn.style.display = input.value.length > 0 ? 'block' : 'none';
  });
}

function highlightMatch(text, query) {
  if (!query) return text;
  const regex = new RegExp(`(${query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
  return text.replace(regex, '<span class="match-highlight">$1</span>');
}

function getFileIcon(name) {
  const ext = name.split('.').pop().toLowerCase();
  const icons = {
    jpg: '🖼️', jpeg: '🖼️', png: '🖼️', gif: '🖼️', webp: '🖼️', svg: '🖼️',
    mp4: '🎬', mkv: '🎬', avi: '🎬', mov: '🎬',
    mp3: '🎵', wav: '🎵', flac: '🎵', ogg: '🎵', m4a: '🎵',
    pdf: '📄', doc: '📄', docx: '📄', txt: '📝', md: '📝',
    zip: '📦', rar: '📦', tar: '📦', gz: '📦', '7z': '📦',
    apk: '📲', xapk: '📲',
    json: '📋', xml: '📋', html: '🌐', css: '🎨', js: '⚙️',
    db: '🗃️', sqlite: '🗃️',
  };
  return icons[ext] || '📄';
}

// ─── App Manager ─────────────────────────

async function loadApps() {
  show('appsLoading'); hide('appsList');
  const data = await api('/api/packages?type=all');
  hide('appsLoading');
  if (data.error) { showEl('appsList', `<div class="no-device"><p>⚠️ ${data.error}</p></div>`); return; }
  state.packages = data.packages || [];
  renderAppsList(state.packages);
}

function renderAppsList(packages) {
  const list = document.getElementById('appsList');
  list.style.display = 'flex';
  list.innerHTML = packages.map(p => {
    const init = p.name.charAt(0).toUpperCase();
    const hue = (p.package.length * 37) % 360;
    return `
      <div class="app-item">
        <div class="app-icon-placeholder" style="background:hsl(${hue},60%,45%)">${init}</div>
        <div class="app-info"><div class="app-name">${p.name}</div><div class="app-pkg">${p.package}</div></div>
        ${p.isBloatware ? '<span class="badge badge-caution" style="font-size:0.62rem">bloat</span>' : ''}
        <div class="app-actions">
          <button class="btn btn-xs btn-ghost" onclick="forceStopApp('${p.package}')" title="Force Stop">⏹️</button>
          <button class="btn btn-xs btn-ghost" onclick="clearAppCache('${p.package}')" title="Clear Data">🗑️</button>
          <button class="btn btn-xs btn-danger" onclick="removePkg('${p.package}','${p.name}')" title="Uninstall">✕</button>
        </div>
      </div>`;
  }).join('');
}

document.getElementById('appSearch')?.addEventListener('input', (e) => {
  const q = e.target.value.toLowerCase();
  renderAppsList(state.packages.filter(p => p.name.toLowerCase().includes(q) || p.package.toLowerCase().includes(q)));
});

window.forceStopApp = async (pkg) => {
  const r = await api('/api/packages/force-stop', { method: 'POST', body: { package: pkg } });
  toast(r.error ? `Error: ${r.error}` : `⏹️ ${pkg} stopped`, r.error ? 'error' : 'success');
};

window.clearAppCache = (pkg) => {
  showModal('🗑️ Clear App Data',
    `<p>Clear ALL data for <strong>${pkg}</strong>?</p>`,
    [{ text: 'Cancel', class: 'btn btn-ghost', action: closeModal },
     { text: 'Clear', class: 'btn btn-danger', action: async () => {
       closeModal();
       const r = await api('/api/packages/clear-cache', { method: 'POST', body: { package: pkg } });
       toast(r.error ? `Error: ${r.error}` : `🗑️ ${pkg} cleared`, r.error ? 'error' : 'success');
     }}]);
};

// ─── APK Decompiler ──────────────────────

let decompilerPkgs = [];
let selectedDecompPkg = null;

async function loadDecompiler() {
  // Load app list for selection
  if (decompilerPkgs.length === 0) {
    const data = await api('/api/packages?type=all');
    if (!data.error) decompilerPkgs = data.packages || [];
  }
  renderDecompilerApps(decompilerPkgs);
}

function renderDecompilerApps(pkgs) {
  const list = document.getElementById('decompilerAppList');
  list.innerHTML = pkgs.slice(0, 50).map(p => {
    const init = p.name.charAt(0).toUpperCase();
    const hue = (p.package.length * 37) % 360;
    return `
      <div class="decomp-app-card ${selectedDecompPkg === p.package ? 'selected' : ''}" onclick="selectDecompApp('${p.package}','${escapeHtml(p.name)}')">
        <div class="app-icon-placeholder" style="background:hsl(${hue},60%,45%);width:28px;height:28px;font-size:0.7rem;border-radius:6px">${init}</div>
        <div style="flex:1;min-width:0">
          <div style="font-weight:500;font-size:0.78rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${p.name}</div>
          <div style="font-size:0.65rem;color:var(--text-muted);font-family:var(--font-mono);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${p.package}</div>
        </div>
      </div>`;
  }).join('');
}

function initDecompiler() {
  // Search filter
  document.getElementById('decompilerSearch')?.addEventListener('input', (e) => {
    const q = e.target.value.toLowerCase();
    renderDecompilerApps(decompilerPkgs.filter(p => p.name.toLowerCase().includes(q) || p.package.toLowerCase().includes(q)));
  });

  // Sub-tabs
  document.querySelectorAll('.decomp-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.decomp-tab').forEach(t => t.classList.remove('active'));
      document.querySelectorAll('.decomp-panel').forEach(p => p.classList.remove('active'));
      tab.classList.add('active');
      document.getElementById(`dtab-${tab.dataset.dtab}`)?.classList.add('active');
    });
  });

  // File inspector
  document.getElementById('inspectFileBtn')?.addEventListener('click', () => {
    const path = document.getElementById('inspectFilePath').value.trim();
    if (path) inspectFile(path);
  });
  document.getElementById('inspectFilePath')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const path = e.target.value.trim();
      if (path) inspectFile(path);
    }
  });
}

window.selectDecompApp = async (pkg, name) => {
  selectedDecompPkg = pkg;
  renderDecompilerApps(decompilerPkgs); // Update selection highlight

  document.getElementById('decompilerResults').style.display = 'block';

  // Load APK info
  const header = document.getElementById('decompilerHeader');
  header.innerHTML = `<div style="display:flex;align-items:center;gap:6px;margin-bottom:4px"><span class="file-search-spinner"></span><span style="color:var(--text-muted)">Analyzing ${pkg}...</span></div>`;

  const info = await api(`/api/apk/info/${pkg}`);

  if (info.error) {
    header.innerHTML = `<p style="color:var(--accent-red)">⚠️ ${info.error}</p>`;
    return;
  }

  header.innerHTML = `
    <div style="display:flex;align-items:center;gap:12px;margin-bottom:4px">
      <span style="font-size:1.5rem">📦</span>
      <div>
        <div style="font-size:1.05rem;font-weight:700">${name || pkg}</div>
        <div style="font-size:0.72rem;color:var(--text-muted);font-family:var(--font-mono)">${pkg}</div>
      </div>
    </div>
    <div class="decomp-info-grid">
      <div class="decomp-info-item"><div class="decomp-info-label">APK Path</div><div class="decomp-info-value" style="font-size:0.72rem;word-break:break-all">${info.apkPath}</div></div>
      <div class="decomp-info-item"><div class="decomp-info-label">APK Size</div><div class="decomp-info-value">${info.apkSize}</div></div>
      <div class="decomp-info-item"><div class="decomp-info-label">Version</div><div class="decomp-info-value">${info.versionName} (${info.versionCode})</div></div>
      <div class="decomp-info-item"><div class="decomp-info-label">Target SDK</div><div class="decomp-info-value">${info.targetSdk}</div></div>
      <div class="decomp-info-item"><div class="decomp-info-label">Min SDK</div><div class="decomp-info-value">${info.minSdk}</div></div>
      <div class="decomp-info-item"><div class="decomp-info-label">Installed</div><div class="decomp-info-value" style="font-size:0.72rem">${info.firstInstall}</div></div>
    </div>`;

  // Pre-fill inspector with APK path
  document.getElementById('inspectFilePath').value = info.apkPath;

  // Load contents
  loadApkContents(pkg);
};

async function loadApkContents(pkg) {
  show('contentsLoading'); hide('contentsOutput');
  const data = await api(`/api/apk/contents/${pkg}`);
  hide('contentsLoading');

  if (data.error) { showEl('contentsOutput', `<p style="color:var(--accent-red)">⚠️ ${data.error}</p>`); return; }

  const out = document.getElementById('contentsOutput');
  out.style.display = 'block';

  const cats = data.categories || {};
  const summaryHtml = Object.entries(cats).map(([name, files]) =>
    `<div class="contents-summary-card">
      <div class="contents-summary-num">${files.length}</div>
      <div class="contents-summary-label">${name}</div>
    </div>`
  ).join('');

  const catsHtml = Object.entries(cats).filter(([, files]) => files.length > 0).map(([name, files]) =>
    `<div class="contents-category">
      <div class="contents-category-header">
        <span>${name}</span>
        <span class="contents-category-count">${files.length} files</span>
      </div>
      <div class="contents-file-list">
        ${files.slice(0, 40).map(f => {
          const isText = /\.(txt|xml|json|html|css|js|py|sh|cfg|conf|ini|properties|yaml|yml|md|csv|log|smali)$/i.test(f.name);
          const extractBtn = isText
            ? `<button class="btn btn-xs btn-ghost" onclick="event.stopPropagation();extractAndEdit('${pkg}','${f.name.replace(/'/g, "\\'")}')" title="Extract & Edit">✏️</button>`
            : `<button class="btn btn-xs btn-ghost" onclick="event.stopPropagation();extractFile('${pkg}','${f.name.replace(/'/g, "\\'")}')" title="Extract to /sdcard">📤</button>`;
          return `<div class="contents-file"><span class="contents-file-name">${f.name}</span>${extractBtn}<span class="contents-file-size">${f.size}</span></div>`;
        }).join('')}
        ${files.length > 40 ? `<div style="padding:4px 8px;font-size:0.72rem;color:var(--text-muted)">... and ${files.length - 40} more</div>` : ''}
      </div>
    </div>`
  ).join('');

  out.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
      <span style="font-size:0.85rem;font-weight:600">📊 ${data.totalFiles} files inside APK</span>
      <button class="btn btn-xs btn-ghost" onclick="extractFile('${pkg}','*')" title="Extract all to /sdcard">📤 Extract All</button>
    </div>
    <div class="contents-summary">${summaryHtml}</div>
    ${catsHtml}`;
}

// Extract file from APK
window.extractFile = async (pkg, fileName) => {
  toast('📤 Extracting...', 'info');
  const r = await api('/api/apk/extract-file', { method: 'POST', body: { package: pkg, fileName } });
  if (r.error) { toast(`⚠️ ${r.error}`, 'error'); return; }
  toast(`✅ Extracted to ${r.outputDir}`, 'success');
};

// Extract and open in editor
window.extractAndEdit = async (pkg, fileName) => {
  toast('📤 Extracting for editing...', 'info');
  const r = await api('/api/apk/extract-file', { method: 'POST', body: { package: pkg, fileName } });
  if (r.error) { toast(`⚠️ ${r.error}`, 'error'); return; }
  if (r.isBinary) { toast('⚠️ Binary file — cannot edit as text', 'warning'); return; }
  openEditor(r.extractedPath, r.content || '', `Editing: ${fileName}`);
};

// ─── Reusable Editor Modal ──────────────

function openEditor(filePath, content, title) {
  // Remove existing editor if any
  document.getElementById('editorOverlay')?.remove();

  const overlay = document.createElement('div');
  overlay.id = 'editorOverlay';
  overlay.className = 'editor-overlay';
  overlay.innerHTML = `
    <div class="editor-modal">
      <div class="editor-header">
        <div>
          <div class="editor-title">${title || 'Editor'}</div>
          <div class="editor-path">${filePath}</div>
        </div>
        <div style="display:flex;gap:6px;align-items:center">
          <span class="editor-status" id="editorStatus">Ready</span>
          <button class="btn btn-primary btn-sm" id="editorSaveBtn">💾 Save</button>
          <button class="btn btn-xs btn-ghost" id="editorCloseBtn">✕</button>
        </div>
      </div>
      <textarea class="editor-textarea" id="editorContent" spellcheck="false">${escapeHtml(content)}</textarea>
      <div class="editor-footer">
        <span id="editorInfo">Lines: ${content.split('\n').length} | Size: ${content.length} chars</span>
        <span id="editorSavePath">${filePath}</span>
      </div>
    </div>`;

  document.body.appendChild(overlay);

  // Update line count on edit
  const textarea = document.getElementById('editorContent');
  textarea.addEventListener('input', () => {
    const val = textarea.value;
    document.getElementById('editorInfo').textContent = `Lines: ${val.split('\n').length} | Size: ${val.length} chars | Modified`;
    document.getElementById('editorStatus').textContent = '● Modified';
    document.getElementById('editorStatus').style.color = 'var(--accent-orange)';
  });

  // Save
  document.getElementById('editorSaveBtn').addEventListener('click', async () => {
    const savePath = document.getElementById('editorSavePath').textContent;
    const val = textarea.value;
    document.getElementById('editorStatus').textContent = 'Saving...';
    document.getElementById('editorStatus').style.color = 'var(--accent-cyan)';

    const r = await api('/api/files/write', { method: 'POST', body: { path: savePath, content: val } });
    if (r.error) {
      toast(`⚠️ Save failed: ${r.error}`, 'error');
      document.getElementById('editorStatus').textContent = '⚠️ Error';
      document.getElementById('editorStatus').style.color = 'var(--accent-red)';
    } else {
      toast(`✅ Saved to ${savePath} (${r.size} bytes)`, 'success');
      document.getElementById('editorStatus').textContent = '✓ Saved';
      document.getElementById('editorStatus').style.color = 'var(--accent-green)';
    }
  });

  // Close
  document.getElementById('editorCloseBtn').addEventListener('click', () => overlay.remove());
  overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.remove(); });
}

// Load manifest when tab is clicked
document.querySelector('[data-dtab="manifest"]')?.addEventListener('click', () => {
  if (selectedDecompPkg) loadApkManifest(selectedDecompPkg);
});
document.querySelector('[data-dtab="strings"]')?.addEventListener('click', () => {
  if (selectedDecompPkg) loadApkStrings(selectedDecompPkg);
});

async function loadApkManifest(pkg) {
  show('manifestLoading'); hide('manifestOutput');
  const data = await api(`/api/apk/manifest/${pkg}`);
  hide('manifestLoading');

  if (data.error) { showEl('manifestOutput', `<p style="color:var(--accent-red)">⚠️ ${data.error}</p>`); return; }

  const out = document.getElementById('manifestOutput');
  out.style.display = 'block';

  const permsHtml = (data.permissions || []).map(p =>
    `<span class="permission-badge">${p.replace('android.permission.', '')}</span>`
  ).join('');

  const componentsHtml = (data.components || []).map(c =>
    `<div class="component-item">${escapeHtml(c.trim())}</div>`
  ).join('');

  // Store manifest text for editing
  const manifestText = data.manifest || '';

  out.innerHTML = `
    <div class="manifest-section">
      <div class="manifest-section-title">🔒 Permissions (${data.permissions?.length || 0})</div>
      <div class="permission-grid">${permsHtml || '<span style="color:var(--text-muted);font-size:0.78rem">No permissions found</span>'}</div>
    </div>
    <div class="manifest-section">
      <div class="manifest-section-title">🧩 Components</div>
      <div class="component-list">${componentsHtml || '<span style="color:var(--text-muted);font-size:0.78rem">No components found</span>'}</div>
    </div>
    <div class="manifest-section">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
        <div class="manifest-section-title" style="margin-bottom:0">📄 Raw Manifest (via ${data.method})</div>
        <div style="display:flex;gap:6px">
          <button class="btn btn-xs btn-ghost" id="manifestEditBtn">✏️ Edit</button>
          <button class="btn btn-xs btn-primary" id="manifestSaveBtn" style="display:none">💾 Save to Device</button>
        </div>
      </div>
      <div class="manifest-raw" id="manifestRawView">${escapeHtml(manifestText)}</div>
      <textarea class="editor-textarea" id="manifestEditArea" style="display:none;height:350px">${escapeHtml(manifestText)}</textarea>
    </div>`;

  // Toggle edit mode
  let editing = false;
  document.getElementById('manifestEditBtn').addEventListener('click', () => {
    editing = !editing;
    document.getElementById('manifestRawView').style.display = editing ? 'none' : 'block';
    document.getElementById('manifestEditArea').style.display = editing ? 'block' : 'none';
    document.getElementById('manifestSaveBtn').style.display = editing ? 'inline-flex' : 'none';
    document.getElementById('manifestEditBtn').textContent = editing ? '👁️ View' : '✏️ Edit';
  });

  document.getElementById('manifestSaveBtn').addEventListener('click', async () => {
    const content = document.getElementById('manifestEditArea').value;
    const savePath = `/sdcard/manifest_${pkg.split('.').pop()}.txt`;
    const r = await api('/api/files/write', { method: 'POST', body: { path: savePath, content } });
    if (r.error) { toast(`⚠️ ${r.error}`, 'error'); }
    else { toast(`✅ Manifest saved to ${savePath}`, 'success'); }
  });
}

async function loadApkStrings(pkg) {
  show('stringsLoading'); hide('stringsOutput');
  const data = await api(`/api/apk/strings/${pkg}`);
  hide('stringsLoading');

  if (data.error) { showEl('stringsOutput', `<p style="color:var(--accent-red)">⚠️ ${data.error}</p>`); return; }

  const out = document.getElementById('stringsOutput');
  out.style.display = 'block';

  const keywords = ['http', 'https', 'api', 'key', 'token', 'secret', 'password', 'url', 'endpoint', 'firebase', 'amazonaws', 'google'];
  function highlightKeywords(text) {
    let h = escapeHtml(text);
    keywords.forEach(kw => {
      h = h.replace(new RegExp(`(${kw})`, 'gi'), '<span class="string-kw">$1</span>');
    });
    return h;
  }

  const interesting = (data.interestingStrings || []).map(s =>
    `<div class="string-item interesting">${highlightKeywords(s)}</div>`
  ).join('');

  const allText = (data.allStrings || []).join('\n');
  const interestingText = (data.interestingStrings || []).join('\n');

  out.innerHTML = `
    <div class="strings-section">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
        <div class="strings-section-title" style="margin-bottom:0">🚨 Interesting Strings — ${data.interestingStrings?.length || 0} found</div>
        <div style="display:flex;gap:6px">
          <button class="btn btn-xs btn-ghost" onclick="openEditor('/sdcard/strings_interesting_${pkg.split('.').pop()}.txt','${escapeHtml(interestingText).replace(/'/g,"\\'")}','Interesting Strings — ${pkg}')">✏️ Edit</button>
          <button class="btn btn-xs btn-primary" onclick="saveStringsToDevice('${pkg}','interesting')">💾 Export</button>
        </div>
      </div>
      <div class="strings-list" id="interestingStringsList">${interesting || '<div style="padding:10px;color:var(--text-muted)">No interesting strings found</div>'}</div>
    </div>
    <div class="strings-section">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
        <div class="strings-section-title" style="margin-bottom:0">📝 All Extracted Strings (first 200)</div>
        <div style="display:flex;gap:6px">
          <button class="btn btn-xs btn-ghost" onclick="openEditor('/sdcard/strings_all_${pkg.split('.').pop()}.txt',document.getElementById('allStringsData').value,'All Strings — ${pkg}')">✏️ Edit</button>
          <button class="btn btn-xs btn-primary" onclick="saveStringsToDevice('${pkg}','all')">💾 Export</button>
        </div>
      </div>
      <div class="strings-list">${(data.allStrings || []).map(s => `<div class="string-item">${escapeHtml(s)}</div>`).join('') || '<div style="padding:10px;color:var(--text-muted)">No strings extracted</div>'}</div>
      <textarea id="allStringsData" style="display:none">${escapeHtml(allText)}</textarea>
    </div>`;
}

window.saveStringsToDevice = async (pkg, type) => {
  const suffix = pkg.split('.').pop();
  const savePath = `/sdcard/strings_${type}_${suffix}.txt`;
  const content = type === 'interesting'
    ? document.getElementById('interestingStringsList')?.innerText || ''
    : document.getElementById('allStringsData')?.value || '';
  const r = await api('/api/files/write', { method: 'POST', body: { path: savePath, content } });
  if (r.error) toast(`⚠️ ${r.error}`, 'error');
  else toast(`✅ Strings exported to ${savePath}`, 'success');
};

// File Inspector
async function inspectFile(filePath) {
  show('inspectorLoading'); hide('inspectorOutput');
  const data = await api(`/api/files/inspect?path=${encodeURIComponent(filePath)}`);
  hide('inspectorLoading');

  if (data.error) { showEl('inspectorOutput', `<p style="color:var(--accent-red)">⚠️ ${data.error}</p>`); return; }

  const out = document.getElementById('inspectorOutput');
  out.style.display = 'block';

  const entropyColor = data.entropyHint?.includes('High') ? 'var(--accent-orange)' : 'var(--accent-green)';

  const stringsText = (data.strings || []).join('\n');

  out.innerHTML = `
    <div class="inspector-info-grid">
      <div class="inspector-info-card">
        <div class="label">Detected Type</div>
        <div class="value">${data.detectedType}</div>
      </div>
      <div class="inspector-info-card">
        <div class="label">File Info</div>
        <div class="value" style="font-size:0.72rem">${escapeHtml(data.fileInfo)}</div>
      </div>
      <div class="inspector-info-card">
        <div class="label">Magic Bytes</div>
        <div class="value" style="letter-spacing:0.1em">${data.magicBytes || 'N/A'}</div>
      </div>
      <div class="inspector-info-card">
        <div class="label">Entropy</div>
        <div class="value" style="color:${entropyColor}">${data.entropyHint}</div>
      </div>
    </div>
    <div class="inspector-section">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
        <div class="inspector-section-title" style="margin-bottom:0">🔢 Hex Dump (first 512 bytes)</div>
        <button class="btn btn-xs btn-ghost" onclick="openEditor('/sdcard/hexdump_${filePath.split('/').pop()}.txt',document.getElementById('hexDumpData').value,'Hex Dump — ${filePath.split('/').pop()}')">✏️ Edit & Save</button>
      </div>
      <div class="hex-dump" id="hexDumpView">${escapeHtml(data.hexDump)}</div>
      <textarea id="hexDumpData" style="display:none">${escapeHtml(data.hexDump)}</textarea>
    </div>
    <div class="inspector-section">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
        <div class="inspector-section-title" style="margin-bottom:0">🔤 Extracted Strings</div>
        <div style="display:flex;gap:6px">
          <button class="btn btn-xs btn-ghost" onclick="openEditor('${filePath}',document.getElementById('inspStringsData').value,'Edit File — ${filePath.split('/').pop()}')">✏️ Edit File</button>
          <button class="btn btn-xs btn-primary" onclick="exportInspStrings('${filePath}')">💾 Export</button>
        </div>
      </div>
      <div class="strings-list">${(data.strings || []).slice(0, 60).map(s => `<div class="string-item">${escapeHtml(s)}</div>`).join('') || '<div style="padding:10px;color:var(--text-muted)">No readable strings — file may be encrypted or binary</div>'}</div>
      <textarea id="inspStringsData" style="display:none">${escapeHtml(stringsText)}</textarea>
    </div>`;
}

window.exportInspStrings = async (filePath) => {
  const content = document.getElementById('inspStringsData')?.value || '';
  const savePath = `/sdcard/strings_${filePath.split('/').pop()}.txt`;
  const r = await api('/api/files/write', { method: 'POST', body: { path: savePath, content } });
  if (r.error) toast(`⚠️ ${r.error}`, 'error');
  else toast(`✅ Strings exported to ${savePath}`, 'success');
};

// ─── DEX Editor ──────────────────────────

let currentDexHexOffset = 0;

function initDexEditor() {
  document.getElementById('dexLoadBtn')?.addEventListener('click', () => {
    if (!selectedDecompPkg) { toast('⚠️ Select an app first', 'warning'); return; }
    const dexName = document.getElementById('dexFileSelect').value;
    loadDexInfo(selectedDecompPkg, dexName);
  });

  document.querySelector('[data-dtab="dex"]')?.addEventListener('click', () => {
    if (selectedDecompPkg) populateDexSelect(selectedDecompPkg);
  });
}

async function populateDexSelect(pkg) {
  // Get DEX files from previously loaded contents
  const sel = document.getElementById('dexFileSelect');
  if (!sel) return;

  // Fetch contents to find DEX files
  const data = await api(`/api/apk/contents/${pkg}`);
  if (data.error || !data.files) return;

  const dexFiles = data.files.filter(f => f.name.endsWith('.dex'));
  sel.innerHTML = dexFiles.map(f => `<option value="${f.name}">${f.name} (${f.size})</option>`).join('');
  if (dexFiles.length === 0) sel.innerHTML = '<option value="classes.dex">classes.dex</option>';
}

async function loadDexInfo(pkg, dexName) {
  show('dexLoading'); hide('dexOutput');
  currentDexHexOffset = 0;

  const [info, strings] = await Promise.all([
    api(`/api/apk/dex-info/${pkg}?dex=${encodeURIComponent(dexName)}`),
    api(`/api/apk/dex-strings/${pkg}?dex=${encodeURIComponent(dexName)}`),
  ]);

  hide('dexLoading');

  if (info.error) { showEl('dexOutput', `<p style="color:var(--accent-red)">⚠️ ${info.error}</p>`); return; }

  const out = document.getElementById('dexOutput');
  out.style.display = 'block';

  const h = info.headerInfo || {};

  // DEX Header Stats
  const statsHtml = [
    { label: 'File Size', val: info.dexSize },
    { label: 'String IDs', val: h.stringIds || '?' },
    { label: 'Type IDs', val: h.typeIds || '?' },
    { label: 'Proto IDs', val: h.protoIds || '?' },
    { label: 'Field IDs', val: h.fieldIds || '?' },
    { label: 'Method IDs', val: h.methodIds || '?' },
    { label: 'Class Defs', val: h.classDefIds || '?' },
    { label: 'Classes Found', val: info.classCount },
  ].map(s => `<div class="dex-stat"><div class="dex-stat-num">${s.val}</div><div class="dex-stat-label">${s.label}</div></div>`).join('');

  // Classes
  const classesHtml = (info.classes || []).map(c =>
    `<div class="dex-class-item"><span class="class-icon">◆</span>${escapeHtml(c)}</div>`
  ).join('');

  // Methods
  const methodsHtml = (info.methods || []).map(m =>
    `<div class="dex-class-item"><span class="method-icon">▸</span>${escapeHtml(m)}</div>`
  ).join('');

  // Strings from DEX
  const urlsHtml = (strings?.urls || []).map(s => `<div class="string-item interesting">${escapeHtml(s)}</div>`).join('');
  const interHtml = (strings?.interesting || []).map(s => `<div class="string-item interesting">${escapeHtml(s)}</div>`).join('');

  out.innerHTML = `
    <!-- DEX Header Info -->
    <div class="dex-header-info">
      <div style="display:flex;align-items:center;gap:10px;margin-bottom:4px">
        <span style="font-size:1.3rem">🧬</span>
        <div>
          <div style="font-size:1rem;font-weight:700">${dexName}</div>
          <div style="font-size:0.7rem;color:var(--text-muted);font-family:var(--font-mono)">${info.dexPath} • ${h.magic || 'DEX'}</div>
        </div>
      </div>
      <div class="dex-stats-grid">${statsHtml}</div>
    </div>

    <!-- String Patcher -->
    <div class="dex-section">
      <div class="dex-section-title"><span>🔧 String Patcher</span></div>
      <div class="dex-patcher-form">
        <div class="dex-patcher-hint">⚠️ Find and replace strings in the DEX binary. Both strings <strong>must be the same length</strong> for safe binary patching. Pad with spaces if needed.</div>
        <div class="dex-patcher-row">
          <label>Find:</label>
          <input type="text" id="dexPatchFind" placeholder="Original string to find" />
        </div>
        <div class="dex-patcher-row">
          <label>Replace:</label>
          <input type="text" id="dexPatchReplace" placeholder="Replacement string (same length)" />
        </div>
        <div id="dexPatchLenInfo" style="font-size:0.7rem;color:var(--text-muted);margin-bottom:8px;font-family:var(--font-mono)">Find: 0 chars | Replace: 0 chars</div>
        <div class="dex-patcher-actions">
          <button class="btn btn-xs btn-ghost" id="dexPatchPreviewBtn">🔍 Preview</button>
          <button class="btn btn-sm btn-primary" id="dexPatchApplyBtn" style="background:var(--accent-purple)">⚡ Patch DEX</button>
        </div>
        <div id="dexPatchResult" style="margin-top:8px"></div>
      </div>
    </div>

    <!-- URLs & Interesting Strings -->
    ${(strings?.urls?.length || strings?.interesting?.length) ? `
    <div class="dex-section">
      <div class="dex-section-title"><span>🚨 URLs & Sensitive Strings</span></div>
      <div class="strings-list">${urlsHtml}${interHtml || '<div style="padding:6px;color:var(--text-muted)">None found</div>'}</div>
    </div>` : ''}

    <!-- Classes -->
    <div class="dex-section">
      <div class="dex-section-title">
        <span>📂 Classes (${info.classCount})</span>
        <button class="btn btn-xs btn-ghost" onclick="openEditor('/sdcard/dex_classes_${pkg.split('.').pop()}.txt','${escapeHtml((info.classes||[]).join('\\n')).replace(/'/g,"\\'")}','DEX Classes — ${dexName}')">✏️ Export</button>
      </div>
      <div class="dex-class-list">${classesHtml || '<div style="padding:8px;color:var(--text-muted)">No classes found (dexdump may not be available)</div>'}</div>
    </div>

    <!-- Methods -->
    ${info.methods?.length ? `
    <div class="dex-section">
      <div class="dex-section-title"><span>⚙️ Methods (${info.methodCount})</span></div>
      <div class="dex-class-list">${methodsHtml}</div>
    </div>` : ''}

    <!-- Hex Viewer -->
    <div class="dex-section">
      <div class="dex-section-title"><span>🔢 DEX Hex Viewer</span></div>
      <div class="dex-hex-nav">
        <button class="btn btn-xs btn-ghost" id="dexHexPrev">◀ Prev</button>
        <span id="dexHexRange">Offset: 0x0000 — 0x0200</span>
        <button class="btn btn-xs btn-ghost" id="dexHexNext">Next ▶</button>
        <input type="text" class="search-input" id="dexHexJump" placeholder="Jump to offset (hex)" style="width:140px;font-size:0.72rem" />
        <button class="btn btn-xs btn-ghost" id="dexHexJumpBtn">Go</button>
      </div>
      <div class="hex-dump" id="dexHexDump">Loading...</div>
    </div>

    <!-- All Strings -->
    <div class="dex-section">
      <div class="dex-section-title">
        <span>📝 String Table (${strings?.totalStrings || 0})</span>
        <button class="btn btn-xs btn-ghost" onclick="openEditor('/sdcard/dex_strings_${pkg.split('.').pop()}.txt',document.getElementById('dexAllStringsData')?.value||'','DEX String Table — ${dexName}')">✏️ Edit & Export</button>
      </div>
      <div style="margin-bottom:6px"><input type="text" class="search-input" id="dexStringFilter" placeholder="Filter strings..." style="width:100%" /></div>
      <div class="strings-list" id="dexStringsList" style="max-height:250px">${(strings?.strings||[]).map(s => `<div class="string-item">${escapeHtml(s)}</div>`).join('')}</div>
      <textarea id="dexAllStringsData" style="display:none">${escapeHtml((strings?.strings||[]).join('\n'))}</textarea>
    </div>`;

  // Wire up patcher
  const findInput = document.getElementById('dexPatchFind');
  const replInput = document.getElementById('dexPatchReplace');
  const lenInfo = document.getElementById('dexPatchLenInfo');

  const updateLen = () => {
    const fl = findInput.value.length, rl = replInput.value.length;
    const match = fl === rl;
    lenInfo.innerHTML = `Find: <strong>${fl}</strong> chars | Replace: <strong>${rl}</strong> chars ${match ? '<span style="color:var(--accent-green)">✓ Match</span>' : `<span style="color:var(--accent-red)">✗ Diff ${Math.abs(fl - rl)}</span>`}`;
  };
  findInput?.addEventListener('input', updateLen);
  replInput?.addEventListener('input', updateLen);

  // Preview
  document.getElementById('dexPatchPreviewBtn')?.addEventListener('click', async () => {
    const find = findInput.value;
    if (!find) { toast('⚠️ Enter a string to find', 'warning'); return; }
    const res = document.getElementById('dexPatchResult');
    res.innerHTML = '<span style="color:var(--text-muted)">Searching...</span>';
    const strData = strings?.strings || [];
    const matches = strData.filter(s => s.includes(find));
    res.innerHTML = matches.length > 0
      ? `<div style="font-size:0.78rem;color:var(--accent-green)">Found ${matches.length} occurrence(s):</div>${matches.slice(0, 10).map(m => `<div class="string-item" style="font-size:0.72rem">${escapeHtml(m)}</div>`).join('')}`
      : '<div style="font-size:0.78rem;color:var(--accent-orange)">No matches in string table — string may be in binary form</div>';
  });

  // Patch
  document.getElementById('dexPatchApplyBtn')?.addEventListener('click', async () => {
    const find = findInput.value, replace = replInput.value;
    if (!find || replace === undefined) { toast('⚠️ Fill in both fields', 'warning'); return; }
    if (find.length !== replace.length) { toast(`⚠️ Strings must be same length! Find: ${find.length}, Replace: ${replace.length}`, 'error'); return; }

    const res = document.getElementById('dexPatchResult');
    res.innerHTML = '<span style="color:var(--accent-cyan)">⚡ Patching DEX...</span>';

    const r = await api('/api/apk/dex-patch', {
      method: 'POST',
      body: { package: pkg, dexName, find, replace }
    });

    if (r.error) {
      res.innerHTML = `<div style="color:var(--accent-red)">⚠️ ${r.error}</div>`;
      toast(`⚠️ ${r.error}`, 'error');
    } else {
      res.innerHTML = `<div style="color:var(--accent-green)">✅ ${r.message}</div>`;
      toast('✅ DEX patched successfully!', 'success');
    }
  });

  // Hex viewer
  loadDexHex(pkg, dexName, 0);

  document.getElementById('dexHexPrev')?.addEventListener('click', () => {
    currentDexHexOffset = Math.max(0, currentDexHexOffset - 512);
    loadDexHex(pkg, dexName, currentDexHexOffset);
  });
  document.getElementById('dexHexNext')?.addEventListener('click', () => {
    currentDexHexOffset += 512;
    loadDexHex(pkg, dexName, currentDexHexOffset);
  });
  document.getElementById('dexHexJumpBtn')?.addEventListener('click', () => {
    const v = document.getElementById('dexHexJump').value.trim();
    const offset = parseInt(v, 16) || parseInt(v) || 0;
    currentDexHexOffset = offset;
    loadDexHex(pkg, dexName, offset);
  });

  // String filter
  document.getElementById('dexStringFilter')?.addEventListener('input', (e) => {
    const q = e.target.value.toLowerCase();
    const list = document.getElementById('dexStringsList');
    const items = list?.querySelectorAll('.string-item');
    items?.forEach(item => {
      item.style.display = item.textContent.toLowerCase().includes(q) ? '' : 'none';
    });
  });
}

async function loadDexHex(pkg, dexName, offset) {
  const data = await api(`/api/apk/dex-hex/${pkg}?dex=${encodeURIComponent(dexName)}&offset=${offset}&length=512`);
  const dump = document.getElementById('dexHexDump');
  const range = document.getElementById('dexHexRange');
  if (dump) dump.textContent = data.hexDump || 'No data';
  if (range) range.textContent = `Offset: 0x${offset.toString(16).padStart(4, '0')} — 0x${(offset + 512).toString(16).padStart(4, '0')}`;
  currentDexHexOffset = offset;
}

// ─── Security Tab ────────────────────────

document.querySelector('[data-dtab="security"]')?.addEventListener('click', () => {
  if (selectedDecompPkg) loadSecurityInfo(selectedDecompPkg);
});

async function loadSecurityInfo(pkg) {
  show('securityLoading'); hide('securityOutput');
  const data = await api(`/api/apk/signature/${pkg}`);
  hide('securityLoading');

  if (data.error) { showEl('securityOutput', `<p style="color:var(--accent-red)">⚠️ ${data.error}</p>`); return; }

  const out = document.getElementById('securityOutput');
  out.style.display = 'block';

  const rl = (data.riskLevel || 'Low').toLowerCase();

  // Sort permissions by risk
  const sortOrder = { critical: 0, high: 1, medium: 2, low: 3 };
  const perms = (data.permissions || []).sort((a, b) => (sortOrder[a.risk] || 9) - (sortOrder[b.risk] || 9));

  const permsHtml = perms.map(p => `
    <div class="perm-risk-item">
      <div class="perm-risk-dot ${p.risk}"></div>
      <span class="perm-risk-name">${p.short}</span>
      <span class="perm-risk-desc">${p.desc}</span>
      <span style="font-size:0.65rem;font-weight:700;text-transform:uppercase;color:${p.risk === 'critical' ? 'var(--accent-red)' : p.risk === 'high' ? '#ff6b35' : p.risk === 'medium' ? 'var(--accent-orange)' : 'var(--accent-green)'}">${p.risk}</span>
    </div>
  `).join('');

  out.innerHTML = `
    <!-- Risk Meter -->
    <div class="risk-meter ${rl}">
      <div class="risk-score ${rl}">${data.riskScore}</div>
      <div>
        <div class="risk-label">Risk Level: ${data.riskLevel}</div>
        <div style="font-size:0.72rem;color:var(--text-muted)">${perms.length} permissions analyzed • ${perms.filter(p => p.risk === 'critical').length} critical, ${perms.filter(p => p.risk === 'high').length} high risk</div>
      </div>
    </div>

    <!-- Permission Analysis -->
    <div class="dex-section">
      <div class="dex-section-title"><span>🛡️ Permission Risk Analysis (${perms.length})</span></div>
      <div class="perm-risk-list" style="max-height:300px;overflow-y:auto">${permsHtml || '<div style="padding:8px;color:var(--text-muted)">No permissions found</div>'}</div>
    </div>

    <!-- Certificate Info -->
    <div class="dex-section">
      <div class="dex-section-title"><span>📝 Signing Certificate</span></div>
      <div class="cert-card">${escapeHtml(data.certificateInfo || data.signatureInfo || 'Unable to extract certificate info')}</div>
    </div>

    <!-- Package Signature -->
    <div class="dex-section">
      <div class="dex-section-title"><span>🔑 Package Signature (dumpsys)</span></div>
      <div class="cert-card">${escapeHtml(data.dumpsysSignature || 'No signature data')}</div>
    </div>

    <!-- META-INF -->
    <div class="dex-section">
      <div class="dex-section-title"><span>📁 META-INF Contents</span></div>
      <div class="cert-card" style="font-size:0.68rem">${escapeHtml(data.metaInfFiles || 'No META-INF data')}</div>
    </div>

    <!-- APK Rebuild -->
    <div class="dex-section">
      <div class="dex-section-title"><span>🔨 APK Rebuilder</span></div>
      <div class="dex-patcher-form">
        <div class="dex-patcher-hint">Repackage modified DEX files and resources into a new unsigned APK. The rebuilt APK will be saved to /sdcard/.</div>
        <div class="dex-patcher-actions">
          <button class="btn btn-sm btn-primary" id="rebuildApkBtn" style="background:var(--accent-purple)">🔨 Rebuild APK</button>
        </div>
        <div id="rebuildResult" style="margin-top:8px"></div>
      </div>
    </div>`;

  document.getElementById('rebuildApkBtn')?.addEventListener('click', async () => {
    const res = document.getElementById('rebuildResult');
    res.innerHTML = '<span style="color:var(--accent-cyan)">🔨 Rebuilding...</span>';
    const r = await api('/api/apk/rebuild', { method: 'POST', body: { package: pkg } });
    if (r.error) {
      res.innerHTML = `<div style="color:var(--accent-red)">⚠️ ${r.error}</div>`;
    } else {
      res.innerHTML = `<div style="color:var(--accent-green)">✅ ${r.message} (${r.size}, ${r.filesIncluded} files)</div>`;
      toast('✅ APK rebuilt successfully!', 'success');
    }
  });
}

// ─── App Data Tab ────────────────────────

document.querySelector('[data-dtab="appdata"]')?.addEventListener('click', () => {
  if (selectedDecompPkg) loadAppData(selectedDecompPkg);
});

async function loadAppData(pkg) {
  show('appdataLoading'); hide('appdataOutput');

  const [prefs, dbs, dataInfo] = await Promise.all([
    api(`/api/app/shared-prefs/${pkg}`),
    api(`/api/app/databases/${pkg}`),
    api(`/api/app/data/${pkg}`),
  ]);

  hide('appdataLoading');

  const out = document.getElementById('appdataOutput');
  out.style.display = 'block';

  // Shared Preferences
  const prefFiles = prefs.files || [];
  const prefsTabsHtml = prefFiles.map((f, i) =>
    `<button class="prefs-file-tab ${i === 0 ? 'active' : ''}" data-pref="${f.trim()}">${f.trim()}</button>`
  ).join('');

  const firstPref = prefFiles[0]?.trim();
  const firstContent = firstPref ? (prefs.prefs?.[firstPref] || '') : '';

  // Databases
  const dbsHtml = (dbs.databases || []).map(db => `
    <div class="db-card" data-db="${db.name}">
      <div class="db-card-header">
        <span class="db-card-name">🗄️ ${db.name}</span>
        <span class="db-card-size">${db.size}</span>
      </div>
      <div class="db-tables">${(db.tables || []).map(t => `<span class="db-table-badge" onclick="fillDbQuery('${db.name}','${t}')">${t}</span>`).join('') || '<span style="color:var(--text-muted);font-size:0.7rem">No tables</span>'}</div>
      <div class="db-query-bar">
        <input type="text" class="db-query-input" id="dbQuery_${db.name.replace(/[^a-zA-Z0-9]/g,'_')}" placeholder="SELECT * FROM tablename LIMIT 20" />
        <button class="btn btn-xs btn-primary" onclick="runDbQuery('${pkg}','${db.name}')">▶ Run</button>
      </div>
      <div class="db-result" id="dbResult_${db.name.replace(/[^a-zA-Z0-9]/g,'_')}"></div>
    </div>
  `).join('');

  // File Tree
  const treeHtml = (dataInfo.tree || []).map(f => {
    const isDir = f.endsWith('/');
    return `<div class="data-tree-item ${isDir ? 'dir' : ''}">${isDir ? '📁' : '📄'} ${f}</div>`;
  }).join('');

  out.innerHTML = `
    <!-- Shared Preferences -->
    <div class="appdata-section">
      <div class="appdata-section-title"><span>⚙️ Shared Preferences (${prefFiles.length} files)</span></div>
      ${prefFiles.length > 0 ? `
        <div class="prefs-file-tabs" id="prefsFileTabs">${prefsTabsHtml}</div>
        <textarea class="editor-textarea" id="prefsContent" style="height:200px;border:1px solid var(--border);border-radius:var(--radius-sm)">${escapeHtml(firstContent)}</textarea>
        <div style="display:flex;justify-content:flex-end;gap:6px;margin-top:6px">
          <span style="font-size:0.68rem;color:var(--text-muted);align-self:center" id="prefsCurrentFile">${firstPref || ''}</span>
          <button class="btn btn-xs btn-primary" id="prefsSaveBtn">💾 Save Prefs</button>
        </div>
      ` : '<div style="padding:10px;color:var(--text-muted)">No shared preferences found (may require root)</div>'}
    </div>

    <!-- SQLite Databases -->
    <div class="appdata-section">
      <div class="appdata-section-title"><span>🗄️ SQLite Databases (${dbs.databases?.length || 0})</span></div>
      ${dbsHtml || '<div style="padding:10px;color:var(--text-muted)">No databases found (may require root)</div>'}
    </div>

    <!-- File Tree -->
    <div class="appdata-section">
      <div class="appdata-section-title"><span>🌳 Data Directory (${dataInfo.tree?.length || 0} files)</span></div>
      <div class="data-tree">${treeHtml || '<div style="padding:10px;color:var(--text-muted)">Cannot access data directory (root required)</div>'}</div>
    </div>`;

  // Pref file tab switching
  document.querySelectorAll('.prefs-file-tab').forEach(tab => {
    tab.addEventListener('click', async () => {
      document.querySelectorAll('.prefs-file-tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      const fileName = tab.dataset.pref;
      document.getElementById('prefsCurrentFile').textContent = fileName;
      const content = prefs.prefs?.[fileName] || '';
      document.getElementById('prefsContent').value = content;
    });
  });

  // Save prefs
  document.getElementById('prefsSaveBtn')?.addEventListener('click', async () => {
    const fileName = document.getElementById('prefsCurrentFile')?.textContent;
    const content = document.getElementById('prefsContent')?.value;
    if (!fileName) { toast('⚠️ No file selected', 'warning'); return; }
    const r = await api(`/api/app/shared-prefs/${pkg}`, { method: 'POST', body: { fileName, content } });
    if (r.error) toast(`⚠️ ${r.error}`, 'error');
    else toast(`✅ Saved ${fileName}`, 'success');
  });
}

window.fillDbQuery = (dbName, tableName) => {
  const id = `dbQuery_${dbName.replace(/[^a-zA-Z0-9]/g,'_')}`;
  const input = document.getElementById(id);
  if (input) input.value = `SELECT * FROM ${tableName} LIMIT 20`;
};

window.runDbQuery = async (pkg, dbName) => {
  const id = dbName.replace(/[^a-zA-Z0-9]/g,'_');
  const query = document.getElementById(`dbQuery_${id}`)?.value;
  const resultEl = document.getElementById(`dbResult_${id}`);
  if (!query) { toast('⚠️ Enter a query', 'warning'); return; }

  resultEl.innerHTML = '<div style="color:var(--accent-cyan)">Running query...</div>';
  const r = await api(`/api/app/databases/${pkg}?db=${encodeURIComponent(dbName)}&query=${encodeURIComponent(query)}`);
  if (r.error) {
    resultEl.innerHTML = `<div style="color:var(--accent-red)">⚠️ ${r.error}</div>`;
  } else {
    const rows = r.result || [];
    resultEl.innerHTML = rows.length > 0
      ? rows.map(row => `<div class="db-result-row">${escapeHtml(row)}</div>`).join('')
      : '<div style="color:var(--text-muted)">No results</div>';
  }
};

// ─── Native Libraries Tab ────────────────

document.querySelector('[data-dtab="nativelibs"]')?.addEventListener('click', () => {
  if (selectedDecompPkg) loadNativeLibs(selectedDecompPkg);
});

async function loadNativeLibs(pkg) {
  show('nativelibsLoading'); hide('nativelibsOutput');
  const data = await api(`/api/apk/native-libs/${pkg}`);
  hide('nativelibsLoading');

  if (data.error) { showEl('nativelibsOutput', `<p style="color:var(--accent-red)">⚠️ ${data.error}</p>`); return; }

  const out = document.getElementById('nativelibsOutput');
  out.style.display = 'block';

  const archBadges = (data.architectures || []).map(a =>
    `<span style="padding:3px 10px;border-radius:10px;font-size:0.72rem;background:rgba(0,212,255,0.12);color:var(--accent-cyan);border:1px solid rgba(0,212,255,0.25)">${a}</span>`
  ).join(' ');

  const libCards = (data.details || []).map(lib => {
    const arch = lib.name.split('/')[1] || '?';
    const fileName = lib.name.split('/').pop();
    const symbolsHtml = (lib.exportedSymbols || []).map(s => {
      const isJni = s.startsWith('Java_') || s.startsWith('JNI_');
      return `<div class="lib-symbol ${isJni ? 'jni' : ''}">${isJni ? '🔗 ' : ''}${escapeHtml(s)}</div>`;
    }).join('');

    return `
      <div class="lib-card" onclick="this.classList.toggle('expanded')">
        <div class="lib-card-header">
          <span class="lib-card-name">${fileName}</span>
          <div style="display:flex;gap:6px;align-items:center">
            <span class="lib-card-arch">${arch}</span>
            <span style="font-size:0.7rem;color:var(--text-muted)">${lib.size}</span>
          </div>
        </div>
        <div class="lib-card-details">
          ${lib.fileType ? `<div style="font-size:0.72rem;color:var(--text-muted);margin-bottom:6px">📋 ${escapeHtml(lib.fileType)}</div>` : ''}
          ${lib.elfHeader ? `<div class="dex-section-title" style="font-size:0.75rem;margin-top:6px"><span>📊 ELF Header</span></div><div class="lib-elf-info">${escapeHtml(lib.elfHeader)}</div>` : ''}
          ${lib.exportedSymbols?.length ? `<div class="dex-section-title" style="font-size:0.75rem;margin-top:8px"><span>🔧 Exported Symbols (${lib.exportedSymbols.length})</span></div><div class="lib-symbols">${symbolsHtml}</div>` : ''}
          ${lib.jniFunctions?.length ? `<div style="margin-top:6px;font-size:0.72rem;color:var(--accent-orange);font-weight:600">⚡ ${lib.jniFunctions.length} JNI functions detected</div>` : ''}
          ${lib.error ? `<div style="color:var(--accent-red);font-size:0.72rem">⚠️ ${lib.error}</div>` : ''}
        </div>
      </div>`;
  }).join('');

  const simpleLibs = (data.libraries || []).filter(l => !data.details?.find(d => d.name === l.name)).map(l =>
    `<div class="lib-card"><div class="lib-card-header"><span class="lib-card-name">${l.name.split('/').pop()}</span><span style="font-size:0.7rem;color:var(--text-muted)">${l.size}</span></div></div>`
  ).join('');

  out.innerHTML = `
    <!-- Summary -->
    <div class="dex-header-info" style="background:linear-gradient(135deg, rgba(0, 212, 255, 0.06) 0%, rgba(139, 92, 246, 0.04) 100%); border-color: rgba(0, 212, 255, 0.2);">
      <div style="display:flex;align-items:center;gap:10px;margin-bottom:6px">
        <span style="font-size:1.3rem">⚙️</span>
        <div>
          <div style="font-size:1rem;font-weight:700">${data.totalLibs} Native Libraries</div>
          <div style="font-size:0.72rem;color:var(--text-muted)">Architectures: ${archBadges || 'None'}</div>
        </div>
      </div>
    </div>

    <!-- Detailed Libraries -->
    ${libCards}
    ${simpleLibs}

    ${data.totalLibs === 0 ? '<div style="padding:20px;text-align:center;color:var(--text-muted)">No native libraries in this APK (pure Java/Kotlin app)</div>' : ''}
  `;
}

// ─── System Editor ───────────────────────

let currentSysBrowsePath = '/system';
let currentSysEditPath = '';
let buildPropData = {};

function initSystemEditor() {
  // Sub-tab switching
  document.querySelectorAll('[data-stab]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-stab]').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('[id^="stab-"]').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(`stab-${btn.dataset.stab}`)?.classList.add('active');
    });
  });

  // Load on tab click
  document.querySelector('[data-tab="system"]')?.addEventListener('click', () => {
    loadPartitionInfo();
    loadBuildProp();
    loadHostsFile();
    loadSystemProps();
    sysNavigate('/system');
  });

  // Build.prop save
  document.getElementById('buildPropSaveBtn')?.addEventListener('click', async () => {
    const path = document.getElementById('buildPropPath')?.textContent || '/system/build.prop';
    const content = document.getElementById('buildPropEditor')?.value;
    const r = await api('/api/system/build-prop', { method: 'POST', body: { path, content } });
    if (r.error) toast(`⚠️ ${r.error}`, 'error');
    else toast(`✅ ${r.message}`, 'success');
  });

  // Build.prop search
  document.getElementById('buildPropSearchBtn')?.addEventListener('click', () => {
    const term = prompt('Search build.prop for:');
    if (!term) return;
    const editor = document.getElementById('buildPropEditor');
    const idx = editor.value.toLowerCase().indexOf(term.toLowerCase());
    if (idx >= 0) { editor.focus(); editor.setSelectionRange(idx, idx + term.length); }
    else toast('Not found', 'warning');
  });

  // Hosts save
  document.getElementById('hostsSaveBtn')?.addEventListener('click', async () => {
    const content = document.getElementById('hostsEditor')?.value;
    const r = await api('/api/system/hosts', { method: 'POST', body: { content } });
    if (r.error) toast(`⚠️ ${r.error}`, 'error');
    else toast(`✅ ${r.message}`, 'success');
  });

  // System prop filter
  document.getElementById('sysPropFilterBtn')?.addEventListener('click', () => loadSystemProps());
  document.getElementById('sysPropFilter')?.addEventListener('keydown', e => { if (e.key === 'Enter') loadSystemProps(); });

  // Set prop
  document.getElementById('sysPropSetBtn')?.addEventListener('click', async () => {
    const key = document.getElementById('sysPropKey')?.value;
    const value = document.getElementById('sysPropValue')?.value;
    if (!key) { toast('⚠️ Enter property key', 'warning'); return; }
    const r = await api('/api/system/props', { method: 'POST', body: { key, value } });
    if (r.error) toast(`⚠️ ${r.error}`, 'error');
    else { toast(`✅ ${key} = ${r.currentValue}`, 'success'); loadSystemProps(); }
  });

  // System browser
  document.getElementById('sysBrowseGoBtn')?.addEventListener('click', () => {
    sysNavigate(document.getElementById('sysBrowsePath')?.value || '/system');
  });
  document.getElementById('sysBrowseUp')?.addEventListener('click', () => {
    const parent = currentSysBrowsePath.split('/').slice(0, -1).join('/') || '/';
    sysNavigate(parent);
  });

  // File editor
  document.getElementById('sysFileCloseBtn')?.addEventListener('click', () => {
    document.getElementById('sysFileEditor').style.display = 'none';
    currentSysEditPath = '';
  });

  document.getElementById('sysFileSaveBtn')?.addEventListener('click', async () => {
    if (!currentSysEditPath) return;
    const content = document.getElementById('sysFileContent')?.value;
    const r = await api('/api/system/write-file', { method: 'POST', body: { path: currentSysEditPath, content } });
    if (r.error) toast(`⚠️ ${r.error}`, 'error');
    else toast(`✅ Saved to ${currentSysEditPath} (backup: ${r.backup})`, 'success');
  });

  document.getElementById('sysChmodBtn')?.addEventListener('click', async () => {
    if (!currentSysEditPath) return;
    const mode = document.getElementById('sysChmodInput')?.value;
    if (!mode) { toast('⚠️ Enter chmod mode (e.g. 644)', 'warning'); return; }
    const r = await api('/api/system/chmod', { method: 'POST', body: { path: currentSysEditPath, mode } });
    if (r.error) toast(`⚠️ ${r.error}`, 'error');
    else { toast(`✅ chmod ${mode} applied`, 'success'); document.getElementById('sysFilePerms').textContent = r.newPerms; }
  });
}

async function loadPartitionInfo() {
  const data = await api('/api/system/partitions');
  const el = document.getElementById('partitionInfo');
  if (!el || data.error) return;

  const rootBadge = data.isRoot
    ? '<span style="padding:2px 8px;border-radius:10px;font-size:0.7rem;background:rgba(0,255,127,0.15);color:var(--accent-green)">✅ Root Access</span>'
    : '<span style="padding:2px 8px;border-radius:10px;font-size:0.7rem;background:rgba(255,107,53,0.15);color:#ff6b35">⚠️ No Root</span>';

  const partHtml = (data.partitions || []).map(p => `
    <div class="perm-risk-item">
      <div class="perm-risk-dot ${p.readOnly ? 'high' : 'low'}"></div>
      <span class="perm-risk-name">${p.mountPoint}</span>
      <span style="font-size:0.68rem;color:var(--text-muted)">${p.device}</span>
      <span style="font-size:0.68rem;color:var(--text-muted)">${p.type}</span>
      <span style="font-size:0.65rem;font-weight:700;color:${p.readOnly ? 'var(--accent-red)' : 'var(--accent-green)'}">${p.readOnly ? 'READ-ONLY' : 'READ-WRITE'}</span>
    </div>
  `).join('');

  el.innerHTML = `
    <div style="margin-bottom:8px">${rootBadge} <span style="font-size:0.7rem;color:var(--text-muted);margin-left:6px">${data.rootUser}</span></div>
    <div class="perm-risk-list">${partHtml || '<div style="padding:6px;color:var(--text-muted)">No partitions found</div>'}</div>
    ${data.diskUsage ? `<pre style="font-size:0.68rem;color:var(--text-muted);margin-top:8px;white-space:pre-wrap">${data.diskUsage}</pre>` : ''}
  `;
}

window.remountPartition = async (partition) => {
  toast(`🔓 Remounting ${partition}...`, 'info');
  const r = await api('/api/system/remount', { method: 'POST', body: { partition } });
  if (r.success) { toast(`✅ ${r.message}`, 'success'); loadPartitionInfo(); }
  else toast(`⚠️ ${r.message}`, 'error');
};

async function loadBuildProp() {
  const data = await api('/api/system/build-prop');
  if (data.error) return;

  buildPropData = data.buildProps || {};
  const paths = Object.keys(buildPropData);
  const tabsEl = document.getElementById('buildPropFileTabs');

  tabsEl.innerHTML = paths.map((p, i) =>
    `<button class="prefs-file-tab ${i === 0 ? 'active' : ''}" data-bp="${p}">${p.replace('/system/', '').replace('/vendor/', 'vendor/')}</button>`
  ).join('');

  if (paths.length > 0) {
    const firstPath = paths[0];
    document.getElementById('buildPropEditor').value = buildPropData[firstPath];
    document.getElementById('buildPropPath').textContent = firstPath;
  }

  document.querySelectorAll('[data-bp]').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('[data-bp]').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      const path = tab.dataset.bp;
      document.getElementById('buildPropEditor').value = buildPropData[path] || '';
      document.getElementById('buildPropPath').textContent = path;
    });
  });
}

async function loadHostsFile() {
  const data = await api('/api/system/hosts');
  if (!data.error) {
    document.getElementById('hostsEditor').value = data.content || '';
  }
}

window.addHostsPreset = (type) => {
  const editor = document.getElementById('hostsEditor');
  const current = editor.value;
  const presets = {
    adblock: [
      '# ── Ad-Block Rules ──',
      '0.0.0.0 ads.google.com', '0.0.0.0 pagead2.googlesyndication.com', '0.0.0.0 googleads.g.doubleclick.net',
      '0.0.0.0 ad.doubleclick.net', '0.0.0.0 ade.googlesyndication.com', '0.0.0.0 adservice.google.com',
      '0.0.0.0 graph.facebook.com', '0.0.0.0 an.facebook.com', '0.0.0.0 ads.facebook.com',
      '0.0.0.0 ads.yahoo.com', '0.0.0.0 ads.twitter.com', '0.0.0.0 ads.reddit.com',
      '0.0.0.0 static.ads-twitter.com', '0.0.0.0 advertising.apple.com',
    ],
    social: [
      '# ── Social Media Blocker ──',
      '0.0.0.0 facebook.com', '0.0.0.0 www.facebook.com', '0.0.0.0 m.facebook.com',
      '0.0.0.0 instagram.com', '0.0.0.0 www.instagram.com',
      '0.0.0.0 twitter.com', '0.0.0.0 www.twitter.com', '0.0.0.0 x.com',
      '0.0.0.0 tiktok.com', '0.0.0.0 www.tiktok.com',
      '0.0.0.0 snapchat.com', '0.0.0.0 www.snapchat.com',
    ],
    tracking: [
      '# ── Anti-Tracking Rules ──',
      '0.0.0.0 analytics.google.com', '0.0.0.0 www.google-analytics.com',
      '0.0.0.0 ssl.google-analytics.com', '0.0.0.0 firebase-settings.crashlytics.com',
      '0.0.0.0 app-measurement.com', '0.0.0.0 settings.crashlytics.com',
      '0.0.0.0 pixel.facebook.com', '0.0.0.0 connect.facebook.net',
      '0.0.0.0 amplitude.com', '0.0.0.0 mixpanel.com', '0.0.0.0 segment.io',
      '0.0.0.0 sentry.io', '0.0.0.0 branch.io', '0.0.0.0 adjust.com',
    ],
    reset: null,
  };

  if (type === 'reset') {
    editor.value = '127.0.0.1 localhost\n::1 ip6-localhost\n';
    toast('🔄 Hosts reset to default', 'info');
    return;
  }

  const lines = presets[type] || [];
  editor.value = current + '\n' + lines.join('\n') + '\n';
  toast(`✅ Added ${lines.length - 1} ${type} rules`, 'success');
};

async function loadSystemProps() {
  const filter = document.getElementById('sysPropFilter')?.value || '';
  const data = await api(`/api/system/props?filter=${encodeURIComponent(filter)}`);
  const el = document.getElementById('sysPropList');
  if (!el || data.error) return;

  const props = data.props || [];
  el.innerHTML = `<div class="perm-risk-list" style="max-height:400px;overflow-y:auto">${props.map(p => `
    <div class="perm-risk-item" style="cursor:pointer" onclick="document.getElementById('sysPropKey').value='${p.key}';document.getElementById('sysPropValue').value='${escapeHtml(p.value).replace(/'/g, "\\'")}'">
      <span class="perm-risk-name" style="font-size:0.7rem">${escapeHtml(p.key)}</span>
      <span style="font-size:0.68rem;color:var(--accent-cyan);max-width:300px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(p.value)}</span>
    </div>
  `).join('')}</div>
  <div style="margin-top:6px;font-size:0.68rem;color:var(--text-muted)">${props.length} properties${filter ? ` matching "${filter}"` : ''} — click a row to edit</div>`;
}

window.sysNavigate = async (path) => {
  currentSysBrowsePath = path;
  document.getElementById('sysBrowsePath').value = path;
  const data = await api(`/api/system/browse?path=${encodeURIComponent(path)}`);
  const el = document.getElementById('sysBrowseList');
  if (!el || data.error) { if (el) el.innerHTML = `<p style="color:var(--accent-red)">⚠️ ${data.error || 'Access denied'}</p>`; return; }

  const files = data.files || [];
  el.innerHTML = `<div style="font-size:0.68rem;color:var(--text-muted);margin-bottom:6px">${path} — ${files.length} items</div>` +
    files.map(f => `
      <div class="perm-risk-item" style="cursor:pointer" onclick="${f.isDir ? `sysNavigate('${f.fullPath}')` : `sysOpenFile('${f.fullPath}')`}">
        <span style="font-size:0.85rem">${f.isDir ? '📁' : f.isLink ? '🔗' : f.name.endsWith('.apk') ? '📦' : f.name.endsWith('.so') ? '⚙️' : f.name.endsWith('.xml') || f.name.endsWith('.conf') || f.name.endsWith('.prop') || f.name.endsWith('.rc') ? '📝' : '📄'}</span>
        <span class="perm-risk-name" style="font-size:0.75rem;${f.isDir ? 'color:var(--accent-cyan)' : ''}">${f.name}</span>
        <span style="font-size:0.65rem;color:var(--text-muted);font-family:var(--font-mono)">${f.perms}</span>
        <span style="font-size:0.65rem;color:var(--text-muted)">${f.owner}:${f.group}</span>
        <span style="font-size:0.65rem;color:var(--text-muted)">${f.size}</span>
      </div>
    `).join('');
};

window.sysOpenFile = async (path) => {
  currentSysEditPath = path;
  const data = await api(`/api/system/read-file?path=${encodeURIComponent(path)}`);

  document.getElementById('sysFileEditor').style.display = 'block';
  document.getElementById('sysFileEditorTitle').textContent = `📝 ${path}`;
  document.getElementById('sysFileContent').value = data.content || '';
  document.getElementById('sysFilePerms').textContent = data.permissions || '';
  document.getElementById('sysFileEditor').scrollIntoView({ behavior: 'smooth' });
};

// ─── Network Inspector (Chrome DevTools Style) ──────

let netPollingInterval = null;
let netSince = 0;
let netRequests = [];
let netSelectedIdx = -1;
let netRecording = false;

function initNetworkCapture() {
  // Detail tab switching
  document.querySelectorAll('[data-rdtab]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-rdtab]').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('[id^="rdtab-"]').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(`rdtab-${btn.dataset.rdtab}`)?.classList.add('active');
    });
  });

  // Network sub-tabs
  document.querySelectorAll('[data-ntab]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-ntab]').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('[id^="ntab-"]').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(`ntab-${btn.dataset.ntab}`)?.classList.add('active');
    });
  });

  document.querySelector('[data-tab="network"]')?.addEventListener('click', () => loadLiveConnections());

  // Record toggle
  document.getElementById('netRecordBtn')?.addEventListener('click', async () => {
    if (netRecording) {
      await api('/api/network/stop-capture', { method: 'POST' });
      stopNetPolling();
      document.getElementById('netRecordBtn').classList.remove('recording');
      document.getElementById('netStatusBar').textContent = `⏸ ${netRequests.length} requests`;
      netRecording = false;
      toast('⏹ Recording stopped', 'info');
    } else {
      netRequests = []; netSince = 0;
      await api('/api/network/start-capture', { method: 'POST' });
      document.getElementById('netRecordBtn').classList.add('recording');
      document.getElementById('netTableEmpty')?.classList.add('hidden');
      netRecording = true;
      startNetPolling();
      toast('🔴 Recording network activity...', 'success');
    }
  });

  // Clear
  document.getElementById('netClearBtn')?.addEventListener('click', () => {
    netRequests = []; netSince = 0; netSelectedIdx = -1;
    renderNetTable();
    document.getElementById('netDetail').style.display = 'none';
    document.getElementById('netTableEmpty')?.classList.remove('hidden');
    document.getElementById('netStatusBar').textContent = '⏸ Cleared';
  });

  // Filters
  document.getElementById('netFilter')?.addEventListener('input', renderNetTable);
  document.getElementById('netTypeSelect')?.addEventListener('change', renderNetTable);

  // Close detail
  document.getElementById('netDetailClose')?.addEventListener('click', () => {
    document.getElementById('netDetail').style.display = 'none';
    netSelectedIdx = -1;
    document.querySelectorAll('.net-tr.selected').forEach(r => r.classList.remove('selected'));
  });

  // Compose toggle
  document.getElementById('netComposeBtn')?.addEventListener('click', () => {
    const c = document.getElementById('netCompose');
    c.style.display = c.style.display === 'none' ? 'block' : 'none';
  });
  document.getElementById('netComposeClose')?.addEventListener('click', () => {
    document.getElementById('netCompose').style.display = 'none';
  });
  document.getElementById('composeSendBtn')?.addEventListener('click', sendComposedRequest);

  // Replay & Edit+Replay
  document.getElementById('netReplayBtn')?.addEventListener('click', () => {
    if (netSelectedIdx < 0) return;
    const req = netRequests[netSelectedIdx];
    const url = req?.url || (req?.remotePort === 443 ? `https://${req.remoteIp}/` : `http://${req.remoteIp}:${req.remotePort}/`);
    replayRequest(url, 'GET', {}, '');
  });
  document.getElementById('netEditReplayBtn')?.addEventListener('click', () => {
    if (netSelectedIdx < 0) return;
    const req = netRequests[netSelectedIdx];
    document.getElementById('netCompose').style.display = 'block';
    document.getElementById('composeUrl').value = req?.url || (req?.remotePort === 443 ? `https://${req.remoteIp}/` : `http://${req.remoteIp}:${req.remotePort}/`);
    document.getElementById('netCompose').scrollIntoView({ behavior: 'smooth' });
  });
  document.getElementById('netCopyUrlBtn')?.addEventListener('click', () => {
    if (netSelectedIdx < 0) return;
    const req = netRequests[netSelectedIdx];
    navigator.clipboard.writeText(req?.url || `${req.remoteIp}:${req.remotePort}`).then(() => toast('📋 Copied', 'success'));
  });

  // Refresh buttons
  document.getElementById('refreshConnsBtn')?.addEventListener('click', loadLiveConnections);
  document.getElementById('refreshDnsBtn')?.addEventListener('click', loadDnsLog);
  document.getElementById('refreshStatsBtn')?.addEventListener('click', loadTrafficStats);
}

function startNetPolling() { if (netPollingInterval) return; netPollingInterval = setInterval(pollNet, 2500); pollNet(); }
function stopNetPolling() { if (netPollingInterval) { clearInterval(netPollingInterval); netPollingInterval = null; } }

async function pollNet() {
  const data = await api(`/api/network/capture-data?since=${netSince}`);
  if (!data || data.error) return;
  if (data.requests?.length > 0) { netRequests.push(...data.requests); netSince = data.newSince; renderNetTable(); document.getElementById('netTableEmpty')?.classList.add('hidden'); }
  document.getElementById('netStatusBar').textContent = `${data.active ? '🔴 ' : '⏸ '}${netRequests.length} request${netRequests.length !== 1 ? 's' : ''}`;
  if (!data.active && netRecording) { netRecording = false; stopNetPolling(); document.getElementById('netRecordBtn').classList.remove('recording'); }
}

function renderNetTable() {
  const filter = (document.getElementById('netFilter')?.value || '').toLowerCase();
  const typeFilter = document.getElementById('netTypeSelect')?.value || 'all';
  const tbody = document.getElementById('netTableBody');
  if (!tbody) return;
  let items = netRequests;
  if (filter) items = items.filter(r => (r.app + r.remoteIp + r.protocol + (r.url || '')).toLowerCase().includes(filter));
  if (typeFilter !== 'all') items = items.filter(r => r.protocol === typeFilter || r.type === typeFilter);

  tbody.innerHTML = items.map(r => {
    const idx = netRequests.indexOf(r);
    const name = r.url ? (() => { try { return new URL(r.url).pathname; } catch { return r.remoteIp; } })() : r.remoteIp;
    const proto = (r.protocol || 'TCP').toLowerCase();
    const sc = r.statusCode || '';
    const scCls = sc >= 200 && sc < 300 ? 's2xx' : sc >= 300 && sc < 400 ? 's3xx' : sc >= 400 && sc < 500 ? 's4xx' : sc >= 500 ? 's5xx' : '';
    return `<tr class="net-tr${idx === netSelectedIdx ? ' selected' : ''}" data-idx="${idx}">
      <td style="color:var(--text-muted);font-size:0.6rem">${idx + 1}</td>
      <td class="net-td-name" title="${r.url || r.remoteIp}">${name}</td>
      <td class="net-td-status ${scCls}">${sc || '—'}</td>
      <td><span class="net-td-proto net-proto-${proto}">${r.protocol}</span></td>
      <td class="net-td-app" title="${r.app}">${(r.app || '').split('.').pop()}</td>
      <td style="color:var(--text-muted)">${r.remotePort}</td>
      <td class="net-td-state" style="color:${r.state === 'ESTABLISHED' ? 'var(--accent-green)' : 'var(--text-muted)'}">${r.state || ''}</td>
      <td class="net-td-time">${r.time}</td>
    </tr>`;
  }).join('');

  tbody.querySelectorAll('.net-tr').forEach(row => {
    row.addEventListener('click', () => {
      netSelectedIdx = parseInt(row.dataset.idx);
      tbody.querySelectorAll('.net-tr').forEach(r => r.classList.remove('selected'));
      row.classList.add('selected');
      showRequestDetail(netRequests[netSelectedIdx]);
    });
  });
}

function showRequestDetail(req) {
  const detail = document.getElementById('netDetail');
  detail.style.display = 'flex';
  const host = req.url ? (() => { try { return new URL(req.url).hostname; } catch { return req.remoteIp; } })() : req.remoteIp;
  document.getElementById('netDetailTitle').textContent = `${req.protocol} ${host}:${req.remotePort}`;
  const targetUrl = req.url || (req.remotePort === 443 ? `https://${req.remoteIp}/` : `http://${req.remoteIp}:${req.remotePort}/`);
  detail.dataset.targetUrl = targetUrl;

  // Headers tab
  document.getElementById('rdtab-headers').innerHTML = `
    <div class="net-hdr-section"><div class="net-hdr-title">▶ General</div>
      <div class="net-general-row"><span class="net-general-key">Request URL:</span><span class="net-general-val">${escapeHtml(targetUrl)}</span></div>
      <div class="net-general-row"><span class="net-general-key">Remote Address:</span><span class="net-general-val">${req.remoteIp}:${req.remotePort}</span></div>
      <div class="net-general-row"><span class="net-general-key">Protocol:</span><span class="net-general-val">${req.protocol}</span></div>
      <div class="net-general-row"><span class="net-general-key">State:</span><span class="net-general-val" style="color:${req.state === 'ESTABLISHED' ? 'var(--accent-green)' : 'var(--accent-orange)'}">${req.state}</span></div>
      <div class="net-general-row"><span class="net-general-key">App / UID:</span><span class="net-general-val">${req.app}</span></div>
      <div class="net-general-row"><span class="net-general-key">Captured:</span><span class="net-general-val">${req.time}</span></div>
    </div>
    <div class="net-hdr-section"><div class="net-hdr-title">▶ Request Headers <button class="btn btn-xs btn-ghost" onclick="fetchRequestHeaders()" style="font-size:0.6rem">🔄 Fetch</button></div>
      <div id="netReqHeaders"><span style="font-size:0.68rem;color:var(--text-muted)">Click Fetch to retrieve headers via HEAD request</span></div>
    </div>
    <div class="net-hdr-section"><div class="net-hdr-title">▶ Response Headers</div>
      <div id="netRespHeaders"><span style="font-size:0.68rem;color:var(--text-muted)">Click Fetch or Replay to see response headers</span></div>
    </div>`;

  // Payload tab
  document.getElementById('rdtab-payload').innerHTML = `
    <div class="net-hdr-section"><div class="net-hdr-title">▶ Modify & Re-send</div>
      <div style="display:flex;gap:6px;margin-bottom:6px"><label style="font-size:0.65rem;font-weight:600;color:var(--text-muted)">Method</label>
        <select class="net-type-select" id="detailMethod"><option>GET</option><option>POST</option><option>PUT</option><option>PATCH</option><option>DELETE</option><option>HEAD</option></select>
      </div>
      <label style="font-size:0.65rem;font-weight:600;color:var(--text-muted)">Headers</label>
      <textarea class="editor-textarea" id="detailHeaders" style="height:60px;border:1px solid var(--border);border-radius:var(--radius-sm);font-size:0.68rem;margin:4px 0" placeholder="Content-Type: application/json"></textarea>
      <label style="font-size:0.65rem;font-weight:600;color:var(--text-muted)">Body</label>
      <textarea class="editor-textarea" id="detailBody" style="height:80px;border:1px solid var(--border);border-radius:var(--radius-sm);font-size:0.68rem;margin:4px 0" placeholder='{"key":"value"}'></textarea>
      <button class="btn btn-xs btn-primary" onclick="sendDetailRequest()">▶ Send Modified Request</button>
    </div>`;

  // Preview / Response / Timing (placeholder)
  document.getElementById('rdtab-preview').innerHTML = '<div style="color:var(--text-muted);font-size:0.72rem"><p>Click <strong>🔄 Replay</strong> to fetch and preview the response.</p></div>';
  document.getElementById('rdtab-response').innerHTML = '<div style="color:var(--text-muted);font-size:0.72rem"><p>Click <strong>🔄 Replay</strong> to view raw response body.</p></div>';
  document.getElementById('rdtab-timing').innerHTML = `<div class="net-hdr-section"><div class="net-hdr-title">▶ Timing</div>
    <div class="net-general-row"><span class="net-general-key">Captured:</span><span class="net-general-val">${req.time}</span></div>
    <div style="margin-top:8px;font-size:0.68rem;color:var(--text-muted)">Replay request for full timing breakdown.</div></div>`;

  // Activate headers tab
  document.querySelectorAll('[data-rdtab]').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('[id^="rdtab-"]').forEach(p => p.classList.remove('active'));
  document.querySelector('[data-rdtab="headers"]')?.classList.add('active');
  document.getElementById('rdtab-headers')?.classList.add('active');
}

window.fetchRequestHeaders = async () => {
  const url = document.getElementById('netDetail')?.dataset?.targetUrl;
  if (!url) return;
  document.getElementById('netReqHeaders').innerHTML = '<span style="color:var(--text-muted)">Fetching...</span>';
  const r = await api('/api/network/send-request', { method: 'POST', body: { url, method: 'HEAD', headers: {}, body: '' } });
  if (r.error) { document.getElementById('netReqHeaders').innerHTML = `<span style="color:var(--accent-red)">${r.error}</span>`; return; }
  let h = ''; try { h = new URL(url).hostname; } catch { h = url; }
  let p = '/'; try { p = new URL(url).pathname; } catch {}
  document.getElementById('netReqHeaders').innerHTML = `<table class="net-hdr-table">
    <tr><td class="net-hdr-key">:method</td><td class="net-hdr-val">HEAD</td></tr>
    <tr><td class="net-hdr-key">:scheme</td><td class="net-hdr-val">${url.startsWith('https') ? 'https' : 'http'}</td></tr>
    <tr><td class="net-hdr-key">:authority</td><td class="net-hdr-val">${h}</td></tr>
    <tr><td class="net-hdr-key">:path</td><td class="net-hdr-val">${p}</td></tr></table>`;
  document.getElementById('netRespHeaders').innerHTML = `<table class="net-hdr-table">
    <tr><td class="net-hdr-key">Status</td><td class="net-hdr-val" style="color:${r.statusCode < 400 ? 'var(--accent-green)' : 'var(--accent-red)'};font-weight:700">${r.statusCode}</td></tr>
    ${Object.entries(r.responseHeaders || {}).map(([k, v]) => `<tr><td class="net-hdr-key">${escapeHtml(k)}</td><td class="net-hdr-val">${escapeHtml(v)}</td></tr>`).join('')}
  </table>`;
};

async function replayRequest(url, method = 'GET', headers = {}, body = '') {
  toast('🔄 Replaying...', 'info');
  const r = await api('/api/network/send-request', { method: 'POST', body: { url, method, headers, body } });
  if (r.error) { toast(`⚠️ ${r.error}`, 'error'); return; }
  window.fetchRequestHeaders();

  // Preview
  let prev = '';
  if (r.contentType?.includes('json')) {
    try { prev = `<pre class="net-response-pre" style="color:var(--accent-cyan)">${escapeHtml(JSON.stringify(JSON.parse(r.body), null, 2))}</pre>`; }
    catch { prev = `<pre class="net-response-pre">${escapeHtml(r.body)}</pre>`; }
  } else if (r.contentType?.includes('html')) {
    prev = `<iframe srcdoc="${escapeHtml(r.body)}" style="width:100%;height:250px;border:1px solid var(--border);border-radius:var(--radius-sm);background:white"></iframe>`;
  } else { prev = `<pre class="net-response-pre">${escapeHtml(r.body?.substring(0, 5000) || '')}</pre>`; }

  document.getElementById('rdtab-preview').innerHTML = `<div class="net-hdr-section"><div class="net-hdr-title">▶ Preview</div>
    <div class="net-general-row"><span class="net-general-key">Status:</span><span class="net-general-val" style="color:${r.statusCode < 400 ? 'var(--accent-green)' : 'var(--accent-red)'};font-weight:700">${r.statusCode}</span></div>
    <div class="net-general-row"><span class="net-general-key">Content-Type:</span><span class="net-general-val">${r.contentType}</span></div>
    <div class="net-general-row"><span class="net-general-key">Size:</span><span class="net-general-val">${r.size} bytes</span></div></div>${prev}`;

  document.getElementById('rdtab-response').innerHTML = `<div class="net-hdr-section"><div class="net-hdr-title">▶ Raw Response (${r.size} bytes)</div>
    <pre class="net-response-pre">${escapeHtml(r.body?.substring(0, 10000) || '')}</pre></div>
    <div class="net-hdr-section"><div class="net-hdr-title">▶ Raw Headers</div>
    <pre class="net-response-pre">${escapeHtml(r.responseHeadersRaw || '')}</pre></div>`;

  document.getElementById('rdtab-timing').innerHTML = `<div class="net-hdr-section"><div class="net-hdr-title">▶ Timing</div>
    <div class="net-general-row"><span class="net-general-key">Total:</span><span class="net-general-val" style="font-weight:700">${(r.time * 1000).toFixed(0)} ms</span></div>
    <div class="net-general-row"><span class="net-general-key">Status:</span><span class="net-general-val">${r.statusCode}</span></div>
    <div class="net-general-row"><span class="net-general-key">Size:</span><span class="net-general-val">${r.size} bytes</span></div>
    ${r.redirectUrl ? `<div class="net-general-row"><span class="net-general-key">Redirect:</span><span class="net-general-val">${escapeHtml(r.redirectUrl)}</span></div>` : ''}
    <div style="margin-top:10px;height:6px;border-radius:3px;background:rgba(255,255,255,0.06);overflow:hidden"><div style="height:100%;width:100%;background:linear-gradient(90deg,var(--accent-cyan),var(--accent-green));border-radius:3px"></div></div>
    <div style="font-size:0.62rem;color:var(--text-muted);margin-top:4px;text-align:right">${(r.time * 1000).toFixed(0)} ms</div></div>`;

  if (netSelectedIdx >= 0) { netRequests[netSelectedIdx].statusCode = r.statusCode; netRequests[netSelectedIdx].url = url; renderNetTable(); }
  toast(`✅ ${r.statusCode} — ${(r.time * 1000).toFixed(0)}ms — ${r.size} bytes`, 'success');
}

window.sendDetailRequest = async () => {
  const url = document.getElementById('netDetail')?.dataset?.targetUrl;
  const method = document.getElementById('detailMethod')?.value || 'GET';
  const hdrRaw = document.getElementById('detailHeaders')?.value || '';
  const body = document.getElementById('detailBody')?.value || '';
  const headers = {};
  hdrRaw.split('\n').forEach(l => { const i = l.indexOf(':'); if (i > 0) headers[l.substring(0, i).trim()] = l.substring(i + 1).trim(); });
  await replayRequest(url, method, headers, body);
};

async function sendComposedRequest() {
  const url = document.getElementById('composeUrl')?.value;
  const method = document.getElementById('composeMethod')?.value || 'GET';
  const hdrRaw = document.getElementById('composeHeaders')?.value || '';
  const body = document.getElementById('composeBody')?.value || '';
  if (!url) { toast('⚠️ Enter a URL', 'warning'); return; }
  const headers = {};
  hdrRaw.split('\n').forEach(l => { const i = l.indexOf(':'); if (i > 0) headers[l.substring(0, i).trim()] = l.substring(i + 1).trim(); });
  const el = document.getElementById('composeResult');
  el.innerHTML = '<div style="color:var(--text-muted)">Sending...</div>';
  const r = await api('/api/network/send-request', { method: 'POST', body: { url, method, headers, body } });
  if (r.error) { el.innerHTML = `<div style="color:var(--accent-red)">⚠️ ${r.error}</div>`; return; }
  const sc = r.statusCode < 400 ? 'var(--accent-green)' : r.statusCode < 500 ? 'var(--accent-orange)' : 'var(--accent-red)';
  el.innerHTML = `<div class="net-hdr-section"><div style="display:flex;gap:10px;align-items:center;margin-bottom:8px">
    <span style="font-size:1.2rem;font-weight:900;color:${sc}">${r.statusCode}</span>
    <span style="font-size:0.72rem;color:var(--text-muted)">${method} ${url}</span>
    <span style="font-size:0.68rem;color:var(--text-muted)">${(r.time * 1000).toFixed(0)}ms • ${r.size}B</span></div></div>
    <div class="net-hdr-section"><div class="net-hdr-title">▶ Response Headers</div><table class="net-hdr-table">
    ${Object.entries(r.responseHeaders || {}).map(([k, v]) => `<tr><td class="net-hdr-key">${escapeHtml(k)}</td><td class="net-hdr-val">${escapeHtml(v)}</td></tr>`).join('')}
    </table></div>
    <div class="net-hdr-section"><div class="net-hdr-title">▶ Response Body</div><pre class="net-response-pre">${escapeHtml(r.body?.substring(0, 5000) || '')}</pre></div>`;
}

async function loadLiveConnections() {
  const el = document.getElementById('liveConnList');
  if (!el) return;
  el.innerHTML = '<div style="color:var(--text-muted);padding:10px">Loading...</div>';
  const data = await api('/api/network/connections');
  if (data.error) { el.innerHTML = `<p style="color:var(--accent-red)">⚠️ ${data.error}</p>`; return; }
  const conns = data.connections || []; const byApp = data.byApp || {}; const apps = Object.keys(byApp);
  const protocols = {}; conns.forEach(c => { protocols[c.protocol] = (protocols[c.protocol]||0) + 1; });
  let html = `<div class="dex-header-info" style="background:linear-gradient(135deg,rgba(0,212,255,0.06),rgba(139,92,246,0.04));border-color:rgba(0,212,255,0.2)">
    <div style="display:flex;align-items:center;gap:10px"><span style="font-size:1.2rem">🔌</span><div>
      <div style="font-weight:700">${conns.length} Active Connections</div>
      <div style="font-size:0.72rem;color:var(--text-muted)">${apps.length} apps • ${Object.entries(protocols).map(([k,v]) => `${v} ${k}`).join(', ')}</div>
    </div></div></div>`;
  apps.sort((a, b) => byApp[b].length - byApp[a].length).forEach(app => {
    const ac = byApp[app]; const s = app.split('.').pop();
    html += `<div class="db-card" style="cursor:pointer" onclick="this.querySelector('.lib-card-details').style.display=this.querySelector('.lib-card-details').style.display==='block'?'none':'block'">
      <div class="db-card-header"><span class="db-card-name" style="font-size:0.82rem">📱 ${s}</span><span class="db-card-size">${ac.length} conn${ac.length>1?'s':''}</span></div>
      <div style="font-size:0.65rem;color:var(--text-muted);margin-top:2px">${app}</div>
      <div class="lib-card-details" style="display:none;margin-top:8px">${ac.map(c => `<div class="perm-risk-item" style="font-size:0.68rem">
        <div class="perm-risk-dot ${c.state==='ESTABLISHED'?'low':'medium'}"></div>
        <span style="font-family:var(--font-mono)">${c.remoteIp}:${c.remotePort}</span>
        <span style="color:var(--text-muted)">${c.protocol}</span>
        <span style="color:${c.state==='ESTABLISHED'?'var(--accent-green)':'var(--accent-orange)'}">${c.state}</span></div>`).join('')}
      </div></div>`;
  });
  el.innerHTML = html;
}

async function loadDnsLog() {
  const el = document.getElementById('dnsLogList'); if (!el) return;
  el.innerHTML = '<div style="color:var(--text-muted);padding:10px">Loading...</div>';
  const data = await api('/api/network/dns-log');
  if (data.error) { el.innerHTML = `<p style="color:var(--accent-red)">⚠️ ${data.error}</p>`; return; }
  const q = data.queries || [];
  let html = `<div style="font-size:0.75rem;font-weight:700;margin-bottom:6px">📝 ${q.length} DNS Entries</div>`;
  html += `<div class="perm-risk-list" style="max-height:400px;overflow-y:auto">${q.map(e => `<div class="perm-risk-item">
    <span style="font-size:0.62rem;color:var(--text-muted);min-width:80px">${e.time}</span>
    ${e.domain ? `<span style="font-size:0.72rem;font-weight:600;color:var(--accent-cyan)">${e.domain}</span>` : ''}
    <span style="font-size:0.62rem;color:var(--text-muted);flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(e.raw)}</span></div>`).join('')}</div>`;
  if (data.dnsCache) html += `<div style="margin-top:10px"><div style="font-size:0.75rem;font-weight:700;margin-bottom:4px">🗄️ DNS Cache</div><pre class="net-response-pre" style="max-height:200px">${escapeHtml(data.dnsCache)}</pre></div>`;
  el.innerHTML = html;
}

async function loadTrafficStats() {
  const el = document.getElementById('trafficStatsList'); if (!el) return;
  el.innerHTML = '<div style="color:var(--text-muted);padding:10px">Loading...</div>';
  const data = await api('/api/network/stats');
  if (data.error) { el.innerHTML = `<p style="color:var(--accent-red)">⚠️ ${data.error}</p>`; return; }
  const t = data.appTraffic || []; const mx = t.length > 0 ? (t[0].rxBytes + t[0].txBytes) : 1;
  let html = `<div style="font-size:0.75rem;font-weight:700;margin-bottom:8px">📊 Per-App Traffic (${t.length} apps)</div>`;
  html += t.map(a => { const pct = Math.max(2, ((a.rxBytes+a.txBytes)/mx)*100);
    return `<div class="perm-risk-item" style="flex-direction:column;align-items:stretch;gap:4px;padding:8px 10px">
      <div style="display:flex;justify-content:space-between"><span style="font-size:0.75rem;font-weight:600">${(a.package||'').split('.').pop()}</span><span style="font-size:0.68rem;font-weight:700;color:var(--accent-cyan)">${a.total}</span></div>
      <div style="font-size:0.62rem;color:var(--text-muted)">${a.package}</div>
      <div style="display:flex;gap:8px;font-size:0.65rem"><span style="color:var(--accent-green)">⬇ ${a.rx}</span><span style="color:var(--accent-orange)">⬆ ${a.tx}</span></div>
      <div style="height:4px;border-radius:2px;background:rgba(255,255,255,0.06);overflow:hidden"><div style="height:100%;width:${pct}%;background:linear-gradient(90deg,var(--accent-cyan),var(--accent-purple));border-radius:2px"></div></div></div>`; }).join('');
  el.innerHTML = html || '<div style="padding:10px;color:var(--text-muted)">No data</div>';
}

// --- Terminal ----------------------------

// ─── Terminal ────────────────────────────

function initTerminal() {
  const input = document.getElementById('terminalInput');
  const btn = document.getElementById('terminalSend');

  const helpCmds = {
    'help': 'Show help', 'clear': 'Clear terminal',
    'getprop ro.product.model': 'Device model', 'pm list packages -3': 'Third-party apps',
    'dumpsys battery': 'Battery info', 'df /data': 'Storage',
    'top -n 1 -b | head -20': 'Processes', 'cat /proc/meminfo | head -5': 'Memory',
    'wm size': 'Resolution', 'wm density': 'DPI',
    'settings list system': 'System settings', 'settings list global': 'Global settings',
    'settings list secure': 'Secure settings', 'ip address': 'Network',
    'dumpsys cpuinfo | head -10': 'CPU info', 'cat /sys/class/thermal/thermal_zone0/temp': 'CPU temp',
    'logcat -d -t 20': 'Recent logs', 'getprop ro.build.version.security_patch': 'Security patch',
    'dumpsys notification --noredact | head -30': 'Recent notifications',
    'screencap -p /sdcard/screenshot.png': 'Save screenshot to phone',
  };

  async function run() {
    const cmd = input.value.trim(); if (!cmd) return;
    state.terminalHistory.push(cmd); state.historyIndex = state.terminalHistory.length; input.value = '';
    appendTerm(cmd, 'terminal-cmd');
    if (cmd === 'help') { appendTerm('Commands:', 'terminal-system'); Object.entries(helpCmds).forEach(([c, d]) => appendTerm(`  ${c.padEnd(50)} ${d}`, 'terminal-output-line')); return; }
    if (cmd === 'clear') { document.getElementById('terminalOutput').innerHTML = ''; return; }
    const r = await api('/api/shell', { method: 'POST', body: { command: cmd } });
    r.error ? appendTerm(`Error: ${r.error}`, 'terminal-error') : (r.output || '').split('\n').forEach(l => appendTerm(l, 'terminal-output-line'));
  }

  btn.addEventListener('click', run);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') run();
    else if (e.key === 'ArrowUp') { e.preventDefault(); if (state.historyIndex > 0) { state.historyIndex--; input.value = state.terminalHistory[state.historyIndex]; } }
    else if (e.key === 'ArrowDown') { e.preventDefault(); if (state.historyIndex < state.terminalHistory.length - 1) { state.historyIndex++; input.value = state.terminalHistory[state.historyIndex]; } else { state.historyIndex = state.terminalHistory.length; input.value = ''; } }
  });
}

function appendTerm(text, cls) {
  const o = document.getElementById('terminalOutput');
  const l = document.createElement('div'); l.className = `terminal-line ${cls}`; l.textContent = text;
  o.appendChild(l); o.scrollTop = o.scrollHeight;
}

// ─── Connection Status ───────────────────

function updateConnectionStatus(connected) {
  const dot = document.querySelector('.pulse-dot');
  const text = document.getElementById('connectionText');
  dot.classList.toggle('connected', connected);
  text.textContent = connected ? 'Connected' : 'Disconnected';
  text.style.color = connected ? 'var(--accent-green)' : 'var(--accent-red)';
}

// ─── WebSocket ───────────────────────────

function initWebSocket() {
  try {
    const ws = new WebSocket('ws://localhost:3001/ws');
    ws.onmessage = (e) => {
      try {
        const d = JSON.parse(e.data);
        if (d.type === 'status') {
          updateConnectionStatus(d.connected);
          if (d.battery?.level) document.getElementById('batteryStatus').textContent = `🔋 ${d.battery.level}%`;
          if (d.cpu?.temp && d.cpu.temp !== '?') document.getElementById('cpuTempStatus').textContent = `🌡️ ${d.cpu.temp}°C`;
        }
      } catch {}
    };
    ws.onclose = () => setTimeout(initWebSocket, 5000);
    ws.onerror = () => ws.close();
  } catch {}
}

// ─── Utilities ───────────────────────────

function toast(msg, type = 'info') {
  const c = document.getElementById('toastContainer');
  const el = document.createElement('div'); el.className = `toast toast-${type}`; el.textContent = msg;
  c.appendChild(el);
  setTimeout(() => { el.classList.add('toast-exit'); setTimeout(() => el.remove(), 300); }, 3500);
}

function showModal(title, body, actions) {
  const o = document.getElementById('modalOverlay');
  document.getElementById('modalHeader').innerHTML = title;
  document.getElementById('modalBody').innerHTML = body;
  const a = document.getElementById('modalActions'); a.innerHTML = '';
  actions.forEach(act => { const b = document.createElement('button'); b.className = act.class; b.textContent = act.text; b.addEventListener('click', act.action); a.appendChild(b); });
  o.classList.add('visible');
}

function closeModal() { document.getElementById('modalOverlay').classList.remove('visible'); }
document.getElementById('modalOverlay')?.addEventListener('click', (e) => { if (e.target === e.currentTarget) closeModal(); });

function show(id) { const el = document.getElementById(id); if (el) el.style.display = 'flex'; }
function hide(id) { const el = document.getElementById(id); if (el) el.style.display = 'none'; }
function showEl(id, html) { const el = document.getElementById(id); if (el) { el.style.display = 'block'; el.innerHTML = html; } }
function setVal(id, val) { const el = document.getElementById(id); if (el) el.textContent = val; }
function setBar(id, pct) { const el = document.getElementById(id); if (el) el.style.width = Math.min(100, parseFloat(pct) || 0) + '%'; }
function escapeHtml(s) { const d = document.createElement('div'); d.textContent = s; return d.innerHTML; }

// ─── Init ────────────────────────────────

document.addEventListener('DOMContentLoaded', () => {
  initTabs(); initRefresh(); initTerminal(); initFileSearch(); initDecompiler(); initDexEditor(); initSystemEditor(); initNetworkCapture(); loadDeviceInfo(); initWebSocket();
});
