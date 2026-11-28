package expo.modules.libriomedia

import android.app.Activity
import android.content.ClipData
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import java.util.UUID

class OpenPdfActivity : Activity() {
  companion object {
    // Also available when a warm intent arrives before the Expo module initializes.
    @Volatile internal var latestView: Intent? = null
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    val document = intent.data
    val launch = packageManager.getLaunchIntentForPackage(packageName)
    if (launch != null && intent.action == Intent.ACTION_VIEW && intent.resolveType(this) == "application/pdf"
        && document?.scheme == "content" && document.userInfo == null
        && packageManager.resolveContentProvider(document.authority ?: "", 0)?.packageName != packageName) {
      val token = UUID.randomUUID().toString()
      val route = Uri.parse("librio:///reader/external?uri=" + token)
      // Keep the provider's temporary grant alive on the actual reader activity.
      launch.action = Intent.ACTION_VIEW
      launch.data = route
      launch.clipData = ClipData.newRawUri("PDF", document)
      launch.flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or
        Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_GRANT_READ_URI_PERMISSION
      launch.putExtra("librio.external.token", token)
      latestView = launch
      try {
        startActivity(launch)
      } catch (denied: SecurityException) {
        // Let the reader display its normal access error when the sender omitted the grant.
        launch.clipData = null
        launch.flags = launch.flags and Intent.FLAG_GRANT_READ_URI_PERMISSION.inv()
        startActivity(launch)
      }
    }
    finish()
  }
}
