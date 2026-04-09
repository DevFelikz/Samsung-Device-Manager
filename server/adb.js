import { execFile, exec } from 'child_process';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);
const execAsync = promisify(exec);

/**
 * ADB Wrapper — safely executes ADB commands
 */
class ADB {
  constructor() {
    this.adbPath = 'adb'; // Assumes adb is in PATH
  }

  /**
   * Run an ADB command and return stdout
   */
  async run(...args) {
    try {
      const { stdout, stderr } = await execFileAsync(this.adbPath, args, {
        timeout: 15000,
        maxBuffer: 1024 * 1024 * 5,
      });
      return stdout.trim();
    } catch (err) {
      if (err.killed) throw new Error('ADB command timed out');
      if (err.code === 'ENOENT') throw new Error('ADB not found. Please install Android platform-tools and add to PATH.');
      throw new Error(err.stderr?.trim() || err.message);
    }
  }

  /**
   * Run an ADB shell command
   */
  async shell(command) {
    return this.run('shell', command);
  }

  /**
   * Check if a device is connected
   */
  async getDevices() {
    const output = await this.run('devices', '-l');
    const lines = output.split('\n').slice(1).filter(l => l.trim());
    return lines.map(line => {
      const parts = line.trim().split(/\s+/);
      const serial = parts[0];
      const status = parts[1];
      const info = {};
      parts.slice(2).forEach(part => {
        const [key, val] = part.split(':');
        if (key && val) info[key] = val;
      });
      return { serial, status, ...info };
    });
  }

  /**
   * Get detailed device info
   */
  async getDeviceInfo() {
    const [model, brand, androidVer, sdk, serial, buildId, security, totalMem, display] = await Promise.all([
      this.shell('getprop ro.product.model').catch(() => 'Unknown'),
      this.shell('getprop ro.product.brand').catch(() => 'Unknown'),
      this.shell('getprop ro.build.version.release').catch(() => 'Unknown'),
      this.shell('getprop ro.build.version.sdk').catch(() => 'Unknown'),
      this.shell('getprop ro.serialno').catch(() => 'Unknown'),
      this.shell('getprop ro.build.display.id').catch(() => 'Unknown'),
      this.shell('getprop ro.build.version.security_patch').catch(() => 'Unknown'),
      this.shell('cat /proc/meminfo | head -1').catch(() => 'Unknown'),
      this.shell('wm size').catch(() => 'Unknown'),
    ]);

    // Get battery info
    let battery = {};
    try {
      const batteryRaw = await this.shell('dumpsys battery');
      const lines = batteryRaw.split('\n');
      lines.forEach(line => {
        const match = line.trim().match(/^(\w[\w\s]*?):\s*(.+)$/);
        if (match) battery[match[1].trim().toLowerCase().replace(/\s+/g, '_')] = match[2].trim();
      });
    } catch (e) { /* ignore */ }

    // Get storage info
    let storage = {};
    try {
      const storageRaw = await this.shell('df /data | tail -1');
      const parts = storageRaw.trim().split(/\s+/);
      if (parts.length >= 4) {
        storage = {
          total: parts[1],
          used: parts[2],
          available: parts[3],
          percent: parts[4],
        };
      }
    } catch (e) { /* ignore */ }

    return {
      model,
      brand: brand.charAt(0).toUpperCase() + brand.slice(1),
      androidVersion: androidVer,
      sdkVersion: sdk,
      serial,
      buildId,
      securityPatch: security,
      totalMemory: totalMem.replace('MemTotal:', '').trim(),
      display: display.replace('Physical size: ', ''),
      battery,
      storage,
    };
  }

  /**
   * Get list of installed packages
   */
  async getPackages(type = 'all') {
    let flag = '';
    if (type === 'system') flag = '-s';
    else if (type === 'third-party') flag = '-3';
    else if (type === 'disabled') flag = '-d';

    const cmd = flag ? `pm list packages ${flag}` : 'pm list packages';
    const output = await this.shell(cmd);
    return output
      .split('\n')
      .map(l => l.replace('package:', '').trim())
      .filter(l => l.length > 0)
      .sort();
  }

  /**
   * Get enabled/disabled state of a package
   */
  async getPackageState(pkg) {
    try {
      const output = await this.shell(`pm list packages -d | grep ${pkg}`);
      return output.includes(pkg) ? 'disabled' : 'enabled';
    } catch {
      return 'enabled';
    }
  }

  /**
   * Uninstall a package for the current user (safe, reversible)
   */
  async uninstallPackage(pkg) {
    return this.shell(`pm uninstall -k --user 0 ${pkg}`);
  }

  /**
   * Disable a package
   */
  async disablePackage(pkg) {
    return this.shell(`pm disable-user --user 0 ${pkg}`);
  }

  /**
   * Enable a package
   */
  async enablePackage(pkg) {
    return this.shell(`pm enable ${pkg}`);
  }

  /**
   * Reinstall a previously uninstalled package
   */
  async reinstallPackage(pkg) {
    return this.shell(`cmd package install-existing ${pkg}`);
  }

  /**
   * Force stop an app
   */
  async forceStop(pkg) {
    return this.shell(`am force-stop ${pkg}`);
  }

  /**
   * Clear app cache
   */
  async clearCache(pkg) {
    return this.shell(`pm clear ${pkg}`);
  }

  /**
   * Get app size info
   */
  async getAppSize(pkg) {
    try {
      const output = await this.shell(`dumpsys package ${pkg} | grep -E "codePath|dataDir|versionName"`);
      return output;
    } catch {
      return '';
    }
  }

  /**
   * Run a raw shell command
   */
  async rawShell(command) {
    // Safety: block rm -rf / and other dangerous commands
    const dangerous = [
      /rm\s+-rf\s+\//,
      /format\s+/,
      /mkfs/,
      /dd\s+if=/,
      /flash/,
    ];
    for (const pattern of dangerous) {
      if (pattern.test(command)) {
        throw new Error('⛔ Dangerous command blocked for safety');
      }
    }
    return this.shell(command);
  }
}

export default new ADB();
