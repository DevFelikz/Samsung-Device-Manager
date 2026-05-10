package com.cursor.ramcleaner

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.SweepGradient
import android.util.AttributeSet
import android.view.View

/**
 * Minimal circular percentage gauge with a soft track and a colored arc that
 * shifts from green -> amber -> red as it fills.
 */
class CircularGaugeView @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null,
    defStyleAttr: Int = 0
) : View(context, attrs, defStyleAttr) {

    var percent: Float = 0f
        set(value) {
            field = value.coerceIn(0f, 100f)
            invalidate()
        }

    private val strokeWidthPx = dp(14f)
    private val rect = RectF()

    private val trackPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeCap = Paint.Cap.ROUND
        strokeWidth = strokeWidthPx
        color = Color.parseColor("#1F2A3A")
    }

    private val arcPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeCap = Paint.Cap.ROUND
        strokeWidth = strokeWidthPx
    }

    override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
        super.onSizeChanged(w, h, oldw, oldh)
        val pad = strokeWidthPx / 2f + dp(4f)
        rect.set(pad, pad, w - pad, h - pad)
        val gradient = SweepGradient(
            w / 2f, h / 2f,
            intArrayOf(
                Color.parseColor("#22D3EE"),
                Color.parseColor("#34D399"),
                Color.parseColor("#FBBF24"),
                Color.parseColor("#F87171"),
                Color.parseColor("#22D3EE")
            ),
            null
        )
        arcPaint.shader = gradient
    }

    override fun onDraw(canvas: Canvas) {
        canvas.drawArc(rect, 0f, 360f, false, trackPaint)
        val sweep = (percent / 100f) * 360f
        canvas.drawArc(rect, -90f, sweep, false, arcPaint)
    }

    private fun dp(v: Float): Float =
        v * resources.displayMetrics.density
}
