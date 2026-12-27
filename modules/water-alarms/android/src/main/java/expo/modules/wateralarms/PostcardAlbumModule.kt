package expo.modules.wateralarms

import android.content.ContentValues
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

/** Write only our own rendered PNG. No broad gallery or location permission. */
class PostcardAlbumModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("PostcardAlbum")
    AsyncFunction("save") { name: String ->
      require(Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q)
      require(Regex("oasis-[0-9-]+-(front|back)-[0-9]+[.]png").matches(name))
      val context = requireNotNull(appContext.reactContext).applicationContext
      val source = File(context.cacheDir, name)
      require(source.isFile && source.length() > 0)
      val resolver = context.contentResolver
      val fields = ContentValues().apply {
        put(MediaStore.Images.Media.DISPLAY_NAME, name)
        put(MediaStore.Images.Media.MIME_TYPE, "image/png")
        put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/云上绿洲")
        put(MediaStore.Images.Media.IS_PENDING, 1)
      }
      val uri = checkNotNull(resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, fields))
      try {
        checkNotNull(resolver.openOutputStream(uri)).use { output ->
          source.inputStream().use { input -> input.copyTo(output) }
        }
        fields.clear()
        fields.put(MediaStore.Images.Media.IS_PENDING, 0)
        check(resolver.update(uri, fields, null, null) == 1)
      } catch (error: Exception) {
        resolver.delete(uri, null, null)
        throw error
      }
    }
  }
}
