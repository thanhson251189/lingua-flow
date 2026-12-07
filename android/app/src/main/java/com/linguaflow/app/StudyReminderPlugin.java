package com.linguaflow.app;

import android.Manifest;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/**
 * Lên lịch thông báo nhắc học cục bộ hằng ngày trên Android (không cần push server).
 */
@CapacitorPlugin(
    name = "StudyReminder",
    permissions = {
        @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS })
    }
)
public class StudyReminderPlugin extends Plugin {

    @PluginMethod
    public void checkPermission(PluginCall call) {
        JSObject result = new JSObject();
        result.put("granted", isNotificationGranted());
        call.resolve(result);
    }

    @PluginMethod
    public void requestPermission(PluginCall call) {
        if (isNotificationGranted()) {
            JSObject result = new JSObject();
            result.put("granted", true);
            call.resolve(result);
            return;
        }
        requestPermissionForAlias("notifications", call, "notificationsPermsCallback");
    }

    @PermissionCallback
    private void notificationsPermsCallback(PluginCall call) {
        JSObject result = new JSObject();
        result.put("granted", isNotificationGranted());
        call.resolve(result);
    }

    @PluginMethod
    public void scheduleDaily(PluginCall call) {
        Integer hourObj = call.getInt("hour", 20);
        Integer minuteObj = call.getInt("minute", 0);
        int hour = hourObj != null ? hourObj : 20;
        int minute = minuteObj != null ? minuteObj : 0;
        String title = call.getString("title", "Đến giờ học tiếng Anh rồi!");
        String body = call.getString(
            "body",
            "Dành vài phút đọc sách hoặc ôn từ vựng hôm nay nhé."
        );
        boolean skipToday = Boolean.TRUE.equals(call.getBoolean("skipToday", false));

        long scheduledAt = StudyReminderReceiver.scheduleNext(
            getContext(),
            hour,
            minute,
            title != null ? title : "Đến giờ học tiếng Anh rồi!",
            body != null ? body : "Dành vài phút đọc sách hoặc ôn từ vựng hôm nay nhé.",
            skipToday
        );

        JSObject result = new JSObject();
        result.put("scheduledAt", scheduledAt);
        call.resolve(result);
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        StudyReminderReceiver.cancelAlarm(getContext());
        call.resolve();
    }

    private boolean isNotificationGranted() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            return true;
        }
        return getPermissionState("notifications") == PermissionState.GRANTED;
    }
}
