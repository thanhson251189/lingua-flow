package com.linguaflow.app;

import android.Manifest;
import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import java.util.Calendar;

/**
 * Nhận báo thức hằng ngày và sự kiện khởi động lại máy để bắn thông báo nhắc học
 * và tự lên lịch lại cho ngày kế tiếp.
 */
public class StudyReminderReceiver extends BroadcastReceiver {

    static final String PREFS_NAME = "linguaflow_reminder";
    static final String KEY_ENABLED = "enabled";
    static final String KEY_HOUR = "hour";
    static final String KEY_MINUTE = "minute";
    static final String KEY_TITLE = "title";
    static final String KEY_BODY = "body";

    static final String CHANNEL_ID = "linguaflow_study_reminder";
    static final int NOTIFICATION_ID = 4102;
    private static final int ALARM_REQUEST_CODE = 4101;
    private static final String ACTION_REMIND = "com.linguaflow.app.ACTION_STUDY_REMINDER";

    @Override
    public void onReceive(Context context, Intent intent) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        if (!prefs.getBoolean(KEY_ENABLED, false)) {
            return;
        }

        int hour = prefs.getInt(KEY_HOUR, 20);
        int minute = prefs.getInt(KEY_MINUTE, 0);
        String title = prefs.getString(KEY_TITLE, "Đến giờ học tiếng Anh rồi!");
        String body = prefs.getString(
            KEY_BODY,
            "Dành vài phút đọc sách hoặc ôn từ vựng hôm nay nhé."
        );

        String action = intent != null ? intent.getAction() : null;
        if (
            Intent.ACTION_BOOT_COMPLETED.equals(action) ||
            Intent.ACTION_MY_PACKAGE_REPLACED.equals(action) ||
            Intent.ACTION_TIME_CHANGED.equals(action) ||
            Intent.ACTION_TIMEZONE_CHANGED.equals(action)
        ) {
            scheduleNext(context, hour, minute, title, body, false);
            return;
        }
        if (!ACTION_REMIND.equals(action)) {
            return;
        }

        showNotification(context, title, body);
        // Nếu Doze trì hoãn báo thức qua nửa đêm (00:05) thì lịch hôm nay chưa trôi qua:
        // để scheduleNext tự so sánh target <= nowMs thay vì ép cộng 1 ngày làm mất cả ngày hôm đó.
        scheduleNext(context, hour, minute, title, body, false);
    }

    private static void showNotification(Context context, String title, String body) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            int perm = ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS
            );
            if (perm != PackageManager.PERMISSION_GRANTED) {
                return;
            }
        }

        ensureChannel(context);

        Intent openIntent = new Intent(context, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent contentIntent = PendingIntent.getActivity(
            context,
            ALARM_REQUEST_CODE,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_linguaflow)
            .setColor(0xFF009FF5)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .setAutoCancel(true)
            .setContentIntent(contentIntent);

        NotificationManagerCompat.from(context).notify(NOTIFICATION_ID, builder.build());
    }

    private static void ensureChannel(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            return;
        }
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (manager == null) {
            return;
        }
        NotificationChannel channel = new NotificationChannel(
            CHANNEL_ID,
            "Nhắc học hằng ngày",
            NotificationManager.IMPORTANCE_DEFAULT
        );
        channel.setDescription("Nhắc bạn ôn từ vựng và đọc sách đúng giờ mỗi ngày.");
        manager.createNotificationChannel(channel);
    }

    private static PendingIntent buildAlarmIntent(Context context) {
        Intent intent = new Intent(context, StudyReminderReceiver.class);
        intent.setAction(ACTION_REMIND);
        return PendingIntent.getBroadcast(
            context,
            ALARM_REQUEST_CODE,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    static long scheduleNext(
        Context context,
        int hour,
        int minute,
        String title,
        String body,
        boolean skipToday
    ) {
        int safeHour = Math.max(0, Math.min(23, hour));
        int safeMinute = Math.max(0, Math.min(59, minute));
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs
            .edit()
            .putBoolean(KEY_ENABLED, true)
            .putInt(KEY_HOUR, safeHour)
            .putInt(KEY_MINUTE, safeMinute)
            .putString(KEY_TITLE, title)
            .putString(KEY_BODY, body)
            .apply();

        Calendar target = Calendar.getInstance();
        target.set(Calendar.HOUR_OF_DAY, safeHour);
        target.set(Calendar.MINUTE, safeMinute);
        target.set(Calendar.SECOND, 0);
        target.set(Calendar.MILLISECOND, 0);

        long nowMs = System.currentTimeMillis();
        if (skipToday || target.getTimeInMillis() <= nowMs) {
            target.add(Calendar.DAY_OF_YEAR, 1);
        }

        long triggerAtMs = target.getTimeInMillis();
        AlarmManager alarmManager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarmManager != null) {
            PendingIntent pending = buildAlarmIntent(context);
            alarmManager.cancel(pending);
            // Dùng setAndAllowWhileIdle để không bị SecurityException trên Android 14+ thiếu SCHEDULE_EXACT_ALARM.
            alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pending);
        }
        return triggerAtMs;
    }

    static void cancelAlarm(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().putBoolean(KEY_ENABLED, false).apply();

        AlarmManager alarmManager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarmManager != null) {
            alarmManager.cancel(buildAlarmIntent(context));
        }
        NotificationManagerCompat.from(context).cancel(NOTIFICATION_ID);
    }
}
