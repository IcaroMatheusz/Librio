package expo.modules.libriomedia

import android.app.ActivityManager
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.pdf.PdfRenderer
import android.os.Handler
import android.os.Looper
import android.os.ParcelFileDescriptor
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import kotlinx.coroutines.asCoroutineDispatcher
import kotlinx.coroutines.withContext
import java.io.File
import java.io.IOException
import java.util.concurrent.Executors
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sqrt

internal class PdfPageStore {
  // PdfRenderer permits one open page per document. Opening, drawing and closing
  // are serialized, including across a change of chapter.
  private val executor = Executors.newSingleThreadExecutor()
  private val dispatcher = executor.asCoroutineDispatcher()
  private val documents = mutableMapOf<String, PdfRenderer>()
  private var destroyed = false

  suspend fun open(id: String, file: File): Int = withContext(dispatcher) {
    check(!destroyed && id !in documents)
    val descriptor = ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY)
    val renderer = try {
      PdfRenderer(descriptor)
    } catch (error: Exception) {
      descriptor.close()
      throw error
    }
    val count = renderer.pageCount
    if (count > 0) documents[id] = renderer else renderer.close()
    count
  }

  /** Writes one page as a JPEG, large enough to enlarge a speech balloon. */
  suspend fun export(id: String, number: Int, target: File) = withContext(dispatcher) {
    checkNotNull(documents[id]).openPage(number - 1).use { page ->
      val scale = minOf(
        sqrt(6_000_000.0 / (page.width.toDouble() * page.height)),
        4096.0 / maxOf(page.width, page.height)
      )
      val image = try {
        rasterize(page, scale)
      } catch (error: OutOfMemoryError) {
        throw IOException("Memória insuficiente para preparar a página.", error)
      }
      try {
        target.outputStream().use { check(image.compress(Bitmap.CompressFormat.JPEG, 92, it)) }
      } finally {
        image.recycle()
      }
    }
  }

  private fun rasterize(page: PdfRenderer.Page, scale: Double): Bitmap {
    val image = Bitmap.createBitmap(
      (page.width * scale).roundToInt().coerceAtLeast(1),
      (page.height * scale).roundToInt().coerceAtLeast(1),
      Bitmap.Config.ARGB_8888
    )
    try {
      image.eraseColor(Color.WHITE)
      val transform = Matrix().apply { setScale(scale.toFloat(), scale.toFloat()) }
      page.render(image, null, transform, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
      return image
    } catch (error: Throwable) {
      // This bitmap has never been submitted to a Canvas.
      image.recycle()
      throw error
    }
  }

  fun close(id: String) {
    executor.execute { documents.remove(id)?.close() }
  }

  fun destroy() {
    executor.execute {
      destroyed = true
      documents.values.forEach { it.close() }
      documents.clear()
    }
    executor.shutdown()
  }

  fun render(
    request: PdfPageRequest,
    width: Int,
    height: Int,
    pixelBudget: Int,
    isCurrent: () -> Boolean,
    deliver: (Bitmap?) -> Unit
  ) {
    if (executor.isShutdown) return
    executor.execute {
      if (!isCurrent()) return@execute
      val bitmap = try {
        checkNotNull(documents[request.document]).openPage(request.page - 1).use { page ->
          val fit = min(width.toDouble() / page.width, height.toDouble() / page.height)
          val scale = minOf(
            fit * request.resolution.coerceIn(1.0, 4.0),
            sqrt(pixelBudget.toDouble() / (page.width.toDouble() * page.height)),
            4096.0 / maxOf(page.width, page.height)
          )
          rasterize(page, scale).apply { prepareToDraw() }
        }
      } catch (_: Exception) {
        null
      } catch (_: OutOfMemoryError) {
        null
      }
      if (isCurrent()) deliver(bitmap) else bitmap?.recycle()
    }
  }
}

internal data class PdfPageRequest(
  @Field val document: String = "",
  @Field val page: Int = 1,
  @Field val resolution: Double = 1.0
) : Record

class PdfPageView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  private val onPageReady by EventDispatcher()
  private val onPageError by EventDispatcher()
  private val main = Handler(Looper.getMainLooper())
  private val paint = Paint(Paint.FILTER_BITMAP_FLAG)
  private val destination = RectF()
  private val memory = context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
  private var request = PdfPageRequest()
  private var store: PdfPageStore? = null
  private var image: Bitmap? = null
  @Volatile private var generation = 0

  init { setWillNotDraw(false) }

  internal fun setRequest(store: PdfPageStore, next: PdfPageRequest) {
    if (request == next) return
    if (request.document != next.document || request.page != next.page) image = null
    this.store = store
    request = next
    prepare()
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    prepare()
  }

  override fun onDetachedFromWindow() {
    generation += 1
    super.onDetachedFromWindow()
  }

  override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
    super.onSizeChanged(w, h, oldw, oldh)
    prepare()
  }

  private fun prepare() {
    val version = ++generation
    val source = request
    if (!isAttachedToWindow || width <= 0 || height <= 0 || source.document.isEmpty()) return
    val baseBudget = if (memory.isLowRamDevice || memory.memoryClass <= 128) 1_750_000 else 3_500_000
    val budget = if (source.resolution > 1) (baseBudget * 2).coerceAtMost(6_000_000) else baseBudget
    store?.render(source, width, height, budget, { version == generation }) { rendered ->
      main.post {
        if (version != generation) {
          rendered?.recycle()
        } else if (rendered != null) {
          // RenderThread may still hold the previous frame. Let Android release it.
          image = rendered
          invalidate()
          onPageReady(mapOf("aspectRatio" to rendered.width.toDouble() / rendered.height))
        } else if (image == null) {
          onPageError(emptyMap<String, Any>())
        }
      }
    }
  }

  override fun onDraw(canvas: Canvas) {
    super.onDraw(canvas)
    val bitmap = image ?: return
    val scale = min(width.toFloat() / bitmap.width, height.toFloat() / bitmap.height)
    val halfWidth = bitmap.width * scale / 2
    val halfHeight = bitmap.height * scale / 2
    destination.set(width / 2f - halfWidth, height / 2f - halfHeight, width / 2f + halfWidth, height / 2f + halfHeight)
    canvas.drawBitmap(bitmap, null, destination, paint)
  }
}
