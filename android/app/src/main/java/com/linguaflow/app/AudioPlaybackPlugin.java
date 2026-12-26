package com.linguaflow.app;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.util.Log;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/**
 * Cầu nối Capacitor cho thông báo điều khiển phát nền (AudioPlaybackService).
 */
@CapacitorPlugin(
    name = "AudioPlayback",
    permissions = {
        @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS })
    }
)
public class AudioPlaybackPlugin extends Plugin {

    private static final String TAG = "AudioPlaybackPlugin";
    private static volatile AudioPlaybackPlugin activeInstance;

    @Override
    public void load() {
        super.load();
        activeInstance = this;
    }

    @Override
    protected void handleOnDestroy() {
        if (activeInstance == this) {
            activeInstance = null;
        }
        super.handleOnDestroy();
    }

    @PluginMethod
    public void ensureNotificationPermission(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            JSObject result = new JSObject();
            result.put("granted", true);
            call.resolve(result);
            return;
        }
        PermissionState state = getPermissionState("notifications");
        if (state == PermissionState.GRANTED) {
            JSObject result = new JSObject();
            result.put("granted", true);
            call.resolve(result);
            return;
        }
        if (state == PermissionState.PROMPT || state == PermissionState.PROMPT_WITH_RATIONALE) {
            requestPermissionForAlias("notifications", call, "notificationsPermsCallback");
            return;
        }
        JSObject result = new JSObject();
        result.put("granted", false);
        call.resolve(result);
    }

    @PermissionCallback
    private void notificationsPermsCallback(PluginCall call) {
        JSObject result = new JSObject();
        result.put(
            "granted",
            Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ||
                getPermissionState("notifications") == PermissionState.GRANTED
        );
        call.resolve(result);
    }

    @PluginMethod
    public void updateState(PluginCall call) {
        Context context = getContext();
        String title = call.getString("title", "LinguaFlow");
        String subtitle = call.getString("subtitle", "");
        String rewindLabel = call.getString("rewindLabel", "-15s");
        String forwardLabel = call.getString("forwardLabel", "+15s");
        boolean playing = Boolean.TRUE.equals(call.getBoolean("playing", false));
        boolean serviceRunning = AudioPlaybackService.isRunning();

        if (!playing && !serviceRunning) {
            call.resolve();
            return;
        }

        Intent intent = new Intent(context, AudioPlaybackService.class);
        intent.setAction(AudioPlaybackService.ACTION_UPDATE);
        intent.putExtra(AudioPlaybackService.EXTRA_TITLE, title != null ? title : "LinguaFlow");
        intent.putExtra(AudioPlaybackService.EXTRA_SUBTITLE, subtitle != null ? subtitle : "");
        intent.putExtra(
            AudioPlaybackService.EXTRA_REWIND_LABEL,
            rewindLabel != null && !rewindLabel.isEmpty() ? rewindLabel : "-15s"
        );
        intent.putExtra(
            AudioPlaybackService.EXTRA_FORWARD_LABEL,
            forwardLabel != null && !forwardLabel.isEmpty() ? forwardLabel : "+15s"
        );
        intent.putExtra(AudioPlaybackService.EXTRA_PLAYING, playing);

        try {
            if (!serviceRunning) {
                intent.putExtra(AudioPlaybackService.EXTRA_PROMOTE_FOREGROUND, true);
                AudioPlaybackService.markStartPending(true);
                ContextCompat.startForegroundService(context, intent);
            } else {
                try {
                    context.startService(intent);
                } catch (IllegalStateException backgroundError) {
                    Log.w(TAG, "startService bị chặn ở nền, chuyển sang startForegroundService", backgroundError);
                    intent.putExtra(AudioPlaybackService.EXTRA_PROMOTE_FOREGROUND, true);
                    AudioPlaybackService.markStartPending(true);
                    ContextCompat.startForegroundService(context, intent);
                }
            }
        } catch (Exception error) {
            AudioPlaybackService.markStartPending(false);
            Log.w(TAG, "Không cập nhật được trạng thái phát nền Android", error);
        }
        call.resolve();
    }

    @PluginMethod
    public void stop(PluginCall call) {
        Context context = getContext();
        try {
            if (AudioPlaybackService.isStartPending()) {
                // Nếu service vừa được khởi động qua startForegroundService nhưng chưa kịp startForeground,
                // gửi ACTION_STOP để service tự promote ngắn rồi dừng an toàn, tránh crash Android 12–15.
                Intent stopIntent = new Intent(context, AudioPlaybackService.class);
                stopIntent.setAction(AudioPlaybackService.ACTION_STOP);
                context.startService(stopIntent);
            } else if (AudioPlaybackService.isRunning()) {
                context.stopService(new Intent(context, AudioPlaybackService.class));
            }
        } catch (Exception error) {
            Log.w(TAG, "Không dừng được service phát nền Android", error);
        }
        call.resolve();
    }

    public static void dispatchMediaAction(String action) {
        AudioPlaybackPlugin plugin = activeInstance;
        if (plugin == null || action == null || action.isEmpty()) {
            return;
        }
        JSObject payload = new JSObject();
        payload.put("action", action);
        plugin.notifyListeners("mediaAction", payload);
    }
}
