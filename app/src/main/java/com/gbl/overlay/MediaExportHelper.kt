package com.gbl.overlay

import android.content.ClipData
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.net.Uri
import android.os.Environment
import android.provider.MediaStore
import androidx.core.content.FileProvider
import java.io.File
import java.io.FileOutputStream

/**
 * Shared MediaStore & FileProvider export/share helper for PNG charts/cards and MP4 highlight clips.
 */
object MediaExportHelper {

    fun writePngToShareCache(context: Context, bitmap: Bitmap, fileName: String): Uri {
        val dir = File(context.cacheDir, "shared_charts")
        if (!dir.exists()) dir.mkdirs()

        val existing = dir.listFiles()?.sortedBy { it.lastModified() }.orEmpty()
        if (existing.size > 10) {
            existing.take(existing.size - 10).forEach { f ->
                try { f.delete() } catch (_: Exception) {}
            }
        }

        val outFile = File(dir, fileName)
        FileOutputStream(outFile).use { fos ->
            if (!bitmap.compress(Bitmap.CompressFormat.PNG, 100, fos)) {
                throw IllegalStateException("PNG compression failed.")
            }
            fos.flush()
        }
        return FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", outFile)
    }

    fun savePngToGallery(context: Context, bitmap: Bitmap, fileName: String): Pair<Boolean, String> {
        val resolver = context.contentResolver
        val values = ContentValues().apply {
            put(MediaStore.Images.Media.DISPLAY_NAME, fileName)
            put(MediaStore.Images.Media.MIME_TYPE, "image/png")
            put(MediaStore.Images.Media.RELATIVE_PATH, "${Environment.DIRECTORY_PICTURES}/SilphScope PvP")
            put(MediaStore.Images.Media.IS_PENDING, 1)
        }
        val itemUri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values)
            ?: return false to "❌ Unable to create MediaStore image entry."
        return try {
            val out = resolver.openOutputStream(itemUri)
                ?: throw IllegalStateException("Failed to open gallery output stream.")
            out.use { os ->
                if (!bitmap.compress(Bitmap.CompressFormat.PNG, 100, os)) {
                    throw IllegalStateException("PNG compression failed.")
                }
                os.flush()
            }
            resolver.update(itemUri, ContentValues().apply { put(MediaStore.Images.Media.IS_PENDING, 0) }, null, null)
            true to "💾 Saved $fileName to Pictures/SilphScope PvP!"
        } catch (e: Exception) {
            try { resolver.delete(itemUri, null, null) } catch (_: Exception) {}
            false to "❌ Failed to save PNG: ${e.message ?: "unknown error"}"
        }
    }

    fun saveVideoToMovies(
        context: Context,
        mp4File: File,
        displayName: String
    ): Pair<Boolean, String> {
        val resolver = context.contentResolver
        val values = ContentValues().apply {
            put(MediaStore.Video.Media.DISPLAY_NAME, displayName)
            put(MediaStore.Video.Media.MIME_TYPE, "video/mp4")
            put(MediaStore.Video.Media.RELATIVE_PATH, "${Environment.DIRECTORY_MOVIES}/SilphScope PvP")
            put(MediaStore.Video.Media.IS_PENDING, 1)
        }
        val itemUri = resolver.insert(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, values)
            ?: return false to "❌ Unable to create MediaStore video entry."
        return try {
            val out = resolver.openOutputStream(itemUri)
                ?: throw IllegalStateException("Failed to open video output stream.")
            out.use { os ->
                mp4File.inputStream().use { ins -> ins.copyTo(os) }
                os.flush()
            }
            resolver.update(itemUri, ContentValues().apply { put(MediaStore.Video.Media.IS_PENDING, 0) }, null, null)
            true to "💾 Saved $displayName to Movies/SilphScope PvP!"
        } catch (e: Exception) {
            try { resolver.delete(itemUri, null, null) } catch (_: Exception) {}
            false to "❌ Failed to save video: ${e.message ?: "unknown error"}"
        }
    }

    fun launchShareUriIntent(
        context: Context,
        uri: Uri,
        mimeType: String,
        chooserTitle: String,
        caption: String
    ) {
        val sendIntent = Intent(Intent.ACTION_SEND).apply {
            type = mimeType
            putExtra(Intent.EXTRA_STREAM, uri)
            putExtra(Intent.EXTRA_TEXT, caption)
            clipData = ClipData.newRawUri(chooserTitle, uri)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        val chooser = Intent.createChooser(sendIntent, chooserTitle).apply {
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        context.startActivity(chooser)
    }
}
