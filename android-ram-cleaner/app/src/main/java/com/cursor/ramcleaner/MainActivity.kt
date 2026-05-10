package com.cursor.ramcleaner

import android.app.ActivityManager
import android.content.Context
import android.content.pm.PackageManager
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.animation.AccelerateDecelerateInterpolator
import androidx.appcompat.app.AppCompatActivity
import androidx.core.animation.doOnEnd
import com.cursor.ramcleaner.databinding.ActivityMainBinding
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import androidx.lifecycle.lifecycleScope
import android.animation.ValueAnimator
import java.util.Locale

class MainActivity : AppCompatActivity() {

    private lateinit var binding: ActivityMainBinding
    private val refreshHandler = Handler(Looper.getMainLooper())
    private var isCleaning = false

    private val refreshRunnable = object : Runnable {
        override fun run() {
            if (!isCleaning) updateMemoryStats(animate = false)
            refreshHandler.postDelayed(this, REFRESH_INTERVAL_MS)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityMainBinding.inflate(layoutInflater)
        setContentView(binding.root)

        binding.cleanButton.setOnClickListener { startClean() }
        updateMemoryStats(animate = true)
    }

    override fun onResume() {
        super.onResume()
        refreshHandler.post(refreshRunnable)
    }

    override fun onPause() {
        super.onPause()
        refreshHandler.removeCallbacks(refreshRunnable)
    }

    private fun readMemoryInfo(): ActivityManager.MemoryInfo {
        val am = getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
        val info = ActivityManager.MemoryInfo()
        am.getMemoryInfo(info)
        return info
    }

    private fun updateMemoryStats(animate: Boolean) {
        val info = readMemoryInfo()
        val total = info.totalMem
        val available = info.availMem
        val used = total - available
        val pct = (used.toFloat() / total.toFloat()) * 100f

        binding.usedLabel.text = getString(R.string.used_format, formatBytes(used))
        binding.totalLabel.text = getString(R.string.total_format, formatBytes(total))
        binding.freeLabel.text = getString(R.string.free_format, formatBytes(available))

        if (animate) {
            val current = binding.gauge.percent
            ValueAnimator.ofFloat(current, pct).apply {
                duration = 700
                interpolator = AccelerateDecelerateInterpolator()
                addUpdateListener {
                    val v = it.animatedValue as Float
                    binding.gauge.percent = v
                    binding.percentLabel.text = String.format(Locale.US, "%.0f%%", v)
                }
                start()
            }
        } else {
            binding.gauge.percent = pct
            binding.percentLabel.text = String.format(Locale.US, "%.0f%%", pct)
        }
    }

    private fun startClean() {
        if (isCleaning) return
        isCleaning = true
        binding.cleanButton.isEnabled = false
        binding.statusLabel.text = getString(R.string.scanning)

        val before = readMemoryInfo().availMem

        lifecycleScope.launch {
            val killed = withContext(Dispatchers.IO) { killBackgroundApps() }

            // Give the system a moment to reclaim memory before re-reading.
            kotlinx.coroutines.delay(900)

            val after = readMemoryInfo().availMem
            val freed = (after - before).coerceAtLeast(0)

            binding.statusLabel.text = getString(
                R.string.cleaned_format,
                killed,
                formatBytes(freed)
            )

            val info = readMemoryInfo()
            val used = info.totalMem - info.availMem
            val targetPct = (used.toFloat() / info.totalMem.toFloat()) * 100f

            ValueAnimator.ofFloat(binding.gauge.percent, targetPct).apply {
                duration = 900
                interpolator = AccelerateDecelerateInterpolator()
                addUpdateListener {
                    val v = it.animatedValue as Float
                    binding.gauge.percent = v
                    binding.percentLabel.text = String.format(Locale.US, "%.0f%%", v)
                }
                doOnEnd {
                    isCleaning = false
                    binding.cleanButton.isEnabled = true
                    updateMemoryStats(animate = false)
                }
                start()
            }
        }
    }

    /**
     * Iterates installed user packages and asks the system to terminate any
     * background processes belonging to them. The system may immediately
     * restart sticky services, but transient background work is reclaimed.
     */
    private fun killBackgroundApps(): Int {
        val am = getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
        val pm = packageManager
        val self = packageName
        val packages = pm.getInstalledPackages(0)
        var count = 0
        for (p in packages) {
            val name = p.packageName ?: continue
            if (name == self) continue
            val isSystem = (p.applicationInfo?.flags ?: 0) and
                (android.content.pm.ApplicationInfo.FLAG_SYSTEM or
                    android.content.pm.ApplicationInfo.FLAG_UPDATED_SYSTEM_APP) != 0
            if (isSystem) continue
            try {
                am.killBackgroundProcesses(name)
                count++
            } catch (_: SecurityException) {
                // Some OEM ROMs deny KILL_BACKGROUND_PROCESSES; ignore.
            } catch (_: Exception) {
            }
        }
        return count
    }

    private fun formatBytes(bytes: Long): String {
        if (bytes <= 0) return "0 B"
        val units = arrayOf("B", "KB", "MB", "GB", "TB")
        val digitGroups = (Math.log10(bytes.toDouble()) / Math.log10(1024.0)).toInt()
            .coerceIn(0, units.size - 1)
        val value = bytes / Math.pow(1024.0, digitGroups.toDouble())
        return String.format(Locale.US, "%.2f %s", value, units[digitGroups])
    }

    companion object {
        private const val REFRESH_INTERVAL_MS = 1500L
    }
}
