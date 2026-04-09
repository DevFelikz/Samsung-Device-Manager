/**
 * Samsung Bloatware Database
 * Curated list of Samsung packages safe to remove/disable.
 * Safety levels: 'safe' = no side effects, 'caution' = minor feature loss, 'risky' = may affect core features
 */
export const bloatwareDb = [
  // ═══════════════════════════════════════
  // BIXBY
  // ═══════════════════════════════════════
  { pkg: 'com.samsung.android.bixby.agent', name: 'Bixby Voice', category: 'Bixby', safety: 'safe', desc: 'Bixby voice assistant' },
  { pkg: 'com.samsung.android.bixby.service', name: 'Bixby Service', category: 'Bixby', safety: 'safe', desc: 'Background Bixby service' },
  { pkg: 'com.samsung.android.visionintelligence', name: 'Bixby Vision', category: 'Bixby', safety: 'safe', desc: 'Camera-based AI recognition' },
  { pkg: 'com.samsung.android.bixby.wakeup', name: 'Bixby Wakeup', category: 'Bixby', safety: 'safe', desc: 'Hey Bixby voice activation' },
  { pkg: 'com.samsung.android.app.routines', name: 'Bixby Routines', category: 'Bixby', safety: 'safe', desc: 'Automated routines (can use Tasker instead)' },
  { pkg: 'com.samsung.android.bixby.dictation', name: 'Bixby Dictation', category: 'Bixby', safety: 'safe', desc: 'Bixby voice-to-text' },

  // ═══════════════════════════════════════
  // AR / CAMERA EXTRAS
  // ═══════════════════════════════════════
  { pkg: 'com.samsung.android.arzone', name: 'AR Zone', category: 'AR & Camera', safety: 'safe', desc: 'Augmented Reality hub' },
  { pkg: 'com.samsung.android.aremoji', name: 'AR Emoji', category: 'AR & Camera', safety: 'safe', desc: 'Animated emoji avatars' },
  { pkg: 'com.samsung.android.ardrawing', name: 'AR Doodle', category: 'AR & Camera', safety: 'safe', desc: 'Draw in augmented reality' },
  { pkg: 'com.samsung.android.app.dressroom', name: 'AR Emoji Editor', category: 'AR & Camera', safety: 'safe', desc: 'Edit AR emoji outfits' },
  { pkg: 'com.samsung.android.stickercenter', name: 'Sticker Center', category: 'AR & Camera', safety: 'safe', desc: 'Sticker downloads for emoji' },

  // ═══════════════════════════════════════
  // SAMSUNG APPS
  // ═══════════════════════════════════════
  { pkg: 'com.samsung.android.app.spage', name: 'Samsung Free / Daily', category: 'Samsung Apps', safety: 'safe', desc: 'News and entertainment feed on home screen' },
  { pkg: 'com.samsung.android.game.gamehome', name: 'Game Launcher', category: 'Samsung Apps', safety: 'safe', desc: 'Game management hub' },
  { pkg: 'com.samsung.android.game.gametools', name: 'Game Tools', category: 'Samsung Apps', safety: 'safe', desc: 'In-game overlay tools' },
  { pkg: 'com.samsung.android.app.tips', name: 'Samsung Tips', category: 'Samsung Apps', safety: 'safe', desc: 'Tips and tricks app' },
  { pkg: 'com.samsung.android.voc', name: 'Samsung Members', category: 'Samsung Apps', safety: 'safe', desc: 'Community and support app' },
  { pkg: 'com.samsung.android.app.watchmanagerstub', name: 'Galaxy Wearable', category: 'Samsung Apps', safety: 'safe', desc: 'Smartwatch companion (if no Galaxy Watch)' },
  { pkg: 'com.samsung.android.oneconnect', name: 'SmartThings', category: 'Samsung Apps', safety: 'safe', desc: 'IoT device management' },
  { pkg: 'com.samsung.android.mobileservice', name: 'Samsung Experience', category: 'Samsung Apps', safety: 'caution', desc: 'Samsung account services' },
  { pkg: 'com.samsung.android.app.sbrowseredge', name: 'Samsung Internet', category: 'Samsung Apps', safety: 'safe', desc: 'Samsung web browser (if using Chrome)' },
  { pkg: 'com.samsung.android.email.provider', name: 'Samsung Email', category: 'Samsung Apps', safety: 'safe', desc: 'Built-in email client (if using Gmail)' },
  { pkg: 'com.samsung.android.calendar', name: 'Samsung Calendar', category: 'Samsung Apps', safety: 'safe', desc: 'Calendar app (if using Google Calendar)' },
  { pkg: 'com.samsung.android.app.reminder', name: 'Samsung Reminder', category: 'Samsung Apps', safety: 'safe', desc: 'Reminders app' },
  { pkg: 'com.samsung.android.weather', name: 'Samsung Weather', category: 'Samsung Apps', safety: 'safe', desc: 'Weather widget and app' },
  { pkg: 'com.samsung.android.app.clockpack', name: 'Samsung Clock Widgets', category: 'Samsung Apps', safety: 'safe', desc: 'Extra clock widget styles' },
  { pkg: 'com.samsung.android.forest', name: 'Samsung Health Monitor', category: 'Samsung Apps', safety: 'safe', desc: 'Health monitoring (Galaxy Watch)' },
  { pkg: 'com.samsung.android.app.camera.sticker.facearavatar.preload', name: 'Camera Stickers', category: 'Samsung Apps', safety: 'safe', desc: 'Preloaded camera stickers' },

  // ═══════════════════════════════════════
  // SAMSUNG SERVICES
  // ═══════════════════════════════════════
  { pkg: 'com.samsung.android.spay', name: 'Samsung Pay', category: 'Samsung Services', safety: 'safe', desc: 'Samsung mobile payments' },
  { pkg: 'com.samsung.android.samsungpass', name: 'Samsung Pass', category: 'Samsung Services', safety: 'safe', desc: 'Biometric password manager' },
  { pkg: 'com.samsung.android.authfw', name: 'Samsung Authentication', category: 'Samsung Services', safety: 'caution', desc: 'Authentication framework' },
  { pkg: 'com.samsung.android.scloud', name: 'Samsung Cloud', category: 'Samsung Services', safety: 'safe', desc: 'Samsung cloud backup' },
  { pkg: 'com.samsung.android.mdx', name: 'Samsung DeX', category: 'Samsung Services', safety: 'safe', desc: 'Desktop experience mode' },
  { pkg: 'com.samsung.android.app.sharelive', name: 'Samsung Share Live', category: 'Samsung Services', safety: 'safe', desc: 'Live screen sharing' },
  { pkg: 'com.samsung.android.app.galaxyfinder', name: 'Galaxy Finder', category: 'Samsung Services', safety: 'safe', desc: 'Device search in settings' },
  { pkg: 'com.samsung.android.kidsinstaller', name: 'Kids Installer', category: 'Samsung Services', safety: 'safe', desc: 'Samsung Kids setup' },
  { pkg: 'com.samsung.android.app.ledcover', name: 'LED Cover', category: 'Samsung Services', safety: 'safe', desc: 'LED case integration' },

  // ═══════════════════════════════════════
  // THIRD-PARTY PREINSTALLED
  // ═══════════════════════════════════════
  { pkg: 'com.facebook.katana', name: 'Facebook', category: 'Third-Party', safety: 'safe', desc: 'Facebook app (preinstalled)' },
  { pkg: 'com.facebook.services', name: 'Facebook Services', category: 'Third-Party', safety: 'safe', desc: 'Facebook background services' },
  { pkg: 'com.facebook.appmanager', name: 'Facebook App Manager', category: 'Third-Party', safety: 'safe', desc: 'Facebook auto-updater' },
  { pkg: 'com.facebook.system', name: 'Facebook System', category: 'Third-Party', safety: 'safe', desc: 'Facebook system integration' },
  { pkg: 'com.microsoft.skydrive', name: 'Microsoft OneDrive', category: 'Third-Party', safety: 'safe', desc: 'OneDrive cloud storage' },
  { pkg: 'com.microsoft.office.officehubrow', name: 'Microsoft 365', category: 'Third-Party', safety: 'safe', desc: 'MS Office hub' },
  { pkg: 'com.microsoft.office.outlook', name: 'Microsoft Outlook', category: 'Third-Party', safety: 'safe', desc: 'Outlook email' },
  { pkg: 'com.linkedin.android', name: 'LinkedIn', category: 'Third-Party', safety: 'safe', desc: 'LinkedIn preinstalled' },
  { pkg: 'com.spotify.music', name: 'Spotify', category: 'Third-Party', safety: 'safe', desc: 'Spotify (preinstalled version)' },
  { pkg: 'com.netflix.mediaclient', name: 'Netflix', category: 'Third-Party', safety: 'safe', desc: 'Netflix (preinstalled version)' },
  { pkg: 'com.tiktok.samsung', name: 'TikTok', category: 'Third-Party', safety: 'safe', desc: 'TikTok (Samsung preinstall)' },
  { pkg: 'com.booking', name: 'Booking.com', category: 'Third-Party', safety: 'safe', desc: 'Booking.com travel app' },

  // ═══════════════════════════════════════
  // GOOGLE BLOAT (optional)
  // ═══════════════════════════════════════
  { pkg: 'com.google.android.apps.youtube.music', name: 'YouTube Music', category: 'Google', safety: 'safe', desc: 'YouTube Music (if using Spotify)' },
  { pkg: 'com.google.android.apps.tachyon', name: 'Google Duo/Meet', category: 'Google', safety: 'safe', desc: 'Google video calling' },
  { pkg: 'com.google.android.apps.googleassistant', name: 'Google Assistant', category: 'Google', safety: 'caution', desc: 'Google voice assistant' },
  { pkg: 'com.google.android.projection.gearhead', name: 'Android Auto', category: 'Google', safety: 'safe', desc: 'Android Auto (if not used in car)' },
  { pkg: 'com.google.android.apps.wellbeing', name: 'Digital Wellbeing', category: 'Google', safety: 'safe', desc: 'Screen time tracking' },
  { pkg: 'com.google.android.feedback', name: 'Google Feedback', category: 'Google', safety: 'safe', desc: 'Feedback reporter' },
  { pkg: 'com.google.android.apps.podcasts', name: 'Google Podcasts', category: 'Google', safety: 'safe', desc: 'Podcast app' },
];

