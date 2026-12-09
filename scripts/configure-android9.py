import pathlib
import re

# 1. Ensure minSdkVersion = 24 (supports Android 7, 8, 9 Pie API 28, and Android 10-15+)
vpath = pathlib.Path("android/variables.gradle")
vtxt = vpath.read_text()
vtxt = re.sub(r"minSdkVersion\s*=\s*\d+", "minSdkVersion = 24", vtxt)
vpath.write_text(vtxt)

# 2. Add audio, wake-lock, and Android 9 FLAC storage permissions + largeHeap + hardwareAccelerated
mpath = pathlib.Path("android/app/src/main/AndroidManifest.xml")
mtxt = mpath.read_text()
perms = [
    '<uses-permission android:name="android.permission.RECORD_AUDIO" />',
    '<uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />',
    '<uses-permission android:name="android.permission.WAKE_LOCK" />',
    '<uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" />',
    '<uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="29" />',
    '<uses-permission android:name="android.permission.READ_MEDIA_AUDIO" />',
]
for p in perms:
    if p not in mtxt:
        mtxt = mtxt.replace("<application", f"    {p}\n    <application", 1)

if 'android:largeHeap="true"' not in mtxt:
    mtxt = mtxt.replace("<application", '<application android:largeHeap="true" android:hardwareAccelerated="true"', 1)
mpath.write_text(mtxt)

