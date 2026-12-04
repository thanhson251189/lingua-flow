package com.linguaflow.app;

import android.app.DownloadManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;

/**
 * Tải APK cập nhật ngay trong app (có tiến trình), mở trình cài đặt hệ thống,
 * và dọn file cài sau khi bản mới đã được cài (file nằm trong bộ nhớ riêng của app).
 */
@CapacitorPlugin(name = "ApkUpdater")
public class ApkUpdaterPlugin extends Plugin {

    private static final String APK_FILE_NAME = "linguaflow-update.apk";
    private long downloadId = -1L;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private Runnable progressTask;

    private File apkFile() {
        File dir = getContext().getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
        if (dir == null) {
            dir = new File(getContext().getExternalFilesDir(null), "downloads");
        }
        if (!dir.exists()) {
            dir.mkdirs();
        }
        return new File(dir, APK_FILE_NAME);
    }

    @Override
    public void load() {
        // Lần mở app sau khi cài xong: xóa file APK đã dùng để cài.
        clearApk();
    }

    private void clearApk() {
        File file = apkFile();
        if (file.exists()) {
            //noinspection ResultOfMethodCallIgnored
            file.delete();
        }
    }

    /** Bắt đầu tải bản mới. Tiến trình bắn qua event "progress". */
    @PluginMethod
    public void download(PluginCall call) {
        String url = call.getString("url");
        String version = call.getString("version", "update");
        if (url == null || url.isEmpty()) {
            call.reject("Thiếu URL tải APK");
            return;
        }

        try {
            clearApk();
            DownloadManager manager = (DownloadManager) getContext().getSystemService(Context.DOWNLOAD_SERVICE);
            if (manager == null) {
                call.reject("Thiết bị không có DownloadManager");
                return;
            }

            DownloadManager.Request request = new DownloadManager.Request(Uri.parse(url));
            request.setTitle("LinguaFlow " + version);
            request.setDescription("Đang tải bản cập nhật " + version);
            request.setMimeType("application/vnd.android.package-archive");
            request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE);
            request.setDestinationInExternalFilesDir(
                getContext(),
                Environment.DIRECTORY_DOWNLOADS,
                APK_FILE_NAME
            );

            downloadId = manager.enqueue(request);
            startProgressPolling(manager);
            JSObject result = new JSObject();
            result.put("downloadId", downloadId);
            call.resolve(result);
        } catch (Exception error) {
            call.reject("Không bắt đầu được tải: " + error.getMessage());
        }
    }

    private void startProgressPolling(DownloadManager manager) {
        stopProgressPolling();
        progressTask = new Runnable() {
            @Override
            public void run() {
                try {
                    DownloadManager.Query query = new DownloadManager.Query().setFilterById(downloadId);
                    Cursor cursor = manager.query(query);
                    if (cursor != null && cursor.moveToFirst()) {
                        int status = cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
                        long downloaded = cursor.getLong(
                            cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR)
                        );
                        long total = cursor.getLong(
                            cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES)
                        );
                        cursor.close();

                        int percent = total > 0 ? (int) ((downloaded * 100) / total) : 0;
                        JSObject progress = new JSObject();
                        progress.put("percent", percent);
                        progress.put("bytes", downloaded);
                        progress.put("total", total);
                        notifyListeners("progress", progress);

                        if (status == DownloadManager.STATUS_SUCCESSFUL) {
                            notifyListeners("downloaded", new JSObject());
                            installApk();
                            return;
                        }
                        if (status == DownloadManager.STATUS_FAILED) {
                            notifyListeners("failed", new JSObject());
                            return;
                        }
                    } else if (cursor != null) {
                        cursor.close();
                    }
                } catch (Exception ignored) {
                    // Lần poll lỗi tạm thời: tiếp tục thử lại ở nhịp sau.
                }
                handler.postDelayed(this, 500);
            }
        };
        handler.post(progressTask);
    }

    private void stopProgressPolling() {
        if (progressTask != null) {
            handler.removeCallbacks(progressTask);
            progressTask = null;
        }
        handler.removeCallbacksAndMessages(null);
    }

    /** Mở trình cài đặt Android cho file APK đã tải. */
    @PluginMethod
    public void install(PluginCall call) {
        installApk();
        call.resolve();
    }

    private void installApk() {
        File file = apkFile();
        if (!file.exists() || file.length() == 0) {
            notifyListeners("install_failed", new JSObject());
            return;
        }

        // Android 8+: cần quyền "Cài đặt ứng dụng không rõ nguồn gốc" cho app này.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            if (!getContext().getPackageManager().canRequestPackageInstalls()) {
                notifyListeners("permission_required", new JSObject());
                Intent settingsIntent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES);
                settingsIntent.setData(Uri.parse("package:" + getContext().getPackageName()));
                settingsIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(settingsIntent);
                return;
            }
        }

        try {
            Uri uri = FileProvider.getUriForFile(
                getContext(),
                getContext().getPackageName() + ".fileprovider",
                file
            );
            Intent intent = new Intent(Intent.ACTION_VIEW);
            intent.setDataAndType(uri, "application/vnd.android.package-archive");
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            notifyListeners("install_started", new JSObject());
        } catch (Exception error) {
            notifyListeners("install_failed", new JSObject());
        }
    }

    /** Xóa file cài (dùng sau khi đã cài xong hoặc khi người dùng hủy). */
    @PluginMethod
    public void clearCache(PluginCall call) {
        clearApk();
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        stopProgressPolling();
    }
}
