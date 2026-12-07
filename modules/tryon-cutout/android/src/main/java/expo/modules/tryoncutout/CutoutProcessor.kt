package expo.modules.tryoncutout

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.net.Uri
import androidx.exifinterface.media.ExifInterface
import com.google.android.gms.common.api.OptionalModuleApi
import com.google.android.gms.common.moduleinstall.InstallStatusListener
import com.google.android.gms.common.moduleinstall.ModuleInstall
import com.google.android.gms.common.moduleinstall.ModuleInstallClient
import com.google.android.gms.common.moduleinstall.ModuleInstallRequest
import com.google.android.gms.common.moduleinstall.ModuleInstallStatusUpdate
import com.google.android.gms.tasks.Task
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.segmentation.subject.SubjectSegmentation
import com.google.mlkit.vision.segmentation.subject.SubjectSegmenterOptions
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeout
import java.io.File
import java.io.FileOutputStream
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException
import kotlin.math.roundToInt
import kotlin.math.sqrt

/** Error with a stable code, turned into a JavaScript error by the module. */
internal class CutoutError(val code: String, message: String, cause: Throwable? = null) :
  Exception(message, cause)

/** Bounding box (0..1) of the visible pixels of the cutout. */
internal data class AlphaBox(val x: Double, val y: Double, val width: Double, val height: Double)

internal data class Cutout(
  val file: File,
  val width: Int,
  val height: Int,
  val alphaBox: AlphaBox,
)

/**
 * US19 : free on-device background removal with ML Kit Subject Segmentation.
 * Photo → oriented and scaled to [maxPixels] → foreground confidence mask → PNG with alpha.
 */
internal object CutoutProcessor {
  /** Pixels with an alpha below this value do not count in the alpha box (same rule as before). */
  private const val OPAQUE_THRESHOLD = 16
  /** Confidence ramp: below LOW is background, above HIGH is fully kept, soft edge between. */
  private const val CONFIDENCE_LOW = 0.2f
  private const val CONFIDENCE_HIGH = 0.8f
  private const val MAX_SOURCE_PIXELS = 50_000_000L
  /** First use: Google Play services downloads the model (a few MB). */
  private const val MODEL_DOWNLOAD_TIMEOUT_MS = 90_000L
  private const val OUTPUT_DIR = "tryon-cutout"

  suspend fun run(context: Context, sourceUri: String, maxPixels: Int): Cutout {
    if (maxPixels < 10_000) throw CutoutError("ERR_CUTOUT_OPTIONS", "Invalid pixel budget.")
    val photo = withContext(Dispatchers.IO) { loadPhoto(context, Uri.parse(sourceUri), maxPixels) }
    try {
      val mask = segment(context, photo)
      val (cutout, box) = withContext(Dispatchers.Default) { applyMask(photo, mask) }
      try {
        if (box == null) throw CutoutError("ERR_CUTOUT_NO_SUBJECT", "No subject found.")
        val file = withContext(Dispatchers.IO) { writePng(context, cutout) }
        return Cutout(file, cutout.width, cutout.height, box)
      } finally {
        cutout.recycle()
      }
    } finally {
      photo.recycle()
    }
  }

  // --- Source photo ---------------------------------------------------------------------------

  private fun loadPhoto(context: Context, uri: Uri, maxPixels: Int): Bitmap {
    val resolver = context.contentResolver
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    openSource(context, uri).use { BitmapFactory.decodeStream(it, null, bounds) }
    val sourceWidth = bounds.outWidth
    val sourceHeight = bounds.outHeight
    if (sourceWidth <= 0 || sourceHeight <= 0) {
      throw CutoutError("ERR_CUTOUT_SOURCE", "The photo could not be decoded.")
    }
    if (sourceWidth.toLong() * sourceHeight > MAX_SOURCE_PIXELS) {
      throw CutoutError("ERR_CUTOUT_SOURCE", "The photo is too large.")
    }

    // Power-of-two subsampling while decoding keeps memory low; the exact size comes after.
    var sampleSize = 1
    while ((sourceWidth / (sampleSize * 2)).toLong() * (sourceHeight / (sampleSize * 2)) >= maxPixels) {
      sampleSize *= 2
    }
    val options = BitmapFactory.Options().apply {
      inSampleSize = sampleSize
      inPreferredConfig = Bitmap.Config.ARGB_8888
      inScaled = false
    }
    val decoded = openSource(context, uri).use { BitmapFactory.decodeStream(it, null, options) }
      ?: throw CutoutError("ERR_CUTOUT_SOURCE", "The photo could not be decoded.")

    val orientation = try {
      resolver.openInputStream(uri)?.use {
        ExifInterface(it).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)
      } ?: ExifInterface.ORIENTATION_NORMAL
    } catch (ignored: Exception) {
      ExifInterface.ORIENTATION_NORMAL
    }

