import express from 'express';
import cors from 'cors';
import { WebSocketServer } from 'ws';
import { createServer } from 'http';
import { execFile as execFileCb } from 'child_process';
import adb from './adb.js';
import { bloatwareDb, tweaksDb } from './bloatware-db.js';
import { hiddenFeaturesDb, secretCodes, bootModes } from './hidden-features-db.js';

const app = express();
const PORT = 3001;

app.use(cors());
app.use(express.json());

// ─────────────────────────────────────────
// DEVICE ENDPOINTS
// ─────────────────────────────────────────

app.get('/api/device', async (req, res) => {
  try {
    const devices = await adb.getDevices();
    if (devices.length === 0) {
      return res.json({ connected: false, error: 'No device connected. Enable USB Debugging and connect via USB.' });
    }
    if (devices[0].status === 'unauthorized') {
      return res.json({ connected: false, error: 'Device unauthorized. Check your phone for the USB debugging authorization prompt and tap "Allow".' });
    }
    const info = await adb.getDeviceInfo();
    res.json({ connected: true, ...info });
  } catch (err) {
    res.json({ connected: false, error: err.message });
  }
});

app.get('/api/device/devices', async (req, res) => {
  try {
    const devices = await adb.getDevices();
    res.json({ devices });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────
// PACKAGE ENDPOINTS
// ─────────────────────────────────────────

app.get('/api/packages', async (req, res) => {
  try {
    const type = req.query.type || 'all';
    const packages = await adb.getPackages(type);

    const enriched = packages.map(pkg => {
      const bloatEntry = bloatwareDb.find(b => b.pkg === pkg);
      return {
        package: pkg,
        name: bloatEntry?.name || pkg.split('.').pop(),
        isBloatware: !!bloatEntry,
        category: bloatEntry?.category || 'User/System',
        safety: bloatEntry?.safety || 'unknown',
        description: bloatEntry?.desc || '',
      };
    });

    res.json({ packages: enriched, total: enriched.length });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/packages/bloatware', async (req, res) => {
  try {
    const installed = await adb.getPackages('all');
    const disabledPkgs = await adb.getPackages('disabled');

    const found = bloatwareDb
      .filter(b => installed.includes(b.pkg))
      .map(b => ({
        ...b,
        installed: true,
        disabled: disabledPkgs.includes(b.pkg),
      }));

    const categories = {};
    found.forEach(b => {
      if (!categories[b.category]) categories[b.category] = [];
      categories[b.category].push(b);
    });

    res.json({ bloatware: found, categories, total: found.length });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/packages/uninstall', async (req, res) => {
  try {
    const { package: pkg } = req.body;
    if (!pkg) return res.status(400).json({ error: 'Package name required' });
    const result = await adb.uninstallPackage(pkg);
    res.json({ success: true, result, message: `${pkg} removed for current user` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/packages/disable', async (req, res) => {
  try {
    const { package: pkg } = req.body;
    if (!pkg) return res.status(400).json({ error: 'Package name required' });
    const result = await adb.disablePackage(pkg);
    res.json({ success: true, result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/packages/enable', async (req, res) => {
  try {
    const { package: pkg } = req.body;
    if (!pkg) return res.status(400).json({ error: 'Package name required' });
    const result = await adb.enablePackage(pkg);
    res.json({ success: true, result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/packages/reinstall', async (req, res) => {
  try {
    const { package: pkg } = req.body;
    if (!pkg) return res.status(400).json({ error: 'Package name required' });
    const result = await adb.reinstallPackage(pkg);
    res.json({ success: true, result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/packages/bulk-uninstall', async (req, res) => {
  try {
    const { packages } = req.body;
    if (!packages?.length) return res.status(400).json({ error: 'Package list required' });

    const results = [];
    for (const pkg of packages) {
      try {
        const result = await adb.uninstallPackage(pkg);
        results.push({ package: pkg, success: true, result });
      } catch (err) {
        results.push({ package: pkg, success: false, error: err.message });
      }
    }

    res.json({
      results,
      succeeded: results.filter(r => r.success).length,
      failed: results.filter(r => !r.success).length,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/packages/force-stop', async (req, res) => {
  try {
    const { package: pkg } = req.body;
    if (!pkg) return res.status(400).json({ error: 'Package name required' });
    await adb.forceStop(pkg);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/packages/clear-cache', async (req, res) => {
  try {
    const { package: pkg } = req.body;
    if (!pkg) return res.status(400).json({ error: 'Package name required' });
    await adb.clearCache(pkg);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────
// APP PERMISSIONS
// ─────────────────────────────────────────

app.get('/api/packages/:pkg/permissions', async (req, res) => {
  try {
    const { pkg } = req.params;
    const output = await adb.shell(`dumpsys package ${pkg} | grep -A 200 "runtime permissions"`);
    const permissions = [];
    const lines = output.split('\n');
    for (const line of lines) {
      const match = line.trim().match(/^(android\.permission\.\w+):\s*granted=(\w+)/);
      if (match) {
        permissions.push({ permission: match[1], granted: match[2] === 'true' });
      }
    }
    res.json({ package: pkg, permissions });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/packages/:pkg/permissions', async (req, res) => {
  try {
    const { pkg } = req.params;
    const { permission, grant } = req.body;
    const action = grant ? 'grant' : 'revoke';
    const result = await adb.shell(`pm ${action} ${pkg} ${permission}`);
    res.json({ success: true, result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────
// TWEAKS ENDPOINTS
// ─────────────────────────────────────────

app.get('/api/tweaks', async (req, res) => {
  try {
    const tweaksWithStatus = await Promise.all(
      tweaksDb.map(async (tweak) => {
        let active = false;
        try {
          if (tweak.check) {
            const value = await adb.shell(tweak.check);
            if (tweak.activeValue !== null) {
              active = value.trim() === tweak.activeValue;
            }
          }
        } catch { /* ignore */ }
        return { ...tweak, active };
      })
    );

    const categories = {};
    tweaksWithStatus.forEach(t => {
      if (!categories[t.category]) categories[t.category] = [];
      categories[t.category].push(t);
    });

    res.json({ tweaks: tweaksWithStatus, categories });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/tweaks/apply', async (req, res) => {
  try {
    const { id, revert } = req.body;
    // Search in both tweaks and hidden features
    const tweak = tweaksDb.find(t => t.id === id) || hiddenFeaturesDb.find(t => t.id === id);
    if (!tweak) return res.status(404).json({ error: 'Tweak not found' });

    const commands = revert ? tweak.revert : tweak.commands;
    const results = [];

    for (const cmd of commands) {
      try {
        const result = await adb.shell(cmd);
        results.push({ command: cmd, success: true, result });
      } catch (err) {
        results.push({ command: cmd, success: false, error: err.message });
      }
    }

    res.json({
      success: results.every(r => r.success),
      action: revert ? 'reverted' : 'applied',
      results,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────
// HIDDEN FEATURES ENDPOINTS
// ─────────────────────────────────────────

app.get('/api/hidden-features', async (req, res) => {
  try {
    const featuresWithStatus = await Promise.all(
      hiddenFeaturesDb.map(async (feat) => {
        let active = false;
        try {
          if (feat.check) {
            const value = await adb.shell(feat.check);
            if (feat.activeValue !== null) {
              active = value.trim() === feat.activeValue;
            }
          }
        } catch { /* ignore */ }
        return { ...feat, active };
      })
    );

    const categories = {};
    featuresWithStatus.forEach(f => {
      if (!categories[f.category]) categories[f.category] = [];
      categories[f.category].push(f);
    });

    res.json({ features: featuresWithStatus, categories, total: featuresWithStatus.length });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/secret-codes', (req, res) => {
  res.json({ codes: secretCodes });
});

// ─────────────────────────────────────────
// BOOT OPTIONS
// ─────────────────────────────────────────

app.get('/api/boot-modes', (req, res) => {
  res.json({ modes: bootModes });
});

app.post('/api/reboot', async (req, res) => {
  try {
    const { mode } = req.body;
    const bootMode = bootModes.find(b => b.id === mode);
    if (!bootMode) return res.status(404).json({ error: 'Boot mode not found' });
    await adb.shell(bootMode.command);
    res.json({ success: true, message: `Rebooting into ${bootMode.name}...` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────
// SYSTEM MONITOR
// ─────────────────────────────────────────

app.get('/api/monitor', async (req, res) => {
  try {
    const [cpuRaw, memRaw, batteryRaw, networkRaw, uptimeRaw, thermalRaw] = await Promise.all([
      adb.shell('top -n 1 -b | head -5').catch(() => ''),
      adb.shell('cat /proc/meminfo | head -4').catch(() => ''),
      adb.shell('dumpsys battery').catch(() => ''),
      adb.shell('cat /proc/net/dev | grep wlan0').catch(() => ''),
      adb.shell('uptime').catch(() => ''),
      adb.shell('cat /sys/class/thermal/thermal_zone0/temp 2>/dev/null || echo 0').catch(() => '0'),
    ]);

    // Parse CPU
    const cpuMatch = cpuRaw.match(/(\d+)%cpu/i) || cpuRaw.match(/(\d+\.?\d*)%\s*idle/i);
    let cpuUsage = '?';
    if (cpuMatch) {
      if (cpuRaw.includes('idle')) {
        cpuUsage = (100 - parseFloat(cpuMatch[1])).toFixed(1);
      } else {
        cpuUsage = cpuMatch[1];
      }
    }

    // Parse Memory
    const memLines = {};
    memRaw.split('\n').forEach(l => {
      const m = l.match(/^(\w+):\s+(\d+)/);
      if (m) memLines[m[1]] = parseInt(m[2]);
    });
    const totalMem = memLines.MemTotal || 0;
    const freeMem = (memLines.MemFree || 0) + (memLines.Buffers || 0) + (memLines.Cached || 0);
    const usedMem = totalMem - freeMem;
    const memPercent = totalMem ? ((usedMem / totalMem) * 100).toFixed(1) : '?';

    // Parse Battery
    const battery = {};
    batteryRaw.split('\n').forEach(line => {
      const m = line.trim().match(/^(\w[\w\s]*?):\s*(.+)$/);
      if (m) battery[m[1].trim().toLowerCase().replace(/\s+/g, '_')] = m[2].trim();
    });

    // Parse Network
    let netRx = 0, netTx = 0;
    if (networkRaw) {
      const parts = networkRaw.trim().split(/\s+/);
      if (parts.length >= 10) {
        netRx = parseInt(parts[1]) || 0;
        netTx = parseInt(parts[9]) || 0;
      }
    }

    // Parse thermal
    const tempRaw = parseInt(thermalRaw.trim()) || 0;
    const cpuTemp = tempRaw > 1000 ? (tempRaw / 1000).toFixed(1) : tempRaw > 0 ? tempRaw.toString() : '?';

    res.json({
      cpu: { usage: cpuUsage, temp: cpuTemp },
      memory: {
        total: (totalMem / 1024).toFixed(0) + ' MB',
        used: (usedMem / 1024).toFixed(0) + ' MB',
        free: (freeMem / 1024).toFixed(0) + ' MB',
        percent: memPercent,
      },
      battery: {
        level: battery.level || '?',
        status: battery.status || '?',
        temperature: battery.temperature ? (parseInt(battery.temperature) / 10).toFixed(1) : '?',
        voltage: battery.voltage ? (parseInt(battery.voltage) / 1000).toFixed(2) + 'V' : '?',
        health: battery.health || '?',
        technology: battery.technology || '?',
      },
      network: {
        rx: (netRx / 1024 / 1024).toFixed(1) + ' MB',
        tx: (netTx / 1024 / 1024).toFixed(1) + ' MB',
      },
      uptime: uptimeRaw.trim(),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────
// RUNNING PROCESSES
// ─────────────────────────────────────────

app.get('/api/processes', async (req, res) => {
  try {
    const output = await adb.shell('ps -A -o PID,NAME,%CPU,%MEM --sort=-%CPU | head -30');
    const lines = output.split('\n').filter(l => l.trim());
    const header = lines[0];
    const processes = lines.slice(1).map(line => {
      const parts = line.trim().split(/\s+/);
      return {
        pid: parts[0],
        name: parts[1],
        cpu: parts[2] || '0',
        mem: parts[3] || '0',
      };
    });
    res.json({ processes });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/processes/kill', async (req, res) => {
  try {
    const { pid } = req.body;
    if (!pid) return res.status(400).json({ error: 'PID required' });
    await adb.shell(`kill ${pid}`);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────
// FILE BROWSER
// ─────────────────────────────────────────

app.get('/api/files', async (req, res) => {
  try {
    const path = req.query.path || '/sdcard';
    const output = await adb.shell(`ls -la "${path}" 2>/dev/null`);
    const lines = output.split('\n').filter(l => l.trim() && !l.startsWith('total'));
    const files = lines.map(line => {
      const parts = line.trim().split(/\s+/);
      if (parts.length < 7) return null;
      const perms = parts[0];
      const size = parts[3];
      const name = parts.slice(6).join(' ');
      const isDir = perms.startsWith('d');
      const isLink = perms.startsWith('l');
      return {
        name: name.split(' -> ')[0],
        isDirectory: isDir,
        isLink,
        size: isDir ? '-' : formatFileSize(parseInt(size) || 0),
        permissions: perms,
        path: `${path}/${name.split(' -> ')[0]}`.replace(/\/+/g, '/'),
      };
    }).filter(f => f && f.name !== '.' && f.name !== '..');

    res.json({ path, files, parent: path === '/' ? null : path.substring(0, path.lastIndexOf('/')) || '/' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

function formatFileSize(bytes) {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

app.delete('/api/files', async (req, res) => {
  try {
    const { path } = req.body;
    if (!path || path === '/' || path === '/sdcard') {
      return res.status(400).json({ error: 'Cannot delete root directories' });
    }
    await adb.shell(`rm -rf "${path}"`);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/files/search', async (req, res) => {
  try {
    const query = req.query.q;
    const root = req.query.root || '/sdcard';
    const limit = parseInt(req.query.limit) || 100;
    const mode = req.query.mode || 'filename'; // 'filename' or 'content'
    if (!query || query.length < 2) return res.status(400).json({ error: 'Search query must be at least 2 characters' });

    // Sanitize query — only allow safe characters
    const safeQuery = query.replace(/[^a-zA-Z0-9._\-\s]/g, '');
    if (!safeQuery) return res.status(400).json({ error: 'Invalid search query' });

    if (mode === 'content') {
      // Content search — grep for text inside files
      // Use grep -rl to find files, then grep -n for matching lines with context
      const filesOutput = await adb.shell(
        `grep -rl --include="*.txt" --include="*.json" --include="*.xml" --include="*.html" --include="*.css" --include="*.js" --include="*.log" --include="*.csv" --include="*.md" --include="*.cfg" --include="*.conf" --include="*.ini" --include="*.properties" --include="*.py" --include="*.sh" --include="*.yaml" --include="*.yml" -i "${safeQuery}" "${root}" 2>/dev/null | head -${limit}`
      ).catch(() => '');

      const files = filesOutput.split('\n').filter(l => l.trim());

      if (files.length === 0) {
        return res.json({ query: safeQuery, root, mode, results: [], total: 0 });
      }

      // For each file, get matching lines (limit to first few matches per file)
      const results = [];
      for (const filePath of files.slice(0, 30)) {
        const trimmedPath = filePath.trim();
        const name = trimmedPath.split('/').pop();
        try {
          const matchLines = await adb.shell(
            `grep -n -i -m 3 "${safeQuery}" "${trimmedPath}" 2>/dev/null | head -5`
          ).catch(() => '');

          const matches = matchLines.split('\n').filter(l => l.trim()).map(line => {
            const colonIdx = line.indexOf(':');
            if (colonIdx === -1) return { lineNum: '?', text: line.substring(0, 200) };
            return {
              lineNum: line.substring(0, colonIdx),
              text: line.substring(colonIdx + 1).substring(0, 200),
            };
          });

          let size = '?';
          try {
            const stat = await adb.shell(`stat -c "%s" "${trimmedPath}" 2>/dev/null`);
            size = formatFileSize(parseInt(stat.trim()) || 0);
          } catch { /* ignore */ }

          results.push({
            name,
            path: trimmedPath,
            isDirectory: false,
            size,
            directory: trimmedPath.substring(0, trimmedPath.lastIndexOf('/')),
            matches, // The matching lines with line numbers
            matchCount: matches.length,
          });
        } catch { /* ignore */ }
      }

      return res.json({ query: safeQuery, root, mode, results, total: results.length });
    }

    // Filename search (default) — find files by name
    const output = await adb.shell(`find "${root}" -iname "*${safeQuery}*" -maxdepth 8 2>/dev/null | head -${limit}`);
    const lines = output.split('\n').filter(l => l.trim());

    const results = await Promise.all(
      lines.slice(0, limit).map(async (filePath) => {
        const name = filePath.split('/').pop();
        let isDir = false, size = '?';
        try {
          const stat = await adb.shell(`stat -c "%F %s" "${filePath}" 2>/dev/null`);
          isDir = stat.includes('directory');
          if (!isDir) {
            const sizeBytes = parseInt(stat.split(' ').pop()) || 0;
            size = formatFileSize(sizeBytes);
          } else {
            size = '-';
          }
        } catch { /* ignore */ }

        return {
          name,
          path: filePath.trim(),
          isDirectory: isDir,
          size,
          directory: filePath.substring(0, filePath.lastIndexOf('/')),
        };
      })
    );

    res.json({ query: safeQuery, root, mode: 'filename', results, total: results.length });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────
// APK DECOMPILER / ANALYZER
// ─────────────────────────────────────────

// Helper: pm path returns multiple lines for split APKs — extract base.apk
function parseApkPath(pmPathOutput) {
  const lines = pmPathOutput.trim().split('\n').map(l => l.trim().replace('package:', ''));
  // Prefer base.apk, fall back to first path
  return lines.find(l => l.endsWith('base.apk')) || lines[0] || '';
}

// Get APK path and detailed package info
app.get('/api/apk/info/:pkg', async (req, res) => {
  try {
    const { pkg } = req.params;

    // Get APK path
    const pathOutput = await adb.shell(`pm path ${pkg}`);
    const apkPath = parseApkPath(pathOutput);
    if (!apkPath) return res.status(404).json({ error: 'Package not found' });

    // Get package info from dumpsys
    const [dumpOutput, sizeOutput, versionOutput] = await Promise.all([
      adb.shell(`dumpsys package ${pkg} | head -80`).catch(() => ''),
      adb.shell(`stat -c "%s" "${apkPath}" 2>/dev/null`).catch(() => '0'),
      adb.shell(`dumpsys package ${pkg} | grep -E "versionName|versionCode|targetSdk|minSdk|firstInstallTime|lastUpdateTime"`).catch(() => ''),
    ]);

    // Parse version info
    const info = {};
    versionOutput.split('\n').forEach(line => {
      const m = line.trim().match(/(\w+)=(.+)/);
      if (m) info[m[1]] = m[2];
    });

    const apkSize = parseInt(sizeOutput.trim()) || 0;

    res.json({
      package: pkg,
      apkPath,
      apkSize: formatFileSize(apkSize),
      apkSizeBytes: apkSize,
      versionName: info.versionName || '?',
      versionCode: info.versionCode || '?',
      targetSdk: info.targetSdk || '?',
      minSdk: info.minSdk || '?',
      firstInstall: info.firstInstallTime || '?',
      lastUpdate: info.lastUpdateTime || '?',
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// List all files inside the APK (it's a ZIP)
app.get('/api/apk/contents/:pkg', async (req, res) => {
  try {
    const { pkg } = req.params;
    const pathOutput = await adb.shell(`pm path ${pkg}`);
    const apkPath = parseApkPath(pathOutput);
    if (!apkPath) return res.status(404).json({ error: 'Package not found' });

    const output = await adb.shell(`unzip -l "${apkPath}" 2>/dev/null`);
    const lines = output.split('\n').filter(l => l.trim());

    const files = [];
    const categories = { dex: [], resources: [], assets: [], native: [], meta: [], other: [] };

    for (const line of lines) {
      const match = line.trim().match(/^\s*(\d+)\s+[\d-]+\s+[\d:]+\s+(.+)$/);
      if (match) {
        const size = parseInt(match[1]);
        const name = match[2].trim();
        const entry = { name, size: formatFileSize(size), sizeBytes: size };
        files.push(entry);

        if (name.endsWith('.dex')) categories.dex.push(entry);
        else if (name.startsWith('res/') || name === 'resources.arsc') categories.resources.push(entry);
        else if (name.startsWith('assets/')) categories.assets.push(entry);
        else if (name.startsWith('lib/') || name.endsWith('.so')) categories.native.push(entry);
        else if (name.startsWith('META-INF/') || name === 'AndroidManifest.xml') categories.meta.push(entry);
        else categories.other.push(entry);
      }
    }

    res.json({
      package: pkg,
      apkPath,
      totalFiles: files.length,
      files,
      categories: {
        '🔧 DEX (Code)': categories.dex,
        '🎨 Resources': categories.resources,
        '📦 Assets': categories.assets,
        '⚙️ Native Libraries': categories.native,
        '📋 Metadata / Signing': categories.meta,
        '📄 Other': categories.other,
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get manifest / permissions
app.get('/api/apk/manifest/:pkg', async (req, res) => {
  try {
    const { pkg } = req.params;
    const pathOutput = await adb.shell(`pm path ${pkg}`);
    const apkPath = parseApkPath(pathOutput);

    // Try aapt first, fall back to dumpsys
    let manifest = '';
    let method = 'dumpsys';
    try {
      manifest = await adb.shell(`aapt dump badging "${apkPath}" 2>/dev/null`);
      if (manifest.trim()) method = 'aapt';
    } catch { /* aapt may not exist */ }

    if (!manifest.trim()) {
      manifest = await adb.shell(`dumpsys package ${pkg}`);
      method = 'dumpsys';
    }

    // Get permissions
    const permsOutput = await adb.shell(
      `dumpsys package ${pkg} | grep -E "android\\.permission\\." | head -40`
    ).catch(() => '');

    const permissions = [...new Set(
      permsOutput.split('\n')
        .map(l => l.trim().match(/(android\.permission\.\w+)/)?.[1])
        .filter(Boolean)
    )];

    // Get activities/services/receivers
    const componentsOutput = await adb.shell(
      `dumpsys package ${pkg} | grep -E "Activity|Service|Receiver|Provider" | head -50`
    ).catch(() => '');

    res.json({
      package: pkg,
      method,
      manifest: manifest.substring(0, 8000),
      permissions,
      components: componentsOutput.split('\n').filter(l => l.trim()).slice(0, 40),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Extract strings from APK (grep for interesting strings)
app.get('/api/apk/strings/:pkg', async (req, res) => {
  try {
    const { pkg } = req.params;
    const pathOutput = await adb.shell(`pm path ${pkg}`);
    const apkPath = parseApkPath(pathOutput);

    // Extract readable strings from the APK
    const output = await adb.shell(
      `strings "${apkPath}" 2>/dev/null | grep -iE "(http|https|api|key|token|secret|password|url|endpoint|firebase|amazonaws|google)" | head -80`
    ).catch(() => '');

    const allStrings = await adb.shell(
      `strings "${apkPath}" 2>/dev/null | head -200`
    ).catch(() => '');

    res.json({
      package: pkg,
      interestingStrings: output.split('\n').filter(l => l.trim().length > 3),
      allStrings: allStrings.split('\n').filter(l => l.trim().length > 3),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
// ─────────────────────────────────────────
// DEX FILE ANALYZER / MODIFIER
// ─────────────────────────────────────────

// Extract DEX and get class/method listing via dexdump
app.get('/api/apk/dex-info/:pkg', async (req, res) => {
  try {
    const { pkg } = req.params;
    const dexName = req.query.dex || 'classes.dex';

    const pathOutput = await adb.shell(`pm path ${pkg}`);
    const apkPath = parseApkPath(pathOutput);
    if (!apkPath) return res.status(404).json({ error: 'Package not found' });

    // Extract DEX to temp location
    const outDir = `/data/local/tmp/dex_${pkg.split('.').pop()}`;
    await adb.shell(`mkdir -p "${outDir}"`);
    await adb.shell(`unzip -o "${apkPath}" "${dexName}" -d "${outDir}" 2>/dev/null`);

    const dexPath = `${outDir}/${dexName}`;

    // Get DEX file size
    const sizeOut = await adb.shell(`stat -c "%s" "${dexPath}" 2>/dev/null`).catch(() => '0');
    const dexSize = parseInt(sizeOut.trim()) || 0;

    // Try dexdump for class listing
    let classes = [], methods = [];
    try {
      const dexdumpOut = await adb.shell(`dexdump -f "${dexPath}" 2>/dev/null | head -500`);
      // Parse class definitions
      const classMatches = dexdumpOut.match(/Class descriptor\s*:\s*'([^']+)'/g) || [];
      classes = classMatches.map(m => m.match(/'([^']+)'/)?.[1]).filter(Boolean);

      // Parse methods
      const methodMatches = dexdumpOut.match(/name\s*:\s*'([^']+)'/g) || [];
      methods = [...new Set(methodMatches.map(m => m.match(/'([^']+)'/)?.[1]).filter(Boolean))];
    } catch {
      // dexdump might not be available, try alternative
      try {
        const altOut = await adb.shell(`strings "${dexPath}" | grep -E "^L[a-zA-Z].*;" | head -100`);
        classes = altOut.split('\n').filter(l => l.trim().startsWith('L'));
      } catch { /* ignore */ }
    }

    // Get DEX header info (first 112 bytes)
    const headerHex = await adb.shell(`xxd -l 112 -p "${dexPath}" 2>/dev/null`).catch(() => '');
    const magic = headerHex.substring(0, 16);

    // Parse header fields
    let headerInfo = {};
    if (headerHex.length >= 224) {
      // DEX header is little-endian
      const readLE32 = (offset) => {
        const hex = headerHex.substring(offset * 2, offset * 2 + 8);
        const bytes = hex.match(/.{2}/g) || [];
        return parseInt(bytes.reverse().join(''), 16) || 0;
      };
      headerInfo = {
        magic: Buffer.from(magic, 'hex').toString('ascii').replace(/\0/g, ''),
        fileSize: readLE32(32),
        stringIds: readLE32(56),
        typeIds: readLE32(64),
        protoIds: readLE32(72),
        fieldIds: readLE32(80),
        methodIds: readLE32(88),
        classDefIds: readLE32(96),
      };
    }

    res.json({
      package: pkg,
      dexName,
      dexPath,
      dexSize: formatFileSize(dexSize),
      dexSizeBytes: dexSize,
      headerInfo,
      classes: classes.slice(0, 200),
      classCount: classes.length,
      methods: methods.slice(0, 200),
      methodCount: methods.length,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Extract string table from DEX
app.get('/api/apk/dex-strings/:pkg', async (req, res) => {
  try {
    const { pkg } = req.params;
    const dexName = req.query.dex || 'classes.dex';

    const pathOutput = await adb.shell(`pm path ${pkg}`);
    const apkPath = parseApkPath(pathOutput);

    const outDir = `/data/local/tmp/dex_${pkg.split('.').pop()}`;
    await adb.shell(`mkdir -p "${outDir}"`);
    await adb.shell(`unzip -o "${apkPath}" "${dexName}" -d "${outDir}" 2>/dev/null`);

    const dexPath = `${outDir}/${dexName}`;

    // Extract all readable strings
    const stringsOut = await adb.shell(`strings "${dexPath}" 2>/dev/null`).catch(() => '');
    const allStrings = stringsOut.split('\n').filter(l => l.trim().length > 1);

    // Categorize strings
    const urls = allStrings.filter(s => /^https?:\/\//i.test(s.trim()));
    const classRefs = allStrings.filter(s => /^L[a-zA-Z].*;$/.test(s.trim()));
    const interesting = allStrings.filter(s =>
      /key|token|secret|password|api|firebase|aws/i.test(s) && !classRefs.includes(s)
    );

    res.json({
      package: pkg,
      dexName,
      dexPath,
      totalStrings: allStrings.length,
      strings: allStrings.slice(0, 500),
      urls,
      classRefs: classRefs.slice(0, 200),
      interesting,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Patch strings in DEX file (find and replace)
app.post('/api/apk/dex-patch', async (req, res) => {
  try {
    const { package: pkg, dexName = 'classes.dex', find, replace } = req.body;
    if (!pkg) return res.status(400).json({ error: 'Package required' });
    if (!find) return res.status(400).json({ error: 'Find string required' });
    if (replace === undefined) return res.status(400).json({ error: 'Replace string required' });

    // Strings in DEX must be same length for safe patching
    if (find.length !== replace.length) {
      return res.status(400).json({
        error: `Strings must be same length for safe DEX patching. Find: ${find.length} chars, Replace: ${replace.length} chars. Pad with spaces if needed.`
      });
    }

    const outDir = `/data/local/tmp/dex_${pkg.split('.').pop()}`;
    const dexPath = `${outDir}/${dexName}`;

    // Check file exists
    const exists = await adb.shell(`test -f "${dexPath}" && echo "yes" || echo "no"`);
    if (exists.trim() !== 'yes') {
      return res.status(404).json({ error: `DEX not found. Click a DEX file in Contents first to extract it.` });
    }

    // Backup original
    await adb.shell(`cp "${dexPath}" "${dexPath}.bak" 2>/dev/null`);

    // Convert find/replace to hex for sed-based binary patching
    const findHex = Buffer.from(find).toString('hex');
    const replaceHex = Buffer.from(replace).toString('hex');

    // Use xxd + sed + xxd -r for binary patching
    await adb.shell(
      `xxd -p "${dexPath}" | tr -d '\\n' | sed "s/${findHex}/${replaceHex}/g" | xxd -r -p > "${dexPath}.tmp" && mv "${dexPath}.tmp" "${dexPath}"`
    );

    // Verify patch
    const verifyOut = await adb.shell(`strings "${dexPath}" | grep -c "${replace}" 2>/dev/null`).catch(() => '0');
    const matchCount = parseInt(verifyOut.trim()) || 0;

    // Copy patched DEX to sdcard for easy access
    const exportPath = `/sdcard/patched_${dexName}`;
    await adb.shell(`cp "${dexPath}" "${exportPath}"`);

    res.json({
      success: true,
      find,
      replace,
      matchesFound: matchCount,
      patchedDex: dexPath,
      exportedTo: exportPath,
      backupAt: `${dexPath}.bak`,
      message: `String patched. Backup saved to ${dexPath}.bak. Patched DEX exported to ${exportPath}`,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get hex view of DEX file region
app.get('/api/apk/dex-hex/:pkg', async (req, res) => {
  try {
    const { pkg } = req.params;
    const dexName = req.query.dex || 'classes.dex';
    const offset = parseInt(req.query.offset) || 0;
    const length = Math.min(parseInt(req.query.length) || 512, 2048);

    const outDir = `/data/local/tmp/dex_${pkg.split('.').pop()}`;
    const dexPath = `${outDir}/${dexName}`;

    const hexOut = await adb.shell(`xxd -s ${offset} -l ${length} "${dexPath}" 2>/dev/null`);

    res.json({
      package: pkg,
      dexName,
      offset,
      length,
      hexDump: hexOut,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────
// APK SECURITY / SIGNATURE
// ─────────────────────────────────────────

app.get('/api/apk/signature/:pkg', async (req, res) => {
  try {
    const { pkg } = req.params;
    const pathOutput = await adb.shell(`pm path ${pkg}`);
    const apkPath = parseApkPath(pathOutput);

    // Try to get signing info
    const [sigInfo, certInfo, dumpsysInfo] = await Promise.all([
      adb.shell(`apksigner verify --print-certs "${apkPath}" 2>/dev/null`).catch(() => ''),
      adb.shell(`unzip -p "${apkPath}" META-INF/*.RSA META-INF/*.DSA META-INF/*.EC 2>/dev/null | keytool -printcert 2>/dev/null`).catch(() => ''),
      adb.shell(`dumpsys package ${pkg} | grep -A 20 "Signatures\\|signatures\\|signing" | head -30`).catch(() => ''),
    ]);

    // Get META-INF listing
    const metaFiles = await adb.shell(`unzip -l "${apkPath}" META-INF/* 2>/dev/null`).catch(() => '');

    // Permission risk analysis
    const permsOutput = await adb.shell(
      `dumpsys package ${pkg} | grep "android.permission." | head -50`
    ).catch(() => '');

    const permissions = [...new Set(
      permsOutput.split('\n').map(l => l.trim().match(/(android\.permission\.\w+)/)?.[1]).filter(Boolean)
    )];

    const dangerousPerms = {
      'android.permission.CAMERA': { risk: 'high', desc: 'Access camera' },
      'android.permission.RECORD_AUDIO': { risk: 'high', desc: 'Record microphone' },
      'android.permission.ACCESS_FINE_LOCATION': { risk: 'high', desc: 'Precise GPS location' },
      'android.permission.ACCESS_COARSE_LOCATION': { risk: 'medium', desc: 'Approximate location' },
      'android.permission.READ_CONTACTS': { risk: 'high', desc: 'Read contacts' },
      'android.permission.READ_SMS': { risk: 'critical', desc: 'Read SMS messages' },
      'android.permission.SEND_SMS': { risk: 'critical', desc: 'Send SMS messages' },
      'android.permission.READ_CALL_LOG': { risk: 'high', desc: 'Read call history' },
      'android.permission.READ_PHONE_STATE': { risk: 'medium', desc: 'Read device identifiers' },
      'android.permission.READ_EXTERNAL_STORAGE': { risk: 'medium', desc: 'Read files' },
      'android.permission.WRITE_EXTERNAL_STORAGE': { risk: 'medium', desc: 'Write files' },
      'android.permission.INTERNET': { risk: 'low', desc: 'Network access' },
      'android.permission.ACCESS_WIFI_STATE': { risk: 'low', desc: 'WiFi info' },
      'android.permission.RECEIVE_BOOT_COMPLETED': { risk: 'low', desc: 'Start on boot' },
      'android.permission.SYSTEM_ALERT_WINDOW': { risk: 'high', desc: 'Draw over apps' },
      'android.permission.REQUEST_INSTALL_PACKAGES': { risk: 'critical', desc: 'Install APKs' },
      'android.permission.BIND_ACCESSIBILITY_SERVICE': { risk: 'critical', desc: 'Accessibility control' },
      'android.permission.BIND_DEVICE_ADMIN': { risk: 'critical', desc: 'Device admin' },
    };

    const permAnalysis = permissions.map(p => ({
      permission: p,
      short: p.replace('android.permission.', ''),
      ...(dangerousPerms[p] || { risk: 'low', desc: 'Standard permission' }),
    }));

    const riskScore = permAnalysis.reduce((acc, p) => {
      if (p.risk === 'critical') return acc + 4;
      if (p.risk === 'high') return acc + 3;
      if (p.risk === 'medium') return acc + 2;
      return acc + 1;
    }, 0);

    res.json({
      package: pkg,
      apkPath,
      signatureInfo: sigInfo.trim() || 'Unable to read (apksigner not available)',
      certificateInfo: certInfo.trim() || 'Unable to extract certificate',
      dumpsysSignature: dumpsysInfo.trim(),
      metaInfFiles: metaFiles,
      permissions: permAnalysis,
      riskScore,
      riskLevel: riskScore > 20 ? 'Critical' : riskScore > 12 ? 'High' : riskScore > 6 ? 'Medium' : 'Low',
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────
// RESOURCE DECODER
// ─────────────────────────────────────────

app.get('/api/apk/resources/:pkg', async (req, res) => {
  try {
    const { pkg } = req.params;
    const pathOutput = await adb.shell(`pm path ${pkg}`);
    const apkPath = parseApkPath(pathOutput);

    // Try aapt for string resources
    const [stringsOut, configOut] = await Promise.all([
      adb.shell(`aapt dump resources "${apkPath}" 2>/dev/null | grep -A 1 "type.*string" | head -200`).catch(() => ''),
      adb.shell(`aapt dump configurations "${apkPath}" 2>/dev/null | head -50`).catch(() => ''),
    ]);

    // Also extract known resource files listing
    const resFiles = await adb.shell(`unzip -l "${apkPath}" "res/*" 2>/dev/null | tail -n +4 | head -80`).catch(() => '');

    // Extract strings from resources.arsc
    const arscStrings = await adb.shell(`strings "${apkPath}" 2>/dev/null | grep -E "^[A-Za-z_][A-Za-z0-9_]*$" | sort -u | head -150`).catch(() => '');

    res.json({
      package: pkg,
      stringResources: stringsOut,
      configurations: configOut,
      resourceFiles: resFiles,
      resourceIdentifiers: arscStrings.split('\n').filter(l => l.trim().length > 2),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────
// NATIVE LIBRARY ANALYZER
// ─────────────────────────────────────────

app.get('/api/apk/native-libs/:pkg', async (req, res) => {
  try {
    const { pkg } = req.params;
    const pathOutput = await adb.shell(`pm path ${pkg}`);
    const apkPath = parseApkPath(pathOutput);

    // List native libraries
    const libList = await adb.shell(`unzip -l "${apkPath}" "lib/*" 2>/dev/null`).catch(() => '');

    const libs = [];
    for (const line of libList.split('\n')) {
      const match = line.trim().match(/^\s*(\d+)\s+[\d-]+\s+[\d:]+\s+(lib\/.+\.so)$/);
      if (match) {
        libs.push({ name: match[2], size: formatFileSize(parseInt(match[1])), sizeBytes: parseInt(match[1]) });
      }
    }

    // For each lib, try to get info
    const outDir = `/data/local/tmp/libs_${pkg.split('.').pop()}`;
    await adb.shell(`mkdir -p "${outDir}"`);

    const libDetails = [];
    for (const lib of libs.slice(0, 10)) {
      try {
        await adb.shell(`unzip -o "${apkPath}" "${lib.name}" -d "${outDir}" 2>/dev/null`);
        const libPath = `${outDir}/${lib.name}`;

        const [elfInfo, symbols, fileType] = await Promise.all([
          adb.shell(`readelf -h "${libPath}" 2>/dev/null | head -20`).catch(() => ''),
          adb.shell(`readelf -Ws "${libPath}" 2>/dev/null | grep -E "FUNC.*GLOBAL" | awk '{print $NF}' | head -30`).catch(
            () => adb.shell(`strings "${libPath}" 2>/dev/null | grep -E "^Java_|^JNI_" | head -20`).catch(() => '')
          ),
          adb.shell(`file "${libPath}" 2>/dev/null`).catch(() => ''),
        ]);

        libDetails.push({
          ...lib,
          fileType: fileType.trim(),
          elfHeader: elfInfo.trim(),
          exportedSymbols: symbols.split('\n').filter(l => l.trim()),
          jniFunctions: symbols.split('\n').filter(l => l.trim().startsWith('Java_') || l.trim().startsWith('JNI_')),
        });
      } catch { libDetails.push({ ...lib, error: 'Could not analyze' }); }
    }

    res.json({
      package: pkg,
      totalLibs: libs.length,
      architectures: [...new Set(libs.map(l => l.name.split('/')[1]))],
      libraries: libs,
      details: libDetails,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────
// APP DATA EXPLORER
// ─────────────────────────────────────────

app.get('/api/app/data/:pkg', async (req, res) => {
  try {
    const { pkg } = req.params;
    const subPath = req.query.path || '';
    const basePath = `/data/data/${pkg}`;
    const fullPath = subPath ? `${basePath}/${subPath}` : basePath;

    const listing = await adb.shell(`ls -la "${fullPath}" 2>/dev/null`).catch(() => '');
    const treeOutput = await adb.shell(`find "${basePath}" -maxdepth 3 -type f 2>/dev/null | head -100`).catch(() => '');

    const files = listing.split('\n').filter(l => l.trim() && !l.startsWith('total')).map(l => {
      const parts = l.trim().split(/\s+/);
      if (parts.length >= 8) {
        return {
          perms: parts[0], size: parts[4] || '?',
          date: `${parts[5]} ${parts[6]}`, name: parts.slice(7).join(' '),
          isDir: parts[0].startsWith('d'),
        };
      }
      return null;
    }).filter(Boolean);

    res.json({
      package: pkg,
      path: fullPath,
      files,
      tree: treeOutput.split('\n').filter(l => l.trim()).map(f => f.replace(basePath + '/', '')),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Shared Preferences
app.get('/api/app/shared-prefs/:pkg', async (req, res) => {
  try {
    const { pkg } = req.params;
    const prefsDir = `/data/data/${pkg}/shared_prefs`;

    const listing = await adb.shell(`ls "${prefsDir}" 2>/dev/null`).catch(() => '');
    const prefFiles = listing.split('\n').filter(l => l.trim().endsWith('.xml'));

    const prefs = {};
    for (const file of prefFiles.slice(0, 10)) {
      const content = await adb.shell(`cat "${prefsDir}/${file.trim()}" 2>/dev/null`).catch(() => '');
      prefs[file.trim()] = content;
    }

    res.json({ package: pkg, files: prefFiles, prefs });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/app/shared-prefs/:pkg', async (req, res) => {
  try {
    const { pkg } = req.params;
    const { fileName, content } = req.body;
    const filePath = `/data/data/${pkg}/shared_prefs/${fileName}`;

    const lines = content.split('\n');
    if (lines.length > 0) {
      await adb.shell(`printf '%s\\n' '${lines[0].replace(/'/g, "'\\''")}' > "${filePath}"`);
    }
    for (let i = 1; i < lines.length; i++) {
      await adb.shell(`printf '%s\\n' '${lines[i].replace(/'/g, "'\\''")}' >> "${filePath}"`);
    }

    res.json({ success: true, path: filePath });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// SQLite Database Browser
app.get('/api/app/databases/:pkg', async (req, res) => {
  try {
    const { pkg } = req.params;
    const query = req.query.query;
    const dbName = req.query.db;
    const dbDir = `/data/data/${pkg}/databases`;

    if (dbName && query) {
      // Execute query
      const dbPath = `${dbDir}/${dbName}`;
      const result = await adb.shell(`sqlite3 "${dbPath}" "${query.replace(/"/g, '\\"')}" 2>/dev/null`).catch(() => '');
      return res.json({ package: pkg, db: dbName, query, result: result.split('\n').filter(l => l.trim()) });
    }

    // List databases
    const listing = await adb.shell(`ls "${dbDir}" 2>/dev/null`).catch(() => '');
    const databases = listing.split('\n').filter(l => l.trim() && !l.includes('-journal') && !l.includes('-wal') && !l.includes('-shm'));

    const dbDetails = [];
    for (const db of databases.slice(0, 10)) {
      const dbPath = `${dbDir}/${db.trim()}`;
      const tables = await adb.shell(`sqlite3 "${dbPath}" ".tables" 2>/dev/null`).catch(() => '');
      const size = await adb.shell(`stat -c "%s" "${dbPath}" 2>/dev/null`).catch(() => '0');
      dbDetails.push({
        name: db.trim(),
        path: dbPath,
        size: formatFileSize(parseInt(size.trim()) || 0),
        tables: tables.split(/\s+/).filter(t => t.trim()),
      });
    }

    res.json({ package: pkg, databases: dbDetails });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// APK Rebuilder
app.post('/api/apk/rebuild', async (req, res) => {
  try {
    const { package: pkg } = req.body;
    if (!pkg) return res.status(400).json({ error: 'Package required' });

    const outDir = `/data/local/tmp/dex_${pkg.split('.').pop()}`;
    const outputApk = `/sdcard/rebuilt_${pkg.split('.').pop()}.apk`;

    // Check if modified files exist
    const exists = await adb.shell(`test -d "${outDir}" && echo "yes" || echo "no"`);
    if (exists.trim() !== 'yes') {
      return res.status(404).json({ error: 'No extracted files found. Analyze DEX first.' });
    }

    // Create APK from modified files
    const listing = await adb.shell(`find "${outDir}" -type f 2>/dev/null | head -50`);
    const files = listing.split('\n').filter(l => l.trim());

    // Zip up the modified files
    await adb.shell(`cd "${outDir}" && zip -r "${outputApk}" . 2>/dev/null`);

    const size = await adb.shell(`stat -c "%s" "${outputApk}" 2>/dev/null`).catch(() => '0');

    res.json({
      success: true,
      outputPath: outputApk,
      size: formatFileSize(parseInt(size.trim()) || 0),
      filesIncluded: files.length,
      message: `Rebuilt APK saved to ${outputApk}. Note: APK is unsigned and may need re-signing.`,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────
// SYSTEM FILE EDITOR
// ─────────────────────────────────────────

app.get('/api/system/partitions', async (req, res) => {
  try {
    const mounts = await adb.shell('mount | grep -E "/system|/vendor|/product|/odm" | head -20').catch(() => '');
    const df = await adb.shell('df -h /system /vendor /product 2>/dev/null').catch(() => '');
    const rootCheck = await adb.shell('id 2>/dev/null').catch(() => '');
    const isRoot = rootCheck.includes('uid=0') || rootCheck.includes('root');
    const partitions = mounts.split('\n').filter(l => l.trim()).map(line => {
      const parts = line.trim().split(/\s+/);
      return { device: parts[0]||'?', mountPoint: parts[2]||'?', type: parts[4]||'?', options: parts[5]||'', readOnly: line.includes('ro,') || line.includes('ro ') };
    });
    res.json({ partitions, diskUsage: df, isRoot, rootUser: rootCheck.trim() });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/api/system/remount', async (req, res) => {
  try {
    const { partition = '/system' } = req.body;
    let result = '';
    try { result = await adb.shell(`mount -o remount,rw ${partition} 2>&1`); }
    catch { try { result = await adb.shell(`su -c "mount -o remount,rw ${partition}" 2>&1`); } catch { result = 'Remount failed — root required.'; } }
    const verify = await adb.shell(`mount | grep "${partition}" | head -1`).catch(() => '');
    const isRw = verify.includes('rw,') || verify.includes('rw ');
    res.json({ success: isRw, partition, message: isRw ? `${partition} remounted as read-write` : result, mountInfo: verify.trim() });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/api/system/build-prop', async (req, res) => {
  try {
    const locations = ['/system/build.prop', '/vendor/build.prop', '/product/build.prop', '/system/system/build.prop'];
    const props = {};
    for (const loc of locations) {
      const content = await adb.shell(`cat "${loc}" 2>/dev/null`).catch(() => '');
      if (content.trim()) props[loc] = content;
    }
    const getprop = await adb.shell('getprop 2>/dev/null | head -200').catch(() => '');
    res.json({ buildProps: props, liveProps: getprop });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/api/system/build-prop', async (req, res) => {
  try {
    const { path = '/system/build.prop', content } = req.body;
    if (!content) return res.status(400).json({ error: 'Content required' });
    await adb.shell(`cp "${path}" "${path}.bak" 2>/dev/null`).catch(() => {});
    const lines = content.split('\n');
    const writeCmd = (line, op) => {
      const esc = line.replace(/'/g, "'\\''");
      return `printf '%s\\n' '${esc}' ${op} "${path}"`;
    };
    try { await adb.shell(writeCmd(lines[0], '>')); }
    catch { await adb.shell(`su -c "${writeCmd(lines[0], '>')}"`).catch(() => {}); }
    for (let i = 1; i < Math.min(lines.length, 500); i++) {
      try { await adb.shell(writeCmd(lines[i], '>>')); }
      catch { await adb.shell(`su -c "${writeCmd(lines[i], '>>')}"`).catch(() => {}); }
    }
    res.json({ success: true, path, backup: `${path}.bak`, message: `Saved. Backup at ${path}.bak. Reboot to apply changes.` });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/api/system/hosts', async (req, res) => {
  try {
    const content = await adb.shell('cat /etc/hosts 2>/dev/null || cat /system/etc/hosts 2>/dev/null').catch(() => '');
    res.json({ content, path: '/system/etc/hosts' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/api/system/hosts', async (req, res) => {
  try {
    const { content } = req.body;
    if (!content) return res.status(400).json({ error: 'Content required' });
    const hp = '/system/etc/hosts';
    await adb.shell(`cp "${hp}" "${hp}.bak" 2>/dev/null`).catch(() => {});
    const lines = content.split('\n');
    const w = async (line, op) => {
      const esc = line.replace(/'/g, "'\\''");
      try { await adb.shell(`printf '%s\\n' '${esc}' ${op} "${hp}"`); }
      catch { await adb.shell(`su -c "printf '%s\\n' '${esc}' ${op} '${hp}'"  2>/dev/null`); }
    };
    await w(lines[0], '>');
    for (let i = 1; i < lines.length; i++) await w(lines[i], '>>');
    res.json({ success: true, path: hp, message: 'Hosts file updated.' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/api/system/props', async (req, res) => {
  try {
    const filter = req.query.filter || '';
    const cmd = filter ? `getprop 2>/dev/null | grep -i "${filter}" | head -100` : 'getprop 2>/dev/null | head -200';
    const output = await adb.shell(cmd);
    const props = output.split('\n').filter(l => l.trim()).map(line => {
      const match = line.match(/\[(.+?)\]:\s*\[(.*)?\]/);
      return match ? { key: match[1], value: match[2] || '' } : null;
    }).filter(Boolean);
    res.json({ props, total: props.length });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/api/system/props', async (req, res) => {
  try {
    const { key, value } = req.body;
    if (!key) return res.status(400).json({ error: 'Key required' });
    try { await adb.shell(`setprop "${key}" "${value}" 2>/dev/null`); }
    catch { await adb.shell(`su -c 'setprop "${key}" "${value}"' 2>/dev/null`); }
    const verify = await adb.shell(`getprop "${key}" 2>/dev/null`).catch(() => '');
    res.json({ success: true, key, value, currentValue: verify.trim() });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/api/system/browse', async (req, res) => {
  try {
    const path = req.query.path || '/system';
    const listing = await adb.shell(`ls -la "${path}" 2>/dev/null`).catch(() => '');
    const files = listing.split('\n').filter(l => l.trim() && !l.startsWith('total')).map(l => {
      const p = l.trim().split(/\s+/);
      if (p.length >= 8) {
        const name = p.slice(7).join(' ').replace(/\s*->.*$/, '');
        return { perms: p[0], owner: p[2], group: p[3], size: p[4]||'0', date: `${p[5]} ${p[6]}`, name,
          isDir: p[0].startsWith('d'), isLink: p[0].startsWith('l'),
          fullPath: path === '/' ? `/${name}` : `${path}/${name}` };
      }
      return null;
    }).filter(Boolean);
    res.json({ path, files, parentPath: path.split('/').slice(0, -1).join('/') || '/' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/api/system/read-file', async (req, res) => {
  try {
    const fp = req.query.path;
    if (!fp) return res.status(400).json({ error: 'Path required' });
    let content = '';
    try { content = await adb.shell(`cat "${fp}" 2>/dev/null`); }
    catch { try { content = await adb.shell(`su -c 'cat "${fp}"' 2>/dev/null`); } catch { content = ''; } }
    const perms = await adb.shell(`ls -la "${fp}" 2>/dev/null`).catch(() => '');
    res.json({ path: fp, content, permissions: perms.trim() });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/api/system/write-file', async (req, res) => {
  try {
    const { path: fp, content } = req.body;
    if (!fp || content === undefined) return res.status(400).json({ error: 'Path and content required' });
    await adb.shell(`cp "${fp}" "${fp}.bak" 2>/dev/null`).catch(() => {});
    const lines = content.split('\n');
    const w = async (line, op) => {
      const esc = line.replace(/'/g, "'\\''");
      try { await adb.shell(`printf '%s\\n' '${esc}' ${op} "${fp}"`); }
      catch { await adb.shell(`su -c "printf '%s\\n' '${esc}' ${op} '${fp}'" 2>/dev/null`); }
    };
    await w(lines[0], '>');
    for (let i = 1; i < Math.min(lines.length, 500); i++) await w(lines[i], '>>');
    res.json({ success: true, path: fp, backup: `${fp}.bak` });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/api/system/chmod', async (req, res) => {
  try {
    const { path: fp, mode } = req.body;
    if (!fp || !mode) return res.status(400).json({ error: 'Path and mode required' });
    try { await adb.shell(`chmod ${mode} "${fp}" 2>/dev/null`); }
    catch { await adb.shell(`su -c 'chmod ${mode} "${fp}"' 2>/dev/null`); }
    const verify = await adb.shell(`ls -la "${fp}" 2>/dev/null`).catch(() => '');
    res.json({ success: true, path: fp, mode, newPerms: verify.trim() });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ─────────────────────────────────────────
// NETWORK CAPTURE / HTTP SNIFFER
// ─────────────────────────────────────────

let captureActive = false;
let capturedRequests = [];
let captureInterval = null;

// Parse /proc/net/tcp to get active connections
async function getActiveConnections() {
  try {
    const [tcp, tcp6, udp] = await Promise.all([
      adb.shell('cat /proc/net/tcp 2>/dev/null').catch(() => ''),
      adb.shell('cat /proc/net/tcp6 2>/dev/null').catch(() => ''),
      adb.shell('cat /proc/net/udp 2>/dev/null').catch(() => ''),
    ]);

    // Get UID-to-package mapping
    const pkgMap = {};
    const pkgList = await adb.shell('pm list packages -U 2>/dev/null | head -200').catch(() => '');
    pkgList.split('\n').forEach(line => {
      const match = line.match(/package:(\S+)\s+uid:(\d+)/);
      if (match) pkgMap[match[2]] = match[1];
    });

    const parseHexIp = (hex) => {
      if (hex.length <= 8) {
        const parts = [];
        for (let i = hex.length - 2; i >= 0; i -= 2) parts.push(parseInt(hex.substring(i, i + 2), 16));
        return parts.join('.');
      }
      return hex; // IPv6, keep as-is for now
    };

    const parseHexPort = (hex) => parseInt(hex, 16);

    const states = { '01': 'ESTABLISHED', '02': 'SYN_SENT', '03': 'SYN_RECV', '04': 'FIN_WAIT1',
      '05': 'FIN_WAIT2', '06': 'TIME_WAIT', '07': 'CLOSE', '08': 'CLOSE_WAIT',
      '09': 'LAST_ACK', '0A': 'LISTEN', '0B': 'CLOSING' };

    const parseProcNet = (data, protocol) => {
      return data.split('\n').slice(1).filter(l => l.trim()).map(line => {
        const parts = line.trim().split(/\s+/);
        if (parts.length < 10) return null;
        const [localHex, localPortHex] = parts[1].split(':');
        const [remoteHex, remotePortHex] = parts[2].split(':');
        const uid = parts[7];
        return {
          protocol,
          localIp: parseHexIp(localHex), localPort: parseHexPort(localPortHex),
          remoteIp: parseHexIp(remoteHex), remotePort: parseHexPort(remotePortHex),
          state: states[parts[3]] || parts[3],
          uid, package: pkgMap[uid] || `uid:${uid}`,
        };
      }).filter(Boolean).filter(c => c.remotePort > 0 && c.remoteIp !== '0.0.0.0');
    };

    const connections = [
      ...parseProcNet(tcp, 'TCP'),
      ...parseProcNet(tcp6, 'TCP6'),
      ...parseProcNet(udp, 'UDP'),
    ];

    return connections;
  } catch { return []; }
}

// Get active connections
app.get('/api/network/connections', async (req, res) => {
  try {
    const connections = await getActiveConnections();

    // Group by app
    const byApp = {};
    connections.forEach(c => {
      if (!byApp[c.package]) byApp[c.package] = [];
      byApp[c.package].push(c);
    });

    res.json({ connections, byApp, total: connections.length });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// DNS query log from logcat
app.get('/api/network/dns-log', async (req, res) => {
  try {
    const dnsLog = await adb.shell(
      'logcat -d -t 200 | grep -iE "dns|resolv|host|lookup|getaddr" | tail -50'
    ).catch(() => '');

    // Also get recent DNS cache
    const dnsCache = await adb.shell('dumpsys dnsresolver 2>/dev/null | head -100').catch(() => '');

    // Parse netd logs for DNS queries
    const netdDns = await adb.shell(
      'logcat -d -t 500 -s netd:* DnsProxyListener:* resolv:* | tail -80'
    ).catch(() => '');

    const queries = [];
    const allLogs = (dnsLog + '\n' + netdDns).split('\n');
    allLogs.forEach(line => {
      if (!line.trim()) return;
      const domainMatch = line.match(/(?:query|resolv|lookup|getaddr|DNS)[^\w]*(\S+\.\S+\.\S+)/i);
      const timeMatch = line.match(/^(\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}\.\d+)/);
      if (domainMatch || line.includes('dns') || line.includes('DNS')) {
        queries.push({
          time: timeMatch?.[1] || '',
          domain: domainMatch?.[1] || '',
          raw: line.trim().substring(0, 200),
        });
      }
    });

    res.json({ queries, dnsCache: dnsCache.substring(0, 2000), total: queries.length });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Per-app network stats
app.get('/api/network/stats', async (req, res) => {
  try {
    const stats = await adb.shell('dumpsys netstats detail 2>/dev/null | head -300').catch(() => '');

    // Get per-UID traffic from proc
    const uidStats = await adb.shell(
      'cat /proc/net/xt_qtaguid/stats 2>/dev/null | head -100'
    ).catch(() => '');

    // Get package mapping
    const pkgMap = {};
    const pkgList = await adb.shell('pm list packages -U 2>/dev/null | head -200').catch(() => '');
    pkgList.split('\n').forEach(line => {
      const match = line.match(/package:(\S+)\s+uid:(\d+)/);
      if (match) pkgMap[match[2]] = match[1];
    });

    // Parse UID stats
    const appTraffic = [];
    uidStats.split('\n').slice(1).forEach(line => {
      const parts = line.trim().split(/\s+/);
      if (parts.length >= 8) {
        const uid = parts[3];
        const rxBytes = parseInt(parts[5]) || 0;
        const txBytes = parseInt(parts[7]) || 0;
        if (rxBytes > 0 || txBytes > 0) {
          appTraffic.push({
            uid, package: pkgMap[uid] || `uid:${uid}`,
            rxBytes, txBytes,
            rx: formatFileSize(rxBytes), tx: formatFileSize(txBytes),
            total: formatFileSize(rxBytes + txBytes),
          });
        }
      }
    });

    // Deduplicate and sum by package
    const merged = {};
    appTraffic.forEach(a => {
      if (!merged[a.package]) merged[a.package] = { ...a, rxBytes: 0, txBytes: 0 };
      merged[a.package].rxBytes += a.rxBytes;
      merged[a.package].txBytes += a.txBytes;
    });

    const sorted = Object.values(merged).map(a => ({
      ...a, rx: formatFileSize(a.rxBytes), tx: formatFileSize(a.txBytes),
      total: formatFileSize(a.rxBytes + a.txBytes),
    })).sort((a, b) => (b.rxBytes + b.txBytes) - (a.rxBytes + a.txBytes));

    res.json({ appTraffic: sorted.slice(0, 50), rawStats: stats.substring(0, 3000) });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Start HTTP capture
app.post('/api/network/start-capture', async (req, res) => {
  try {
    if (captureActive) return res.json({ status: 'already_running', total: capturedRequests.length });

    captureActive = true;
    capturedRequests = [];

    // Poll connections every 2 seconds
    const seen = new Set();
    captureInterval = setInterval(async () => {
      if (!captureActive) return;
      try {
        const conns = await getActiveConnections();
        const timestamp = new Date().toISOString().substring(11, 19);

        conns.forEach(c => {
          const key = `${c.package}:${c.remoteIp}:${c.remotePort}`;
          if (!seen.has(key)) {
            seen.add(key);
            const portName = { 80: 'HTTP', 443: 'HTTPS', 8080: 'HTTP-ALT', 8443: 'HTTPS-ALT',
              53: 'DNS', 5228: 'GCM', 5229: 'GCM', 5230: 'GCM', 993: 'IMAPS', 587: 'SMTP' };
            capturedRequests.push({
              id: capturedRequests.length,
              time: timestamp,
              app: c.package,
              remoteIp: c.remoteIp,
              remotePort: c.remotePort,
              protocol: portName[c.remotePort] || c.protocol,
              state: c.state,
              type: c.remotePort === 443 ? 'HTTPS' : c.remotePort === 80 ? 'HTTP' : 'OTHER',
            });
          }
        });

        // Also grab logcat for HTTP URLs
        const httpLog = await adb.shell(
          'logcat -d -t 20 | grep -iE "http://|https://|URL|url=" | tail -10'
        ).catch(() => '');
        httpLog.split('\n').filter(l => l.trim()).forEach(line => {
          const urlMatch = line.match(/(https?:\/\/[^\s"'<>]+)/i);
          if (urlMatch && !seen.has(urlMatch[1])) {
            seen.add(urlMatch[1]);
            const url = urlMatch[1];
            try {
              const host = new URL(url).hostname;
              capturedRequests.push({
                id: capturedRequests.length,
                time: timestamp,
                app: 'logcat',
                remoteIp: host,
                remotePort: url.startsWith('https') ? 443 : 80,
                protocol: url.startsWith('https') ? 'HTTPS' : 'HTTP',
                state: 'URL_FOUND',
                type: 'URL',
                url,
              });
            } catch {}
          }
        });

      } catch {}
    }, 2000);

    res.json({ status: 'started', message: 'Network capture started. Polling connections every 2s.' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Stop capture
app.post('/api/network/stop-capture', async (req, res) => {
  captureActive = false;
  if (captureInterval) { clearInterval(captureInterval); captureInterval = null; }
  res.json({ status: 'stopped', total: capturedRequests.length, requests: capturedRequests });
});

// Get captured data
app.get('/api/network/capture-data', async (req, res) => {
  const since = parseInt(req.query.since) || 0;
  res.json({
    active: captureActive,
    total: capturedRequests.length,
    requests: capturedRequests.slice(since),
    newSince: capturedRequests.length,
  });
});

// Network snapshot (one-shot summary)
app.get('/api/network/snapshot', async (req, res) => {
  try {
    const [conns, netstat] = await Promise.all([
      getActiveConnections(),
      adb.shell('netstat -tupn 2>/dev/null || ss -tupn 2>/dev/null | head -60').catch(() => ''),
    ]);

    // Identify unique remote hosts
    const hosts = {};
    conns.forEach(c => {
      const key = c.remoteIp;
      if (!hosts[key]) hosts[key] = { ip: c.remoteIp, ports: new Set(), apps: new Set(), count: 0 };
      hosts[key].ports.add(c.remotePort);
      hosts[key].apps.add(c.package);
      hosts[key].count++;
    });

    const hostList = Object.values(hosts).map(h => ({
      ip: h.ip, ports: [...h.ports], apps: [...h.apps], count: h.count,
    })).sort((a, b) => b.count - a.count);

    res.json({
      totalConnections: conns.length,
      uniqueHosts: hostList.length,
      hosts: hostList.slice(0, 40),
      connections: conns.slice(0, 100),
      netstat: netstat.substring(0, 2000),
    });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Send/replay HTTP request via curl on device
app.post('/api/network/send-request', async (req, res) => {
  try {
    const { url, method = 'GET', headers = {}, body = '' } = req.body;
    if (!url) return res.status(400).json({ error: 'URL required' });

    let curlCmd = `curl -sSL -w "\\n---CURL_STATS---\\nHTTP_CODE:%{http_code}\\nTIME_TOTAL:%{time_total}\\nSIZE_DOWNLOAD:%{size_download}\\nCONTENT_TYPE:%{content_type}\\nREDIRECT_URL:%{redirect_url}" -X ${method} -D /data/local/tmp/resp_headers.txt`;

    // Add headers
    Object.entries(headers).forEach(([k, v]) => {
      if (v) curlCmd += ` -H "${k}: ${v}"`;
    });

    // Add body for POST/PUT/PATCH
    if (body && ['POST', 'PUT', 'PATCH'].includes(method.toUpperCase())) {
      curlCmd += ` -d '${body.replace(/'/g, "'\\''")}'`;
    }

    curlCmd += ` "${url}" 2>&1`;

    const startTime = Date.now();
    const output = await adb.shell(curlCmd).catch(e => `Error: ${e.message}`);
    const elapsed = Date.now() - startTime;

    // Parse stats
    const statsIdx = output.indexOf('---CURL_STATS---');
    let responseBody = output;
    let stats = {};

    if (statsIdx > -1) {
      responseBody = output.substring(0, statsIdx).trim();
      const statsSection = output.substring(statsIdx);
      statsSection.split('\n').forEach(line => {
        const [k, v] = line.split(':');
        if (k && v) stats[k.trim()] = v.trim();
      });
    }

    // Get response headers
    const respHeaders = await adb.shell('cat /data/local/tmp/resp_headers.txt 2>/dev/null').catch(() => '');

    // Parse response headers into object
    const headerObj = {};
    respHeaders.split('\n').forEach(line => {
      const colonIdx = line.indexOf(':');
      if (colonIdx > 0) {
        const key = line.substring(0, colonIdx).trim();
        const val = line.substring(colonIdx + 1).trim();
        headerObj[key] = val;
      }
    });

    res.json({
      url, method,
      statusCode: parseInt(stats.HTTP_CODE) || 0,
      responseHeaders: headerObj,
      responseHeadersRaw: respHeaders,
      body: responseBody.substring(0, 50000),
      contentType: stats.CONTENT_TYPE || headerObj['Content-Type'] || '',
      size: parseInt(stats.SIZE_DOWNLOAD) || responseBody.length,
      time: parseFloat(stats.TIME_TOTAL) || (elapsed / 1000),
      timeMs: elapsed,
      redirectUrl: stats.REDIRECT_URL || '',
    });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Reverse DNS / IP info
app.get('/api/network/resolve', async (req, res) => {
  try {
    const ip = req.query.ip;
    if (!ip) return res.status(400).json({ error: 'IP required' });

    const nslookup = await adb.shell(`nslookup ${ip} 2>/dev/null | tail -5`).catch(() => '');
    const hostname = nslookup.match(/name\s*=\s*(\S+)/i)?.[1] || '';

    res.json({ ip, hostname, raw: nslookup.trim() });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ─────────────────────────────────────────
// FILE INSPECTOR (hex, strings, entropy)
// ─────────────────────────────────────────

app.get('/api/files/inspect', async (req, res) => {
  try {
    const filePath = req.query.path;
    if (!filePath) return res.status(400).json({ error: 'File path required' });

    const [hexDump, fileInfo, stringsOutput, headBytes] = await Promise.all([
      adb.shell(`xxd -l 512 "${filePath}" 2>/dev/null`).catch(() => 'xxd not available'),
      adb.shell(`file "${filePath}" 2>/dev/null || stat -c "%F %s %Y" "${filePath}" 2>/dev/null`).catch(() => 'unknown'),
      adb.shell(`strings "${filePath}" 2>/dev/null | head -100`).catch(() => ''),
      adb.shell(`xxd -l 16 -p "${filePath}" 2>/dev/null`).catch(() => ''),
    ]);

    // Detect file type from magic bytes
    const magic = headBytes.trim().replace(/\s/g, '');
    let detectedType = 'Unknown';
    if (magic.startsWith('504b0304')) detectedType = 'ZIP Archive (APK/JAR/DOCX)';
    else if (magic.startsWith('7f454c46')) detectedType = 'ELF Binary (Linux/Android)';
    else if (magic.startsWith('89504e47')) detectedType = 'PNG Image';
    else if (magic.startsWith('ffd8ff')) detectedType = 'JPEG Image';
    else if (magic.startsWith('47494638')) detectedType = 'GIF Image';
    else if (magic.startsWith('25504446')) detectedType = 'PDF Document';
    else if (magic.startsWith('1f8b')) detectedType = 'GZIP Compressed';
    else if (magic.startsWith('425a68')) detectedType = 'BZIP2 Compressed';
    else if (magic.startsWith('fd377a58')) detectedType = 'XZ Compressed';
    else if (magic.startsWith('526172')) detectedType = 'RAR Archive';
    else if (magic.startsWith('377abcaf')) detectedType = '7-Zip Archive';
    else if (magic.startsWith('6465780a')) detectedType = 'Android DEX (Dalvik Executable)';
    else if (magic.startsWith('03000800')) detectedType = 'Android Binary XML';
    else if (magic.startsWith('7801') || magic.startsWith('789c') || magic.startsWith('78da')) detectedType = 'Zlib Compressed';
    else if (magic.startsWith('53514c69')) detectedType = 'SQLite Database';
    else if (magic.startsWith('00000018') || magic.startsWith('00000020')) detectedType = 'MP4/M4A Media';
    else if (magic.startsWith('4f676753')) detectedType = 'OGG Media';
    else if (magic.startsWith('494433')) detectedType = 'MP3 Audio (ID3)';
    else if (magic.startsWith('52494646')) detectedType = 'WAV/AVI (RIFF)';

    // Calculate simple entropy hint
    const uniqueHexPairs = new Set(magic.match(/.{2}/g) || []);
    const entropyHint = magic.length > 0
      ? (uniqueHexPairs.size / (magic.length / 2) > 0.85 ? 'High (possibly encrypted/compressed)' : 'Normal')
      : '?';

    res.json({
      path: filePath,
      fileInfo: fileInfo.trim(),
      detectedType,
      magicBytes: magic.substring(0, 32),
      hexDump: hexDump.substring(0, 4000),
      strings: stringsOutput.split('\n').filter(l => l.trim()),
      entropyHint,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────
// FILE READ / WRITE / EXTRACT
// ─────────────────────────────────────────

// Read text file content from device
app.get('/api/files/read', async (req, res) => {
  try {
    const filePath = req.query.path;
    if (!filePath) return res.status(400).json({ error: 'File path required' });
    const content = await adb.shell(`cat "${filePath}" 2>/dev/null`);
    res.json({ path: filePath, content });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Write content to a file on the device
app.post('/api/files/write', async (req, res) => {
  try {
    const { path: filePath, content } = req.body;
    if (!filePath) return res.status(400).json({ error: 'File path required' });
    if (content === undefined) return res.status(400).json({ error: 'Content required' });

    // Use printf to handle special characters, pipe to the file
    // Split into chunks if content is very long
    const safeContent = content.replace(/'/g, "'\\''");
    const lines = safeContent.split('\n');

    // Write first line (overwrite)
    if (lines.length > 0) {
      await adb.shell(`printf '%s\\n' '${lines[0].replace(/'/g, "'\\''")}' > "${filePath}"`);
    }
    // Append remaining lines
    for (let i = 1; i < lines.length; i++) {
      const safeLine = lines[i].replace(/'/g, "'\\''");
      await adb.shell(`printf '%s\\n' '${safeLine}' >> "${filePath}"`);
    }

    const stat = await adb.shell(`stat -c "%s" "${filePath}" 2>/dev/null`).catch(() => '?');
    res.json({ success: true, path: filePath, size: stat.trim() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Extract a file from APK to /sdcard
app.post('/api/apk/extract-file', async (req, res) => {
  try {
    const { package: pkg, fileName } = req.body;
    if (!pkg || !fileName) return res.status(400).json({ error: 'Package and fileName required' });

    const pathOutput = await adb.shell(`pm path ${pkg}`);
    const apkPath = parseApkPath(pathOutput);

    // Extract to a temp dir on the device
    const outDir = `/sdcard/decompiled_${pkg.split('.').pop()}`;
    await adb.shell(`mkdir -p "${outDir}"`);
    await adb.shell(`unzip -o "${apkPath}" "${fileName}" -d "${outDir}" 2>/dev/null`);

    const extractedPath = `${outDir}/${fileName}`;
    const content = await adb.shell(`cat "${extractedPath}" 2>/dev/null`).catch(() => null);

    res.json({
      success: true,
      extractedPath,
      outputDir: outDir,
      content: content ? content.substring(0, 50000) : null,
      isBinary: content === null,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────
// SCREENSHOT
// ─────────────────────────────────────────

app.get('/api/screenshot', async (req, res) => {
  try {
    execFileCb('adb', ['exec-out', 'screencap', '-p'], { encoding: 'buffer', maxBuffer: 1024 * 1024 * 10 }, (err, stdout) => {
      if (err) return res.status(500).json({ error: err.message });
      res.set('Content-Type', 'image/png');
      res.send(stdout);
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────
// LOGCAT (recent system logs)
// ─────────────────────────────────────────

app.get('/api/logcat', async (req, res) => {
  try {
    const lines = parseInt(req.query.lines) || 50;
    const level = req.query.level || 'V'; // V D I W E F
    const output = await adb.shell(`logcat -d -t ${lines} *:${level}`);
    const logLines = output.split('\n').map(line => {
      let type = 'verbose';
      if (line.includes(' E ') || line.includes(' E/')) type = 'error';
      else if (line.includes(' W ') || line.includes(' W/')) type = 'warn';
      else if (line.includes(' I ') || line.includes(' I/')) type = 'info';
      else if (line.includes(' D ') || line.includes(' D/')) type = 'debug';
      return { text: line, type };
    });
    res.json({ logs: logLines });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────
// WIFI INFO
// ─────────────────────────────────────────

app.get('/api/wifi', async (req, res) => {
  try {
    const [wifiInfo, ipInfo] = await Promise.all([
      adb.shell('dumpsys wifi | grep "mWifiInfo"').catch(() => ''),
      adb.shell('ip addr show wlan0').catch(() => ''),
    ]);
    const ssid = wifiInfo.match(/SSID: ([^,]+)/)?.[1] || 'N/A';
    const rssi = wifiInfo.match(/RSSI: (-?\d+)/)?.[1] || 'N/A';
    const linkSpeed = wifiInfo.match(/Link speed: (\d+)/)?.[1] || 'N/A';
    const ipMatch = ipInfo.match(/inet (\d+\.\d+\.\d+\.\d+)/);
    const ip = ipMatch?.[1] || 'N/A';
    const macMatch = ipInfo.match(/link\/ether ([\da-f:]+)/);
    const mac = macMatch?.[1] || 'N/A';

    res.json({ ssid, rssi: rssi + ' dBm', linkSpeed: linkSpeed + ' Mbps', ip, mac });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────
// NOTIFICATIONS
// ─────────────────────────────────────────

app.get('/api/notifications', async (req, res) => {
  try {
    const output = await adb.shell('dumpsys notification --noredact | grep -E "pkg=|title=|text=" | head -60');
    const notifications = [];
    const lines = output.split('\n');
    let current = {};
    for (const line of lines) {
      const pkgMatch = line.match(/pkg=(\S+)/);
      const titleMatch = line.match(/title=(.+)/);
      const textMatch = line.match(/text=(.+)/);
      if (pkgMatch) {
        if (current.pkg) notifications.push(current);
        current = { pkg: pkgMatch[1] };
      }
      if (titleMatch) current.title = titleMatch[1].trim();
      if (textMatch) current.text = textMatch[1].trim();
    }
    if (current.pkg) notifications.push(current);
    res.json({ notifications: notifications.slice(0, 20) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────
// SHELL ENDPOINT
// ─────────────────────────────────────────

app.post('/api/shell', async (req, res) => {
  try {
    const { command } = req.body;
    if (!command) return res.status(400).json({ error: 'Command required' });
    const output = await adb.rawShell(command);
    res.json({ success: true, output });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────
// START SERVER + WEBSOCKET
// ─────────────────────────────────────────

const server = createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

wss.on('connection', (ws) => {
  console.log('🔌 WebSocket client connected');

  const interval = setInterval(async () => {
    try {
      const devices = await adb.getDevices();
      const connected = devices.length > 0 && devices[0].status === 'device';

      let battery = {}, cpu = {};
      if (connected) {
        try {
          const [level, temp, cpuTemp] = await Promise.all([
            adb.shell('dumpsys battery | grep level'),
            adb.shell('dumpsys battery | grep temperature'),
            adb.shell('cat /sys/class/thermal/thermal_zone0/temp 2>/dev/null || echo 0'),
          ]);
          battery = {
            level: level.match(/\d+/)?.[0] || '?',
            temperature: temp.match(/\d+/)?.[0] || '?',
          };
          const rawTemp = parseInt(cpuTemp.trim()) || 0;
          cpu.temp = rawTemp > 1000 ? (rawTemp / 1000).toFixed(1) : rawTemp > 0 ? rawTemp.toString() : '?';
        } catch { /* ignore */ }
      }

      ws.send(JSON.stringify({
        type: 'status',
        connected,
        deviceCount: devices.length,
        battery,
        cpu,
        timestamp: Date.now(),
      }));
    } catch { /* ignore */ }
  }, 3000);

  ws.on('close', () => {
    clearInterval(interval);
    console.log('🔌 WebSocket client disconnected');
  });
});

server.listen(PORT, () => {
  console.log('');
  console.log('  ╔══════════════════════════════════════════════╗');
  console.log('  ║   🔧 Samsung Device Manager — API Server    ║');
  console.log(`  ║   🌐 http://localhost:${PORT}                   ║`);
  console.log('  ║   📱 Waiting for device connection...        ║');
  console.log('  ║   🔑 Hidden Features: ENABLED               ║');
  console.log('  ╚══════════════════════════════════════════════╝');
  console.log('');
});
