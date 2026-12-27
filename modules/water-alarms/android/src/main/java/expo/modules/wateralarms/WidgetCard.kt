package expo.modules.wateralarms

import android.content.Context
import android.graphics.*
import kotlin.math.min

/** Render the non-interactive artwork and fitted text together. RemoteViews adds
 * accessible hit regions at x=0..35% and 35..51%, both in the bottom 40%. */
internal object WidgetCard {
  @Suppress("DEPRECATION")
  fun draw(ctx: Context, state: WidgetState, aspect: Float): Bitmap {
    val row = if (state.due) 1 else if (state.recorded || state.met) 2 else 0
    val res = if (state.night) R.drawable.water_widget_night else R.drawable.water_widget_day
    val image = ctx.resources.openRawResource(res).use { stream ->
      val decoder = requireNotNull(BitmapRegionDecoder.newInstance(stream, false))
      try {
        val h = decoder.height / 3
        requireNotNull(decoder.decodeRegion(Rect(0, row*h+2, decoder.width, (row+1)*h-2), null))
      } finally { decoder.recycle() }
    }
    val width = min(900, ctx.resources.displayMetrics.widthPixels).coerceAtLeast(320)
    val height = (width / aspect).toInt()
    val card = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(card)
    val p = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
    val w = 1000f
    val h = w / aspect
    canvas.scale(width / w, height / h)
    val radius = min(60f, h*.15f)
    // Keep the entire fox visible. Wide launchers extend the dark left shore.
    val scale = min(w / image.width, h / image.height)
    val dx = (w - image.width * scale).coerceAtLeast(0f)
    val dy = (h - image.height * scale)/2
    p.shader = BitmapShader(image, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP).apply {
      setLocalMatrix(Matrix().apply { setScale(scale, scale); postTranslate(dx,dy) })
    }
    canvas.drawRoundRect(0f,0f,w,h,radius,radius,p)
    p.shader = LinearGradient(0f,0f,510f,0f,0x60001724,0,Shader.TileMode.CLAMP)
    canvas.drawRoundRect(0f,0f,w,h,radius,radius,p)
    p.shader = null
    image.recycle()

    val mint = 0xffa5f6d5.toInt()
    val accent = if (state.due) 0xffffdc72.toInt() else mint
    val ink = if (state.due) 0xff342d10.toInt() else 0xff043937.toInt()
    val compact = min(1f,h/440f)
    val fontScale = ctx.resources.configuration.fontScale.coerceIn(1f,1.13f)
    fun label(s:String, x:Float, center:Float, size:Float, color:Int, limit:Float, bold:Boolean=true):Float {
      p.typeface = if (bold) Typeface.DEFAULT_BOLD else Typeface.DEFAULT
      p.textSize = size * compact * fontScale
      p.textSize *= min(1f,limit/p.measureText(s).coerceAtLeast(1f))
      p.color = color
      canvas.drawText(s,x,center-(p.ascent()+p.descent())/2,p)
      return x+p.measureText(s)
    }
    if (!state.ready) {
      label("云上绿洲",50f,h*.36f,54f,Color.WHITE,390f)
      label("轻点打开应用完成设置",50f,h*.62f,33f,mint,425f)
      return card
    }
    val status = when {
      state.met -> "今日已达标"
      state.due -> "该喝水啦"
      state.recorded -> "已记录 " + state.lastMl + " ml"
      state.reminderLabel.isNotEmpty() -> state.reminderLabel
      else -> "今日饮水"
    }
    if (state.recorded || state.met) label("✓",48f,h*.17f,34f,mint,34f)
    else { p.color = accent; canvas.drawCircle(60f,h*.17f,8f,p) }
    label(status,86f,h*.17f,34f,if (state.due) accent else Color.WHITE,375f)
    val x = label(state.total.toString(),48f,h*.38f,74f,Color.WHITE,233f)
    val suffix = if(state.unknown>0) " + " + state.unknown + " 杯" else ""
    label("/ " + state.goal + " ml" + suffix,x+14f,h*.412f,33f,Color.WHITE,465f-x,false)
    val y = h*.545f
    p.color = 0x60ffffff
    canvas.drawRoundRect(50f,y,398f,y+11f,6f,6f,p)
    p.color = mint
    val ratio = if (state.met) 1f else (state.total.toFloat()/state.goal).coerceIn(0f,1f)
    if (ratio>0) canvas.drawRoundRect(50f,y,50f+348f*ratio,y+11f,6f,6f,p)
    p.color = accent
    canvas.drawRoundRect(48f,h*.65f,336f,h*.887f,70f,70f,p)
    canvas.save()
    canvas.translate(106f,h*.768f)
    p.color = ink
    canvas.drawPath(Path().apply {
      moveTo(0f,-22f); cubicTo(-4f,-12f,-16f,-4f,-16f,6f)
      cubicTo(-16f,27f,16f,27f,16f,6f); cubicTo(16f,-4f,4f,-12f,0f,-22f)
    },p)
    canvas.restore()
    label("+ " + state.cup + " ml",139f,h*.765f,37f,ink,178f)
    if (state.undoKey.isNotEmpty()) {
      p.setShadowLayer(8f,0f,2f,Color.BLACK)
      label("撤销",376f,h*.765f,32f,Color.WHITE,96f)
    }
    return card
  }
}