/**
 * System tweaks database
 */
export const tweaksDb = [
  // ═══════════════════════════════════════
  // PERFORMANCE
  // ═══════════════════════════════════════
  {
    id: 'disable_animations',
    name: 'Disable Animations',
    category: 'Performance',
    icon: '⚡',
    desc: 'Remove all UI animations for snappier feel',
    commands: [
      'settings put global window_animation_scale 0',
      'settings put global transition_animation_scale 0',
      'settings put global animator_duration_scale 0',
    ],
    revert: [
      'settings put global window_animation_scale 1',
      'settings put global transition_animation_scale 1',
      'settings put global animator_duration_scale 1',
    ],
    check: 'settings get global window_animation_scale',
    activeValue: '0',
  },
  {
    id: 'reduce_animations',
    name: 'Reduce Animations (0.5x)',
    category: 'Performance',
    icon: '🎞️',
    desc: 'Half-speed animations — fast but still smooth',
    commands: [
      'settings put global window_animation_scale 0.5',
      'settings put global transition_animation_scale 0.5',
      'settings put global animator_duration_scale 0.5',
    ],
    revert: [
      'settings put global window_animation_scale 1',
      'settings put global transition_animation_scale 1',
      'settings put global animator_duration_scale 1',
    ],
    check: 'settings get global window_animation_scale',
    activeValue: '0.5',
  },
  {
    id: 'limit_bg_processes',
    name: 'Limit Background Processes',
    category: 'Performance',
    icon: '🧹',
    desc: 'Keep max 2 background processes to free RAM',
    commands: ['settings put global app_idle_constants inactive_to=600000,parole_duration=60000'],
    revert: ['settings delete global app_idle_constants'],
    check: 'settings get global app_idle_constants',
    activeValue: null,
  },

  // ═══════════════════════════════════════
  // DISPLAY
  // ═══════════════════════════════════════
  {
    id: 'force_dark_mode',
    name: 'Force Dark Mode (All Apps)',
    category: 'Display',
    icon: '🌙',
    desc: 'Force dark mode on apps that don\'t natively support it',
    commands: ['settings put secure ui_night_mode 2'],
    revert: ['settings put secure ui_night_mode 1'],
    check: 'settings get secure ui_night_mode',
    activeValue: '2',
  },
  {
    id: 'high_refresh',
    name: 'Force High Refresh Rate',
    category: 'Display',
    icon: '🖥️',
    desc: 'Force maximum refresh rate (120Hz/90Hz if supported)',
    commands: ['settings put system peak_refresh_rate 120.0', 'settings put system min_refresh_rate 120.0'],
    revert: ['settings put system peak_refresh_rate 60.0', 'settings delete system min_refresh_rate'],
    check: 'settings get system peak_refresh_rate',
    activeValue: '120.0',
  },
  {
    id: 'change_dpi_small',
    name: 'Smaller UI (Higher DPI)',
    category: 'Display',
    icon: '🔍',
    desc: 'Fit more content on screen by increasing density to 480',
    commands: ['wm density 480'],
    revert: ['wm density reset'],
    check: 'wm density',
    activeValue: '480',
  },
  {
    id: 'change_dpi_smaller',
    name: 'Even Smaller UI (520 DPI)',
    category: 'Display',
    icon: '🔬',
    desc: 'Maximum content density — 520 DPI',
    commands: ['wm density 520'],
    revert: ['wm density reset'],
    check: 'wm density',
    activeValue: '520',
  },

  // ═══════════════════════════════════════
  // BATTERY
  // ═══════════════════════════════════════
  {
    id: 'disable_sync',
    name: 'Disable Auto-Sync',
    category: 'Battery',
    icon: '🔋',
    desc: 'Disable automatic account syncing to save battery',
    commands: ['settings put global auto_sync 0'],
    revert: ['settings put global auto_sync 1'],
    check: 'settings get global auto_sync',
    activeValue: '0',
  },
  {
    id: 'disable_always_on',
    name: 'Disable Always-On Display',
    category: 'Battery',
    icon: '📴',
    desc: 'Turn off AOD to save battery',
    commands: ['settings put system aod_mode 0'],
    revert: ['settings put system aod_mode 1'],
    check: 'settings get system aod_mode',
    activeValue: '0',
  },
  {
    id: 'doze_aggressive',
    name: 'Aggressive Doze Mode',
    category: 'Battery',
    icon: '💤',
    desc: 'More aggressive battery savings when screen is off',
    commands: [
      'dumpsys deviceidle enable',
      'dumpsys deviceidle force-idle',
    ],
    revert: ['dumpsys deviceidle disable'],
    check: 'dumpsys deviceidle get active',
    activeValue: null,
  },

  // ═══════════════════════════════════════
  // PRIVACY
  // ═══════════════════════════════════════
  {
    id: 'disable_usage_stats',
    name: 'Disable Usage Statistics',
    category: 'Privacy',
    icon: '🔒',
    desc: 'Stop Samsung from collecting usage data',
    commands: [
      'settings put global samsung_errorlog_agree 0',
      'settings put global device_provisioned 1',
    ],
    revert: [],
    check: 'settings get global samsung_errorlog_agree',
    activeValue: '0',
  },
  {
    id: 'disable_diagnostics',
    name: 'Disable Diagnostic Reporting',
    category: 'Privacy',
    icon: '🛡️',
    desc: 'Disable diagnostic data sent to Samsung and Google',
    commands: [
      'settings put global send_action_app_error 0',
      'settings put secure send_action_app_error 0',
    ],
    revert: [
      'settings put global send_action_app_error 1',
      'settings put secure send_action_app_error 1',
    ],
    check: 'settings get global send_action_app_error',
    activeValue: '0',
  },

  // ═══════════════════════════════════════
  // QUALITY OF LIFE
  // ═══════════════════════════════════════
  {
    id: 'disable_notification_sounds',
    name: 'Silent Notifications',
    category: 'QoL',
    icon: '🔇',
    desc: 'Mute all notification sounds system-wide',
    commands: ['settings put system notification_sound ""'],
    revert: ['settings delete system notification_sound'],
    check: 'settings get system notification_sound',
    activeValue: '',
  },
  {
    id: 'max_screen_timeout',
    name: 'Max Screen Timeout (10 min)',
    category: 'QoL',
    icon: '⏱️',
    desc: 'Keep screen on for 10 minutes before auto-lock',
    commands: ['settings put system screen_off_timeout 600000'],
    revert: ['settings put system screen_off_timeout 30000'],
    check: 'settings get system screen_off_timeout',
    activeValue: '600000',
  },
  {
    id: 'show_touches',
    name: 'Show Touches',
    category: 'QoL',
    icon: '👆',
    desc: 'Show touch indicators on screen (useful for screen recording)',
    commands: ['settings put system show_touches 1'],
    revert: ['settings put system show_touches 0'],
    check: 'settings get system show_touches',
    activeValue: '1',
  },
];
