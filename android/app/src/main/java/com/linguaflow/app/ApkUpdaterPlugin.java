package com.linguaflow.app;

import android.app.DownloadManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.content.pm.SigningInfo;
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
import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

/**
 * Tải APK cập nhật ngay trong app (có tiến trình), mở trình cài đặt hệ thống,
 * và dọn file cài cũ sau khi bản mới đã được cài (file nằm trong bộ nhớ riêng của app).
 */
@CapacitorPlugin(name = "ApkUpdater")
public class ApkUpdaterPlugin extends Plugin {

    private static final String APK_FILE_NAME = "linguaflow-update.apk";
    private static final String ALLOWED_REPO_PATH_PREFIX = "/thanhson251189/lingua-flow/releases/download/";
    /** Giữ file APK vừa tải trong 15 phút phòng trường hợp Android khởi động lại app lúc cấp quyền cài đặt. */
    private static final long STALE_APK_AGE_MS = 15 * 60 * 1000L;

    private long downloadId = -1L;
    private File downloadedFile;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private Runnable progressTask;

    private File apkFile() {
        File dir = getContext().getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
        if (dir == null) {
            File base = getContext().getExternalFilesDir(null);
            if (base == null) {
                return null;
            }
            dir = new File(base, "downloads");
        }
        if (!dir.exists()) {
            //noinspection ResultOfMethodCallIgnored
            dir.mkdirs();
        }
        return new File(dir, APK_FILE_NAME);
    }

    @Override
    public void load() {
        // Chỉ dọn APK cũ đã quá hạn để tránh xóa mất file vừa tải khi Android restart app sau lúc cấp quyền.
        clearStaleApks();
    }

    private void clearStaleApks() {
        File defaultFile = apkFile();
        if (defaultFile == null) {
            return;
        }
        File dir = defaultFile.getParentFile();
        if (dir == null || !dir.exists()) {
            return;
        }
        long now = System.currentTimeMillis();
        File[] files = dir.listFiles();
        if (files == null) {
            return;
        }
        for (File item : files) {
            if (item.getName().endsWith(".apk") && now - item.lastModified() > STALE_APK_AGE_MS) {
                //noinspection ResultOfMethodCallIgnored
                item.delete();
            }
        }
    }

    private void clearApk() {
        if (downloadedFile != null && downloadedFile.exists()) {
            //noinspection ResultOfMethodCallIgnored
            downloadedFile.delete();
        }
        downloadedFile = null;
        File file = apkFile();
        if (file != null && file.exists()) {
            //noinspection ResultOfMethodCallIgnored
            file.delete();
        }
    }

    private boolean isTrustedUpdateUrl(String rawUrl) {
        try {
            Uri uri = Uri.parse(rawUrl);
            if (!"https".equalsIgnoreCase(uri.getScheme())) {
                return false;
            }
            String host = uri.getHost();
            String path = uri.getPath();
            String encodedPath = uri.getEncodedPath();
            if (host == null || path == null || encodedPath == null) {
                return false;
            }
            String lowerEncoded = encodedPath.toLowerCase(Locale.ROOT);
            if (
                lowerEncoded.contains("..") ||
                lowerEncoded.contains("\\") ||
                lowerEncoded.contains("%2e") ||
                lowerEncoded.contains("%2f")
            ) {
                return false;
            }
            String lowerHost = host.toLowerCase(Locale.ROOT);
            return "github.com".equals(lowerHost)
                && path.startsWith(ALLOWED_REPO_PATH_PREFIX)
                && path.toLowerCase(Locale.ROOT).endsWith(".apk");
        } catch (Exception ignored) {
            return false;
        }
    }

    /** Xác minh file APK tải về đúng packageName, khớp tuyệt đối chữ ký và không hạ cấp phiên bản. */
    @SuppressWarnings("deprecation")
    private boolean verifyDownloadedApk(File file) {
        try {
            PackageManager pm = getContext().getPackageManager();
            String currentPkg = getContext().getPackageName();
            int flags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                ? PackageManager.GET_SIGNING_CERTIFICATES
                : PackageManager.GET_SIGNATURES;
            PackageInfo archiveInfo = pm.getPackageArchiveInfo(file.getAbsolutePath(), flags);
            if (archiveInfo == null || !currentPkg.equals(archiveInfo.packageName)) {
                return false;
            }
            PackageInfo installedInfo = pm.getPackageInfo(currentPkg, flags);
            if (versionCodeOf(archiveInfo) <= versionCodeOf(installedInfo)) {
                return false;
            }
            Set<String> installedSigs = extractSignatureSet(installedInfo);
            Set<String> archiveSigs = extractSignatureSet(archiveInfo);
            if (installedSigs.isEmpty() || archiveSigs.isEmpty()) {
                return false;
            }
            return installedSigs.equals(archiveSigs);
        } catch (Exception ignored) {
            return false;
        }
    }

