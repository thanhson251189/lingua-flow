package com.linguaflow.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ServiceInfo;
import android.media.AudioManager;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.IBinder;
import android.util.Log;
import androidx.core.app.ServiceCompat;
import androidx.core.content.ContextCompat;

/**
 * Foreground Service hiển thị điều khiển phát âm thanh trên màn hình khóa / thanh thông báo Android
 * (thuần Android Framework API, không cần thêm dependency Gradle).
 */
public class AudioPlaybackService extends Service {

    public static final String ACTION_UPDATE = "com.linguaflow.app.audio.UPDATE";
    public static final String ACTION_STOP = "com.linguaflow.app.audio.STOP";
    public static final String ACTION_MEDIA_COMMAND = "com.linguaflow.app.audio.COMMAND";

    public static final String EXTRA_TITLE = "title";
    public static final String EXTRA_SUBTITLE = "subtitle";
    public static final String EXTRA_PLAYING = "playing";
    public static final String EXTRA_PROMOTE_FOREGROUND = "promoteForeground";
    public static final String EXTRA_COMMAND = "command";
    public static final String EXTRA_REWIND_LABEL = "rewindLabel";
    public static final String EXTRA_FORWARD_LABEL = "forwardLabel";

    public static final String CMD_PLAY = "play";
    public static final String CMD_PAUSE = "pause";
    public static final String CMD_SEEK_BACKWARD = "seekBackward";
    public static final String CMD_SEEK_FORWARD = "seekForward";
    public static final String CMD_STOP = "stop";

    private static final String CHANNEL_ID = "linguaflow_audio_playback";
    // Dùng ID riêng để không ghi đè hoặc xóa nhầm thông báo nhắc học (StudyReminderReceiver = 4102).
    private static final int NOTIFICATION_ID = 4103;
    private static final String TAG = "AudioPlaybackService";
    private static final String DEFAULT_REWIND_LABEL = "-15s";
    private static final String DEFAULT_FORWARD_LABEL = "+15s";

    private static volatile boolean running = false;
    private static volatile boolean startPending = false;

    private MediaSession mediaSession;
    private boolean isForeground = false;
    private boolean noisyReceiverRegistered = false;
    private boolean commandReceiverRegistered = false;
    private String currentTitle = "LinguaFlow";
    private String currentSubtitle = "Đang phát audio";
    private boolean currentPlaying = false;
    private String currentRewindLabel = DEFAULT_REWIND_LABEL;
    private String currentForwardLabel = DEFAULT_FORWARD_LABEL;

