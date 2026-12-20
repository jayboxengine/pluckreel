package com.jayboxengine.pluckreel;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // The on-device downloader (yt-dlp + ffmpeg); see PluckReelPlugin.kt.
        registerPlugin(PluckReelPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }
}
