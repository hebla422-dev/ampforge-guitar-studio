import pathlib
import re

# 1. Ensure minSdkVersion = 24 (supports Android 7, 8, 9 Pie API 28, and Android 10-15+)
vpath = pathlib.Path("android/variables.gradle")
vtxt = vpath.read_text()
vtxt = re.sub(r"minSdkVersion\s*=\s*\d+", "minSdkVersion = 24", vtxt)
vpath.write_text(vtxt)

# 2. Add audio capture & Android 9 FLAC storage permissions to AndroidManifest.xml
mpath = pathlib.Path("android/app/src/main/AndroidManifest.xml")
mtxt = mpath.read_text()
perms = [
    '<uses-permission android:name="android.permission.RECORD_AUDIO" />',
    '<uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />',
    '<uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" />',
    '<uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="29" />',
    '<uses-permission android:name="android.permission.READ_MEDIA_AUDIO" />',
]
for p in perms:
    if p not in mtxt:
        mtxt = mtxt.replace("<application", f"    {p}\n    <application", 1)
mpath.write_text(mtxt)

# 3. Enhance MainActivity.java to request RECORD_AUDIO + storage on Android 9 and grant WebView audio capture
act_path = pathlib.Path("android/app/src/main/java/com/ampforge/guitarstudio/MainActivity.java")
act_path.parent.mkdir(parents=True, exist_ok=True)
act_path.write_text("""package com.ampforge.guitarstudio;

import android.Manifest;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.webkit.PermissionRequest;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebChromeClient;
import java.util.ArrayList;
import java.util.List;

public class MainActivity extends BridgeActivity {
    private static final int REQ_STUDIO_PERMS = 1001;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        requestStudioPermissions();
        if (this.bridge != null && this.bridge.getWebView() != null) {
            this.bridge.getWebView().setWebChromeClient(new BridgeWebChromeClient(this.bridge) {
                @Override
                public void onPermissionRequest(final PermissionRequest request) {
                    runOnUiThread(() -> request.grant(request.getResources()));
                }
            });
        }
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
        }
        if (!needed.isEmpty()) {
            ActivityCompat.requestPermissions(this, needed.toArray(new String[0]), REQ_STUDIO_PERMS);
        }
    }
}
""")
print("Android 9 manifest, minSdk=24, and MainActivity configured cleanly.")