    private final BroadcastReceiver noisyReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            if (AudioManager.ACTION_AUDIO_BECOMING_NOISY.equals(intent.getAction())) {
                AudioPlaybackPlugin.dispatchMediaAction(CMD_PAUSE);
            }
        }
    };

    private final BroadcastReceiver commandReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            if (!ACTION_MEDIA_COMMAND.equals(intent.getAction())) {
                return;
            }
            String command = intent.getStringExtra(EXTRA_COMMAND);
            if (CMD_STOP.equals(command)) {
                AudioPlaybackPlugin.dispatchMediaAction(CMD_STOP);
                stopServiceAndClear();
                return;
            }
            if (command != null && !command.isEmpty()) {
                AudioPlaybackPlugin.dispatchMediaAction(command);
            }
        }
    };

    public static boolean isRunning() {
        return running;
    }

    public static boolean isStartPending() {
        return startPending;
    }

    public static void markStartPending(boolean pending) {
        startPending = pending;
    }

    // Không xin AudioFocus tại Service vì HTMLAudioElement trong WebView Chromium (AAudio)
    // đã tự quản lý AudioFocus riêng; xin thêm ở đây sẽ tạo 2 client tranh chấp trong cùng app
    // và tự bắn AUDIOFOCUS_LOSS làm tạm dừng chính audio đang phát (đã xác minh trên Android 15).
    @Override
    public void onCreate() {
        super.onCreate();
        running = true;
        ensureChannel();
        registerInternalReceivers();
        mediaSession = new MediaSession(this, "LinguaFlowAudio");
        mediaSession.setCallback(new MediaSession.Callback() {
            @Override
            public void onPlay() {
                AudioPlaybackPlugin.dispatchMediaAction(CMD_PLAY);
            }

            @Override
            public void onPause() {
                AudioPlaybackPlugin.dispatchMediaAction(CMD_PAUSE);
            }

            @Override
            public void onRewind() {
                AudioPlaybackPlugin.dispatchMediaAction(CMD_SEEK_BACKWARD);
            }

            @Override
            public void onFastForward() {
                AudioPlaybackPlugin.dispatchMediaAction(CMD_SEEK_FORWARD);
            }

            @Override
            public void onSkipToPrevious() {
                AudioPlaybackPlugin.dispatchMediaAction(CMD_SEEK_BACKWARD);
            }

            @Override
            public void onSkipToNext() {
                AudioPlaybackPlugin.dispatchMediaAction(CMD_SEEK_FORWARD);
            }

            @Override
            public void onStop() {
                AudioPlaybackPlugin.dispatchMediaAction(CMD_STOP);
                stopServiceAndClear();
            }
        });
        mediaSession.setActive(true);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null) {
            return START_NOT_STICKY;
        }
        String action = intent.getAction();
        if (ACTION_STOP.equals(action)) {
            if (startPending && !isForeground) {
                // Đảm bảo thỏa mãn hợp đồng startForegroundService trên Android 12–15 trước khi dừng.
                showNotification(true);
            }
            startPending = false;
            stopServiceAndClear();
            return START_NOT_STICKY;
        }
        if (ACTION_UPDATE.equals(action)) {
            String title = intent.getStringExtra(EXTRA_TITLE);
            String subtitle = intent.getStringExtra(EXTRA_SUBTITLE);
            String rewindLabel = intent.getStringExtra(EXTRA_REWIND_LABEL);
            String forwardLabel = intent.getStringExtra(EXTRA_FORWARD_LABEL);
            if (title != null && !title.isEmpty()) {
                currentTitle = title;
            }
            if (subtitle != null) {
                currentSubtitle = subtitle;
            }
            if (rewindLabel != null && !rewindLabel.isEmpty()) {
                currentRewindLabel = rewindLabel;
            }
            if (forwardLabel != null && !forwardLabel.isEmpty()) {
                currentForwardLabel = forwardLabel;
            }
            currentPlaying = intent.getBooleanExtra(EXTRA_PLAYING, false);
            boolean promoteForeground = intent.getBooleanExtra(EXTRA_PROMOTE_FOREGROUND, false);
            updateMediaSession();
            showNotification(promoteForeground);
            startPending = false;
        }
        return START_NOT_STICKY;
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        AudioPlaybackPlugin.dispatchMediaAction(CMD_STOP);
        stopServiceAndClear();
        super.onTaskRemoved(rootIntent);
    }

    @Override
    public void onDestroy() {
        running = false;
        startPending = false;
        isForeground = false;
        unregisterInternalReceivers();
        NotificationManager manager = getSystemService(NotificationManager.class);
        if (manager != null) {
            manager.cancel(NOTIFICATION_ID);
        }
        if (mediaSession != null) {
            mediaSession.setActive(false);
            mediaSession.release();
            mediaSession = null;
        }
        super.onDestroy();
    }

    private void registerInternalReceivers() {
        try {
            ContextCompat.registerReceiver(
                this,
                noisyReceiver,
                new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY),
                ContextCompat.RECEIVER_NOT_EXPORTED
            );
            noisyReceiverRegistered = true;
        } catch (Exception error) {
            Log.w(TAG, "Không đăng ký được noisyReceiver phát nền", error);
        }
        try {
            ContextCompat.registerReceiver(
                this,
                commandReceiver,
                new IntentFilter(ACTION_MEDIA_COMMAND),
                ContextCompat.RECEIVER_NOT_EXPORTED
            );
            commandReceiverRegistered = true;
        } catch (Exception error) {
            Log.w(TAG, "Không đăng ký được commandReceiver phát nền", error);
        }
    }

    private void unregisterInternalReceivers() {
        if (noisyReceiverRegistered) {
            noisyReceiverRegistered = false;
            try {
                unregisterReceiver(noisyReceiver);
            } catch (IllegalArgumentException error) {
                Log.w(TAG, "noisyReceiver đã được gỡ trước đó", error);
            }
        }
        if (commandReceiverRegistered) {
            commandReceiverRegistered = false;
            try {
                unregisterReceiver(commandReceiver);
            } catch (IllegalArgumentException error) {
                Log.w(TAG, "commandReceiver đã được gỡ trước đó", error);
            }
        }
    }

    private void ensureChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            return;
        }
        NotificationManager manager = getSystemService(NotificationManager.class);
        if (manager == null) {
            return;
        }
        NotificationChannel channel = new NotificationChannel(
            CHANNEL_ID,
            "Phát âm thanh sách & luyện nghe",
            NotificationManager.IMPORTANCE_LOW
        );
        channel.setDescription("Điều khiển phát sách nói và luyện câu từ thanh thông báo.");
        channel.setSound(null, null);
        channel.enableVibration(false);
        channel.setShowBadge(false);
        manager.createNotificationChannel(channel);
    }

    private void updateMediaSession() {
        if (mediaSession == null) {
            return;
        }
        MediaMetadata metadata = new MediaMetadata.Builder()
            .putString(MediaMetadata.METADATA_KEY_TITLE, currentTitle)
            .putString(MediaMetadata.METADATA_KEY_ARTIST, currentSubtitle)
            .build();
        mediaSession.setMetadata(metadata);

        long actions =
            PlaybackState.ACTION_PLAY |
            PlaybackState.ACTION_PAUSE |
            PlaybackState.ACTION_PLAY_PAUSE |
            PlaybackState.ACTION_REWIND |
            PlaybackState.ACTION_FAST_FORWARD |
            PlaybackState.ACTION_SKIP_TO_PREVIOUS |
            PlaybackState.ACTION_SKIP_TO_NEXT |
            PlaybackState.ACTION_STOP;
        int state = currentPlaying ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED;
        PlaybackState playbackState = new PlaybackState.Builder()
            .setActions(actions)
            .setState(state, PlaybackState.PLAYBACK_POSITION_UNKNOWN, currentPlaying ? 1.0f : 0.0f)
            .build();
        mediaSession.setPlaybackState(playbackState);
    }

    private Notification buildNotification() {
        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        PendingIntent contentIntent = PendingIntent.getActivity(this, 0, openIntent, piFlags);

        PendingIntent rewIntent = commandPendingIntent(10, CMD_SEEK_BACKWARD, piFlags);
        PendingIntent toggleIntent = commandPendingIntent(
            11,
            currentPlaying ? CMD_PAUSE : CMD_PLAY,
            piFlags
        );
        PendingIntent ffIntent = commandPendingIntent(12, CMD_SEEK_FORWARD, piFlags);
        PendingIntent stopIntent = commandPendingIntent(13, CMD_STOP, piFlags);

        Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            ? new Notification.Builder(this, CHANNEL_ID)
            : new Notification.Builder(this);

        builder
            .setSmallIcon(R.drawable.ic_stat_linguaflow)
            .setContentTitle(currentTitle)
            .setContentText(currentSubtitle)
            .setContentIntent(contentIntent)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setOngoing(currentPlaying)
            .setOnlyAlertOnce(true)
            .setShowWhen(false)
            .addAction(
                new Notification.Action.Builder(
                    android.R.drawable.ic_media_rew,
                    currentRewindLabel,
                    rewIntent
                ).build()
            )
            .addAction(
                new Notification.Action.Builder(
                    currentPlaying ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play,
                    currentPlaying ? "Tạm dừng" : "Phát tiếp",
                    toggleIntent
                ).build()
            )
            .addAction(
                new Notification.Action.Builder(
                    android.R.drawable.ic_media_ff,
                    currentForwardLabel,
                    ffIntent
                ).build()
            )
            .addAction(
                new Notification.Action.Builder(
                    android.R.drawable.ic_menu_close_clear_cancel,
                    "Dừng",
                    stopIntent
                ).build()
            );

        if (mediaSession != null) {
            Notification.MediaStyle style = new Notification.MediaStyle()
                .setMediaSession(mediaSession.getSessionToken())
                .setShowActionsInCompactView(0, 1, 2);
            builder.setStyle(style);
        }

        return builder.build();
    }

    private void showNotification(boolean forceStartForeground) {
        Notification notification = buildNotification();

        if (!isForeground || forceStartForeground) {
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    startForeground(
                        NOTIFICATION_ID,
                        notification,
                        ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
                    );
                } else {
                    startForeground(NOTIFICATION_ID, notification);
                }
                isForeground = true;
            } catch (Exception error) {
                Log.w(TAG, "Không khởi động được foreground service phát nền", error);
                // Dừng ngay để tránh ForegroundServiceDidNotStartInTimeException trên Android 12+.
                stopSelf();
            }
            return;
        }

        NotificationManager manager = getSystemService(NotificationManager.class);
        if (manager != null) {
            manager.notify(NOTIFICATION_ID, notification);
        }
    }

    private PendingIntent commandPendingIntent(int requestCode, String command, int flags) {
        Intent intent = new Intent(ACTION_MEDIA_COMMAND)
            .setPackage(getPackageName())
            .putExtra(EXTRA_COMMAND, command);
        return PendingIntent.getBroadcast(this, requestCode, intent, flags);
    }

    private void stopServiceAndClear() {
        try {
            if (isForeground) {
                ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
                isForeground = false;
            }
        } catch (Exception error) {
            Log.w(TAG, "Lỗi khi dừng foreground notification", error);
        }
        NotificationManager manager = getSystemService(NotificationManager.class);
        if (manager != null) {
            manager.cancel(NOTIFICATION_ID);
        }
        stopSelf();
    }
}
