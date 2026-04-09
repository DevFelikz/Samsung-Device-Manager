# 📱 Samsung Device Manager

![License](https://img.shields.io/badge/license-MIT-blue)
![Version](https://img.shields.io/badge/version-1.0.0-green)
![Platform](https://img.shields.io/badge/platform-Android-success)

A premium, full-suite web application that empowers advanced Android users, developers, and power enthusiasts to deeply manage, reverse-engineer, and tweak their Samsung devices directly from their browser. Built entirely locally, bridging a sleek modern Vite frontend to your connected Android smartphone using Node.js and the ADB (Android Debug Bridge).

---

## 🌟 Key Features

**📊 Real-time Device Dashboard**
<img src="screenshots/device.png" width="800" alt="Device Dashboard" />
- View granular hardware stats immediately (battery health/voltage, CPU temperatures, specific software build signatures & security patches).
- High performance WebSocket streams ensure live data tracking without manual refreshes.

**🧹 Smart Bloatware Debloater**
<img src="screenshots/bloatware.png" width="800" alt="Bloatware Removal" />
- Integrates a comprehensive, Samsung-specific dictionary to easily identify hidden, aggressive system bloatware.
- Classifies bloatware by "Safety Level" (Safe to Remove vs Critical) to prevent unintentional breaking of the OS.

**⚡ Android Tweaks & Configuration Suite**
<img src="screenshots/tweaks.png" width="800" alt="Tweaks Suite" />
- Seamlessly toggle performance limits (animations, background caches).
- Run highly specific ADB performance macros right from inside the UI.

**📂 Native File Browser & System Editor**
<img src="screenshots/files.png" width="800" alt="Native File Browser" />
- Traverse the entire device root structure via the web.
- Includes a dedicated `Root FS/Partitions` inspector.
- Globally search your device for file contents or directory names directly from your browser.
- Edit sensitive configurations like the `hosts` file dynamically.

**🧬 APK Decompiler & DEX Reverse-Engineering**
<img src="screenshots/decompiler.png" width="800" alt="APK Decompiler" />
- Full on-device App exploration. Decompile `.apk` files directly to view Android Manifests, Native Libs (`.so`), Strings, and internal Content structures.
- Launch a live **Hex Editor** to modify encrypted or binary `.dex` files block-by-block.

**🌐 DevTools Network Inspector**
<img src="screenshots/network.png" width="800" alt="Network Inspector" />
- Modeled gracefully after the renowned Chrome DevTools suite.
- Sniff live active remote DNS and IP socket traffic originating from internal device applications.
- **Compose & Replay:** Intercept an app's traffic pattern and craft your own `GET/POST` requests wrapped over your Android's outbound headers (great for vulnerability analysis and ad-tracking inspection).

**💻 Embedded Web Terminal**
<img src="screenshots/terminal.png" width="800" alt="Embedded Terminal" />
- Direct integration into your local machine's `adb shell` to orchestrate command-line functions out-of-the-box.

---

## 🚀 Installation & Usage

### Prerequisites
1. **Node.js**: Ensure Node (v18+) is installed on your machine.
2. **ADB Installed**: You must have the [Platform Tools (ADB)](https://developer.android.com/studio/releases/platform-tools) installed and universally added to your system's `PATH`.
3. **USB Debugging**: On your Samsung device, unlock Developer Options (Tap "Build Number" 7 times). Inside Developer Options, toggle **USB Debugging** on. 
4. Allow the prompt on your phone's screen when initially connecting it to your PC.

### Quick Start

1. **Clone the Repository**
   ```bash
   git clone https://github.com/yourusername/samsung-device-manager.git
   cd samsung-device-manager
   ```

2. **Install Dependencies**
   ```bash
   npm install
   ```

3. **Plug your device into your computer over USB**
   - Ensure the phone is unlocked and authorized.

4. **Launch the App**
   ```bash
   npm run dev
   ```

The terminal will boot two concurrent servers:
- **Backend API**: `http://localhost:3001`
- **Frontend App**: `http://localhost:3000`

Automatically open your web browser to **`http://localhost:3000`** and the dashboard will immediately map to your device.

---

## 🛠️ Architecture

- **Frontend**: Lightweight vanilla JS logic bound to minimal, modern HTML structures and beautifully sculpted with custom CSS designed for "Pro-User" Aesthetics. Served via **Vite**.
- **Backend**: **Express.js** providing the API architecture to rapidly interface with your device logic. **WebSockets (ws)** provide continuous two-way communication to surface active device metrics.

---

## ⚠️ Disclaimer & Safety
This suite is exceedingly powerful. Functions like uninstalling essential bloatware, modifying active `.dex` files, or flashing specific files natively pose varying risks to device stability.
- ALWAYS backup your important Android data before utilizing "Expert" level tweaks.
- Authors are not responsible for any soft-bricks or bootloops. Use modifying commands responsibly!

## 📜 License
This project is licensed under the MIT License - see the LICENSE file for details.
