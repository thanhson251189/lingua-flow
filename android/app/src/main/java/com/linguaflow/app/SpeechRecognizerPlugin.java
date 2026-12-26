package com.linguaflow.app;

import android.app.Activity;
import android.Manifest;
import android.content.Intent;
import android.os.Bundle;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.ArrayList;

/**
 * Nhận diện giọng nói tiếng Anh ngay trên thiết bị qua Android SpeechRecognizer.
 */
@CapacitorPlugin(
    name = "SpeechRecognizer",
    permissions = {
        @Permission(alias = "microphone", strings = { Manifest.permission.RECORD_AUDIO })
    }
)
public class SpeechRecognizerPlugin extends Plugin {

    private SpeechRecognizer recognizer;
    private PluginCall pendingCall;

    @PluginMethod
    public void isAvailable(PluginCall call) {
        boolean available = SpeechRecognizer.isRecognitionAvailable(getContext());
        JSObject result = new JSObject();
        result.put("available", available);
        call.resolve(result);
    }

    @PluginMethod
    public void startListening(PluginCall call) {
        if (getPermissionState("microphone") != PermissionState.GRANTED) {
            requestPermissionForAlias("microphone", call, "microphonePermsCallback");
            return;
        }
        beginListening(call);
    }

    @PermissionCallback
    private void microphonePermsCallback(PluginCall call) {
        if (getPermissionState("microphone") == PermissionState.GRANTED) {
            beginListening(call);
        } else {
            call.reject("Bạn cần cấp quyền micro để luyện nói.");
        }
    }

    @PluginMethod
    public void stopListening(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null) {
            call.resolve();
            return;
        }
        activity.runOnUiThread(() -> {
            if (recognizer != null) {
                try {
                    recognizer.stopListening();
                } catch (Exception ignored) {
                    PluginCall active = pendingCall;
                    pendingCall = null;
                    destroyRecognizer();
                    if (active != null) {
                        active.reject("Không dừng được micro, hãy thử lại.");
                    }
                }
            }
            call.resolve();
        });
    }

    @Override
    protected void handleOnDestroy() {
        Activity activity = getActivity();
        if (activity != null) {
            activity.runOnUiThread(this::cancelAndDestroyRecognizer);
        } else {
            cancelAndDestroyRecognizer();
        }
        super.handleOnDestroy();
    }

    private void cancelAndDestroyRecognizer() {
        PluginCall active = pendingCall;
        pendingCall = null;
        destroyRecognizer();
        if (active != null) {
            active.reject("Đã hủy thu âm.");
        }
    }

    private void beginListening(PluginCall call) {
        String lang = call.getString("lang", "en-US");
        if (lang == null || lang.trim().isEmpty()) {
            lang = "en-US";
        }
        final String targetLang = lang;
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("Ứng dụng không sẵn sàng để thu âm.");
            return;
        }

        activity.runOnUiThread(() -> {
            if (!SpeechRecognizer.isRecognitionAvailable(getContext())) {
                call.reject("Thiết bị chưa hỗ trợ nhận diện giọng nói.");
                return;
            }
            if (pendingCall != null) {
                pendingCall.reject("Đã bắt đầu lượt nghe mới.");
                pendingCall = null;
            }
            destroyRecognizer();

            pendingCall = call;
            recognizer = SpeechRecognizer.createSpeechRecognizer(getContext());
            recognizer.setRecognitionListener(new RecognitionListener() {
                @Override
                public void onReadyForSpeech(Bundle params) {}

                @Override
                public void onBeginningOfSpeech() {}

                @Override
                public void onRmsChanged(float rmsdB) {}

                @Override
                public void onBufferReceived(byte[] buffer) {}

                @Override
                public void onEndOfSpeech() {}

                @Override
                public void onError(int error) {
                    PluginCall active = pendingCall;
                    pendingCall = null;
                    destroyRecognizer();
                    if (active != null) {
                        active.reject(mapErrorMessage(error));
                    }
                }

                @Override
                public void onResults(Bundle results) {
                    ArrayList<String> matches = results != null
                        ? results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                        : null;
                    String text = (matches != null && !matches.isEmpty()) ? matches.get(0) : "";
                    PluginCall active = pendingCall;
                    pendingCall = null;
                    destroyRecognizer();
                    if (active == null) {
                        return;
                    }
                    if (text == null || text.trim().isEmpty()) {
                        active.reject("Chưa nghe rõ, hãy nói lại gần micro hơn.");
                        return;
                    }
                    JSObject payload = new JSObject();
                    payload.put("text", text.trim());
                    JSArray matchArray = new JSArray();
                    if (matches != null) {
                        for (String item : matches) {
                            matchArray.put(item);
                        }
                    }
                    payload.put("matches", matchArray);
                    active.resolve(payload);
                }

                @Override
                public void onPartialResults(Bundle partialResults) {
                    if (partialResults == null) {
                        return;
                    }
                    ArrayList<String> matches =
                        partialResults.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                    if (matches != null && !matches.isEmpty() && matches.get(0) != null) {
                        JSObject data = new JSObject();
                        data.put("text", matches.get(0).trim());
                        notifyListeners("partialResult", data);
                    }
                }

                @Override
                public void onEvent(int eventType, Bundle params) {}
            });

            Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            intent.putExtra(
                RecognizerIntent.EXTRA_LANGUAGE_MODEL,
                RecognizerIntent.LANGUAGE_MODEL_FREE_FORM
            );
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, targetLang);
            intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
            intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3);

            try {
                recognizer.startListening(intent);
            } catch (Exception err) {
                pendingCall = null;
                destroyRecognizer();
                call.reject("Không khởi động được micro: " + err.getMessage());
            }
        });
    }

    private void destroyRecognizer() {
        if (recognizer != null) {
            try {
                recognizer.destroy();
            } catch (Exception ignored) {
                // Bỏ qua khi recognizer đã giải phóng
            }
            recognizer = null;
        }
    }

    private static String mapErrorMessage(int error) {
        switch (error) {
            case SpeechRecognizer.ERROR_AUDIO:
                return "Lỗi thu âm từ micro.";
            case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS:
                return "Bạn cần cấp quyền micro để luyện nói.";
            case SpeechRecognizer.ERROR_NETWORK:
            case SpeechRecognizer.ERROR_NETWORK_TIMEOUT:
                return "Cần kết nối mạng hoặc gói giọng nói offline để nhận diện.";
            case SpeechRecognizer.ERROR_NO_MATCH:
            case SpeechRecognizer.ERROR_SPEECH_TIMEOUT:
                return "Chưa nghe rõ, hãy thử nói lại.";
            case SpeechRecognizer.ERROR_RECOGNIZER_BUSY:
                return "Micro đang bận, hãy thử lại sau giây lát.";
            default:
                return "Không nhận diện được giọng nói lúc này.";
        }
    }
}
