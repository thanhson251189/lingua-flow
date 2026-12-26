package com.linguaflow.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(ApkUpdaterPlugin.class);
        registerPlugin(SpeechRecognizerPlugin.class);
        registerPlugin(StudyReminderPlugin.class);
        registerPlugin(AudioPlaybackPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