    @SuppressWarnings("deprecation")
    private long versionCodeOf(PackageInfo info) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            return info.getLongVersionCode();
        }
        return info.versionCode;
    }

    @SuppressWarnings("deprecation")
    private Set<String> extractSignatureSet(PackageInfo info) {
        Set<String> result = new HashSet<>();
        if (info == null) {
            return result;
        }
        Signature[] signatures = null;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            SigningInfo signingInfo = info.signingInfo;
            if (signingInfo != null) {
                signatures = signingInfo.getApkContentsSigners();
            }
        } else {
            signatures = info.signatures;
        }
        if (signatures != null) {
            for (Signature sig : signatures) {
                if (sig != null) {
                    result.add(Arrays.toString(sig.toByteArray()));
                }
            }
        }
        return result;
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
        if (!isTrustedUpdateUrl(url)) {
            call.reject("URL tải APK không thuộc nguồn phát hành hợp lệ");
            return;
        }

        try {
            DownloadManager manager = (DownloadManager) getContext().getSystemService(Context.DOWNLOAD_SERVICE);
            if (manager == null) {
                call.reject("Thiết bị không có DownloadManager");
                return;
            }
            if (apkFile() == null) {
                call.reject("Bộ nhớ ngoài của thiết bị hiện không sẵn sàng");
                return;
            }

            stopProgressPolling();
            if (downloadId != -1L) {
                manager.remove(downloadId);
                downloadId = -1L;
            }
            clearApk();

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

    private File resolveLocalFile(Cursor cursor) {
        int uriIndex = cursor.getColumnIndex(DownloadManager.COLUMN_LOCAL_URI);
        if (uriIndex >= 0) {
            String localUri = cursor.getString(uriIndex);
            if (localUri != null && !localUri.isEmpty()) {
                Uri parsed = Uri.parse(localUri);
                if ("file".equals(parsed.getScheme()) && parsed.getPath() != null) {
                    return new File(parsed.getPath());
                }
            }
        }
        return apkFile();
    }

    private void startProgressPolling(DownloadManager manager) {
        stopProgressPolling();
        progressTask = new Runnable() {
            @Override
            public void run() {
                Cursor cursor = null;
                try {
                    DownloadManager.Query query = new DownloadManager.Query().setFilterById(downloadId);
                    cursor = manager.query(query);
                    if (cursor == null || !cursor.moveToFirst()) {
                        // Người dùng đã hủy tải trên thanh thông báo Android hoặc hệ thống xóa tác vụ:
                        // dừng polling ngay và báo lỗi về UI thay vì lặp vô hạn.
                        downloadId = -1L;
                        stopProgressPolling();
                        notifyListeners("failed", new JSObject());
                        return;
                    }

                    int status = cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
                    long downloaded = cursor.getLong(
                        cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR)
                    );
                    long total = cursor.getLong(
                        cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES)
                    );

                    int percent = total > 0 ? (int) ((downloaded * 100) / total) : 0;
                    JSObject progress = new JSObject();
                    progress.put("percent", percent);
                    progress.put("bytes", downloaded);
                    progress.put("total", total);
                    notifyListeners("progress", progress);

                    if (status == DownloadManager.STATUS_SUCCESSFUL) {
                        downloadedFile = resolveLocalFile(cursor);
                        downloadId = -1L;
                        stopProgressPolling();
                        notifyListeners("downloaded", new JSObject());
                        installApk();
                        return;
                    }
                    if (status == DownloadManager.STATUS_FAILED) {
                        downloadId = -1L;
                        stopProgressPolling();
                        notifyListeners("failed", new JSObject());
                        return;
                    }
                } catch (Exception ignored) {
                    // Lần poll lỗi tạm thời: tiếp tục thử lại ở nhịp sau.
                } finally {
                    if (cursor != null) {
                        cursor.close();
                    }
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
        File file = downloadedFile != null && downloadedFile.exists() ? downloadedFile : apkFile();
        if (file == null || !file.exists() || file.length() == 0) {
            notifyListeners("install_failed", new JSObject());
            return;
        }
        if (!verifyDownloadedApk(file)) {
            clearApk();
            notifyListeners("install_failed", new JSObject());
            return;
        }

        // Android 8+: cần quyền "Cài đặt ứng dụng không rõ nguồn gốc" cho app này.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            if (!getContext().getPackageManager().canRequestPackageInstalls()) {
                try {
                    notifyListeners("permission_required", new JSObject());
                    Intent settingsIntent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES);
                    settingsIntent.setData(Uri.parse("package:" + getContext().getPackageName()));
                    settingsIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    getContext().startActivity(settingsIntent);
                } catch (Exception error) {
                    notifyListeners("install_failed", new JSObject());
                }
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

    @Override
    protected void handleOnDestroy() {
        stopProgressPolling();
    }
}
