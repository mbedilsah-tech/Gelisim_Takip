package com.mbedilsah.gelisimtakip;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(BatteryPlugin.class);
        registerPlugin(WidgetPlugin.class);
        registerPlugin(ReminderPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