# 3. Write pro Android 9 MainActivity.java optimized for iRig + Wired Headphones & Wired Speakers
act_path = pathlib.Path("android/app/src/main/java/com/ampforge/guitarstudio/MainActivity.java")
act_path.parent.mkdir(parents=True, exist_ok=True)
act_path.write_text(r"""package com.ampforge.guitarstudio;

import android.Manifest;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.media.AudioManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.PowerManager;
import android.util.Base64;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebSettings;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebChromeClient;
import java.io.File;
import java.io.FileOutputStream;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
    private static final int REQ_STUDIO_PERMS = 1001;
    private AudioManager audioManager;
    private PowerManager.WakeLock wakeLock;
    private BroadcastReceiver audioBroadcastReceiver;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // Keep screen awake & CPU unthrottled while playing guitar on Android 9
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        setVolumeControlStream(AudioManager.STREAM_MUSIC);

        audioManager = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        enforceHighQualityMediaAudio();

        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        if (pm != null) {
            wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "AmpForgeStudio::AudioWakeLock");
            try { wakeLock.acquire(4 * 60 * 60 * 1000L); } catch (Exception ignored) {}
        }

        requestStudioPermissions();

        if (this.bridge != null && this.bridge.getWebView() != null) {
            WebSettings ws = this.bridge.getWebView().getSettings();
            ws.setMediaPlaybackRequiresUserGesture(false);
            ws.setDomStorageEnabled(true);
            ws.setJavaScriptEnabled(true);

            this.bridge.getWebView().addJavascriptInterface(new AmpForgeNativeBridge(), "AmpForgeNative");
            this.bridge.getWebView().setWebChromeClient(new BridgeWebChromeClient(this.bridge) {
                @Override
                public void onPermissionRequest(final PermissionRequest request) {
                    runOnUiThread(() -> request.grant(request.getResources()));
                }
            });
        }

        registerAudioJackReceivers();
    }

    private void enforceHighQualityMediaAudio() {
        if (audioManager == null) return;
        try {
            // Force MODE_NORMAL so Android 9 NEVER routes guitar audio to phone earpiece or voice-call DSP!
            audioManager.setMode(AudioManager.MODE_NORMAL);
            audioManager.setSpeakerphoneOn(false);
            audioManager.setBluetoothScoOn(false);
            audioManager.requestAudioFocus(null, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN);
        } catch (Exception ignored) {}
    }

    private void registerAudioJackReceivers() {
        audioBroadcastReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                String action = intent.getAction();
                if (AudioManager.ACTION_AUDIO_BECOMING_NOISY.equals(action)) {
                    evalJs("window.__ampforgeAudioBecomingNoisy && window.__ampforgeAudioBecomingNoisy();");
                } else if (Intent.ACTION_HEADSET_PLUG.equals(action)) {
                    int state = intent.getIntExtra("state", -1);
                    enforceHighQualityMediaAudio();
                    if (state == 1) {
                        evalJs("window.__ampforgeAudioDeviceChanged && window.__ampforgeAudioDeviceChanged();");
                    }
                }
            }
        };
        IntentFilter filter = new IntentFilter();
        filter.addAction(AudioManager.ACTION_AUDIO_BECOMING_NOISY);
        filter.addAction(Intent.ACTION_HEADSET_PLUG);
        if (Build.VERSION.SDK_INT >= 33) {
            registerReceiver(audioBroadcastReceiver, filter, Context.RECEIVER_EXPORTED);
        } else {
            registerReceiver(audioBroadcastReceiver, filter);
        }
    }

    private void evalJs(final String script) {
        runOnUiThread(() -> {
            if (this.bridge != null && this.bridge.getWebView() != null) {
                this.bridge.getWebView().evaluateJavascript(script, null);
            }
        });
    }

    @Override
    public void onResume() {
        super.onResume();
        enforceHighQualityMediaAudio();
    }

    @Override
    public void onDestroy() {
        try {
            if (audioBroadcastReceiver != null) unregisterReceiver(audioBroadcastReceiver);
        } catch (Exception ignored) {}
        try {
            if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
        } catch (Exception ignored) {}
        super.onDestroy();
    }

    private void requestStudioPermissions() {
        List<String> needed = new ArrayList<>();
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            needed.add(Manifest.permission.RECORD_AUDIO);
        }
        if (Build.VERSION.SDK_INT >= 33) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.READ_MEDIA_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                needed.add(Manifest.permission.READ_MEDIA_AUDIO);
            }
        } else {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.READ_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
                needed.add(Manifest.permission.READ_EXTERNAL_STORAGE);
            }
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
                needed.add(Manifest.permission.WRITE_EXTERNAL_STORAGE);
            }
        }
        if (!needed.isEmpty()) {
            ActivityCompat.requestPermissions(this, needed.toArray(new String[0]), REQ_STUDIO_PERMS);
        }
    }

    public class AmpForgeNativeBridge {
        @JavascriptInterface
        public String getHardwareAudioInfo() {
            int sr = 48000;
            int frames = 256;
            try {
                if (audioManager != null) {
                    String s = audioManager.getProperty(AudioManager.PROPERTY_OUTPUT_SAMPLE_RATE);
                    String f = audioManager.getProperty(AudioManager.PROPERTY_OUTPUT_FRAMES_PER_BUFFER);
                    if (s != null) sr = Integer.parseInt(s);
                    if (f != null) frames = Integer.parseInt(f);
                }
            } catch (Exception ignored) {}
            try {
                JSONObject obj = new JSONObject();
                obj.put("sampleRate", sr);
                obj.put("framesPerBuffer", frames);
                return obj.toString();
            } catch (Exception e) {
                return "{}";
            }
        }

        @JavascriptInterface
        public void configureAudioRouting(String mode) {
            runOnUiThread(() -> enforceHighQualityMediaAudio());
        }

        @JavascriptInterface
        public String saveToDownloads(String filename, String mimeType, String base64Data) {
            try {
                String safeName = filename.replaceAll("[^a-zA-Z0-9._-]", "_");
                File dlDir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "AmpForgeStudio");
                if (!dlDir.exists()) dlDir.mkdirs();
                File outFile = new File(dlDir, safeName);
                byte[] decoded = Base64.decode(base64Data, Base64.DEFAULT);
                try (FileOutputStream fos = new FileOutputStream(outFile)) {
                    fos.write(decoded);
                    fos.flush();
                }
                return "Downloads/AmpForgeStudio/" + safeName;
            } catch (Exception e) {
                return "ERROR:" + e.getMessage();
            }
        }
    }
}
""")
print("Android 9 v2.0 iRig + Wired Speakers native config ready.")
