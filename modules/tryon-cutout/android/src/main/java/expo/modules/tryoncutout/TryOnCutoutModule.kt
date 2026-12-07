package expo.modules.tryoncutout

import android.net.Uri
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** US19 : free background removal, computed on the phone (no API key, no server). */
class TryOnCutoutModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("TryOnCutout")

    AsyncFunction("removeBackgroundAsync") Coroutine { sourceUri: String, maxPixels: Int ->
      val context = appContext.reactContext
        ?: throw CodedException("ERR_CUTOUT_FAILED", "The React context is not available.", null)
      val cutout = try {
        CutoutProcessor.run(context, sourceUri, maxPixels)
      } catch (error: CutoutError) {
        throw CodedException(error.code, error.message, error.cause)
      }
      return@Coroutine mapOf(
        "uri" to Uri.fromFile(cutout.file).toString(),
        "width" to cutout.width,
        "height" to cutout.height,
        "fileSize" to cutout.file.length().toDouble(),
        "alphaBox" to mapOf(
          "x" to cutout.alphaBox.x,
          "y" to cutout.alphaBox.y,
          "width" to cutout.alphaBox.width,
          "height" to cutout.alphaBox.height,
        ),
      )
    }
  }
}
