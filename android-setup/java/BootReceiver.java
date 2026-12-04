package com.mbedilsah.gelisimtakip;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Telefon yeniden başlayınca / uygulama güncellenince hatırlatmaları ve widget'ı geri kurar. */
public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context ctx, Intent intent) {
        try {
            ReminderReceiver.setAlarms(ctx, ReminderReceiver.readList(ctx));
            GelisimWidget.refreshAll(ctx);
        } catch (Exception ignored) { }
    }
}