    val pixels = decoded.width.toLong() * decoded.height
    val scale = if (pixels > maxPixels) sqrt(maxPixels.toDouble() / pixels).toFloat() else 1f
    val matrix = orientationMatrix(orientation).apply { postScale(scale, scale) }
    if (matrix.isIdentity) return decoded
    val oriented = Bitmap.createBitmap(decoded, 0, 0, decoded.width, decoded.height, matrix, true)
    if (oriented !== decoded) decoded.recycle()
    return oriented
  }

  private fun openSource(context: Context, uri: Uri) =
    context.contentResolver.openInputStream(uri)
      ?: throw CutoutError("ERR_CUTOUT_SOURCE", "The photo could not be opened.")

  private fun orientationMatrix(orientation: Int) = Matrix().apply {
    when (orientation) {
      ExifInterface.ORIENTATION_FLIP_HORIZONTAL -> postScale(-1f, 1f)
      ExifInterface.ORIENTATION_ROTATE_180 -> postRotate(180f)
      ExifInterface.ORIENTATION_FLIP_VERTICAL -> postScale(1f, -1f)
      ExifInterface.ORIENTATION_TRANSPOSE -> { postRotate(90f); postScale(-1f, 1f) }
      ExifInterface.ORIENTATION_ROTATE_90 -> postRotate(90f)
      ExifInterface.ORIENTATION_TRANSVERSE -> { postRotate(270f); postScale(-1f, 1f) }
      ExifInterface.ORIENTATION_ROTATE_270 -> postRotate(270f)
    }
  }

  // --- Segmentation ---------------------------------------------------------------------------

  /** Foreground confidence (0..1) of each pixel, copied before the segmenter is closed. */
  private suspend fun segment(context: Context, photo: Bitmap): FloatArray {
    val options = SubjectSegmenterOptions.Builder().enableForegroundConfidenceMask().build()
    val segmenter = SubjectSegmentation.getClient(options)
    try {
      ensureModel(context, segmenter)
      val result = try {
        segmenter.process(InputImage.fromBitmap(photo, 0)).await()
      } catch (error: CutoutError) {
        throw error
      } catch (error: CancellationException) {
        throw error
      } catch (error: Exception) {
        throw CutoutError("ERR_CUTOUT_FAILED", "Segmentation failed.", error)
      }
      val mask = result.foregroundConfidenceMask
        ?: throw CutoutError("ERR_CUTOUT_FAILED", "Segmentation returned no mask.")
      if (mask.capacity() < photo.width * photo.height) {
        throw CutoutError("ERR_CUTOUT_FAILED", "The mask does not match the photo.")
      }
      mask.rewind()
      return FloatArray(photo.width * photo.height).also { mask.get(it) }
    } finally {
      segmenter.close()
    }
  }

  /** Makes sure Google Play services has the model, downloading it on first use. */
  private suspend fun ensureModel(context: Context, api: OptionalModuleApi) {
    val installer = ModuleInstall.getClient(context)
    try {
      if (installer.areModulesAvailable(api).await().areModulesAvailable()) return
      withTimeout(MODEL_DOWNLOAD_TIMEOUT_MS) { install(installer, api) }
    } catch (error: CutoutError) {
      throw error
    } catch (error: TimeoutCancellationException) {
      throw CutoutError("ERR_CUTOUT_MODEL", "The model download takes too long.", error)
    } catch (error: CancellationException) {
      throw error
    } catch (error: Exception) {
      throw CutoutError("ERR_CUTOUT_MODEL", "The model is not available.", error)
    }
  }

  private suspend fun install(installer: ModuleInstallClient, api: OptionalModuleApi) =
    suspendCancellableCoroutine<Unit> { continuation ->
      val listener = object : InstallStatusListener {
        override fun onInstallStatusUpdated(update: ModuleInstallStatusUpdate) {
          when (update.installState) {
            ModuleInstallStatusUpdate.InstallState.STATE_COMPLETED -> finish(null)
            ModuleInstallStatusUpdate.InstallState.STATE_CANCELED,
            ModuleInstallStatusUpdate.InstallState.STATE_FAILED ->
              finish(CutoutError("ERR_CUTOUT_MODEL", "The model download failed."))
          }
        }

        fun finish(error: Exception?) {
          installer.unregisterListener(this)
          if (!continuation.isActive) return
          if (error == null) continuation.resume(Unit) else continuation.resumeWithException(error)
        }
      }
      val request = ModuleInstallRequest.newBuilder().addApi(api).setListener(listener).build()
      installer.installModules(request)
        .addOnSuccessListener { response -> if (response.areModulesAlreadyInstalled()) listener.finish(null) }
        .addOnFailureListener { error -> listener.finish(error) }
      continuation.invokeOnCancellation { installer.unregisterListener(listener) }
    }

  // --- Cutout ---------------------------------------------------------------------------------

  /** Keeps the subject, makes the background transparent and frames the visible pixels. */
  private fun applyMask(photo: Bitmap, mask: FloatArray): Pair<Bitmap, AlphaBox?> {
    val width = photo.width
    val height = photo.height
    val pixels = IntArray(width * height)
    photo.getPixels(pixels, 0, width, 0, 0, width, height)

    var minX = width
    var minY = height
    var maxX = -1
    var maxY = -1
    for (y in 0 until height) {
      for (x in 0 until width) {
        val index = y * width + x
        val keep = ((mask[index] - CONFIDENCE_LOW) / (CONFIDENCE_HIGH - CONFIDENCE_LOW)).coerceIn(0f, 1f)
        val pixel = pixels[index]
        val alpha = ((pixel ushr 24) * keep).roundToInt()
        // Fully transparent pixels are written as 0: smaller PNG, no colour fringe.
        pixels[index] = if (alpha == 0) 0 else (alpha shl 24) or (pixel and 0x00FFFFFF)
        if (alpha < OPAQUE_THRESHOLD) continue
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }

    val cutout = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
    cutout.setHasAlpha(true)
    cutout.setPixels(pixels, 0, width, 0, 0, width, height)
    val box = if (maxX < 0) null else AlphaBox(
      x = minX.toDouble() / width,
      y = minY.toDouble() / height,
      width = (maxX - minX + 1).toDouble() / width,
      height = (maxY - minY + 1).toDouble() / height,
    )
    return cutout to box
  }

  private fun writePng(context: Context, cutout: Bitmap): File {
    val directory = File(context.cacheDir, OUTPUT_DIR).apply { mkdirs() }
    val file = File(directory, "cutout-${System.currentTimeMillis()}.png")
    val written = FileOutputStream(file).use { cutout.compress(Bitmap.CompressFormat.PNG, 100, it) }
    if (!written) {
      file.delete()
      throw CutoutError("ERR_CUTOUT_FAILED", "The cutout could not be saved.")
    }
    return file
  }
}

/** Awaits a Play services task without the kotlinx-coroutines-play-services dependency. */
private suspend fun <T> Task<T>.await(): T = suspendCancellableCoroutine { continuation ->
  addOnSuccessListener { result -> if (continuation.isActive) continuation.resume(result) }
  addOnFailureListener { error -> if (continuation.isActive) continuation.resumeWithException(error) }
  addOnCanceledListener { continuation.cancel() }
}
